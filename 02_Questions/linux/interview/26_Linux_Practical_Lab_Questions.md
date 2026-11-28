# 26. Linux Practical Lab & Live Machine Test Questions (25 Hands-On Scenarios)

> [!CAUTION]
> **WARNING: Do NOT execute destructive storage, partitioning, LVM, filesystem repair, or user/permission modification commands on your host production workstation. All destructive practical exercises are explicitly labelled for execution inside a disposable Linux Virtual Machine (VM).**

---

## Lab Exercises Index (Q1 – Q25)

| Lab # | Competency Area | Environment Safety Level |
| :--- | :--- | :--- |
| **Q1 (Lab 1)** | Create users, system service accounts, and primary/supplementary groups with specific UIDs/GIDs | Non-Production / Lab VM |
| **Q2 (Lab 2)** | Configure password aging policies (`chage`) and account expiration/locking | Non-Production / Lab VM |
| **Q3 (Lab 3)** | Configure delegated privilege escalation in `/etc/sudoers.d/` using `visudo -cf` | Non-Production / Lab VM |
| **Q4 (Lab 4)** | Change file and directory ownership recursively (`chown`, `chgrp`) and audit orphaned files | Non-Production / Lab VM |
| **Q5 (Lab 5)** | Configure standard octal/symbolic permissions and shared team directories with `SGID` (`2770`) and `Sticky Bit` (`1770`) | Non-Production / Lab VM |
| **Q6 (Lab 6)** | Configure granular File Access Control Lists (`setfacl`, `getfacl`) with default inheritance masks | Non-Production / Lab VM |
| **Q7 (Lab 7)** | Create and verify Hard Links and Symbolic Links across directories and inspect inode numbers (`stat`, `ls -li`) | Safe Lab Directory |
| **Q8 (Lab 8)** | Find large files (`>100MB`), old files (`-mtime +30`), and `SUID`/`SGID` binaries across the filesystem using `find` | Read-Only / Safe Audit |
| **Q9 (Lab 9)** | Analyze disk space and inode consumption (`df -h`, `df -i`, `du -xhd1`) and resolve an unlinked open file lock (`lsof +L1`) | Non-Production / Lab VM |
| **Q10 (Lab 10)** | Identify, reprioritize (`nice`/`renice`), and safely terminate CPU-intensive or runaway processes (`ps`, `top`, `kill`) | Non-Production / Lab VM |
| **Q11 (Lab 11)** | Create, enable, manage, and harden a custom `systemd` service unit file with automatic failure recovery (`Restart=on-failure`) | Non-Production / Lab VM |
| **Q12 (Lab 12)** | Query, filter, and configure persistent system logs using `journalctl`, `/etc/systemd/journald.conf`, and `logrotate` | Non-Production / Lab VM |
| **Q13 (Lab 13)** | Configure user and system `cron` jobs, `at` jobs, and a `systemd` timer unit with `flock` concurrency protection | Non-Production / Lab VM |
| **Q14 (Lab 14)** | **[DISPOSABLE VM ONLY]** Partition a raw virtual disk using `fdisk` (MBR) and `parted` (GPT), format with `ext4` and `XFS`, and configure persistent UUID mounts in `/etc/fstab` | **DISPOSABLE VM ONLY** |
| **Q15 (Lab 15)** | **[DISPOSABLE VM ONLY]** Create an LVM storage pool from scratch (`pvcreate`, `vgcreate`, `lvcreate`) and mount it persistently | **DISPOSABLE VM ONLY** |
| **Q16 (Lab 16)** | **[DISPOSABLE VM ONLY]** Extend an `ext4` and an `XFS` LVM logical volume online without unmounting (`lvextend`, `resize2fs`, `xfs_growfs`) | **DISPOSABLE VM ONLY** |
| **Q17 (Lab 17)** | **[DISPOSABLE VM ONLY]** Safely shrink/reduce an `ext4` LVM logical volume offline (`umount`, `e2fsck -f`, `resize2fs`, `lvreduce`) | **DISPOSABLE VM ONLY** |
| **Q18 (Lab 18)** | **[DISPOSABLE VM ONLY]** Create and activate a dedicated Swap partition and a Swap file (`dd`/`fallocate`, `chmod 600`, `mkswap`, `swapon`) and tune `vm.swappiness` | **DISPOSABLE VM ONLY** |
| **Q19 (Lab 19)** | **[DISPOSABLE VM ONLY]** Simulate and repair filesystem metadata corruption (`e2fsck`/`xfs_repair`) and recover from an `/etc/fstab` emergency mode boot failure | **DISPOSABLE VM ONLY** |
| **Q20 (Lab 20)** | Diagnose and fix an SELinux security context denial on a custom data directory using `ausearch`, `semanage fcontext`, and `restorecon` | Non-Production RHEL/Rocky VM |
| **Q21 (Lab 21)** | Inspect, load, unload, and persistently configure parameters for a Loadable Kernel Module (`lsmod`, `modinfo`, `modprobe`, `/etc/modprobe.d/`) | Non-Production / Lab VM |
| **Q22 (Lab 22)** | Create compressed full and incremental backups using `tar` (`--acls`, `--selinux`, `--xattrs`) and restore with integrity verification (`sha256sum`) | Non-Production / Lab VM |
| **Q23 (Lab 23)** | **[DISPOSABLE VM ONLY]** Create an LVM snapshot of a live volume, modify files, and roll back (`lvconvert --merge`) | **DISPOSABLE VM ONLY** |
| **Q24 (Lab 24)** | Write a production-grade Bash script (`set -euo pipefail`) that monitors disk and memory thresholds, rotates old archives, and logs events to syslog via `logger` | Non-Production / Lab VM |
| **Q25 (Lab 25)** | Write a Bash log-parsing script using `grep`, `awk`, `sed`, `sort`, and `uniq -c` to extract error frequencies and generate a summary report | Safe Lab Directory |

---

## Q1 (Lab 1): Create Users, System Service Accounts, and Primary/Supplementary Groups with Specific UIDs/GIDs

### 1. Problem Statement
Provision the following identity structure on a Linux server (works identically on RHEL/Rocky and Ubuntu/Debian):
1. Create two primary/supplementary groups: `platform` with GID `3000` and `auditors` with GID `3001`.
2. Create a regular engineer user `sre_alex` with UID `3000`, primary group `platform`, supplementary group `auditors`, comment `"Alex Chen - Lead SRE"`, home directory `/home/sre_alex`, and login shell `/bin/bash`.
3. Create a non-interactive system service account `metricsd` with a system UID (`< 1000`), no home directory created on disk, primary group `platform`, and login shell `/sbin/nologin` (or `/usr/sbin/nologin`).

### 2. Expected Result
- `/etc/group` contains `platform:x:3000:` and `auditors:x:3001:sre_alex`.
- `id sre_alex` returns `uid=3000(sre_alex) gid=3000(platform) groups=3000(platform),3001(auditors)`.
- `metricsd` exists in `/etc/passwd` with a UID `< 1000`, shell `/sbin/nologin`, and no `/home/metricsd` directory.

### 3. Commands
```bash
# 1. Create the required groups with explicit GIDs
sudo groupadd -g 3000 platform
sudo groupadd -g 3001 auditors

# 2. Create the interactive engineer account with explicit UID, primary group, supplementary group, GECOS, and shell
sudo useradd -m -d /home/sre_alex -u 3000 -g platform -G auditors -c "Alex Chen - Lead SRE" -s /bin/bash sre_alex

# 3. Create the non-interactive system service account
sudo useradd -r -M -g platform -s /sbin/nologin -c "Metrics Collector Daemon" metricsd
```

### 4. Explanation
- `groupadd -g 3000 platform`: Creates the group `platform` and pins its numeric GID to `3000`.
- `useradd -m -d /home/sre_alex`: Forces creation (`-m`) of the home directory from `/etc/skel` at `/home/sre_alex` (essential on Debian/Ubuntu where plain `useradd` without `-m` does not create a home directory by default).
- `-u 3000 -g platform -G auditors`: Sets numeric UID to `3000`, primary GID (`-g`) to `platform`, and supplementary group membership (`-G`) to `auditors`.
- `-c "..." -s /bin/bash`: Populates the GECOS description field in `/etc/passwd` and sets `/bin/bash` as the login shell.
- `useradd -r -M -s /sbin/nologin metricsd`: `-r` (`--system`) allocates an account from the system UID range (`SYS_UID_MIN`–`SYS_UID_MAX` in `/etc/login.defs`, `< 1000`) with no password aging; `-M` guarantees no home directory is created; `-s /sbin/nologin` politely rejects any interactive login attempt.

### 5. Verification
```bash
id sre_alex
# uid=3000(sre_alex) gid=3000(platform) groups=3000(platform),3001(auditors)

getent passwd sre_alex metricsd
# sre_alex:x:3000:3000:Alex Chen - Lead SRE:/home/sre_alex:/bin/bash
# metricsd:x:991:3000:Metrics Collector Daemon:/home/metricsd:/sbin/nologin

test ! -d /home/metricsd && echo "Confirmed: No home directory created for system service account"
```

### 6. Common Mistakes
- **Confusing `-g` and `-G`:** Using lowercase `-g` when intending to add a supplementary group changes the user's **primary** group instead. And when adding a supplementary group to an *existing* user with `usermod`, forgetting `-a` (`usermod -Gnewgroup user` instead of `usermod -aG newgroup user`) wipes out all existing supplementary groups!
- **Using `/bin/false` vs `/sbin/nologin`:** Both block interactive shell access, but `/sbin/nologin` prints a clean audit message (`This account is currently not available.`) and logs the rejection cleanly, whereas `/bin/false` silently exits with code `1`.

---

## Q2 (Lab 2): Configure Password Aging Policies (`chage`) and Account Expiration/Locking

### 1. Problem Statement
Enforce enterprise password lifecycle policies on user `sre_alex`:
1. Require a minimum of `7` days between password changes, a maximum password validity of `90` days, a warning period of `14` days before expiration, and an inactivity lock period of `5` days after password expiration.
2. Set the account to automatically expire on `2027-12-31`.
3. Force `sre_alex` to change their password immediately upon their very next login.
4. Demonstrate how to completely lock and unlock the account across both password and PAM account layers.

### 2. Expected Result
- `chage -l sre_alex` displays `Minimum: 7`, `Maximum: 90`, `Warning: 14`, `Inactive: 5`, `Account expires: Dec 31, 2027`, and `Password must be changed`.

### 3. Commands
```bash
# 1. Apply password aging and account expiration policy in a single command
sudo chage -m 7 -M 90 -W 14 -I 5 -E 2027-12-31 sre_alex

# 2. Force immediate password change on next login (sets Last Password Change field to 0)
sudo chage -d 0 sre_alex

# 3. Lock the account completely (password hash lock + immediate PAM account expiry)
sudo usermod -L -e 1 sre_alex

# 4. Unlock the account and restore the 2027-12-31 expiration date
sudo usermod -U -e 2027-12-31 sre_alex
```

### 4. Explanation
- `-m 7`: Sets `MIN_DAYS` (field 4 of `/etc/shadow`) to 7 days, preventing users from cycling through 10 passwords in 1 minute to defeat password history (`pam_pwhistory`).
- `-M 90`: Sets `MAX_DAYS` (field 5 of `/etc/shadow`) to 90 days.
- `-W 14`: Sets `WARN_DAYS` (field 6 of `/etc/shadow`) to 14 days prior to expiry.
- `-I 5`: Sets `INACTIVE` (field 7 of `/etc/shadow`) to 5 days after password expiration before the account is locked.
- `-E 2027-12-31`: Sets the absolute account expiration date (field 8 of `/etc/shadow`).
- `-d 0`: Resets the last password change date (field 3 of `/etc/shadow`) to Epoch `0`, which instructs PAM to force a password reset at next login.

### 5. Verification
```bash
sudo chage -l sre_alex
# Last password change                                    : password must be changed
# Password expires                                        : password must be changed
# Password inactive                                       : password must be changed
# Account expires                                         : Dec 31, 2027
# Minimum number of days between password change          : 7
# Maximum number of days between password change          : 90
# Number of days of warning before password expires       : 14

sudo grep "^sre_alex:" /etc/shadow
```

### 6. Common Mistakes
- **Editing `/etc/login.defs` expecting it to update existing users:** Changing `PASS_MAX_DAYS` in `/etc/login.defs` only applies to **newly created** users in the future; you must use `chage` to modify existing accounts in `/etc/shadow`.
- **Relying solely on `passwd -l`:** `passwd -l` only prefixes `!` to the password hash in `/etc/shadow`, which does not block non-password authentication mechanisms unless paired with `chage -E 0` (or `usermod -e 1`).

---

## Q3 (Lab 3): Configure Delegated Privilege Escalation in `/etc/sudoers.d/` Using `visudo -cf`

### 1. Problem Statement
Configure a least-privilege `sudo` rule in `/etc/sudoers.d/platform-ops` that grants members of the `%platform` group permission to:
1. Run `/usr/bin/systemctl restart crond.service` and `/usr/bin/systemctl status crond.service` (or `cron.service` on Ubuntu) as `root` without a password prompt (`NOPASSWD:`).
2. Explicitly prohibit `/usr/bin/su` and any shell escape.
3. Validate the syntax and file permissions using `visudo -cf`.

### 2. Expected Result
- `/etc/sudoers.d/platform-ops` exists with mode `0440` owned by `root:root`.
- `visudo -cf /etc/sudoers` outputs `parsed OK` for all files.
- `sudo -l -U sre_alex` lists the exact permitted `systemctl` commands.

### 3. Commands
```bash
# 1. Create the sudoers drop-in file safely
sudo tee /etc/sudoers.d/platform-ops > /dev/null << 'EOF'
Defaults:%platform !visiblepw,authenticate
Defaults:%platform logfile="/var/log/sudo_platform.log"

Cmnd_Alias CRON_MGMT = /usr/bin/systemctl restart crond.service, \
                       /usr/bin/systemctl status crond.service, \
                       /usr/bin/systemctl restart cron.service, \
                       /usr/bin/systemctl status cron.service

%platform ALL=(root) NOPASSWD: CRON_MGMT
EOF

# 2. Enforce mandatory 0440 permissions
sudo chmod 0440 /etc/sudoers.d/platform-ops
sudo chown root:root /etc/sudoers.d/platform-ops

# 3. Validate syntax of main sudoers and all drop-ins
sudo visudo -cf /etc/sudoers
```

### 4. Explanation
- `/etc/sudoers.d/platform-ops`: Drop-in directory scanned via `#includedir /etc/sudoers.d` at the bottom of `/etc/sudoers`. Note that filenames in `/etc/sudoers.d/` **must not contain a period (`.`) or end with `~`**, otherwise `sudo` silently ignores them!
- `Cmnd_Alias CRON_MGMT`: Groups explicit command paths and exact arguments. Notice we never use dangerous trailing wildcards like `/usr/bin/systemctl status *`, which would allow passing multiple units or flags.
- `chmod 0440`: `sudo` refuses to load drop-in files that are world-writable or group-writable.
- `visudo -cf /etc/sudoers`: Checks (`-c`) syntax across `/etc/sudoers` and all included drop-in files.

### 5. Verification
```bash
sudo visudo -cf /etc/sudoers
# /etc/sudoers: parsed OK
# /etc/sudoers.d/platform-ops: parsed OK

sudo -l -U sre_alex
# User sre_alex may run the following commands on this host:
#     (root) NOPASSWD: /usr/bin/systemctl restart crond.service, /usr/bin/systemctl status crond.service, ...
```

### 6. Common Mistakes
- **Naming the drop-in file `platform.conf` or `platform.sudo`:** `sudo` intentionally skips any filename in `/etc/sudoers.d/` containing a dot (`.`) to avoid reading `.bak` or `.rpmsave` files! Always use hyphens or underscores (`platform-ops`).
- **Editing `/etc/sudoers` directly with `vi` or `nano`:** A single typo in `/etc/sudoers` saved without `visudo`'s syntax check immediately locks all administrators out of `sudo`.

---

## Q4 (Lab 4): Change File and Directory Ownership Recursively (`chown`, `chgrp`) and Audit Orphaned Files

### 1. Problem Statement
1. Create a directory tree `/srv/app-releases/v1.0/{bin,conf,logs}` containing sample files.
2. Change ownership of the entire `/srv/app-releases` hierarchy recursively to owner `sre_alex` and group `platform` without following symbolic links that might point outside the tree.
3. Simulate an orphaned file (owned by a deleted user UID `4999`) and locate all unowned (`-nouser` / `-nogroup`) files on the filesystem, re-assigning them safely to `root:root`.

### 2. Expected Result
- All directories and files under `/srv/app-releases` are owned by `sre_alex:platform`.
- The orphaned file with numeric UID `4999` is detected via `find -nouser` and remediated.

### 3. Commands
```bash
# 1. Create the directory hierarchy and sample files
sudo mkdir -p /srv/app-releases/v1.0/{bin,conf,logs}
sudo touch /srv/app-releases/v1.0/bin/runner.sh /srv/app-releases/v1.0/conf/settings.ini

# 2. Change owner and group recursively (-h / -P prevents following symlinks)
sudo chown -RP sre_alex:platform /srv/app-releases

# 3. Simulate an orphaned file owned by non-existent UID:GID 4999:4999
sudo touch /srv/app-releases/v1.0/logs/orphan.log
sudo chown 4999:4999 /srv/app-releases/v1.0/logs/orphan.log

# 4. Audit and fix all orphaned (-nouser or -nogroup) files under /srv/app-releases
sudo find /srv/app-releases -xdev \( -nouser -o -nogroup \) -ls
sudo find /srv/app-releases -xdev \( -nouser -o -nogroup \) -exec chown root:root {} +
```

### 4. Explanation
- `chown -RP sre_alex:platform /srv/app-releases`: `-R` recurses through subdirectories; `-P` (the default for `chown -R`, made explicit here) ensures `chown` does **not** traverse symbolic links (preventing symlink privilege escalation where a non-root user places a symlink to `/etc/shadow` inside their directory).
- `find ... -xdev \( -nouser -o -nogroup \)`: Checks every inode's numeric UID and GID against `/etc/passwd` and `/etc/group`. Any UID/GID not present in the system databases (e.g., left behind after `userdel` was run without `-r`) matches `-nouser` or `-nogroup`.

### 5. Verification
```bash
ls -lR /srv/app-releases/v1.0
# /srv/app-releases/v1.0/bin:
# -rw-r--r-- 1 sre_alex platform 0 Nov 28 12:15 runner.sh
# /srv/app-releases/v1.0/logs:
# -rw-r--r-- 1 root     root     0 Nov 28 12:15 orphan.log

sudo find /srv/app-releases -xdev \( -nouser -o -nogroup \) | wc -l
# 0
```

### 6. Common Mistakes
- **Running `chown -R user:group /dir/*` or `/dir/.*`:** In older shells where `.*` matches `..` (parent directory), `chown -R user:group /home/user/.*` traverses upward into `/home` and corrupts ownership of every user's home directory! Always pass the directory path itself (`/srv/app-releases`), never `.*`.

---

## Q5 (Lab 5): Configure Shared Team Collaboration Directories with `SGID` (`2770`) and `Sticky Bit` (`3770`)

### 1. Problem Statement
Create a shared collaboration workspace `/srv/platform-shared` for members of the `platform` group such that:
1. Only `root` and members of `platform` can enter, read, or create files in `/srv/platform-shared` (zero permissions for `others`).
2. Any file or subdirectory created inside `/srv/platform-shared` automatically inherits the `platform` group ownership (`SGID`).
3. Members of `platform` can read and edit files in the directory, **but cannot delete or rename files owned by other team members** (`Sticky Bit`).

### 2. Expected Result
- `/srv/platform-shared` has octal mode `3770` (`drwxrws--T`) and ownership `root:platform`.
- Files created by `sre_alex` inside `/srv/platform-shared` automatically receive group `platform` instead of `sre_alex`'s primary group (even if `sre_alex` had a different primary group).

### 3. Commands
```bash
# 1. Create the shared directory and assign group ownership to 'platform'
sudo mkdir -p /srv/platform-shared
sudo chown root:platform /srv/platform-shared

# 2. Apply SGID (2000) + Sticky Bit (1000) + rwxrwx--- (0770) = 3770
sudo chmod 3770 /srv/platform-shared

# 3. Test file creation as user sre_alex
sudo -u sre_alex touch /srv/platform-shared/runbook.md
sudo -u sre_alex mkdir /srv/platform-shared/scripts
```

### 4. Explanation
- `chmod 3770 /srv/platform-shared`:
  - Leading digit `3` = `2` (`SGID`) + `1` (`Sticky Bit`).
  - `7` (`rwx` for owner `root`), `7` (`rwx` for group `platform`), `0` (`---` for others).
  - In `ls -ld`, this renders as `drwxrws--T`: lowercase `s` in group execute because group has `x` (`7`), and uppercase `T` in others execute because others has `0` (no `x`).
- Because `SGID` is active on `/srv/platform-shared`, `runbook.md` and `scripts/` automatically inherit `platform` group ownership, and `scripts/` also inherits the `SGID` bit (`drwxr-sr-x` or `drwxrwsr-x`).

### 5. Verification
```bash
stat -c "%a %A %U:%G %n" /srv/platform-shared
# 3770 drwxrws--T root:platform /srv/platform-shared

ls -la /srv/platform-shared
# drwxrws--T 3 root     platform 4096 Nov 28 12:20 .
# -rw-r--r-- 1 sre_alex platform    0 Nov 28 12:20 runbook.md
# drwxr-sr-x 2 sre_alex platform 4096 Nov 28 12:20 scripts
```

### 6. Common Mistakes
- **Setting `chmod 2770` first and running `chown` afterward:** On Linux, `chown` clears `SUID` and `SGID` bits on files (and on some systems/configurations can alter special bits); always set `chown` first and `chmod` second.
- **Forgetting team members' `umask`:** With default `umask 0022`, newly created files inside an `SGID` directory are created as `0644` (`-rw-r--r--`), meaning other team members can read them but cannot write to them unless either `umask 0002` is set or Default POSIX ACLs (`setfacl -d -m g:platform:rwX`) are configured (see Lab 6).

---

## Q6 (Lab 6): Configure Granular File Access Control Lists (`setfacl`, `getfacl`) with Default Inheritance Masks

### 1. Problem Statement
On the `/srv/platform-shared` directory (owned by `root:platform`, mode `3770`):
1. Ensure that all new files created inside `/srv/platform-shared` automatically grant full `rwX` access to the `platform` group regardless of the creator's `umask`.
2. Grant the `auditors` group read-only access (`r-x` on directories, `r--` on files) to all existing and future files inside `/srv/platform-shared`, without changing the base group owner or opening permissions to `others`.
3. Create an auditor user `audit_bob` (member of `auditors`) and verify that `audit_bob` can read `/srv/platform-shared/runbook.md` but cannot modify or delete it.

### 2. Expected Result
- `getfacl /srv/platform-shared` displays both access ACLs (`group:auditors:r-x`) and default ACLs (`default:group:platform:rwx`, `default:group:auditors:r-x`).
- `audit_bob` can read newly created files inside `/srv/platform-shared`, while write attempts fail with `Permission denied`.

### 3. Commands
```bash
# 1. Create test user audit_bob in group auditors
sudo useradd -m -g auditors -s /bin/bash audit_bob

# 2. Grant access ACLs recursively to existing files/directories (Note capital 'X')
sudo setfacl -R -m g:platform:rwX,g:auditors:rX /srv/platform-shared

# 3. Configure Default ACLs (-d) so all newly created files/subdirs inherit these rules
sudo setfacl -R -d -m g:platform:rwX,g:auditors:rX /srv/platform-shared

# 4. Create a new file inside /srv/platform-shared to test default ACL inheritance
sudo -u sre_alex sh -c 'echo "Confidential Architecture Spec" > /srv/platform-shared/spec.txt'
```

### 4. Explanation
- `setfacl -R -m g:platform:rwX,g:auditors:rX`: Modifies (`-m`) the active Access ACL recursively (`-R`). Capital `X` grants execute permission **only if the target is a directory or already has execute permission for some user**, avoiding accidentally making plain text files executable.
- `setfacl -R -d -m ...`: Applies **Default ACLs** (`-d`) to directories. Default ACLs have no direct effect on access to the directory itself; instead, the kernel copies them into the Access ACL of every new file or subdirectory created inside.

### 5. Verification
```bash
getfacl /srv/platform-shared/spec.txt
# # file: srv/platform-shared/spec.txt
# # owner: sre_alex
# # group: platform
# user::rw-
# group::rwx                      #effective:rw-
# group:platform:rwx              #effective:rw-
# group:auditors:r-x              #effective:r--
# mask::rw-
# other::---

# Verify audit_bob can read spec.txt but cannot overwrite it
sudo -u audit_bob cat /srv/platform-shared/spec.txt
# Confidential Architecture Spec

sudo -u audit_bob sh -c 'echo "tamper" >> /srv/platform-shared/spec.txt' || echo "Write blocked as expected"
# sh: 1: cannot create /srv/platform-shared/spec.txt: Permission denied
# Write blocked as expected
```

### 6. Common Mistakes
- **Running `chmod 0750` on a file or directory after setting ACLs:** In POSIX ACLs, the traditional 3-bit **group permission class maps directly to the `mask::` entry**! If you run `chmod g-w` or `chmod 0750` on a directory with ACLs, you shrink `mask::` to `r-x`, which caps the effective permissions of **every named user and named group ACL** (`#effective:r-x`).
- **Using lowercase `x` in `setfacl -R -m u:user:rwx`:** Lowercase `x` marks every plain `.txt`, `.conf`, and `.log` file in the directory tree as executable. Always use uppercase `X` for recursive ACLs.

---

## Q7 (Lab 7): Create and Verify Hard Links and Symbolic Links Across Directories and Inspect Inode Numbers (`stat`, `ls -li`)

### 1. Problem Statement
1. Create a workspace `/tmp/link-lab/{source,links}` and create `/tmp/link-lab/source/config.yaml` containing `"version: 1.0"`.
2. Create a Hard Link `/tmp/link-lab/links/config_hard.yaml` and a relative Symbolic Link `/tmp/link-lab/links/config_sym.yaml` pointing to `../source/config.yaml`.
3. Inspect the inode numbers, link counts, and file types using `ls -li` and `stat`.
4. Delete `/tmp/link-lab/source/config.yaml`, verify which link still works, and recreate the original file from the surviving hard link.

### 2. Expected Result
- `config.yaml` and `config_hard.yaml` share the exact same inode number and show a link count (`Links:`) of `2`.
- `config_sym.yaml` has a different inode number, link count `1`, and size `21` bytes (the exact character length of `"../source/config.yaml"`).
- After deleting `config.yaml`, `config_hard.yaml` remains readable with link count `1`, while `config_sym.yaml` becomes a broken symlink.

### 3. Commands
```bash
# 1. Prepare workspace and original file
mkdir -p /tmp/link-lab/{source,links}
echo "version: 1.0" > /tmp/link-lab/source/config.yaml

# 2. Create Hard Link and relative Symbolic Link (-r computes relative symlink path automatically)
ln /tmp/link-lab/source/config.yaml /tmp/link-lab/links/config_hard.yaml
ln -sr /tmp/link-lab/source/config.yaml /tmp/link-lab/links/config_sym.yaml

# 3. Inspect inodes and link counts before deletion
ls -li /tmp/link-lab/source/config.yaml /tmp/link-lab/links/*
stat /tmp/link-lab/source/config.yaml /tmp/link-lab/links/config_sym.yaml

# 4. Delete original file, test both links, and restore original via hard link
rm -f /tmp/link-lab/source/config.yaml
cat /tmp/link-lab/links/config_hard.yaml
cat /tmp/link-lab/links/config_sym.yaml 2>&1 || true

# 5. Restore original path by hard-linking back from config_hard.yaml
ln /tmp/link-lab/links/config_hard.yaml /tmp/link-lab/source/config.yaml
```

### 4. Explanation
- `ln <target> <link_name>`: Creates a new directory entry referencing the same inode on the same filesystem and increments `i_nlink`.
- `ln -sr <target> <link_name>`: `-s` creates a symbolic link; `-r` (`--relative`) automatically calculates a relative path (`../source/config.yaml`) from the link directory to the target, which makes the symlink portable if the parent directory `/tmp/link-lab` is moved or mounted inside a chroot/container.

### 5. Verification
```bash
ls -li /tmp/link-lab/source/config.yaml /tmp/link-lab/links/*
# 262195 -rw-r--r-- 2 root root 13 Nov 28 12:30 /tmp/link-lab/links/config_hard.yaml
# 262196 lrwxrwxrwx 1 root root 21 Nov 28 12:30 /tmp/link-lab/links/config_sym.yaml -> ../source/config.yaml
# 262195 -rw-r--r-- 2 root root 13 Nov 28 12:30 /tmp/link-lab/source/config.yaml

# Find all hard links on /tmp pointing to the same inode as config.yaml
find /tmp/link-lab -xdev -samefile /tmp/link-lab/source/config.yaml
```

### 6. Common Mistakes
- **Running `ln -s config.yaml /tmp/link-lab/links/config_sym.yaml` without an absolute path or `-r`:** The target string stored inside a symlink is resolved **relative to the directory where the symlink lives**, not relative to your current working directory when you ran `ln -s`! Running `ln -s config.yaml /other/dir/link` creates a broken symlink pointing to `/other/dir/config.yaml`.

---

## Q8 (Lab 8): Find Large Files (`>100MB`), Old Files (`-mtime +30`), and `SUID`/`SGID` Binaries Using `find`

### 1. Problem Statement
Write and execute `find` commands to perform three common production audits:
1. Locate all regular files on the root filesystem (`-xdev`) larger than `100 MiB` and print their size in human-readable format sorted from largest to smallest.
2. Create a simulated log archive directory `/tmp/find-lab` containing files with modification timestamps 45 days in the past (`touch -d "45 days ago"`), and find/delete only `.log` files older than `30` days (`-mtime +30`).
3. Audit `/usr` for all executable files that have either the `SUID` (`4000`) or `SGID` (`2000`) bit set, saving the report to `/tmp/suid_sgid_audit.txt`.

### 2. Expected Result
- All files `>100M` on `/` are listed with size and path.
- Only `.log` files older than 30 days in `/tmp/find-lab` are deleted, while recent `.log` files remain intact.
- `/tmp/suid_sgid_audit.txt` contains a complete inventory of `SUID` and `SGID` binaries under `/usr`.

### 3. Commands
```bash
# 1. Find all regular files > 100 MiB on the root filesystem without crossing mounts
sudo find / -xdev -type f -size +100M -exec ls -lh {} + 2>/dev/null | sort -k5 -hr

# 2. Simulate old and recent log files and purge only .log files older than 30 days
mkdir -p /tmp/find-lab
touch -d "45 days ago" /tmp/find-lab/app_old1.log /tmp/find-lab/app_old2.log
touch -d "5 days ago"  /tmp/find-lab/app_recent.log

find /tmp/find-lab -maxdepth 1 -type f -name "*.log" -mtime +30 -print -delete

# 3. Audit all SUID (4000) or SGID (2000) binaries under /usr
sudo find /usr -xdev -type f -perm /6000 -printf "%M %u:%g %p\n" | sort > /tmp/suid_sgid_audit.txt
```

### 4. Explanation
- `-xdev` (or `-mount`): Prevents `find` from descending into directories mounted on other filesystems (`/proc`, `/sys`, `/dev`, `/run`, or secondary disks).
- `-size +100M`: Matches files strictly greater than 100 MiB.
- `-mtime +30`: Matches files whose data was last modified strictly more than 30 * 24-hour periods ago.
- `-print -delete`: Always test `-print` first! Placing `-delete` **at the very end** of the predicate list deletes only files that matched all preceding filters.
- `-perm /6000`: The `/` prefix means **"match if ANY of the specified permission bits (`4000` SUID or `2000` SGID = `6000`) are set"**. (By contrast, `-perm -6000` would match only binaries that have **both** SUID and SGID set simultaneously).

### 5. Verification
```bash
ls -la /tmp/find-lab
# Only app_recent.log remains; app_old1.log and app_old2.log were deleted.

head -n 10 /tmp/suid_sgid_audit.txt
# -rwsr-xr-x root:root /usr/bin/chage
# -rwsr-xr-x root:root /usr/bin/gpasswd
# -rwsr-xr-x root:root /usr/bin/mount
# -rwsr-xr-x root:root /usr/bin/passwd
# -rwsr-xr-x root:root /usr/bin/su
# -rwsr-xr-x root:root /usr/bin/sudo
```

### 6. Common Mistakes
- **Putting `-delete` before `-name "*.log"` (`find /dir -delete -name "*.log"`):** `find` evaluates expressions from left to right! Putting `-delete` first immediately deletes **every file and directory in `/dir`** before it ever evaluates `-name "*.log"`. Always place `-delete` last.

---

## Q9 (Lab 9): Analyze Disk Space and Inode Consumption (`df -h`, `df -i`, `du -xhd1`) and Resolve an Unlinked Open File Lock (`lsof +L1`)

### 1. Problem Statement
Simulate and resolve a classic production disk full incident where a deleted open log file continues consuming disk blocks:
1. Check current disk block and inode usage on `/tmp` using `df -hT /tmp` and `df -i /tmp`.
2. Allocate a 200 MiB log file `/tmp/runaway_daemon.log` and hold it open with a background process (`tail -f /tmp/runaway_daemon.log &`).
3. Delete `/tmp/runaway_daemon.log` using `rm -f` (simulating a careless admin deleting an active log file).
4. Use `lsof +L1` to prove the 200 MiB file is still allocated in the kernel (`(deleted)`), truncate its open file descriptor in `/proc/<PID>/fd/<FD>` to reclaim space immediately without killing the process, and then clean up the background process.

### 2. Expected Result
- After `rm -f /tmp/runaway_daemon.log`, `lsof +L1` reveals the `209715200`-byte unlinked inode held open by `tail`.
- Truncating `/proc/<PID>/fd/<FD>` drops the open file size in `lsof +L1` to `0` bytes immediately without terminating the PID.

### 3. Commands
```bash
# 1. Baseline block and inode inspection
df -hT /tmp
df -i /tmp
sudo du -xhd1 /tmp | sort -hr | head -n 10

# 2. Create a 200 MiB file and hold an open file descriptor to it in the background
dd if=/dev/zero of=/tmp/runaway_daemon.log bs=1M count=200 status=none
tail -f /tmp/runaway_daemon.log >/dev/null 2>&1 &
DAEMON_PID=$!

# 3. Delete the filename while the process still holds the descriptor open
rm -f /tmp/runaway_daemon.log

# 4. Detect the unlinked open file (NLINK = 0)
sudo lsof +L1 -a -p "$DAEMON_PID"

# 5. Reclaim the 200 MiB immediately via /proc/<PID>/fd/3 without killing the process
: > /proc/"$DAEMON_PID"/fd/3
sudo lsof +L1 -a -p "$DAEMON_PID"

# 6. Clean up the test background process
kill -15 "$DAEMON_PID"
```

### 4. Explanation
- `du -xhd1 /tmp`: `-x` (`--one-file-system`) prevents traversing into sub-mounts; `-h` formats human-readable units; `-d1` (`--max-depth=1`) summarizes direct subdirectories.
- `lsof +L1`: Filters open files whose link count (`NLINK`) is strictly less than `1` (`0`), pinpointing deleted files still occupying blocks in the filesystem superblock.
- `: > /proc/"$DAEMON_PID"/fd/3`: Redirects null output from the shell no-op built-in (`:`) into the open file descriptor symlink, invoking `open(..., O_WRONLY|O_TRUNC)` on the underlying anonymous inode and immediately releasing its data blocks.

### 5. Verification
```bash
# Before truncation:
# COMMAND   PID USER   FD   TYPE DEVICE  SIZE/OFF NLINK  NODE NAME
# tail    14920 root    3r   REG   0,38 209715200     0 41205 /tmp/runaway_daemon.log (deleted)

# After ': > /proc/$DAEMON_PID/fd/3':
# COMMAND   PID USER   FD   TYPE DEVICE SIZE/OFF NLINK  NODE NAME
# tail    14920 root    3r   REG   0,38        0     0 41205 /tmp/runaway_daemon.log (deleted)
```

### 6. Common Mistakes
- **Rebooting a production server to free space from deleted open files:** A reboot is unnecessary and disruptive; either reload the daemon (`systemctl reload <service>`) or truncate `/proc/<PID>/fd/<FD>` in place.

---

## Q10 (Lab 10): Identify, Reprioritize (`nice`/`renice`), and Safely Terminate CPU-Intensive Processes (`ps`, `top`, `kill`)

### 1. Problem Statement
1. Launch two CPU-intensive background worker loops (`sha256sum /dev/zero`), starting Worker 1 with default priority (`NI = 0`) and Worker 2 with low priority (`nice -n 10`).
2. Identify the top CPU-consuming processes on the system using `ps` sorted by `-%cpu`.
3. Dynamically lower Worker 1's priority to `NI = 19` (`PR = 39`) using `renice` and throttle its disk I/O priority to Idle class using `ionice`.
4. Pause Worker 1 (`SIGSTOP`), resume it (`SIGCONT`), and finally terminate both workers cleanly (`SIGTERM`).

### 2. Expected Result
- Both workers appear at the top of `ps -eo pid,ppid,pri,ni,%cpu,stat,comm --sort=-%cpu`.
- After `renice -n 19`, Worker 1 shows `NI = 19` and receives significantly less CPU time than processes at `NI = 0` when CPU cores are contended.
- Sending `SIGSTOP` transitions Worker 1's state (`STAT`) to `T`, `SIGCONT` returns it to `R`, and `SIGTERM` terminates both cleanly.

### 3. Commands
```bash
# 1. Start two CPU-bound background workers
sha256sum /dev/zero >/dev/null 2>&1 &
W1_PID=$!
nice -n 10 sha256sum /dev/zero >/dev/null 2>&1 &
W2_PID=$!

# 2. Inspect top CPU consumers and their Priority (PRI/PR), Nice (NI), and State (STAT)
ps -eo pid,ppid,pri,ni,%cpu,stat, args --sort=-%cpu | head -n 6

# 3. Dynamically reprioritize Worker 1 to Nice +19 and Idle I/O class (3)
sudo renice -n 19 -p "$W1_PID"
sudo ionice -c 3 -p "$W1_PID"

# 4. Pause (SIGSTOP = 19), verify 'T' state, and Resume (SIGCONT = 18) Worker 1
kill -STOP "$W1_PID"
ps -o pid,stat,ni,comm -p "$W1_PID"
kill -CONT "$W1_PID"
ps -o pid,stat,ni,comm -p "$W1_PID"

# 5. Gracefully terminate both workers with SIGTERM (-15)
kill -15 "$W1_PID" "$W2_PID"
wait "$W1_PID" "$W2_PID" 2>/dev/null || true
```

### 4. Explanation
- `nice -n 10 <cmd>`: Launches a new process with an initial nice adjustment of `+10`.
- `renice -n 19 -p "$W1_PID"`: Modifies the scheduling nice value of an **already-running** PID (`-p`), user (`-u`), or process group (`-g`) to `+19` (lowest CPU scheduling weight).
- `kill -STOP` / `kill -CONT`: Freezes and unfreezes execution in kernel space without losing memory state.

### 5. Verification
```bash
# During SIGSTOP check:
#   PID STAT  NI COMMAND
# 15810 T     19 sha256sum

# After SIGTERM cleanup:
ps -p "$W1_PID","$W2_PID" || echo "Confirmed: Both runaway workers terminated cleanly"
```

### 6. Common Mistakes
- **Confusing `nice -10` with negative nice value `-10`:** In the `nice` command, `-n` is the flag for the adjustment, so `nice -10 cmd` is actually legacy shorthand for **`+10` (lower priority)**! To specify a negative nice value (`-10`, higher priority), you must write **`sudo nice -n -10 cmd`**.

---

## Q11 (Lab 11): Create, Enable, Manage, and Harden a Custom `systemd` Service Unit with Automatic Failure Recovery

### 1. Problem Statement
1. Create a lightweight daemon script `/usr/local/bin/health-watchdog.sh` that writes heartbeats to `/var/lib/health-watchdog/heartbeat.log` every 10 seconds and traps `SIGTERM` and `SIGHUP`.
2. Create a dedicated system user `watchdogsvc` and state directory `/var/lib/health-watchdog`.
3. Create a hardened `systemd` unit `/etc/systemd/system/health-watchdog.service` configured with `Restart=on-failure`, `RestartSec=3s`, `MemoryMax=64M`, `CPUQuota=20%`, and filesystem sandboxing (`ProtectSystem=strict`, `ProtectHome=true`, `PrivateTmp=true`, `NoNewPrivileges=true`).
4. Enable and start the service, then simulate an unexpected crash (`kill -9 <MAINPID>`) and verify `systemd` automatically respawns it within 3 seconds.

### 2. Expected Result
- `health-watchdog.service` starts cleanly as `active (running)` under user `watchdogsvc`.
- Killing the daemon with `kill -9` (abnormal exit code/signal) triggers `systemd`'s `Restart=on-failure` policy, incrementing `NRestarts` and spawning a new `Main PID` automatically after 3 seconds.

### 3. Commands
```bash
# 1. Create dedicated system service account
sudo useradd -r -M -s /sbin/nologin watchdogsvc || true

# 2. Create the daemon script with SIGHUP and SIGTERM signal traps
sudo tee /usr/local/bin/health-watchdog.sh > /dev/null << 'EOF'
#!/usr/bin/env bash
set -euo pipefail
trap 'echo "[$(date -Iseconds)] Reloaded configuration via SIGHUP";' HUP
trap 'echo "[$(date -Iseconds)] Received SIGTERM, shutting down cleanly"; exit 0' TERM

while true; do
    printf '[%s] LoadAvg: %s\n' "$(date -Iseconds)" "$(cat /proc/loadavg)" >> /var/lib/health-watchdog/heartbeat.log
    sleep 10 &
    wait $!
done
EOF
sudo chmod 0755 /usr/local/bin/health-watchdog.sh

# 3. Create the systemd unit file with automatic StateDirectory and sandboxing
sudo tee /etc/systemd/system/health-watchdog.service > /dev/null << 'EOF'
[Unit]
Description=Local System Health Watchdog Daemon
After=local-fs.target
StartLimitIntervalSec=120
StartLimitBurst=5

[Service]
Type=simple
User=watchdogsvc
Group=watchdogsvc
StateDirectory=health-watchdog
StateDirectoryMode=0750
ExecStart=/usr/local/bin/health-watchdog.sh
ExecReload=/bin/kill -HUP $MAINPID
Restart=on-failure
RestartSec=3s

# cgroup v2 Resource Limits
MemoryMax=64M
CPUQuota=20%

# Security Sandboxing
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true

[Install]
WantedBy=multi-user.target
EOF

# 4. Reload systemd, enable and start the unit
sudo systemctl daemon-reload
sudo systemctl enable --now health-watchdog.service

# 5. Simulate an unexpected crash with SIGKILL and watch systemd auto-recover after 3s
OLD_PID=$(systemctl show -p MainPID --value health-watchdog.service)
sudo kill -9 "$OLD_PID"
sleep 4
```

### 4. Explanation
- `StateDirectory=health-watchdog`: A modern `systemd.exec` directive that automatically creates `/var/lib/health-watchdog` owned by `User=watchdogsvc` with mode `0750` and automatically grants write access to that path even when `ProtectSystem=strict` mounts the rest of the root filesystem read-only inside the service's mount namespace!
- `Restart=on-failure` & `RestartSec=3s`: Automatically restarts the service if the main process exits with a non-zero exit code or is terminated by an uncaught signal (`SIGKILL`, `SIGSEGV`, `SIGABRT`), waiting 3 seconds before respawning.

### 5. Verification
```bash
systemctl status health-watchdog.service
NEW_PID=$(systemctl show -p MainPID --value health-watchdog.service)
RESTARTS=$(systemctl show -p NRestarts --value health-watchdog.service)
echo "Old PID: $OLD_PID -> New Respawned PID: $NEW_PID (Automatic Restarts: $RESTARTS)"

sudo tail -n 5 /var/lib/health-watchdog/heartbeat.log
```

### 6. Common Mistakes
- **Testing `Restart=on-failure` with `systemctl stop <service>`:** Running `systemctl stop` is an explicit administrative stop, so `systemd` never triggers `Restart=on-failure`. To test crash recovery, send `kill -9` directly to the daemon's `MainPID`.
- **Forgetting `systemctl daemon-reload` after editing a unit file:** `systemd` caches parsed unit files in memory; edits on disk are not applied until `systemctl daemon-reload` runs.

---

## Q12 (Lab 12): Query, Filter, and Configure Persistent System Logs Using `journalctl`, `journald.conf`, and `logrotate`

### 1. Problem Statement
1. Configure `systemd-journald` to store binary journals persistently on disk under `/var/log/journal` with a maximum disk cap of `500M`.
2. Query the journal using `journalctl` to filter logs by:
   - The `health-watchdog.service` unit since 1 hour ago.
   - Only `err` (`3`) through `emerg` (`0`) priority messages from the current boot (`-b 0`).
   - Structured JSON output (`-o json-pretty`).
3. Configure and force-execute a `logrotate` rule `/etc/logrotate.d/health-watchdog` to rotate `/var/lib/health-watchdog/*.log` daily, keep 7 compressed rotations, and signal `health-watchdog.service` upon rotation.

### 2. Expected Result
- `/var/log/journal/<machine-id>/system.journal` exists on disk and `journalctl --disk-usage` reports persistent storage capped at `500.0M`.
- Running `logrotate -f /etc/logrotate.d/health-watchdog` rotates `heartbeat.log` and reloads the daemon without error.

### 3. Commands
```bash
# 1. Enable persistent journald storage with a 500M cap via a drop-in configuration
sudo mkdir -p /etc/systemd/journald.conf.d /var/log/journal
sudo tee /etc/systemd/journald.conf.d/persistent-cap.conf > /dev/null << 'EOF'
[Journal]
Storage=persistent
Compress=yes
SystemMaxUse=500M
SystemMaxFileSize=50M
EOF

sudo systemd-tmpfiles --create --prefix /var/log/journal
sudo systemctl restart systemd-journald
sudo journalctl --flush

# 2. High-precision journalctl filtering queries
sudo journalctl -u health-watchdog.service --since "1 hour ago" --no-pager
sudo journalctl -b 0 -p err..emerg --no-pager
sudo journalctl -u health-watchdog.service -n 1 -o json-pretty --no-pager

# 3. Create a logrotate rule for /var/lib/health-watchdog/*.log
sudo tee /etc/logrotate.d/health-watchdog > /dev/null << 'EOF'
/var/lib/health-watchdog/*.log {
    daily
    missingok
    rotate 7
    compress
    notifempty
    su watchdogsvc watchdogsvc
    create 0640 watchdogsvc watchdogsvc
    postrotate
        /usr/bin/systemctl reload health-watchdog.service >/dev/null 2>&1 || true
    endscript
}
EOF

# 4. Validate (-d) and force (-f) immediate rotation
sudo logrotate -d /etc/logrotate.d/health-watchdog
sudo logrotate -vf /etc/logrotate.d/health-watchdog
```

### 4. Explanation
- `journalctl --flush`: Instructs `systemd-journald` to move any early-boot volatile logs from `/run/log/journal` into persistent `/var/log/journal`.
- `-b 0 -p err..emerg`: Filters only messages from the current boot (`-b 0`; previous boot is `-b -1`) with syslog severity `3` (`err`), `2` (`crit`), `1` (`alert`), or `0` (`emerg`).
- `su watchdogsvc watchdogsvc` in `logrotate`: Required whenever rotating logs inside a directory owned by a non-root user (`watchdogsvc`), preventing symlink privilege escalation attacks during `logrotate` runs.

### 5. Verification
```bash
sudo journalctl --disk-usage
sudo journalctl --verify
ls -la /var/lib/health-watchdog/
# Shows both heartbeat.log (new active file) and heartbeat.log.1.gz (compressed rotated archive)
```

### 6. Common Mistakes
- **Omitting `su <user> <group>` in `/etc/logrotate.d/` when the target directory is not owned by `root`:** Modern `logrotate` refuses to rotate files in a non-root-owned directory with `error: skipping "...log" because parent directory has insecure permissions (It's world writable or writable by group which is not "root") Set "su" directive in config file` unless `su <owner> <group>` is explicitly declared.

---

## Q13 (Lab 13): Configure User/System `cron` Jobs, `at` Jobs, and a `systemd` Timer Unit with `flock` Concurrency Protection

### 1. Problem Statement
1. Create a maintenance script `/usr/local/bin/disk-snapshot-report.sh` that appends disk usage stats to `/var/log/disk-snapshot.log`.
2. Schedule a system cron job in `/etc/cron.d/disk-snapshot` to run every 15 minutes (`*/15 * * * *`) as `root`, protected by `flock -n` so overlapping runs can never stack up.
3. Schedule a one-time `at` job to run 5 minutes from now (`now + 5 minutes`) and inspect/remove it from the `at` queue (`atq` / `atrm`).
4. Create an equivalent modern `systemd` timer unit (`disk-snapshot.timer` + `disk-snapshot.service`) with `OnCalendar=*:0/15` and `Persistent=true`.

### 2. Expected Result
- `/etc/cron.d/disk-snapshot` is active with `0644` permissions and `flock -n` locking.
- `systemctl list-timers disk-snapshot.timer` displays the next and last trigger timestamps.

### 3. Commands
```bash
# 1. Create the maintenance report script
sudo tee /usr/local/bin/disk-snapshot-report.sh > /dev/null << 'EOF'
#!/usr/bin/env bash
set -euo pipefail
printf '=== Snapshot %s ===\n' "$(date -Iseconds)" >> /var/log/disk-snapshot.log
df -hT -x tmpfs -x devtmpfs >> /var/log/disk-snapshot.log
EOF
sudo chmod 0755 /usr/local/bin/disk-snapshot-report.sh

# 2. Create a system cron drop-in in /etc/cron.d/ with flock -n concurrency lock
sudo tee /etc/cron.d/disk-snapshot > /dev/null << 'EOF'
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
*/15 * * * * root /usr/bin/flock -n /run/lock/disk-snapshot.lock /usr/local/bin/disk-snapshot-report.sh
EOF
sudo chmod 0644 /etc/cron.d/disk-snapshot

# 3. Schedule, inspect, and cancel a one-time 'at' job (if atd is installed/running)
if command -v at >/dev/null 2>&1; then
    sudo systemctl enable --now atd 2>/dev/null || true
    echo "/usr/local/bin/disk-snapshot-report.sh" | sudo at now + 5 minutes
    sudo atq
fi

# 4. Create the systemd oneshot service and companion timer unit
sudo tee /etc/systemd/system/disk-snapshot.service > /dev/null << 'EOF'
[Unit]
Description=Generate Local Disk Utilization Snapshot Report

[Service]
Type=oneshot
ExecStart=/usr/local/bin/disk-snapshot-report.sh
EOF

sudo tee /etc/systemd/system/disk-snapshot.timer > /dev/null << 'EOF'
[Unit]
Description=Run Disk Snapshot Report Every 15 Minutes

[Timer]
OnCalendar=*:0/15
Persistent=true
RandomizedDelaySec=10s

[Install]
WantedBy=timers.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now disk-snapshot.timer
```

### 4. Explanation
- `/etc/cron.d/disk-snapshot`: Unlike user crontabs (`crontab -e`), files in `/etc/cron.d/` and `/etc/crontab` have a **6th field before the command specifying the username (`root`)** under which the job runs.
- `OnCalendar=*:0/15`: `systemd.time` calendar specification matching every hour at minutes `:00`, `:15`, `:30`, and `:45` (verifiable with `systemd-analyze calendar "*:0/15"`).
- `Persistent=true`: Stores the last trigger timestamp on disk so if the machine was powered off during a scheduled window, the job triggers immediately on boot (replacing `anacron`).

### 5. Verification
```bash
# Validate the systemd calendar expression and check active timer schedule
systemd-analyze calendar "*:0/15"
systemctl list-timers disk-snapshot.timer

# Trigger the oneshot service manually and verify the log output
sudo systemctl start disk-snapshot.service
sudo tail -n 10 /var/log/disk-snapshot.log
```

### 6. Common Mistakes
- **Forgetting the username field (`root`) in `/etc/cron.d/` files:** If you copy a 5-field line from `crontab -e` (`*/15 * * * * /usr/local/bin/script.sh`) into `/etc/cron.d/`, `crond` interprets `/usr/local/bin/script.sh` as the **username**, and the job silently fails with `Error: bad username; while reading /etc/cron.d/...`.
- **Enabling `.service` instead of `.timer`:** For scheduled `systemd` timer jobs, you enable and start `<name>.timer` (`WantedBy=timers.target`), and leave `<name>.service` without an `[Install]` section so the timer triggers it on schedule.

---

## Q14 (Lab 14): `[DISPOSABLE VM ONLY]` Partition a Raw Virtual Disk Using `fdisk` (MBR) and `parted` (GPT), Format with `ext4` and `XFS`, and Configure Persistent UUID Mounts in `/etc/fstab`

### 1. Problem Statement
> **[DISPOSABLE VM ONLY]** — Execute only on unallocated scratch virtual disks (`/dev/sdb` and `/dev/sdc`) inside a disposable Linux VM!

1. On `/dev/sdb` (scratch disk 1), initialize an **MBR (`dos`)** partition table using `fdisk`/`sfdisk`, create a 2 GiB primary partition `/dev/sdb1`, and format it as **`ext4`** with filesystem label `APP_EXT4`.
2. On `/dev/sdc` (scratch disk 2), initialize a **GPT** partition table using `parted`, create a 2 GiB partition `/dev/sdc1` with optimal 1 MiB sector alignment, and format it as **`XFS`** with filesystem label `DATA_XFS`.
3. Extract the filesystem UUIDs using `blkid`, configure persistent mounts at `/mnt/app_ext4` and `/mnt/data_xfs` in `/etc/fstab` using `UUID=` and `nofail`, reload `systemd` mount units, and mount both with `mount -a`.

### 2. Expected Result
- `lsblk -f /dev/sdb /dev/sdc` shows `/dev/sdb1` (`ext4`, label `APP_EXT4`) mounted at `/mnt/app_ext4` and `/dev/sdc1` (`xfs`, label `DATA_XFS`) mounted at `/mnt/data_xfs`.
- `findmnt --verify` passes with `0 parse errors, 0 errors, 0 warnings`.

### 3. Commands
```bash
# [DISPOSABLE VM ONLY] Verify /dev/sdb and /dev/sdc have no existing partitions or mounts
lsblk /dev/sdb /dev/sdc

# 1. Initialize MBR (dos) on /dev/sdb and create a 2GiB primary Linux partition (/dev/sdb1)
sudo parted -s /dev/sdb mklabel msdos
sudo parted -s -a optimal /dev/sdb mkpart primary ext4 1MiB 2049MiB
sudo partprobe /dev/sdb
sudo udevadm settle

# 2. Initialize GPT on /dev/sdc and create a 2GiB partition (/dev/sdc1)
sudo parted -s /dev/sdc mklabel gpt
sudo parted -s -a optimal /dev/sdc mkpart data_part xfs 1MiB 2049MiB
sudo partprobe /dev/sdc
sudo udevadm settle

# 3. Format /dev/sdb1 as ext4 and /dev/sdc1 as XFS with labels
sudo mkfs.ext4 -L APP_EXT4 /dev/sdb1
sudo mkfs.xfs -f -L DATA_XFS /dev/sdc1

# 4. Create mount points and append persistent UUID entries to /etc/fstab
sudo mkdir -p /mnt/app_ext4 /mnt/data_xfs
UUID_EXT4=$(sudo blkid -s UUID -o value /dev/sdb1)
UUID_XFS=$(sudo blkid -s UUID -o value /dev/sdc1)

sudo tee -a /etc/fstab > /dev/null << EOF
UUID=${UUID_EXT4}  /mnt/app_ext4  ext4  defaults,nofail,nodev,nosuid  0 2
UUID=${UUID_XFS}   /mnt/data_xfs  xfs   defaults,nofail,nodev,nosuid  0 0
EOF

# 5. Reload systemd mount generator, verify /etc/fstab syntax, and mount all
sudo systemctl daemon-reload
sudo findmnt --verify --verbose
sudo mount -a
```

### 4. Explanation
- `-a optimal` & starting at `1MiB`: Ensures 4K physical sector and RAID/SSD erase-block alignment (starting at sector 2048 instead of legacy sector 63).
- `partprobe` & `udevadm settle`: Forces the kernel to re-read the updated partition tables (`BLKPG` / `BLKRRPART` ioctl) and waits until `/dev/sdb1`, `/dev/sdc1`, and `/dev/disk/by-uuid/*` symlinks are created by `udevd`.
- `UUID=...` in `/etc/fstab`: Device names like `/dev/sdb1` can shift to `/dev/sdc1` across reboots if disks are added/removed on the PCI/SCSI bus, whereas the filesystem `UUID` stored in the superblock is immutable.
- Field 6 (`fs_passno`): Set to `2` for `ext4` non-root filesystems (`e2fsck` at boot) and `0` for `XFS` (because `fsck.xfs` is a no-op; XFS replays its journal automatically on mount).

### 5. Verification
```bash
lsblk -o NAME,PTTYPE,FSTYPE,LABEL,SIZE,UUID,MOUNTPOINT /dev/sdb /dev/sdc
df -hT /mnt/app_ext4 /mnt/data_xfs
```

### 6. Common Mistakes
- **Rebooting without testing `sudo mount -a` and `sudo findmnt --verify` first:** Any typo in `/etc/fstab` (such as a misspelled UUID or `xfs` written as `xsf`) will halt the server in Emergency Mode on the next reboot if `nofail` was omitted.

---

## Q15 (Lab 15): `[DISPOSABLE VM ONLY]` Create an LVM Storage Pool from Scratch (`pvcreate`, `vgcreate`, `lvcreate`) and Mount It Persistently

### 1. Problem Statement
> **[DISPOSABLE VM ONLY]** — Execute on unallocated scratch virtual disks (`/dev/sdd` and `/dev/sde`) inside a disposable Linux VM!

1. Initialize `/dev/sdd` and `/dev/sde` (each 5 GiB) as LVM Physical Volumes (`pvcreate`).
2. Create a Volume Group named `vg_storage` with a Physical Extent (PE) size of `16 MiB` spanning both `/dev/sdd` and `/dev/sde`.
3. Create two Logical Volumes inside `vg_storage`:
   - `lv_logs` with an exact size of `2 GiB` formatted as `ext4`, mounted at `/mnt/lv_logs`.
   - `lv_database` with a size of `128` Physical Extents (`128 * 16 MiB = 2 GiB`) formatted as `XFS`, mounted at `/mnt/lv_database`.
4. Configure both mounts persistently in `/etc/fstab` and verify with `mount -a`.

### 2. Expected Result
- `pvs` shows `/dev/sdd` and `/dev/sde` assigned to `vg_storage`.
- `vgs vg_storage` shows a `16.00m` PE size and two active LVs.
- `lvs vg_storage` lists `lv_logs` (`2.00g`) and `lv_database` (`2.00g`), both mounted and verified via `df -hT`.

### 3. Commands
```bash
# [DISPOSABLE VM ONLY]
# 1. Initialize Physical Volumes on /dev/sdd and /dev/sde
sudo pvcreate /dev/sdd /dev/sde

# 2. Create Volume Group 'vg_storage' with 16 MiB Physical Extent (-s 16M)
sudo vgcreate -s 16M vg_storage /dev/sdd /dev/sde

# 3. Create 'lv_logs' using -L (size in GiB) and 'lv_database' using -l (count of Physical Extents)
sudo lvcreate -L 2G -n lv_logs vg_storage
sudo lvcreate -l 128 -n lv_database vg_storage

# 4. Format lv_logs with ext4 and lv_database with XFS
sudo mkfs.ext4 -L LV_LOGS /dev/vg_storage/lv_logs
sudo mkfs.xfs -L LV_DB /dev/vg_storage/lv_database

# 5. Create mount points and add persistent entries in /etc/fstab using /dev/mapper/ paths
sudo mkdir -p /mnt/lv_logs /mnt/lv_database

sudo tee -a /etc/fstab > /dev/null << 'EOF'
/dev/mapper/vg_storage-lv_logs      /mnt/lv_logs      ext4  defaults,nofail  0 2
/dev/mapper/vg_storage-lv_database  /mnt/lv_database  xfs   defaults,nofail  0 0
EOF

sudo systemctl daemon-reload
sudo mount -a
```

### 4. Explanation
- `pvcreate /dev/sdd /dev/sde`: Writes the LVM2 Physical Volume label and metadata area (`MDA`) to the start of each block device.
- `vgcreate -s 16M vg_storage ...`: Pools the PVs into a Volume Group and sets the allocation granularity (Physical Extent size) to `16 MiB` (default is `4 MiB`).
- `lvcreate -L 2G` vs `lvcreate -l 128`: Uppercase `-L` specifies size in bytes/MiB/GiB (`2G`), whereas lowercase `-l` specifies the exact number of Physical Extents (`128 extents * 16 MiB/extent = 2048 MiB = 2 GiB`, or percentages like `-l 50%FREE`).

### 5. Verification
```bash
sudo pvs
sudo vgs -o +vg_extent_size vg_storage
sudo lvs vg_storage
df -hT /mnt/lv_logs /mnt/lv_database
```

### 6. Common Mistakes
- **Confusing `-L` (size in bytes/GiB) with `-l` (number of extents) during exams like RHCSA:** If an exam prompt asks for a Logical Volume of **"50 extents"** and you type `lvcreate -L 50M` instead of `lvcreate -l 50`, your LV will have the wrong size if the VG's extent size is `8M` or `16M`!

---

## Q16 (Lab 16): `[DISPOSABLE VM ONLY]` Extend an `ext4` and an `XFS` LVM Logical Volume Online Without Unmounting

### 1. Problem Statement
> **[DISPOSABLE VM ONLY]** — Uses the `vg_storage` Volume Group created in Lab 15.

While both `/mnt/lv_logs` (`ext4`) and `/mnt/lv_database` (`XFS`) remain mounted and actively holding data files:
1. Create test payload files inside both mounts and record their `sha256sum`.
2. Extend `lv_logs` (`ext4`) online by `+1 GiB` (from `2 GiB` to `3 GiB`) using the two-step method (`lvextend` + `resize2fs`).
3. Extend `lv_database` (`XFS`) online by `+2 GiB` (from `2 GiB` to `4 GiB`) using `lvextend` + `xfs_growfs` (and demonstrate the single-command `lvextend -r` syntax).
4. Verify both filesystems reflect the expanded sizes immediately and the test payload hashes are unchanged.

### 2. Expected Result
- `/mnt/lv_logs` grows online from `2.0G` to `3.0G` and `/mnt/lv_database` grows online from `2.0G` to `4.0G` with zero downtime and zero data corruption.

### 3. Commands
```bash
# [DISPOSABLE VM ONLY]
# 1. Create active data payloads on both mounted filesystems
echo "ext4 live transaction log data" | sudo tee /mnt/lv_logs/active.log
echo "xfs live database table data"   | sudo tee /mnt/lv_database/table.dat
sha256sum /mnt/lv_logs/active.log /mnt/lv_database/table.dat > /tmp/pre_extend.sha256

# 2. Extend ext4 LV online by +1G and resize the ext4 superblock online
sudo lvextend -L +1G /dev/vg_storage/lv_logs
sudo resize2fs /dev/vg_storage/lv_logs

# 3. Extend XFS LV online by +2G and grow the mounted XFS filesystem online
sudo lvextend -L +2G /dev/vg_storage/lv_database
sudo xfs_growfs /mnt/lv_database
# (Note: 'sudo lvextend -r -L +2G /dev/vg_storage/lv_database' performs both steps in one command)
```

### 4. Explanation
- `lvextend -L +1G`: The **`+`** prefix is critical—it adds `1 GiB` to the current size. (Without `+`, `lvextend -L 3G` sets the absolute target size to `3 GiB`).
- `resize2fs /dev/vg_storage/lv_logs`: Grows the `ext4` filesystem online to fill 100% of the newly expanded Logical Volume block device.
- `xfs_growfs /mnt/lv_database`: Instructs the kernel XFS driver to allocate new Allocation Groups (`AGs`) across the expanded block device while mounted.

### 5. Verification
```bash
df -hT /mnt/lv_logs /mnt/lv_database
# Filesystem                          Type  Size  Used Avail Use% Mounted on
# /dev/mapper/vg_storage-lv_logs      ext4  2.9G   24K  2.8G   1% /mnt/lv_logs
# /dev/mapper/vg_storage-lv_database  xfs   4.0G   61M  4.0G   2% /mnt/lv_database

sha256sum -c /tmp/pre_extend.sha256
# /mnt/lv_logs/active.log: OK
# /mnt/lv_database/table.dat: OK
```

### 6. Common Mistakes
- **Running `lvextend -L +1G` and forgetting to resize the filesystem:** `lvs` will report `3.00g`, while `df -h` will still report `2.0G` because the filesystem superblock has not been expanded to claim the new blocks. Always pass **`-r` (`--resizefs`)** to `lvextend` so LVM resizes the filesystem automatically!

---

## Q17 (Lab 17): `[DISPOSABLE VM ONLY]` Safely Shrink/Reduce an `ext4` LVM Logical Volume Offline (`umount`, `e2fsck -f`, `resize2fs`, `lvreduce`)

### 1. Problem Statement
> **[DISPOSABLE VM ONLY]** — Uses `/dev/vg_storage/lv_logs` (`ext4`, currently `3 GiB` from Lab 16).

Safely shrink `/dev/vg_storage/lv_logs` (`ext4`) from `3 GiB` down to `1.5 GiB` (`1536M`) without losing any files inside `/mnt/lv_logs`, then remount and verify data integrity.

### 2. Expected Result
- `/dev/vg_storage/lv_logs` and its `ext4` filesystem are cleanly reduced to `1.5 GiB`, remounted at `/mnt/lv_logs`, and `/mnt/lv_logs/active.log` passes checksum verification.

### 3. Commands
```bash
# [DISPOSABLE VM ONLY]
# 1. Verify current used space is well below the 1.5G target size
df -hT /mnt/lv_logs

# 2. Unmount the ext4 filesystem (ext4 CANNOT be shrunk online!)
sudo umount /mnt/lv_logs

# 3. Force a mandatory full filesystem check before shrinking
sudo e2fsck -f /dev/vg_storage/lv_logs

# 4. Shrink the ext4 filesystem FIRST, then reduce the Logical Volume block device SECOND
# (Or run 'sudo lvreduce -r -L 1536M /dev/vg_storage/lv_logs' which executes both in the safe order)
sudo resize2fs /dev/vg_storage/lv_logs 1536M
sudo lvreduce -y -L 1536M /dev/vg_storage/lv_logs

# 5. Run a post-shrink consistency check and remount
sudo e2fsck -f /dev/vg_storage/lv_logs
sudo mount /mnt/lv_logs
```

### 4. Explanation
- `umount /mnt/lv_logs`: The Linux kernel does not support online shrinking of `ext4`; the filesystem must be unmounted so `resize2fs` can relocate any inodes or data blocks sitting near the end of the block device toward the beginning of the volume.
- `e2fsck -f`: Forces (`-f`) a full 5-pass consistency check even if the journal says the filesystem is clean. `resize2fs` refuses to shrink a filesystem unless `e2fsck -f` was just completed.
- `resize2fs ... 1536M` **before** `lvreduce -L 1536M`: The filesystem **must** release the upper blocks before LVM removes the Physical Extents from the Logical Volume.

### 5. Verification
```bash
sudo lvs /dev/vg_storage/lv_logs
df -hT /mnt/lv_logs
sha256sum -c /tmp/pre_extend.sha256
```

### 6. Common Mistakes
- **Attempting to shrink an XFS filesystem:** `XFS` does not support shrinking at all! The only way to shrink an XFS volume is to back up the data (`xfsdump` or `tar`), recreate a smaller LV with `mkfs.xfs`, and restore (`xfsrestore` or `tar`).
- **Running `lvreduce` before `resize2fs`:** Truncates the block device while the `ext4` superblock still references block groups past the end of the LV, corrupting the filesystem immediately.

---

## Q18 (Lab 18): `[DISPOSABLE VM ONLY]` Create and Activate a Dedicated Swap Partition and a Swap File (`dd`, `chmod 600`, `mkswap`, `swapon`) and Tune `vm.swappiness`

### 1. Problem Statement
> **[DISPOSABLE VM ONLY]**

1. Create a `1 GiB` LVM Logical Volume `/dev/vg_storage/lv_swap` to serve as a dedicated Swap volume, format it with `mkswap -L SWAP_LV`, and activate it at priority `10`.
2. Create a `512 MiB` Swap file at `/swapfile_extra` using `dd` (never `fallocate` on XFS/ext4 holes), lock its permissions to `0600`, format it with `mkswap`, and activate it at priority `5`.
3. Persist both swap devices in `/etc/fstab` and tune `vm.swappiness = 10` persistently in `/etc/sysctl.d/99-swap.conf`.

### 2. Expected Result
- `swapon --show` lists both `/dev/dm-*` (`lv_swap`, priority `10`) and `/swapfile_extra` (`512M`, priority `5`).
- `sysctl vm.swappiness` returns `vm.swappiness = 10`.

### 3. Commands
```bash
# [DISPOSABLE VM ONLY]
# 1. Create a 1 GiB Swap Logical Volume and format it as swap
sudo lvcreate -L 1G -n lv_swap vg_storage
sudo mkswap -L SWAP_LV /dev/vg_storage/lv_swap

# 2. Create a contiguous 512 MiB Swap file using dd, set 0600 permissions, and format it
sudo dd if=/dev/zero of=/swapfile_extra bs=1M count=512 status=progress
sudo chmod 0600 /swapfile_extra
sudo chown root:root /swapfile_extra
sudo mkswap /swapfile_extra

# 3. Persist both swap targets in /etc/fstab with explicit priorities (pri=)
SWAP_UUID=$(sudo blkid -s UUID -o value /dev/vg_storage/lv_swap)
sudo tee -a /etc/fstab > /dev/null << EOF
UUID=${SWAP_UUID}  none  swap  defaults,pri=10  0 0
/swapfile_extra    none  swap  defaults,pri=5   0 0
EOF

# 4. Activate all swap entries from /etc/fstab
sudo swapon -a

# 5. Persistently tune vm.swappiness to 10
echo "vm.swappiness = 10" | sudo tee /etc/sysctl.d/99-swap.conf
sudo sysctl --system
```

### 4. Explanation
- Why `dd if=/dev/zero` instead of `fallocate` for swap files: On `XFS` and certain `ext4` configurations, `fallocate` creates unwritten preallocated extents that the kernel's direct swap subsystem (`swapon`) rejects with `swapon: /swapfile: swapon failed: Invalid argument` (`swapon(8)` explicitly warns against using `fallocate`). `dd` writes real allocated zeroed blocks.
- `chmod 0600 /swapfile_extra`: Mandatory because swap holds raw process memory pages (including credentials and keys); `swapon` warns or refuses world-readable (`0644`) swap files.
- `pri=10` vs `pri=5`: The kernel swaps out pages to the highest-priority swap area first (or stripes across swap areas if they share the exact same priority).

### 5. Verification
```bash
swapon --show
# NAME            TYPE      SIZE USED PRIO
# /dev/dm-4       partition   1G   0B   10
# /swapfile_extra file      512M   0B    5

free -mh
sysctl vm.swappiness
```

### 6. Common Mistakes
- **Forgetting `chmod 0600` on `/swapfile`:** Leaves raw virtual memory pages readable by any local user and triggers `swapon: /swapfile: insecure permissions 0644, 0600 suggested`.

---

## Q19 (Lab 19): `[DISPOSABLE VM ONLY]` Simulate and Repair Filesystem Metadata Corruption (`e2fsck` / `xfs_repair`) and Recover from an `/etc/fstab` Emergency Mode Boot Failure

### 1. Problem Statement
> **[DISPOSABLE VM ONLY]** — Uses `/dev/sdb1` (`ext4`) and `/dev/sdc1` (`XFS`) from Lab 14.

1. Unmount `/mnt/app_ext4` (`/dev/sdb1`) and `/mnt/data_xfs` (`/dev/sdc1`).
2. Run a non-destructive read-only check (`e2fsck -n` and `xfs_repair -n`), then perform a full repair (`e2fsck -fy /dev/sdb1` and `xfs_repair /dev/sdc1`).
3. Inspect how an invalid UUID in `/etc/fstab` without `nofail` triggers a boot failure in `findmnt --verify` / Emergency Mode, and demonstrate the exact commands used inside the Emergency Mode root shell to recover.

### 2. Expected Result
- Both `e2fsck -fy /dev/sdb1` and `xfs_repair /dev/sdc1` complete cleanly with exit code `0`.
- `findmnt --verify` catches a bad `/etc/fstab` line before rebooting, and the `/etc/fstab` recovery workflow restores normal mount operation.

### 3. Commands
```bash
# [DISPOSABLE VM ONLY]
# 1. Unmount both filesystems before running filesystem repair utilities!
sudo umount /mnt/app_ext4 /mnt/data_xfs

# 2. Dry-run check (-n) followed by full repair on ext4 (/dev/sdb1)
sudo e2fsck -n /dev/sdb1
sudo e2fsck -fy /dev/sdb1

# 3. Dry-run check (-n) followed by full repair on XFS (/dev/sdc1)
sudo xfs_repair -n /dev/sdc1
sudo xfs_repair /dev/sdc1

# 4. Remount both cleanly
sudo mount -a

# 5. Simulate catching a broken /etc/fstab entry BEFORE rebooting
echo "UUID=00000000-dead-beef-0000-000000000000 /mnt/broken xfs defaults 0 0" | sudo tee -a /etc/fstab
sudo findmnt --verify || echo "Detected broken fstab entry before reboot!"

# 6. Emergency Mode Recovery sequence (remove bad line, reload systemd, mount -a)
sudo sed -i '/00000000-dead-beef/d' /etc/fstab
sudo systemctl daemon-reload
sudo findmnt --verify
sudo mount -a
```

### 4. Explanation
- **CRITICAL Rule:** Never run `e2fsck -y` or `xfs_repair` on a **read-write mounted** filesystem! Having both the kernel VFS cache and user-space `fsck` writing to the superblock simultaneously causes catastrophic filesystem corruption.
- `e2fsck -fy /dev/sdb1`: `-f` forces checking even if the superblock appears clean; `-y` automatically answers `yes` to repair prompts across passes 1–5 (inodes, directories, connectivity, reference counts, block/inode bitmaps). If the primary superblock on `ext4` is damaged, list backup superblocks with `dumpe2fs /dev/sdb1 | grep -i superblock` and pass `-b 32768`.
- `xfs_repair /dev/sdc1`: Rebuilds corrupt XFS B+ trees, allocation groups, and free-space maps. (Only in extreme emergencies where the XFS dirty log cannot be replayed by mounting can `xfs_repair -L` be used to zero the log).

### 5. Verification
```bash
sudo findmnt --verify --verbose
df -hT /mnt/app_ext4 /mnt/data_xfs
```

### 6. Common Mistakes
- **Editing `/etc/fstab` in Emergency Mode and forgetting `systemctl daemon-reload`:** Because `systemd` uses generated `.mount` units in `/run/systemd/generator/`, running `mount -a` or `systemctl default` after editing `/etc/fstab` without running `systemctl daemon-reload` still uses the old cached broken mount unit!

---

## Q20 (Lab 20): Diagnose and Fix an SELinux Security Context Denial on a Custom Data Directory Using `ausearch`, `semanage fcontext`, and `restorecon`

### 1. Problem Statement
On an SELinux-enabled Linux server (RHEL / Rocky / AlmaLinux with `Enforcing` mode):
1. Create a non-standard directory `/custom_web/html` and place an `index.html` file inside it (or move a file from `/tmp/index.html` into `/custom_web/html/`).
2. Inspect its default SELinux label (`default_t` or `user_tmp_t`) with `ls -Z` and compare it against `/var/www/html` (`httpd_sys_content_t`).
3. Use `semanage fcontext` to persistently map `/custom_web(/.*)?` to `httpd_sys_content_t` in the local SELinux policy database, apply the context recursively with `restorecon -Rv`, and verify how `ausearch -m AVC -ts recent` is used to audit denials.

### 2. Expected Result
- `ls -dZ /custom_web /custom_web/html /custom_web/html/index.html` shows `httpd_sys_content_t` on the entire hierarchy.
- `semanage fcontext -l -C` lists the local customization `/custom_web(/.*)? -> system_u:object_r:httpd_sys_content_t:s0` so it survives full filesystem relabels (`/.autorelabel`).

### 3. Commands
```bash
# 1. Verify SELinux status and create the custom directory with a moved file from /tmp
getenforce
sudo mkdir -p /custom_web/html
echo "<h1>SELinux Custom Root</h1>" > /tmp/index.html
sudo mv /tmp/index.html /custom_web/html/index.html

# 2. Inspect the wrong SELinux context inherited from / (default_t) and /tmp (user_tmp_t)
ls -dZ /custom_web /custom_web/html /custom_web/html/index.html

# 3. Query recent AVC denials in the audit log (if a confined daemon tried to read it)
sudo ausearch -m AVC,USER_AVC -ts recent 2>/dev/null || true

# 4. Register a persistent file context rule in the SELinux policy database
sudo semanage fcontext -a -t httpd_sys_content_t '/custom_web(/.*)?'

# 5. Apply the policy contexts from file_contexts.local onto the filesystem inodes
sudo restorecon -Rv /custom_web
```

### 4. Explanation
- `mv /tmp/index.html /custom_web/html/index.html`: Moving a file within the same filesystem preserves its original inode and its `user_tmp_t` extended attribute (`security.selinux`), which a confined service domain like `httpd_t` is forbidden from reading.
- `semanage fcontext -a -t httpd_sys_content_t '/custom_web(/.*)?'`: Writes a permanent regular-expression rule into `/etc/selinux/targeted/contexts/files/file_contexts.local` matching `/custom_web` and all files/subdirectories underneath it.
- `restorecon -Rv /custom_web`: Reads the compiled SELinux file context database and resets (`-R` recursive, `-v` verbose) the `security.selinux` extended attributes on disk to match policy.

### 5. Verification
```bash
ls -dZ /custom_web /custom_web/html /custom_web/html/index.html
# unconfined_u:object_r:httpd_sys_content_t:s0 /custom_web
# unconfined_u:object_r:httpd_sys_content_t:s0 /custom_web/html
# unconfined_u:object_r:httpd_sys_content_t:s0 /custom_web/html/index.html

sudo semanage fcontext -l -C
# SELinux fcontext    type               Context
# /custom_web(/.*)?   all files          system_u:object_r:httpd_sys_content_t:s0
```

### 6. Common Mistakes
- **Using `chcon -R -t httpd_sys_content_t /custom_web` without `semanage fcontext`:** `chcon` directly modifies the file's extended attribute on disk without updating the SELinux policy database. The moment anyone runs `restorecon` or a system update triggers a filesystem relabel, your `chcon` label is overwritten back to `default_t` and the production service breaks!
- **Relative path in `semanage fcontext`:** Always pass the **full absolute path** (`'/custom_web(/.*)?'`), never a relative path (`'custom_web(/.*)?'`).

---

## Q21 (Lab 21): Inspect, Load, Unload, and Persistently Configure Parameters for a Loadable Kernel Module (`lsmod`, `modinfo`, `modprobe`, `/etc/modprobe.d/`)

### 1. Problem Statement
1. List currently loaded kernel modules (`lsmod`) and inspect the metadata, file location, and supported parameters (`parm:`) of the `loop` (loopback block device) kernel module using `modinfo loop`.
2. Configure the `loop` module to persistently create a maximum of `16` loop devices (`max_loop=16`) via `/etc/modprobe.d/loop-options.conf`.
3. Configure `/etc/modprobe.d/blacklist-floppy.conf` to completely blacklist and block loading of the legacy `floppy` kernel module.
4. Load the `loop` module with `modprobe` and verify the active kernel module parameter value inside `/sys/module/loop/parameters/max_loop`.

### 2. Expected Result
- `/etc/modprobe.d/loop-options.conf` and `/etc/modprobe.d/blacklist-floppy.conf` are configured cleanly.
- `cat /sys/module/loop/parameters/max_loop` outputs `16`.

### 3. Commands
```bash
# 1. Inspect currently loaded modules and query metadata/parameters for the 'loop' module
lsmod | head -n 10
modinfo loop

# 2. Configure persistent module parameters for 'loop' in /etc/modprobe.d/
sudo tee /etc/modprobe.d/loop-options.conf > /dev/null << 'EOF'
options loop max_loop=16
EOF

# 3. Persistently blacklist and disable the legacy 'floppy' kernel module
sudo tee /etc/modprobe.d/blacklist-floppy.conf > /dev/null << 'EOF'
blacklist floppy
install floppy /bin/false
EOF

# 4. Reload the 'loop' module (if not currently in use) to apply the new parameter
sudo modprobe -r loop 2>/dev/null || true
sudo modprobe loop
```

### 4. Explanation
- `modinfo loop`: Reads ELF `.modinfo` metadata directly from `/lib/modules/$(uname -r)/kernel/drivers/block/loop.ko*`, displaying `parm: max_loop:Maximum number of loop devices (int)`.
- `options loop max_loop=16`: Instructs `modprobe` to automatically append `max_loop=16` whenever `loop` is loaded.
- `blacklist floppy` + `install floppy /bin/false`: `blacklist` prevents automatic loading via hardware alias IDs, while `install floppy /bin/false` ensures that even if another module lists `floppy` as a dependency, `modprobe` runs `/bin/false` instead of inserting the module.

### 5. Verification
```bash
lsmod | grep "^loop"
cat /sys/module/loop/parameters/max_loop
# 16

# Verify floppy cannot be loaded via modprobe
sudo modprobe floppy || echo "Confirmed: floppy module blocked by /etc/modprobe.d/"
```

### 6. Common Mistakes
- **Using `blacklist <module>` alone without `install <module> /bin/false`:** In Linux, `blacklist` in `/etc/modprobe.d/` only ignores a module's internal `alias` hardware mappings; it does **not** stop the module from being loaded explicitly or pulled in as a dependency of another module unless `install <module> /bin/false` is also specified.

---

## Q22 (Lab 22): Create Compressed Full and Incremental Backups Using `tar` (`--acls`, `--selinux`, `--xattrs`) and Restore with Integrity Verification (`sha256sum`)

### 1. Problem Statement
1. Using the `/srv/platform-shared` directory (which has `SGID`, `Sticky Bit`, POSIX ACLs, and SELinux contexts from Labs 5–6), create a **Level-0 Full Backup** `/var/backups/platform_level0.tar.gz` preserving permissions, ACLs, SELinux contexts, and extended attributes, using `/var/backups/platform.snar` as the incremental snapshot file.
2. Add a new file `/srv/platform-shared/delta_release.txt` and create a **Level-1 Incremental Backup** `/var/backups/platform_level1.tar.gz` containing only the changes since Level 0.
3. Generate a cryptographic `sha256sum` manifest for both archives, verify the checksums, and perform a full + incremental restore into `/tmp/restore-test` while verifying that ACLs (`getfacl`) and special bits (`3770`) survived the round-trip intact.

### 2. Expected Result
- `sha256sum -c /var/backups/platform_backups.sha256` reports `OK` for both archives.
- Restoring Level 0 followed by Level 1 into `/tmp/restore-test` reconstructs the exact directory state, including `3770` permissions and POSIX ACLs.

### 3. Commands
```bash
# 1. Create backup destination directory
sudo mkdir -p /var/backups /tmp/restore-test
sudo rm -f /var/backups/platform.snar

# 2. Create Level-0 Full Backup preserving ACLs, SELinux, and xattrs
sudo tar --acls --selinux --xattrs \
  --listed-incremental=/var/backups/platform.snar \
  -czpf /var/backups/platform_level0.tar.gz -C / srv/platform-shared

# 3. Create new data after Level 0 and run Level-1 Incremental Backup
sudo -u sre_alex sh -c 'echo "Incremental release v1.1" > /srv/platform-shared/delta_release.txt'
sudo cp /var/backups/platform.snar /var/backups/platform_level1.snar

sudo tar --acls --selinux --xattrs \
  --listed-incremental=/var/backups/platform_level1.snar \
  -czpf /var/backups/platform_level1.tar.gz -C / srv/platform-shared

# 4. Generate and verify SHA-256 integrity manifest
sudo sh -c 'sha256sum /var/backups/platform_level*.tar.gz > /var/backups/platform_backups.sha256'
sudo sha256sum -c /var/backups/platform_backups.sha256

# 5. Restore Level-0 Full followed by Level-1 Incremental into /tmp/restore-test
sudo tar --acls --selinux --xattrs --listed-incremental=/dev/null \
  -xzpf /var/backups/platform_level0.tar.gz -C /tmp/restore-test
sudo tar --acls --selinux --xattrs --listed-incremental=/dev/null \
  -xzpf /var/backups/platform_level1.tar.gz -C /tmp/restore-test
```

### 4. Explanation
- `--acls --selinux --xattrs -p`: Required on **both** creation (`-c`) and extraction (`-x`) so GNU `tar` stores and restores `system.posix_acl_access`, `system.posix_acl_default`, `security.selinux`, and `user.*` extended attributes alongside `3770` mode bits.
- `--listed-incremental=<snar>`: Records directory inodes and file `mtime`/`ctime` metadata. When extracting incremental archives in sequence (`level0` then `level1`), passing `--listed-incremental=/dev/null` instructs `tar` to also accurately remove any files that were deleted between Level 0 and Level 1!

### 5. Verification
```bash
stat -c "%a %A %U:%G %n" /tmp/restore-test/srv/platform-shared
# 3770 drwxrws--T root:platform /tmp/restore-test/srv/platform-shared

getfacl /tmp/restore-test/srv/platform-shared/delta_release.txt
cat /tmp/restore-test/srv/platform-shared/delta_release.txt
# Incremental release v1.1
```

### 6. Common Mistakes
- **Passing `--acls --selinux --xattrs` during backup (`tar -c`) but forgetting them during extraction (`tar -x`):** Even if extended attributes and ACLs are stored inside the `.tar.gz` header blocks, GNU `tar` will **not** restore them onto the extracted files unless `--acls --selinux --xattrs` are also passed during `tar -x`!

---

## Q23 (Lab 23): `[DISPOSABLE VM ONLY]` Create an LVM Snapshot of a Live Volume, Modify Files, and Roll Back (`lvconvert --merge`)

### 1. Problem Statement
> **[DISPOSABLE VM ONLY]** — Uses `/dev/vg_storage/lv_logs` mounted at `/mnt/lv_logs` from Labs 15–17.

1. Record the baseline state of `/mnt/lv_logs/active.log`.
2. Create a `512 MiB` Copy-on-Write LVM Snapshot named `lv_logs_prepatch_snap` of `/dev/vg_storage/lv_logs` while `/mnt/lv_logs` is mounted.
3. Simulate a botched upgrade by corrupting `/mnt/lv_logs/active.log` and deleting files inside `/mnt/lv_logs`.
4. Inspect the snapshot's Copy-on-Write consumption (`Data%`) with `lvs`.
5. Unmount `/mnt/lv_logs`, roll back the volume to its exact pre-patch state using `lvconvert --merge`, remount `/mnt/lv_logs`, and verify `/mnt/lv_logs/active.log` is completely restored.

### 2. Expected Result
- Before rollback, `/mnt/lv_logs/active.log` contains corrupted data.
- After `lvconvert --merge /dev/vg_storage/lv_logs_prepatch_snap` and remounting, `/mnt/lv_logs/active.log` matches its exact pre-patch SHA-256 checksum, and the snapshot LV is automatically removed after the merge finishes.

### 3. Commands
```bash
# [DISPOSABLE VM ONLY]
# 1. Verify baseline content and checksum before creating snapshot
cat /mnt/lv_logs/active.log
sha256sum /mnt/lv_logs/active.log > /tmp/lv_logs_baseline.sha256

# 2. Create a 512 MiB LVM CoW Snapshot of /dev/vg_storage/lv_logs
sudo lvcreate -s -n lv_logs_prepatch_snap -L 512M /dev/vg_storage/lv_logs

# 3. Simulate a failed software upgrade that corrupts data on /mnt/lv_logs
echo "CORRUPTED DATA DURING FAILED PATCH" | sudo tee /mnt/lv_logs/active.log
sudo dd if=/dev/urandom of=/mnt/lv_logs/junk.bin bs=1M count=20 status=none

# 4. Inspect CoW exception table utilization (Data%) in lvs
sudo lvs /dev/vg_storage/lv_logs /dev/vg_storage/lv_logs_prepatch_snap

# 5. Unmount the origin filesystem and roll back (merge) the snapshot
sudo umount /mnt/lv_logs
sudo lvconvert --merge /dev/vg_storage/lv_logs_prepatch_snap

# 6. Remount the restored origin volume
sudo mount /mnt/lv_logs
```

### 4. Explanation
- `lvcreate -s -n lv_logs_prepatch_snap -L 512M /dev/vg_storage/lv_logs`: `-s` (`--snapshot`) creates a Copy-on-Write snapshot LV tracking original blocks whenever blocks on `lv_logs` are overwritten.
- `lvconvert --merge`: Copies the preserved original blocks from `lv_logs_prepatch_snap` back over the modified extents on `lv_logs` and automatically deletes `lv_logs_prepatch_snap` upon completion.

### 5. Verification
```bash
cat /mnt/lv_logs/active.log
# ext4 live transaction log data

sha256sum -c /tmp/lv_logs_baseline.sha256
# /mnt/lv_logs/active.log: OK

test ! -f /mnt/lv_logs/junk.bin && echo "Confirmed: Post-snapshot junk file removed by rollback"
```

### 6. Common Mistakes
- **Leaving an LVM snapshot active indefinitely for weeks:** LVM CoW snapshots are designed for short-term maintenance windows or backup consistency windows—not long-term archival. Leaving a snapshot open causes write amplification (every first write to a block requires 1 read + 2 writes) and once `Data%` hits `100%`, the snapshot becomes permanently dead (`Invalid`).

---

## Q24 (Lab 24): Write a Production-Grade Bash Script (`set -euo pipefail`) That Monitors Disk and Memory Thresholds, Rotates Old Archives, and Logs Events to Syslog via `logger`

### 1. Problem Statement
Create and execute an automated local health-monitoring and housekeeping script `/usr/local/bin/local-node-guardian.sh` that:
1. Uses strict defensive Bash execution (`set -euo pipefail`, `trap`, `flock` lockfile protection).
2. Checks every mounted local disk filesystem (`ext4`, `xfs`) against a configurable usage threshold (default `85%`) and checks available system memory (`MemAvailable / MemTotal`) against a minimum free threshold (default `10%`).
3. Emits structured alerts to `systemd-journald` / `syslog` via `logger -t node-guardian -p local0.warn` (or `local0.info`) whenever thresholds are breached or healthy.
4. Purges compressed archive files (`*.gz`) older than `14` days inside `/var/backups/archive-test` and logs the count of purged files.

### 2. Expected Result
- Executing `/usr/local/bin/local-node-guardian.sh --disk-threshold 85 --mem-min-pct 10` checks all local disks and available RAM, purges expired `.gz` files in `/var/backups/archive-test`, and writes structured log entries verifiable via `journalctl -t node-guardian`.

### 3. Commands
```bash
# 1. Create test archive directory with an expired (20 days old) and a recent (2 days old) .gz file
sudo mkdir -p /var/backups/archive-test
sudo touch -d "20 days ago" /var/backups/archive-test/old_backup_01.tar.gz
sudo touch -d "2 days ago"  /var/backups/archive-test/recent_backup_02.tar.gz

# 2. Write the production-grade /usr/local/bin/local-node-guardian.sh script
sudo tee /usr/local/bin/local-node-guardian.sh > /dev/null << 'EOF'
#!/usr/bin/env bash
# Production Local Node Resource Guardian & Archive Housekeeping Script
set -euo pipefail
IFS=$'\n\t'

readonly SCRIPT_TAG="node-guardian"
readonly LOCK_FILE="/run/lock/${SCRIPT_TAG}.lock"
DISK_THRESHOLD="${1:-85}"
MEM_MIN_PCT="${2:-10}"
ARCHIVE_DIR="/var/backups/archive-test"
RETENTION_DAYS=14

log_msg() {
    local priority="$1"
    shift
    logger -t "$SCRIPT_TAG" -p "user.${priority}" "$*"
    printf '[%s] [%s] %s\n' "$(date -Iseconds)" "${priority^^}" "$*"
}

cleanup() {
    local rc=$?
    if [[ $rc -ne 0 ]]; then
        log_msg err "Guardian script terminated abnormally with exit code ${rc}"
    fi
}
trap cleanup EXIT INT TERM

# Acquire non-blocking exclusive execution lock on FD 200
exec 200>"$LOCK_FILE"
if ! flock -n 200; then
    log_msg warning "Another instance of ${SCRIPT_TAG} is already running; exiting."
    exit 0
fi

EXIT_STATUS=0

# 1. Check all mounted local ext4/xfs filesystems
while read -r fs fstype size used avail pct mountpoint; do
    use_num="${pct%%%}"
    if (( use_num >= DISK_THRESHOLD )); then
        log_msg warning "DISK ALERT: ${mountpoint} (${fs}, ${fstype}) is at ${use_num}% (threshold: ${DISK_THRESHOLD}%)"
        EXIT_STATUS=2
    else
        log_msg info "DISK OK: ${mountpoint} (${fs}) at ${use_num}% used (${avail} free)"
    fi
done < <(df -PT -t ext4 -t xfs | awk 'NR > 1')

# 2. Check available physical memory percentage from /proc/meminfo
read -r mem_total mem_avail < <(
    awk '/^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} END {print t, a}' /proc/meminfo
)
mem_avail_pct=$(( (mem_avail * 100) / mem_total ))

if (( mem_avail_pct < MEM_MIN_PCT )); then
    log_msg warning "MEMORY ALERT: MemAvailable is ${mem_avail_pct}% (${mem_avail} kB / ${mem_total} kB), below ${MEM_MIN_PCT}% threshold"
    EXIT_STATUS=2
else
    log_msg info "MEMORY OK: MemAvailable is ${mem_avail_pct}% of total RAM"
fi

# 3. Rotate/purge expired .gz archives older than RETENTION_DAYS
if [[ -d "$ARCHIVE_DIR" ]]; then
    purged_count=0
    while IFS= read -r -d '' expired_file; do
        rm -f -- "$expired_file"
        log_msg info "Purged expired archive: ${expired_file}"
        purged_count=$(( purged_count + 1 ))
    done < <(find "$ARCHIVE_DIR" -maxdepth 1 -type f -name "*.gz" -mtime +"$RETENTION_DAYS" -print0)
    log_msg info "Archive housekeeping complete in ${ARCHIVE_DIR}: purged ${purged_count} file(s) older than ${RETENTION_DAYS} days"
fi

exit "$EXIT_STATUS"
EOF

sudo chmod 0755 /usr/local/bin/local-node-guardian.sh

# 3. Execute the script
sudo /usr/local/bin/local-node-guardian.sh 85 10
```

### 4. Explanation
- `exec 200>"$LOCK_FILE"` & `flock -n 200`: Opens file descriptor `200` on `/run/lock/node-guardian.lock` inside the script process itself and acquires an exclusive kernel lock that is automatically released by the kernel the moment the script exits for any reason.
- `df -PT -t ext4 -t xfs`: `-P` forces POSIX single-line output format (preventing long LVM device names from wrapping across two lines and breaking `awk` column numbers!).
- `while IFS= read -r -d '' expired_file ... < <(find ... -print0)`: Null-delimited process substitution guarantees filenames with spaces or special characters are handled safely while keeping `purged_count` inside the parent shell scope (avoiding the subshell variable loss caused by `find | while read`).

### 5. Verification
```bash
sudo journalctl -t node-guardian -n 10 --no-pager
ls -la /var/backups/archive-test
# old_backup_01.tar.gz was purged; recent_backup_02.tar.gz remains intact
```

### 6. Common Mistakes
- **Parsing `df -h` without `-P` (POSIX portability format):** Long LVM device paths (`/dev/mapper/vg_enterprise_data-lv_production_logs`) wrap onto a second line in standard `df -h`, shifting column `$5` (`Use%`) to `$4` and breaking scripts. Always use `df -P` in scripts.
- **Piping into a `while read` loop (`find ... | while read f; do ((count++)); done`) and reading `$count` afterward:** In Bash, every stage of a pipeline (`|`) runs in a **subshell**, so increments to `$count` inside the loop vanish when the loop ends. Use process substitution (`done < <(find ...)`) instead.

---

## Q25 (Lab 25): Write a Bash Log-Parsing Script Using `grep`, `awk`, `sed`, `sort`, and `uniq -c` to Extract Error Frequencies and Generate a Summary Report

### 1. Problem Statement
1. Generate a realistic multi-component local system and application log file `/tmp/app_audit.log` containing `[INFO]`, `[WARN]`, `[ERROR]`, and `[CRIT]` entries with PIDs, subsystem tags (`storage`, `auth`, `scheduler`, `memory`), error codes (`ERR_DISK_FULL`, `ERR_PAM_LOCK`, `ERR_OOM_KILL`, `ERR_INODE_LIMIT`), and sensitive tokens (`token=secret12345`).
2. Write and run a Bash log analysis script `/usr/local/bin/parse-error-report.sh` using `grep`, `sed`, `awk`, `sort`, and `uniq -c` that:
   - Redacts any `token=<value>` strings to `token=[REDACTED]` using `sed -E`.
   - Counts total log lines by severity level (`INFO`, `WARN`, `ERROR`, `CRIT`).
   - Extracts and ranks the Top Error Codes (`ERR_*`) and Top Affected Subsystems sorted by frequency (`sort | uniq -c | sort -rn`).
   - Writes a formatted incident summary report to `/tmp/error_summary_report.txt`.

### 2. Expected Result
- `/tmp/error_summary_report.txt` contains a clean severity breakdown, a ranked frequency table of error codes (`ERR_DISK_FULL`, `ERR_PAM_LOCK`, etc.), and redacted error samples with zero exposed `token=` secrets.

### 3. Commands
```bash
# 1. Create a realistic multi-line local system/daemon log file for analysis
cat > /tmp/app_audit.log << 'EOF'
2026-11-28T09:00:01Z [INFO]  pid=1010 subsys=scheduler msg="Job batch_01 completed" duration_ms=142
2026-11-28T09:01:12Z [ERROR] pid=2045 subsys=storage   code=ERR_DISK_FULL   msg="Write failed on /var/log" token=sec_998811
2026-11-28T09:01:15Z [ERROR] pid=2045 subsys=storage   code=ERR_DISK_FULL   msg="Retry 1 failed on /var/log" token=sec_998811
2026-11-28T09:02:00Z [WARN]  pid=3110 subsys=auth      code=WARN_RETRY      msg="Failed password for sre_alex"
2026-11-28T09:02:05Z [ERROR] pid=3110 subsys=auth      code=ERR_PAM_LOCK    msg="Account locked via pam_faillock" token=sec_442200
2026-11-28T09:03:10Z [CRIT]  pid=4002 subsys=memory    code=ERR_OOM_KILL    msg="Cgroup memory.max exceeded on worker.service"
2026-11-28T09:04:22Z [ERROR] pid=2045 subsys=storage   code=ERR_DISK_FULL   msg="Journal flush aborted" token=sec_771122
2026-11-28T09:05:01Z [ERROR] pid=5120 subsys=storage   code=ERR_INODE_LIMIT msg="No free inodes on /var/spool"
2026-11-28T09:06:19Z [ERROR] pid=3115 subsys=auth      code=ERR_PAM_LOCK    msg="Account locked via pam_faillock" token=sec_119933
2026-11-28T09:07:00Z [INFO]  pid=1012 subsys=scheduler msg="Job batch_02 completed" duration_ms=98
EOF

# 2. Create the log-parsing and report generator script
sudo tee /usr/local/bin/parse-error-report.sh > /dev/null << 'EOF'
#!/usr/bin/env bash
set -euo pipefail

LOG_FILE="${1:-/tmp/app_audit.log}"
REPORT_FILE="${2:-/tmp/error_summary_report.txt}"

if [[ ! -r "$LOG_FILE" ]]; then
    echo "Error: Cannot read log file: $LOG_FILE" >&2
    exit 1
fi

{
    printf '============================================================\n'
    printf 'LOCAL LINUX LOG INCIDENT SUMMARY REPORT\n'
    printf 'Source Log : %s\n' "$LOG_FILE"
    printf 'Generated  : %s\n' "$(date -Iseconds)"
    printf '============================================================\n\n'

    printf '1. SEVERITY LEVEL BREAKDOWN\n'
    printf '---------------------------\n'
    awk '{gsub(/\[|\]/, "", $2); count[$2]++} END {for (s in count) printf "   %-8s : %d\n", s, count[s]}' "$LOG_FILE" | sort -k3 -nr
    printf '\n'

    printf '2. TOP ERROR CODES BY FREQUENCY (ERROR & CRIT)\n'
    printf '----------------------------------------------\n'
    grep -E "\[(ERROR|CRIT)\]" "$LOG_FILE" \
        | sed -nE 's/.*code=([A-Z0-9_]+).*/\1/p' \
        | sort \
        | uniq -c \
        | sort -rn \
        | awk '{printf "   %-6s occurrences -> %s\n", $1, $2}'
    printf '\n'

    printf '3. AFFECTED SUBSYSTEMS (ERROR & CRIT)\n'
    printf '-------------------------------------\n'
    awk '/\[(ERROR|CRIT)\]/ {
        for (i=1; i<=NF; i++) {
            if ($i ~ /^subsys=/) {
                split($i, a, "=");
                print a[2];
            }
        }
    }' "$LOG_FILE" | sort | uniq -c | sort -rn | awk '{printf "   %-6s events      -> %s\n", $1, $2}'
    printf '\n'

    printf '4. SANITIZED CRITICAL & ERROR EVENTS (TOKENS REDACTED)\n'
    printf '------------------------------------------------------\n'
    grep -E "\[(ERROR|CRIT)\]" "$LOG_FILE" \
        | sed -E 's/token=[^ ]+/token=[REDACTED]/g'
} > "$REPORT_FILE"

cat "$REPORT_FILE"
EOF

sudo chmod 0755 /usr/local/bin/parse-error-report.sh

# 3. Execute the log parser and inspect the generated report
/usr/local/bin/parse-error-report.sh /tmp/app_audit.log /tmp/error_summary_report.txt
```

### 4. Explanation
- `awk '{gsub(/\[|\]/, "", $2); count[$2]++} END {...}'`: Strips square brackets from column 2 (`[ERROR]` -> `ERROR`) and aggregates counts in an associative array `count` in a single pass through the file.
- `sed -nE 's/.*code=([A-Z0-9_]+).*/\1/p'`: Uses extended regular expressions (`-E`) and quiet mode (`-n`) with `/p` to extract the capture group `\1` following `code=`.
- `sort | uniq -c | sort -rn`: Because `uniq -c` only collapses **adjacent** identical lines, the input **must** be sorted alphabetically with `sort` first, counted with `uniq -c`, and then sorted numerically in descending order with `sort -rn`.
- `sed -E 's/token=[^ ]+/token=[REDACTED]/g'`: Scrubs sensitive authentication tokens before writing the incident summary report.

### 5. Verification
```bash
grep -c "token=\[REDACTED\]" /tmp/error_summary_report.txt
# 5 (All 5 tokens redacted; 0 plain-text tokens leaked)

grep -E "ERR_DISK_FULL|ERR_PAM_LOCK" /tmp/error_summary_report.txt
#    3      occurrences -> ERR_DISK_FULL
#    2      occurrences -> ERR_PAM_LOCK
```

### 6. Common Mistakes
- **Running `uniq -c` without sorting the input first:** `uniq` only detects duplicates that are **immediately adjacent** on consecutive lines! Running `uniq -c` on unsorted log output produces duplicate rows for the same error code. Always pipe `sort | uniq -c | sort -rn`.

---

## References

1. **Linux Manual Pages (`man7.org`):**
   - URL: https://man7.org/linux/man-pages/
   - Verified command flags and behavior for: `useradd(8)`, `usermod(8)`, `groupadd(8)`, `chage(1)`, `sudoers(5)`, `visudo(8)`, `chown(1)`, `chmod(1)`, `setfacl(1)`, `getfacl(1)`, `ln(1)`, `find(1)`, `df(1)`, `du(1)`, `lsof(8)`, `nice(1)`, `renice(1)`, `ionice(1)`, `systemd.service(5)`, `systemd.exec(5)`, `systemd.timer(5)`, `journalctl(1)`, `logrotate(8)`, `flock(1)`, `parted(8)`, `fdisk(8)`, `mkfs.ext4(8)`, `mkfs.xfs(8)`, `fstab(5)`, `lvm(8)`, `lvcreate(8)`, `lvextend(8)`, `lvreduce(8)`, `lvconvert(8)`, `resize2fs(8)`, `xfs_growfs(8)`, `e2fsck(8)`, `xfs_repair(8)`, `mkswap(8)`, `swapon(8)`, `semanage-fcontext(8)`, `restorecon(8)`, `ausearch(8)`, `modprobe(8)`, `tar(1)`, `awk(1)`, `sed(1)`.
2. **Red Hat Enterprise Linux 9 Official Documentation (RHCSA EX200 Exam Objectives Alignment):**
   - URL: https://docs.redhat.com/en/documentation/red_hat_enterprise_linux/9
   - Verified procedures for: Managing Users and Groups, File Permissions and ACLs, `systemd` Services and Timers, `journald` Persistence, MBR/GPT Partitioning, LVM Creation/Extension/Reduction/Snapshots, Swap Management, Filesystem Repair, and SELinux File Context Remediation.
3. **GNU Coreutils, GNU Tar & GNU Awk Official Manuals (`gnu.org`):**
   - URL: https://www.gnu.org/software/coreutils/manual/ and https://www.gnu.org/software/tar/manual/
   - Verified: GNU `tar` `--listed-incremental`, `--acls`, `--selinux`, `--xattrs` flags, and `find` permission bitmask matching (`-perm /mode` vs `-perm -mode`).
