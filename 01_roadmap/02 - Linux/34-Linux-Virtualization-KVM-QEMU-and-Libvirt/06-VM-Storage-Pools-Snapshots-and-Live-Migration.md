# 06 — VM Storage Pools, Snapshots, and Live Migration

Enterprise virtualization relies on three tightly connected storage and availability pillars: **Libvirt Storage Pools** (abstracting local and shared storage), **VM Snapshots** (point-in-time state capture), and **Live Migration** (moving running VMs across physical hosts with zero downtime for hardware maintenance or load balancing).

---

## 1. Libvirt Storage Pools & Volumes

A **Storage Pool** is a libvirt-managed storage backend (a directory, LVM volume group, NFS share, iSCSI target, or Ceph RBD pool). A **Storage Volume** is an individual virtual disk (`.qcow2` file, LVM logical volume, or RBD image) carved out of a pool.

### Storage Pool Types Compared

| Pool Type | Backend | Format | Shared Across Hosts? | Live Migration Ready? | Production Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`dir`** | Local directory (`/var/lib/libvirt/images`) | `qcow2` / `raw` | No | Only with `--copy-storage-all` | Single hosts, dev/test, local NVMe ephemeral disks |
| **`logical`** | Linux LVM Volume Group (`vg_vms`) | Raw block LV | No (unless clustered LVM) | Local only | High-IOPS local databases without filesystem overhead |
| **`netfs`** | NFSv4 / GlusterFS mount | `qcow2` / `raw` | **Yes** | **Yes** | Simple shared storage for small-to-medium KVM clusters |
| **`iscsi`** | iSCSI SAN LUNs | Raw LUN / LVM | **Yes** | **Yes** | Enterprise SAN-backed clusters |
| **`rbd`** | Ceph RADOS Block Device | Native RBD | **Yes** | **Yes** | **Cloud-scale hyperconverged clusters** (OpenStack, Proxmox) |

### Managing Pools & Volumes with `virsh`

```bash
# List all configured storage pools
virsh pool-list --all

# Inspect capacity & allocation of the default pool
virsh pool-info default

# Create and activate a new directory-based storage pool
virsh pool-define-as fast-nvme dir --target /mnt/nvme/vm-images
virsh pool-build fast-nvme
virsh pool-start fast-nvme
virsh pool-autostart fast-nvme

# Create an NFS shared storage pool (for multi-host clusters)
virsh pool-define-as shared-nfs netfs \
  --source-host 10.0.10.50 \
  --source-path /exports/kvm-vms \
  --target /var/lib/libvirt/shared-nfs
virsh pool-start shared-nfs
virsh pool-autostart shared-nfs

# Refresh pool metadata (run after manually adding/deleting files on disk!)
virsh pool-refresh default

# List and create volumes inside a pool
virsh vol-list default
virsh vol-create-as default app02.qcow2 30G --format qcow2
virsh vol-info /var/lib/libvirt/images/app02.qcow2
virsh vol-delete app02.qcow2 --pool default
```

---

## 2. VM Snapshots: Internal vs External

Snapshots preserve a VM's disk state (and optionally its live RAM state) before risky upgrades, kernel patches, or database schema changes. Libvirt supports two fundamentally different snapshot architectures:

```text
  INTERNAL SNAPSHOT (Single qcow2 File)        EXTERNAL SNAPSHOT (Overlay Chain)
+---------------------------------------+    +-----------------------------------+
|            vm01.qcow2                 |    | vm01.qcow2 (Frozen Read-Only Base)|
|  [ Base Blocks ]                      |    +-----------------+-----------------+
|  [ Snap1 Metadata + Deltas ]          |                      ^ backing_file
|  [ Snap2 Metadata + Deltas ]          |    +-----------------+-----------------+
|  [ Active Writes ]                    |    | vm01.snap1.qcow2 (Active Overlay) |
+---------------------------------------+    +-----------------------------------+
```

| Characteristic | Internal Snapshots | External Snapshots (Recommended in Production) |
| :--- | :--- | :--- |
| **Storage Location** | Stored *inside* the original `.qcow2` file | Original disk freezes read-only; new writes go to a separate overlay `.qcow2` file |
| **Supported Disk Formats** | `qcow2` only | Works with `raw`, LVM, and `qcow2` base disks (overlay is `qcow2`) |
| **UEFI (`OVMF`) Support** | Fails on modern UEFI/NVRAM VMs without special flags | Fully supported |
| **Live Backup / Blockcommit** | Pauses VM briefly during capture; harder to export off-host | **Ideal for zero-downtime live backups** (copy frozen base, then `blockcommit`) |
| **Reverting** | Instant `virsh snapshot-revert` | Supported in modern libvirt (v9+), or manual XML/rebase |

### Snapshot Operations with `virsh`

```bash
# 1. Create an internal snapshot (captures disk + live RAM if VM is running)
virsh snapshot-create-as --domain app01 \
  --name pre-upgrade \
  --description "Before Ubuntu 24.04 kernel patch"

# 2. Create a production-safe EXTERNAL disk-only snapshot (quiesced via qemu-guest-agent!)
# --quiesce triggers fsfreeze inside the guest so databases flush dirty buffers cleanly
virsh snapshot-create-as --domain app01 \
  --name backup-snap \
  --disk-only --atomic --quiesce

# 3. Inspect snapshot tree and active backing file
virsh snapshot-list app01 --tree
virsh domblklist app01

# 4. Revert to an internal snapshot
virsh snapshot-revert app01 --snapshotname pre-upgrade

# 5. Delete an internal snapshot
virsh snapshot-delete app01 --snapshotname pre-upgrade
```

### Zero-Downtime Live Backup Using External Snapshots + `blockcommit`

This is the gold-standard pattern used by enterprise KVM backup agents:
1. Take an **external quiesced snapshot** (`--disk-only --atomic --quiesce`) -> base file `app01.qcow2` is now frozen and crash-consistent, while the running VM writes to `app01.backup-snap`.
2. Copy the frozen `app01.qcow2` safely to backup storage (`rsync` / S3 / restic).
3. **Merge live deltas back** into the base disk while the VM keeps running (`blockcommit --active --pivot`), then remove the temporary overlay and metadata:

```bash
# Step 1: Freeze base image into external overlay
virsh snapshot-create-as app01 backup-tmp --disk-only --atomic --quiesce

# Step 2: Copy the read-only base disk safely off-host
rsync -aS /var/lib/libvirt/images/app01.qcow2 backup-srv:/backups/app01/

# Step 3: Live-merge overlay writes back into base and pivot QEMU back to base
virsh blockcommit app01 vda --active --verbose --pivot

# Step 4: Clean up snapshot metadata and temporary overlay file
virsh snapshot-delete app01 backup-tmp --metadata
rm -f /var/lib/libvirt/images/app01.backup-snap
```

*(Note: Never keep snapshots around for weeks! Long snapshot chains degrade random read/write IOPS and silently exhaust host storage.)*

---

## 3. Live Migration (`virsh migrate --live`)

**Live Migration** transfers a running VM—CPU register state, dirty RAM pages, and open TCP connections—from `kvm-host-01` to `kvm-host-02` with typically **<50 milliseconds of pause time** (imperceptible to clients).

### How Pre-Copy Live Migration Works

```text
  kvm-host-01 (Source)                             kvm-host-02 (Destination)
+----------------------+                        +----------------------+
| 1. VM running        | === Bulk RAM Copy ===> | Standby QEMU process |
| 2. Iterative rounds: | === Dirty Pages =====> | receives pages       |
| 3. Brief pause ~20ms | === Final CPU+RAM ===> | 4. VM Resumes!       |
+----------+-----------+                        +----------+-----------+
           |                                               |
           +-----------> Shared Storage (NFS/Ceph) <-------+
                         (Both hosts mount identical path!)
```

### Prerequisites for Seamless Live Migration
1. **Shared Storage (Recommended):** Both hosts mount the exact same NFS/iSCSI/Ceph path (e.g., `/var/lib/libvirt/shared-nfs/app01.qcow2`). *(Without shared storage, add `--copy-storage-all`, though it is much slower.)*
2. **Matching Network Bridge Name:** Both hosts must have the same bridge/network name (e.g., `br0`).
3. **Compatible CPU Baseline:** If Host A has Intel Sapphire Rapids and Host B has older Skylake, `-cpu host-passthrough` will fail migration! Use a shared baseline model (e.g., `<model>Skylake-Server-IBRS</model>`) across cluster hosts.
4. **Disk Caching Mode:** Must be `cache='none'` (or `directsync`) so the destination host never reads stale data stuck in the source host's page cache.
5. **Network & Firewall:** TCP port `16509`/`16514` (or SSH port `22` for `qemu+ssh://`) plus QEMU migration ephemeral ports `49152–49215/tcp` open between hosts.

### Executing Live Migration

```bash
# Shared-storage live migration over SSH (persists XML on destination, removes from source)
virsh migrate --live \
  --persistent \
  --undefinesource \
  --verbose \
  app01 qemu+ssh://root@kvm-host-02/system

# Shared-nothing live migration (copies full disk + RAM over the network)
virsh migrate --live \
  --copy-storage-all \
  --persistent \
  --undefinesource \
  --verbose \
  app01 qemu+ssh://root@kvm-host-02/system

# For write-heavy RAM workloads (e.g., Redis/PostgreSQL) that dirty pages faster than NIC bandwidth:
# Add --auto-converge (throttles vCPU slightly) or --postcopy (switches early & fetches remaining pages on demand)
virsh migrate --live --auto-converge --compressed --verbose \
  db-prod-01 qemu+ssh://root@kvm-host-02/system
```

### Monitoring & Aborting In-Flight Migrations
```bash
# From another terminal on the source host:
virsh domjobinfo db-prod-01
virsh domjobabort db-prod-01
```

---

## 4. VM Backup & Disaster Recovery Strategies

| Strategy | Downtime | Granularity | Tools / Method |
| :--- | :--- | :--- | :--- |
| **External Snapshot + `blockcommit`** | Zero | Full image | `virsh snapshot-create-as --quiesce` + `rsync`/Borg/Restic |
| **Libvirt Incremental Pull Backup (Dirty Bitmaps)** | Zero | Changed blocks only | `virsh backup-begin` + `virtnbdbackup` (QEMU NBD + persistent dirty bitmaps) |
| **Storage-Layer Snapshots** | Zero | Instant CoW + replication | Ceph RBD mirroring (`rbd snap`/`rbd mirror`), ZFS `zfs send/recv` |
| **Guest-Level Application Backups** | Zero | Logical DB/file recovery | `pg_dump`, `mariabackup`, Velero (always pair with VM image backups for databases!) |

Always back up `/etc/libvirt/qemu/*.xml` (or export via `virsh dumpxml`) alongside virtual disk files so VM hardware topology, MAC addresses, and UEFI NVRAM can be restored identically.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Virtual Networking: NAT, Bridges, and Macvtap](./05-Virtual-Networking-NAT-Bridges-and-Macvtap.md) | [Index](../../../README.md) | [07 - Real-World Scenarios →](./07-Real-World-Scenarios.md) |
