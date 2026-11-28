# 25. Linux Company-Wise Interview Questions (Service-Based, Product-Based & Enterprise Infrastructure)

> [!IMPORTANT]
> **Attribution & Verification Disclaimer:**
> The company-wise Linux interview questions in this document are compiled and synthesized from **publicly reported candidate interview experiences** (including AmbitionBox, Glassdoor, GeeksforGeeks interview archives, Reddit `r/linuxadmin` / `r/sysadmin`, and public LinkedIn technical interview retrospectives) as well as **official Linux System Administrator / Infrastructure Engineer job requirement patterns** for each organization.
> - These questions are **NOT** presented as leaked, proprietary, or officially verified company examination papers.
> - Every question is explicitly tagged with an **Attribution Category** (*Publicly Reported Interview Experience*, *Commonly Repeated Technical Question*, or *Question Inferred from Linux Role Requirements*) and paired with a **Technical Verification Source** pointing to official Linux kernel documentation, upstream man pages, or Red Hat Enterprise Linux / Ubuntu Server documentation.
> - All answers are strictly scoped to **local Linux Operating System internals, administration, storage, permissions, systemd, SELinux, and shell scripting**.

---

## Company Coverage Index (24 Companies | 52 Complete Q&As)

| # | Company | Segment / Hiring Track | Questions |
| :--- | :--- | :--- | :--- |
| 1 | **TCS (Tata Consultancy Services)** | Enterprise IT Services / Linux L1–L2 Operations | Q1 – Q3 |
| 2 | **Infosys** | Systems Engineer / Infrastructure Administration | Q4 – Q5 |
| 3 | **Wipro** | Project Engineer / Enterprise Linux Support (L1–L3) | Q6 – Q7 |
| 4 | **Accenture** | Cloud & Infrastructure Engineering / Linux Platform | Q8 – Q9 |
| 5 | **Cognizant (CTS)** | CIS (Cloud Infrastructure Services) / Linux Admin | Q10 – Q11 |
| 6 | **Capgemini** | Infrastructure Services / RHEL & Ubuntu Operations | Q12 – Q13 |
| 7 | **HCLTech (HCL)** | Enterprise Products & Infrastructure / Linux L2–L3 | Q14 – Q15 |
| 8 | **Tech Mahindra** | Telecom & Enterprise Linux Platform Support | Q16 – Q17 |
| 9 | **IBM** | Systems & Enterprise Linux / PowerLinux & RHEL | Q18 – Q19 |
| 10 | **Amazon** | Systems Development Engineer (SysDE) / Support Eng | Q20 – Q22 |
| 11 | **Microsoft** | Linux Escalation Engineer / Linux Systems Eng | Q23 – Q24 |
| 12 | **Google** | Systems Engineering / Linux Internals & SRE Track | Q25 – Q27 |
| 13 | **Oracle** | Oracle Linux / Kernel & Enterprise Storage Support | Q28 – Q29 |
| 14 | **Red Hat** | Technical Support Engineer (TSE) / Consultant (RHCE) | Q30 – Q32 |
| 15 | **Dell Technologies** | Enterprise Server & Storage Linux Engineering | Q33 – Q34 |
| 16 | **HP (Hewlett Packard / HPE)** | Mission Critical Linux Server & Hardware Support | Q35 – Q36 |
| 17 | **LTIMindtree** | Enterprise Infrastructure & Core Linux Engineering | Q37 – Q38 |
| 18 | **Mindtree (Legacy / Specialist Track)** | Mid-Tier Linux Operations & Automation Track | Q39 – Q40 |
| 19 | **UST** | Platform Engineering & Enterprise Linux Operations | Q41 – Q42 |
| 20 | **EY (Ernst & Young)** | Enterprise Technology Risk, Security & Linux Audit | Q43 – Q44 |
| 21 | **Deloitte** | Enterprise Operations & Security Hardening Track | Q45 – Q46 |
| 22 | **NTT DATA** | Data Center Operations & Enterprise Linux Admin | Q47 – Q48 |
| 23 | **Mphasis** | Infrastructure Services / Production Support L2 | Q49 – Q50 |
| 24 | **VMware / Broadcom** | Guest OS & Enterprise Linux Virtualization Track | Q51 – Q52 |

---

## 1. TCS (Tata Consultancy Services)

### Q1. Walk through the complete 6-stage Linux boot sequence on a modern UEFI/GPT server and explain how to recover if the server drops into Emergency Mode due to a bad `/etc/fstab` entry.

- **Company:** TCS (Tata Consultancy Services)
- **Difficulty / Role Level:** Fresher / Intermediate (L1/L2 Linux Administrator)
- **Attribution Category:** Publicly Reported Interview Experience (AmbitionBox / GeeksforGeeks TCS Ninja & Digital Infrastructure interviews)
- **Technical Verification Source:** `bootup(7)`, `systemd(1)`, `fstab(5)`, Red Hat Enterprise Linux 9 *Configuring Basic System Settings*

#### Interview Answer
"A modern Linux system boots in six distinct stages:
1. **UEFI / BIOS Firmware:** Performs POST, initializes hardware, reads NVRAM boot order, and executes the bootloader EFI binary (`/boot/efi/EFI/<distro>/shimx64.efi` or `grubx64.efi`) from the EFI System Partition (ESP).
2. **GRUB2 Bootloader:** Reads `/boot/grub2/grub.cfg` (or `/boot/grub/grub.cfg`), displays the kernel selection menu, loads the compressed kernel image (`vmlinuz`) into RAM, and loads the initial RAM disk (`initramfs`) into memory.
3. **Kernel Initialization & `initramfs`:** The kernel decompresses itself, initializes memory management and CPU schedulers, mounts the `initramfs` image as a temporary root filesystem, loads essential storage/LVM/filesystem drivers (`ext4`, `xfs`, `dm-mod`), mounts the real root filesystem read-only at `/sysroot`, and executes `switch_root` to pivot `/` to the real disk.
4. **`systemd` Initialization (PID 1):** The kernel spawns `/sbin/init` (symlinked to `/lib/systemd/systemd`) as PID 1.
5. **Target Resolution & `/etc/fstab` Mounts:** `systemd-fstab-generator` translates `/etc/fstab` entries into native `.mount` units. `systemd` activates `local-fs.target`, `sysinit.target`, and `basic.target`.
6. **`default.target` Activation:** `systemd` starts background services (`multi-user.target` or `graphical.target`) and spawns `agetty` login prompts.

If a non-existent UUID or corrupted non-root filesystem in `/etc/fstab` lacks the `nofail` option, `local-fs.target` fails and `systemd` drops into `emergency.target`. To recover, I authenticate with the root password, remount `/` read-write using `mount -o remount,rw /`, edit `/etc/fstab` to comment out or fix the bad entry, run `systemctl daemon-reload`, validate with `mount -a`, and run `systemctl default` or `reboot`."

#### Detailed Explanation & Commands
TCS L1/L2 panels test both conceptual boot flow and the exact sequence of recovery commands when `/` is mounted read-only or fails to mount a secondary volume.

```bash
# 1. Inside the Emergency Mode root shell, verify mount state of /
findmnt /
# TARGET SOURCE               FSTYPE OPTIONS
# /      /dev/mapper/rhel-root xfs    ro,relatime,attr2,inode64

# 2. Remount root filesystem as read-write (if currently ro)
mount -o remount,rw /

# 3. Inspect which mount unit failed
systemctl --failed --type=mount
journalctl -xb -p err

# 4. Compare actual block device UUIDs against /etc/fstab
blkid
cat /etc/fstab

# 5. Edit /etc/fstab to fix the UUID or comment out the broken line
vi /etc/fstab

# 6. CRITICAL: Regenerate systemd mount units from the updated /etc/fstab
systemctl daemon-reload

# 7. Test mounting all filesystems defined in /etc/fstab
mount -a

# 8. Continue booting into the default target
systemctl default
```

---

### Q2. What is the difference between a Hard Link and a Soft (Symbolic) Link in Linux? What happens to each if the original file is deleted or moved across partitions?

- **Company:** TCS (Tata Consultancy Services)
- **Difficulty / Role Level:** Fresher / Beginner (L1 Linux Support)
- **Attribution Category:** Commonly Repeated Technical Question (TCS Technical Round 1)
- **Technical Verification Source:** `ln(1)`, `inode(7)`, `unlink(2)` Linux Programmer's Manual

#### Interview Answer
"In a Linux filesystem, a file's actual data blocks and metadata (permissions, ownership, size, timestamps) are stored in an **inode**, while the human-readable filename is simply a directory entry mapping a name to an inode number.

A **Hard Link** is an additional directory entry pointing directly to the **exact same inode number** as the original file. Both names share the same data blocks and permissions, and the inode's link count increments by 1. Because inode numbers are unique only within a single filesystem, hard links **cannot span across different partitions/filesystems**, and hard links **cannot be created for directories** (to prevent directory loop cycles in filesystem traversal). If the original filename is deleted, the hard link remains completely functional and the data stays intact on disk until the inode link count reaches zero (and no process holds an open file descriptor).

A **Symbolic (Soft) Link** is a special file with its **own independent inode** and permissions (`lrwxrwxrwx`) whose data payload is simply a text string representing the **pathname** of the target file. Soft links **can cross filesystem boundaries** and **can link to directories**. However, if the original target file is deleted or moved to a different path, the soft link becomes a broken or dangling link."

#### Detailed Explanation & Commands

```bash
# 1. Create an original file and inspect its inode number and link count
echo "Production config payload" > /tmp/app.conf
ls -li /tmp/app.conf
# 1048592 -rw-r--r-- 1 root root 26 Nov 28 10:00 /tmp/app.conf

# 2. Create a Hard Link and a Soft Link
ln /tmp/app.conf /tmp/app_hard.conf
ln -s /tmp/app.conf /tmp/app_soft.conf

# 3. Compare inode numbers (column 1) and link counts (column 3)
ls -li /tmp/app*.conf
# 1048592 -rw-r--r-- 2 root root 26 Nov 28 10:00 /tmp/app.conf
# 1048592 -rw-r--r-- 2 root root 26 Nov 28 10:00 /tmp/app_hard.conf
# 1048599 lrwxrwxrwx 1 root root 13 Nov 28 10:00 /tmp/app_soft.conf -> /tmp/app.conf

# 4. Delete the original file
rm -f /tmp/app.conf

# 5. Verify behavior after deleting original file
cat /tmp/app_hard.conf
# Output: Production config payload (Link count drops from 2 to 1; data preserved)

cat /tmp/app_soft.conf
# Output: cat: /tmp/app_soft.conf: No such file or directory (Dangling symlink)
```

---

### Q3. How do you extend an existing LVM Logical Volume formatted with XFS versus `ext4` on a live production server without downtime?

- **Company:** TCS (Tata Consultancy Services)
- **Difficulty / Role Level:** Intermediate (L2 Storage & Linux Operations)
- **Attribution Category:** Publicly Reported Interview Experience (TCS Walk-in Drive for Linux System Administrators)
- **Technical Verification Source:** `lvextend(8)`, `xfs_growfs(8)`, `resize2fs(8)`, RHEL 9 *Configuring and Managing Logical Volumes*

#### Interview Answer
"Both `ext4` and `XFS` support online expansion while mounted, without service downtime. First, I check if the Volume Group has sufficient free Physical Extents (`Free PE / Size`) using `vgs` or `vgdisplay`. If the Volume Group is full, I initialize a new disk with `pvcreate /dev/sdc` and add it to the Volume Group using `vgextend <vg_name> /dev/sdc`.

The easiest, filesystem-agnostic way in production is to pass the `-r` (`--resizefs`) flag to `lvextend`:
`lvextend -r -L +10G /dev/<vg_name>/<lv_name>`
This automatically detects whether the underlying filesystem is `ext4` or `XFS` and invokes `fsadm` to grow the filesystem immediately after extending the Logical Volume.

If resizing manually in two steps:
1. Extend the block device: `lvextend -L +10G /dev/<vg_name>/<lv_name>`
2. Grow the filesystem:
   - For **`ext4`**, pass the **device path**: `resize2fs /dev/<vg_name>/<lv_name>`
   - For **`XFS`**, pass the **mount point path** (or device path in newer `xfsprogs`): `xfs_growfs /mount/point`
One critical architectural difference is that while `ext4` can be shrunk offline, **XFS cannot be shrunk**—it only supports expansion."

#### Detailed Explanation & Commands

```bash
# 1. Verify current mount point, filesystem type, and available VG space
df -hT /data
vgs vg_data

# 2. Method A (Recommended - Atomic LV + Filesystem resize in one command)
lvextend -r -L +10G /dev/vg_data/lv_data

# 3. Method B (Manual two-step for XFS)
lvextend -L +10G /dev/vg_data/lv_xfs
xfs_growfs /data_xfs

# 4. Method B (Manual two-step for ext4)
lvextend -L +10G /dev/vg_data/lv_ext4
resize2fs /dev/vg_data/lv_ext4

# 5. Verify new size
df -hT /data
```

---

## 2. Infosys

### Q4. Explain the exact fields of `/etc/passwd` and `/etc/shadow`. How do you lock a user account so they cannot log in via password OR automated cron/service contexts?

- **Company:** Infosys
- **Difficulty / Role Level:** Fresher / Intermediate (Systems Engineer / Infrastructure Operations)
- **Attribution Category:** Publicly Reported Interview Experience (AmbitionBox Infosys Linux Admin Interview Questions)
- **Technical Verification Source:** `passwd(5)`, `shadow(5)`, `usermod(8)`, `chage(1)`

#### Interview Answer
"`/etc/passwd` is world-readable (`0644`) and stores user account metadata across **7 colon-separated fields**:
1. **Username** (`appuser`)
2. **Password placeholder** (`x`, indicating the salted password hash resides in `/etc/shadow`)
3. **UID** (User ID: `0` for root, `1–999` for system/service accounts, `1000+` for regular users)
4. **GID** (Primary Group ID)
5. **GECOS / Comment field** (Full name or description)
6. **Home directory** (`/home/appuser`)
7. **Login shell** (`/bin/bash` or `/sbin/nologin`)

`/etc/shadow` is readable only by root (`0000` on RHEL or `0640` `root:shadow` on Ubuntu/Debian) and contains **9 colon-separated fields**:
1. Username
2. Encrypted password hash (`$y$` yescrypt or `$6$` SHA-512; `!` or `*` means password login is locked)
3. Last password change (days since Jan 1, 1970)
4. Minimum password age (`MIN_DAYS`)
5. Maximum password age (`MAX_DAYS`)
6. Warning period (`WARN_DAYS`)
7. Inactivity grace period (`INACTIVE`)
8. Account expiration date (days since Epoch)
9. Reserved field

Simply running `passwd -l <user>` or `usermod -L <user>` prepends an exclamation mark (`!`) to the password hash in `/etc/shadow`. That **only disables password authentication**; non-password entry points remain open. To completely lock an account across **all** PAM modules and interactive sessions, I apply three layers:
1. Lock the password hash: `usermod -L <user>`
2. Expire the account immediately in PAM: `chage -E 0 <user>`
3. Change the login shell: `usermod -s /sbin/nologin <user>`"

#### Detailed Explanation & Commands

```bash
# 1. Inspect the 7 fields of /etc/passwd and 9 fields of /etc/shadow
grep "^appuser:" /etc/passwd
# appuser:x:1005:1005:Application Operator:/home/appuser:/bin/bash

sudo grep "^appuser:" /etc/shadow
# appuser:$6$rounds=5000$saltsalt$hashhash...:19800:7:90:14:7:20500:

# 2. Completely lock a user account across password, PAM account, and shell layers
sudo usermod -L -e 1 -s /sbin/nologin appuser
# Equivalent aging inspection:
sudo chage -l appuser
# Account expires : Jan 02, 1970 (Account is immediately expired in PAM)
```

---

### Q5. A monitoring alert shows `/var` is 98% full (`df -h`), yet `du -sh /var/*` only adds up to 40% of the partition capacity. How do you explain and resolve this discrepancy?

- **Company:** Infosys
- **Difficulty / Role Level:** Practical Scenario (L2 Production Support Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (Infosys L2 Linux Troubleshooting Round)
- **Technical Verification Source:** `df(1)`, `du(1)`, `lsof(8)`, `proc(5)`

#### Interview Answer
"`df` queries the **filesystem superblock** (`statvfs` system call) to report total allocated data blocks on disk, whereas `du` traverses the **directory hierarchy** (`stat` system call on visible files) and sums their sizes.

When `df` shows 98% full and `du` shows only 40%, the most common cause in `/var` is an **unlinked open file**—for example, a junior admin or script ran `rm /var/log/app/huge.log` while the application daemon still held an open file descriptor to that file. Removing a file only deletes the directory entry and decrements the inode link count; the kernel **does not reclaim the data blocks** until every process holding an open file descriptor to that inode closes it.

To resolve this without rebooting:
1. I locate deleted files still held open by running `lsof +L1 /var` (which lists open files with a link count less than 1).
2. I identify the PID and file descriptor number (`FD`).
3. Preferrably, I issue a graceful reload (`systemctl reload <service>`) so the daemon reopens its log file handle.
4. If the process cannot be reloaded or restarted immediately during business hours, I truncate the open file descriptor directly via `/proc/<PID>/fd/<FD>` using `: > /proc/<PID>/fd/<FD>`, which immediately frees the disk blocks back to the superblock."

#### Detailed Explanation & Commands

```bash
# 1. Confirm discrepancy between superblock block allocation and directory tree sum
df -h /var
du -xhd1 /var

# 2. Find open files on /var whose link count is < 1 (deleted/unlinked files)
sudo lsof +L1 /var
# COMMAND   PID USER   FD   TYPE DEVICE    SIZE/OFF NLINK   NODE NAME
# java     4120 app    14w   REG  253,2 42949672960     0 131079 /var/log/app/server.log (deleted)

# 3. Option A: Gracefully reload or restart the service holding the descriptor
sudo systemctl reload app.service

# 4. Option B: Zero out the open file descriptor in-place without restarting PID 4120
sudo sh -c ': > /proc/4120/fd/14'

# 5. Also check for a second possible cause: files hidden underneath a mount point
# Bind-mount /var to a temporary directory to see if data is hidden under a sub-mount
sudo mkdir -p /mnt/var_bind
sudo mount --bind /var /mnt/var_bind
sudo du -xhd1 /mnt/var_bind
sudo umount /mnt/var_bind
```

---

## 3. Wipro

### Q6. Explain the difference between `su`, `su -` (`su -l`), and `sudo`. How do you grant a junior administrator permission to restart only `httpd.service` without giving full root access?

- **Company:** Wipro
- **Difficulty / Role Level:** Intermediate (L1/L2 Linux Administrator)
- **Attribution Category:** Publicly Reported Interview Experience (AmbitionBox Wipro Linux Admin Questions)
- **Technical Verification Source:** `su(1)`, `sudo(8)`, `sudoers(5)`, `visudo(8)`

#### Interview Answer
"- **`su <user>` (Non-login switch):** Switches the effective and real UID/GID to the target user (defaulting to `root`), **requires the target user's password**, and launches a **non-login shell**. It retains the calling user's current working directory (`PWD`) and most environment variables (`PATH`, `HOME` in some implementations), which can cause command path issues or pollute permissions.
- **`su - <user>` or `su -l <user>` (Full login shell switch):** Requires the target user's password, clears the environment, initializes a clean **login shell**, changes directory to the target user's home directory, and sources `/etc/profile` and `~/.bash_profile`.
- **`sudo <command>`:** Executes a single command as root (or another user specified with `-u`) after authenticating with the **calling user's own password** (or `NOPASSWD:` policy) against rules in `/etc/sudoers` and `/etc/sudoers.d/`. Every command executed via `sudo` is audited in `/var/log/secure` (RHEL) or `/var/log/auth.log` (Ubuntu) with the original username (`SUDO_USER`).

To allow a user `junioradmin` to restart only `httpd.service`, I create a drop-in policy file `/etc/sudoers.d/junior-httpd` using `visudo -f /etc/sudoers.d/junior-httpd` containing the exact absolute binary path and arguments:
`junioradmin ALL=(root) /usr/bin/systemctl restart httpd.service, /usr/bin/systemctl status httpd.service`"

#### Detailed Explanation & Commands

```bash
# 1. Verify exact binary path of systemctl
which systemctl
# /usr/bin/systemctl

# 2. Create and syntax-check a dedicated sudoers drop-in file using visudo
sudo visudo -f /etc/sudoers.d/junior-httpd
```

Add the following content inside `/etc/sudoers.d/junior-httpd`:
```text
# Allow junioradmin to only restart and check status of httpd.service
Cmnd_Alias HTTPD_OPS = /usr/bin/systemctl restart httpd.service, /usr/bin/systemctl status httpd.service
junioradmin ALL=(root) HTTPD_OPS
```

```bash
# 3. Ensure strict 0440 permissions and validate syntax across all sudoers files
sudo chmod 0440 /etc/sudoers.d/junior-httpd
sudo visudo -cf /etc/sudoers

# 4. Verify granted privileges for junioradmin
sudo -l -U junioradmin
```

---

### Q7. How do you investigate and handle a process stuck in the `D` (Uninterruptible Sleep) state versus a `Z` (Zombie) state when `kill -9` does not remove either of them?

- **Company:** Wipro
- **Difficulty / Role Level:** Advanced (L2/L3 Production Support)
- **Attribution Category:** Publicly Reported Interview Experience (Wipro L2/L3 Infrastructure Interview)
- **Technical Verification Source:** `ps(1)`, `proc(5)`, `wait(2)`, `signal(7)`

#### Interview Answer
"`kill -9` (`SIGKILL`) is delivered to a process only when the kernel scheduler returns that process from kernel mode or wakes it up to process pending signals. Neither `D` state nor `Z` state processes can react immediately to `SIGKILL`, for completely different kernel reasons:

1. **State `Z` (Zombie / Defunct Process):**
   A zombie process has **already terminated execution**. Its memory pages, file descriptors, and CPU execution context have already been freed. The only thing remaining is its tiny entry in the kernel process table (`task_struct`) holding its exit status code so its parent process can read it via the `wait()` or `waitpid()` system call. Because you cannot kill something that is already dead, `kill -9 <zombie_pid>` has no effect.
   - **Resolution:** Identify the Parent PID (`PPID`) using `ps -o pid,ppid,stat,cmd -p <zombie_pid>`. Send `SIGCHLD` (`kill -s SIGCHLD <PPID>`) to prompt the parent to reap its child. If the parent is buggy and ignores `SIGCHLD`, restart or terminate the **parent process** (`kill -15 <PPID>`), which causes `systemd` (PID 1) to adopt the orphaned zombie and immediately reap it.

2. **State `D` (Uninterruptible Sleep / `TASK_UNINTERRUPTIBLE`):**
   A `D` state process is alive inside a synchronous kernel system call—almost always waiting on block storage I/O, a dead storage controller, or a hung local device—where interrupting the threadmid-operation would corrupt kernel data structures. The kernel queues the `SIGKILL` signal, but the process will not wake up to process the signal until the underlying hardware I/O request returns or times out.
   - **Resolution:** Inspect `/proc/<PID>/wchan` and `/proc/<PID>/stack` to see which kernel function it is blocked on, check `dmesg -T` for disk/controller timeouts or I/O errors, and resolve the underlying storage hardware or device blockage."

#### Detailed Explanation & Commands

```bash
# 1. List any Zombie (Z) or Uninterruptible Sleep (D) processes with their PPID and wait channel
ps -eo pid,ppid,stat,wchan:24,comm | awk 'NR==1 || $3 ~ /^[DZ]/'

# 2. For a Zombie process (e.g., PID 5012, PPID 4010):
# Notify parent to reap child
sudo kill -s SIGCHLD 4010
# If parent is buggy and still fails to reap, restart the parent service
ps -p 4010 -o unit,comm
sudo systemctl restart <parent_service>.service

# 3. For a D-state process (e.g., PID 6200):
# Inspect kernel waiting function and kernel call stack
cat /proc/6200/wchan
sudo cat /proc/6200/stack
# Check kernel ring buffer for block device I/O errors
sudo dmesg -T | grep -iE "error|i/o|blk_update_request|reset"
```

---

## 4. Accenture

### Q8. Explain the difference between `SUID`, `SGID`, and the `Sticky Bit`. What does `chmod 2770 /shared/project` vs `chmod 1777 /tmp` accomplish, and why does `rwSr-xr-x` have a capital `S`?

- **Company:** Accenture
- **Difficulty / Role Level:** Intermediate (Cloud & Infrastructure Engineering Analyst / Senior Analyst)
- **Attribution Category:** Publicly Reported Interview Experience (AmbitionBox / Glassdoor Accenture Linux Interview)
- **Technical Verification Source:** `chmod(1)`, `chmod(2)`, `inode(7)`, RHEL 9 *Managing File Permissions*

#### Interview Answer
"Linux defines three special permission bits occupying the fourth (leading) octal digit:

1. **SUID (Set User ID — Octal `4000`, Symbolic `u+s`):**
   - **On executable files:** When any user runs the binary, the process runs with the **Effective UID of the file's owner** rather than the user who executed it (classic example: `/usr/bin/passwd` is `-rwsr-xr-x` owned by `root`, allowing regular users to update `/etc/shadow`).
   - **On directories:** Ignored on standard Linux filesystems.

2. **SGID (Set Group ID — Octal `2000`, Symbolic `g+s`):**
   - **On executable files:** Runs with the Effective GID of the file's group owner.
   - **On directories (`chmod 2770 /shared/project`):** Any new file or subdirectory created inside `/shared/project` automatically **inherits the group ownership of the directory** rather than the creator's primary GID, and new subdirectories also inherit the SGID bit. This is essential for shared team directories.

3. **Sticky Bit (Restricted Deletion Flag — Octal `1000`, Symbolic `+t`):**
   - **On directories (`chmod 1777 /tmp`):** Even though every user has write (`w`) and execute (`x`) permission on the directory, a user **cannot delete or rename** a file inside that directory unless they are the **file owner**, the **directory owner**, or **`root`**.

Finally, a **lowercase** `s` or `t` (`rws`, `rwt`) means **both** the special bit and the underlying execute bit (`x`) are set. An **uppercase** `S` or `T` (`rwS`, `rwT`) indicates that the special bit (`SUID`/`SGID`/`Sticky`) is set, **but the underlying execute (`x`) permission bit is missing**—which usually indicates a misconfiguration because you cannot execute a binary or traverse a directory without `x`."

#### Detailed Explanation & Commands

```bash
# 1. Create a shared collaboration directory with both SGID (2000) and Sticky Bit (1000) = 3770
sudo groupadd devteam
sudo mkdir -p /shared/project
sudo chown root:devteam /shared/project
sudo chmod 3770 /shared/project

# 2. Verify permissions ('s' in group execute, 't' in others execute)
ls -ld /shared/project
# drwxrws--T 2 root devteam 4096 Nov 28 11:00 /shared/project
# Note: Capital 'T' appears for others because others has '---' (no execute bit),
# while group has lowercase 's' because group has 'rwx' (execute bit present).

# 3. Audit the system for all SUID and SGID binaries
sudo find / -xdev \( -perm -4000 -o -perm -2000 \) -type f -exec ls -ld {} + 2>/dev/null
```

---

### Q9. How do you create a hardened custom `systemd` service unit file for a background worker script that automatically restarts on crashes and restricts filesystem tampering?

- **Company:** Accenture
- **Difficulty / Role Level:** Intermediate / Advanced (Linux Platform Engineer)
- **Attribution Category:** Question Inferred from Linux Role Requirements & Accenture Platform Interviews
- **Technical Verification Source:** `systemd.service(5)`, `systemd.unit(5)`, `systemd.exec(5)`

#### Interview Answer
"Custom administrator unit files must be placed in `/etc/systemd/system/<name>.service` (never `/usr/lib/systemd/system/`, which is overwritten by package updates).

A production-ready service unit contains three sections:
1. **`[Unit]`:** Declares human description (`Description=`), ordering dependencies (`After=local-fs.target`), and strict requirement dependencies (`Requires=` or `Wants=`).
2. **`[Service]`:** Defines the service startup behavior (`Type=simple`), least-privilege execution identity (`User=`, `Group=`), working directory, command (`ExecStart=` with absolute path), automatic failure recovery (`Restart=on-failure`, `RestartSec=5s`), rate-limiting (`StartLimitIntervalSec=`, `StartLimitBurst=`), and `systemd.exec` sandboxing directives (`ProtectSystem=strict`, `ProtectHome=true`, `NoNewPrivileges=true`, `PrivateTmp=true`).
3. **`[Install]`:** Defines how `systemctl enable` wires the unit into the boot target (`WantedBy=multi-user.target`).

After writing the file, I run `systemd-analyze verify /etc/systemd/system/<name>.service`, reload systemd with `systemctl daemon-reload`, and enable/start the service with `systemctl enable --now <name>.service`."

#### Detailed Explanation & Commands

```bash
# 1. Create a dedicated system service user with no login shell
sudo useradd --system --no-create-home --shell /sbin/nologin workersvc
sudo mkdir -p /var/lib/worker-app
sudo chown workersvc:workersvc /var/lib/worker-app

# 2. Create /etc/systemd/system/worker-app.service
sudo tee /etc/systemd/system/worker-app.service > /dev/null << 'EOF'
[Unit]
Description=Enterprise Background Data Processor
After=local-fs.target
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
Type=simple
User=workersvc
Group=workersvc
WorkingDirectory=/var/lib/worker-app
ExecStart=/usr/local/bin/worker-daemon --config /etc/worker-app.conf
ExecReload=/bin/kill -HUP $MAINPID
Restart=on-failure
RestartSec=5s

# Security Hardening & Sandboxing Directives
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/var/lib/worker-app

[Install]
WantedBy=multi-user.target
EOF

# 3. Verify syntax, reload systemd manager, and enable/start
sudo systemd-analyze verify /etc/systemd/system/worker-app.service
sudo systemctl daemon-reload
sudo systemctl enable --now worker-app.service
sudo systemctl status worker-app.service
```

---

## 5. Cognizant (CTS)

### Q10. What happens if a filesystem runs out of inodes (`No space left on device`) even though `df -h` shows 50% free disk space? How do you diagnose and fix it?

- **Company:** Cognizant (CTS)
- **Difficulty / Role Level:** Intermediate (CIS Linux L2 Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (AmbitionBox Cognizant Linux Admin Interview)
- **Technical Verification Source:** `df(1)`, `mkfs.ext4(8)`, `xfs_info(8)`, `inode(7)`

#### Interview Answer
"In Linux filesystems—especially `ext4`, where the total number of inodes is statically pre-allocated at `mkfs.ext4` format time based on the bytes-per-inode ratio (`-i`, typically 1 inode per 16 KB)—every single file, directory, or symlink consumes exactly **one inode**, regardless of whether the file is 0 bytes or 10 GB.

If an application, broken cron job, or mail spooler generates millions of tiny or 0-byte files, the filesystem exhausts 100% of its inode table while consuming very few data blocks. Any attempt to create a new file fails with `No space left on device` (`ENOSPC`) even though `df -h` shows 50% free space.

To diagnose and resolve this:
1. Run `df -i` to confirm `IUse%` is at `100%` on the affected filesystem.
2. Locate the directory containing millions of files by counting direct entries per directory using `find <mountpoint> -xdev -printf '%h\n' | sort | uniq -c | sort -rn | head -n 10`.
3. Safely delete the obsolete files. If there are hundreds of thousands of files in that directory, running `rm -f /path/*` will fail with `Argument list too long` (`E2BIG`) because the shell expands `*` beyond `ARG_MAX`. Instead, I use `find /path/to/dir -maxdepth 1 -type f -delete`."

#### Detailed Explanation & Commands

```bash
# 1. Check inode utilization across all mounted filesystems
df -i
# Filesystem      Inodes   IUsed   IFree IUse% Mounted on
# /dev/sdb1       524288  524288       0  100% /var/spool

# 2. Identify the exact directory holding the highest file count on /var/spool
sudo find /var/spool -xdev -printf '%h\n' | sort | uniq -c | sort -rn | head -n 10
#  519420 /var/spool/clientmqueue
#    3100 /var/spool/cron

# 3. Safely delete millions of tiny files without hitting "Argument list too long"
sudo find /var/spool/clientmqueue -maxdepth 1 -type f -delete

# 4. Verify inode recovery
df -i /var/spool
```

---

### Q11. How do you safely shrink (reduce) an `ext4` LVM Logical Volume from 50 GB down to 20 GB? Why must the command order be strictly followed?

- **Company:** Cognizant (CTS)
- **Difficulty / Role Level:** Intermediate / Advanced (L2 Storage & Linux Operations)
- **Attribution Category:** Publicly Reported Interview Experience (Cognizant Infrastructure Services Technical Interview)
- **Technical Verification Source:** `lvreduce(8)`, `resize2fs(8)`, `e2fsck(8)`

#### Interview Answer
"First, shrinking is **only supported on `ext4`** (never on `XFS`), and shrinking `ext4` **cannot be done online**—the filesystem **must be unmounted** first.

Second, the order of operations is strictly the **reverse** of extending: **you must shrink the filesystem BEFORE shrinking the Logical Volume block device** (or use `lvreduce -r` which automates the sequence). If you run `lvreduce` before `resize2fs`, you chop off the end of the block device while the `ext4` superblock still believes those blocks belong to the filesystem, causing severe filesystem corruption and data loss.

The exact 5-step procedure is:
1. Verify current actual data usage with `df -h` to ensure existing data fits well inside 20 GB.
2. Unmount the filesystem: `umount /mnt/data`. (If busy, identify open processes with `fuser -mv /mnt/data`).
3. Force a mandatory filesystem consistency check: `e2fsck -f /dev/vg_app/lv_data` (`resize2fs` refuses to shrink an unchecked filesystem).
4. Shrink the `ext4` filesystem to 20 GB and reduce the LV together using `lvreduce -r -L 20G /dev/vg_app/lv_data` (or manually run `resize2fs /dev/vg_app/lv_data 20G` followed by `lvreduce -L 20G /dev/vg_app/lv_data`).
5. Remount the filesystem (`mount /mnt/data`) and verify with `df -h`."

#### Detailed Explanation & Commands

```bash
# 1. Verify used space is safely below the target 20G size
df -hT /mnt/data

# 2. Unmount the filesystem (shrinking ext4 MUST be offline)
sudo umount /mnt/data

# 3. Run mandatory filesystem check
sudo e2fsck -f /dev/vg_app/lv_data

# 4. Shrink filesystem first, then shrink the Logical Volume
# Option A (Recommended - automated and safe via -r / --resizefs):
sudo lvreduce -r -L 20G /dev/vg_app/lv_data

# Option B (Manual sequence - filesystem FIRST, LV SECOND):
sudo resize2fs /dev/vg_app/lv_data 20G
sudo lvreduce -L 20G /dev/vg_app/lv_data

# 5. Remount and verify integrity
sudo mount /mnt/data
df -hT /mnt/data
```

---

## 6. Capgemini

### Q12. What are POSIX Access Control Lists (ACLs) in Linux? How do you grant user `auditor` read-and-execute access to `/srv/finance` and ensure all future files created inside inherit that ACL automatically?

- **Company:** Capgemini
- **Difficulty / Role Level:** Intermediate (L2 Linux System Administrator)
- **Attribution Category:** Publicly Reported Interview Experience (Capgemini Linux Admin Interview)
- **Technical Verification Source:** `acl(5)`, `setfacl(1)`, `getfacl(1)`

#### Interview Answer
"Standard Linux DAC permissions (`rwx`) only allow assigning access to a **single owner user**, a **single group**, and **all others**. When you need to grant a specific individual user or multiple distinct groups different permissions on a directory without changing its group ownership or making it world-readable, you use **POSIX File Access Control Lists (ACLs)**.

When a file or directory has extended ACL entries, `ls -l` displays a **`+`** sign at the end of the 10-character permission string (e.g., `drwxrwx---+`).

To grant `auditor` recursive access to existing files in `/srv/finance` **and** ensure all future files and subdirectories inherit that rule automatically, you must apply both an **Access ACL** (`-m`) and a **Default ACL** (`-d -m`):
1. Apply access ACL recursively to existing items: `setfacl -R -m u:auditor:rX /srv/finance` (using capital `X` so directories get execute permission while plain non-executable files only get read permission).
2. Apply default inheritance ACL to directories: `setfacl -R -d -m u:auditor:rX /srv/finance`."

#### Detailed Explanation & Commands

```bash
# 1. Inspect current permissions and ACLs on /srv/finance
ls -ld /srv/finance
getfacl /srv/finance

# 2. Grant read + conditional execute (rX) to existing files/dirs recursively
sudo setfacl -R -m u:auditor:rX /srv/finance

# 3. Set Default ACL (-d) so newly created files/subdirs inherit the rule
sudo setfacl -R -d -m u:auditor:rX /srv/finance

# 4. Verify the '+' indicator in ls -ld and inspect the ACL mask and default entries
ls -ld /srv/finance
# drwxrwx---+ 2 root finance 4096 Nov 28 11:30 /srv/finance

getfacl /srv/finance
# # file: srv/finance
# # owner: root
# # group: finance
# user::rwx
# user:auditor:r-x
# group::rwx
# mask::rwx
# other::---
# default:user::rwx
# default:user:auditor:r-x
# default:group::rwx
# default:mask::rwx
# default:other::---
```

---

### Q13. Compare RHEL / Rocky Linux (`dnf` / `rpm`) and Ubuntu / Debian (`apt` / `dpkg`) package management: How do you find which package owns a binary, list files inside a package, and view transaction history to roll back an update?

- **Company:** Capgemini
- **Difficulty / Role Level:** Intermediate (Multi-Distro Linux Operations)
- **Attribution Category:** Commonly Repeated Technical Question (Capgemini Multi-OS Support Track)
- **Technical Verification Source:** `dnf(8)`, `rpm(8)`, `apt(8)`, `dpkg(1)`

#### Interview Answer
"In mixed enterprise environments running both RHEL/Rocky and Ubuntu/Debian, high-level resolvers (`dnf` and `apt`) handle repository metadata and dependency resolution, while low-level package managers (`rpm` and `dpkg`) query and manipulate the local package database (`/var/lib/rpm` and `/var/lib/dpkg`).

Here are the exact equivalents across the two families:
1. **Find which installed package owns a local file (`/usr/sbin/lsof`):**
   - RHEL/Rocky: `rpm -qf /usr/sbin/lsof` (or `dnf provides /usr/sbin/lsof` for uninstalled files)
   - Ubuntu/Debian: `dpkg -S /usr/sbin/lsof` (or `apt-file search /usr/sbin/lsof`)
2. **List all files installed by a package:**
   - RHEL/Rocky: `rpm -ql <package>`
   - Ubuntu/Debian: `dpkg -L <package>`
3. **Verify integrity of installed package files against package checksums:**
   - RHEL/Rocky: `rpm -V <package>`
   - Ubuntu/Debian: `debsums <package>` or `dpkg --verify <package>`
4. **Inspect transaction history and roll back:**
   - RHEL/Rocky: `dnf history list`, `dnf history info <ID>`, and `dnf history undo <ID>`
   - Ubuntu/Debian: Inspect `/var/log/apt/history.log` and downgrade/pin via `apt install <pkg>=<version>` and `apt-mark hold <pkg>`."

#### Detailed Explanation & Commands

```bash
# --- RHEL / Rocky / AlmaLinux ---
rpm -qf /etc/sudoers                     # Identify owning package
rpm -ql sudo                             # List all files provided by 'sudo'
rpm -qc sudo                             # List only configuration files in 'sudo'
rpm -V sudo                              # Verify file hashes, permissions, ownership
sudo dnf history list                    # View transaction IDs
sudo dnf history undo 14                 # Roll back transaction ID 14

# --- Ubuntu / Debian ---
dpkg -S /etc/sudoers                     # Identify owning package
dpkg -L sudo                             # List all files provided by 'sudo'
dpkg --verify sudo                       # Verify installed package integrity
grep -E "Commandline|Upgrade|Install" /var/log/apt/history.log
sudo apt-mark hold sudo                  # Prevent automatic upgrades of package
```

---

## 7. HCLTech (HCL)

### Q14. Explain how SELinux works in Linux. What is the difference between `Enforcing`, `Permissive`, and `Disabled` modes, and why does using `mv` vs `cp` cause SELinux context issues?

- **Company:** HCLTech (HCL)
- **Difficulty / Role Level:** Intermediate / Advanced (L2/L3 RHEL Infrastructure Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (AmbitionBox HCLTech Linux L2/L3 Interview)
- **Technical Verification Source:** `selinux(8)`, `semanage-fcontext(8)`, `restorecon(8)`, `getenforce(8)`, RHEL 9 *Using SELinux*

#### Interview Answer
"SELinux (Security-Enhanced Linux) is a kernel-level **Mandatory Access Control (MAC)** system built on Linux Security Modules (LSM). Even if standard Discretionary Access Control (DAC) permissions (`rwx` or `0777`) allow an action, SELinux evaluates security policy rules matching the **source process domain label** against the **target file/resource type label** (`user:role:type:level`, where the 3rd field—Type Enforcement `_t`—is primary).

The three operational modes are:
- **`Enforcing`:** SELinux actively blocks unauthorized accesses and logs `AVC` (Access Vector Cache) denials to `/var/log/audit/audit.log`.
- **`Permissive`:** SELinux does **not** block unauthorized accesses, but still evaluates policies and logs every `AVC` denial that *would* have occurred. Used for troubleshooting (`setenforce 0`).
- **`Disabled`:** SELinux is completely turned off at kernel boot; no policies are enforced and newly created files receive no SELinux extended attributes (`security.selinux`), requiring a full filesystem relabel (`/.autorelabel` or `fixfiles -F onboot`) when re-enabled.

Regarding **`mv` vs `cp`**:
- **`cp` (Copy):** Creates a brand-new destination inode, so the new file automatically **inherits the SELinux type context of the destination parent directory**.
- **`mv` (Move):** Preserves the original inode and its existing extended attributes (`xattrs`), meaning a file created in `/home/admin/index.html` retains `user_home_t` when moved to `/var/www/html/index.html`, causing the web server domain (`httpd_t`) to be denied access. To fix this permanently, we use `restorecon -Rv /var/www/html` (or `semanage fcontext -a -t <type_t> '/custom/path(/.*)?'` for custom directories)."

#### Detailed Explanation & Commands

```bash
# 1. Check current SELinux mode and detailed policy status
getenforce
sestatus

# 2. Demonstrate why 'mv' causes an SELinux context mismatch
touch /tmp/report.html
ls -Z /tmp/report.html
# unconfined_u:object_r:user_tmp_t:s0 /tmp/report.html

sudo mv /tmp/report.html /var/www/html/report.html
ls -Z /var/www/html/report.html
# Still has user_tmp_t instead of httpd_sys_content_t!

# 3. Fix context to match the default policy for /var/www/html
sudo restorecon -v /var/www/html/report.html
ls -Z /var/www/html/report.html
# unconfined_u:object_r:httpd_sys_content_t:s0 /var/www/html/report.html

# 4. For a non-standard directory (/data/web), register permanent policy rule first:
sudo semanage fcontext -a -t httpd_sys_content_t '/data/web(/.*)?'
sudo restorecon -Rv /data/web
```

---

### Q15. A production server is experiencing high Load Average (e.g., `load average: 18.50, 16.20, 14.00` on a 4-vCPU box), yet CPU `%usr` and `%sys` usage are both under 10%. How is that possible and how do you pinpoint the bottleneck?

- **Company:** HCLTech (HCL)
- **Difficulty / Role Level:** Advanced / Practical Scenario (L3 Linux Escalation Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (HCLTech Senior Linux Engineer Interview)
- **Technical Verification Source:** `proc(5)` (`/proc/loadavg`), `vmstat(8)`, `iostat(1)`, `pidstat(1)`, Linux Kernel `kernel/sched/loadavg.c`

#### Interview Answer
"Unlike other UNIX variants where Load Average counts only CPU-runnable threads, the **Linux kernel Load Average** counts the exponentially damped moving average (over 1, 5, and 15 minutes) of processes in **two states**:
1. **`TASK_RUNNING` (`R` state):** Threads currently executing on a CPU core or queued waiting for a CPU core.
2. **`TASK_UNINTERRUPTIBLE` (`D` state):** Threads blocked in uninterruptible sleep inside the kernel—almost always waiting on synchronous disk/storage I/O or lock contention.

Therefore, when a 4-vCPU system shows a load average of `18.50` while `%usr` and `%sys` are under 10%, the CPUs are not busy executing instructions; instead, roughly 18 threads are backed up in **state `D`** waiting on saturated or stalled disk I/O (visible as high `%wa` / `iowait` in `top` and `vmstat`, and high `b` column in `vmstat 1`).

To pinpoint the bottleneck:
1. Run `vmstat 1 5` and inspect the `b` column (threads blocked in uninterruptible sleep) and `wa` column (`%iowait`).
2. Run `iostat -xz 1 5` to identify which block device has near-100% `%util`, high `await` (average I/O latency in ms), and high `aqu-sz` (queue depth).
3. Run `pidstat -d 1 5` or `iotop -oP` (or `ps -eo pid,stat,wchan:24,comm | awk '$2 ~ /D/'`) to identify the exact PIDs saturating the disk."

#### Detailed Explanation & Commands

```bash
# 1. Check 1/5/15 min load average and runnable/total threads
uptime
cat /proc/loadavg
# 18.50 16.20 14.00 1/412 29410

# 2. Check vmstat: compare 'r' (runnable on CPU) vs 'b' (blocked in D state) and 'wa' (%iowait)
vmstat 1 5
# procs -----------memory---------- ---swap-- -----io---- -system-- ------cpu-----
#  r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st
#  1 18      0 512400  42100 912000    0    0 48200 19400 3100 5400  4  3 11 82  0

# 3. Identify the saturated block device (look at r_await, w_await, aqu-sz, %util)
iostat -xz 1 3

# 4. Identify the exact processes generating disk I/O or stuck in D state
pidstat -d 1 3
ps -eo pid,user,stat,wchan:25, args | awk 'NR==1 || $3 ~ /D/'
```

---

## 8. Tech Mahindra

### Q16. Explain how `cron`, `anacron`, `at`, and `systemd` timers differ. How do you prevent a cron job running every minute from overlapping with itself if a previous run hangs?

- **Company:** Tech Mahindra
- **Difficulty / Role Level:** Intermediate (L2 Linux Platform Support)
- **Attribution Category:** Publicly Reported Interview Experience (AmbitionBox Tech Mahindra Linux Interview)
- **Technical Verification Source:** `crontab(5)`, `anacron(8)`, `at(1)`, `systemd.timer(5)`, `flock(1)`

#### Interview Answer
"- **`cron` (`crond`):** Executes recurring scheduled jobs at exact calendar/clock intervals (`minute hour dom month dow`) assuming the server runs 24/7. If the system is powered off when a job is scheduled, `cron` skips that run.
- **`anacron`:** Designed for jobs (daily, weekly, monthly via `/etc/anacrontab`) that should still run even if the server was powered down at the scheduled timestamp. It records the last execution date in `/var/spool/anacron/` and runs missed jobs after boot once `Delay` minutes pass.
- **`at` (`atd`):** Schedules a **one-time** command execution at a specific future timestamp (e.g., `at 02:00 tomorrow`), removing the job from the queue once executed.
- **`systemd` Timers (`.timer` + `.service`):** Modern `systemd` alternatives to `cron` supporting sub-minute accuracy, monotonic timers (`OnBootSec=`), persistent catch-up (`Persistent=true`), per-job cgroup resource limits (`MemoryMax=`, `CPUQuota=`), automatic journal logging, and built-in non-overlap guarantees because `systemd` will not start a `.service` unit if it is already `activating` or `active`.

To prevent a classic `cron` job from overlapping and causing a process stampede when an earlier run takes longer than 1 minute, I wrap the command in an exclusive non-blocking kernel file lock using **`flock -n`**:
`* * * * * /usr/bin/flock -n /run/lock/report_sync.lock /usr/local/bin/report_sync.sh`"

#### Detailed Explanation & Commands

```bash
# 1. Inspect user crontab vs system crontabs
crontab -l
ls -la /etc/crontab /etc/cron.d/ /etc/anacrontab

# 2. Prevent overlapping cron executions using flock -n (non-blocking exclusive lock)
# If /usr/local/bin/job.sh is still running from minute 1, minute 2 exits immediately
* * * * * /usr/bin/flock -n /tmp/job.lock /usr/local/bin/job.sh >> /var/log/job.log 2>&1

# 3. Inspect active systemd timers and their next/last trigger times
systemctl list-timers --all
```

---

### Q17. Walk through the exact steps to reset a forgotten `root` password on a RHEL 8/9 or Ubuntu server from the GRUB2 console, including the critical SELinux step on RHEL.

- **Company:** Tech Mahindra
- **Difficulty / Role Level:** Practical Scenario (L1/L2 System Administrator)
- **Attribution Category:** Commonly Repeated Technical Question (RHCSA & Enterprise L2 Practical Round)
- **Technical Verification Source:** Red Hat Enterprise Linux 9 *Changing and Resetting the Root Password*, `dracut.cmdline(7)`

#### Interview Answer
"On **RHEL 8 / RHEL 9 / Rocky Linux** (using `rd.break`):
1. Reboot the system, interrupt the GRUB2 countdown menu, highlight the default kernel entry, and press `e` to edit.
2. Navigate to the `linux` (or `linuxefi`) kernel command line, remove `rhgb quiet`, append **`rd.break`** to the end of the line, and press `Ctrl+X` to boot. This interrupts the boot process inside `initramfs` just before `switch_root` hands control to `systemd`, leaving the real root filesystem mounted **read-only** at `/sysroot`.
3. Remount `/sysroot` read-write: `mount -o remount,rw /sysroot`
4. Enter the real root environment via `chroot /sysroot`
5. Reset the root password using `passwd root`
6. **CRITICAL SELinux Step:** Because `/etc/shadow` was recreated inside the `initramfs` environment where the SELinux policy is not loaded, the new `/etc/shadow` file lacks its `shadow_t` SELinux label. If you reboot without fixing this, `pam_unix` cannot read `/etc/shadow` and **nobody will be able to log in**. You must create `touch /.autorelabel` (or run `load_policy -i && restorecon -v /etc/shadow`).
7. Type `exit` twice to leave `chroot` and `initramfs`, allowing the system to relabel and boot.

On **Ubuntu / Debian**:
Append `rw init=/bin/bash` to the GRUB `linux` line, press `Ctrl+X`, run `passwd root`, run `sync`, and reboot with `exec /sbin/init`."

#### Detailed Explanation & Commands

```bash
# --- RHEL 8 / 9 / Rocky Linux Emergency GRUB2 rd.break procedure ---
# After appending 'rd.break' to the 'linux' line in GRUB2 and pressing Ctrl+X:

switch_root:/# mount -o remount,rw /sysroot
switch_root:/# chroot /sysroot
sh-5.1# passwd root
# Enter and confirm new password

# Faster targeted SELinux relabel of /etc/shadow (or use 'touch /.autorelabel' for full relabel):
sh-5.1# touch /.autorelabel

sh-5.1# exit
switch_root:/# exit
```

---

## 9. IBM

### Q18. Explain Linux Virtual Memory, Swap space, `vm.swappiness`, and the exact difference between `Buffers` and `Page Cache` (`buff/cache` in `free -h`).

- **Company:** IBM
- **Difficulty / Role Level:** Intermediate / Advanced (IBM Systems & Enterprise Linux Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (Glassdoor / AmbitionBox IBM Linux Systems Interview)
- **Technical Verification Source:** `free(1)`, `proc(5)` (`/proc/meminfo`), Linux Kernel Documentation `Documentation/admin-guide/sysctl/vm.rst`

#### Interview Answer
"In Linux, the kernel treats unused physical RAM as wasted capacity and proactively uses spare RAM to accelerate disk I/O. In `free -h`, it is crucial to distinguish between **`free`** memory (pages completely unallocated) and **`available`** memory (total memory available to start new applications without swapping, which includes `free` pages plus easily reclaimable page cache and slab caches):

1. **`Buffers` (`Buffers` in `/proc/meminfo`):** Temporary in-memory storage of **raw disk block metadata** and raw block device I/O (such as superblocks, inode tables, and filesystem journal metadata blocks managed directly by the block layer).
2. **`Cache` (`Cached` in `/proc/meminfo`):** The **Page Cache**, which caches the actual **contents of files** read from or written to disk so subsequent file reads are served at RAM speed. Additionally, `SReclaimable` tracks kernel Slab objects (such as dentries and inodes) that can be reclaimed under memory pressure.

**Swap Space** is disk backing store used when physical RAM approaches exhaustion. When memory pressure rises, `kswapd` reclaims memory either by dropping clean Page Cache pages or by paging out anonymous memory pages (heap/stack of processes) to Swap. The kernel tunable **`vm.swappiness`** (range `0–100` or up to `200` on modern kernels, default `60`) controls the relative weight the kernel gives to reclaiming anonymous memory (swapping out process pages) versus reclaiming file-backed Page Cache pages. For latency-sensitive databases, we set `vm.swappiness = 1` or `10` in `/etc/sysctl.d/99-memory.conf` so the kernel strongly prefers reclaiming file cache over swapping application heap memory."

#### Detailed Explanation & Commands

```bash
# 1. Inspect human-readable memory breakdown (separate buffers and cache with -w)
free -wh
#                total        used        free      shared     buffers       cache   available
# Mem:           31Gi       8.2Gi       1.1Gi       240Mi       410Mi        21Gi        22Gi
# Swap:         8.0Gi       120Mi       7.9Gi

# 2. Inspect detailed memory metrics from /proc/meminfo
grep -E "MemTotal|MemFree|MemAvailable|Buffers|Cached|SwapCached|Dirty|Writeback|SReclaimable" /proc/meminfo

# 3. Check and persistently tune vm.swappiness
sysctl vm.swappiness
echo "vm.swappiness = 10" | sudo tee /etc/sysctl.d/99-tuning.conf
sudo sysctl --system
```

---

### Q19. How do you inspect, load, unload, and persistently pass parameters or blacklist a Loadable Kernel Module (LKM) in Linux?

- **Company:** IBM
- **Difficulty / Role Level:** Intermediate (Linux Systems / Kernel Operations)
- **Attribution Category:** Question Inferred from Linux Role Requirements & IBM Systems Interviews
- **Technical Verification Source:** `lsmod(8)`, `modinfo(8)`, `modprobe(8)`, `modprobe.d(5)`, `dracut(8)`

#### Interview Answer
"The Linux kernel uses a modular architecture where hardware drivers, filesystems, and kernel subsystems can be dynamically inserted into or removed from the running kernel as **Loadable Kernel Modules (`.ko` / `.ko.xz` files under `/lib/modules/$(uname -r)/`)** without recompiling the kernel or rebooting.

- **List loaded modules:** `lsmod` reads `/proc/modules` and displays each module's name, memory size, usage reference count, and dependent modules.
- **Inspect module metadata and valid parameters:** `modinfo <module_name>` displays the file path, license, description, dependencies, and accepted `parm:` tunables.
- **Load/Unload modules (`modprobe` vs `insmod`):** We always prefer `modprobe <module>` over `insmod` because `modprobe` consults `/lib/modules/$(uname -r)/modules.dep` to **automatically resolve and load prerequisite dependency modules**, whereas `insmod` requires a full file path and fails if dependencies aren't already loaded. Similarly, `modprobe -r <module>` unloads a module and its unused dependencies (provided its reference count in `lsmod` is `0`).
- **Persistent module options & blacklisting:** We place `.conf` files in `/etc/modprobe.d/` (`options <module> <param>=<val>` or `blacklist <module>` plus `install <module> /bin/false` to block transitive dependency loading) and rebuild `initramfs` (`dracut -f` on RHEL or `update-initramfs -u` on Ubuntu) if the module is loaded during early boot."

#### Detailed Explanation & Commands

```bash
# 1. List loaded modules and check reference counts
lsmod | head -n 10

# 2. Inspect module metadata, file path, and configurable parameters
modinfo dummy

# 3. Dynamically load a module with a parameter and verify in /sys/module/
sudo modprobe dummy numdummies=2
lsmod | grep dummy

# 4. Unload the module cleanly
sudo modprobe -r dummy

# 5. Persistently blacklist an unneeded module (e.g., cramfs)
sudo tee /etc/modprobe.d/blacklist-cramfs.conf > /dev/null << 'EOF'
blacklist cramfs
install cramfs /bin/false
EOF

# 6. Rebuild initramfs so early-boot respects the modprobe.d configuration
# On RHEL / Rocky:
sudo dracut -f
# On Ubuntu / Debian:
sudo update-initramfs -u
```

---

## 10. Amazon

### Q20. What actually happens inside the Linux kernel when you type `ls -l /var/log` in a Bash shell and press Enter? Trace the system calls from shell input to screen output.

- **Company:** Amazon
- **Difficulty / Role Level:** Advanced (Systems Development Engineer / Cloud Support Engineer - Linux)
- **Attribution Category:** Publicly Reported Interview Experience (Glassdoor / LeetCode Discuss / Reddit Amazon SysDE Linux Internals Question)
- **Technical Verification Source:** `fork(2)`, `execve(2)`, `wait4(2)`, `statx(2)`, `getdents64(2)`, `bash(1)`

#### Interview Answer
"When you type `ls -l /var/log` and press Enter, the following user-space and kernel-space sequence occurs:

1. **Terminal Input & Shell Parsing:** The interactive `bash` process reads the command string from standard input (file descriptor `0`, attached to the pseudo-terminal `/dev/pts/N`) via the `read()` system call. Bash tokenizes the input, performs alias/variable/glob expansion, checks if `ls` is a shell function or built-in, and searches the colon-separated directories in `$PATH` using `stat()` / `faccessat()` until it locates the executable `/usr/bin/ls`.
2. **Process Creation (`fork()` / `clone()`):** The parent `bash` process invokes the `clone()` (or `fork()`) system call to create a child process. The kernel duplicates the parent's `task_struct` and virtual memory page tables using **Copy-on-Write (CoW)** so physical RAM pages are not copied unless modified.
3. **Program Execution (`execve()`):** Inside the child process, `execve("/usr/bin/ls", ["ls", "-l", "/var/log"], envp)` is called. The kernel verifies execute permissions and security labels (SELinux/AppArmor), tears down the child's inherited Bash virtual address space, reads the ELF header of `/usr/bin/ls`, maps its code/data segments and dynamic linker (`/lib64/ld-linux-x86-64.so.2`) into memory via `mmap()`, and jumps to the entry point.
4. **Parent Waits (`wait4()`):** Meanwhile, the parent `bash` process calls `wait4()` (or `waitpid()`) and blocks in `S` (Interruptible Sleep) waiting for the child PID to exit.
5. **Directory & Inode System Calls (`openat()`, `getdents64()`, `statx()`):**
   - `ls` calls `openat(AT_FDCWD, "/var/log", O_RDONLY|O_DIRECTORY)` to open the directory file descriptor.
   - `ls` calls `getdents64()` to read the directory entries (filenames and inode numbers) inside `/var/log`.
   - Because `-l` was passed, `ls` must read metadata from each entry's inode, so it calls `statx()` (or `lstat()`) and `getxattr()` on every entry in `/var/log`, and maps numeric UIDs/GIDs to names by reading `/etc/passwd` and `/etc/group` (or NSS caches).
6. **Output & Reaping (`write()`, `exit_group()`, `SIGCHLD`):** `ls` formats the table and calls `write(1, ...)` to file descriptor `1` (`/dev/pts/N`), closes its descriptors, and calls `exit_group(0)`. The kernel places the child in `EXIT_ZOMBIE`, sends `SIGCHLD` to the parent `bash` process, `bash`'s `wait4()` reaps the exit code (`$? = 0`), and `bash` prints the next prompt."

#### Detailed Explanation & Commands

```bash
# Trace the exact system calls made when executing 'ls -l /var/log'
strace -f -e trace=clone,execve,openat,getdents64,statx,write,exit_group ls -l /var/log
```

---

### Q21. Explain how the Linux Kernel Out-Of-Memory (OOM) Killer works. How does the kernel decide which process to kill (`oom_score`), and how do you protect a critical daemon from being killed?

- **Company:** Amazon
- **Difficulty / Role Level:** Advanced (SysDE / Production Support Escalation)
- **Attribution Category:** Publicly Reported Interview Experience (Amazon Linux Systems Engineer Interview)
- **Technical Verification Source:** `proc(5)` (`/proc/[pid]/oom_score`, `/proc/[pid]/oom_score_adj`), Linux Kernel `mm/oom_kill.c`

#### Interview Answer
"When physical RAM and Swap space are completely exhausted and the kernel's page allocator cannot reclaim enough clean page cache or slab memory to satisfy a page allocation request, the kernel invokes the **OOM Killer** (`out_of_memory()` in `mm/oom_kill.c`) to prevent a total system deadlock.

The function `select_bad_process()` iterates through all candidate user-space tasks and calls `oom_badness()` to calculate a score exposed in **`/proc/<PID>/oom_score`** (ranging from `0` to `1000`). The process with the **highest `oom_score`** is selected and terminated with `SIGKILL` (`kill -9`), logging an entry (`Out of memory: Killed process <PID> (<comm>)`) to the kernel ring buffer (`dmesg`).

How `oom_score` is calculated:
- The baseline score is proportional to the fraction of total available RAM + Swap currently consumed by the process (its Resident Set Size `RSS` + page tables + swap entries), normalized on a scale of `0` to `1000`.
- Administrators can bias this score per process using **`/proc/<PID>/oom_score_adj`**, which accepts values from **`-1000` to `+1000`**:
  - Adding `+500` makes a process much more likely to be killed first.
  - Setting **`-1000`** completely exempts the process from the OOM Killer (its final `oom_score` is clamped to `0`).
In production, we configure this persistently inside a service's `systemd` unit file using the **`OOMScoreAdjust=-900`** (or `-1000` for mission-critical system agents) directive."

#### Detailed Explanation & Commands

```bash
# 1. Inspect past OOM Killer events in the kernel ring buffer and systemd journal
sudo dmesg -T | grep -iE "out of memory|oom-killer|killed process"
sudo journalctl -k --grep="Out of memory"

# 2. List the top 10 processes currently most likely to be targeted by the OOM Killer
while read -r pid comm; do
  if [ -f "/proc/$pid/oom_score" ]; then
    printf "%6d  %5d  %5d  %s\n" "$pid" "$(cat /proc/$pid/oom_score)" "$(cat /proc/$pid/oom_score_adj)" "$comm"
  fi
done < <(ps -e -o pid=,comm=) | sort -k2 -nr | head -n 10

# 3. Persistently protect a critical service via a systemd drop-in override
sudo mkdir -p /etc/systemd/system/critical-daemon.service.d
sudo tee /etc/systemd/system/critical-daemon.service.d/oom.conf > /dev/null << 'EOF'
[Service]
OOMScoreAdjust=-900
EOF
sudo systemctl daemon-reload
```

---

### Q22. A critical daemon crashes intermittently with `Too many open files` (`EMFILE`). How do you check the process's current open file descriptor count, its active runtime limit, and persistently raise the limit?

- **Company:** Amazon
- **Difficulty / Role Level:** Practical Scenario (L2/L3 Support Engineer & SysDE)
- **Attribution Category:** Publicly Reported Interview Experience (Amazon Cloud Support Engineer Linux Troubleshooting)
- **Technical Verification Source:** `proc(5)` (`/proc/[pid]/limits`, `/proc/sys/fs/file-nr`), `limits.conf(5)`, `systemd.exec(5)`

#### Interview Answer
"The error `Too many open files` can come from two distinct layers in the Linux kernel:
1. **`EMFILE` (Per-process File Descriptor limit reached):** The specific process reached its `RLIMIT_NOFILE` soft limit (default `1024` for traditional user shells).
2. **`ENFILE` (System-wide File Table limit reached):** The entire kernel reached `fs.file-max` across all processes combined.

To diagnose a live process `<PID>` hitting `Too many open files`:
1. Count the exact number of file descriptors currently open by that process: `ls -1 /proc/<PID>/fd | wc -l`.
2. Inspect the process's active runtime limits in the kernel: `grep "Max open files" /proc/<PID>/limits`.
3. Check the global system-wide open file handle usage: `cat /proc/sys/fs/file-nr` (allocated handles, free allocated handles, and `fs.file-max`).

**Critical Pitfall When Fixing:** Many administrators edit `/etc/security/limits.conf` (`nofile`), restart the `systemd` service, and wonder why `/proc/<PID>/limits` still shows `1024`. That happens because `/etc/security/limits.conf` is read by `pam_limits.so` during **PAM interactive user login sessions**, whereas `systemd` spawns background daemons directly from PID 1 without going through PAM login limits. For any `systemd`-managed service, you **must** set **`LimitNOFILE=65536`** in the service unit or `/etc/systemd/system/<service>.service.d/limits.conf` drop-in file, then run `systemctl daemon-reload` and `systemctl restart <service>`."

#### Detailed Explanation & Commands

```bash
# 1. Identify PID of the affected daemon
PID=$(pgrep -n myapp)

# 2. Count current open file descriptors and compare against the process's active kernel limit
sudo ls -1 /proc/"$PID"/fd | wc -l
grep "Max open files" /proc/"$PID"/limits
# Max open files            1024                 524288               files

# 3. Check system-wide file descriptor consumption vs fs.file-max
cat /proc/sys/fs/file-nr
# 4820    0       3241520

# 4. Persistently raise the open file limit for a systemd service
sudo mkdir -p /etc/systemd/system/myapp.service.d
sudo tee /etc/systemd/system/myapp.service.d/limits.conf > /dev/null << 'EOF'
[Service]
LimitNOFILE=65536
EOF

sudo systemctl daemon-reload
sudo systemctl restart myapp.service

# 5. Verify the new runtime limit took effect on the new PID
grep "Max open files" /proc/"$(pgrep -n myapp)"/limits
```

---

## 11. Microsoft

### Q23. How do Pluggable Authentication Modules (PAM) work in Linux, and how do you lock out user accounts after 5 failed login attempts using `pam_faillock`?

- **Company:** Microsoft
- **Difficulty / Role Level:** Advanced (Linux Escalation Engineer / Support Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (Microsoft Linux Support Escalation Engineer Interview)
- **Technical Verification Source:** `pam(8)`, `pam.conf(5)`, `pam_faillock(8)`, `faillock(8)`

#### Interview Answer
"PAM (Pluggable Authentication Modules) decouples authentication policies from user-space applications (`login`, `su`, `sudo`, `passwd`). Instead of each application implementing its own authentication checks, it calls the PAM library (`libpam`), which evaluates a stack of modular `.so` plugins configured under `/etc/pam.d/`.

PAM modules are organized into **four management groups (module types)**:
1. **`auth`:** Verifies the user's identity (e.g., checking password against `/etc/shadow` via `pam_unix.so` or counting failed attempts via `pam_faillock.so`).
2. **`account`:** Verifies non-authentication account restrictions (has the account or password expired in `/etc/shadow`? Is the time of day allowed?).
3. **`password`:** Enforces password complexity rules (`pam_pwquality.so`) and updates password hashes.
4. **`session`:** Performs setup and teardown around a user session (mounting home directories, applying `/etc/security/limits.conf` via `pam_limits.so`, registering with `systemd-logind` via `pam_systemd.so`).

Each rule also has a **control flag** (`required`, `requisite`, `sufficient`, `optional`) determining whether failure immediately aborts the stack or continues evaluation.

On modern Linux (RHEL 8/9 and Ubuntu 22.04+), `pam_tally2` is deprecated and replaced by **`pam_faillock`**. We configure lockout thresholds in **`/etc/security/faillock.conf`** (e.g., `deny = 5`, `unlock_time = 900` seconds), check a user's failed attempts with `faillock --user <username>`, and unlock a locked user with `faillock --user <username> --reset`."

#### Detailed Explanation & Commands

```bash
# 1. Configure account lockout policy in /etc/security/faillock.conf
sudo tee -a /etc/security/faillock.conf > /dev/null << 'EOF'
deny = 5
fail_interval = 900
unlock_time = 900
even_deny_root
root_unlock_time = 60
EOF

# 2. On RHEL 8/9, ensure the authselect profile enables faillock
sudo authselect enable-feature with-faillock
sudo authselect apply-changes

# 3. Inspect failed login records for a user and reset their lockout counter
sudo faillock --user appuser
sudo faillock --user appuser --reset
```

---

### Q24. Explain how `systemd-journald` and `rsyslog` interact, how to configure persistent binary journal logs with disk size caps, and how to rotate plain-text application logs with `logrotate`.

- **Company:** Microsoft
- **Difficulty / Role Level:** Intermediate (Linux Systems & Escalation Engineer)
- **Attribution Category:** Question Inferred from Linux Role Requirements & Microsoft Support Scenarios
- **Technical Verification Source:** `journald.conf(5)`, `journalctl(1)`, `logrotate(8)`

#### Interview Answer
"`systemd-journald` is the native logging daemon in `systemd` distributions. It collects log events from the kernel (`kmsg`), early boot (`initramfs`), standard output/error (`stdout`/`stderr`) of all `systemd` services, and `/dev/log` syslog sockets, storing them as structured, indexed binary files with metadata fields (`_PID`, `_UID`, `_SYSTEMD_UNIT`, `PRIORITY`). It can forward these records to `rsyslogd` (via `/run/systemd/journal/syslog` or `imjournal`), which writes traditional plain-text facility/severity log files in `/var/log/` (`/var/log/messages` or `/var/log/syslog`).

If `/etc/systemd/journald.conf` has `Storage=volatile` (or `Storage=auto` when `/var/log/journal` does not exist), journals are kept only in RAM under `/run/log/journal` and lost on reboot. To make `journald` persistent and cap disk usage so it never fills `/var`, we set `Storage=persistent` and `SystemMaxUse=1G` in `/etc/systemd/journald.conf`, create `/var/log/journal`, and restart `systemd-journald`.

For plain-text application logs in `/var/log/custom-app/*.log`, we create a drop-in configuration in `/etc/logrotate.d/custom-app` specifying rotation frequency (`daily`), retention count (`rotate 14`), compression (`compress`, `delaycompress`), and either `copytruncate` or a `postrotate` `systemctl reload` hook."

#### Detailed Explanation & Commands

```bash
# 1. Configure persistent systemd journal with a 1 GB disk cap
sudo mkdir -p /var/log/journal
sudo systemd-tmpfiles --create --prefix /var/log/journal

sudo tee /etc/systemd/journald.conf.d/00-persistent.conf > /dev/null << 'EOF'
[Journal]
Storage=persistent
Compress=yes
SystemMaxUse=1G
MaxRetentionSec=1month
EOF

sudo systemctl restart systemd-journald
journalctl --disk-usage

# 2. Create a logrotate configuration for custom application logs
sudo tee /etc/logrotate.d/custom-app > /dev/null << 'EOF'
/var/log/custom-app/*.log {
    daily
    missingok
    rotate 14
    compress
    delaycompress
    notifempty
    create 0640 root adm
    sharedscripts
    postrotate
        /usr/bin/systemctl reload custom-app.service > /dev/null 2>&1 || true
    endscript
}
EOF

# 3. Dry-run test the logrotate rule (-d = debug/dry-run)
sudo logrotate -d /etc/logrotate.d/custom-app
```

---

## 12. Google

### Q25. Explain the exact difference between a Process and a Thread inside the Linux kernel (`task_struct` and `clone()`), and how Control Groups (`cgroups v2`) enforce hard CPU and memory boundaries.

- **Company:** Google
- **Difficulty / Role Level:** Advanced (Systems Engineering / Site Reliability Engineering - Linux Internals)
- **Attribution Category:** Publicly Reported Interview Experience (Glassdoor / Blind / GeeksforGeeks Google SRE Linux Internals Interview)
- **Technical Verification Source:** `clone(2)`, `cgroups(7)`, `systemd.resource-control(5)`, Linux Kernel `include/linux/sched.h`

#### Interview Answer
"At the Linux kernel scheduler level, **there is no separate kernel data structure for a thread vs a process**—every executable scheduling unit is represented by a **`struct task_struct`** in the kernel process list. What user space calls a 'process' vs a 'POSIX thread (`pthread`)' is entirely determined by which resource-sharing flags are passed to the **`clone()`** system call when creating the new `task_struct`:

- When `fork()` creates a new **Process**, it invokes `clone()` without sharing flags. The child receives its own independent virtual memory descriptor (`mm_struct`), file descriptor table (`files_struct`), filesystem context (`fs_struct`), and signal handlers (`sighand_struct`), and its Thread Group ID (`tgid`, returned by `getpid()`) equals its own kernel PID (`tid`, returned by `gettid()`).
- When `pthread_create()` creates a new **Thread**, it invokes `clone(CLONE_VM | CLONE_FILES | CLONE_FS | CLONE_SIGHAND | CLONE_THREAD, ...)`. The new `task_struct` gets its own unique kernel thread ID (`tid`) and CPU stack/registers, **but shares the exact same pointer** to `mm_struct` (virtual memory space), `files_struct` (open file descriptors), and `sighand_struct`, and shares the parent's `tgid`.

**Control Groups (`cgroups v2`)** organize `task_struct` instances into a unified hierarchical tree mounted at `/sys/fs/cgroup` to meter and throttle hardware consumption:
- **CPU Enforcement:** Using `CPUQuota=150%` (which writes `150000 100000` to `cpu.max`), the CFS bandwidth controller limits all tasks in that cgroup to at most 150 ms of CPU time per 100 ms wall-clock period (1.5 cores), throttling them once their quota is spent.
- **Memory Enforcement:** `MemoryHigh=` (`memory.high`) throttles allocation and triggers aggressive page reclaim, while `MemoryMax=` (`memory.max`) sets a hard boundary where exceeding the limit invokes the cgroup-scoped OOM Killer only on processes inside that cgroup without destabilizing the rest of the host."

#### Detailed Explanation & Commands

```bash
# 1. Inspect threads (LWP = Light Weight Process / kernel tid) belonging to a single process (TGID)
ps -eLf | head -n 10
ls -1 /proc/1/task

# 2. Verify cgroups v2 unified hierarchy mount and active controllers
stat -fc %T /sys/fs/cgroup
# cgroup2fs
cat /sys/fs/cgroup/cgroup.controllers
# cpuset cpu io memory hugetlb pids

# 3. Dynamically enforce a 512M hard memory cap and 50% CPU core cap on a live systemd service
sudo systemctl set-property worker-app.service MemoryMax=512M CPUQuota=50%

# 4. Inspect the raw cgroup v2 kernel files created by systemd
cat /sys/fs/cgroup/system.slice/worker-app.service/memory.max
cat /sys/fs/cgroup/system.slice/worker-app.service/cpu.max
```

---

### Q26. Describe the Linux Virtual File System (VFS) layer and the roles of the 4 primary VFS kernel objects (`superblock`, `inode`, `dentry`, and `file`).

- **Company:** Google
- **Difficulty / Role Level:** Advanced (Linux Internals / SRE Systems Round)
- **Attribution Category:** Publicly Reported Interview Experience (Google SRE Non-Abstract Large System & Linux Internals Round)
- **Technical Verification Source:** Linux Kernel Documentation `Documentation/filesystems/vfs.rst`, `inode(7)`

#### Interview Answer
"The **Virtual File System (VFS)** is an object-oriented abstraction layer inside the Linux kernel that exposes a uniform system-call interface (`open()`, `read()`, `write()`, `stat()`, `close()`) to user-space programs regardless of whether the underlying storage format is `ext4`, `XFS`, `tmpfs` (RAM), or `/proc` (synthetic kernel state).

VFS achieves this polymorphism through **four primary in-memory kernel data structures**, each containing a table of function pointers (`*_operations`) implemented by the specific filesystem driver:

1. **Superblock Object (`struct super_block`):** Represents a specific **mounted filesystem** instance. It stores filesystem-wide metadata including block size, total/free block and inode counts, mount flags (`ro`/`rw`), dirty state, and a pointer to `s_op` (`super_operations`).
2. **Inode Object (`struct inode`):** Represents a specific **physical file or object on disk** (uniquely identified by `(device_id, inode_number)`). It holds all file metadata—permissions (`i_mode`), owner UID/GID, file size, `atime`/`mtime`/`ctime`, hard link count (`i_nlink`), and pointers to data blocks—**everything except the file's human-readable name**.
3. **Dentry Object (`struct dentry` — Directory Entry):** Translates human-readable **path components** (such as `/`, `var`, `log`, `messages`) into their corresponding `struct inode` pointers. Because parsing paths on disk is slow, VFS maintains the in-memory **Dentry Cache (`dcache`)** in Slab memory (`SReclaimable`) to resolve path lookups in `O(1)` time.
4. **File Object (`struct file`):** Represents an **open file instance associated with a process**. Created in kernel memory on `open()` and referenced by the process's file descriptor table (`files_struct->fd_array[fd]`), it tracks the process's current read/write byte offset (`f_pos`), open mode flags (`O_RDONLY`, `O_APPEND`), and points to the underlying `dentry` and `inode`."

#### Detailed Explanation & Commands

```bash
# 1. Inspect VFS dentry, inode, and file slab caches in kernel memory
sudo awk 'NR==1 || /^(dentry|ext4_inode_cache|xfs_inode|filp)\y/' /proc/slabinfo

# 2. Inspect a file's VFS inode metadata vs directory entry
stat /etc/fstab

# 3. Inspect a process's open struct file state (pos, flags, mnt_id) via /proc/<PID>/fdinfo/<FD>
sudo cat /proc/1/fdinfo/0
# pos:    0
# flags:  0100002
# mnt_id: 25
# ino:    4
```

---

### Q27. You attempt to kill a rogue process as `root` using `kill -9 <PID>`, and `kill` returns exit code `0`, yet the process remains in `ps aux`. List all possible kernel reasons why a process survives `SIGKILL`.

- **Company:** Google
- **Difficulty / Role Level:** Advanced (Linux Internals / SRE Troubleshooting)
- **Attribution Category:** Publicly Reported Interview Experience (Google SRE Troubleshooting & Kernel Internals)
- **Technical Verification Source:** `signal(7)`, `kill(2)`, `ptrace(2)`, `proc(5)`

#### Interview Answer
"Although `SIGKILL` (`9`) cannot be caught, blocked, or ignored by user-space signal handlers, a process can remain in the kernel process table after `kill -9` for exactly **four kernel-level reasons**:

1. **Process is already a Zombie (`Z` / `EXIT_ZOMBIE`):** The process has already terminated execution and released its memory, waiting only for its parent process (`PPID`) to call `wait4()` to read its exit code. Sending `SIGKILL` to a dead process is a no-op.
2. **Process is in Uninterruptible Sleep (`D` / `TASK_UNINTERRUPTIBLE`):** The thread is executing inside kernel space waiting on a synchronous I/O completion or uninterruptible kernel mutex (`down()`). Signals in Linux are only processed when a thread transitions from kernel mode back to user mode (or wakes from `TASK_INTERRUPTIBLE` / `TASK_KILLABLE`). Until the hardware driver or kernel lock returns, the pending `SIGKILL` sits queued in the task's `sigpending` mask.
3. **Process is PID 1 (`init` / `systemd`) of its PID Namespace:** The Linux kernel explicitly sets the `SIGNAL_UNKILLABLE` flag on PID 1 so that `init` protects itself against unhandled signals sent from within the same PID namespace (unless `SIGKILL` originates from an ancestor PID namespace).
4. **Core Dump or `ptrace` Kernel Freeze in Progress:** If a process with a massive multi-gigabyte Resident Set Size (`RSS`) is currently writing a core dump to slow storage inside the kernel (`do_coredump()`), or is trapped in a `ptrace` stop state where the tracer is frozen in `D` state, the task remains visible in `ps` until kernel teardown finishes."

#### Detailed Explanation & Commands

```bash
# 1. Inspect the exact kernel state, flags, pending signals, and wait channel of the unkillable PID
PID=8421
grep -E "Name|State|PPid|TracerPid|SigPnd|ShdPnd" /proc/"$PID"/status
cat /proc/"$PID"/wchan
sudo cat /proc/"$PID"/stack

# Note: In SigPnd / ShdPnd bitmask, 0000000000000100 (bit 9 = 2^(9-1) = 0x100)
# proves SIGKILL is already queued in the kernel waiting for the D-state call to return!
```

---

## 13. Oracle

### Q28. What are Linux HugePages (`vm.nr_hugepages`) vs Transparent HugePages (THP), and why do enterprise databases like Oracle Database and PostgreSQL require static HugePages while disabling THP?

- **Company:** Oracle
- **Difficulty / Role Level:** Advanced (Oracle Linux Support / Senior Linux Administrator)
- **Attribution Category:** Publicly Reported Interview Experience (Glassdoor Oracle Linux & Database Systems Engineer Interview)
- **Technical Verification Source:** Linux Kernel Documentation `Documentation/admin-guide/mm/hugetlbpage.rst`, `Documentation/admin-guide/mm/transhuge.rst`, `sysctl(8)`

#### Interview Answer
"By default on x86_64 Linux, the CPU's Memory Management Unit (MMU) divides virtual memory into **4 KB pages** and caches virtual-to-physical address translations inside the CPU hardware **TLB (Translation Lookaside Buffer)**. On a database server with a 128 GB shared memory buffer (`SGA`), using 4 KB pages requires **33.5 million page table entries** per process—causing constant **TLB misses** and consuming tens of gigabytes of RAM just for duplicate page tables across hundreds of database worker processes.

**Static HugePages (`Hugetlbfs`, 2 MB or 1 GB page size):**
- Allocated explicitly at boot or via `vm.nr_hugepages` in `/etc/sysctl.d/`.
- Using **2 MB HugePages**, a 128 GB buffer requires only **65,536 pages** instead of 33.5 million, fitting inside the CPU TLB, slashing page table memory overhead by 99%, and **Static HugePages are locked in physical RAM and can never be swapped out to disk**.

**Transparent HugePages (THP) vs Static HugePages:**
- THP (`khugepaged`) attempts to dynamically promote, merge, and split 4 KB anonymous memory regions into 2 MB pages in the background at runtime. Under heavy database workloads with random memory fragmentation, THP triggers **synchronous memory compaction and direct defragmentation stalls**, causing severe multi-second latency spikes and I/O stalls. Therefore, enterprise database best practice is to **disable THP (`never`)** and pre-allocate **Static HugePages (`vm.nr_hugepages`)**."

#### Detailed Explanation & Commands

```bash
# 1. Inspect current HugePage allocation and usage in /proc/meminfo
grep -i huge /proc/meminfo
# AnonHugePages:         0 kB
# HugePages_Total:    8192
# HugePages_Free:     1024
# HugePages_Rsvd:      512
# Hugepagesize:       2048 kB

# 2. Configure 8192 static 2MB HugePages (16 GB total) and lock memory limit
echo "vm.nr_hugepages = 8192" | sudo tee /etc/sysctl.d/90-hugepages.conf
sudo sysctl --system

# 3. Check and disable Transparent HugePages (THP) at runtime and via grubby
cat /sys/kernel/mm/transparent_hugepage/enabled
echo never | sudo tee /sys/kernel/mm/transparent_hugepage/enabled
echo never | sudo tee /sys/kernel/mm/transparent_hugepage/defrag
sudo grubby --update-kernel=ALL --args="transparent_hugepage=never"
```

---

### Q29. Explain the critical `/etc/sysctl.d/` kernel parameters configured on Linux servers for Shared Memory (`kernel.shmmax`, `kernel.shmall`) and Semaphores (`kernel.sem`).

- **Company:** Oracle
- **Difficulty / Role Level:** Intermediate / Advanced (Enterprise Linux Administrator)
- **Attribution Category:** Question Inferred from Oracle Linux Role Requirements & Pre-Install Checks
- **Technical Verification Source:** `ipcs(1)`, `sysctl(8)`, `shmget(2)`, `semget(2)`

#### Interview Answer
"Enterprise workloads that rely on System V Inter-Process Communication (IPC)—such as database engines and high-performance local transaction monitors—require explicit kernel tuning of shared memory segments and semaphore arrays via `/etc/sysctl.d/`:

1. **`kernel.shmmax`:** The maximum size (in **bytes**) of a **single** System V shared memory segment that a process can request via `shmget()`.
2. **`kernel.shmall`:** The maximum total amount of System V shared memory (measured in **4 KB memory pages**, not bytes!) that can be allocated **system-wide** across all segments combined (`shmall >= sum_of_all_shm_bytes / PAGE_SIZE`, where `getconf PAGE_SIZE` is `4096`).
3. **`kernel.shmmni`:** The maximum number of distinct shared memory segment identifiers system-wide (typically `4096`).
4. **`kernel.sem`:** Contains 4 space-separated integer values (`SEMMSL SEMMNS SEMOPM SEMMNI`):
   - `SEMMSL`: Max semaphores per semaphore set (e.g., `250`).
   - `SEMMNS`: Max semaphores system-wide across all sets (e.g., `32000`).
   - `SEMOPM`: Max operations allowed in a single `semop()` system call (e.g., `100`).
   - `SEMMNI`: Max number of semaphore set identifiers system-wide (e.g., `128`).

We inspect active IPC allocations using `ipcs -m` (shared memory) and `ipcs -s` (semaphores), and clean up orphaned IPC segments using `ipcrm`."

#### Detailed Explanation & Commands

```bash
# 1. Verify current hardware page size (4096 bytes on x86_64)
getconf PAGE_SIZE

# 2. Configure System V IPC shared memory and semaphores persistently
sudo tee /etc/sysctl.d/95-sysv-ipc.conf > /dev/null << 'EOF'
kernel.shmmax = 34359738368
kernel.shmall = 8388608
kernel.shmmni = 4096
kernel.sem = 250 32000 100 128
EOF

sudo sysctl --system

# 3. Inspect active System V IPC shared memory segments, semaphores, and limits
ipcs -m -s
ipcs -l
```

---

## 14. Red Hat

### Q30. A service works when started manually as root from the command line, or when `setenforce 0` is run, but fails under `systemctl start` when SELinux is in `Enforcing` mode. Walk through your exact troubleshooting methodology without leaving SELinux disabled.

- **Company:** Red Hat
- **Difficulty / Role Level:** Advanced / Practical Scenario (Technical Support Engineer / RHCE Consultant)
- **Attribution Category:** Publicly Reported Interview Experience (Glassdoor Red Hat Technical Support Engineer Interview)
- **Technical Verification Source:** `ausearch(8)`, `semanage-fcontext(8)`, `restorecon(8)`, `getsebool(8)`, `setsebool(8)`, RHEL 9 *Using SELinux*

#### Interview Answer
"At Red Hat, setting SELinux to `Permissive` or `Disabled` in production is never an acceptable fix. When a service works when launched directly from an interactive shell (where it runs in the `unconfined_t` domain) but fails when launched by `systemd` (where `init_t` transitions it into a confined domain like `httpd_t` or `mysqld_t`), it is an SELinux policy violation.

My 4-step diagnostic and remediation workflow is:
1. **Query the Audit Daemon (`auditd`) for recent `AVC` (Access Vector Cache) denials:**
   Run `ausearch -m AVC,USER_AVC -ts recent` (or `journalctl -t setroubleshoot`). Inspect the `scontext=` (source process domain), `tcontext=` (target object context), `tclass=` (target object class, e.g., `file` or `dir`), and the denied operation (`getattr`, `read`, `write`, `open`).
2. **Check if an SELinux Boolean already covers the use case:**
   List domain booleans with `semanage boolean -l | grep <service>` and enable the required boolean persistently across reboots using **`setsebool -P <boolean_name> on`**.
3. **Check if the file or custom directory has the wrong SELinux File Context (`tcontext`):**
   Compare the custom directory's label (`ls -dZ /custom/data`) against the standard directory's label (`ls -dZ /var/lib/<service>`). Register a permanent file-context mapping in the SELinux policy database with **`semanage fcontext -a -t <expected_type_t> '/custom/data(/.*)?'`** and apply it to disk with **`restorecon -Rv /custom/data`** (never use `chcon` alone in production because `chcon` changes are wiped out by a filesystem relabel).
4. **Re-test in `Enforcing` mode (`setenforce 1`)** and verify zero new `AVC` records appear."

#### Detailed Explanation & Commands

```bash
# 1. Search recent SELinux Access Vector Cache (AVC) denials in /var/log/audit/audit.log
sudo ausearch -m AVC,USER_AVC -ts recent
# type=AVC msg=audit(1732795000.12:412): avc:  denied  { read } for  pid=3120 comm="httpd"
# name="index.html" dev="dm-0" ino=6714201 scontext=system_u:system_r:httpd_t:s0
# tcontext=unconfined_u:object_r:default_t:s0 tclass=file permissive=0

# 2. Compare the mislabeled custom path against the reference standard path
ls -dZ /var/www/html /custom/webapp
# system_u:object_r:httpd_sys_content_t:s0 /var/www/html
# unconfined_u:object_r:default_t:s0       /custom/webapp

# 3. Persistently register the correct SELinux type in policy and apply labels on disk
sudo semanage fcontext -a -t httpd_sys_content_t '/custom/webapp(/.*)?'
sudo restorecon -Rv /custom/webapp

# 4. Check and persistently toggle an SELinux boolean if required
getsebool -a | grep httpd_read_user_content
sudo setsebool -P httpd_read_user_content on
```

---

### Q31. Explain how `dracut` and `initramfs` work on RHEL. When and how do you rebuild the `initramfs` image if a server fails to boot after a storage controller driver change or LVM root volume rename?

- **Company:** Red Hat
- **Difficulty / Role Level:** Advanced (Technical Support Engineer - Kernel/Boot)
- **Attribution Category:** Publicly Reported Interview Experience (Red Hat TSE Boot & Storage Troubleshooting Round)
- **Technical Verification Source:** `dracut(8)`, `lsinitrd(1)`, Red Hat Enterprise Linux 9 *Managing, Monitoring, and Updating the Kernel*

#### Interview Answer
"On RHEL, the kernel (`vmlinuz`) is compiled modularly to keep its memory footprint small; drivers for LVM (`dm-mod`), software RAID (`mdraid`), LUKS encryption, NVMe/SCSI controllers, and root filesystems (`xfs`, `ext4`) are compiled as Loadable Kernel Modules (`.ko.xz`) rather than baked into `vmlinuz`.

Wait: if those drivers reside inside `/lib/modules/<kernel-version>/` on the root filesystem, how can the kernel mount the root filesystem before it can read `/lib/modules/`? That chicken-and-egg problem is solved by **`initramfs`** (`/boot/initramfs-<version>.img`), a compressed `cpio` archive generated by **`dracut`**. By default on RHEL, `dracut` builds a **host-only** image (`hostonly=yes`), packing only the specific kernel modules, `udev` rules, `/etc/lvm/lvm.conf`, and `/etc/fstab` needed for the hardware present at the time the image was built.

If you migrate a disk to a new storage controller (e.g., SCSI to VirtIO/NVMe) or modify early-boot LVM/modprobe configs, the existing host-only `initramfs` may lack the new driver and drop into a `dracut:/#` emergency shell (`Warning: /dev/mapper/rhel-root does not exist`).

To recover:
1. Select the **`0-rescue`** GRUB entry at boot (which uses a generic, non-host-only `initramfs` containing all hardware drivers), or boot from an ISO into Rescue Mode and `chroot /mnt/sysimage`.
2. Inspect the contents of an `initramfs` image using `lsinitrd /boot/initramfs-$(uname -r).img`.
3. Rebuild `initramfs` for the currently running kernel with `dracut -f -v` (or for a specific kernel version with `dracut -f /boot/initramfs-<ver>.img <ver>`, or include all drivers with `dracut -f --no-hostonly`)."

#### Detailed Explanation & Commands

```bash
# 1. Inspect kernel modules and files packed inside the current initramfs
sudo lsinitrd /boot/initramfs-"$(uname -r)".img | grep -E "lvm|xfs|nvme|virtio"

# 2. Back up the current initramfs image before regenerating
sudo cp /boot/initramfs-"$(uname -r)".img /boot/initramfs-"$(uname -r)".img.bak

# 3. Rebuild initramfs for the running kernel
sudo dracut -f -v

# 4. Rebuild initramfs for a specific installed kernel version (e.g., inside chroot)
sudo dracut -f /boot/initramfs-5.14.0-427.el9.x86_64.img 5.14.0-427.el9.x86_64
```

---

### Q32. What is the difference between overriding a `systemd` unit via a drop-in snippet (`systemctl edit <unit>`) versus replacing it (`systemctl edit --full <unit>`) vs masking it (`systemctl mask <unit>`)?

- **Company:** Red Hat
- **Difficulty / Role Level:** Intermediate (RHCSA / RHCE / Linux Consultant)
- **Attribution Category:** Commonly Repeated Technical Question (Red Hat Consulting & Support Track)
- **Technical Verification Source:** `systemctl(1)`, `systemd.unit(5)`

#### Interview Answer
"`systemd` searches for unit files across three directories in strict precedence order (highest to lowest):
1. `/etc/systemd/system/` (Local administrator overrides — highest priority)
2. `/run/systemd/system/` (Runtime ephemeral units)
3. `/usr/lib/systemd/system/` (Vendor package defaults — overwritten by `dnf`/`apt` updates)

Because editing `/usr/lib/systemd/system/<unit>.service` directly causes changes to be silently wiped on the next RPM/DEB upgrade, `systemd` provides three safe mechanisms:
- **Drop-in Override (`systemctl edit <unit>.service`):** Creates `/etc/systemd/system/<unit>.service.d/override.conf`. This **merges** your specific changed directives (`RestartSec=`, `LimitNOFILE=`, `Environment=`) on top of the vendor unit file in `/usr/lib/systemd/system/`. That way, future package updates to the base unit file are still inherited while your custom settings persist. (Note: list-based directives like `ExecStart=` must first be cleared with an empty `ExecStart=` line before redefining).
- **Full Replacement (`systemctl edit --full <unit>.service`):** Copies the entire unit file to `/etc/systemd/system/<unit>.service`, completely shadowing `/usr/lib/systemd/system/<unit>.service`. Vendor updates to the unit file are ignored until the `/etc` copy is deleted (`systemctl revert <unit>`).
- **Masking (`systemctl mask <unit>.service`):** Creates a symlink `/etc/systemd/system/<unit>.service -> /dev/null`, making it impossible for the service to be started manually, by socket/bus activation, or as a dependency of another unit (unlike `systemctl disable`, which only removes boot target symlinks)."

#### Detailed Explanation & Commands

```bash
# 1. Create a drop-in override that changes ExecStart options cleanly
sudo mkdir -p /etc/systemd/system/crond.service.d
sudo tee /etc/systemd/system/crond.service.d/override.conf > /dev/null << 'EOF'
[Service]
# Clear vendor ExecStart list first, then define custom ExecStart
ExecStart=
ExecStart=/usr/sbin/crond -n -s
EOF

sudo systemctl daemon-reload

# 2. View the merged effective unit configuration and its source files
systemctl cat crond.service
systemd-delta --type=extended,overridden

# 3. Revert all local overrides back to vendor defaults
sudo systemctl revert crond.service
```

---

## 15. Dell Technologies

### Q33. Compare `MBR` (`dos`) and `GPT` partitioning schemes. Why is GPT mandatory for disks larger than 2 TiB, and how does GPT protect against partition table corruption?

- **Company:** Dell Technologies
- **Difficulty / Role Level:** Intermediate (Enterprise Server & Storage Linux Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (Dell Technologies Enterprise Linux & Storage Support Interview)
- **Technical Verification Source:** `parted(8)`, `fdisk(8)`, `gdisk(8)`, UEFI Specification (GUID Partition Table)

#### Interview Answer
"**MBR (Master Boot Record / `msdos` label)** stores the bootloader code and the entire partition table inside the very first 512-byte sector (**LBA 0**) of the disk:
- It supports a maximum of **4 Primary Partitions** (or 3 Primary + 1 Extended Partition subdivided into Logical Partitions).
- Because MBR uses **32-bit values** to address Logical Block Addresses (LBAs) with a standard 512-byte sector size, the maximum addressable disk size is $2^{32} \times 512\text{ bytes} = \mathbf{2\text{ TiB}}$. Any capacity beyond 2 TiB cannot be addressed by MBR.
- MBR stores **only a single copy** of the partition table at LBA 0 with no checksum verification—if sector 0 is overwritten or corrupted, the entire partition layout is lost.

**GPT (GUID Partition Table)**, part of the UEFI standard, overcomes every MBR limitation:
- It uses **64-bit LBA addressing**, supporting disk capacities up to **8 ZiB** ($2^{64} \times 512\text{ bytes}$).
- It supports **128 Primary Partitions** by default in Linux without needing Extended or Logical partitions.
- **Fault Tolerance & Corruption Protection:** GPT maintains a **Protective MBR** at LBA 0 (to stop legacy MBR tools from thinking the disk is unpartitioned), a **Primary GPT Header and Partition Entry Array** at the start of the disk (LBA 1–33), and a **Backup (Secondary) GPT Header and Partition Array at the very end of the disk**, protected by **CRC32 checksums**. If the primary GPT header is corrupted, tools like `gdisk` automatically detect the CRC32 mismatch and restore the partition table from the backup header at the end of the disk."

#### Detailed Explanation & Commands

```bash
# 1. Inspect disk partition table type (gpt vs dos/mbr) and layout
lsblk -o NAME,SIZE,PTTYPE,PARTTYPE,FSTYPE,MOUNTPOINT
sudo parted -l

# 2. Create a GPT partition table and a 10 GiB partition non-interactively using parted
sudo parted -s /dev/sdb mklabel gpt
sudo parted -s -a optimal /dev/sdb mkpart primary xfs 1MiB 10GiB

# 3. Inform the kernel of partition table changes without rebooting
sudo partprobe /dev/sdb
```

---

### Q34. Explain Linux Block I/O Schedulers (`none`, `mq-deadline`, `bfq`, `kyber`) in the Multi-Queue Block Layer (`blk-mq`) and how you select the optimal scheduler for NVMe SSDs vs spinning SAS HDDs.

- **Company:** Dell Technologies
- **Difficulty / Role Level:** Advanced (Storage & Performance Linux Engineer)
- **Attribution Category:** Question Inferred from Dell Server/Storage Linux Engineering Role Requirements
- **Technical Verification Source:** Linux Kernel Documentation `Documentation/block/blk-mq.rst`, RHEL 9 *Monitoring and Managing System Status and Performance*

#### Interview Answer
"Modern Linux kernels use the **Multi-Queue Block Layer (`blk-mq`)**, which maps submission queues per CPU core to multiple hardware dispatch queues on modern storage controllers, eliminating the single global lock bottleneck of legacy block layers.

The four primary `blk-mq` I/O schedulers exposed in `/sys/block/<device>/queue/scheduler` are:
1. **`none` (No-op for `blk-mq`):** Performs minimal request coalescing and submits I/O directly to the hardware queues in FIFO order without software reordering overhead. **Optimal for NVMe SSDs** and high-end hardware RAID controllers with large NVRAM caches, where the drive controller handles queue parallelism in hardware and has zero mechanical seek time.
2. **`mq-deadline`:** Enforces strict latency deadlines on read and write requests (defaulting to 500 ms for reads, 5000 ms for writes) so write bursts cannot starve read requests, while sorting requests by sector LBA. **Optimal for enterprise SAS/SATA spinning HDDs and database workloads on SAN/SCSI disks**.
3. **`kyber`:** A lightweight, low-overhead latency-oriented scheduler that dynamically tunes hardware queue token depths to meet target read and synchronous write latencies. **Optimal for fast multi-queue SSDs under mixed read/write latency SLAs**.
4. **`bfq` (Budget Fair Queueing):** Prioritizes proportional bandwidth fairness and low latency for interactive applications at higher CPU overhead. **Optimal for desktop Linux or slow single-queue rotational storage**."

#### Detailed Explanation & Commands

```bash
# 1. Check active I/O scheduler for each block device (active scheduler is in [brackets])
head -n 1 /sys/block/sd*/queue/scheduler /sys/block/nvme*/queue/scheduler 2>/dev/null
# ==> /sys/block/sda/queue/scheduler <==
# [mq-deadline] kyber bfq none

# 2. Switch scheduler on the fly for /dev/sda
echo mq-deadline | sudo tee /sys/block/sda/queue/scheduler

# 3. Make I/O scheduler selection persistent across reboots using udev rules
sudo tee /etc/udev/rules.d/60-ioschedulers.rules > /dev/null << 'EOF'
# Use 'none' for NVMe SSDs
ACTION=="add|change", KERNEL=="nvme[0-9]*n[0-9]*", ATTR{queue/scheduler}="none"
# Use 'mq-deadline' for rotational HDDs
ACTION=="add|change", KERNEL=="sd[a-z]", ATTR{queue/rotational}=="1", ATTR{queue/scheduler}="mq-deadline"
EOF

sudo udevadm control --reload-rules && sudo udevadm trigger
```

---

## 16. HP (Hewlett Packard / HPE)

### Q35. How do you audit hardware inventory, DMI/SMBIOS system serial numbers, PCI devices, CPU topology, and kernel hardware error logs (`dmesg` / `mce`) from the Linux CLI without opening the server chassis?

- **Company:** HP (Hewlett Packard / HPE)
- **Difficulty / Role Level:** Intermediate (Mission Critical Linux Server Support Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (HPE Pointnext & Enterprise Linux Support Interview)
- **Technical Verification Source:** `dmidecode(8)`, `lscpu(1)`, `lspci(8)`, `lshw(1)`, `dmesg(1)`

#### Interview Answer
"In data center environments, Linux exposes hardware topology directly from the kernel's SMBIOS/DMI tables, `/proc`, and `/sys` (`sysfs`):

1. **System Chassis, Serial Number, BIOS & RAM DIMM Slots (`dmidecode`):**
   - `dmidecode -t system` (or `/sys/class/dmi/id/product_serial`) displays server manufacturer, model (e.g., ProLiant DL380 Gen11), and hardware serial number.
   - `dmidecode -t memory` lists every physical DIMM slot on the motherboard, populated vs empty slots, DDR speed, ECC status, and DIMM part/serial numbers.
   - `dmidecode -t bios` displays UEFI/BIOS firmware version and release date.
2. **CPU Topology & NUMA Architecture (`lscpu`):**
   - `lscpu` and `/proc/cpuinfo` show physical sockets, cores per socket, threads per core, CPU caches (L1/L2/L3), and NUMA node memory distribution (`numactl --hardware`).
3. **PCIe Bus & Storage Controllers (`lspci` & `lsscsi`):**
   - `lspci -nnk` lists all PCIe devices, hardware Vendor:Device hex IDs, and the exact active Linux kernel driver (`Kernel driver in use:`).
4. **Hardware Faults & Machine Check Exceptions (`dmesg`):**
   - `dmesg -T -l crit,alert,emerg,err` or `journalctl -k -p err` reveals ECC memory errors (`EDAC`), CPU Machine Check Exceptions (`mce`), and SCSI/NVMe link resets."

#### Detailed Explanation & Commands

```bash
# 1. Read Server Model, Serial Number, and BIOS firmware version
sudo dmidecode -t system
sudo dmidecode -t bios

# 2. Audit physical RAM DIMM slots (size, speed, locator slot, serial number)
sudo dmidecode -t memory | grep -E "Size:|Locator:|Speed:|Part Number:|Serial Number:"

# 3. Inspect CPU sockets, cores, threads, and NUMA nodes
lscpu

# 4. List PCIe hardware controllers and bound kernel modules
lspci -nnk

# 5. Check kernel ring buffer for hardware / ECC / storage errors
sudo dmesg -T --level=emerg,alert,crit,err
```

---

### Q36. Explain how `kdump` and `kexec` work in Linux when a Kernel Panic occurs, and how you verify that a server is properly configured to capture a `vmcore` crash dump.

- **Company:** HP (Hewlett Packard / HPE)
- **Difficulty / Role Level:** Advanced (L3 Mission Critical Linux Escalation Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (HPE L3 Linux Support Interview)
- **Technical Verification Source:** `kdump.conf(5)`, `kexec(8)`, `crash(8)`, RHEL 9 *Managing, Monitoring, and Updating the Kernel*

#### Interview Answer
"When the Linux kernel encounters an unrecoverable fatal error in kernel space (such as a NULL pointer dereference in a driver, hardware NMI watchdog timeout, or hung task panic with `kernel.hung_task_panic=1`), it triggers a **Kernel Panic**. Because the running kernel's data structures can no longer be trusted to write safely to disk, standard filesystem drivers cannot write a crash dump directly.

**`kdump` (powered by `kexec`)** solves this by reserving a dedicated, isolated region of physical RAM at boot time via the **`crashkernel=`** GRUB2 kernel parameter (e.g., `crashkernel=256M` or `crashkernel=1G-4G:192M,4G-64G:256M,64G-:512M`). When the primary kernel boots, `kdump.service` pre-loads a secondary minimal **capture kernel** (`initramfs-...kdump.img`) into that reserved RAM region.

If the primary kernel panics:
1. **`kexec`** boots directly into the pre-loaded capture kernel in reserved RAM **without running system BIOS/UEFI POST**, preserving the exact contents of main physical RAM untouched.
2. The capture kernel exposes the panicked kernel's frozen memory image via `/proc/vmcore`.
3. `makedumpfile` filters out unnecessary pages (such as zero pages, free pages, and user-space page cache, governed by `core_collector makedumpfile -l --message-level 7 -d 31` in `/etc/kdump.conf`), compresses the kernel memory dump, saves it to **`/var/crash/<timestamp>/vmcore`** alongside `vmcore-dmesg.txt`, and reboots the server cleanly."

#### Detailed Explanation & Commands

```bash
# 1. Verify crashkernel memory reservation is active in the running kernel
cat /proc/cmdline | grep crashkernel
cat /sys/kernel/kexec_crash_size
# 268435456 (256 MB reserved)

# 2. Check kdump configuration and service status
grep -vE "^#|^$" /etc/kdump.conf
systemctl status kdump.service

# 3. NOTE: In a disposable test VM ONLY, a test crash dump can be triggered via SysRq:
# echo 1 > /proc/sys/kernel/sysrq && echo c > /proc/sysrq-trigger
# After reboot, verify /var/crash/<date>/vmcore and vmcore-dmesg.txt
ls -lh /var/crash/
```

---

## 17. LTIMindtree

### Q37. How do you create an LVM Snapshot of a live production Logical Volume before a risky application patch, and how do you merge (roll back) the snapshot if the patch fails?

- **Company:** LTIMindtree
- **Difficulty / Role Level:** Intermediate / Advanced (Enterprise Infrastructure & Core Linux Engineering)
- **Attribution Category:** Publicly Reported Interview Experience (LTIMindtree L2/L3 Linux Admin Interview)
- **Technical Verification Source:** `lvcreate(8)`, `lvconvert(8)`, `lvs(8)`, RHEL 9 *Configuring and Managing Logical Volumes*

#### Interview Answer
"An **LVM Snapshot** uses **Copy-on-Write (CoW)** at the block extent level to freeze a point-in-time view of an origin Logical Volume while consuming only a fraction of its size in free Volume Group space.

When you create a snapshot (`lvcreate -s -n lv_app_snap -L 5G /dev/vg_data/lv_app`), the snapshot initially holds zero data blocks. Whenever a block on the origin volume (`lv_app`) is about to be modified, LVM first copies the **original, unmodified block** into the snapshot volume's CoW exception table before writing the new data to the origin volume.
- **Critical operational rule:** You must monitor the snapshot's **`Data%` (`Snap%`)** column in `lvs`. If modifications on the origin exceed the snapshot's CoW size (`100%` full), the snapshot becomes **invalid (`I` attribute in `lvs`)** and is permanently dropped by Device Mapper.

If the patch succeeds, we delete the snapshot with `lvremove /dev/vg_data/lv_app_snap`.
If the patch fails and we need to **roll back** the origin volume to the exact pre-patch state:
1. Stop the application and unmount the origin filesystem (`umount /app`).
2. Run **`lvconvert --merge /dev/vg_data/lv_app_snap`**, which copies the original CoW blocks back onto `lv_app` and automatically removes the snapshot LV once the merge reaches 100%.
3. Remount `/app` (`mount /app`). (If the origin is `/` and cannot be unmounted online, `lvconvert --merge` schedules the rollback to execute automatically inside `initramfs` on the next reboot)."

#### Detailed Explanation & Commands

```bash
# 1. Verify free extents in the Volume Group before creating the snapshot
vgs vg_data

# 2. Create a 5 GiB Copy-on-Write LVM Snapshot of /dev/vg_data/lv_app
sudo lvcreate -s -n lv_app_snap -L 5G /dev/vg_data/lv_app

# 3. Monitor CoW usage (Data%) of the snapshot during the maintenance window
sudo lvs /dev/vg_data/lv_app_snap
# LV          VG      Attr       LSize Pool Origin Data%
# lv_app_snap vg_data swi-a-s--- 5.00g      lv_app 12.45

# 4. Scenario A: Patch succeeded -> Delete the snapshot to free CoW overhead
sudo lvremove -y /dev/vg_data/lv_app_snap

# 5. Scenario B: Patch failed -> Roll back (merge) snapshot into the origin LV
sudo umount /app
sudo lvconvert --merge /dev/vg_data/lv_app_snap
sudo mount /app
```

---

### Q38. Explain how `find` combined with `-exec ... {} \;` vs `-exec ... {} +` vs `xargs -0` works. Why is `find ... -print0 | xargs -0` safer than plain `xargs`?

- **Company:** LTIMindtree
- **Difficulty / Role Level:** Intermediate (Linux System Administration & Scripting)
- **Attribution Category:** Commonly Repeated Technical Question (LTIMindtree Technical Interview)
- **Technical Verification Source:** `find(1)`, `xargs(1)`

#### Interview Answer
"When processing thousands of files matched by `find`, the execution syntax affects both **performance (fork/exec overhead)** and **safety against whitespace or special characters in filenames**:

1. **`find /path -type f -exec chmod 0640 {} \;` (One process per file):**
   Spawns a brand-new `fork()` + `execve()` child process (`chmod`) for **every single matched file**. If 50,000 files match, it spawns 50,000 separate processes, which is slow and CPU-intensive.
2. **`find /path -type f -exec chmod 0640 {} +` (Batched arguments, POSIX native):**
   Collects as many matched file paths as fit within the kernel's `ARG_MAX` command-line buffer and passes them all to a **single invocation** of `chmod` (just like `xargs`), minimizing `fork()`/`execve()` overhead while safely handling filenames containing spaces or newlines without needing an external pipe.
3. **`find /path -type f -print0 | xargs -0 -P 4 gzip` (Null-delimited parallel pipeline):**
   Plain `find | xargs` splits input on spaces, tabs, and newlines—meaning a filename like `annual report.log` is split into two broken arguments (`annual` and `report.log`), or worse, a maliciously crafted filename like `foo /etc/passwd` could trigger unintended file manipulation. Using **`-print0`** in `find` and **`-0`** in `xargs` separates filenames with the **ASCII `NUL` (`\0`) byte** (the only byte alongside `/` forbidden in Linux filenames), guaranteeing 100% safe handling of spaces, quotes, and newlines, while also unlocking `xargs -P <N>` for multi-core parallel execution."

#### Detailed Explanation & Commands

```bash
# 1. Fast, safe POSIX batch execution directly inside find (recommended for chmod/chown/rm)
find /var/log/archive -type f -mtime +30 -exec chmod 0640 {} +

# 2. Safe NUL-delimited pipeline with 4 parallel worker processes for CPU-heavy compression
find /var/log/archive -type f -name "*.log" -mtime +7 -print0 | xargs -0 -r -P 4 gzip
```

---

## 18. Mindtree (Legacy / LTIMindtree Specialist Track)

### Q39. Explain the difference between a Login Shell and a Non-Login Interactive Shell in Bash, and the exact execution order of `/etc/profile`, `~/.bash_profile`, `~/.bashrc`, and `/etc/bashrc`.

- **Company:** Mindtree (Legacy / LTIMindtree Specialist Track)
- **Difficulty / Role Level:** Fresher / Intermediate (Linux Operations Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (Mindtree Campus & Lateral Linux Admin Interviews)
- **Technical Verification Source:** `bash(1)` (`INVOCATION` section)

#### Interview Answer
"How `bash` reads its startup configuration files depends entirely on whether it is invoked as a **Login Shell** (identified by a leading hyphen `-bash` in `echo $0`, such as logging in at a virtual console `tty`, `su - user`, or `bash --login`) versus an **Interactive Non-Login Shell** (such as running `bash` or `su user` inside an existing session, or opening a new terminal tab in a desktop session):

1. **Login Shell Startup Order:**
   - First, reads and executes **`/etc/profile`** (global environment variables, `PATH`, `umask`, and all scripts inside **`/etc/profile.d/*.sh`**).
   - Second, searches the user's home directory in strict order for the **first file that exists and is readable** among:
     1. **`~/.bash_profile`**
     2. **`~/.bash_login`**
     3. **`~/.profile`**
     *(Crucial detail: Once Bash finds `~/.bash_profile`, it **stops searching** and ignores `~/.bash_login` and `~/.profile`! By convention, `~/.bash_profile` explicitly sources `~/.bashrc` so aliases and functions are available in login shells too).*
   - On exit, a login shell executes **`~/.bash_logout`**.

2. **Interactive Non-Login Shell Startup Order:**
   - Skips `/etc/profile` and `~/.bash_profile` completely.
   - Reads and executes **`~/.bashrc`**, which in turn sources **`/etc/bashrc`** (on RHEL) or **`/etc/bash.bashrc`** (on Ubuntu/Debian) to load shell aliases, prompt `PS1`, and shell functions."

#### Detailed Explanation & Commands

```bash
# 1. Check whether your current shell is a Login Shell ('-bash' vs 'bash', or login_shell shopt)
echo "$0"
shopt login_shell
# login_shell     on

# 2. Inspect standard startup chain on RHEL / Ubuntu
ls -la /etc/profile /etc/profile.d/ ~/.bash_profile ~/.bashrc
```

---

### Q40. How does `umask` work in Linux, why do newly created files never receive execute (`x`) permissions by default from `umask 0022`, and how do you calculate effective permissions?

- **Company:** Mindtree (Legacy / LTIMindtree Specialist Track)
- **Difficulty / Role Level:** Fresher / Intermediate (Linux System Administrator)
- **Attribution Category:** Commonly Repeated Technical Question (Mindtree Technical Round 1)
- **Technical Verification Source:** `umask(2)`, `open(2)`, `bash(1)`

#### Interview Answer
"The **User File-Creation Mode Mask (`umask`)** is a 4-digit octal bitmask inherited by processes that **clears (masks out)** permission bits when a new file or directory is created via `open(..., O_CREAT, mode)` or `mkdir(..., mode)`.

The operating system starts from two different **base creation modes**:
- **Directories:** Base mode is **`0777` (`rwxrwxrwx`)** because directories require the execute (`x`) bit to allow users to `cd` into them and traverse inodes inside.
- **Regular Files:** Base mode requested by standard utilities (`touch`, compilers, text editors, redirection `>`) is **`0666` (`rw-rw-rw-`)**—the execute bit (`x`) is intentionally omitted at creation time as a fundamental security safeguard so arbitrary data or text files cannot be executed as programs unless explicitly granted via `chmod +x`.

The exact bitwise formula is **`Effective Mode = Base Mode & (~umask)`** (for simple masks like `0022` or `0027`, simple digit subtraction works on directories, and on files after ignoring execute bits):
- With **`umask 0022`**:
  - New Directory: `0777 & ~0022` = **`0755` (`drwxr-xr-x`)**
  - New File: `0666 & ~0022` = **`0644` (`-rw-r--r--`)**
- With hardened **`umask 0027`**:
  - New Directory: `0777 & ~0027` = **`0750` (`drwxr-x---`)**
  - New File: `0666 & ~0027` = **`0640` (`-rw-r-----`)**"

#### Detailed Explanation & Commands

```bash
# 1. View current umask in octal and symbolic (permitted bits) notation
umask
# 0022
umask -S
# u=rwx,g=rx,o=rx

# 2. Test file and directory creation under a hardened umask 0027
(
  umask 0027
  touch /tmp/umask_test_file
  mkdir /tmp/umask_test_dir
  ls -ld /tmp/umask_test_file /tmp/umask_test_dir
  rm -rf /tmp/umask_test_file /tmp/umask_test_dir
)
# -rw-r----- 1 root root    0 Nov 28 12:00 /tmp/umask_test_file
# drwxr-x--- 2 root root 4096 Nov 28 12:00 /tmp/umask_test_dir
```

---

## 19. UST

### Q41. Explain how CPU scheduling priority works in Linux: what is the relationship between `PR` (Priority) and `NI` (Nice value) in `top`, and how do you use `nice`, `renice`, and `ionice`?

- **Company:** UST
- **Difficulty / Role Level:** Intermediate (Platform Engineering & Enterprise Linux Operations)
- **Attribution Category:** Publicly Reported Interview Experience (UST Linux Administrator Interview)
- **Technical Verification Source:** `nice(1)`, `renice(1)`, `ionice(1)`, `sched(7)`

#### Interview Answer
"The Linux kernel implements 140 internal priority levels divided into two scheduling classes:
1. **Real-Time Priorities (`0` to `99`):** Used by deterministic `SCHED_FIFO` and `SCHED_RR` kernel/multimedia threads (displayed as negative `PR` or `rt` in `top`).
2. **Normal / Completely Fair Scheduler (`SCHED_OTHER` / `CFS`, priorities `100` to `139`):** Used by all standard user-space processes.

For standard `CFS` processes, user space controls CPU scheduling weight via the **Nice value (`NI`)**, which ranges from **`-20` (highest CPU priority / least 'nice' to others)** to **`+19` (lowest CPU priority / nicest to others)**, with a default of **`0`**.
- In `top`, the relationship for normal processes is simply **`PR = 20 + NI`** (so `NI = -20` maps to `PR = 0`, `NI = 0` maps to `PR = 20`, and `NI = +19` maps to `PR = 39`; inside the kernel this maps to `120 + NI`).
- Any regular user can **lower** their own process's priority (increase `NI` from `0` to `+19`), but **only `root`** (or a process with `CAP_SYS_NICE`) can **raise** priority (assign negative `NI` values `-1` to `-20`).
- When launching a heavy backup or compression job in production, we combine **`nice -n 19`** (lowest CPU scheduling weight) with **`ionice -c 3`** (Idle disk I/O scheduling class, so the job only performs disk I/O when no other process requests disk access)."

#### Detailed Explanation & Commands

```bash
# 1. Launch a heavy backup compression job with lowest CPU priority (+19) and Idle I/O priority (-c 3)
nice -n 19 ionice -c 3 tar -czf /var/backups/logs.tar.gz /var/log

# 2. Reprioritize an already-running process (PID 4510) to Nice +15 and Best-Effort low I/O priority
sudo renice -n 15 -p 4510
sudo ionice -c 2 -n 7 -p 4510

# 3. Verify PR and NI columns for PID 4510
ps -o pid,pri,ni,cls,comm -p 4510
```

---

### Q42. How do you write a defensive, production-grade Bash automation script? Explain `set -euo pipefail`, `trap` cleanup handlers, `mktemp`, and structured logging with `logger`.

- **Company:** UST
- **Difficulty / Role Level:** Intermediate / Advanced (Linux Platform & Automation Engineer)
- **Attribution Category:** Question Inferred from UST Platform Engineering Role Requirements
- **Technical Verification Source:** `bash(1)`, `mktemp(1)`, `logger(1)`

#### Interview Answer
"By default, Bash continues executing subsequent commands even after a command fails, silently treats misspelled variables as empty strings (which can turn `rm -rf "$BUILD_DIR/"*` into `rm -rf /*` if `BUILD_DIR` is unset and root `/` is implied!), and reports the exit code of a pipeline as only the exit code of the **last** command in the pipe.

To make a Bash script safe for production, I enforce four defensive engineering patterns at the top of the script:
1. **Strict Mode (`set -euo pipefail`):**
   - `-e` (`errexit`): Exit immediately if any untested command returns a non-zero exit status.
   - `-u` (`nounset`): Treat unset/uninitialized variables as a fatal error and exit immediately.
   - `-o pipefail`: Return the exit code of the **rightmost command in a pipeline that failed with a non-zero status** (instead of masking failures behind `| tee` or `| awk`).
2. **`trap` Signal & Exit Handlers (`trap cleanup EXIT INT TERM`):** Guarantees that temporary files and locks are always cleaned up whether the script finishes normally or aborts early due to an error or `SIGINT`/`SIGTERM`.
3. **Atomic Temporary Files (`mktemp -d`):** Prevents predictable `/tmp` filename collisions and symlink race attacks.
4. **Syslog / Journal Integration (`logger -t <tag> -p local0.err`):** Sends structured operational events directly into `systemd-journald` and `rsyslog`."

#### Detailed Explanation & Commands

```bash
#!/usr/bin/env bash
set -euo pipefail
IFS=$'\n\t'

readonly SCRIPT_NAME="$(basename "$0")"
readonly WORK_DIR="$(mktemp -d /tmp/maint.XXXXXX)"

log_info() {
    logger -t "$SCRIPT_NAME" -p user.info "$*"
    printf '[%s] [INFO] %s\n' "$(date -Iseconds)" "$*"
}

log_err() {
    logger -t "$SCRIPT_NAME" -p user.err "$*"
    printf '[%s] [ERROR] %s\n' "$(date -Iseconds)" "$*" >&2
}

cleanup() {
    local exit_code=$?
    rm -rf "$WORK_DIR"
    if [[ $exit_code -ne 0 ]]; then
        log_err "Script aborted with exit code $exit_code"
    fi
}
trap cleanup EXIT INT TERM

log_info "Using isolated scratch directory: $WORK_DIR"
```

---

## 20. EY (Ernst & Young)

### Q43. How does the Linux Kernel Auditing System (`auditd`) work, and how do you configure persistent audit rules to track every read/write modification to `/etc/passwd`, `/etc/shadow`, and `/etc/sudoers`?

- **Company:** EY (Ernst & Young)
- **Difficulty / Role Level:** Advanced (Enterprise Technology Risk, Security & Linux Compliance Engineer)
- **Attribution Category:** Question Inferred from EY Linux Security & Compliance Engineering Requirements
- **Technical Verification Source:** `auditd(8)`, `auditctl(8)`, `audit.rules(7)`, `ausearch(8)`, `aureport(8)`

#### Interview Answer
"Unlike `rsyslog` or file timestamp checks, the **Linux Auditing System (`auditd`)** hooks directly into the **Linux kernel system-call execution path**. Whenever a user or daemon invokes a monitored system call (`openat`, `unlink`, `chmod`, `chown`, `execve`), the kernel captures the event and records both the **Effective UID (`uid`)** and the **immutable Original Login Audit UID (`auid` / `loginuid`)**. Because `auid` is set by PAM at initial login and persists even after a user runs `sudo su -`, `auditd` proves *which specific human user* modified a sensitive file as `root`.

To persistently monitor identity and privilege configuration files for CIS Benchmark / SOC2 / ISO-27001 compliance:
1. Place rule files inside **`/etc/audit/rules.d/50-identity.rules`** using `-w <path> -p wa -k <keyname>` (`-p wa` watches for **w**rite and **a**ttribute/permission changes; `-k` tags events with a searchable key).
2. Compile and load the rules into the kernel using **`augenrules --load`**.
3. Query recorded events by key using **`ausearch -k identity_changes -i`** (where `-i` translates numeric UIDs, `auid`, and syscall numbers into human-readable usernames and names) or generate compliance summaries with **`aureport -f`**."

#### Detailed Explanation & Commands

```bash
# 1. Create persistent kernel audit rules for critical identity and privilege files
sudo tee /etc/audit/rules.d/50-identity.rules > /dev/null << 'EOF'
-w /etc/passwd -p wa -k identity_changes
-w /etc/shadow -p wa -k identity_changes
-w /etc/group -p wa -k identity_changes
-w /etc/gshadow -p wa -k identity_changes
-w /etc/sudoers -p wa -k sudoers_changes
-w /etc/sudoers.d/ -p wa -k sudoers_changes
EOF

# 2. Compile /etc/audit/rules.d/*.rules into /etc/audit/audit.rules and load into kernel
sudo augenrules --load
sudo auditctl -l

# 3. Search audit trail with human-readable UID/AUID interpretation (-i)
sudo ausearch -k identity_changes -i
sudo aureport -f --summary
```

---

### Q44. What are Extended File Attributes in `ext4` (`lsattr` / `chattr`), and how do the `+i` (Immutable) and `+a` (Append-Only) flags protect critical files even from the `root` user?

- **Company:** EY (Ernst & Young)
- **Difficulty / Role Level:** Intermediate (Linux Hardening & Security Operations)
- **Attribution Category:** Publicly Reported Interview Experience (EY Infrastructure & Security Operations Interview)
- **Technical Verification Source:** `chattr(1)`, `lsattr(1)`

#### Interview Answer
"Beyond standard POSIX permissions (`rwx`) and ACLs, Linux filesystems (`ext4` and `XFS`) support **inode attribute flags** managed with **`chattr`** and viewed with **`lsattr`**. Because these flags are enforced directly inside the filesystem driver in kernel space, they restrict even `UID 0` (`root`):

1. **`chattr +i <file>` (Immutable Attribute):**
   - A file with the `i` attribute **cannot be modified, deleted (`rm`), renamed (`mv`), truncated, or have hard links created to it**—even by `root`! Attempting to modify or delete it as `root` returns `Operation not permitted` (`EPERM`).
   - Only a process holding the **`CAP_LINUX_IMMUTABLE`** Linux kernel capability can set or remove (`chattr -i`) this attribute. It is used to lock critical static configuration files.
2. **`chattr +a <file>` (Append-Only Attribute):**
   - A file with the `a` attribute can **only be opened in append mode (`O_APPEND` / `>>`) for writing**. Existing lines inside the file cannot be overwritten, altered, truncated (`>`), or deleted even by `root`.
   - This is used to protect high-security local audit and accounting log files against log tampering before log rotation (where `logrotate` temporarily runs `chattr -a` in `prerotate` and `chattr +a` in `postrotate`)."

#### Detailed Explanation & Commands

```bash
# 1. Set the Immutable (+i) attribute on a critical configuration file
sudo chattr +i /etc/resolv.conf.static
lsattr /etc/resolv.conf.static
# ----i---------e------- /etc/resolv.conf.static

# 2. Attempting to delete or overwrite as root fails with "Operation not permitted"
sudo rm -f /etc/resolv.conf.static
# rm: cannot remove '/etc/resolv.conf.static': Operation not permitted

# 3. Remove the Immutable attribute (-i) when authorized maintenance is needed
sudo chattr -i /etc/resolv.conf.static

# 4. Set Append-Only (+a) on a sensitive audit log file
sudo touch /var/log/custom_audit.log
sudo chattr +a /var/log/custom_audit.log
lsattr /var/log/custom_audit.log
# -----a--------e------- /var/log/custom_audit.log
```

---

## 21. Deloitte

### Q45. Walk through a CIS-aligned local Linux OS Hardening checklist covering `/etc/fstab` mount options (`nodev`, `nosuid`, `noexec`), `sysctl` kernel hardening, core dump restriction, and SUID binary minimization.

- **Company:** Deloitte
- **Difficulty / Role Level:** Advanced (Enterprise Operations & Security Hardening Consultant)
- **Attribution Category:** Question Inferred from Deloitte Infrastructure & Cyber Security Role Requirements
- **Technical Verification Source:** `mount(8)`, `fstab(5)`, `sysctl(8)`, `limits.conf(5)`, CIS Red Hat Enterprise Linux / Ubuntu Server Benchmark

#### Interview Answer
"When hardening an enterprise Linux server against local privilege escalation and local exploit persistence (aligned with CIS Level 1 / Level 2 Server Benchmarks), I apply controls across four layers:

1. **Filesystem Partition Isolation & Mount Options (`/etc/fstab`):**
   Separate `/tmp`, `/var`, `/var/tmp`, `/var/log`, `/var/log/audit`, and `/home` onto distinct LVM logical volumes, and enforce restrictive VFS mount flags:
   - **`nodev`:** Prevents character or block special device nodes (`mknod`) from being interpreted on that filesystem.
   - **`nosuid`:** Prevents binaries on that filesystem from honoring `SUID` or `SGID` privilege escalation bits.
   - **`noexec`:** Prevents direct execution of binaries on temporary world-writable filesystems (`/tmp`, `/var/tmp`, `/dev/shm`), stopping attackers from dropping and running compiled payloads in `/tmp`.
2. **Kernel Memory & Pointer Protection (`/etc/sysctl.d/99-cis-hardening.conf`):**
   - `kernel.randomize_va_space = 2` (Full Address Space Layout Randomization — ASLR).
   - `kernel.kptr_restrict = 2` and `kernel.dmesg_restrict = 1` (Hide kernel memory addresses and `dmesg` from unprivileged users).
   - `fs.suid_dumpable = 0` (Prevent SUID binaries from dumping sensitive memory to core files).
   - `fs.protected_hardlinks = 1` and `fs.protected_symlinks = 1` (Prevent `/tmp` symlink/hardlink race exploits).
3. **Disable Core Dumps for Unprivileged Users:**
   Set `* hard core 0` in `/etc/security/limits.d/99-disable-core.conf` and `Storage=none` in `/etc/systemd/coredump.conf`.
4. **Audit & Strip Unnecessary SUID/SGID Bits and World-Writable Files:**
   Scan all local filesystems (`find / -xdev ...`) to remove unused SUID bits and verify every world-writable directory has the Sticky Bit (`+t`) set."

#### Detailed Explanation & Commands

```bash
# 1. Hardened /etc/fstab example for /tmp, /var/tmp, /home, and /dev/shm
# UUID=<uuid-tmp>     /tmp      xfs   defaults,nodev,nosuid,noexec        0 0
# UUID=<uuid-vartmp>  /var/tmp  xfs   defaults,nodev,nosuid,noexec        0 0
# UUID=<uuid-home>    /home     xfs   defaults,nodev,nosuid               0 0
# tmpfs               /dev/shm  tmpfs defaults,nodev,nosuid,noexec,size=2G 0 0

# 2. Apply CIS kernel memory and filesystem protection sysctls
sudo tee /etc/sysctl.d/99-cis-hardening.conf > /dev/null << 'EOF'
kernel.randomize_va_space = 2
kernel.kptr_restrict = 2
kernel.dmesg_restrict = 1
fs.suid_dumpable = 0
fs.protected_hardlinks = 1
fs.protected_symlinks = 1
EOF
sudo sysctl --system

# 3. Audit for any world-writable directories lacking the Sticky Bit (1000)
sudo find / -xdev -type d \( -perm -0002 -a ! -perm -1000 \) -print 2>/dev/null
```

---

### Q46. What are Linux Capabilities (`getcap` / `setcap`), and how do they replace risky `SUID root` binaries with fine-grained privileges?

- **Company:** Deloitte
- **Difficulty / Role Level:** Advanced (Linux Security & Platform Engineering)
- **Attribution Category:** Publicly Reported Interview Experience (Deloitte Senior Linux Engineer Interview)
- **Technical Verification Source:** `capabilities(7)`, `getcap(8)`, `setcap(8)`, `systemd.exec(5)`

#### Interview Answer
"Historically, UNIX had a binary privilege model: processes were either **privileged (`UID 0` / `root`)**, bypassing all kernel permission checks, or **unprivileged (`UID != 0`)**. Granting a binary `SUID root` (`chmod 4755`) just so it could perform one privileged operation (like changing system time, reading `/var/log/audit`, or locking memory pages) was dangerous because any vulnerability in that binary gave an attacker full `root` control over the entire OS.

**Linux Capabilities (`capabilities(7)`)** partition root's monolithic power into ~41 distinct kernel privilege units that can be granted independently to an executable file's extended attributes (`security.capability` via `setcap`) or to a `systemd` service (`AmbientCapabilities=` and `CapabilityBoundingSet=`):
- **`CAP_DAC_READ_SEARCH`:** Bypass file read permission and directory read/execute checks (useful for backup or log-reader agents without granting write access!).
- **`CAP_CHOWN`:** Allow changing file UID/GID ownership.
- **`CAP_KILL`:** Allow sending signals to processes owned by other UIDs.
- **`CAP_SYS_NICE`:** Allow raising process CPU/I/O scheduling priority (`nice`/`ionice`).
- **`CAP_SYS_TIME`:** Allow setting the system clock and hardware RTC.

When assigning a file capability via `setcap`, the flags **`+ep`** mean adding the capability to both the **Permitted (`p`)** set and the **Effective (`e`)** set on execution."

#### Detailed Explanation & Commands

```bash
# 1. Scan the filesystem for all binaries currently holding Linux File Capabilities
getcap -r /usr/bin /usr/sbin 2>/dev/null

# 2. Grant a backup verification utility read-only access across the filesystem
# (CAP_DAC_READ_SEARCH) instead of running it as full root:
sudo cp /usr/bin/sha256sum /usr/local/bin/audit-sha256sum
sudo chown root:auditors /usr/local/bin/audit-sha256sum
sudo chmod 0750 /usr/local/bin/audit-sha256sum
sudo setcap cap_dac_read_search+ep /usr/local/bin/audit-sha256sum

# 3. Verify assigned file capability
getcap /usr/local/bin/audit-sha256sum
# /usr/local/bin/audit-sha256sum cap_dac_read_search=ep

# 4. Remove all capabilities from the binary when done
sudo setcap -r /usr/local/bin/audit-sha256sum
```

---

## 22. NTT DATA

### Q47. How do you create and restore an enterprise archive with `tar` that preserves SELinux contexts, POSIX ACLs, and Extended Attributes (`xattrs`), and how do you perform incremental backups using `tar --listed-incremental`?

- **Company:** NTT DATA
- **Difficulty / Role Level:** Intermediate (Data Center Operations & Enterprise Linux Administrator)
- **Attribution Category:** Publicly Reported Interview Experience (NTT DATA Linux System Administrator Interview)
- **Technical Verification Source:** `tar(1)`, RHEL 9 *Configuring Basic System Settings*

#### Interview Answer
"A major mistake many administrators make when backing up `/var/www`, `/srv`, or `/etc` with plain `tar -czpf backup.tar.gz /srv` is that GNU `tar`'s `-p` (`--preserve-permissions`) flag **only preserves standard POSIX `rwx`/`SUID`/`SGID`/`Sticky` permissions and ownership**. It silently drops **SELinux labels (`security.selinux`)**, **POSIX ACLs (`system.posix_acl_access`)**, and **Linux File Capabilities (`security.capability`)** unless explicitly instructed!

To preserve all metadata on enterprise RHEL and Ubuntu servers, you must pass **`--acls --selinux --xattrs`** when **both creating AND extracting** the archive:
`tar --acls --selinux --xattrs -czpf /backup/srv_full.tar.gz /srv`

Furthermore, GNU `tar` natively supports **Level-0 Full and Level-1+ Incremental backups** using a snapshot metadata file (`-g` / `--listed-incremental=<snar_file>`):
1. First run creates the **Level-0 Full Backup** and writes the baseline directory/inode/mtime snapshot file (`srv.snar`).
2. Subsequent runs pointing to the same `srv.snar` file archive **only files created or modified since the previous snapshot**."

#### Detailed Explanation & Commands

```bash
# 1. Create a Level-0 Full Backup preserving ACLs, SELinux contexts, and xattrs
sudo mkdir -p /var/backups/srv
sudo tar --acls --selinux --xattrs \
  --listed-incremental=/var/backups/srv/srv.snar \
  -czpf /var/backups/srv/srv_level0_full.tar.gz /srv

# 2. Generate a SHA-256 cryptographic checksum manifest for backup verification
sudo sha256sum /var/backups/srv/srv_level0_full.tar.gz | sudo tee /var/backups/srv/srv_level0_full.tar.gz.sha256

# 3. Create a Level-1 Incremental Backup (copies snapshot metadata first to keep Level-0 intact)
sudo cp /var/backups/srv/srv.snar /var/backups/srv/srv_level1.snar
sudo tar --acls --selinux --xattrs \
  --listed-incremental=/var/backups/srv/srv_level1.snar \
  -czpf /var/backups/srv/srv_level1_incr.tar.gz /srv

# 4. Verify checksum and restore preserving ACLs, SELinux, and xattrs
sudo sha256sum -c /var/backups/srv/srv_level0_full.tar.gz.sha256
sudo tar --acls --selinux --xattrs \
  --listed-incremental=/dev/null \
  -xzpf /var/backups/srv/srv_level0_full.tar.gz -C /
```

---

### Q48. How do you manage system time, timezones, and hardware real-time clock (RTC) synchronization using `timedatectl`, `hwclock`, and `chronyc`? Why should the Hardware RTC always be kept in UTC?

- **Company:** NTT DATA
- **Difficulty / Role Level:** Fresher / Intermediate (L1/L2 Data Center Linux Operations)
- **Attribution Category:** Commonly Repeated Technical Question (NTT DATA L1/L2 Operations Interview)
- **Technical Verification Source:** `timedatectl(1)`, `hwclock(8)`, `chronyc(1)`

#### Interview Answer
"A Linux server maintains two distinct clocks:
1. **The Hardware Clock / Real-Time Clock (`RTC`):** A battery-backed CMOS clock on the motherboard that runs even when the server is powered off.
2. **The System Clock (Software Clock):** Maintained in RAM by the Linux kernel timer interrupts as seconds elapsed since the UNIX Epoch (`1970-01-01 00:00:00 UTC`). At boot, the kernel initializes the System Clock from the Hardware RTC, and then `chronyd` (or `systemd-timesyncd`) continuously disciplines the System Clock against reference time sources.

The Hardware RTC should **always be kept in `UTC`** (`RTC in local TZ: no` in `timedatectl`) rather than local wall-clock time because UTC is monotonic and never jumps forward or backward during Daylight Saving Time (DST) transitions. Local display time is simply calculated in user space by applying the `/etc/localtime` symlink (pointing to `/usr/share/zoneinfo/<Region>/<City>`) via `timedatectl set-timezone`."

#### Detailed Explanation & Commands

```bash
# 1. View System Clock, RTC Clock, Timezone, and synchronization status
timedatectl status

# 2. Set system timezone and ensure Hardware RTC is stored in UTC
sudo timedatectl set-timezone UTC
sudo timedatectl set-local-rtc 0

# 3. Synchronize System Clock to Hardware RTC explicitly
sudo hwclock --systohc --utc

# 4. Inspect chronyd clock drift, stratum, and reference tracking metrics
chronyc tracking
```

---

## 23. Mphasis

### Q49. A production server is sluggish. How do you use the Linux "Golden 60-Second Performance Triage" commands (`uptime`, `dmesg`, `vmstat`, `mpstat`, `pidstat`, `iostat`, `free`) to isolate whether the bottleneck is CPU, Memory/Swap, or Disk I/O?

- **Company:** Mphasis
- **Difficulty / Role Level:** Intermediate / Advanced (L2/L3 Production Support Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (Mphasis Infrastructure Production Support Interview)
- **Technical Verification Source:** `vmstat(8)`, `mpstat(1)`, `pidstat(1)`, `iostat(1)`, `sar(1)`, Red Hat Enterprise Linux 9 *Monitoring and Managing System Status and Performance*

#### Interview Answer
"When logging into a degraded production Linux server, I execute a structured 6-command diagnostic sequence in the first 60 seconds to classify the bottleneck before touching any service:

1. **`uptime`:** Check the 1, 5, and 15-minute load averages against `nproc` (total CPU cores). If `1-min > 5-min > 15-min`, saturation is actively worsening right now.
2. **`dmesg -T | tail -n 25`:** Immediately check for kernel OOM Killer invocations, filesystem read-only remounts (`EXT4-fs error` / `XFS_ERROR`), or block device I/O timeouts.
3. **`vmstat 1 5`:** Look at three columns:
   - `r` (runnable threads waiting on CPU): If `r > nproc`, the bottleneck is **CPU contention**.
   - `b` (threads blocked in `D` state) and `wa` (`%iowait`): If `b > 0` and `wa > 20%`, the bottleneck is **Disk I/O latency**.
   - `si` and `so` (swap-in / swap-out KB/s): Non-zero sustained `si`/`so` indicates **active memory thrashing**.
4. **`mpstat -P ALL 1 3`:** Inspect per-core CPU breakdown (`%usr`, `%sys`, `%iowait`, `%irq`, `%soft`, `%steal`) to detect a single hot thread pegging one CPU core at 100%.
5. **`free -mh`:** Check `available` RAM (not `free`) and swap usage.
6. **`iostat -xz 1 3` & `pidstat 1 3`:** Pinpoint the exact block device (`await`, `%util`) and the exact offending PID (`%CPU`, `%MEM`, KB_rd/s, KB_wr/s)."

#### Detailed Explanation & Commands

```bash
# Execute the rapid 60-second system triage check
nproc && uptime
sudo dmesg -T | tail -n 20
vmstat 1 5
mpstat -P ALL 1 3
free -mh
iostat -xz 1 3
pidstat -u -r -d 1 2
```

---

### Q50. Explain the exact difference between `kill -1` (`SIGHUP`), `kill -2` (`SIGINT`), `kill -15` (`SIGTERM`), `kill -9` (`SIGKILL`), `kill -19` (`SIGSTOP`), and `kill -18` (`SIGCONT`). Why should you always try `kill -15` before `kill -9`?

- **Company:** Mphasis
- **Difficulty / Role Level:** Fresher / Intermediate (L1/L2 Linux Operations)
- **Attribution Category:** Commonly Repeated Technical Question (Mphasis Technical Interview)
- **Technical Verification Source:** `signal(7)`, `kill(1)`

#### Interview Answer
"In Linux, signals are software interrupts sent to a process to notify it of an event:

- **`SIGHUP` (`1` — Hangup):** Originally notified a process that its controlling serial terminal hung up. In modern background daemons (`sshd`, `rsyslogd`, `nginx`, `httpd`), catching `SIGHUP` instructs the daemon to **reload its configuration files and reopen log files gracefully without dropping active work**.
- **`SIGINT` (`2` — Interrupt):** Sent by the terminal driver when the user presses **`Ctrl+C`** to interrupt the foreground process group.
- **`SIGTERM` (`15` — Terminate, the default of `kill <PID>`):** A **graceful termination request** that the process can catch with a signal handler. It allows the application to flush dirty memory buffers to disk, commit or roll back active database transactions, remove temporary lock/PID files, terminate child workers cleanly, and exit.
- **`SIGKILL` (`9` — Kill):** An **immediate, uncatchable, unstoppable kernel termination**. The signal is never delivered to the user-space process; the kernel directly tears down the process's virtual memory space and closes its file descriptors immediately.
- **`SIGSTOP` (`19` — Stop):** An uncatchable kernel signal that **freezes/pauses** a process in state `T` (`TASK_STOPPED`) without killing it (useful for throttling a runaway process or capturing forensic state).
- **`SIGCONT` (`18` — Continue):** Resumes a paused (`T` state) process back to runnable (`R`/`S`).

You must always try `kill -15` first and wait several seconds before resorting to `kill -9` because `kill -9` bypasses application cleanup handlers—leaving half-written corrupted data files, stale `.pid`/`.lock` files, and uncleaned shared memory segments."

#### Detailed Explanation & Commands

```bash
# 1. List all 64 standard and real-time Linux signals
kill -l

# 2. Graceful reload -> Graceful termination -> Wait -> Force kill fallback pattern
PID=9120
sudo kill -15 "$PID"
sleep 5
if kill -0 "$PID" 2>/dev/null; then
    echo "Process $PID did not exit gracefully; escalating to SIGKILL"
    sudo kill -9 "$PID"
fi
```

---

## 24. VMware / Broadcom

### Q51. How do you rescan the SCSI/storage bus in a Linux guest VM to detect a hot-added virtual disk OR an online-expanded existing virtual disk without rebooting the Linux OS?

- **Company:** VMware / Broadcom
- **Difficulty / Role Level:** Intermediate / Advanced (Guest OS & Virtualization Infrastructure Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (VMware Technical Support Engineer - Linux Guest OS Track)
- **Technical Verification Source:** RHEL 9 *Managing Storage Devices* (Scanning Storage Interconnects), Linux Kernel `Documentation/scsi/scsi-parameters.rst`

#### Interview Answer
"When a virtual disk is hot-added or expanded online on a hypervisor while the Linux guest VM is running, you never need to reboot the Linux server to detect the change—you trigger a dynamic `sysfs` SCSI bus rescan:

1. **Scenario A — Detecting a Newly Hot-Added Disk (`/dev/sdb`, `/dev/sdc`):**
   Write the wildcard string **`- - -`** (representing `Channel`, `SCSI Target ID`, and `LUN`) into every SCSI host adapter's `scan` file under `/sys/class/scsi_host/host*/scan`:
   `for host in /sys/class/scsi_host/host*/scan; do echo "- - -" > "$host"; done`
   The kernel immediately probes the virtual SCSI bus, registers the new block device (`/dev/sdb`), and triggers `udev` to create `/dev/disk/by-*` nodes, verifiable via `lsblk` and `dmesg`.

2. **Scenario B — Detecting an Online Capacity Increase on an Existing Disk (`/dev/sda` or `/dev/sdb`):**
   Write **`1`** into the specific block device's `rescan` file in `sysfs`:
   `echo 1 > /sys/class/block/sdb/device/rescan`
   Once `lsblk` shows the updated disk size on `/dev/sdb`, if `/dev/sdb` is a direct LVM Physical Volume (whole-disk PV without a partition table), run **`pvresize /dev/sdb`** followed by **`lvextend -r -l +100%FREE /dev/vg_data/lv_data`** to grow the PV, LV, and filesystem online with zero downtime."

#### Detailed Explanation & Commands

```bash
# 1. Rescan all SCSI host buses to discover a newly hot-added virtual disk
for host in /sys/class/scsi_host/host*/scan; do
    echo "- - -" | sudo tee "$host" > /dev/null
done
lsblk

# 2. Rescan an existing disk (/dev/sdb) after its virtual disk size was increased online
echo 1 | sudo tee /sys/class/block/sdb/device/rescan
lsblk /dev/sdb

# 3. Resize the LVM Physical Volume and extend the Logical Volume + Filesystem online
sudo pvresize /dev/sdb
sudo lvextend -r -l +100%FREE /dev/vg_data/lv_data
df -hT
```

---

### Q52. What does CPU Steal Time (`%st` in `top` / `vmstat` / `mpstat`) measure inside a Linux Virtual Machine, and how do you distinguish a guest OS CPU bottleneck from hypervisor host oversubscription?

- **Company:** VMware / Broadcom
- **Difficulty / Role Level:** Advanced (Virtualization & Enterprise Linux Performance Engineer)
- **Attribution Category:** Publicly Reported Interview Experience (VMware / Broadcom Senior Escalation Engineer Interview)
- **Technical Verification Source:** `top(1)`, `mpstat(1)`, `vmstat(8)`, `/proc/stat` in `proc(5)`

#### Interview Answer
"**CPU Steal Time (`%st`, the 8th field of the `cpu` line in `/proc/stat`)** measures the percentage of time that a **virtual CPU (`vCPU`) inside the Linux guest VM had a runnable thread ready to execute, but had to wait involuntarily because the underlying physical hypervisor host scheduled its physical CPU core (`pCPU`) to run a different VM or hypervisor task**.

Here is how you distinguish a guest OS issue from a hypervisor host contention issue:
- **Guest OS CPU Saturation (`%us + %sy` high, `%st` near `0%`):** The guest VM is getting 100% of the physical CPU cycles it is entitled to, and processes inside the Linux VM (`pidstat -u 1`, `top`) are consuming all available vCPU capacity. Solution: Optimize the guest application, tune `nice`/`CPUQuota`, or add vCPUs to the VM.
- **Hypervisor Host Oversubscription or CPU Limit Throttling (`%st > 5–10%` sustained):** Even if `%us` inside the Linux guest appears moderate (e.g., 40%), the Linux kernel's scheduler is being starved of physical CPU cycles by the hypervisor (`RDY` / `%RDY` ready time on ESXi or host CPU contention on KVM). No tuning inside the guest OS can fix high `%st`—the VM must either be live-migrated to a less-contended physical host, have its hypervisor CPU MHz limit raised, or have its vCPU count right-sized (because wide VMs with too many idle vCPUs suffer higher co-scheduling wait times)."

#### Detailed Explanation & Commands

```bash
# 1. Monitor CPU Steal Time (%st / st) across all vCPUs in real time
vmstat 1 5
mpstat -P ALL 1 3
# 12:00:01 PM  CPU    %usr   %nice    %sys %iowait    %irq   %soft  %steal  %guest  %gnice   %idle
# 12:00:02 PM  all   32.50    0.00    6.20    0.50    0.00    0.30   28.40    0.00    0.00   32.10

# 2. Inspect raw cumulative CPU jiffies in /proc/stat (column 8 after 'cpu' is steal time)
awk '/^cpu / {printf "User=%d Sys=%d Idle=%d IOWait=%d Steal=%d\n", $2, $4, $5, $6, $9}' /proc/stat

# 3. Verify hypervisor virtualization platform from inside the Linux guest
systemd-detect-virt
lscpu | grep -iE "hypervisor|virtualization"
```

---

## References

1. **Linux Manual Pages (`man7.org` Upstream Kernel & `util-linux` Documentation):**
   - URL: https://man7.org/linux/man-pages/
   - Verified: System calls (`clone(2)`, `fork(2)`, `execve(2)`, `wait4(2)`, `statx(2)`, `umask(2)`, `chmod(2)`), pseudofilesystems (`proc(5)`, `sysfs(5)`), permissions & capabilities (`inode(7)`, `acl(5)`, `capabilities(7)`, `signal(7)`, `cgroups(7)`, `bootup(7)`), and administration utilities (`lvm(8)`, `systemd(1)`, `auditd(8)`, `pam(8)`).
2. **The Linux Kernel Official Documentation (`kernel.org`):**
   - URL: https://docs.kernel.org/
   - Verified: Virtual File System (`Documentation/filesystems/vfs.rst`), Virtual Memory & `sysctl` tunables (`Documentation/admin-guide/sysctl/vm.rst`), HugePages & Transparent HugePages (`Documentation/admin-guide/mm/hugetlbpage.rst`, `transhuge.rst`), Multi-Queue Block Layer (`Documentation/block/blk-mq.rst`), and OOM Killer (`mm/oom_kill.c`).
3. **Red Hat Enterprise Linux 9 Official Product Documentation:**
   - URL: https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9
   - Verified: *Configuring Basic System Settings*, *Configuring and Managing Logical Volumes*, *Managing Storage Devices*, *Using SELinux*, *Monitoring and Managing System Status and Performance*, and *Managing, Monitoring, and Updating the Kernel* (`dracut`, `kdump`, `rd.break`).
4. **Ubuntu Server Official Documentation:**
   - URL: https://documentation.ubuntu.com/server/
   - Verified: `apt`/`dpkg` package verification and history logs, `pam_faillock`, `systemd` unit administration, and `initramfs-tools`.
5. **Publicly Reported Candidate Interview Archives (Attribution Context):**
   - Synthesized from publicly shared Linux System Administrator, Production Support (L1/L2/L3), Systems Engineer, and SRE interview retrospectives on AmbitionBox, Glassdoor, GeeksforGeeks Interview Corner, and Reddit (`r/linuxadmin`, `r/sysadmin`).
