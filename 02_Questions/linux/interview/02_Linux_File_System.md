<div align="center">

# 02. Linux File System — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[⬅️ Prev: 01. Linux Fundamentals](./01_Linux_Fundamentals.md) | [🏠 Master Index](./README.md) | [➡️ Next: 03. Linux Commands](./03_Linux_Commands.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Filesystem Hierarchy (FHS)** | Root directory (`/`), `/home` vs `/root`, `/etc`, `/var`, `/tmp`, `/usr`, `/boot`, `/bin` & `/sbin` (`usrmerge` symlinks) |
| **Virtual & Device Directories** | `/dev` (block/character device nodes), `/proc` (`procfs` process/kernel info), `/sys` (`sysfs` hardware/driver hierarchy) |
| **Paths & File Classification** | Absolute vs relative paths (`.`, `..`, `~`), 7 Linux file types (`-`, `d`, `l`, `c`, `b`, `p`, `s`) |
| **Inodes & File Linking** | Inode metadata structure, Hard links vs Soft (symbolic) links, Cross-filesystem and deletion behavior |
| **Storage & Filesystem Types** | Mount points (`mount`, `findmnt`, `/etc/fstab`), Journaling filesystems (`ext4` on Ubuntu vs `XFS` on RHEL), `tmpfs`, `procfs`, `sysfs` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is the Filesystem Hierarchy Standard (FHS)?
The **[Filesystem Hierarchy Standard (FHS)](https://man7.org/linux/man-pages/man7/hier.7.html)** defines the standard directory layout and directory contents in Linux systems so users, scripts, and packages find files in predictable locations starting from `/`.

### Q2. What is an inode?
An **[inode (Index Node)](https://man7.org/linux/man-pages/man7/inode.7.html)** is a data structure that stores metadata about a file, including permissions, owner, timestamps, and disk block locations. It does not store the file name.

### Q3. What is the difference between `/` and `/root`?
**`/`** is the top-level **root directory** of the entire Linux filesystem tree, whereas **`/root`** is the personal home directory of the superuser (`root`, UID 0), separate from regular users under `/home/<username>`.

### Q4. What is the difference between an absolute path and a relative path?
An **absolute path** always begins at the root directory `/` (e.g., `/etc/fstab`), while a **relative path** starts from the current working directory (e.g., `./configs/app.conf` or `../logs`).

### Q5. What is a mount point in Linux?
A **[mount point](https://man7.org/linux/man-pages/man8/mount.8.html)** is an existing directory in the unified `/` hierarchy (such as `/boot` or `/data`) where an additional storage partition or virtual filesystem is attached and made accessible.

### Q6. What are the 7 file types in Linux?
Identified by the first character of `ls -l`, the 7 Linux file types are: **`-`** (regular file), **`d`** (directory), **`l`** (symbolic link), **`c`** (character device), **`b`** (block device), **`p`** (named pipe/FIFO), and **`s`** (local Unix domain socket).

### Q7. Why are `/bin` and `/sbin` symbolic links on modern Linux distributions?
Under the modern **`usrmerge`** layout adopted by both Ubuntu/Debian and RHEL/Rocky Linux, `/bin` points to `/usr/bin` and `/sbin` points to `/usr/sbin` to unify executable binaries and simplify early boot and package maintenance.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Explain the purpose of `/etc`, `/var`, `/usr`, and `/boot` in the Linux directory structure.

**Answer:** According to **[`hier(7)`](https://man7.org/linux/man-pages/man7/hier.7.html)**, **`/etc`** stores host-specific plain-text configuration files, **`/var`** holds variable data that changes continuously during runtime, **`/usr`** contains read-only userland binaries and libraries, and **`/boot`** stores boot-critical files.

- **Detailed Explanation:** `/etc` holds static configs (`/etc/fstab`, `/etc/passwd`). `/var` stores logs (`/var/log/syslog` on Ubuntu; `/var/log/messages` on RHEL), spools, and package caches. `/usr` houses installed software (`/usr/bin`, `/usr/lib`), while `/boot` holds `vmlinuz`, `initramfs`, and GRUB files.
- **Interviewer Expectation:** Clear separation between static configuration (`/etc`), dynamic runtime data (`/var`), and static software binaries (`/usr`).
- **Common Mistake:** Confusing `/usr` ("Unix System Resources") with user home directories, which actually reside under `/home`.

```bash
# Inspect top-level FHS directories and symlinks under /
ls -la /
```

### Q9. How do `/tmp` and `/var/tmp` differ in data persistence and storage behavior?

**Answer:** Both directories provide world-writable temporary storage protected by the **sticky bit (`1777`)**, but **`/tmp`** is intended for short-lived scratch files cleared on reboot, whereas **`/var/tmp`** preserves temporary files across system reboots.

- **Detailed Explanation:** On RHEL/Rocky and modern Ubuntu releases, `/tmp` is often mounted in RAM using `tmpfs` (or cleaned frequently by `systemd-tmpfiles` after 10 days), whereas `/var/tmp` always resides on persistent disk storage with a longer default retention policy (typically 30 days).
- **Interviewer Expectation:** Mentioning reboot persistence, `tmpfs` RAM backing, and `systemd-tmpfiles` cleanup policies.
- **Common Mistake:** Storing multi-gigabyte archive extractions inside a RAM-backed `/tmp`, which can exhaust system memory instead of using `/var/tmp`.

```bash
# Check cleanup age rules managed by systemd-tmpfiles
cat /usr/lib/tmpfiles.d/tmp.conf
```

### Q10. Compare `/bin` vs `/sbin`, and explain how `usrmerge` changed them.

**Answer:** Historically, **`/bin`** held essential user commands (`ls`, `cp`, `bash`) and **`/sbin`** held essential system administration binaries (`fsck`, `mount`, `reboot`) needed in single-user mode before `/usr` was mounted. Modern Linux unifies them into `/usr/bin` and `/usr/sbin`.

- **Detailed Explanation:** Because modern `initramfs` mounts both `/` and `/usr` early in boot, splitting root and `/usr` binaries became redundant. Both Ubuntu (20.04+) and RHEL (7+) implement **`usrmerge`**, making `/bin -> usr/bin`, `/sbin -> usr/sbin`, and `/lib -> usr/lib` symbolic links.
- **Interviewer Expectation:** Knowing both the traditional user vs sysadmin distinction and the modern `usrmerge` symlink architecture.
- **Common Mistake:** Assuming deleting or modifying a binary in `/bin` leaves `/usr/bin` untouched when both paths resolve to the exact same file.

```bash
# Verify usrmerge symbolic links on Ubuntu or RHEL
ls -ld /bin /sbin /lib
```

### Q11. When should you use absolute paths versus relative paths in Linux administration?

**Answer:** Use **relative paths** (`.` current directory, `..` parent directory) for interactive navigation speed in a terminal, and always use **absolute paths** (starting from `/`) inside automation scripts, `cron` jobs, and `systemd` service units.

- **Detailed Explanation:** Interactive shells track your location via the `PWD` environment variable, making `cd ../logs` convenient. However, background daemons and `cron` jobs run with minimal working directory context (often `/` or `$HOME`), where relative paths fail unpredictably or modify unintended files.
- **Interviewer Expectation:** Emphasizing reliability and predictability of absolute paths in automated tasks and scripts.
- **Common Mistake:** Writing `rm -rf ./build/*` in a script without verifying `cd` succeeded first, risking deletion in the wrong working directory.

```bash
# Resolve any relative path into its canonical absolute path
realpath ../interview
```

### Q12. How do you identify the 7 Linux file types in practice, and why shouldn't you rely on file extensions?

**Answer:** Linux ignores filename extensions like `.txt` or `.exe` when executing or classifying files; instead, file type is determined by inode mode bits (`ls -l`) and internal magic byte headers inspected via the **[`file`](https://man7.org/linux/man-pages/man1/file.1.html)** command.

- **Detailed Explanation:** In `ls -l`, `-` is a regular file, `d` directory, `l` symlink, `b` buffered block device (`/dev/sda`), `c` unbuffered character stream (`/dev/null`, `/dev/tty`), `p` named pipe (`mkfifo`), and `s` local IPC socket (`/run/systemd/notify`).
- **Interviewer Expectation:** Naming all 7 type indicators and explaining character vs block devices plus magic-byte inspection via `file`.
- **Common Mistake:** Assuming renaming `script.sh` to `script.jpg` changes its file type or prevents execution if executable permissions remain set.

```bash
# Inspect character/block device types and check magic bytes of a binary
ls -ld /etc/hosts /etc /bin /dev/null /dev/sda 2>/dev/null
file /usr/bin/ls
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. What is the difference between `/dev`, `/proc`, and `/sys`?

**Answer:** None of these three directories store persistent files on disk; all three are kernel-managed virtual interfaces populated dynamically in RAM at boot to expose hardware devices, running processes, and kernel subsystems as files.

- **Detailed Explanation:** **`/dev`** (`devtmpfs`, managed by `udev`) exposes device nodes (`/dev/nvme0n1`, `/dev/zero`). **`/proc`** ([`procfs`](https://man7.org/linux/man-pages/man5/proc.5.html)) exposes per-process directories (`/proc/<PID>/`), hardware info (`/proc/cpuinfo`, `/proc/meminfo`), and live kernel tunables (`/proc/sys/`). **`/sys`** ([`sysfs`](https://man7.org/linux/man-pages/man5/sysfs.5.html)) exports structured hardware bus, block device, and driver topology.
- **Interviewer Expectation:** Clearly differentiating device nodes (`/dev`), process/sysctl data (`/proc`), and structured driver/device attributes (`/sys`).
- **Common Mistake:** Trying to back up `/proc` or `/sys` with `tar` or edit files inside them with a standard text editor as if they were disk files.

```bash
# Inspect virtual filesystems mounted on /dev, /proc, and /sys
findmnt -t devtmpfs,proc,sysfs
```

### Q14. What are the key differences between Hard Links and Soft (Symbolic) Links?

**Answer:** A **hard link** is an additional directory entry pointing directly to the **exact same inode** as the original file, whereas a **soft (symbolic) link** is a separate special file (`l`) with its own inode that stores the **pathname string** of the target.

- **Detailed Explanation:** Deleting or renaming the original file breaks a soft link ("dangling symlink"), whereas a hard link retains full access to the data until the inode's link count drops to zero (and no process holds it open). Soft links can span across different filesystems and link to directories; hard links cannot do either.
- **Interviewer Expectation:** Comparing inode sharing, cross-partition limits, directory support, and behavior when the target file is deleted.
- **Common Mistake:** Saying a hard link is a "copy" of the file that duplicates disk space—both directory entries share the same data blocks once.

```bash
# Create a hard link and soft link, then compare their inode numbers (-i)
ln report.log report_hard.log
ln -s report.log report_soft.log
ls -li report*
```

### Q15. How does an inode work internally when reading or deleting a file?

**Answer:** Directories in Linux are simple lookup tables mapping human-readable **filenames** to numeric **[inodes](https://man7.org/linux/man-pages/man7/inode.7.html)**. When reading `/etc/hosts`, the kernel resolves the directory entries to an inode number, checks permissions/UID/GID in the inode, and follows block pointers to disk data.

- **Detailed Explanation:** Deleting a file with `rm` actually invokes the `unlink()` system call, removing the filename-to-inode mapping and decrementing the inode's hard link count. Disk blocks are freed **only** when both the hard link count is `0` **and** the open file descriptor count in kernel memory reaches `0`.
- **Interviewer Expectation:** Explaining directory-to-inode mapping and the dual condition (0 hard links + 0 open file descriptors) for freeing disk blocks.
- **Common Mistake:** Thinking the filename itself is stored inside the inode structure rather than inside the parent directory's data block.

```bash
# Inspect complete inode metadata and link count for /etc/passwd
stat /etc/passwd
```

### Q16. Compare `ext4` and `XFS` filesystems across Ubuntu/Debian and RHEL/Rocky Linux.

**Answer:** **`ext4`** is the default journaling filesystem on **Ubuntu/Debian**, valued for broad flexibility—including both online/offline growing and offline shrinking. **`XFS`** is the default 64-bit journaling filesystem on **RHEL/Rocky/AlmaLinux**, engineered for massive scalability and parallel high-throughput I/O.

- **Detailed Explanation:** `ext4` handles general-purpose workloads and millions of small files reliably and can be shrunk offline via `resize2fs`. `XFS` excels on multi-terabyte volumes and high-concurrency databases and can be grown online via `xfs_growfs`, **but XFS can never be shrunk**—reducing an XFS volume requires backup, recreate, and restore.
- **Interviewer Expectation:** Knowing default distro choices (`ext4` on Ubuntu vs `XFS` on RHEL) and the critical rule that `XFS` cannot be shrunk.
- **Common Mistake:** Attempting to shrink an `XFS` logical volume in place, which corrupts the filesystem immediately.

```bash
# Display mounted block filesystems and their filesystem types (-T)
df -hT -x tmpfs -x devtmpfs
```

### Q17. How are persistent mount points configured in `/etc/fstab`, and why should UUIDs be used?

**Answer:** Manual `mount` commands do not survive reboots; persistent mounts are declared in **[`/etc/fstab`](https://man7.org/linux/man-pages/man5/fstab.5.html)** using six space-separated fields: **Device (`UUID=...`)**, **Mount Point**, **Filesystem Type**, **Mount Options**, **Dump (`0`)**, and **`fsck` Pass Order (`0`/`1`/`2`)**.

- **Detailed Explanation:** Kernel device names like `/dev/sda1` or `/dev/sdb1` can shift across reboots if storage controllers or disks are added or reordered. Referencing immutable filesystem **UUIDs** (discovered via `blkid`) guarantees the exact partition mounts consistently on both Ubuntu and RHEL.
- **Interviewer Expectation:** Naming all 6 `/etc/fstab` fields, explaining `UUID=` stability, and testing syntax with `mount -a` before rebooting.
- **Common Mistake:** Rebooting immediately after editing `/etc/fstab` without running `sudo mount -a` (and `systemctl daemon-reload`), causing boot failure into emergency mode.

```bash
# Check partition UUIDs and validate /etc/fstab entries safely before reboot
blkid
sudo mount -a && findmnt --verify
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. What is `tmpfs`, and how does it differ from a block-based RAM disk?

**Answer:** **[`tmpfs`](https://man7.org/linux/man-pages/man5/tmpfs.5.html)** is a volatile virtual memory filesystem used for `/run`, `/dev/shm`, and often `/tmp`. Unlike fixed-size block RAM disks, `tmpfs` dynamically consumes only the RAM needed by stored files and can swap least-recently-used pages to swap space under memory pressure.

- **Detailed Explanation:** Because `tmpfs` lives directly inside the Linux kernel page cache, read/write operations bypass physical disk I/O completely and require no `mkfs` formatting. By default, a `tmpfs` mount is capped at `50%` of physical RAM unless overridden via `-o size=...`, and all contents vanish upon unmount or reboot.
- **Interviewer Expectation:** Highlighting dynamic memory allocation (not pre-allocated), swap capability, and volatility across reboots.
- **Common Mistake:** Thinking a `4G` `tmpfs` entry in `df -h` immediately locks away 4 GiB of RAM even when the directory is empty.

```bash
# View active tmpfs mounts and actual memory consumed
df -h -t tmpfs
```

### Q19. What happens when you mount a filesystem onto a non-empty directory in Linux?

**Answer:** Mounting a filesystem onto a non-empty directory succeeds without error, **hiding (shadowing)** the existing files beneath the newly mounted filesystem rather than deleting or merging them.

- **Detailed Explanation:** The underlying files remain intact on the parent partition, still consuming disk space on `/` while remaining invisible to normal path traversal (`ls`, `du`) until the new filesystem is unmounted (`umount`) or inspected via a bind mount (`mount --bind / /mnt/rootview`).
- **Interviewer Expectation:** Knowing that underlying files are masked—still consuming parent disk space—and become visible again after `umount` or `--bind`.
- **Common Mistake:** Assuming mounting a new disk over `/var/log` either automatically migrates old logs onto the new disk or deletes them to free `/` space.

```bash
# Inspect shadowed root space safely without unmounting active partitions
sudo mkdir -p /mnt/rootcheck && sudo mount --bind / /mnt/rootcheck
sudo du -sh /mnt/rootcheck/var/log
sudo umount /mnt/rootcheck
```

### Q20. Explain the `nofail` mount option safeguard and `fsck` pass numbers (`0`, `1`, `2`) in `/etc/fstab`.

**Answer:** In `/etc/fstab`, the 6th field controls boot-time filesystem integrity checks (`1` for `/`, `2` for secondary local `ext4` partitions, `0` to skip—standard for `XFS`, `swap`, and virtual filesystems). Adding **`nofail`** in the 4th field allows the server to continue booting normally even if a non-critical secondary disk is detached.

- **Detailed Explanation:** Without `nofail`, `systemd` waits 90 seconds for a missing secondary data disk in `/etc/fstab` and then drops the server into `emergency.target`. Note that `XFS` sets field 6 to `0` because `XFS` replays its journal automatically at mount time rather than running boot-time `fsck`.
- **Interviewer Expectation:** Knowing why `XFS` uses `0` in field 6 and how `nofail` prevents secondary disk outages from halting server boot.
- **Common Mistake:** Setting field 6 to `1` or `2` on `XFS` or `tmpfs` filesystems, or omitting `nofail` on removable/non-essential scratch disks.

```bash
# Example safe /etc/fstab entry for a secondary ext4 data disk
# UUID=1234-abcd  /data  ext4  defaults,nofail  0  2
cat /etc/fstab
```

### Q21. Why does `umount` sometimes fail with `target is busy`, and how do you resolve it safely?

**Answer:** The Linux kernel refuses to unmount a filesystem whenever any running process has its current working directory (`cwd`) inside that mount point or holds an open file descriptor to a file on it.

- **Detailed Explanation:** Instead of forcing unsafe unmounts, identify the exact processes holding the mount point open using **[`lsof +f -- /mountpoint`](https://man7.org/linux/man-pages/man8/lsof.8.html)** or **[`fuser -vm /mountpoint`](https://man7.org/linux/man-pages/man1/fuser.1.html)**. Stop the corresponding service cleanly or exit the shell inside that directory, then run `umount /mountpoint`.
- **Interviewer Expectation:** Diagnosing open file descriptors / `cwd` locks with `lsof` or `fuser` before unmounting cleanly.
- **Common Mistake:** Blindly running `umount -l` (lazy unmount), which detaches the path from the namespace immediately while processes keep writing to a hidden mount.

```bash
# Identify processes keeping /data busy before unmounting
sudo fuser -vm /data
sudo lsof +D /data
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. Scenario: Users report `No space left on device` when creating files on `/var`, yet `df -h` shows `/var` is only 45% full. What is happening and how do you fix it?

**Answer:** An `ext4` filesystem has run out of **inodes** (`df -i` shows `IUse% = 100%`) even though plenty of data blocks remain free, typically caused by millions of tiny or zero-byte files accumulating in a spool, cache, or session directory.

- **Detailed Explanation:** On `ext4`, the total inode count is fixed at formatting time (`mkfs.ext4`), and every file—even a 0-byte empty file—consumes one inode. Run `df -i` to confirm inode exhaustion, locate the directory holding the highest file count, and delete stale files safely via `find ... -delete` (avoiding `rm *` argument-list overflow).
- **Interviewer Expectation:** Immediately checking `df -i` alongside `df -h` and identifying `ext4`'s fixed inode table behavior (whereas `XFS` allocates inodes dynamically).
- **Common Mistake:** Expanding disk capacity without checking `df -i`, or running `rm -f /var/spool/app/*` which fails with `Argument list too long`.

```bash
# Verify inode exhaustion and locate the directory with excessive file counts
df -i /var
sudo find /var -xdev -printf '%h\n' | sort | uniq -c | sort -rn | head -n 5
```

### Q23. Scenario: `df -h` reports `/var/log` is 98% full, so an engineer runs `rm /var/log/app/huge.log` (a 40 GB file), yet `df -h` still shows 98% used! Why wasn't disk space freed, and how do you reclaim it without rebooting?

**Answer:** Because the running application process still holds an **open file descriptor** to `huge.log`, `rm` unlinked the directory name, but the kernel keeps the inode and its 40 GB of data blocks allocated until the process closes the file.

- **Detailed Explanation:** Run `sudo lsof +L1` (lists open files with link count `< 1`, marked `(deleted)`) to confirm the process PID holding the deleted log. Either gracefully reload/restart that service (`systemctl reload-or-restart <app>`) so it closes the file handle, or—in future incidents—truncate active logs in place (`truncate -s 0 huge.log`) instead of deleting them.
- **Interviewer Expectation:** Diagnosing unlinked-but-open files via `lsof +L1` and knowing `truncate -s 0` reclaims blocks immediately without restarting a critical daemon.
- **Common Mistake:** Rebooting the entire production server just to reclaim space from an open deleted log file.

```bash
# Find deleted files still held open by running processes, or truncate safely
sudo lsof +L1
sudo truncate -s 0 /var/log/app/active.log
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q24. Why do people say "Everything in Linux is a file"?

**Answer:** Linux abstracts regular data, directories, physical disks (`/dev/sda`), terminals (`/dev/pts/0`), random number generators (`/dev/urandom`), and kernel parameters (`/proc/sys`) behind uniform file descriptors so standard system calls (`open()`, `read()`, `write()`, `close()`) work consistently across all of them.

- **Detailed Explanation:** This design philosophy allows simple text and stream utilities (`cat`, `grep`, redirection `>`) to inspect hardware state or adjust kernel settings without requiring custom vendor APIs or binary tools.
- **Interviewer Expectation:** Connecting the uniform VFS (Virtual Filesystem Switch) interface (`open`/`read`/`write`) to both disk files and virtual kernel/device interfaces.
- **Common Mistake:** Taking the phrase literally and assuming virtual files in `/proc` or `/dev` occupy physical disk sectors.

```bash
# Read live CPU hardware model and memory stats using standard file tools
grep -m 1 "model name" /proc/cpuinfo
head -n 3 /proc/meminfo
```

### Q25. Can you create a hard link to a directory in Linux? Why or why not?

**Answer:** **No**, Linux prohibits users (even `root`) from creating manual hard links to directories (`ln dir1 dir2` fails with `hard link not allowed for directory`) to prevent **filesystem loops** that would break tree-traversal utilities like `find`, `du`, and backup tools.

- **Detailed Explanation:** Only the kernel creates automatic structural directory hard links: every directory starts with a link count of `2` (its own entry in its parent plus `.`), and each subdirectory inside it increments the parent's link count by `1` via `..`. If you need a directory alias, always use a symbolic link (`ln -s`).
- **Interviewer Expectation:** Explaining directory cycle prevention in the DAG tree and why a directory's link count equals `2 + number of subdirectories`.
- **Common Mistake:** Thinking `sudo` allows `root` to bypass the kernel restriction and create arbitrary directory hard links.

```bash
# Observe how directory link count reflects '.' plus child '..' entries
ls -ld /etc
```

### Q26. Why does a freshly formatted `ext4` partition already reserve 5% of disk space before adding any files?

**Answer:** By default, `mkfs.ext4` reserves **5% of blocks** exclusively for the `root` user (`UID 0`) and system daemons (`rsyslog`, `systemd-journald`) so critical services keep functioning and administrators can still log in to recover the host if regular users fill the disk to 100%, while also reducing `ext4` block fragmentation.

- **Detailed Explanation:** On huge multi-terabyte data-only volumes (where 5% wastes hundreds of gigabytes and OS daemons don't write), administrators safely lower reserved blocks to `1%` or `0%` online using **[`tune2fs -m 1 /dev/sdXn`](https://man7.org/linux/man-pages/man8/tune2fs.8.html)**. Notice also the `lost+found` directory created at each `ext4` mount root for `fsck` orphan recovery.
- **Interviewer Expectation:** Explaining both root emergency headroom and anti-fragmentation, plus tuning via `tune2fs -m`.
- **Common Mistake:** Deleting `lost+found` with `rm -rf` instead of `mklost+found`, or leaving 5% reserved on a dedicated 10 TB non-root archive partition.

```bash
# Check reserved block count on an ext4 partition (replace device as needed)
# sudo tune2fs -l /dev/sda1 | grep -i "reserved block"
```

</div>
