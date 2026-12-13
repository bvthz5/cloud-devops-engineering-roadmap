# Essential Linux Break-Fix: Disk Full, Inodes, LVM & Storage Scenarios

> **Interview Focus:** Real-world storage incident response, kernel VFS/filesystem mechanics, diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 1: Server Reports "No space left on device"

### 🚨 The Production Scenario
An application server stops accepting writes—deployments fail, database transactions abort, and `systemd` services crash with `ENOSPC: No space left on device`. Monitoring alerts that the `/var` filesystem (or root `/` filesystem) has hit `100%` utilization.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Linux filesystems allocate data blocks inside fixed-size mountpoints. When all available non-reserved blocks on `/var` are consumed—commonly by runaway application logs, unrotated `systemd-journald` binary journals, or cached package manager artifacts (`dnf`/`yum`/`apt`)—the VFS `write()` syscall returns `-ENOSPC`. Note that `ext4` reserves 5% of blocks for `root` by default (`mke2fs -m 5`), meaning non-root service accounts hit `ENOSPC` when `df` shows `95%` used (`0` bytes `Avail`), while `root` can still write the last 5%.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Identify which exact mountpoint and filesystem type is full (`df -hT`) rather than assuming `/`.
- Step 2: Drill down directory sizes within the affected mountpoint without crossing into other filesystems (`du -xh --max-depth=1 /var`).
- Step 3: Locate large individual files (>500 MB) on that single filesystem (`find /var -xdev -type f -size +500M`).
- Step 4: Check `systemd-journald` disk usage and safely vacuum old journal logs rather than deleting active binary `.journal` files with `rm`.
- Step 5: Clear stale package caches (`dnf clean all`) and rotate/compress or truncate oversized application logs while ensuring `logrotate` is fixed so the outage does not recur.

### 💻 Exact Diagnostic & Remediation Commands
```bash
df -hT
du -xh --max-depth=1 /var | sort -rh
find /var -xdev -type f -size +500M -exec ls -lh {} +
journalctl --disk-usage
sudo journalctl --vacuum-size=500M
sudo dnf clean all
```

### 🔍 Command & Flag Breakdown
- `df -hT`: `-h` prints human-readable sizes (GB/MB), `-T` prints the filesystem type (`xfs`, `ext4`, `tmpfs`).
- `du -xh --max-depth=1 /var | sort -rh`: `-x` stays on the `/var` filesystem without crossing other mountpoints, `-h` displays human-readable sizes, `--max-depth=1` limits output to immediate subdirectories; `sort -rh` reverses (`-r`) human-numeric (`-h`) order so the largest directories appear first.
- `find /var -xdev -type f -size +500M -exec ls -lh {} +`: `-xdev` prevents descending into other mounted filesystems, `-type f` matches regular files only, `-size +500M` matches files larger than 500 MiB, `-exec ls -lh {} +` lists matched files with human-readable sizes and timestamps.
- `journalctl --disk-usage`: `--disk-usage` prints total disk space currently consumed by archived and active `systemd` journal files.
- `sudo journalctl --vacuum-size=500M`: `--vacuum-size=500M` removes oldest archived journal files until total journal disk usage drops below 500 MiB.
- `sudo dnf clean all`: `clean all` purges cached package metadata and downloaded RPM packages from `/var/cache/dnf`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "First, I run `df -hT` to confirm which mountpoint and filesystem type is out of space, remembering that `ext4` reserves 5% for root by default so apps fail before root does. Next, I narrow down the culprit inside that single filesystem using `du -xh --max-depth=1 /var | sort -rh` and `find /var -xdev -type f -size +500M` so I don't traverse into mounted subvolumes or `/proc`. If `journalctl --disk-usage` shows huge journals, I shrink them cleanly with `journalctl --vacuum-size=500M` and clear package caches with `dnf clean all` rather than `rm -rf`-ing active logs. Finally, I check `logrotate` configuration so the disk doesn't fill right back up."

---

## 📌 Scenario 2: `df` Shows Disk 100% Full, but `du` Adds Up to Much Less

### 🚨 The Production Scenario
Alerting fires for `/` or `/var` at `100%` capacity in `df -h`. An engineer runs `du -sh /*` and finds only 18 GB of files on a 50 GB volume. Someone already ran `rm -f /var/log/app.log` earlier to free space, yet `df` still reports `100%` used and the application still fails with `No space left on device`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
In Linux/POSIX, `rm` (`unlink()`) only removes the directory entry (filename-to-inode link). The kernel tracks two reference counters per inode: the on-disk link count (`i_nlink`) and the in-memory open file descriptor count across processes. Until **both** reach zero, the filesystem driver will not deallocate the inode's data blocks. When an engineer deletes an active log file while a daemon still holds an open file descriptor (`fd`) to it, `du` (which walks directory trees) can no longer see the file, whereas `df` (which reads filesystem superblock block-allocation counters via `statfs()`) still counts every block held by that unlinked open inode.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Confirm the discrepancy between `df -h` (superblock block usage) and `du -xh --max-depth=1` (visible directory tree usage).
- Step 2: Query the kernel for unlinked files still held open by running processes using `lsof +L1` (link count < 1) or `lsof | grep deleted`.
- Step 3: Identify the owning PID, service name, file descriptor number (`FD` column), and held byte size (`SIZE/OFF`).
- Step 4: If a brief service restart is acceptable, restart the owning `systemd` service so the process closes the FD and the kernel immediately reclaims the blocks.
- Step 5: If restarting the process is unsafe (e.g., an active database or stateful monolith), truncate the open file descriptor directly via `/proc/<PID>/fd/<FD>` to zero bytes without killing the process, then fix log rotation (`copytruncate` or `postrotate` signal).

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo lsof +L1
sudo lsof | grep -i deleted
sudo systemctl restart myapp.service
sudo sh -c ': > /proc/1428/fd/4'
```

### 🔍 Command & Flag Breakdown
- `sudo lsof +L1`: `+L1` lists all open files whose link count (`NLINK`) is less than 1 (unlinked/deleted files still held open in memory).
- `sudo lsof | grep -i deleted`: pipes all open file descriptors through `grep -i deleted` (case-insensitive match for `(deleted)` markers when `+L` is unavailable).
- `sudo systemctl restart myapp.service`: gracefully stops and restarts `myapp.service`, closing its file descriptors so the kernel immediately deallocates the orphaned blocks.
- `sudo sh -c ': > /proc/1428/fd/4'`: runs a root shell (`sh -c`) where the null command `:` with `>` truncates the inode referenced by PID `1428`'s file descriptor `4` to 0 bytes in-place without restarting the process.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When `df` shows 100% full but `du` shows far less usage, it almost always means an unlinked-but-open file—someone deleted a large active log with `rm` without restarting or signaling the process. Because `unlink()` only removes the directory entry, the kernel keeps the data blocks allocated until the last open file descriptor closes. I confirm this immediately with `lsof +L1` or `lsof | grep deleted` to find the PID, FD number, and size. If the service can tolerate a restart, `systemctl restart` releases the FD cleanly; if I can't restart the process in production, I truncate the open descriptor via `: > /proc/<PID>/fd/<FD>` to reclaim the blocks immediately, then update `logrotate` to send a reload signal or use `copytruncate`."

---

## 📌 Scenario 3: `df -h` Shows Free Space, Yet File Creation Fails ("No space left on device")

### 🚨 The Production Scenario
A server fails to create temporary files, PID files, or session files, logging `cannot create temp file: No space left on device`. Running `df -h` shows the filesystem is only `42%` full with `58 GB` free.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Every file, directory, symlink, or socket consumes one **inode** (metadata structure storing permissions, ownership, timestamps, and block pointers). On filesystems like `ext4`, the total inode count is fixed at `mkfs` time (`bytes-per-inode` ratio). When millions of tiny files (e.g., PHP sessions, mail queues, failed cron outputs in `/var/spool`, or uncleaned `/tmp` cache fragments) are created, `100%` of inodes (`IUse% = 100%`) are exhausted long before data blocks fill up, causing `open(..., O_CREAT)` and `mkdir()` to return `ENOSPC`. (Note: XFS allocates inodes dynamically up to `imaxpct`, though `ext4` has a hard static limit.)

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check inode utilization across all mounted filesystems using `df -i`.
- Step 2: Identify which mountpoint shows `100%` `IUse%` (`IFree = 0`).
- Step 3: Locate the directory subtree hoarding millions of files using `du --inodes` (or `find` counting files per subdirectory).
- Step 4: Inspect sample filenames in the offending directory to verify they are safe-to-purge junk/session/spool files rather than critical application data.
- Step 5: Delete the stale files efficiently using `find ... -delete` (avoiding `rm *`, which hits `Argument list too long` due to shell `ARG_MAX` expansion) and fix the cleanup job/TTL.

### 💻 Exact Diagnostic & Remediation Commands
```bash
df -i
sudo du --inodes -x --max-depth=2 /var | sort -rh | head -n 15
sudo find /var/spool/clientmqueue -xdev -type f -mtime +7 -delete
```

### 🔍 Command & Flag Breakdown
- `df -i`: `-i` reports inode counts (`Inodes`, `IUsed`, `IFree`, `IUse%`) instead of 1K/human block usage.
- `sudo du --inodes -x --max-depth=2 /var | sort -rh | head -n 15`: `--inodes` counts inode usage instead of byte sizes, `-x` stays on the `/var` filesystem, `--max-depth=2` summarizes two levels deep; `sort -rh` orders largest counts first and `head -n 15` prints the top 15 directories.
- `sudo find /var/spool/clientmqueue -xdev -type f -mtime +7 -delete`: `-xdev` stays on one filesystem, `-type f` selects regular files only, `-mtime +7` matches files older than 7 days, and `-delete` removes matched files directly via `unlinkat()` without spawning `rm` or overflowing shell `ARG_MAX`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a host throws `No space left on device` while `df -h` shows plenty of free gigabytes, I immediately run `df -i` to check for inode exhaustion. Millions of tiny files—like orphaned session files, `/var/spool` mail queues, or uncleaned cache shards—consume 100% of a filesystem's fixed inode table on `ext4`. I find the offending directory with `du --inodes -x --max-depth=2 /var | sort -rh`, verify the files are safe to purge, and remove them with `find ... -type f -delete` instead of `rm *` so I don't hit `Argument list too long`."

---

## 📌 Scenario 4: `/app` Logical Volume Is Full — Extend Online Without Downtime

### 🚨 The Production Scenario
The `/app` filesystem mounted on `/dev/mapper/vg_data-lv_app` reaches `98%` capacity during peak business hours. A new 20 GB block disk (`/dev/sdb`) has just been attached by the hypervisor/cloud team. You must expand `/app` online with zero application downtime. Additionally, a junior engineer previously ran `lvextend` without resizing the filesystem and asks why `df -h` still shows the old capacity.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Linux LVM abstracts physical disks into three layers: **Physical Volumes (PVs)** → **Volume Groups (VGs)** → **Logical Volumes (LVs)**, on top of which sits a **Filesystem** (`xfs` or `ext4`).
- Extending the LV (`lvextend`) only grows the virtual block device boundary inside the Device Mapper metadata; the filesystem superblock (`xfs` / `ext4`) still records the original block count until explicitly grown (`xfs_growfs` for XFS, `resize2fs` for ext4).
- Passing `-r` (`--resizefs`) to `lvextend` automatically invokes `fsadm` to call `xfs_growfs` or `resize2fs` online after extending the LV.
- Note that XFS **can only be grown online, never shrunk**, whereas `ext4` can grow online and shrink only offline (`umount` + `e2fsck` + `resize2fs`).

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Verify current VG free space (`vgs`), LV path (`lvs`), and filesystem type (`df -hT /app`).
- Step 2: Confirm the newly attached raw disk (`/dev/sdb`) via `lsblk` and initialize it as an LVM Physical Volume (`pvcreate`).
- Step 3: Add the new PV into the target Volume Group (`vgextend vg_data /dev/sdb`).
- Step 4: Extend the Logical Volume and filesystem together online in one atomic step (`lvextend -L +10G -r /dev/vg_data/lv_app`).
- Step 5: If `lvextend` was previously run *without* `-r`, run `xfs_growfs /app` (for XFS) or `resize2fs /dev/vg_data/lv_app` (for ext4), and confirm the new size with `df -hT /app`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
df -hT /app
sudo vgs
sudo lvs
lsblk
sudo pvcreate /dev/sdb
sudo vgextend vg_data /dev/sdb
sudo lvextend -L +10G -r /dev/vg_data/lv_app
# If -r was omitted earlier:
sudo xfs_growfs /app
sudo resize2fs /dev/vg_data/lv_app
```

### 🔍 Command & Flag Breakdown
- `df -hT /app`: `-h` shows human-readable sizes, `-T` reveals whether `/app` is `xfs` or `ext4`, and `/app` filters to that mountpoint.
- `sudo vgs`: displays Volume Group summary including total size (`VSize`) and unallocated free extents (`VFree`).
- `sudo lvs`: displays Logical Volume names, VG membership, attributes, and current LV sizes (`LSize`).
- `lsblk`: lists block devices and partitions to confirm `/dev/sdb` is detected and unused.
- `sudo pvcreate /dev/sdb`: writes an LVM Physical Volume label/metadata header onto `/dev/sdb`.
- `sudo vgextend vg_data /dev/sdb`: adds the Physical Volume `/dev/sdb` into the existing `vg_data` Volume Group, increasing `VFree`.
- `sudo lvextend -L +10G -r /dev/vg_data/lv_app`: `-L +10G` adds 10 GiB to the LV (use `-l +100%FREE` for all remaining VG space), and `-r` (`--resizefs`) automatically resizes the underlying filesystem online.
- `sudo xfs_growfs /app`: expands an online XFS filesystem mounted at `/app` to fill the expanded LV (takes mountpoint, not device path on older versions).
- `sudo resize2fs /dev/vg_data/lv_app`: expands an online `ext4` filesystem to match the new size of `/dev/vg_data/lv_app`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "To extend `/app` online without downtime, I first inspect `df -hT /app`, `vgs`, and `lvs` to verify the VG and filesystem type. After confirming the new disk `/dev/sdb` with `lsblk`, I initialize it with `pvcreate /dev/sdb`, add it to the group with `vgextend vg_data /dev/sdb`, and extend both the block device and filesystem together using `lvextend -L +10G -r /dev/vg_data/lv_app`. If someone forgot `-r` and `df -h` still shows the old size, it's because `lvextend` only enlarged the block device—the filesystem superblock hasn't been expanded yet, which I fix online with `xfs_growfs /app` for XFS or `resize2fs /dev/vg_data/lv_app` for ext4."

---

## 📌 Scenario 5: A Filesystem Suddenly Becomes Read-Only

### 🚨 The Production Scenario
An application begins throwing `Read-only file system` (`EROFS`) errors when writing to `/data`. Nobody changed permissions or ran `mount -o remount,ro`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
When the Linux kernel detects underlying storage I/O errors (SAN/EBS disconnect, bad sectors, controller resets, NVMe timeouts) or filesystem metadata corruption (broken journal/B-tree/inode checksum mismatch), the filesystem driver executes its error policy—most commonly `errors=remount-ro` in `/etc/fstab` or superblock defaults—and immediately transitions the mount to read-only (`ro`) in VFS to prevent silent data corruption. Forcing `mount -o remount,rw` without diagnosing the hardware/journal error will fail or cause severe corruption.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check active mount flags (`mount | grep " ro,"`) or `/proc/mounts` to confirm the filesystem flipped to `ro`.
- Step 2: Inspect the kernel ring buffer (`dmesg -T`) for I/O errors, SCSI/NVMe resets, or `ext4`/`XFS` metadata corruption messages.
- Step 3: Check underlying disk/SAN health (`smartctl` on bare metal, cloud volume health/attachment metrics, multipath status).
- Step 4: Stop services using `/data`, cleanly `umount /data` (do not run `fsck` or `xfs_repair` on a mounted filesystem!).
- Step 5: Run filesystem repair (`fsck -y` for ext4 or `xfs_repair` for XFS), then remount read-write and verify application writes.

### 💻 Exact Diagnostic & Remediation Commands
```bash
mount | grep -E '\bro\b'
dmesg -T | grep -iE "error|read-only|I/O|ext4|xfs|nvme|scsi" | tail -n 30
sudo systemctl stop app.service
sudo umount /data
sudo fsck -y /dev/vg_data/lv_data
# For XFS filesystems instead of fsck:
sudo xfs_repair /dev/vg_data/lv_data
sudo mount /data
```

### 🔍 Command & Flag Breakdown
- `mount | grep -E '\bro\b'`: lists mounted filesystems and filters with extended regex (`-E`) word boundaries (`\b`) for the `ro` (read-only) mount option.
- `dmesg -T | grep -iE "error|read-only|I/O|ext4|xfs|nvme|scsi" | tail -n 30`: `-T` prints human-readable local timestamps on kernel ring-buffer messages; `grep -iE` matches storage/filesystem fault signatures case-insensitively; `tail -n 30` shows the latest 30 entries.
- `sudo systemctl stop app.service`: stops the application holding open files on `/data` so the volume can be unmounted cleanly.
- `sudo umount /data`: unmounts `/data` because running repair tools on a mounted read-write filesystem causes corruption.
- `sudo fsck -y /dev/vg_data/lv_data`: checks and repairs an unmounted `ext4` (or `ext2`/`ext3`) filesystem; `-y` automatically answers "yes" to repair prompts.
- `sudo xfs_repair /dev/vg_data/lv_data`: replays/repairs metadata on an unmounted XFS filesystem (use `-L` only as a last resort if a corrupted log blocks repair, as it zeroes the journal).
- `sudo mount /data`: remounts `/data` using its `/etc/fstab` entry (typically `rw`) after verification.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A filesystem flipping to read-only mid-flight is a protective kernel mechanism—usually triggered by `errors=remount-ro` when the kernel hits disk I/O timeouts, SAN disconnects, or metadata corruption. I never blindly force `remount,rw`. Instead, I confirm the `ro` flag in `mount` and immediately check `dmesg -T` for SCSI/NVMe I/O errors or filesystem corruption traces. After confirming underlying hardware or cloud volume health, I stop the consuming service, cleanly `umount` the filesystem, and run `fsck -y` for ext4 or `xfs_repair` for XFS before remounting."

---

## 📌 Scenario 6: After Editing `/etc/fstab`, Server Boots Into Emergency Mode

### 🚨 The Production Scenario
After adding a new data disk to `/etc/fstab` and rebooting the VM, the server fails to come up on the network. The hypervisor/cloud serial console displays `You are in emergency mode. Give root password for maintenance`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
During boot, `systemd-fstab-generator` parses `/etc/fstab` and creates dynamic `.mount` units pulled in by `local-fs.target`. If an entry contains a typo, a nonexistent device path (`/dev/sdb1` renumbered after reboot), a wrong `UUID`, an invalid mount option, or a missing external disk without the `nofail` option, `local-fs.target` fails and `systemd` isolates to `emergency.target` with the root filesystem often mounted read-only (`/`)—halting `sshd` and all multi-user services.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Log into the emergency shell via console using the `root` password.
- Step 2: Inspect boot failure logs with `journalctl -xb` to pinpoint the exact failing `.mount` unit or `/etc/fstab` line.
- Step 3: If `/` is mounted read-only, remount `/` as read-write (`mount -o remount,rw /`) so `/etc/fstab` can be edited.
- Step 4: Verify exact block device UUIDs and filesystem types with `blkid` and fix `/etc/fstab` (using `UUID=...`, correct filesystem type, and `nofail` for non-critical data mounts).
- Step 5: Reload `systemd`'s generated mount units (`systemctl daemon-reload`), test with `mount -a` (must exit 0 with no errors), and reboot.

### 💻 Exact Diagnostic & Remediation Commands
```bash
journalctl -xb | grep -iE "failed|mount|fstab|dependency"
mount -o remount,rw /
blkid
vi /etc/fstab
systemctl daemon-reload
mount -a
systemctl reboot
```

### 🔍 Command & Flag Breakdown
- `journalctl -xb | grep -iE "failed|mount|fstab|dependency"`: `-x` adds explanatory catalog text to log messages, `-b` limits logs to the current failed boot; `grep -iE` filters for mount/fstab failure causes.
- `mount -o remount,rw /`: `-o remount,rw` remounts the root filesystem `/` as read-write if emergency mode left it read-only.
- `blkid`: prints block device attributes (`UUID`, `TYPE`, `PARTUUID`) so `/etc/fstab` references immutable UUIDs instead of volatile `/dev/sdX` names.
- `vi /etc/fstab`: opens `/etc/fstab` to fix typos, replace `/dev/sdX` with `UUID=...`, or append `defaults,nofail` on non-root disks so future disk failures don't block boot.
- `systemctl daemon-reload`: regenerates `systemd` `.mount` units from the updated `/etc/fstab`.
- `mount -a`: attempts to mount every entry in `/etc/fstab` not marked `noauto`; never reboot after editing `fstab` until `mount -a` succeeds cleanly.
- `systemctl reboot`: performs a clean reboot into the default target once `mount -a` verifies `/etc/fstab`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a server drops into emergency mode after an `/etc/fstab` change, it means `systemd`'s generated `.mount` unit failed during `local-fs.target`—usually due to a typo, a stale `/dev/sdX` name that shifted on reboot, or a missing non-root disk lacking `nofail`. From the console, I inspect `journalctl -xb` to spot the failing mount unit, run `mount -o remount,rw /` if root is read-only, and check real identifiers with `blkid`. I fix `/etc/fstab` using `UUID=` and add `nofail` for non-critical volumes, then always run `systemctl daemon-reload` and `mount -a` before rebooting so I know the boot won't stall again."

---

## 📌 Scenario 7: Application Writes to `/data`, and Files Disappear After a Reboot

### 🚨 The Production Scenario
An engineer deploys an ETL script writing 40 GB of output files into `/data/exports`. Before a planned kernel patch reboot, `ls /data/exports` shows all the files. After the reboot, `/data/exports` appears completely empty—yet `df -h /` shows the root `/` filesystem is unexpectedly 40 GB fuller than before.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
In Linux VFS, a mountpoint (`/data`) is simply an ordinary directory on the parent filesystem (`/`). When the ETL job ran **before** the dedicated disk for `/data` was mounted (or when `/data` had been unmounted manually), writes to `/data/exports` landed directly inside the `/data` directory on the **root `/` filesystem**. When the server rebooted and `/etc/fstab` mounted the external block device onto `/data`, the VFS overlaid the mounted filesystem on top of `/data`, **hiding** the underlying `/data/exports` directory on `/`—making the files "disappear" while still consuming 40 GB on `/`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Verify whether `/data` is currently backed by a separate mountpoint (`findmnt /data` or `df -hT /data`).
- Step 2: Check for large hidden data under `/` without unmounting `/data` in production by bind-mounting `/` to a temporary inspection directory (`mount --bind / /mnt/root_check`).
- Step 3: Inspect `/mnt/root_check/data`—if the "missing" 40 GB of files are there, they were written onto `/` while `/data` was unmounted.
- Step 4: Stop the application if needed, move/sync those hidden files onto the real mounted `/data` volume (`rsync -avh --remove-source-files`), and clean up the bind mount (`umount /mnt/root_check`).
- Step 5: Prevent recurrence by adding a `systemd` unit dependency (`RequiresMountsFor=/data` or `ConditionPathIsMountPoint=/data`) or making the underlying `/data` directory immutable (`chattr +i /data`) while unmounted.

### 💻 Exact Diagnostic & Remediation Commands
```bash
findmnt /data
sudo mkdir -p /mnt/root_check
sudo mount --bind / /mnt/root_check
sudo du -sh /mnt/root_check/data
sudo ls -la /mnt/root_check/data/exports
sudo rsync -avh --remove-source-files /mnt/root_check/data/ /data/
sudo umount /mnt/root_check
sudo rmdir /mnt/root_check
```

### 🔍 Command & Flag Breakdown
- `findmnt /data`: displays the active mount source, filesystem type, and mount options for `/data` (returns nothing if unmounted).
- `sudo mkdir -p /mnt/root_check`: `-p` creates the temporary inspection directory safely without failing if parents exist.
- `sudo mount --bind / /mnt/root_check`: `--bind` exposes the raw root `/` filesystem tree (without child submounts like `/data`) at `/mnt/root_check`, revealing files hidden underneath mountpoints without unmounting `/data`.
- `sudo du -sh /mnt/root_check/data`: `-s` summarizes total size, `-h` prints human-readable units of the hidden directory inside `/`.
- `sudo ls -la /mnt/root_check/data/exports`: `-l` long format, `-a` shows all entries including dotfiles inside the hidden folder.
- `sudo rsync -avh --remove-source-files /mnt/root_check/data/ /data/`: `-a` archive mode (preserves permissions/timestamps), `-v` verbose, `-h` human-readable, `--remove-source-files` safely moves files from the `/` shadow directory onto the real `/data` disk and removes the originals once verified.
- `sudo umount /mnt/root_check`: detaches the temporary bind mount.
- `sudo rmdir /mnt/root_check`: removes the empty temporary directory.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When files in `/data` vanish after a reboot while `/` stays bloated, it means the application wrote to `/data` while the `/data` block device wasn't mounted—so the files landed on the root filesystem and were later shadowed when `/etc/fstab` mounted the real disk over `/data`. Instead of taking `/data` offline, I use `mount --bind / /mnt/root_check` to inspect the raw root filesystem beneath active mounts. Once I confirm the hidden files in `/mnt/root_check/data`, I move them onto the real `/data` mount with `rsync --remove-source-files`, unmount the bind mount, and guard against recurrence by adding `RequiresMountsFor=/data` to the app's `systemd` unit or setting `chattr +i /data` when unmounted."

---

## 📌 Scenario 8: NFS Mount in `/etc/fstab` Hangs Boot & `autofs` Home Directories Not Showing

### 🚨 The Production Scenario
Two related NFS issues hit a fleet of compute nodes:
1. A node with a new static NFS share in `/etc/fstab` hangs indefinitely during boot whenever the NFS server is unreachable or slow to respond.
2. On another node configured with `autofs` for `/home/<user>` NFS home directories, running `ls /home` returns empty output, and engineers assume `autofs` failed to mount the shares.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
1. **Static `/etc/fstab` NFS hang:** Without `_netdev`, `systemd` treats an `/etc/fstab` entry as a local block device and tries mounting it before `network-online.target` is ready—or hangs boot indefinitely (`hard` mount default) if the NFS server is down and `nofail` / `x-systemd.mount-timeout` aren't configured.
2. **`autofs` on-access behavior:** `autofs` does **not** pre-mount every remote home directory at boot. By design, `autofs` intercepts VFS directory lookups on `/home` (`automount` kernel module) and mounts `/home/alice` **only on-demand** when a process explicitly accesses `/home/alice` (unless `browse` / `--ghost` mode is enabled in `/etc/auto.master`). Therefore, an empty `ls /home` is normal until someone accesses `/home/<username>`. If direct access to `/home/<username>` still fails, the culprit is either `autofs.service` stopped, an invalid map in `/etc/auto.master` / `/etc/auto.home`, DNS/NFS export failure, or missing `nfs-utils`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: For `/etc/fstab` NFS mounts, ensure options include `_netdev,nofail,x-systemd.automount,x-systemd.mount-timeout=15` (and `soft` or `intr` where appropriate) so networking starts first and a dead NFS server never bricks boot.
- Step 2: For `autofs`, check `systemctl status autofs` and verify active maps in `/etc/auto.master` and `/etc/auto.home`.
- Step 3: Test on-demand mounting explicitly by accessing the exact user subdirectory (`ls -la /home/jdoe`), rather than just `ls /home`.
- Step 4: Verify NFS server export reachability (`showmount -e <nfs-server>`) and test a manual mount if `autofs` fails (`mount -t nfs ...`).
- Step 5: Reload `autofs` (`systemctl restart autofs`) or `systemd` mount units (`systemctl daemon-reload`) and verify active mounts with `mount | grep nfs`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
grep nfs /etc/fstab
# Recommended /etc/fstab entry options: _netdev,nofail,x-systemd.automount,x-systemd.mount-timeout=15
sudo systemctl status autofs
cat /etc/auto.master /etc/auto.home
showmount -e nfs-server.internal
ls -la /home/jdoe
mount | grep -E "nfs|autofs"
sudo systemctl restart autofs
```

### 🔍 Command & Flag Breakdown
- `grep nfs /etc/fstab`: inspects `/etc/fstab` NFS entries to verify whether `_netdev` and `nofail` are present.
- `sudo systemctl status autofs`: checks whether the `autofs` daemon is active and displays recent automounter errors.
- `cat /etc/auto.master /etc/auto.home`: prints the master automount map and indirect home-directory map (`* -rw,nfsvers=4 nfs-server:/exports/home/&`).
- `showmount -e nfs-server.internal`: `-e` queries the NFS server's export list to confirm the share exists and is allowed for this client IP/subnet.
- `ls -la /home/jdoe`: accesses the specific mount key (`jdoe`) to trigger `autofs` on-demand mounting and verify permissions/contents.
- `mount | grep -E "nfs|autofs"`: filters active kernel mounts for `autofs` trigger points and live `nfs`/`nfs4` connections.
- `sudo systemctl restart autofs`: reloads updated automount maps and restarts the `autofs` daemon.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "For static NFS entries in `/etc/fstab`, boot hangs happen when `_netdev` and `nofail` are missing—`systemd` either attempts the mount before the network stack is up or blocks `local-fs.target` waiting for an unreachable NFS server. Adding `_netdev,nofail,x-systemd.automount,x-systemd.mount-timeout=15` ensures network readiness and prevents boot lockups. As for `autofs` home directories not appearing in `ls /home`, that's usually expected because `autofs` mounts indirect keys lazily on access unless `browse` mode is enabled. I test by explicitly accessing `ls /home/<user>`, checking `systemctl status autofs` and `/etc/auto.master`, and verifying exports with `showmount -e` if the on-access mount still fails."
