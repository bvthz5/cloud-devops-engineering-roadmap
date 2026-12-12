# 03 — Linux Disks, Partitions, LVM, Filesystems & Mounts (In Exact Order)

Attaching new storage (an HDD, NVMe SSD, or Cloud EBS volume) in Linux follows a **strict 6-step engineering sequence**. Skipping or reordering steps causes unformatted device errors, accidental data wipes, or unbootable servers after reboot.

---

## 1. The Exact Storage & Mount Pipeline (Step 1 → Step 6)

```text
[1. Physical/Cloud Disk]  ──►  [2. Partition (GPT/MBR)]  ──►  [3. Optional LVM (PV→VG→LV)]
       /dev/nvme1n1                 /dev/nvme1n1p1               /dev/vg_data/lv_app
                                                                         │
[6. Verify & Persist]     ◄──  [5. Mount onto Directory]  ◄──  [4. Format Filesystem]
   /etc/fstab + mount -a         mount /dev/... /mnt/data        mkfs.xfs / mkfs.ext4
```

### Step 1: Discover the Raw Block Device
Before touching anything, inspect existing disks and mount points so you never format a live OS disk:
```bash
lsblk -f          # Tree view: devices, partitions, filesystem types, UUIDs, mountpoints
sudo fdisk -l     # Detailed disk sector geometry and partition tables
sudo blkid        # Prints exact UUID and PARTUUID for every block device
```
- **Device Naming:**
  - SATA / SAS / SCSI / VirtIO-SCSI: `/dev/sda`, `/dev/sdb` (partitions `/dev/sda1`, `/dev/sda2`)
  - NVMe SSDs (and AWS Nitro EBS): `/dev/nvme0n1`, `/dev/nvme1n1` (partitions `/dev/nvme1n1p1`)
  - Xen / Virtual Disks: `/dev/xvda`, `/dev/vda`

### Step 2: Partition the Disk (MBR vs GPT)
- **MBR (Master Boot Record):** Legacy, max **2 TB** disk size, max **4 primary partitions**.
- **GPT (GUID Partition Table):** Modern standard (required for UEFI & >2 TB disks), supports **128+ partitions** and backup partition header at the end of the disk.
```bash
sudo parted -s /dev/nvme1n1 mklabel gpt
sudo parted -s /dev/nvme1n1 mkpart primary 0% 100%
```

### Step 3: Optional LVM (Logical Volume Manager) for Flexible Resizing
LVM abstracts physical disks into resizable pools (`PV → VG → LV`):
1. **PV (Physical Volume):** `sudo pvcreate /dev/nvme1n1p1`
2. **VG (Volume Group):** `sudo vgcreate vg_data /dev/nvme1n1p1`
3. **LV (Logical Volume):** `sudo lvcreate -L 50G -n lv_app vg_data`
4. **Live Online Grow Later:** `sudo lvextend -r -L +20G /dev/vg_data/lv_app` (`-r` grows filesystem automatically!).

### Step 4: Format with a Filesystem (`mkfs`)
A raw partition/LV has no directory structure, superblock, or inodes until formatted:
- **`ext4`:** Proven general-purpose Linux filesystem, supports online grow (shrink requires unmount).
- **`xfs`:** Default on RHEL/Rocky/AlmaLinux; excels at parallel I/O and huge files; supports online grow (**cannot shrink**).
- **`btrfs` / `zfs`:** Copy-on-Write (CoW), built-in snapshots, checksums, subvolumes.
```bash
sudo mkfs.ext4 -L appdata /dev/nvme1n1p1
# or for RHEL / high-throughput databases:
sudo mkfs.xfs /dev/nvme1n1p1
```

### Step 5: Create a Mount Point & Mount the Filesystem
Unlike Windows drive letters (`C:\`, `D:\`), Linux uses a **Single-Root Unified VFS Tree (`/`)**. Mounting attaches a device's filesystem root onto an existing directory (*mount point*):
```bash
sudo mkdir -p /mnt/appdata
sudo mount /dev/nvme1n1p1 /mnt/appdata
df -hT /mnt/appdata     # Verify mounted size & filesystem type
findmnt /mnt/appdata    # Inspect exact source, target, fstype, and mount options
```
- **Common Security & Performance Mount Options (`-o`):**
  - `defaults`: `rw, suid, dev, exec, auto, nouser, async`
  - `noatime`: Skips writing access-timestamp metadata on every file read (huge SSD IOPS win!).
  - `ro`: Read-only mount.
  - `noexec,nosuid,nodev`: Essential hardening for `/tmp` and `/var/tmp` so attackers cannot execute binaries or abuse SUID files there.
  - `bind` (`mount --bind /src /dst`): Exposes an existing directory subtree at a second path without copying data.

### Step 6: Persist Across Reboots via `/etc/fstab` (Critical!)
A plain `mount` command vanishes on reboot. Always record permanent mounts in **`/etc/fstab`** using **`UUID=`** (never `/dev/sdb1`, because device letters can shift across reboots!):

```text
# <file system>                           <mount point>  <type>  <options>                  <dump> <pass>
UUID=8f1e2a4b-1234-4abc-9def-0123456789ab /mnt/appdata   ext4    defaults,noatime,nofail    0      2
```
- **6 Columns Explained in Order:**
  1. **Device:** `UUID=...` (or `/dev/mapper/vg_data-lv_app`)
  2. **Mount Point:** Target directory (`/mnt/appdata`) or `none` (for `swap`)
  3. **Filesystem Type:** `ext4`, `xfs`, `swap`, `tmpfs`, `nfs`
  4. **Mount Options:** Add **`nofail`** for secondary data/cloud disks so an absent disk never drops the server into Emergency Rescue Mode at boot!
  5. **`dump`:** Legacy backup flag (`0` on modern systems)
  6. **`fsck` Pass Order:** `0` = skip check, `1` = root `/` filesystem (checked first), `2` = all other local filesystems.
- **ALWAYS Test `/etc/fstab` Before Rebooting:**
```bash
sudo mount -a           # Mounts everything in fstab and immediately surfaces syntax/UUID errors
sudo findmnt --verify   # Static validator for /etc/fstab options and targets
```

---

## 2. Virtual & Special Memory Filesystems in Linux (Mount Order at Boot)

Not every mount comes from a physical disk! Linux mounts virtual kernel filesystems during boot:

| Mount Point | Filesystem Type | Backing Store | Purpose |
|---|---|---|---|
| **`/`** | `ext4` / `xfs` | Root block device | Base OS filesystem mounted first (`initramfs` → `systemd`) |
| **`/proc`** | `procfs` | Kernel RAM | Live process & kernel state (`/proc/meminfo`, `/proc/<PID>/`) |
| **`/sys`** | `sysfs` | Kernel RAM | Hardware devices, PCIe buses, block queues, cgroups (`/sys/fs/cgroup`) |
| **`/dev`** | `devtmpfs` | Kernel RAM | Device nodes (`/dev/sda`, `/dev/null`, `/dev/nvme0n1`) |
| **`/dev/shm`** | `tmpfs` | RAM (+ Swap) | POSIX shared memory segment (default 50% of host RAM) |
| **`/run`** | `tmpfs` | RAM (+ Swap) | Ephemeral runtime PIDs, sockets (`/run/docker.sock`), cleared on reboot |
| **`/tmp`** | `ext4` or `tmpfs` | Disk or RAM | Temporary scratch space |

> **`tmpfs` vs `ramfs`:** **`tmpfs`** enforces a strict `size=` limit (default 50% RAM), reports accurate usage in `df -h`, and can swap out under pressure. **`ramfs`** has *no size limit*—filling a `ramfs` mount can consume 100% of physical RAM and freeze the kernel!

---

## 3. Safe Unmounting & "Target Is Busy" Troubleshooting

```bash
sudo umount /mnt/appdata
```
If Linux responds **`umount: /mnt/appdata: target is busy`**:
1. **Never pull the disk!** A shell `cd` or open file inside `/mnt/appdata` holds a kernel reference.
2. Find the offending PID:
   ```bash
   sudo lsof +f -- /mnt/appdata
   sudo fuser -vm /mnt/appdata
   ```
3. Stop the process or `cd /`, then `umount /mnt/appdata`.
4. Emergency network mount hang (e.g., severed NFS): use **`umount -f -l /mnt/nfs`** (lazy unmount detaches the directory tree immediately while cleaning references once I/O clears).
