<div align="center">

# 18. Quick Revision, Frequently Repeated Q&As & Common Mistakes

**Linux Interview Preparation System • Rapid Pre-Interview Revision Sheet**

[🏠 Master Index](./README.md) | [⬅️ Prev: 17. Commands Reference](./17_Important_Linux_Commands_Reference.md)

</div>

---

<div align="justify">

## ⚡ How to Use This Quick-Revision Guide

Use this sheet **30 minutes before an interview** to refresh the most frequently repeated, rapid-fire Linux questions. Every answer below is intentionally **short, crisp, and spoken-ready**, classified by topic, followed by a cross-distribution comparison table and the most common mistakes candidates make in technical rounds.

---

## 🗂️ Part 1: Classified Rapid-Fire Questions & Answers (Top 50)

### A. Linux Fundamentals & Boot Process

1. **What is Linux?**  
   **[Linux](https://www.kernel.org/category/about.html)** is a free, open-source, Unix-like operating system kernel created by Linus Torvalds in 1991. Combined with GNU userland tools, libraries, and a package manager, it forms a complete multi-user, multitasking operating system distribution.

2. **What is the difference between the Linux Kernel and a Linux Distribution?**  
   The **[Linux kernel](https://docs.kernel.org/)** is the core privileged program (`vmlinuz`) that manages CPU, memory, filesystems, and hardware drivers. A **Linux distribution** (such as Ubuntu, Debian, or RHEL) bundles the kernel together with GNU utilities, `systemd`, package managers (`apt`/`dnf`), and configuration tools.

3. **What are the 6 stages of the Linux boot process?**  
   The boot sequence runs in strict order: **1. BIOS/UEFI** hardware POST → **2. MBR/GPT** boot sector lookup → **3. GRUB2** bootloader menu → **4. Kernel (`vmlinuz`) & `initramfs`** hardware/driver initialization → **5. `systemd` (PID 1)** initialization → **6. Default Target** (`multi-user.target` or `graphical.target`).

4. **What is `systemd` and why does it always have PID 1?**  
   **[`systemd`](https://systemd.io/)** is the first user-space process launched by the Linux kernel during boot, receiving **PID 1**. It serves as the ancestor of all other user-space processes, starts system services in parallel, manages boot targets, and adopts orphan processes.

---

### B. Linux File System, Links & Inodes

5. **What does `pwd` do?**  
   The **[pwd (Print Working Directory)](https://man7.org/linux/man-pages/man1/pwd.1.html)** command displays the full absolute path of your current working directory starting from the root directory (`/`).

6. **What is the difference between an absolute path and a relative path?**  
   An **absolute path** always starts from root `/` (e.g., `/var/log/syslog`) and works identically from anywhere. A **relative path** starts from your current working directory (e.g., `./logs/app.log` or `../config.ini`).

7. **What is an inode?**  
   An **[inode (Index Node)](https://man7.org/linux/man-pages/man7/inode.7.html)** is a filesystem data structure that stores metadata about a file, including permissions, owner (`UID`/`GID`), file size, timestamps, link count, and disk block locations. **It does not store the file name** (which is stored in the parent directory entry).

8. **What is the difference between a Hard Link and a Soft (Symbolic) Link?**  
   A **[hard link](https://man7.org/linux/man-pages/man1/ln.1.html)** (`ln file hard`) points directly to the same **inode** as the original file, cannot cross filesystems, and remains valid even if the original filename is deleted. A **soft link** (`ln -s file soft`) has its own separate inode storing the target's pathname, can span filesystems and directories, and becomes a broken link if the original file is removed.

9. **What is the difference between `/etc`, `/var`, and `/proc`?**  
   **`/etc`** stores static host-specific configuration files; **`/var`** stores variable data that grows at runtime (logs, spools, package caches); and **`/proc`** is a virtual in-memory filesystem (`0` disk bytes) exposing real-time process and kernel data.

---

### C. Essential Linux Commands & Shell Operations

10. **What is the difference between `grep` and `find`?**  
    **[`grep`](https://man7.org/linux/man-pages/man1/grep.1.html)** searches **inside file contents** for matching text or regular expression patterns. **[`find`](https://man7.org/linux/man-pages/man1/find.1.html)** searches the **directory hierarchy** for files and directories based on metadata such as name, size, owner, permissions, or modification time.

11. **Why should you prefer `less` over `cat` when viewing production log files?**  
    **`cat`** dumps the entire file to the terminal at once, flooding output on multi-gigabyte logs. **[`less`](https://man7.org/linux/man-pages/man1/less.1.html)** reads only one screen page into memory at a time and allows bidirectional scrolling and `/` pattern searching safely.

12. **What is the difference between `>` and `>>` in Bash redirection?**  
    The single bracket **`>`** **overwrites** (truncates) the destination file from scratch, whereas **`>>`** **appends** new output to the end of the existing file without erasing current content.

13. **What do File Descriptors `0`, `1`, and `2` represent, and what does `2>&1` do?**  
    **`0`** is Standard Input (`stdin`), **`1`** is Standard Output (`stdout`), and **`2`** is Standard Error (`stderr`). Writing `command > out.log 2>&1` redirects standard output to `out.log` and merges standard error into that same file.

14. **What does `$?` mean in Bash?**  
    The **`$?`** special variable holds the **exit status** of the immediately preceding command: **`0`** indicates success, while any non-zero integer (**`1–255`**) indicates an error (for example, `127` means *command not found*).

15. **What is the difference between single quotes (`'...'`) and double quotes (`"..."`)?**  
    **Single quotes (`'$USER'`)** preserve every character literally without variable expansion. **Double quotes (`"$USER"`)** preserve spaces while still expanding `$variables` and `$(command)` substitutions.

---

### D. Users, Groups & File Permissions

16. **What is the difference between `/etc/passwd` and `/etc/shadow`?**  
    **[`/etc/passwd`](https://man7.org/linux/man-pages/man5/passwd.5.html)** is world-readable (`644`) and stores user account metadata (`username:x:UID:GID:comment:home:shell`). **[`/etc/shadow`](https://man7.org/linux/man-pages/man5/shadow.5.html)** is restricted to privileged access (`640`/`000`) and stores salted password hashes plus password aging rules.

17. **What is the difference between `sudo` and `su -`?**  
    **[`sudo`](https://man7.org/linux/man-pages/man8/sudo.8.html)** runs a single authorized command with elevated privileges using **your own password** and logs the exact command for auditing. **[`su -`](https://man7.org/linux/man-pages/man1/su.1.html)** switches the entire shell session to the target user (default `root`) and requires the **target user's password**.

18. **Why should you always edit `/etc/sudoers` using `visudo` instead of `vim` or `nano`?**  
    **[`visudo`](https://man7.org/linux/man-pages/man8/visudo.8.html)** locks `/etc/sudoers` against simultaneous edits and **validates syntax before saving**, preventing a typo from locking every administrator out of `sudo` access.

19. **What does `chmod 755` vs `chmod 644` mean?**  
    Using octal values (`r=4`, `w=2`, `x=1`), **`755` (`rwxr-xr-x`)** gives the owner full permissions and others read/execute (standard for directories and scripts). **`644` (`rw-r--r--`)** gives the owner read/write and others read-only (standard for regular configuration and text files).

20. **What is `umask`?**  
    **[`umask`](https://man7.org/linux/man-pages/man1/umask.1p.html)** defines the permission bits **subtracted/masked** from newly created files (base `666`) and directories (base `777`). With a standard `umask` of **`022`**, new files default to **`644`** and new directories default to **`755`**.

21. **What are SUID, SGID, and the Sticky Bit?**  
    - **SUID (`4000`, `rws` on owner):** Executes a binary with the **file owner's** privileges (e.g., `/usr/bin/passwd`).
    - **SGID (`2000`, `rws` on group):** On a directory, newly created files automatically inherit the **directory's group** for team collaboration.
    - **Sticky Bit (`1000`, `rwt` on others):** On shared directories like `/tmp`, prevents users from deleting or renaming files owned by other users.

---

### E. Process, CPU & Memory Management

22. **What is a Zombie Process?**  
    A **[Zombie Process](https://man7.org/linux/man-pages/man2/wait.2.html)** (state **`Z`** or `<defunct>`) is a process that has already finished executing and released its RAM and CPU, but still retains an entry in the kernel process table because its **parent process has not yet read its exit status** via `wait()`. You cannot `kill -9` a zombie because it is already dead; you signal (`SIGCHLD`) or restart its parent process (`PPID`).

23. **What is an Orphan Process?**  
    An **Orphan Process** is a still-running child process whose parent process terminated unexpectedly. The Linux kernel immediately reparents orphan processes to **`systemd` (PID 1)**, which cleanly reaps them when they finish.

24. **What is the difference between `kill -15` (`SIGTERM`) and `kill -9` (`SIGKILL`)?**  
    **`kill -15` (`SIGTERM`, default)** politely asks a process to shut down gracefully—flushing buffers, closing database handles, and cleaning temp files. **`kill -9` (`SIGKILL`)** cannot be caught or ignored; the kernel terminates the process immediately, risking corrupted state if used first.

25. **Why does `free -h` show very little `free` RAM on a healthy Linux server?**  
    Linux uses unused physical RAM as **Page Cache (`buff/cache`)** to accelerate disk reads. This cache is reclaimed instantly whenever applications need memory, so you must check the **`available`** column—not the `free` column—to judge real memory pressure.

26. **What is Load Average in `uptime` or `top`?**  
    **Load Average** displays three numbers representing the average system load over the last **1, 5, and 15 minutes**. On Linux, it counts processes either **actively running/waiting for CPU (`R` state)** or **stuck in uninterruptible disk I/O sleep (`D` state)**, interpreted relative to total CPU cores (`nproc`).

27. **What is the OOM Killer?**  
    The **Out-Of-Memory (OOM) Killer** is a kernel emergency mechanism invoked when both physical RAM and Swap are critically exhausted. It scores processes via `oom_score` and terminates the highest-scoring memory consumer (`SIGKILL`) so the kernel itself does not crash.

---

### F. Disk, Storage, LVM & Package Management

28. **What is the use of `sudo apt update` and why is it used?**  
    The **[`sudo apt update`](https://manpages.ubuntu.com/manpages/noble/man8/apt.8.html)** command refreshes your local package index lists from remote repositories configured in `/etc/apt/sources.list` and `/etc/apt/sources.list.d/`. **It does not install or upgrade any software itself**; it is run before `apt install` or `apt upgrade` so your system knows the latest available versions, security patches, and dependency trees.

29. **What is the difference between `sudo apt update` and `sudo apt upgrade`?**  
    **`sudo apt update`** only downloads the latest package metadata catalog from repositories, whereas **`sudo apt upgrade`** actually downloads and installs newer `.deb` versions of packages currently installed on the system.

30. **What is the difference between `apt` and `dpkg` (or `dnf` and `rpm`)?**  
    **`dpkg`** (Debian/Ubuntu) and **`rpm`** (RHEL/Rocky) are low-level package tools that install local package files without fetching missing remote dependencies. **`apt`** and **`dnf`** are high-level repository managers built on top of them that automatically download packages and resolve all dependencies.

31. **What is the difference between `df` and `du`?**  
    **[`df -h`](https://man7.org/linux/man-pages/man1/df.1.html)** reads filesystem superblocks to report overall mounted partition capacity and free space in seconds. **[`du -sh`](https://man7.org/linux/man-pages/man1/du.1.html)** walks directory trees recursively to measure disk space used by individual folders and files.

32. **What is the key operational difference between `ext4` and `XFS`?**  
    **`ext4`** (default on Ubuntu/Debian) supports both online growing and **offline shrinking**. **`XFS`** (default on RHEL/Rocky) excels at high-throughput parallel I/O and grows online with `xfs_growfs`, **but an XFS filesystem cannot be shrunk**.

33. **What are PV, VG, and LV in LVM?**  
    In **[Logical Volume Manager (LVM)](https://man7.org/linux/man-pages/man8/lvm.8.html)**: **Physical Volumes (PVs)** are raw disks/partitions (`pvcreate`); **Volume Groups (VGs)** pool one or more PVs into shared storage (`vgcreate`); and **Logical Volumes (LVs)** are flexible virtual partitions carved from a VG (`lvcreate`) that can be resized online (`lvextend -r`).

---

### G. Services, Cron, Security & Kernel

34. **What is the difference between `systemctl restart` and `systemctl reload`?**  
    **`restart`** stops the service process completely and starts a fresh PID (briefly interrupting active sessions). **`reload`** instructs the running daemon (often via `SIGHUP`) to re-read its configuration files **without dropping the process or active work**.

35. **What is the difference between `systemctl disable` and `systemctl mask`?**  
    **`disable`** only stops a service from starting automatically at boot (it can still be started manually or by another unit). **`mask`** symlinks the unit to `/dev/null`, blocking both manual and dependency-triggered starts until `unmask` is run.

36. **What do the 5 fields in a `crontab` entry represent?**  
    From left to right: **`Minute (0–59)`** **`Hour (0–23)`** **`Day of Month (1–31)`** **`Month (1–12)`** **`Day of Week (0–7)`** followed by the command (for example, `30 2 * * * /usr/local/bin/backup.sh` runs daily at 02:30 AM).

37. **What are the three SELinux modes on RHEL-based systems?**  
    **`Enforcing`** actively enforces Mandatory Access Control policies and logs denials; **`Permissive`** allows actions to succeed while logging `AVC` warnings for troubleshooting; and **`Disabled`** turns SELinux off completely (requiring a reboot and filesystem relabeling to re-enable).

38. **What is the difference between `modprobe` and `insmod`?**  
    **[`modprobe`](https://man7.org/linux/man-pages/man8/modprobe.8.html)** looks up modules by name under `/lib/modules/$(uname -r)/` and **automatically loads required module dependencies**, whereas **`insmod`** requires an explicit `.ko` file path and fails if dependencies are not already loaded.

---

## 🔄 Part 2: Ubuntu/Debian vs. RHEL/Rocky Linux Differences

Interviewers routinely ask how administration commands and file paths differ between the two major enterprise Linux families:

| Administration Area | Ubuntu / Debian Family | RHEL / Rocky / AlmaLinux Family |
|:---|:---|:---|
| **Package Format & Low-Level Tool** | `.deb` managed via `dpkg` | `.rpm` managed via `rpm` |
| **High-Level Repo Manager** | `apt` (`sudo apt update && sudo apt upgrade`) | `dnf` (`sudo dnf check-update && sudo dnf update`) |
| **Repo Configuration Path** | `/etc/apt/sources.list` & `/etc/apt/sources.list.d/` | `/etc/yum.repos.d/*.repo` |
| **Default Root Filesystem** | `ext4` | `XFS` |
| **Admin Sudo Group** | `sudo` (`usermod -aG sudo user`) | `wheel` (`usermod -aG wheel user`) |
| **General System Log** | `/var/log/syslog` | `/var/log/messages` |
| **Authentication / Sudo Log** | `/var/log/auth.log` | `/var/log/secure` |
| **Cron Service Unit Name** | `cron.service` | `crond.service` |
| **Mandatory Access Control (MAC)** | **AppArmor** (`aa-status`) | **SELinux** (`getenforce`, `sestatus`, `restorecon`) |
| **Host Firewall Administration** | `ufw` (Uncomplicated Firewall) | `firewalld` (`firewall-cmd`) |
| **Rebuild `initramfs` Image** | `sudo update-initramfs -u` | `sudo dracut -f` |
| **Update GRUB2 Config** | `sudo update-grub` | `sudo grub2-mkconfig -o /boot/grub2/grub.cfg` |

---

## ⚠️ Part 3: Top 15 Common Linux Interview Mistakes to Avoid

| # | Common Candidate Mistake | Correct Interview Answer |
|:---:|:---|:---|
| **1** | Saying the **filename** is stored inside the inode. | Filenames live in the **parent directory entry**, which maps the filename to an inode number. |
| **2** | Trying to kill a **Zombie (`Z`) process** with `kill -9 <zombie_pid>`. | Zombies are already dead; you must signal (`SIGCHLD`) or restart/fix the **parent process (`PPID`)**. |
| **3** | Running `usermod -G sudo user` without the **`-a` (append)** flag. | Omitting `-a` **wipes out** all of the user's existing supplementary groups! Always run `usermod -aG`. |
| **4** | Using **`kill -9` (`SIGKILL`)** as the first step to stop a process. | Always try graceful **`kill -15` (`SIGTERM`)** first so applications flush data and close locks cleanly. |
| **5** | Claiming high **`buff/cache`** or low `free` in `free -h` means RAM is full. | Cached RAM is reclaimable on demand; check the **`available`** column and swap activity (`si`/`so`). |
| **6** | Thinking **`sudo apt update`** upgrades installed software packages. | `apt update` only refreshes repository metadata indexes; **`apt upgrade`** upgrades packages. |
| **7** | Running **`fsck` or `xfs_repair`** on a live, read-write mounted filesystem. | Repairing a mounted R/W filesystem causes severe corruption; always **unmount** first. |
| **8** | Assuming you can **shrink an XFS** filesystem later if over-allocated. | **XFS cannot be shrunk**—it can only be grown (`xfs_growfs`). Only `ext4` supports offline shrinking. |
| **9** | Editing **`/etc/fstab`** and rebooting immediately without testing. | Always validate `/etc/fstab` before rebooting with **`sudo mount -a`** (and `systemctl daemon-reload`). |
| **10** | Editing **`/etc/sudoers`** directly with `vi` or `nano`. | Always use **`sudo visudo`**, which checks syntax and prevents accidental admin lockout. |
| **11** | Using **`chmod -R 777`** to "fix" permission denied errors. | `777` allows any user to modify/delete files—a critical security flaw. Diagnose owner, group, directory `x` bit, or SELinux instead. |
| **12** | Forgetting that **`uniq`** only removes **adjacent** duplicate lines. | Unsorted duplicates remain unless piped through `sort` first (`sort file.txt \| uniq -c`). |
| **13** | Assuming a **Load Average of `3.5`** is always bad without checking CPU cores. | On an 8-core server, `3.5` is under 50% capacity; on a 1-core VM, `3.5` means heavy queuing. Always check `nproc` first. |
| **14** | Confusing **directory execute (`x`)** permission with file execution. | On a directory, `x` is the **traverse/search** bit required to `cd` into it or access files inside it. |
| **15** | Expecting a **`cron` job** to have the same `$PATH` as an interactive Bash login. | `cron` runs with a minimal environment (`/usr/bin:/bin`); always use **absolute binary and file paths** in crontabs. |

---

<div align="center">

[🏠 Back to Master Index](./README.md) | [⬅️ Prev: 17. Commands Reference](./17_Important_Linux_Commands_Reference.md)

</div>

</div>
