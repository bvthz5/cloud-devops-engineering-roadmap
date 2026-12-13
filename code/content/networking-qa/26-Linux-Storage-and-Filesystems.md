# Chapter 26 — Linux Storage and Filesystems

---

## ⚡ Chapter 26: Core Questions & Answers

### Q1. How do HDD and SSD (SATA/NVMe) compare?

**Difficulty:** Beginner | **Answer:** **HDDs (Hard Disk Drives)** store data magnetically on spinning mechanical platters with moving read/write heads (high capacity per dollar, high latency), whereas **SSDs (Solid-State Drives)** store data electronically in NAND flash chips with zero moving parts—splitting into **SATA SSDs** (limited by the legacy 600 MB/s AHCI/SATA bus) and **NVMe SSDs** (communicating directly over high-speed **PCIe** lanes with massive parallel I/O queues).

| Dimension | HDD (Mechanical) | SATA SSD (AHCI) | NVMe SSD (PCIe) |
| :--- | :--- | :--- | :--- |
| **Storage Medium** | Spinning magnetic platters (5400–15k RPM) | NAND Flash | NAND Flash |
| **Interface & Protocol** | SATA / SAS | SATA (AHCI, 1 queue × 32 commands) | PCIe Gen 3/4/5 (64K queues × 64K commands) |
| **Sequential Throughput** | ~100 – 250 MB/s | ~500 – 550 MB/s | **3,000 – 14,000+ MB/s** |
| **Random IOPS & Latency** | ~75 – 200 IOPS (~5–12 ms) | ~50K – 100K IOPS (~0.1 ms) | **500K – 1M+ IOPS (~0.02 ms)** |
| **Linux Device Naming** | `/dev/sda`, `/dev/sdb` | `/dev/sda`, `/dev/sdb` | `/dev/nvme0n1`, `/dev/nvme1n1` |
| **Best Cloud / Infra Fit** | Cold backups, archives, large object storage | General OS boot volumes, low-cost VMs | Databases, Kafka, Kubernetes etcd, high-IOPS apps |

---

### Q2. How do disk partitions work on Linux?

**Difficulty:** Beginner | **Answer:** **Disk partitioning** divides a single physical block device (like `/dev/sda` or `/dev/nvme0n1`) into logically isolated contiguous block ranges (**partitions** like `/dev/sda1`, `/dev/nvme0n1p1`) recorded in a partition table at the start of the disk—allowing separate filesystems, mount options, encryption, or boot/swap layouts on one drive.

- **Linux Block Device & Partition Naming:**
  - **SCSI / SATA / Cloud VirtIO:** Disk `/dev/sda` (or `/dev/vda`) → Partitions `/dev/sda1`, `/dev/sda2`.
  - **NVMe:** Controller `0`, Namespace `1` `/dev/nvme0n1` → Partitions `/dev/nvme0n1p1`, `/dev/nvme0n1p2` (`p` separates namespace number from partition number).
- **Essential Inspection & Partitioning Tools:**
  ```bash
  lsblk -f                    # Tree view of disks, partitions, FS types, UUIDs, mount points
  sudo fdisk -l /dev/nvme0n1  # Detailed partition table and sector boundaries
  sudo parted /dev/sdb mklabel gpt mkpart primary ext4 0% 100%  # Scriptable GPT partitioning
  sudo partprobe /dev/sdb     # Force kernel to re-read partition table without reboot
  ```

---

### Q3. How do MBR and GPT compare?

**Difficulty:** Beginner | **Answer:** **MBR (Master Boot Record)** and **GPT (GUID Partition Table)** are the two partitioning schemes for disks: legacy **MBR** stores a tiny 64-byte partition table inside sector 0 (capping disks at **2 TB** and **4 primary partitions**), whereas modern **GPT** uses 64-bit LBA addressing, stores redundant backup headers at the end of the disk with **CRC32 checksums**, and supports huge volumes and **128+ partitions**.

| Feature | MBR (Legacy) | GPT (Modern Standard) |
| :--- | :--- | :--- |
| **Maximum Disk Size** | **2 TB** (32-bit LBA sectors) | **9.4 ZB** (64-bit LBA sectors) |
| **Max Partitions** | 4 Primary (or 3 Primary + 1 Extended with logical partitions) | **128** partitions by default (no extended/logical workaround) |
| **Redundancy & Integrity** | Single copy in sector 0; no checksums | Primary header at disk start + **Backup header at disk end** + **CRC32 checksums** |
| **Firmware Pairing** | Traditional Legacy BIOS | **UEFI** (required for >2 TB boot disks) |
| **Management Tools** | `fdisk`, `parted` | `gdisk`, `parted`, modern `fdisk` |

---

### Q4. What are the main Linux filesystem types?

**Difficulty:** Intermediate | **Answer:** A **filesystem** organizes raw disk blocks into files, directories, permissions, and **inodes** (metadata structures storing ownership, permissions, timestamps, and pointers to data blocks). Linux supports native **journaling filesystems** (`ext4`, `XFS`), **Copy-on-Write (CoW)** filesystems (`Btrfs`, `ZFS`), virtual/in-memory filesystems (`tmpfs`), and network filesystems (`NFS`).

| Filesystem | Architecture | Key Strengths & Limitations | Typical Use Case |
| :--- | :--- | :--- | :--- |
| **`ext4`** | Journaling | Battle-tested default on Ubuntu/Debian; supports shrinking & growing | General-purpose OS `/`, VMs, containers |
| **`XFS`** | Journaling (B+ tree) | Default on RHEL/Rocky; excels at massive files & parallel I/O; **cannot shrink** | Databases, Kafka, large media/log storage |
| **`Btrfs`** | Copy-on-Write (CoW) | Built-in subvolumes, instant snapshots, compression, self-healing checksums | Workstation snapshots (Fedora), container/NAS pools |
| **`ZFS`** (OpenZFS) | CoW + Built-in Volume Mgr | Enterprise snapshots, RAID-Z, deduplication, end-to-end data integrity | High-reliability NAS, backup servers |
| **`vfat` (FAT32)** | Non-journaling | Universal cross-OS compatibility (4 GB max file size) | UEFI `/boot/efi` ESP partition, USB sticks |
| **`tmpfs`** | RAM / Swap-backed | Ultra-fast volatile memory storage; wiped on reboot | `/run`, `/tmp`, `/dev/shm` |
| **`NFS` / `SMB`** | Network File System | Shared POSIX-like storage mounted over TCP/IP across multiple hosts | Shared Kubernetes `ReadWriteMany` volumes |

---

### Q5. How do `ext4` and `XFS` compare?

**Difficulty:** Intermediate | **Answer:** **`ext4`** and **`XFS`** are both rock-solid 64-bit journaling Linux filesystems, but **`ext4`** is slightly more versatile for general workloads because it can be both **expanded and shrunk offline**, whereas **`XFS`** uses dynamic inode allocation and allocation groups to deliver superior **parallel multi-threaded throughput and huge-file scalability**, though it can **only grow (never shrink)**.

| Dimension | `ext4` | `XFS` |
| :--- | :--- | :--- |
| **Max Volume / File Size** | 1 EB volume / 16 TB file | **8 EB volume / 8 EB file** |
| **Resize Capabilities** | Grow online (`resize2fs`); **Shrink offline** supported | Grow online (`xfs_growfs`); **Shrinking is NOT supported** |
| **Inode Allocation** | Fixed inode table created at `mkfs.ext4` time (can exhaust inodes on millions of tiny files!) | **Dynamic inode allocation** (never runs out of inodes while disk space exists) |
| **Concurrency & Large I/O** | Good general performance; great for lots of small files | Superior parallel multi-CPU I/O and huge sequential files |
| **Default Distros** | Ubuntu, Debian | RHEL, Rocky Linux, AlmaLinux, Amazon Linux |

---

### Q6. How do mounting and unmounting (`mount`, `umount`) work?

**Difficulty:** Beginner | **Answer:** **Mounting (`mount`)** attaches a filesystem residing on a block device, partition, or network share onto an existing empty directory (**mount point**) inside Linux's unified `/` tree, while **unmounting (`umount`)** flushes dirty kernel page-cache buffers to disk and cleanly detaches the filesystem.

```bash
# 1. Format a new partition with ext4
sudo mkfs.ext4 -L appdata /dev/sdb1

# 2. Create mount point and mount manually
sudo mkdir -p /mnt/appdata
sudo mount -o noatime,nodev /dev/sdb1 /mnt/appdata

# 3. Inspect active mounts and disk space / inode usage
findmnt /mnt/appdata
df -hT                  # Disk space usage (-T shows filesystem type)
df -i                   # Inode usage (100% inodes causes "No space left on device" even with free GBs!)

# 4. Unmount cleanly (Note: spelled "umount", NOT "unmount")
sudo umount /mnt/appdata
```
- **Fixing `"target is busy"` on `umount`:** A process has an open file or shell `cd`'d inside the mount point. Find it with `sudo lsof +f -- /mnt/appdata` or `sudo fuser -vm /mnt/appdata`, stop/move that process, and re-run `umount`.

---

### Q7. How does `/etc/fstab` work?

**Difficulty:** Intermediate | **Answer:** **`/etc/fstab`** (Filesystem Table) is the declarative configuration file read by `systemd` at boot (and by `mount -a`) to automatically mount local partitions, swap spaces, and network shares with persistent options—best referenced by immutable **`UUID=`** rather than mutable device names like `/dev/sdb1`.

- **The 6 Space/Tab-Separated Columns in `/etc/fstab`:**
  ```text
  # <file system>                         <mount point>  <type>  <options>                  <dump>  <pass>
  UUID=a1b2c3d4-5678-90ef-1234-567890abcd  /data          ext4    defaults,noatime,nofail    0       2
  ```
  1. **Device / UUID:** Always use `UUID=...` (`blkid /dev/sdb1`) because cloud disk names (`/dev/sdb` vs `/dev/nvme1n1`) can shift across reboots.
  2. **Mount Point:** Target directory (or `none` for swap).
  3. **Filesystem Type:** `ext4`, `xfs`, `nfs`, `swap`, etc.
  4. **Mount Options:** `defaults` (`rw,suid,dev,exec,auto,nouser,async`), `noatime` (boosts SSD perf), `ro`, or **`nofail`** *(CRITICAL for non-root data disks so a detached volume never drops the server into Emergency Mode at boot!)*.
  5. **`dump`:** Legacy backup flag (`0`).
  6. **`pass` (`fsck` order):** `1` for root `/`, `2` for other local disks, `0` to skip (`XFS`, `NFS`, `swap`).
- **Golden Safety Rule:** After editing `/etc/fstab`, **always test with `sudo mount -a && sudo systemctl daemon-reload`** before rebooting!

---

### Q8. How does LVM (Logical Volume Manager) work?

**Difficulty:** Intermediate | **Answer:** **LVM (Logical Volume Manager)** inserts a flexible virtualization layer between physical disks and filesystems—pooling multiple drives into a single **Volume Group (VG)** and carving out **Logical Volumes (LVs)** that can be **dynamically resized online**, span multiple disks, and take **instant copy-on-write snapshots** without repartitioning.

```text
  [ Physical Disks ]    /dev/sdb         /dev/sdc
                           │                │
  [ Physical Volumes ]   PV 1             PV 2       (pvcreate)
                           └────────┬───────┘
                                    ▼
  [ Volume Group ]          [ vg_data (Total Pool) ] (vgcreate)
                             /                    \
  [ Logical Volumes ]   lv_app (100G)        lv_logs (50G)   (lvcreate)
                            │                    │
  [ Filesystems ]       ext4 /app            xfs /var/log
```

- **End-to-End LVM Creation & Online Extension Workflow:**
  ```bash
  # 1. Initialize Physical Volumes, create Volume Group, and create a 50G Logical Volume
  sudo pvcreate /dev/sdb /dev/sdc
  sudo vgcreate vg_data /dev/sdb /dev/sdc
  sudo lvcreate -L 50G -n lv_app vg_data

  # 2. Format and mount
  sudo mkfs.ext4 /dev/vg_data/lv_app
  sudo mount /dev/vg_data/lv_app /app

  # 3. Grow LV and filesystem ONLINE by +20G (zero downtime; -r resizes FS automatically!)
  sudo lvextend -r -L +20G /dev/vg_data/lv_app

  # Inspect LVM layers
  sudo pvs; sudo vgs; sudo lvs
  ```

---

### Q9. What is RAID (RAID 0, 1, 5, 6, 10)?

**Difficulty:** Intermediate | **Answer:** **RAID (Redundant Array of Independent Disks)** combines multiple physical drives into a single logical array—implemented via hardware RAID controllers or Linux software **`mdadm`**—to improve **performance (striping)**, **fault tolerance (mirroring/parity)**, or both. *(Note: RAID provides hardware availability, **not** backups—accidental `rm -rf` or ransomware replicates instantly across mirrors!)*

| Level | Mechanism | Min Disks | Fault Tolerance | Usable Capacity ($N$ disks of size $S$) | Primary Tradeoff & Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **RAID 0** | Striping only | 2 | **0 disks** (any 1 disk fails = total data loss) | $N \times S$ (100%) | Max speed, zero redundancy (ephemeral scratch/cache only) |
| **RAID 1** | Mirroring | 2 | $N - 1$ disks | $S$ (50% for 2 disks) | Simple OS boot mirrors, fast reads |
| **RAID 5** | Striping + 1 distributed parity | 3 | **1 disk** | $(N - 1) \times S$ | Slow parity writes & risky rebuilds on huge multi-TB HDDs |
| **RAID 6** | Striping + 2 distributed parities | 4 | **2 disks** | $(N - 2) \times S$ | Safer for large-capacity archival/HDD arrays |
| **RAID 10 (1+0)** | Striped mirrors | 4 | Up to 1 per mirror pair | $(N / 2) \times S$ (50%) | **Gold standard for databases**: high write IOPS + fast rebuilds |

---

### Q10. How does Linux swap space work?

**Difficulty:** Beginner | **Answer:** **Swap space** (a dedicated swap partition or swap file on disk) acts as overflow virtual memory where the Linux kernel moves **inactive ("cold") anonymous memory pages** out of physical RAM—freeing RAM for active applications or disk caching and acting as a safety buffer before the **OOM Killer** triggers.

- **Key Swap Concepts & Tuning:**
  - **Swap File vs. Swap Partition:** Modern Linux kernels support **swap files** with virtually identical performance to swap partitions, making resizing trivial on cloud VMs.
  - **`vm.swappiness` (`0`–`200`, default `60`):** Controls how aggressively the kernel swaps anonymous memory vs reclaiming filesystem page cache (`vm.swappiness=1` or `10` is common on database servers; Kubernetes nodes traditionally disable swap unless `NodeSwap` is explicitly configured).
  - **Thrashing Warning:** Heavy sustained swap *read/write activity* (`si`/`so` in `vmstat`) causes severe latency because SSD/disk access is orders of magnitude slower than RAM.
- **Creating & Enabling a 4 GB Swap File:**
  ```bash
  sudo fallocate -l 4G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
  swapon --show
  ```

---

### Q11. How do Linux disk quotas work?

**Difficulty:** Intermediate | **Answer:** **Linux disk quotas** enforce per-user, per-group, or per-project limits on **disk block consumption (storage size)** and **inode count (number of files)** within a filesystem, preventing one runaway user or tenant from filling up a shared server's storage.

- **Soft Limit vs. Hard Limit & Grace Period:**
  - **Soft Limit:** Warning threshold that a user may temporarily exceed only for the duration of the **grace period** (e.g., 7 days), after which it acts like a hard limit.
  - **Hard Limit:** Absolute ceiling the kernel refuses to let the user exceed (`Disk quota exceeded`).
- **Configuring Quotas (`ext4` vs `XFS`):**
  - **`ext4`:** Add `usrquota,grpquota` mount options in `/etc/fstab`, initialize with `quotacheck -cugm /home`, enable with `quotaon /home`, and edit limits via `edquota` / `setquota`.
  - **`XFS`:** Uses native kernel-tracked quotas via `uquota,gquota,pquota` mount options and **`xfs_quota`** (supports directory/project quotas `pquota` ideal for container/shared volumes):
    ```bash
    sudo xfs_quota -x -c 'limit bsoft=9G bhard=10G alice' /home
    sudo xfs_quota -x -c 'report -h' /home
    ```

---

### Q12. How do Linux backup and recovery strategies work?

**Difficulty:** Intermediate | **Answer:** A resilient Linux backup strategy follows the **3-2-1 rule** (**3** copies of data, on **2** different media types, with **1** offsite/immutable copy), pairs point-in-time **snapshots** (LVM/ZFS/EBS) or database dumps with incremental file tools (**`rsync`**, **`restic`**, **`borgbackup`**), and validates backups through **automated periodic restore drills**.

- **Three Core Backup Types:**
  1. **Full Backup:** Complete copy of all selected data; simplest/fastest restore, highest storage and time cost.
  2. **Incremental Backup:** Copies only blocks/files changed since the **last backup of any type**; fastest backups and smallest storage, requires full + all incremental chains to restore (modern deduplicating tools like **`restic`** and **`borg`** make every snapshot fast and independent to restore).
  3. **Differential Backup:** Copies all changes since the **last Full backup**; needs only Full + latest Differential to restore.
- **Practical Linux Backup Commands & Consistency Tips:**
  ```bash
  # Incremental mirror preserving permissions, hardlinks, and deleting removed files
  rsync -avz --delete /etc /var/www backup-srv:/backups/web01/

  # Encrypted, deduplicated offsite backup to S3 with restic
  restic -r s3:s3.amazonaws.com/my-backup-bucket backup /etc /srv/app
  ```
  - **Application Consistency:** Never rely purely on raw file copies of running PostgreSQL/MySQL data directories without quiescing/snapshotting or using native dump tools (`pg_dump`, `pg_basebackup`, `mysqldump`)—otherwise in-flight writes can leave corrupted database files.
