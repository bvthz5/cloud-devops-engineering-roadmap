<div align="center">

# 16. Scenario-Based Linux Interview Questions & Answers

**Linux Interview Preparation System • Real-World Troubleshooting • Ubuntu/Debian & RHEL**

[🏠 Master Index](./README.md) | [⬅️ Prev: 15. Kernel & Architecture](./15_Linux_Kernel_and_Architecture.md) | [➡️ Next: 17. Commands Reference](./17_Important_Linux_Commands_Reference.md)

</div>

---

<div align="justify">

## 📊 Master Scenario Classification Index

| Category | Scenarios Covered | Key Diagnostic Focus |
|:---|:---|:---|
| **⚡ 1. Performance & Resource Bottlenecks** | **Scenario 1:** Slow Linux Server<br>**Scenario 2:** Process Consuming Excessive CPU<br>**Scenario 3:** Process Consuming Excessive Memory | `uptime`, `nproc`, `vmstat`, `top`/`pidstat`, `iostat -xz`, `free -h`, Swap thrashing, OOM Killer (`dmesg -T`) |
| **💾 2. Storage, Capacity & Filesystems** | **Scenario 4:** Filesystem at 100% Capacity<br>**Scenario 5:** Free Space Available (`df -h`) Yet `No space left on device`<br>**Scenario 6:** `df -h` Shows 100% While `du -sh` Shows 35%<br>**Scenario 7:** Filesystem Suddenly Becomes Read-Only<br>**Scenario 8:** Verifying `/etc/fstab` Safely Before Reboot<br>**Scenario 9:** `/boot` Partition 100% Full During Upgrade<br>**Scenario 10:** `umount` Fails With `target is busy` | `df -h`, `df -i` (inodes), `du -xhd1`, `lsof +L1` (unlinked open files), `dmesg`, `fsck`/`xfs_repair`, `findmnt --verify`, `fuser -vm` |
| **🔐 3. Access Control, Permissions & Users** | **Scenario 11:** User Cannot Access a Specific File<br>**Scenario 12:** User Account Has Been Locked<br>**Scenario 13:** Forgotten Password (User & `root` GRUB Recovery)<br>**Scenario 14:** Command Works for `root` But Not Regular User<br>**Scenario 15:** Correct `755`/`644` Permissions Yet `Permission denied` | Parent `+x` traversal, ACLs (`getfacl`), `chattr`/`lsattr`, `passwd -S`, `faillock`, `chage`, `rd.break` + `/.autorelabel`, `$PATH`, SELinux/AppArmor |
| **🚀 4. Boot, Services & System Stability** | **Scenario 16:** Systemd Service Fails to Start<br>**Scenario 17:** System Enters Emergency Mode During Boot<br>**Scenario 18:** Linux Server Unexpectedly Reboots | `systemctl status`, `journalctl -xeu`, `/etc/fstab` `nofail`, `journalctl -b -1`, `last -x`, `kdump` / OOM / hardware watchdog |
| **⚙️ 5. Processes & Task Scheduling** | **Scenario 19:** Process Becomes a Zombie (`Z` State)<br>**Scenario 20:** Scheduled Cron Job Is Not Executing | `ps -eo pid,ppid,stat,cmd`, `SIGCHLD` to parent (`PPID`), `cron` vs `crond`, minimal `$PATH`, `%` escaping, `/etc/cron.d/` mode & user field |

---

## ⚡ Part 1: Performance & Resource Bottlenecks

### Scenario 1: A Linux server is running slowly. How would you investigate?

**Interview Answer (Problem Summary):** When a Linux host feels sluggish, I follow the **USE method (Utilization, Saturation, Errors)** across the three local hardware pillars—**CPU, Memory/Swap, and Disk I/O**—within the first 60 seconds before changing anything. Comparing load averages against CPU core count immediately narrows down whether threads are CPU-bound or blocked in uninterruptible disk wait (`D` state).

- **Possible Causes:** Runaway CPU-hogging processes, RAM exhaustion causing aggressive swap thrashing (`si`/`so`), saturated storage queues (`%iowait` / `await`), hypervisor CPU steal (`%st`), or failing disks logging kernel I/O retries.
- **Investigation Approach:** Run `uptime` and `nproc` to compare 1/5/15-minute load averages to logical cores; run `vmstat 1 5` to inspect runnable threads (`r`), blocked I/O threads (`b`), swap-in/out (`si`/`so`), and CPU `%us`/`%sy`/`%wa`; check `free -h`, `iostat -xz 1 3`, and `dmesg -T` for hardware/OOM errors.
- **Conceptual Resolution:** Throttle, renice, or fix the offending workload; tune memory allocation or stop runaway jobs causing swap thrashing; or relieve storage I/O bottlenecks (log storms, unindexed queries, failing drives).
- **Common Interview Mistake:** Looking only at `%CPU` in `top` while ignoring high `%wa` (I/O wait) and swap activity (`si`/`so`), which are far more common causes of severe shell lag than pure CPU usage.

```bash
uptime && nproc                     # Compare load average against CPU core count
vmstat 1 5                          # Check r/b queues, swap si/so, and %us/%sy/%wa
iostat -xz 1 3                      # Check disk %util and await latency
```

### Scenario 2: A process is consuming excessive CPU. How do you handle it?

**Interview Answer (Problem Summary):** First, I verify whether the high CPU usage is legitimate peak business load or an abnormal spin loop, checking whether time is spent in **User Space (`%us`)** (application logic) or **Kernel Space (`%sy`)** (excessive system calls/lock contention). Rather than blindly killing the PID, I gather process lineage, thread details, and command arguments first.

- **Possible Causes:** Application infinite loop or regex backtracking, runaway batch/compression script, tight syscall/spinlock loop, or unexpected child worker proliferation.
- **Investigation Approach:** Identify the exact PID, user, and command line using `top -c` (press `P` to sort by CPU, `H` to toggle individual threads) or `pidstat -u -t 1 3`; inspect process ancestry with `ps -ef --forest` and check `strace -c -p <PID>` or application logs if safe.
- **Conceptual Resolution:** Temporarily lower scheduling priority using `sudo renice -n 15 -p <PID>` (or apply a `systemd` `CPUQuota=` limit) to keep the system responsive; gracefully reload/stop the service (`SIGTERM` `kill -15`) and escalate to `SIGKILL` (`kill -9`) only if hung and non-critical to data integrity.
- **Common Interview Mistake:** Immediately running `kill -9 <PID>` on a production database or stateful daemon without checking what the process is doing, risking corrupted state and losing diagnostic evidence.

```bash
ps -eo pid,ppid,user,%cpu,%mem,stat,cmd --sort=-%cpu | head -n 10
pidstat -u -p <PID> 1 3             # Monitor per-process CPU breakdown
sudo renice -n 10 -p <PID>          # Lower CPU scheduling priority safely
```

### Scenario 3: A process is consuming excessive memory. How do you investigate and resolve it?

**Interview Answer (Problem Summary):** In Linux, unused RAM is intentionally used for the kernel **page cache and buffers**, so I first look at **`available`** memory in `free -h` rather than `free` memory. If true anonymous process memory (`RSS`) is exhausting RAM and pushing the host toward swap thrashing or the kernel **OOM Killer**, I isolate the exact leaking process.

- **Possible Causes:** Application memory leak, oversized JVM/database heap configuration exceeding physical RAM, runaway `tmpfs` (`/dev/shm` or `/run`) usage, or unbounded worker process spawning.
- **Investigation Approach:** Check `free -h` (`available` column and swap usage); sort processes by Resident Set Size (`RSS`, actual physical RAM used, not `VIRT`!) via `ps` or `top` (`M` key); inspect `/proc/<PID>/status` (`VmRSS`, `VmSwap`), check `df -h -t tmpfs`, and inspect `dmesg -T | grep -i "oom\|killed"` for past OOM events.
- **Conceptual Resolution:** Perform a controlled rolling restart of the leaking service during a safe window, cap memory via `systemd` cgroup directives (`MemoryHigh=`, `MemoryMax=`), right-size application heap/worker counts, and escalate leak details to engineering.
- **Common Interview Mistake:** Panicking over low `free` RAM in `free -m` (misinterpreting reclaimable Linux page cache as leaked memory) or sorting by `VIRT` instead of `RES`/`RSS`.

```bash
free -h                                                             # Check 'available' RAM & Swap
ps -eo pid,user,rss,vsz,%mem,cmd --sort=-rss | head -n 10           # Sort strictly by physical RSS
sudo dmesg -T | grep -iE "out of memory|killed process"             # Check OOM Killer history
```

---

## 💾 Part 2: Storage, Capacity & Filesystems

### Scenario 4: A filesystem has reached 100% capacity. What could cause it and how do you safely recover space?

**Interview Answer (Problem Summary):** A `100%` full filesystem (especially `/` or `/var`) can halt logging, databases, and package managers immediately. My goal is to pinpoint which exact directory tree within **that single filesystem** grew unexpectedly and reclaim space safely without truncating active data or breaking open file descriptors.

- **Possible Causes:** Unrotated application logs in `/var/log`, core dumps or crash files (`/var/lib/systemd/coredump`, `/var/crash`), stale package caches (`/var/cache/apt` or `/var/cache/dnf`), failed local backup archives written to an unmounted mountpoint directory, or orphaned temp files.
- **Investigation Approach:** Run `df -hT` to identify the exact full mountpoint; drill down top-down using `sudo du -xhd1 <mountpoint> | sort -hr` (critical: `-x` stays on one filesystem so you don't waste time scanning separate sub-mounts!); locate huge recent files via `find <mount> -xdev -type f -size +100M`.
- **Conceptual Resolution:** Clean package caches (`apt clean` / `dnf clean all`), vacuum journals (`journalctl --vacuum-size=200M`), **truncate** actively open huge log files in place (`sudo truncate -s 0 /var/log/app.log` rather than `rm`), configure `logrotate`, or extend the underlying LVM Logical Volume (`lvextend -r`).
- **Common Interview Mistake:** Running `rm /var/log/huge.log` while a daemon still holds the file open—which neither frees disk blocks immediately nor allows the daemon to write new logs until restarted!

```bash
df -hT                                              # Identify exact 100% mountpoint
sudo du -xhd1 /var | sort -hr | head -n 10          # Drill down within single filesystem (-x)
sudo journalctl --vacuum-size=200M                  # Safely reclaim systemd journal space
sudo truncate -s 0 /var/log/runaway_app.log         # Zero active log file without breaking FD
```

### Scenario 5: A disk has plenty of free gigabytes (`df -h`), yet creating any new file fails with `No space left on device`. Why?

**Interview Answer (Problem Summary):** Every file and directory on traditional Linux filesystems (`ext4`, static-inode `XFS` configs) consumes both **data blocks** and **one inode** (metadata structure). When millions of tiny or zero-byte files exhaust `100%` of the filesystem's inode table (`IUse% = 100%`), Linux reports `No space left on device` even if `80%` of gigabyte capacity remains free!

- **Possible Causes:** Unread cron mail spools (`/var/spool/postfix/maildrop`, `/var/spool/mail`), millions of uncleaned application session/cache files in `/tmp` or `/var/tmp`, or crashed job lockfiles.
- **Investigation Approach:** Immediately verify inode exhaustion with `df -i`; then locate which directory holds hundreds of thousands of files using `sudo find <mount> -xdev -printf '%h\n' | sort | uniq -c | sort -nr | head -n 10`.
- **Conceptual Resolution:** Delete the stale tiny files in batches using `find <dir> -type f -delete` (avoid `rm /dir/*` which fails with `Argument list too long` when millions of files exist!) and fix the root cause (such as adding `MAILTO=""` in cron or automated `systemd-tmpfiles` cleanup).
- **Common Interview Mistake:** Running `rm -f /var/spool/dir/*` on a directory with two million files, hitting shell `ARG_MAX` expansion failure instead of using `find ... -delete`.

```bash
df -h && df -i                                      # Compare block usage vs inode usage (IUse%)
sudo find /var -xdev -printf '%h\n' | sort | uniq -c | sort -nr | head -n 5
sudo find /tmp/sessions -maxdepth 1 -type f -mtime +7 -delete
```

### Scenario 6: `df -h` shows `/var` is 100% full, while `du -sh /var` reports only 35% used. Explain why and how to fix it.

**Interview Answer (Problem Summary):** `df` queries the **filesystem superblock** (counting all allocated blocks on disk), whereas `du` traverses **visible directory entries** in the namespace. When someone runs `rm` on a massive log file that a running process still holds open, the directory link vanishes (`du` stops seeing it), **but the kernel cannot free the data blocks until the last open file descriptor closes** (`df` still counts it!).

- **Possible Causes:** An administrator or broken `logrotate` script deleted (`unlink`ed) a multi-gigabyte open log or temporary database file without `copytruncate` or signaling the owning daemon to reopen logs.
- **Investigation Approach:** Run `sudo lsof +L1 /var` (lists open files with link count `< 1`, marked `(deleted)`) to identify the exact PID, process name, and file descriptor number holding the unlinked file open.
- **Conceptual Resolution:** Gracefully reload or restart the holding service (`systemctl reload/restart <service>`) so it closes the deleted descriptor—or if the process cannot be restarted during business hours, safely zero the open file descriptor directly via `/proc/<PID>/fd/<FD>` (`: > /proc/<PID>/fd/<FD>` as root).
- **Common Interview Mistake:** Rebooting an entire production server just to clear a deleted open file when reloading the single holding daemon (or truncating `/proc/<PID>/fd/<FD>`) reclaims the space instantaneously!

```bash
sudo lsof +L1 /var                                  # Find open files with link count 0 '(deleted)'
sudo systemctl reload myapp.service                 # Preferred: daemon closes old FD cleanly
```

### Scenario 7: A filesystem suddenly becomes read-only (`Read-only file system`). What caused it and how do you handle it?

**Interview Answer (Problem Summary):** To prevent catastrophic data corruption, the Linux kernel mounts filesystems (`ext4` with `errors=remount-ro`, or `XFS` shutting down metadata I/O) as **read-only** the instant it detects underlying block I/O errors, storage disconnects, or metadata/journal corruption. You must **never** blindly run `mount -o remount,rw` without diagnosing hardware and filesystem health first.

- **Possible Causes:** Underlying disk/SSD failure (`SMART` errors), SAN/virtual disk brief storage path drop, sudden hypervisor/power loss corrupting filesystem metadata, or someone accidentally running `mount -o remount,ro`.
- **Investigation Approach:** Inspect current mount flags via `findmnt` or `grep " ro," /proc/mounts`; check kernel storage/filesystem errors immediately via `sudo dmesg -T | grep -iE "error|ext4|xfs|nvme|sd|remount"`; check physical disk health via `smartctl -H /dev/<disk>` if bare-metal.
- **Conceptual Resolution:** Back up critical readable data if hardware is failing; for logical corruption on a non-root volume, unmount (`umount`) and run `fsck -y /dev/...` (`ext4`) or `xfs_repair /dev/...` (`XFS`—never run `fsck`/`xfs_repair` on a mounted read-write filesystem!); for `/` rootfs, boot into rescue/initramfs mode to repair offline, then remount cleanly.
- **Common Interview Mistake:** Suggesting `mount -o remount,rw /` immediately—which fails if metadata is marked dirty or worsens corruption on a failing disk—or running `fsck` on a live mounted `rw` filesystem!

```bash
grep -E "\sro[\s,]" /proc/mounts                    # Confirm kernel read-only mount state
sudo dmesg -T | grep -iE "remount-ro|i/o error|xfs|ext4"
```

### Scenario 8: You edited `/etc/fstab` to add a new disk mount. How do you verify it will not break the next server reboot?

**Interview Answer (Problem Summary):** A typo in a UUID, filesystem type, or mount option inside `/etc/fstab` is one of the top causes of Linux servers dropping into **emergency mode** during a maintenance reboot months later. Before closing my session, I always validate `/etc/fstab` both syntactically and functionally against the live kernel.

- **Possible Causes:** Mistyped `UUID=` (or unstable `/dev/sdb1` device name), non-existent mountpoint directory, misspelled mount option (`default` instead of `defaults`), or missing `nofail` on non-critical secondary volumes.
- **Investigation Approach:** Verify exact UUID and `TYPE` via `blkid`; ensure the target mountpoint directory exists; run `sudo findmnt --verify --verbose` to catch syntax, fstype, and option typos on both Ubuntu and RHEL.
- **Conceptual Resolution:** Unmount the new volume if manually mounted, then run **`sudo mount -a`** followed by `sudo systemctl daemon-reload` (since `systemd-fstab-generator` translates `/etc/fstab` into `.mount` units!). For non-OS data disks, consider adding `nofail` so a missing secondary disk does not halt OS boot.
- **Common Interview Mistake:** Mounting the disk manually with `mount /dev/sdb1 /data`, typing a line into `/etc/fstab` from memory without testing `umount /data && mount -a` + `findmnt --verify`, and discovering the typo during an outage reboot.

```bash
blkid                                               # Copy exact UUID and filesystem TYPE
sudo findmnt --verify --verbose                     # Validate /etc/fstab syntax, UUIDs, options
sudo mount -a && sudo systemctl daemon-reload       # Live test fstab & refresh systemd .mount units
```

### Scenario 9: `/boot` is 100% full and `apt upgrade` or `dnf update` fails while installing a new kernel. How do you resolve it?

**Interview Answer (Problem Summary):** Dedicated `/boot` partitions (`500 MB–1 GB`) fill up when multiple old `vmlinuz` and `initramfs` images accumulate over time. You must **never** manually run `rm /boot/*`—doing so desynchronizes the `dpkg`/`rpm` package database and risks deleting the currently running kernel!

- **Possible Causes:** Too many retained historical kernel packages, failed half-installed `initramfs` temporary files in `/boot`, or `installonly_limit` set too high.
- **Investigation Approach:** First run **`uname -r`** to record the active running kernel (never remove it!), inspect `ls -lh /boot`, and list installed kernel packages (`dpkg -l 'linux-image-*'` on Ubuntu/Debian; `rpm -q kernel-core` on RHEL).
- **Conceptual Resolution:**
  - **Ubuntu/Debian:** Run `sudo apt autoremove --purge` (if `dpkg` is wedged at `100%` full and cannot even unpack, carefully purge **one** specific old unused kernel version with `sudo dpkg --purge linux-image-<old-ver>` and run `sudo apt -f install`).
  - **RHEL/Rocky:** Run `sudo dnf remove --oldinstallonly --setopt installonly_limit=2 kernel` to retain only the running + newest kernel cleanly.
- **Common Interview Mistake:** Deleting `/boot/initrd.img-*` or `/boot/vmlinuz-*` directly with `rm`, leaving broken GRUB entries and wedged `dpkg`/`rpm` post-install triggers, or accidentally removing `$(uname -r)`!

```bash
uname -r                                            # Always verify running kernel FIRST!
sudo apt autoremove --purge                         # Ubuntu / Debian safe old-kernel cleanup
sudo dnf remove --oldinstallonly --setopt installonly_limit=2 kernel   # RHEL / Rocky
```

### Scenario 10: You try to unmount `/mnt/data`, and Linux refuses with `umount: /mnt/data: target is busy`. How do you handle it?

**Interview Answer (Problem Summary):** The kernel refuses to unmount any filesystem while at least one process holds an open file descriptor on it, has its **current working directory (`cwd`)** inside it, or has a sub-mount nested underneath it. I identify the exact holding processes first rather than forcing unsafe unmounts.

- **Possible Causes:** Your own admin shell is still `cd`'d inside `/mnt/data`!, a background service or user script has open files on `/mnt/data`, an active swapfile resides inside `/mnt/data`, or a child mount exists at `/mnt/data/sub`.
- **Investigation Approach:** Check your own `pwd` first; check `findmnt -R /mnt/data` for nested sub-mounts; then list every PID holding `/mnt/data` open using `sudo lsof +f -- /mnt/data` or `sudo fuser -vm /mnt/data`.
- **Conceptual Resolution:** `cd` out of the directory, gracefully stop the services using `/mnt/data` (`systemctl stop <svc>`), unmount any child mounts first, and then run `sudo umount /mnt/data`. Only if a hung process must be terminated on an emergency maintenance window do you use `fuser -km /mnt/data`.
- **Common Interview Mistake:** Immediately recommending lazy unmount (`umount -l`) or force unmount (`umount -f`) without closing processes—`umount -l` merely detaches the path from the namespace while processes keep writing in the background!

```bash
findmnt -R /mnt/data                                # Check for nested child mounts
sudo fuser -vm /mnt/data                            # Show PIDs, users, and access types (c=cwd, f=open)
sudo lsof +f -- /mnt/data                           # Detailed open file list on that mount
```

---

## 🔐 Part 3: Access Control, Permissions & Users

### Scenario 11: A user reports they cannot access `/srv/projects/report.csv` (`Permission denied`), even though the file itself is `rw-r--r--` (`644`). What could be wrong?

**Interview Answer (Problem Summary):** File access in Linux is evaluated **from `/` all the way down every parent directory** to the target inode, across DAC permissions, POSIX ACLs, file attributes, mount options, and MAC policies. A `644` file is completely unreachable if any parent directory (`/srv` or `/srv/projects`) lacks the **execute (`x`) traversal bit** for that user!

- **Possible Causes:** Missing execute (`+x`) permission on `/srv` or `/srv/projects`, restrictive POSIX ACL mask (`getfacl`), user was added to a supplementary group (`usermod -aG`) **without logging out and back in** to refresh session group credentials (`id`), immutable attribute (`lsattr` when trying to write), or SELinux/AppArmor confinement.
- **Investigation Approach:** Run **`namei -l /srv/projects/report.csv`** (the fastest single command in Linux to inspect ownership and `rwx` bits on *every* path component from `/` downward!); check `getfacl /srv/projects/report.csv` (indicated by a `+` in `ls -l`), verify active session groups (`sudo -u <user> id`), and check `lsattr` if write/delete failed.
- **Conceptual Resolution:** Grant directory traversal (`chmod o+x` or group `g+rx` on parent directory), refresh the user's login session if group membership just changed, or adjust ACLs (`setfacl`).
- **Common Interview Mistake:** Checking `ls -l /srv/projects/report.csv` in isolation while completely forgetting to check execute (`x`) permissions on `/srv` and `/srv/projects` via `namei -l`.

```bash
namei -l /srv/projects/report.csv                   # Inspects permissions of /, /srv, /srv/projects, and file!
getfacl /srv/projects/report.csv                    # Check extended POSIX ACLs & effective mask
lsattr /srv/projects/report.csv                     # Check for immutable (+i) or append-only (+a) flags
```

### Scenario 12: A user account has been locked out and cannot log in. How do you find out why and unlock it?

**Interview Answer (Problem Summary):** "Account locked" in Linux is not a single flag—an account can be blocked in **four distinct places**: a locked password hash in `/etc/shadow`, consecutive failed login attempts in `pam_faillock`, an expired account/password date (`chage`), or a non-interactive login shell (`/sbin/nologin`). Checking all four takes 15 seconds and guarantees a clean fix.

- **Possible Causes:** Too many wrong password attempts triggering `pam_faillock`, manual admin lock (`passwd -l` or `usermod -L` prepending `!` in `/etc/shadow`), account expiration date reached (`chage -E`), or shell set to `/usr/sbin/nologin` / `/bin/false` in `/etc/passwd`.
- **Investigation Approach:** Inspect authentication logs (`/var/log/auth.log` on Ubuntu; `/var/log/secure` on RHEL) for the exact PAM module rejecting login; check `sudo passwd -S <user>` (`L`/`LK` = shadow locked, `P`/`PS` = usable), `faillock --user <user>`, `sudo chage -l <user>`, and `getent passwd <user>`.
- **Conceptual Resolution:** Clear failed login counters with `sudo faillock --user <user> --reset`; unlock `/etc/shadow` if administratively locked (`sudo usermod -U <user>` / `sudo passwd -u <user>`); extend account expiry if expired (`sudo chage -E -1 <user>`); or restore `/bin/bash` via `usermod -s /bin/bash <user>`.
- **Common Interview Mistake:** Running `passwd -u <user>` repeatedly and wondering why the user still cannot log in—when the lock actually lives in `pam_faillock` (`faillock --reset`) or account expiration (`chage -l`)!

```bash
sudo passwd -S devuser                              # Check /etc/shadow lock status (L/LK vs P/PS)
sudo faillock --user devuser                        # Check PAM brute-force lockout counter
sudo chage -l devuser                               # Check password & account expiration dates
getent passwd devuser                               # Verify login shell is not /sbin/nologin
```

### Scenario 13: A user has forgotten their password—and what if an admin loses the `root` password on RHEL or Ubuntu?

**Interview Answer (Problem Summary):** Linux stores one-way salted password hashes (`yescrypt`/`SHA-512`) in `/etc/shadow`, so passwords are **never decrypted—only reset**. For any regular user, an authorized admin resets it with `sudo passwd <user>` and forces rotation on first login (`chage -d 0 <user>`). If all `sudo` and `root` credentials are lost on a server with console access (and GRUB is unlocked), you recover `root` via GRUB early-boot rescue.

- **Possible Causes:** Forgotten credentials, departed sole administrator, or corrupted `/etc/shadow` root hash without active `sudo` admins.
- **Investigation Approach:** Confirm console access to the GRUB2 boot menu during system restart and press `e` on the default kernel entry to append a temporary one-time kernel boot parameter.
- **Conceptual Resolution:**
  - **RHEL / Rocky / AlmaLinux:** Append **`rd.break`** to the `linux` line and press `Ctrl+X` -> remount `/sysroot` read-write (`mount -o remount,rw /sysroot`) -> `chroot /sysroot` -> run `passwd root` -> **critically create `touch /.autorelabel`** (because `passwd` inside `initramfs` writes `/etc/shadow` without an SELinux label, which would block all logins after boot!) -> `exit` twice to reboot and relabel.
  - **Ubuntu / Debian:** Replace `ro quiet splash` on the `linux` line with **`rw init=/bin/bash`**, press `Ctrl+X`, run `passwd root`, run `sync`, and reboot (`exec /sbin/init`).
- **Common Interview Mistake:** Resetting the `root` password via `rd.break` on RHEL and **forgetting `touch /.autorelabel`**, leaving `/etc/shadow` unlabeled (`unlabeled_t`) so SELinux blocks every login after reboot!

```bash
# Regular user password reset + force immediate change at next login:
sudo passwd alice && sudo chage -d 0 alice

# RHEL GRUB 'rd.break' console recovery sequence (conceptual steps):
# mount -o remount,rw /sysroot && chroot /sysroot && passwd root && touch /.autorelabel
```

### Scenario 14: A command works for `root` (`sudo` or root shell) but fails for a regular user. How do you diagnose why?

**Interview Answer (Problem Summary):** When a command runs for `root` yet fails for a standard user, the issue falls into one of two buckets: **`command not found`** (environment/`$PATH`/execute bit difference) or **runtime failure / `Permission denied`** (privilege, device group membership, `ulimit`, or config file readability). Looking at the **exact error message** immediately splits these two paths.

- **Possible Causes:** Binary lives in `/sbin`, `/usr/sbin`, or `/opt/.../bin` missing from the user's `$PATH`; script permissions are `700`/`750` owned by `root`; command reads a `600` config/key file or device node (`/dev/ttyUSB0` requiring `dialout` group); binary requires elevated Linux capabilities (`cap_net_admin` / root UID); or restrictive user `ulimit`s (`/etc/security/limits.conf`).
- **Investigation Approach:** As root, check `which <cmd>` or `type -a <cmd>` to locate the binary path and `ls -l $(which <cmd>)`; compare `echo $PATH` as user vs root; if the binary runs and errors out, run `strace -e trace=file <cmd>` as the regular user to see the exact file or device returning `-EACCES`.
- **Conceptual Resolution:** Invoke via absolute path or add `/usr/local/bin` to `/etc/profile.d/*.sh`; fix binary/config read+execute permissions (`755` / `640` with group ownership); add the user to the required hardware/service group; or configure a tightly scoped `/etc/sudoers.d/` rule if genuine privilege is needed.
- **Common Interview Mistake:** Reflexively telling the user "just put `sudo` in front of it" instead of fixing a missing `$PATH` entry or `640` group read permission!

```bash
type -a mytool                                      # Locate exact binary path as root
ls -la /usr/local/sbin/mytool                       # Check owner, group, and o+rx execute bit
sudo -u regularuser strace -e trace=openat mytool   # Spot exact -EACCES file denial
```

### Scenario 15: A service has valid `755` directory and `644` file permissions owned by the right service user, yet fails with `Permission denied` on RHEL or Ubuntu. Why?

**Interview Answer (Problem Summary):** Whenever standard DAC permissions (`chown`/`chmod`) and parent directory traversal (`namei -l`) are verified correct yet the kernel still returns `EACCES (Permission denied)`, **Mandatory Access Control (SELinux on RHEL or AppArmor on Ubuntu)**—or a `systemd` unit sandboxing directive (`ProtectSystem=strict`, `ProtectHome=yes`)—is blocking the daemon!

- **Possible Causes:** Moving (`mv`) files or configuring a non-standard data path (e.g., `/data/mysql` instead of `/var/lib/mysql`) without updating **SELinux contexts** (RHEL) or **AppArmor path profiles** (Ubuntu), a disabled SELinux boolean, a `noexec` mount option on scripts, or `systemd` unit `ReadOnlyPaths=`/`ProtectHome=true`.
- **Investigation Approach:**
  - **RHEL:** Run `getenforce`, inspect `ls -laZ <path>` vs standard `/var/lib/...` labels, and check `sudo ausearch -m avc -ts recent` (or `journalctl -t setroubleshoot`).
  - **Ubuntu:** Check `sudo aa-status` and `sudo dmesg -T | grep -i "apparmor=\"DENIED\""`.
  - **Both:** Inspect `systemctl cat <service>` for `ProtectHome=` or `ReadWritePaths=`.
- **Conceptual Resolution:** On RHEL, register the custom path label permanently using `semanage fcontext -a -t <type> "/custom(/.*)?"` + `restorecon -Rv /custom` (never turn SELinux off globally!); on Ubuntu, add the custom path allowance to `/etc/apparmor.d/local/<profile>` and run `systemctl reload apparmor`.
- **Common Interview Mistake:** Disabling SELinux (`setenforce 0` permanently) or running `chmod 777`—neither of which addresses the root policy mismatch cleanly and violates enterprise security baselines.

```bash
# RHEL: check SELinux context & recent AVC denials
ls -laZ /custom/datadir && sudo ausearch -m avc -ts recent
# Ubuntu: check kernel logs for AppArmor profile denials
sudo journalctl -k --grep="apparmor.*DENIED" -n 20 --no-pager
```

---

## 🚀 Part 4: Boot, Services & System Stability

### Scenario 16: A `systemd` service fails to start. How do you systematically troubleshoot it?

**Interview Answer (Problem Summary):** When `systemctl start <service>` fails, `systemd` tells you *that* the unit exited non-zero, while `journald` and the daemon's own config validator tell you *why*. I follow a repeatable chain: **unit status & exit code -> full unit journal -> built-in config syntax test -> binary/user/path/MAC verification**.

- **Possible Causes:** Syntax error in the application's config file, missing `ExecStart=` binary or bad unit drop-in override, missing runtime directory or wrong ownership on `/var/lib/<app>` or SSL key (`600`), failed `After=`/`Requires=` dependency mount, or SELinux/AppArmor denial.
- **Investigation Approach:** Run `systemctl status <service> -l --no-pager` to inspect `Main PID` exit status (`status=1/FAILURE`, `status=203/EXEC` = missing binary/shebang or missing `+x`!, `status=217/USER` = missing `User=`); read `sudo journalctl -xeu <service>`; inspect merged unit overrides via `systemctl cat <service>`; and run the daemon's native syntax checker (`sshd -t`, `nginx -t`, `apachectl configtest`).
- **Conceptual Resolution:** Fix the broken config line, create/chown the missing directory or user, fix the script shebang/`chmod +x` (for `203/EXEC`), run `sudo systemctl daemon-reload` if any `.service` file changed, and restart (`sudo systemctl restart <service>`).
- **Common Interview Mistake:** Stopping at `systemctl status` (which truncates to the last 10 log lines, often showing only generic `Failed to start...`) without reading earlier lines via `journalctl -u <service> -n 50` or knowing classic `systemd` exit codes like `203/EXEC`!

```bash
systemctl status myapp.service -l --no-pager        # Check active state & exit code (e.g., 203/EXEC)
sudo journalctl -xeu myapp.service -n 50            # Read full error traceback from journald
systemctl cat myapp.service                         # View base unit + all drop-in overrides
```

### Scenario 17: A Linux system enters `emergency mode` during boot (`Give root password for maintenance`). Why did it happen and how do you recover?

**Interview Answer (Problem Summary):** `systemd` drops into **`emergency.target`** during boot almost exclusively when a mandatory **`local-fs.target` filesystem check or mount in `/etc/fstab` fails**, or when root filesystem metadata requires manual `fsck`/`xfs_repair` intervention. Unlike `rescue.target`, emergency mode mounts `/` read-only (`ro`) with virtually no services started.

- **Possible Causes:** A removed, resized, or mis-typed disk `UUID=` in `/etc/fstab` lacking the `nofail` option; filesystem corruption requiring interactive `fsck` (`UNEXPECTED INCONSISTENCY; RUN fsck MANUALLY`); or a broken LVM/RAID volume referenced at boot.
- **Investigation Approach:** Log in with the `root` password at the maintenance prompt; run `journalctl -xb -p err` to spot the exact `Failed to mount /data` or `systemd-fsck` failure unit (`systemctl --failed`).
- **Conceptual Resolution:**
  - If caused by a bad `/etc/fstab` entry: remount `/` read-write (`mount -o remount,rw /`), fix or comment out the offending line in `/etc/fstab`, run `systemctl daemon-reload`, verify `mount -a`, and reboot (`systemctl reboot`).
  - If caused by filesystem corruption: keep the affected partition **unmounted** (or `ro` for `/`) and run `fsck -y /dev/...` or `xfs_repair /dev/...`, then reboot cleanly.
- **Common Interview Mistake:** Trying to edit `/etc/fstab` in emergency mode and getting `Read-only file system` without knowing to run `mount -o remount,rw /` first!

```bash
# Inside emergency mode maintenance shell:
systemctl --failed                                  # Spot the exact failed .mount or fsck unit
mount -o remount,rw /                               # Remount rootfs rw so /etc/fstab can be edited
vi /etc/fstab && systemctl daemon-reload && systemctl reboot
```

### Scenario 18: A production Linux server unexpectedly rebooted overnight. How do you determine the root cause?

**Interview Answer (Problem Summary):** To distinguish a **graceful human/automated reboot** from an **unclean crash (power loss, Kernel Panic, hardware watchdog, or hypervisor reset)**, I inspect boot timelines in `last -x`, previous-boot persistent `systemd` journals (`journalctl -b -1`), crash dumps in `/var/crash/`, and hardware/IPMI logs.

- **Possible Causes:** Unattended security update reboot (`unattended-upgrades` automatic reboot setting), admin-initiated `reboot`/`shutdown`, Kernel Panic (`vm.panic_on_oom=1` or driver bug), sudden power/PSU loss, CPU thermal overheat, or hypervisor host migration/HA fencing reset.
- **Investigation Approach:** Run **`last -x | head -n 15`**—if a clean `shutdown` entry precedes `reboot`, the OS shut down gracefully; if `reboot` appears directly while the previous session shows `crash`, the reset was sudden/unclean! Next, inspect the **tail of the previous boot** via `sudo journalctl -b -1 -n 100` (requires persistent `/var/log/journal/`), check `ls -lh /var/crash/` for `kdump` `vmcore` files, and check `/var/log/apt/history.log` or `dnf history` for automated updates.
- **Conceptual Resolution:** If caused by `unattended-upgrades`, schedule controlled maintenance windows (`Automatic-Reboot-Time`); if `kdump` captured a panic, analyze `vmcore` / patch the buggy kernel; if logs abruptly cut off mid-write with zero panic/shutdown trace, escalate to hardware BMC/iDRAC/iLO/hypervisor event logs for power or hardware resets.
- **Common Interview Mistake:** Checking `dmesg` or `journalctl` without `-b -1`—after a reboot, `dmesg` and default `journalctl -b` only show the **new, healthy boot**, completely missing what happened right before the crash!

```bash
last -x -n 15                                       # Distinguish clean 'shutdown' vs sudden 'crash'
sudo journalctl -b -1 -n 100 --no-pager             # Inspect final 100 log lines of PREVIOUS boot!
ls -la /var/crash/                                  # Check for kdump kernel panic crash dumps
```

---

## ⚙️ Part 5: Processes & Task Scheduling

### Scenario 19: Monitoring alerts show zombie processes (`Z` / `<defunct>`) on a server. What are they, and how do you clean them up?

**Interview Answer (Problem Summary):** A **zombie process (`Z` state)** is an already-dead child process that has released all its RAM, CPU, and open files, keeping only a tiny slot in the kernel process table (`PID` + exit status) waiting for its **parent process (`PPID`)** to read its exit code via the `wait()`/`waitpid()` system call. Because a zombie is **already dead**, `kill -9 <zombie_PID>` does nothing!

- **Possible Causes:** A poorly written parent application forks child workers and ignores `SIGCHLD` without calling `wait()`, or the parent process itself is hung in uninterruptible sleep (`D` state) or frozen at a breakpoint/lock so it cannot reap finished children.
- **Investigation Approach:** Assess severity first—1 or 2 transient zombies consume zero RAM/CPU, whereas thousands of zombies can exhaust `kernel.pid_max` so no new processes can fork! Identify the zombie PIDs **and their Parent PID (`PPID`)** using `ps -eo pid,ppid,stat,user,cmd | awk '$3 ~ /^Z/'`.
- **Conceptual Resolution:** First try nudging the parent process politely with `kill -s SIGCHLD <PPID>` to trigger its signal handler; if the buggy parent still ignores `SIGCHLD` and zombies keep piling up, **restart or terminate the parent process (`PPID`)**—causing all orphaned zombies to be reparented to **`PID 1` (`systemd`)**, which automatically calls `wait()` and reaps them immediately!
- **Common Interview Mistake:** Running `kill -9 <zombie_PID>` in an interview—you cannot kill what is already dead; you must address the **parent (`PPID`)**!

```bash
# List all zombie PIDs alongside their responsible Parent PID (PPID)
ps -eo pid,ppid,stat,cmd | awk 'NR==1 || $3 ~ /^Z/'
ps -fp <PPID>                                       # Inspect which parent daemon owns the zombies
sudo kill -s SIGCHLD <PPID>                         # Nudge parent first; otherwise restart parent service
```

### Scenario 20: A scheduled `cron` job is not executing as expected, even though the script works manually. How do you troubleshoot it?

**Interview Answer (Problem Summary):** When a job works in an interactive Bash terminal but fails or never triggers under `cron`, I split the investigation into **Phase 1: Did the `cron` daemon attempt to launch it?** (daemon state, crontab syntax, permissions) and **Phase 2: Did the command fail immediately once launched?** (minimal `$PATH`, `/bin/sh` vs `bash`, relative paths, or unescaped `%`).

- **Possible Causes:** `cron` (Ubuntu) / `crond` (RHEL) daemon stopped; user blocked in `/etc/cron.allow` / `/etc/cron.deny` or expired password/account in PAM (`account` check fails for `cron`!); missing 6th `username` column or wrong file permissions (`!= 0644` or non-root owner) in `/etc/cron.d/`; unescaped `%` in `date +%F`; missing execute `+x` bit or missing shebang; or bare commands failing under `cron`'s minimal `PATH=/usr/bin:/bin`.
- **Investigation Approach:** Verify `systemctl is-active cron || systemctl is-active crond`; grep `/var/log/syslog` (Ubuntu) or `/var/log/cron` (RHEL) for the job name or rejections like `BAD FILE MODE`, `WRONG FILE OWNER`, or `PAM ERROR (Account expired)`; inspect the crontab line for `%` signs, 5- vs 6-field format, and trailing newline; then test the script inside a clean stripped environment (`env -i HOME=$HOME PATH=/usr/bin:/bin /bin/sh -c '/path/to/script.sh'`).
- **Conceptual Resolution:** Fix `/etc/cron.d/` permissions (`0644`, `root:root`) and include the 6th user column; escape `\%` in crontabs; add `#!/usr/bin/env bash` + `chmod +x` + explicit `PATH=` inside the script; and redirect `>> /var/log/myjob.log 2>&1` so future runtime errors are captured clearly.
- **Common Interview Mistake:** Forgetting that **`cron` checks PAM `account` validity**—if a service user's account or password expired (`chage -l`), `cron` silently refuses to run their jobs even though the script and crontab syntax are flawless!

```bash
# 1) Check cron execution & PAM/mode errors in logs (Ubuntu vs RHEL)
sudo grep -i cron /var/log/syslog /var/log/cron 2>/dev/null | tail -n 25
# 2) Simulate cron's exact stripped-down environment to reproduce script failure interactively!
env -i HOME=/root PATH=/usr/bin:/bin /bin/sh -c '/usr/local/bin/myjob.sh'
```

</div>
