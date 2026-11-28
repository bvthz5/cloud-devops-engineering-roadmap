# 03 — QEMU Machine Emulation and Disk Management

If **KVM** is the engine inside the Linux kernel that executes guest CPU instructions on bare metal, **QEMU** (Quick Emulator) is the user-space chassis around it—providing the virtual motherboard, firmware (BIOS/UEFI), PCIe bus, storage controllers, network interfaces, VNC/SPICE displays, and virtual disk tooling (`qemu-img`).

---

## 1. QEMU User-Mode vs System Emulation vs QEMU+KVM

QEMU is unusually versatile because it supports three distinct operational modes:

| Mode | Binary Example | How It Works | Typical Use Case |
| :--- | :--- | :--- | :--- |
| **User-Mode Emulation** | `qemu-aarch64-static` | Translates individual Linux binaries of another CPU architecture on the fly using **TCG** (Tiny Code Generator) and forwards syscalls to the host Linux kernel | Building ARM64 Docker images (`docker buildx`) on an x86_64 CI runner |
| **Full System Emulation (TCG)** | `qemu-system-arm` / `qemu-system-riscv64` | Emulates an entire computer (CPU + RAM + devices) purely in software via dynamic binary translation | Testing embedded firmware, cross-architecture OS booting without matching hardware (slow: 5–20x overhead) |
| **KVM-Accelerated System Mode** | `qemu-system-x86_64 -enable-kvm` | Offloads CPU & memory execution directly to the host CPU via `/dev/kvm`; QEMU only handles device models, machine setup, and I/O backends | **Production Linux virtualization** (OpenStack, Proxmox, oVirt, libvirt) with near-native speed |

```text
+----------------------------------------------------------------------+
|                QEMU + KVM Division of Responsibilities               |
+-----------------------------------+----------------------------------+
|     KVM (Linux Kernel Space)      |       QEMU (User Space)          |
+-----------------------------------+----------------------------------+
| - vCPU execution (VT-x / AMD-V)   | - Machine chipset (q35 / i440fx) |
| - Guest memory mapping (EPT/NPT)  | - Firmware (SeaBIOS / OVMF UEFI) |
| - In-kernel IRQ chip (APIC/IOAPIC)| - Virtual disks (qcow2/raw/RBD)  |
| - vhost-net fast packet path      | - VirtIO / PCIe device models    |
| - vCPU thread scheduling          | - VNC / SPICE / Serial consoles  |
|                                   | - Live migration & QMP API       |
+-----------------------------------+----------------------------------+
```

### Launching a Minimal VM Directly with QEMU (Under the Hood)
Normally you use `virt-install` or `virsh` rather than invoking `qemu-system-x86_64` directly, but seeing the raw QEMU command demystifies what libvirt generates:

```bash
qemu-system-x86_64 \
  -enable-kvm \
  -machine type=q35,accel=kvm \
  -cpu host \
  -smp 2 \
  -m 2048 \
  -drive file=/var/lib/libvirt/images/vm01.qcow2,format=qcow2,if=virtio,cache=none,aio=native \
  -nic user,model=virtio-net-pci,hostfwd=tcp::2222-:22 \
  -nographic
```

Key performance flags worth memorizing:
- **`-machine q35`**: Modern Intel ICH9 PCIe chipset (replaces legacy `i440fx` PCI chipset; required for PCIe passthrough and Secure Boot/OVMF).
- **`-cpu host`**: Passes all host CPU instruction sets (AVX2, AES-NI, etc.) to the guest for peak performance (note: restricts live migration to hosts with identical/newer CPUs).
- **`cache=none,aio=native`** (or `io_uring`): Bypasses the host page cache (`O_DIRECT`) to prevent double-caching and protect data integrity on power loss.

---

## 2. Virtual Disk Formats: `raw` vs `qcow2`

QEMU supports multiple disk image formats (`raw`, `qcow2`, `vmdk`, `vdi`, `vhdx`), but **two dominate production Linux virtualization**: `raw` and `qcow2` (QEMU Copy-On-Write v2/v3).

| Feature | `raw` | `qcow2` |
| :--- | :--- | :--- |
| **Structure** | Flat binary file (or raw LVM/block device) mirroring disk sectors 1:1 | Header + L1/L2 lookup tables + data clusters (default 64 KB clusters) |
| **I/O Performance** | Fastest (zero metadata lookup overhead) | Near-raw (~95–98% of raw when preallocated with `preallocation=metadata`) |
| **Thin Provisioning** | Only via filesystem sparse files (can break on copy) | Native thin provisioning—grows only as guest writes data |
| **Backing Files (CoW Clones)** | Not supported | Supported natively (instant linked clones from golden base image) |
| **Built-in Snapshots** | Not supported (must rely on LVM/ZFS/Ceph snapshots) | Supported natively (internal & external overlay chains) |
| **Compression & Encryption** | Not supported | Supports zlib/zstd cluster compression and LUKS encryption |
| **Best Use Case** | High-IOPS databases on LVM/Ceph RBD, raw block devices | Cloud images, CI/CD templates, file-based storage pools, labs |

---

## 3. Mastering `qemu-img` for Disk Lifecycle Management

`qemu-img` is the Swiss Army knife for creating, inspecting, resizing, converting, and rebasing virtual disks.

### Creating Disk Images

```bash
# 1. Create a thin-provisioned 40 GB qcow2 image (uses ~196 KB on disk initially)
qemu-img create -f qcow2 /var/lib/libvirt/images/app01.qcow2 40G

# 2. Create a metadata-preallocated qcow2 image (best balance of speed & space)
qemu-img create -f qcow2 -o preallocation=metadata /var/lib/libvirt/images/db01.qcow2 100G

# 3. Create a fully preallocated raw image (lowest latency on local XFS/ext4)
qemu-img create -f raw -o preallocation=falloc /var/lib/libvirt/images/fast01.raw 50G
```

### Inspecting Image Metadata & Actual Disk Usage

```bash
# Show virtual size, actual allocated size on host, format, and backing chain
qemu-img info /var/lib/libvirt/images/app01.qcow2

# Inspect an entire backing file chain (critical before deleting base images!)
qemu-img info --backing-chain /var/lib/libvirt/images/web01-overlay.qcow2

# Check image consistency / repair leaked clusters (offline VM only!)
qemu-img check /var/lib/libvirt/images/app01.qcow2
qemu-img check -r leaks /var/lib/libvirt/images/app01.qcow2
```

### Thin Provisioning & Backing Files (Copy-on-Write Golden Images)

Backing files are how cloud platforms and OpenStack spawn dozens of VMs in seconds from a single read-only base image without duplicating gigabytes of OS files.

```text
+-------------------------------------------------------+
|   base-ubuntu-24.04.qcow2  (Read-Only Golden Image)   |
|   Actual Size: 650 MB  |  Virtual Size: 20 GB         |
+------------+------------------------+-----------------+
             ^                        ^
             | backing_file           | backing_file
+------------+-----------+  +---------+-----------------+
|  web-01.qcow2 (CoW)    |  |  web-02.qcow2 (CoW)       |
|  Only writes delta!    |  |  Only writes delta!       |
|  Actual Size: 42 MB    |  |  Actual Size: 38 MB       |
+------------------------+  +---------------------------+
```

```bash
# Create an instant CoW overlay disk backed by a read-only cloud base image
# Always specify -F qcow2 (backing format) to prevent security probing warnings
qemu-img create -f qcow2 \
  -b /var/lib/libvirt/images/ubuntu-24.04-base.qcow2 \
  -F qcow2 \
  /var/lib/libvirt/images/web-01.qcow2 30G
```

> **CRITICAL WARNING:** Never modify, boot, or delete a backing file while overlay images depend on it! Modifying the base image silently corrupts every overlay VM referencing its clusters. Set backing images immutable (`chmod 444 base.qcow2`).

### Committing & Rebasing Backing Chains

```bash
# Flatten an overlay into a standalone image (breaks dependency on backing file)
qemu-img convert -O qcow2 web-01.qcow2 web-01-standalone.qcow2

# Merge overlay changes back into its backing file (VM must be stopped)
qemu-img commit web-01.qcow2

# Safely repoint an overlay to a new backing file (copies differences safely)
qemu-img rebase -b /new/path/base-v2.qcow2 -F qcow2 web-01.qcow2
```

### Resizing Virtual Disks

```bash
# Grow a qcow2 disk by +20 GB (always stop the VM first for qemu-img, or use virsh blockresize online)
qemu-img resize /var/lib/libvirt/images/app01.qcow2 +20G

# Set an exact virtual capacity
qemu-img resize /var/lib/libvirt/images/app01.qcow2 80G
```

> **Important:** Resizing the virtual disk only expands the underlying virtual block device (`/dev/vda`). Inside the guest VM, you must still expand the partition and filesystem:
> ```bash
> # Inside the guest OS (for standard partition /dev/vda1)
> sudo growpart /dev/vda 1
> sudo resize2fs /dev/vda1      # for ext4
> # OR: sudo xfs_growfs /       # for XFS
> ```

### Converting Formats & Reclaiming Space (Sparsifying)

```bash
# Convert VMware VMDK to KVM qcow2 with progress bar (-p)
qemu-img convert -p -f vmdk -O qcow2 legacy-app.vmdk legacy-app.qcow2

# Convert qcow2 to raw (e.g., for importing into LVM or AWS AMI)
qemu-img convert -p -f qcow2 -O raw app01.qcow2 app01.raw

# Compress a golden template image to save archival/transfer space (-c)
qemu-img convert -p -O qcow2 -c golden-raw.qcow2 golden-compressed.qcow2

# Reclaim zeroed/deleted blocks from a bloated thin qcow2 (after running fstrim inside guest)
qemu-img convert -p -O qcow2 bloated.qcow2 compacted.qcow2
```

### Offline Internal Snapshots with `qemu-img snapshot`

When managing standalone images without libvirt, `qemu-img snapshot` creates internal snapshots embedded inside the `qcow2` file (VM **must be shut down**):

```bash
# Create an internal snapshot named "pre-upgrade"
qemu-img snapshot -c pre-upgrade app01.qcow2

# List all internal snapshots inside the image
qemu-img snapshot -l app01.qcow2

# Revert (apply) the image back to "pre-upgrade"
qemu-img snapshot -a pre-upgrade app01.qcow2

# Delete a snapshot
qemu-img snapshot -d pre-upgrade app01.qcow2
```

*(For running VMs and live external snapshot chains, always use `virsh snapshot-*` covered in Module 06 rather than running `qemu-img` on an active image, which risks disk corruption.)*

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - KVM Kernel-Based Virtual Machine Architecture](./02-KVM-Kernel-Based-Virtual-Machine-Architecture.md) | [Index](../../../README.md) | [04 - Libvirt, virsh, and VM Lifecycle Management →](./04-Libvirt-virsh-and-VM-Lifecycle-Management.md) |
