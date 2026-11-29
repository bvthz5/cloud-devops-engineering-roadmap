<div align="center">

# 12. Logs & Troubleshooting — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[🏠 Master Index](./README.md) | [⬅️ Prev: 11. Linux Shell & Bash](./11_Linux_Shell_and_Bash.md) | [➡️ Next: 13. Scheduling & Automation](./13_Scheduling_and_Automation.md)

</div>

---

<div align="justify">

## 📊 Topic Classification Overview

| Category | Core Concepts & Tools Covered |
|:---|:---|
| **Log File Architecture (`/var/log`)** | System logs (`syslog` vs `messages`), Auth logs (`auth.log` vs `secure`), Kernel (`kern.log`), Boot (`boot.log`), Application subdirectories, Binary login records (`wtmp`, `btmp`, `lastlog`) |
| **Log Inspection & Rotation** | `journalctl`, `dmesg` (`dmesg -T`), `rsyslog`, `logrotate` (`/etc/logrotate.conf`, `/etc/logrotate.d/`, `create` vs `copytruncate`) |
| **Access & Execution Errors** | `Permission denied` (DAC bits, directory `+x`, `noexec`, `chattr +i`, SELinux/AppArmor), `Command not found` (`PATH`, `sbin`, missing package) |
| **Resource Exhaustion Triage** | Disk full (`df -h`, `du -xhd1`, `df -i` inode exhaustion, deleted open files `lsof +L1`), High CPU (`top`, load average, `us`/`sy`/`wa`), High Memory (`free -h`, OOM Killer) |
| **System, Service & Storage Recovery** | Failed services (`systemctl --failed`, exit codes), Boot failures (`GRUB`, `initramfs`, broken `/etc/fstab`), Read-only filesystems & Filesystem errors (`fsck`, `xfs_repair`) |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

**Q1. Where are general system logs and authentication logs stored on Ubuntu/Debian versus RHEL?**  
Ubuntu/Debian writes general system events to `/var/log/syslog` and authentication/`sudo`/PAM events to `/var/log/auth.log`, whereas RHEL/Rocky/AlmaLinux writes general events to `/var/log/messages` and authentication events to `/var/log/secure`.

**Q2. What is `dmesg`, and why is `dmesg -T` preferred during troubleshooting?**  
[`dmesg`](https://man7.org/linux/man-pages/man1/dmesg.1.html) reads the **kernel ring buffer** in memory (hardware detection, block I/O errors, OOM kills); passing `-T` (`--ctime`) converts raw seconds-since-boot timestamps into human-readable wall-clock dates and times.

**Q3. Why shouldn't you open `/var/log/wtmp`, `/var/log/btmp`, or `/var/log/lastlog` with `cat` or `less`?**  
Those three files are **structured binary records**, not plain text—read successful login/reboot history (`wtmp`) with [`last`](https://man7.org/linux/man-pages/man1/last.1.html), failed login attempts (`btmp`) with `sudo lastb`, and each user's most recent login (`lastlog`) with `lastlog`.

**Q4. What is the purpose of `logrotate` in Linux?**  
[`logrotate`](https://man7.org/linux/man-pages/man8/logrotate.8.html) automatically rotates, compresses (`.gz`/`.xz`), archives, and prunes growing log files in `/var/log/` on a daily/weekly or size-based schedule so runaway logs cannot exhaust disk space.

**Q5. How do you inspect current and previous boot logs on Linux?**  
Check `/var/log/boot.log` for service startup transcripts from the latest boot, or run [`journalctl -b 0`](https://man7.org/linux/man-pages/man1/journalctl.1.html) (current boot) and `journalctl -b -1` (previous boot, when persistent journals are enabled).

**Q6. What are the three distinct root causes of a `No space left on device` (Disk Full) error?**  
A filesystem can report out-of-space due to **1. 100% block consumption** (`df -h`), **2. 100% inode exhaustion** from millions of tiny files (`df -i`), or **3. unlinked (deleted) large files still held open** by a running process (`lsof +L1`).

**Q7. Why does the Linux kernel automatically remount a filesystem as Read-Only?**  
When the kernel detects severe disk I/O errors, controller timeouts, or journal metadata corruption (controlled by the `errors=remount-ro` mount option), it immediately locks the filesystem read-only as a fail-safe to prevent irreversible data corruption.

**Q8. Where are kernel and dedicated application logs stored under `/var/log/`?**  
Ubuntu/Debian isolates persistent kernel messages in `/var/log/kern.log` (RHEL merges them into `/var/log/messages` alongside `journalctl -k`), while complex subsystems maintain dedicated subdirectories such as `/var/log/apt/`, `/var/log/audit/`, and `/var/log/postgresql/`.

---

## 🟢 Part 2: Basic Interview Questions

### Q9. Compare `/var/log/` file conventions between Ubuntu/Debian and RHEL/Rocky Linux.

**Answer:** Both families follow the Filesystem Hierarchy Standard (`/var/log/`), but `rsyslog` facility routing differs: Ubuntu/Debian separates general messages (`/var/log/syslog`), security/PAM/sudo (`/var/log/auth.log`), kernel (`/var/log/kern.log`), and package logs (`/var/log/dpkg.log`, `/var/log/apt/`). RHEL/Rocky routes general + kernel messages to `/var/log/messages`, auth/sudo to `/var/log/secure`, cron jobs to `/var/log/cron`, and package events to `/var/log/dnf.log`.

- **Detailed Explanation:** Note that minimal installations of newer Debian 12 and Fedora/RHEL variants may rely solely on `systemd-journald` (`/var/log/journal/`) out of the box unless `rsyslog` is installed.
- **Interviewer Expectation:** Instant recall of `syslog` vs `messages` and `auth.log` vs `secure` across the two major enterprise Linux families.
- **Common Mistake:** Looking for `/var/log/auth.log` during a security audit on Rocky Linux when RHEL stores `sudo` and PAM logs in `/var/log/secure`.

```bash
sudo tail -n 20 /var/log/syslog /var/log/auth.log      # Ubuntu/Debian
sudo tail -n 20 /var/log/messages /var/log/secure      # RHEL/Rocky
```

### Q10. How do you audit user login history, failed authentication attempts, and reboot timelines?

**Answer:** Linux records session events in binary accounting files inside `/var/log/`: run `last` (reads `/var/log/wtmp`) to view successful user sessions and `system boot` entries, `sudo lastb` (reads `/var/log/btmp`, restricted `0600` root-only) to inspect failed login attempts, and `lastlog` (reads `/var/log/lastlog`) to check when every `/etc/passwd` account last logged in.

- **Detailed Explanation:** Combine binary accounting summaries with text details in `/var/log/auth.log` (Ubuntu) or `/var/log/secure` (RHEL) to inspect exact `sudo` commands executed by administrators and PAM failure reasons.
- **Interviewer Expectation:** Mapping `wtmp` -> `last`, `btmp` -> `lastb`, and `lastlog` -> `lastlog` accurately.
- **Common Mistake:** Running `lastb` as an unprivileged user and getting `Permission denied` (`/var/log/btmp` is root-restricted because users sometimes accidentally type passwords into the username prompt!).

```bash
last -n 10 -x                    # Recent logins + system shutdown/reboot events
sudo lastb -n 10                 # Last 10 failed login attempts from /var/log/btmp
```

### Q11. How do you systematically troubleshoot a `Permission denied` error?

**Answer:** Check permissions from the ground up: **1.** Identify your effective user and groups (`id`), **2.** Inspect file ownership and `rwx` mode bits (`ls -l`), **3.** Verify **every parent directory** along the full path grants execute/search (`x`) traversal permission (`namei -l /full/path`), and **4.** If running a script/binary, verify the `+x` executable bit is set.

- **Detailed Explanation:** [`namei -l`](https://man7.org/linux/man-pages/man1/namei.1.html) (from `util-linux`) is the fastest diagnostic tool because a missing `x` bit on `/opt/app` causes `Permission denied` on `/opt/app/data/report.txt` even if `report.txt` itself is `0666` (`rw-rw-rw-`)!
- **Interviewer Expectation:** Checking parent directory traversal (`namei -l`) and current user identity (`id`) rather than blindly running `chmod 777`.
- **Common Mistake:** Running `chmod 777` on files as a troubleshooting reflex, creating severe local privilege-escalation vulnerabilities.

```bash
id                               # Verify current UID, GID, and supplementary groups
namei -l /srv/reports/daily.csv  # Inspect owner & rwx permissions at every path level
```

### Q12. How do you troubleshoot a `command not found` error in Linux?

**Answer:** `command not found` (exit code `127`) occurs for one of four reasons: **1.** A typo in the command name, **2.** The binary resides in a directory missing from your `$PATH` (commonly `/sbin` or `/usr/sbin` for non-root users on Debian, or `/usr/local/bin` / `/opt`), **3.** You invoked a script in the current directory as `script.sh` instead of `./script.sh`, or **4.** The package providing the utility is not installed yet.

- **Detailed Explanation:** Diagnose by inspecting `echo "$PATH"`, searching standard binary locations with `whereis <cmd>`, and querying repository file providers (`dnf provides */<cmd>` on RHEL or `apt-file search bin/<cmd>` on Ubuntu).
- **Interviewer Expectation:** Covering `$PATH`, `/usr/sbin` admin paths, `./` for current directory security, and missing packages.
- **Common Mistake:** Reinstalling a package that is already installed in `/usr/sbin/fdisk` simply because an unprivileged user did not prefix `sudo` or `/usr/sbin/`.

```bash
echo "$PATH" && whereis fdisk    # Check active PATH and locate binary on disk
```

### Q13. How do `systemd-journald` and `rsyslog` coexist on modern Linux distributions?

**Answer:** `systemd-journald` captures all early-boot, kernel, and service `stdout`/`stderr` messages first into structured, indexed binary files, and—when `rsyslog` is installed—forwards events over a local Unix socket (`/run/systemd/journal/syslog`) so `rsyslog` can write traditional plain-text files like `/var/log/syslog` or `/var/log/messages`.

- **Detailed Explanation:** This gives administrators the best of both worlds: fast indexed metadata filtering via `journalctl` (`-u`, `-p`, `-b`) alongside durable, grep-friendly plain-text archives managed by `logrotate` in `/var/log/`.
- **Interviewer Expectation:** Understanding the flow (`Apps/Kernel -> journald -> local socket -> rsyslog -> /var/log/*`).
- **Common Mistake:** Thinking `journalctl` reads `/var/log/syslog` or `/var/log/messages`—`journalctl` reads binary `.journal` files exclusively.

```bash
journalctl -k -p err             # Kernel errors only via journald
```

### Q14. What critical hardware and kernel events should you look for in `dmesg`?

**Answer:** Administrators check `sudo dmesg -T` first whenever investigating **Out-Of-Memory (OOM) Killer** process terminations (`Out of memory: Killed process`), **disk/NVMe/SCSI I/O timeouts** (`Buffer I/O error on dev`), **filesystem corruption** (`EXT4-fs error` / `XFS (sda1): Metadata corruption`), and segfaulting binaries (`segfault at ...`).

- **Detailed Explanation:** On hardened kernels where `kernel.dmesg_restrict = 1` (default on modern Ubuntu and RHEL), running `dmesg` requires `sudo`. Use `dmesg -T -l err,crit,alert,emerg` to strip informational boot noise and view only severe kernel faults.
- **Interviewer Expectation:** Knowing concrete kernel-level symptoms (OOM Killer, block I/O failures, filesystem errors, segfaults) visible only in kernel logs.
- **Common Mistake:** Searching only application logs when a process vanishes abruptly—the application never gets a chance to log its own `SIGKILL` (`kill -9`) from the kernel OOM Killer!

```bash
sudo dmesg -T -l err,crit,alert,emerg          # Filter kernel ring buffer to errors+ with timestamps
sudo dmesg -T | grep -iE 'oom|killed|i/o|error'
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q15. How is `logrotate` configured and scheduled on Ubuntu and RHEL?

**Answer:** Global defaults (weekly rotation, retention count `rotate 4`, compression) live in `/etc/logrotate.conf`, which includes package-specific drop-in policies from `/etc/logrotate.d/*` (for example, `/etc/logrotate.d/rsyslog`). Modern Ubuntu and RHEL trigger `logrotate` automatically once per day via `logrotate.timer` (`systemd` timer) or `/etc/cron.daily/logrotate`, tracking last-rotated dates in `/var/lib/logrotate/status` (`logrotate.status` on RHEL).

- **Detailed Explanation:** Key directives inside `/etc/logrotate.d/` blocks include `daily`/`weekly`, `size 100M`, `rotate 7`, `compress`, `delaycompress`, `missingok` (ignore missing log silently), and `notifempty`.
- **Interviewer Expectation:** Knowing `/etc/logrotate.conf`, `/etc/logrotate.d/`, and the state file `/var/lib/logrotate/`.
- **Common Mistake:** Assuming `logrotate` runs as a continuous background daemon—it is a scheduled one-shot job!

```bash
systemctl status logrotate.timer               # Check daily systemd schedule for logrotate
cat /etc/logrotate.d/rsyslog                   # Inspect distro log rotation policy
```

### Q16. What is the difference between `create` (+ `postrotate`) and `copytruncate` in `logrotate`?

**Answer:** Standard **`create`** mode atomically renames `app.log` to `app.log.1`, creates a fresh empty `app.log` (with a new inode), and runs a `postrotate` script (`systemctl kill -s HUP app.service`) telling the daemon to close its old file descriptor and open the new file. **`copytruncate`** copies `app.log` to `app.log.1` and truncates the original file in place to `0` bytes so legacy apps that cannot reopen log files keep writing to the same inode.

- **Detailed Explanation:** Always prefer `create` + signal reload when supported because it is atomic and zero-loss; `copytruncate` requires double disk I/O during the copy and risks losing log lines written in the brief millisecond gap between copying and truncating!
- **Interviewer Expectation:** Explaining file descriptors/inodes in `create` vs `copytruncate` and the data-loss window of `copytruncate`.
- **Common Mistake:** Rotating a log via `mv app.log app.log.1` without signaling the daemon (`postrotate`) or using `copytruncate`—the daemon keeps writing invisibly into `app.log.1`!

```text
/var/log/custom-worker/*.log {
    daily
    rotate 7
    compress
    delaycompress
    missingok
    notifempty
    create 0640 root adm
    postrotate
        systemctl reload-or-restart custom-worker.service >/dev/null 2>&1 || true
    endscript
}
```

### Q17. How do you systematically troubleshoot High CPU usage on a Linux server?

**Answer:** Start with `uptime` and `nproc` (or `lscpu`) to compare the 1-, 5-, and 15-minute **load averages** against available CPU cores. Next, open [`top`](https://man7.org/linux/man-pages/man1/top.1.html) (press `1` to expand per-core stats, `P` to sort by `%CPU`) or `ps aux --sort=-%cpu` to check CPU time breakdown: **`us`** (user-space code), **`sy`** (kernel system calls), and **`wa`** (I/O wait).

- **Detailed Explanation:** High `us` points to compute-heavy application loops (inspect threads with `top -Hp <PID>`); high `sy` points to excessive context switching or process forks (`vmstat 1`); and high load average paired with low `us` + high **`wa`** means processes are actually blocked waiting on slow **disk I/O**, not CPU!
- **Interviewer Expectation:** Distinguishing user CPU (`us`), kernel CPU (`sy`), and disk I/O wait (`wa`) when interpreting load average vs core count.
- **Common Mistake:** Assuming a high load average in `uptime` always means CPU saturation—Linux includes uninterruptible disk-wait (`D` state) tasks in load average!

```bash
uptime && nproc                                # Compare load averages against total CPU cores
ps -eo pid,ppid,user,stat,%cpu,%mem,comm --sort=-%cpu | head -n 10
```

### Q18. How do you troubleshoot High Memory usage and OOM Killer events?

**Answer:** Run [`free -h`](https://man7.org/linux/man-pages/man1/free.1.html) and look strictly at the **`available`** column—not `free`—because Linux aggressively borrows unused RAM for reclaimable disk `buff/cache` and frees it instantly when applications need memory. If `available` RAM approaches zero and swap (`si`/`so` in `vmstat 1`) thrashes, identify top resident memory consumers (`RES` / `rss`) using `ps aux --sort=-%mem` or `top` (`M`).

- **Detailed Explanation:** When both `available` RAM and swap are exhausted, the kernel **OOM Killer** scores processes (`oom_score`) and sends `SIGKILL` (`9`) to free memory immediately, logging the exact victim PID and memory footprint in `dmesg -T` and `/var/log/syslog` or `/var/log/messages`.
- **Interviewer Expectation:** Knowing `available` vs `free` (`buff/cache` misconception), swap thrashing (`vmstat`), and verifying OOM kills via `dmesg`.
- **Common Mistake:** Opening an incident ticket because `free -h` shows only 200 MB `free` when 12 GB is sitting healthy inside `buff/cache` (`available` = 12 GB)!

```bash
free -h                                        # Always check 'available', NOT 'free'
ps -eo pid,user,%mem,rss,comm --sort=-rss | head -n 10
```

### Q19. What is your step-by-step workflow to diagnose a Failed Service?

**Answer:** **1.** Check overall host impact via `systemctl --failed` and `systemctl status <unit>` (noting the `Active:` line, `Main PID` exit code, and recent log snippet), **2.** Read full context in `sudo journalctl -xeu <unit>`, **3.** Run the application's built-in config syntax check (if available) and verify file ownership/permissions for the service's `User=`, and **4.** Check Mandatory Access Control logs (`ausearch -m avc` on RHEL SELinux or `dmesg | grep DENIED` on Ubuntu AppArmor).

- **Detailed Explanation:** Avoid restarting blindly; read the exact error line in `journalctl` (missing config file, syntax typo on line 42, read-only directory, or permission mismatch) and verify disk space (`df -h`) before restarting and confirming `systemctl is-active <unit>`.
- **Interviewer Expectation:** Structured root-cause diagnosis covering status, journals, config syntax, permissions, disk space, and SELinux/AppArmor.
- **Common Mistake:** Running a service binary manually as `root` in a terminal to "test" it—which succeeds as `root` (`UID 0`) and creates root-owned state/log files that break the service even worse when `systemd` launches it as a non-root service user!

```bash
systemctl status auditd.service
sudo journalctl -xeu auditd.service --no-pager | tail -n 30
```

### Q20. How do you pinpoint and resolve a Disk Full condition (`df -h` vs `df -i` vs `du`)?

**Answer:** Run `df -hT` first to identify *which mounted filesystem* is at 100% block capacity, and simultaneously check `df -i` to confirm whether **inodes (`IUse%`)** are exhausted instead of blocks. Once you identify the full mountpoint (e.g., `/var`), drill down top-down staying strictly on that single filesystem using `sudo du -xhd1 /var | sort -h`.

- **Detailed Explanation:** Passing **`-x`** (`--one-file-system`) to `du` prevents scanning across nested virtual or separate disk mounts (`/proc`, `/sys`, `/mnt`). If `df -i` shows `100%` inodes used (caused by millions of tiny `0`-byte spool/session files), locate the directory holding the highest file count using `find /var -xdev -printf '%h\n' | sort | uniq -c | sort -nr | head`.
- **Interviewer Expectation:** Checking both blocks (`df -h`) and inodes (`df -i`), and using `du -x` (`--one-file-system`) systematically.
- **Common Mistake:** Running `du -sh /*` from root without `-x`, hanging on virtual `/proc` or scanning multi-terabyte external mounts unrelated to `/`.

```bash
df -hT && df -i                                # Check both block space and inode usage
sudo du -xhd1 /var | sort -h                   # Drill down largest dirs on /var filesystem only
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q21. Why does `df -h` still show 100% disk usage after you deleted a 20 GB log file with `rm`, and how do you fix it without rebooting?

**Answer:** In Linux, `rm` only unlinks the directory filename entry—the kernel cannot free the underlying disk blocks until **every open file descriptor** referencing that inode is closed (`link count = 0` AND `open FD count = 0`). If a running daemon still holds the deleted `/var/log/huge.log` open for writing, `du` drops immediately (because `du` walks directory trees), while `df` stays at 100%!

- **Detailed Explanation:** Identify the exact PID holding unlinked open files using `sudo lsof +L1` (files with link count `< 1`). Reclaim the disk space instantly without a server reboot by reloading or restarting that specific service (`systemctl reload-or-restart <service>`), or truncating its file descriptor (`/proc/<PID>/fd/<FD>`) if restarting the process is unsafe.
- **Interviewer Expectation:** Explaining `df` (superblock block accounting) vs `du` (directory tree walk), `lsof +L1`, and graceful daemon reload vs rebooting.
- **Common Mistake:** Rebooting an entire production server just to release disk space held by a single deleted log file!

```bash
sudo lsof +L1                                  # List open files whose directory link was deleted
sudo systemctl reload-or-restart rsyslog       # Close stale FD so kernel frees disk blocks immediately
```

### Q22. How do you troubleshoot Linux System Boot Failures across the boot pipeline?

**Answer:** Isolate *which stage* failed: **1. Bootloader (`GRUB`)** (`grub rescue>` -> damaged bootloader config or wrong root UUID), **2. Kernel / `initramfs`** (`Kernel panic - not syncing` or `dracut`/`initramfs` shell -> missing storage driver or corrupted initramfs image; boot the previous working kernel from the GRUB menu and rebuild via `update-initramfs -u` on Ubuntu or `dracut -f` on RHEL), or **3. `systemd` / `/etc/fstab`** (drops into `emergency` mode -> typo or missing disk UUID in `/etc/fstab`).

- **Detailed Explanation:** Linux distributions always keep the previous 2–3 working kernels installed in `/boot/` specifically so an administrator can select the prior kernel at the GRUB menu if a new kernel or `initramfs` update fails to mount root!
- **Interviewer Expectation:** Breaking boot failures cleanly into GRUB -> Kernel/`initramfs` (`update-initramfs` vs `dracut`) -> `/etc/fstab`/systemd emergency shell.
- **Common Mistake:** Deleting all older kernels from `/boot` manually or leaving out fallback kernels before verifying a new kernel boots cleanly.

```bash
# Rebuild corrupted initramfs after booting into fallback kernel:
sudo update-initramfs -u -k all                # Ubuntu/Debian
sudo dracut -f --regenerate-all                # RHEL/Rocky
```

### Q23. How do you safely diagnose and repair Read-Only Filesystems and Filesystem Errors?

**Answer:** First inspect `sudo dmesg -T` and `smartctl -a /dev/sdX` (`smartmontools`) to determine whether the underlying disk hardware is physically failing or suffered a transient power/controller glitch. To repair filesystem metadata corruption, boot into rescue media (or unmount a non-root partition completely) and run [`fsck -y /dev/sdXN`](https://man7.org/linux/man-pages/man8/fsck.8.html) (`e2fsck`) for **ext4** or [`xfs_repair /dev/sdXN`](https://man7.org/linux/man-pages/man8/xfs_repair.8.html) for **XFS** (default on RHEL).

- **Detailed Explanation:** **Never** run `e2fsck` or `xfs_repair` on a filesystem currently mounted read-write—doing so causes catastrophic metadata corruption! If physical disk SMART health reports failing sectors, copy/backup critical readable data *first* while it is safely read-only before attempting destructive repair writes.
- **Interviewer Expectation:** Checking `dmesg`/SMART first, unmounting before repair, and distinguishing `e2fsck` (ext4, Ubuntu default) from `xfs_repair` (XFS, RHEL default).
- **Common Mistake:** Immediately forcing `mount -o remount,rw /` on a damaged filesystem without reading `dmesg` or running `fsck`/`xfs_repair` first.

```bash
findmnt -no OPTIONS /data                      # Check if 'ro' (read-only) was triggered
sudo umount /data && sudo fsck -f /dev/sdb1    # Unmount first, then check/repair ext4
```

### Q24. Why can even the `root` user receive `Permission denied` or `Operation not permitted` on a `777` file?

**Answer:** Standard DAC (`rwx`) permissions are only one layer! Even `root` (`UID 0`) is blocked when: **1.** Trying to execute a binary on a filesystem mounted with **`noexec`** (`/tmp` or `/dev/shm` hardening), **2.** Modifying a file marked **immutable** (`i` attribute via `chattr +i`, inspected with `lsattr`), **3.** Writing to a filesystem mounted **read-only (`ro`)**, or **4.** Blocked by **SELinux** (`Enforcing` on RHEL) or **AppArmor** profiles (Ubuntu).

- **Detailed Explanation:** Check mount flags with `findmnt`, extended ext4/XFS attributes with `lsattr`, and SELinux status with `getenforce` + `/var/log/audit/audit.log` (`ls -Z` shows SELinux security contexts).
- **Interviewer Expectation:** Naming non-DAC security and mount controls (`noexec`, `ro`, `lsattr`/`chattr +i`, SELinux/AppArmor).
- **Common Mistake:** Being baffled when `root` cannot edit `/etc/sudoers` or `/etc/passwd` because someone previously set `chattr +i` on it.

```bash
findmnt -T /tmp/installer.sh                   # Check for 'noexec' or 'ro' mount options
lsattr /etc/fstab                              # Check for 'i' (immutable) or 'a' (append-only) flag
getenforce                                     # RHEL/Rocky: check if SELinux is Enforcing
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q25. Scenario: Users report a batch job fails with `No space left on device`, yet `df -h` shows every partition has over 50% free GBs! How do you diagnose and resolve this?

**Answer:** Immediately run `df -i`! When `df -h` shows plenty of gigabytes free yet file creation fails with `No space left on device` (`ENOSPC`), the filesystem has almost certainly hit **100% inode exhaustion** (`IUse% = 100%`) caused by millions of tiny files (for example, uncleaned `/var/spool/` mail/cron drops or `/tmp` cache fragments).

- **Detailed Explanation:** Every file, symlink, and directory on `ext4` consumes one fixed inode allocated at `mkfs.ext4` format time regardless of byte size. Locate the directory containing millions of tiny files (`find /var -xdev -printf '%h\n' | sort | uniq -c | sort -nr | head -n 5`) and delete obsolete files using `find <dir> -type f -mtime +7 -delete` (avoid `rm *`, which crashes with `Argument list too long`!).
- **Interviewer Expectation:** Diagnosing inode exhaustion (`df -i`) AND knowing `rm *` fails on millions of files (`ARG_MAX`), requiring `find ... -delete`.
- **Common Mistake:** Running `rm -f /var/spool/app/*` on 2 million files, hitting `bash: /bin/rm: Argument list too long`, and getting stuck.

```bash
df -i                                          # Confirm 100% IUse% (inode exhaustion)
sudo find /var/tmp/spool -type f -mtime +7 -delete   # Bypass shell ARG_MAX safely
```

### Q26. Scenario: After adding a new secondary `/data` partition entry to `/etc/fstab` and rebooting, the server drops into `You are in emergency mode`. How do you recover and prevent this in the future?

**Answer:** Authenticate with the root password in the emergency shell, run `journalctl -xb -p err` to spot the failed mount line, remount `/` read-write (`mount -o remount,rw /`), comment out or fix the bad UUID/filesystem type in `/etc/fstab`, run `systemctl daemon-reload`, and reboot (`systemctl default` or `reboot`).

- **Detailed Explanation:** Two rules prevent `/etc/fstab` boot outages permanently: **1.** Always test every edit *before* rebooting by unmounting the target and running `sudo mount -a` (plus `sudo findmnt --verify`), and **2.** Add the `nofail` mount option on non-critical secondary data volumes so a missing disk never halts OS boot!
- **Interviewer Expectation:** Knowing `mount -o remount,rw /` in emergency mode, `systemctl daemon-reload` (because `systemd-fstab-generator` converts `fstab` to `.mount` units), `mount -a`, and `nofail`.
- **Common Mistake:** Rebooting right after editing `/etc/fstab` without testing `sudo mount -a` and `sudo findmnt --verify` first!

```bash
mount -o remount,rw /                          # Unlock read-only root in emergency mode
vi /etc/fstab                                  # Fix typo or add 'defaults,nofail'
sudo findmnt --verify && sudo mount -a         # Always validate fstab before rebooting!
```

### Q27. Scenario: Overnight, a memory-heavy analytics worker vanished at 03:14 AM without writing any crash stack trace in its own `/var/log/analytics/` log file. How do you prove what terminated it?

**Answer:** Check kernel and `systemd` logs around 03:14 AM using `sudo journalctl --since "03:10" --until "03:20"` and `sudo dmesg -T | grep -i -C 3 "killed process"`. When an application disappears with zero application-level shutdown logs, it received an uncatchable **`SIGKILL` (`9`)**—most commonly fired by the Linux kernel **OOM Killer** during a memory spike!

- **Detailed Explanation:** Unlike `SIGTERM` (`15`), `SIGKILL` (`9`) is handled strictly inside the kernel scheduler without notifying user-space signal handlers, making it physically impossible for the process to flush a farewell log line. `systemctl status <unit>` will also show `Main PID: ... (code=killed, signal=KILL)` or `Result: oom-kill`.
- **Interviewer Expectation:** Connecting "vanished with zero app logs" directly to `SIGKILL` (`9`) / Kernel OOM Killer and proving it via `dmesg -T` / `journalctl`.
- **Common Mistake:** Blaming application logging code when no process on Linux can catch, block, or log `SIGKILL`.

```bash
sudo journalctl -k --since "03:00" --until "03:30"   # Inspect kernel logs in exact window
systemctl status analytics-worker.service            # Look for 'Result: oom-kill' / 'signal=KILL'
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q28. How do you safely empty a huge, actively written log file right now without deleting it or restarting the service?

**Answer:** Truncate the file in place to `0` bytes using [`truncate -s 0 /var/log/app.log`](https://man7.org/linux/man-pages/man1/truncate.1.html) (or shell redirection `: > /var/log/app.log` inside a root shell). Truncating preserves the exact same filename, inode, ownership, permissions, and SELinux context while freeing 100% of its disk blocks immediately!

- **Detailed Explanation:** Note that `sudo > /var/log/app.log` fails with `Permission denied` because your unprivileged shell evaluates `>` redirection *before* invoking `sudo`! Always use `sudo truncate -s 0 /var/log/app.log`.
- **Interviewer Expectation:** Recommending `sudo truncate -s 0` instead of `rm` so open daemon file descriptors never become orphaned (`lsof +L1`).
- **Common Mistake:** Deleting active logs with `sudo rm /var/log/syslog`, which both fails to free disk space (`rsyslog` keeps the deleted inode open) and stops new logs from appearing on disk!

```bash
sudo truncate -s 0 /var/log/huge-worker.log    # Zero out file size safely in place
```

### Q29. What does high `wa` (`%iowait`) in `top` or `vmstat` mean during troubleshooting?

**Answer:** High `wa` (`iowait`) means CPU cores are sitting **idle** strictly because runnable processes are blocked in uninterruptible sleep (`D` state in `ps`/`top`) waiting for slow local disk reads, synchronous writes, or heavy swap thrashing to finish.

- **Detailed Explanation:** Diagnose which block device is saturated (`%util` near 100%, high `await` latency) using `iostat -xz 1` (`sysstat` package) and pinpoint the exact process generating heavy disk reads/writes using `sudo iotop -o` or `pidstat -d 1`.
- **Interviewer Expectation:** Clarifying that `iowait` is *idle CPU waiting on storage bottlenecks*, investigated with `iostat -xz` and `iotop`.
- **Common Mistake:** Requesting more CPU cores for a server suffering high `wa`, which does nothing to speed up a saturated disk!

```bash
vmstat 1 5                                     # Check 'b' (blocked tasks), 'si'/'so' (swap), 'wa'
iostat -xz 1 3                                 # Inspect per-disk latency (await) & %util
```

### Q30. Can you run `fsck` or `xfs_repair` on a mounted read-write filesystem?

**Answer:** **Never!** Running `fsck` (`e2fsck`) or `xfs_repair` on a live mounted read-write filesystem causes severe corruption because the kernel's in-memory page/dentry caches and active journal conflict directly with raw block edits made on disk by the repair utility.

- **Detailed Explanation:** Always unmount the volume first (`sudo umount /data`). If the root `/` filesystem itself needs repair, either boot into a live rescue ISO/initramfs shell where `/` is unmounted, or schedule an automatic boot-time check before `/` mounts RW via the kernel parameter `fsck.mode=force fsck.repair=yes`.
- **Interviewer Expectation:** Emphatic safety refusal to run `fsck` on mounted RW volumes, plus knowing `fsck.mode=force` for root `/`.
- **Common Mistake:** Passing dangerous override flags to force `e2fsck` on a mounted partition and destroying the filesystem superblock.

```bash
# Check filesystem health safely read-only (-n = no changes) or unmount first:
sudo umount /mnt/backup && sudo e2fsck -f /dev/sdc1
```

### Q31. How do you dry-run and manually force a new `/etc/logrotate.d/` rule without waiting until tomorrow?

**Answer:** Always test syntax and rotation logic safely first in debug/dry-run mode with `sudo logrotate -d /etc/logrotate.d/<app>`, which prints every step it *would* take without touching a single file on disk. Once verified, execute an immediate rotation even if the schedule hasn't elapsed using `sudo logrotate -vf /etc/logrotate.d/<app>`.

- **Detailed Explanation:** Catching a typo or missing `create` user/group (`create 0640 non_existent_user adm`) with `logrotate -d` immediately prevents silent daily failures that let `/var/log/` fill up weeks later.
- **Interviewer Expectation:** Knowing both `-d` (dry-run debug) and `-f` (`--force`) flags for `logrotate` validation.
- **Common Mistake:** Deploying a custom `/etc/logrotate.d/` config and never testing `logrotate -d`, discovering syntax errors only after `/var` hits 100% disk usage.

```bash
sudo logrotate -d /etc/logrotate.d/rsyslog     # Safe dry-run: validate config & preview actions
sudo logrotate -vf /etc/logrotate.d/rsyslog    # Verbose forced rotation right now
```

---

[🏠 Master Index](./README.md) | [⬅️ Prev: 11. Linux Shell & Bash](./11_Linux_Shell_and_Bash.md) | [➡️ Next: 13. Scheduling & Automation](./13_Scheduling_and_Automation.md)

</div>
