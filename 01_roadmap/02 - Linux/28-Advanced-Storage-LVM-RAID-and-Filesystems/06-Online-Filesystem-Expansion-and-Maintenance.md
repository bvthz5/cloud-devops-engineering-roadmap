# 06 — Online Filesystem Expansion, Maintenance & Disk Quotas

In cloud infrastructure, applications cannot be stopped for hours just to expand a database volume. Resizing disks and filesystems online without unmounting—and enforcing per-user/per-directory disk quotas—are essential storage operations.

---

## 1. Step-by-Step Online Cloud Disk Expansion Runbook

When you increase a disk from 50GB to 100GB in AWS EBS, GCP Persistent Disk, or VMware:

### Step 1: Rescan the SCSI/NVMe Bus
Tell the Linux kernel to re-read the disk size without rebooting:
```bash
# For SCSI/SATA:
echo 1 | sudo tee /sys/class/block/sda/device/rescan

# For NVMe (Automatic in modern kernels, or run):
sudo nvme ns-rescan /dev/nvme0
```

### Step 2: Resize the Partition Table (if partitioned)
```bash
# Expand partition 1 of /dev/sda to fill available space
sudo growpart /dev/sda 1
```

### Step 3: Expand LVM (if using LVM)
```bash
# Resize Physical Volume
sudo pvresize /dev/sda1

# Extend Logical Volume to consume 100% of remaining free space
sudo lvextend -l +100%FREE /dev/vg_production/lv_app
```

### Step 4: Expand the Filesystem Online (Live Mount!)
```bash
# If ext4:
sudo resize2fs /dev/vg_production/lv_app

# If XFS (Target MUST be the MOUNT POINT, not the device path!):
sudo xfs_growfs /opt/app
```

---

## 2. Linux Disk Quotas (Preventing Disk Exhaustion)

On multi-user hosts, build runners, or shared storage servers, a single runaway script or user uploading huge logs can fill a partition to 100% and crash the system. **Disk Quotas** enforce per-user, per-group, or per-directory storage caps at the kernel filesystem level.

### Core Quota Concepts

| Concept | Definition | Real-World Behavior |
|---|---|---|
| **Block Quota** | Limits total **disk space** consumed (measured in 1 KB blocks on `ext4` or human-readable `m`/`g` on XFS). | Stops a user from writing a 100 GB log file on `/home`. |
| **Inode Quota** | Limits total **number of files & directories** created, regardless of file size. | Stops a broken app from generating 5 million 0-byte temp files that exhaust inodes (`df -i`). |
| **Soft Limit** | Warning threshold that **may be temporarily exceeded** during a configurable grace period. | Triggers warning (`Disk quota exceeded`), giving the user time to clean up. |
| **Hard Limit** | **Absolute ceiling** enforced immediately by the kernel (`EDQUOT` write failure). | Cannot ever be crossed, even for a single extra byte. |
| **Grace Period** | Countdown timer (default **7 days**) triggered when a user crosses the soft limit. | Once expired without dropping below the soft limit, the soft limit turns into a hard limit. |

```
Usage: 0 GB ──────────────► [ Soft Limit: 5 GB ] ──(7-day Grace Period)──► [ Hard Limit: 6 GB ]
                            │ Writes allowed + warning                     │ Kernel blocks ALL writes!
```

---

### Part A: Disk Quotas on `ext4`

```bash
# 1. Install quota management utilities
sudo apt-get install -y quota

# 2. Enable usrquota and grpquota mount options in /etc/fstab
# Example /etc/fstab line:
# UUID=xxxx-xxxx  /home  ext4  defaults,usrquota,grpquota  0  2

# 3. Remount the filesystem to activate quota support (and verify with findmnt)
sudo mount -o remount /home
findmnt -no OPTIONS /home

# 4. Initialize quota database files (aquota.user and aquota.group)
# -c = create new quota files, -u = user, -g = group, -m = skip read-only remount
sudo quotacheck -cugm /home

# 5. Turn quota enforcement ON
sudo quotaon -avug

# 6. Interactive editor to assign limits to user 'alice'
sudo edquota -u alice

# 7. Non-interactive automation with setquota (best for Ansible/scripts!)
# Syntax: setquota -u <user> <block-soft-KB> <block-hard-KB> <inode-soft> <inode-hard> <mount>
# Example: 5 GB soft, 6 GB hard, 50,000 soft inodes, 60,000 hard inodes
sudo setquota -u alice 5242880 6291456 50000 60000 /home

# 8. Adjust default grace period (e.g., 3 days instead of 7)
sudo edquota -t

# 9. Audit current quota usage across all filesystems
sudo repquota -a -s     # -s shows human-readable sizes (K/M/G)
quota -us alice         # Check a specific user
```

---

### Part B: Disk Quotas on `XFS` (User, Group & Directory/Project Quotas)

XFS tracks quotas natively inside its internal B-tree metadata—you do **not** run `quotacheck` or `quotaon`, and XFS additionally supports **Project Quotas (`pquota`)** to cap an entire directory tree regardless of file ownership (widely used by container runtimes like `overlay2` on XFS!).

> **Important:** XFS quota mount options (`uquota`, `gquota`, `pquota`) **cannot** be enabled via `mount -o remount`; they must be specified at initial mount time (in `/etc/fstab` followed by unmount/mount, or `rootflags=uquota,gquota` in GRUB for an XFS `/` root).

```bash
# 1. /etc/fstab entry for XFS with user, group, and project quotas enabled
# Note: Modern Linux 5.x+ kernels support uquota, gquota, and pquota simultaneously
# UUID=yyyy-yyyy  /data  xfs  defaults,uquota,gquota,pquota  0  0

# 2. Verify active XFS quota state
sudo xfs_quota -x -c 'state' /data

# 3. Enforce per-user block & inode quotas
sudo xfs_quota -x -c 'limit -u bsoft=5g bhard=6g isoft=50000 ihard=60000 alice' /data

# 4. Enforce per-group quotas
sudo xfs_quota -x -c 'limit -g bsoft=20g bhard=25g developers' /data

# 5. Enforce a Project (Directory) Quota on /data/uploads (Project ID 101)
echo "101:/data/uploads" | sudo tee -a /etc/projects
echo "uploads:101"       | sudo tee -a /etc/projid
sudo xfs_quota -x -c 'project -s uploads' /data
sudo xfs_quota -x -c 'limit -p bsoft=10g bhard=12g uploads' /data

# 6. Configure grace timer (e.g., 48 hours for user block soft limits)
sudo xfs_quota -x -c 'timer -u -b 48h' /data

# 7. Generate a human-readable report across users, groups, and projects
sudo xfs_quota -x -c 'report -h' /data
sudo xfs_quota -x -c 'report -pbih' /data   # Project blocks + inodes, human-readable
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Network Storage NFS and iSCSI in Cloud](./05-Network-Storage-NFS-and-iSCSI-in-Cloud.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
