<div align="center">

# 04. User & Group Management — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[⬅️ Prev: 03. Linux Commands](./03_Linux_Commands.md) | [🏠 Master Index](./README.md) | [➡️ Next: 05. Linux File Permissions](./05_Linux_File_Permissions.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Account Types & Identifiers** | Root superuser (`UID 0`), Regular users (`UID >= 1000`), System/service accounts (Ubuntu `100–999` vs RHEL `201–999`), UIDs & GIDs |
| **Group Architecture** | Primary group (`-g`, User Private Groups) vs Secondary/supplementary groups (`-G`, `usermod -aG`), `id` & `groups` inspection |
| **Identity & Credential Databases** | `/etc/passwd` (7 fields), `/etc/shadow` (9 fields, `!` & `*` lock markers), `/etc/group` (4 fields), `/etc/gshadow` |
| **Account Lifecycle & Policies** | Account/password aging (`chage`), Default creation & password policies (`/etc/login.defs`, `/etc/skel`), User permission evaluation |
| **Privilege & Admin Commands** | `/etc/sudoers`, `/etc/sudoers.d/`, `visudo`, `%sudo` (Ubuntu) vs `%wheel` (RHEL), `useradd` vs `adduser`, `usermod`, `userdel -r`, `passwd`, `groupadd` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. How does the Linux kernel identify users and groups internally?
The Linux kernel does **not** track usernames or group names; it enforces all ownership and access checks strictly by numeric **UID (User ID)** and **GID (Group ID)**, while user-space tools translate names via `/etc/passwd` and `/etc/group`.

### Q2. What makes the `root` user special in Linux?
The **`root`** superuser is defined strictly by **`UID 0`** (not the username `"root"`), granting unrestricted kernel capabilities (`CAP_SYS_ADMIN`, `CAP_DAC_OVERRIDE`) that bypass normal discretionary file permissions.

### Q3. What is the difference between a primary group and a secondary group?
Every user has **one primary group** (`-g`, stored in `/etc/passwd`) assigned automatically as the group owner of newly created files, and **zero or more secondary (supplementary) groups** (`-G`, stored in `/etc/group`) used to grant shared resource access.

### Q4. Why were password hashes moved from `/etc/passwd` to `/etc/shadow`?
Because **[`/etc/passwd`](https://man7.org/linux/man-pages/man5/passwd.5.html)** must be world-readable (`0644`) so utilities like `ls -l` can map UIDs to usernames, storing hashes in root-only **[`/etc/shadow`](https://man7.org/linux/man-pages/man5/shadow.5.html)** (`0640` or `0000`) prevents regular users from extracting hashes for offline dictionary attacks.

### Q5. Why must you always edit `/etc/sudoers` using `visudo`?
**[`visudo`](https://man7.org/linux/man-pages/man8/visudo.8.html)** locks `/etc/sudoers` against concurrent edits and validates syntax before saving; saving a syntax error directly with `vi` or `nano` immediately breaks `sudo` across the entire server.

### Q6. Which group grants full `sudo` administrative privileges on Ubuntu versus RHEL?
By default in `/etc/sudoers`, **Ubuntu/Debian** grants administrative privileges to members of the **`sudo`** group (`%sudo`), whereas **RHEL/Rocky/AlmaLinux** uses the **`wheel`** group (`%wheel`).

### Q7. What does `/sbin/nologin` (or `/usr/sbin/nologin`) do in `/etc/passwd`?
Assigning **`/usr/sbin/nologin`** as an account's login shell blocks interactive terminal logins politely while still allowing background `systemd` daemons and scheduled services to run under that system UID.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Explain the three types of Linux user accounts and their UID ranges on Ubuntu vs RHEL.

**Answer:** Linux categorizes accounts into **Root (`UID 0`)**, **System/Service Users**, and **Regular Human Users (`UID >= 1000`)** based on numeric ranges defined in **`/etc/login.defs`**.

- **Detailed Explanation:** `UID 0` is reserved for `root`. **System accounts** run non-interactive daemons (`rsyslog`, `chrony`) for least-privilege isolation: **Ubuntu/Debian** reserves `1–99` statically and `100–999` dynamically (`SYS_UID_MIN 100`), whereas **RHEL/Rocky** reserves `1–200` statically and `201–999` dynamically (`SYS_UID_MIN 201`). Both start regular users at **`UID 1000`** (`65534` is `nobody`).
- **Interviewer Expectation:** Knowing `UID 0` (`root`), `>= 1000` (regular users), and the Ubuntu (`100–999`) vs RHEL (`201–999`) dynamic system UID split.
- **Common Mistake:** Creating daemon accounts as regular users with `UID >= 1000` and `/bin/bash` instead of passing `useradd -r -s /usr/sbin/nologin`.

```bash
# Inspect configured UID/GID allocation boundaries on Ubuntu or RHEL
grep -E "^(SYS_)?(UID|GID)_(MIN|MAX)" /etc/login.defs
```

### Q9. What are the 7 colon-separated fields of `/etc/passwd`?

**Answer:** Each line in **[`/etc/passwd`](https://man7.org/linux/man-pages/man5/passwd.5.html)** defines one user account across **7 colon-separated fields**: `username:x:UID:GID:GECOS:home_directory:login_shell`.

- **Detailed Explanation:** Field 1 is login name; Field 2 (`x`) indicates the salted password hash resides in `/etc/shadow`; Field 3 is numeric **UID**; Field 4 is primary **GID**; Field 5 (**GECOS**) stores descriptive comment/full name; Field 6 is `$HOME` path; and Field 7 is the startup login shell (`/bin/bash` or `/usr/sbin/nologin`).
- **Interviewer Expectation:** Reciting all 7 fields in exact order and explaining what the `x` placeholder signifies.
- **Common Mistake:** Confusing Field 4 (primary GID only) with secondary groups, which are listed in `/etc/group`.

```bash
# Inspect the 7 fields for root and the current user
grep -E "^(root|$USER):" /etc/passwd
```

### Q10. Compare `useradd` and `adduser` across RHEL/Rocky and Ubuntu/Debian.

**Answer:** **[`useradd`](https://man7.org/linux/man-pages/man8/useradd.8.html)** is the low-level compiled C binary available identically on **every** Linux distribution, whereas **`adduser`** behaves completely differently between Debian/Ubuntu and RHEL/Rocky!

- **Detailed Explanation:** On **RHEL/Rocky**, `/usr/sbin/adduser` is merely a symbolic link to `useradd` (`useradd dev1` automatically creates `/home/dev1` and sets `/bin/bash`). On **Ubuntu/Debian**, bare `useradd dev1` does **not** create a home directory unless `-m` and `-s /bin/bash` are passed, while `adduser` is an interactive Perl wrapper script prompting for password and GECOS details.
- **Interviewer Expectation:** Knowing `useradd -m -s /bin/bash` is the universal non-interactive standard for scripts across both Ubuntu and RHEL.
- **Common Mistake:** Running bare `sudo useradd alice` on Ubuntu and wondering why `/home/alice` is missing and her shell defaults to `/bin/sh` (`dash`).

```bash
# Universal, portable command to create a regular user on both Ubuntu and RHEL
sudo useradd -m -s /bin/bash -c "Alice Engineer" alice
id alice
```

### Q11. How do you safely add a user to a secondary group using `usermod`, and what happens if `-a` is omitted?

**Answer:** Always run **[`usermod -aG <group> <username>`](https://man7.org/linux/man-pages/man8/usermod.8.html)** (`--append --groups`) to add a supplementary group while keeping existing memberships intact.

- **Detailed Explanation:** Passing `-G <group>` **without `-a`** overwrites the user's entire supplementary group list—silently stripping them from critical existing groups like `sudo` or `wheel`! Also remember that group membership is loaded at login time, so an already logged-in user must start a new login session (or run `newgrp <group>`) for the new group to take effect.
- **Interviewer Expectation:** Emphasizing `-aG` (`append`) safety and noting that active shell sessions must re-login to refresh kernel group credentials.
- **Common Mistake:** Running `usermod -G developers adminuser` and accidentally locking `adminuser` out of the `sudo`/`wheel` group.

```bash
# Create a shared group, append alice safely, and verify via id
sudo groupadd developers
sudo usermod -aG developers alice
id alice
```

### Q12. What is the difference between `userdel username` and `userdel -r username`?

**Answer:** Plain **[`userdel username`](https://man7.org/linux/man-pages/man8/userdel.8.html)** removes the account entries from `/etc/passwd`, `/etc/shadow`, and `/etc/group` while leaving `/home/username` intact on disk, whereas **`userdel -r username`** also deletes the user's home directory and mail spool.

- **Detailed Explanation:** Leaving orphaned files behind after `userdel` causes `ls -l` to display raw numeric UIDs (e.g., `1004`) instead of a username. In enterprise offboarding, administrators typically lock the account first, archive `/home/username`, check for orphaned files elsewhere via `find / -nouser`, and then run `userdel -r`.
- **Interviewer Expectation:** Mentioning orphaned numeric-UID security risks if a deleted UID (`1004`) is later reassigned to a brand-new hire!
- **Common Mistake:** Deleting an ex-employee with plain `userdel` and later creating a new user who inherits the old UID and automatically gains ownership of the previous user's leftover files.

```bash
# Audit files with no valid owner before/after removing an account completely
sudo find /home /var /tmp -nouser 2>/dev/null
sudo userdel -r alice
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Explain the 9 fields of `/etc/shadow` and how `!` or `*` locks password authentication.

**Answer:** **[`/etc/shadow`](https://man7.org/linux/man-pages/man5/shadow.5.html)** stores salted password hashes (`yescrypt` `$y$` or `SHA-512` `$6$`) and aging metadata across **9 colon-separated fields**: `username:hash:lastchg:min_age:max_age:warn:inactive:expire:reserved`.

- **Detailed Explanation:** Prefixing Field 2 with **`!`** (`passwd -l` or `usermod -L`) or setting **`*`** creates a string that no valid cryptographic hash output can ever match—disabling password login while allowing non-password mechanisms (like `cron` or `sudo -u`). Note its default permissions: `0640` (`root:shadow`) on Ubuntu/Debian and strict `0000` (`root:root`) on RHEL/Rocky!
- **Interviewer Expectation:** Knowing modern hash prefixes (`$y$` / `$6$`), `!` vs `*` password locking, and RHEL's `0000` `/etc/shadow` permissions.
- **Common Mistake:** Thinking `passwd -l user` completely blocks an account from all access, when non-password tasks (`cron` jobs) can still run unless account expiration (`chage -E 0`) is also set!

```bash
# Check /etc/shadow permissions and lock/status-check an account password
ls -l /etc/shadow
sudo passwd -S root
```

### Q14. Describe the fields and purpose of `/etc/group` and `/etc/gshadow`.

**Answer:** **[`/etc/group`](https://man7.org/linux/man-pages/man5/group.5.html)** maps group names to numeric GIDs across **4 fields** (`group_name:x:GID:member_list`), while **[`/etc/gshadow`](https://man7.org/linux/man-pages/man5/gshadow.5.html)** securely stores optional group passwords and group administrators (`group_name:password:admins:members`).

- **Detailed Explanation:** Notice a key subtlety in `/etc/group`: Field 4 (`member_list`) lists **only supplementary members**—a user whose **primary** GID in `/etc/passwd` points to that group often does *not* appear in Field 4 of `/etc/group`! Always use `id <user>` or `getent group` rather than grepping `/etc/group` alone to verify complete membership.
- **Interviewer Expectation:** Pointing out all 4 fields of `/etc/group` and explaining why primary group members don't need to be listed in Field 4.
- **Common Mistake:** Assuming a group in `/etc/group` with an empty 4th field (`alice:x:1001:`) has zero members when it is actually `alice`'s primary User Private Group!

```bash
# Inspect /etc/group entries alongside primary GIDs
getent group sudo wheel 2>/dev/null
```

### Q15. How do you manage password expiration and account aging with `chage`?

**Answer:** The **[`chage` (Change Age)](https://man7.org/linux/man-pages/man1/chage.1.html)** command inspects (`-l`) and updates password aging fields in `/etc/shadow` for **existing** users without editing `/etc/shadow` manually.

- **Detailed Explanation:** Key enterprise flags include `chage -M 90 <user>` (max password age 90 days), `chage -W 7 <user>` (7-day expiry warning), `chage -E 2026-12-31 <user>` (hard contractor account expiration date), and **`chage -d 0 <user>`** (sets `lastchg` to epoch day 0, forcing an immediate password change upon first login).
- **Interviewer Expectation:** Knowing `chage -l`, forcing first-login password resets via `chage -d 0` (or `passwd -e`), and locking an entire account via `chage -E 0`.
- **Common Mistake:** Editing `PASS_MAX_DAYS` in `/etc/login.defs` and expecting existing users' policies to update—`/etc/login.defs` only sets defaults for **newly created** accounts!

```bash
# View password/account aging policy for root (or any user)
sudo chage -l root
# Force bob to change his temporary password on next login: sudo chage -d 0 bob
```

### Q16. What roles do `/etc/login.defs`, `/etc/skel`, and `pwquality.conf` play in account policies?

**Answer:** **`/etc/login.defs`** sets default UID/GID ranges, home-directory `UMASK`, and default password aging (`PASS_MAX_DAYS`) for new accounts; **`/etc/skel/`** provides template dotfiles (`.bashrc`, `.profile`) copied into new home directories; and **`/etc/security/pwquality.conf`** enforces password complexity.

- **Detailed Explanation:** While `/etc/login.defs` governs password *lifetime* (`PASS_MIN_DAYS`, `PASS_MAX_DAYS`) and hashing algorithm (`ENCRYPT_METHOD YESCRYPT` or `SHA512`), PAM's `pam_pwquality` module (`/etc/security/pwquality.conf` on both RHEL and Ubuntu with `libpam-pwquality`) enforces minimum length (`minlen`), character classes (`dcredit`, `ucredit`), and dictionary checks.
- **Interviewer Expectation:** Distinguishing aging defaults (`/etc/login.defs`), home templates (`/etc/skel`), and PAM complexity rules (`pwquality.conf`).
- **Common Mistake:** Looking in `/etc/login.defs` to enforce uppercase/special-character password complexity when PAM (`pwquality.conf`) actually controls complexity!

```bash
# Inspect default home template files and password aging defaults
ls -la /etc/skel
grep -E "^PASS_(MAX|MIN|WARN)_AGE|^PASS_.*DAYS|^UMASK" /etc/login.defs
```

### Q17. How are `sudoers` rules structured, and why is `/etc/sudoers.d/` preferred in production?

**Answer:** A **[`sudoers`](https://man7.org/linux/man-pages/man5/sudoers.5.html)** rule follows the structure **`who where=(runas_user:runas_group) commands`**—for example, `%developers ALL=(root) /usr/bin/systemctl restart app.service`. Placing modular drop-in files inside **`/etc/sudoers.d/`** avoids merge conflicts during OS upgrades.

- **Detailed Explanation:** Always create drop-in files with **`sudo visudo -f /etc/sudoers.d/10-devs`** (mode `0440`) rather than editing `/etc/sudoers` directly, and note that filenames inside `/etc/sudoers.d/` **must not contain dots (`.`) or end with `~`** (otherwise `sudo` ignores them by design!). Specify full absolute binary paths in command lists to prevent `$PATH` hijacking.
- **Interviewer Expectation:** Explaining the `user host=(runas) /full/path/cmd` syntax, `visudo -f /etc/sudoers.d/...`, and the no-dot filename rule.
- **Common Mistake:** Naming a drop-in file `/etc/sudoers.d/devs.conf`—because of the `.` in `.conf`, `sudo` silently ignores the file completely!

```bash
# Validate syntax of /etc/sudoers and all drop-in files without editing
sudo visudo -c
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. Walk through the exact order in which the Linux kernel evaluates User, Group, and Other permissions on a file.

**Answer:** Permission evaluation in the Linux kernel is **strictly short-circuiting (first-match wins)** across three tiers in fixed order: **1) File Owner (`UID`) -> 2) Group (`Primary or Secondary GID`) -> 3) Others**. It never combines or falls through across tiers!

- **Detailed Explanation:** Suppose `report.txt` has mode `0060` (`----rw----`) and ownership `alice:developers`, where `alice` is also a member of `developers`. If `alice` tries to read `report.txt`, the kernel sees `alice`'s `UID` matches the file owner, checks **only** the owner bits (`---`), and **immediately denies access (`Permission denied`)** without ever checking her `developers` group bits!
- **Interviewer Expectation:** Explaining first-match short-circuiting (`UID` stops evaluation even if `GID` or `other` has broader permissions).
- **Common Mistake:** Assuming permissions are additive (thinking owner + group permissions merge together if a user matches both).

```bash
# Check complete identity credentials used by the kernel for access checks
id
```

### Q19. Why does `/etc/shadow` have `0000` (`----------`) permissions on RHEL/Rocky Linux, and how can `passwd` still update it when run by a regular user?

**Answer:** On RHEL/Rocky, `/etc/shadow` has mode **`0000`** owned by `root:root` as defense-in-depth against accidental group reads. Regular users can still change their own passwords because `/usr/bin/passwd` has the **SUID (`4755`, `-rwsr-xr-x`)** bit set, executing with effective `UID 0` (`root`).

- **Detailed Explanation:** Even though `/etc/shadow` has `0000` mode bits, a process running as `root` holds the **`CAP_DAC_OVERRIDE`** kernel capability, which bypasses standard `rwx` discretionary permission checks on files. On Ubuntu/Debian, `/etc/shadow` uses `0640` (`root:shadow`) so restricted PAM helper binaries can verify passwords without full `root` SUID privileges.
- **Interviewer Expectation:** Connecting `/usr/bin/passwd`'s SUID bit (`-rwsr-xr-x`) and `CAP_DAC_OVERRIDE` to `/etc/shadow` (`0000` on RHEL vs `0640` on Ubuntu).
- **Common Mistake:** Running `chmod 644 /etc/shadow` to "fix" permissions, instantly exposing every password hash on the server to all local users!

```bash
# Verify the SUID bit ('s' in owner execute slot) on the passwd binary
ls -l /usr/bin/passwd
```

### Q20. What security danger arises when granting `sudo` access to interactive editors or pagers like `sudo vim` or `sudo less`?

**Answer:** Granting a restricted user `sudo /usr/bin/vim /etc/app.conf` or `sudo /usr/bin/less /var/log/messages` trivially allows **full unrestricted `root` shell escape** (`!:!/bin/bash` inside `vim` or `!/bin/sh` inside `less`).

- **Detailed Explanation:** To let non-root admins edit specific protected files safely without shell escape, grant **`sudoedit`** (`sudo -e /etc/app.conf`) in `/etc/sudoers`, which edits a temporary copy as the **unprivileged user** and copies changes back safely. For pagers like `less`, enforce the **`NOEXEC:`** tag in `sudoers` (uses kernel/dynamic-linker execution blocking to disable `!` subshells).
- **Interviewer Expectation:** Identifying shell escapes in `vim`/`less`/`find`/`awk` and prescribing `sudoedit` (`sudo -e`) and `NOEXEC:`.
- **Common Mistake:** Thinking restricting arguments (`sudo /usr/bin/vim /etc/hosts`) prevents the user from opening other files (`:e /etc/shadow`) or spawning `/bin/bash` from inside `vim`!

```bash
# Safe file editing via sudoedit (runs editor as unprivileged caller)
# sudoers entry: %devs ALL=(root) sudoedit /etc/app/app.conf
sudoedit /etc/hosts 2>/dev/null || true
```

### Q21. What is the User Private Group (UPG) scheme, and why do modern Linux distributions use it?

**Answer:** Under the **User Private Group (UPG)** scheme (`USERGROUPS_ENAB yes` in `/etc/login.defs`), creating user `bob` automatically creates a dedicated private primary group also named `bob` containing only `bob`, rather than placing every user into a shared `users` (`GID 100`) primary group.

- **Detailed Explanation:** Because no other user belongs to `bob`'s private group by default, Ubuntu and modern systems can safely allow a permissive `0002` (or `0022` on RHEL 9) `umask` and simplify collaborative shared directories: when combined with the **SGID bit (`chmod 2770 /shared/dev`)**, newly created files inside `/shared/dev` automatically inherit the `dev` group cleanly for team collaboration.
- **Interviewer Expectation:** Explaining `USERGROUPS_ENAB yes` isolation and how UPG pairs with SGID (`2770`) shared team directories.
- **Common Mistake:** Deleting or disabling UPGs and putting untrusted users into a single shared primary group with `umask 0002`, making every user's new files writable by everyone else!

```bash
# Verify User Private Group setting in /etc/login.defs
grep "^USERGROUPS_ENAB" /etc/login.defs
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. Scenario: An engineer departs the company immediately. What is the complete, secure procedure to lock out their Linux account (`dev_john`) immediately without destroying audit evidence or breaking shared team files?

**Answer:** Do **not** immediately run `userdel -r` before auditing! Instead, lock password login, expire the account immediately, set the shell to `/usr/sbin/nologin`, and terminate any active processes owned by `dev_john`.

- **Detailed Explanation:** Run `sudo usermod -L -e 1 -s /usr/sbin/nologin dev_john` (`-L` locks `/etc/shadow` hash, `-e 1` expires the account at epoch day 1 in PAM so scheduled tasks fail, and `-s /usr/sbin/nologin` blocks interactive shells). Next, check and stop running processes/cron jobs (`ps -u dev_john`, `crontab -r -u dev_john`, `pkill -u dev_john`), archive `/home/dev_john`, reassign shared project file ownership (`chown`), and only then run `userdel -r`.
- **Interviewer Expectation:** Combining `-L` + `-e 1` + `/usr/sbin/nologin` + killing active processes (`pkill -u`) + checking `crontab` before deletion.
- **Common Mistake:** Only running `passwd -l dev_john`, which leaves active terminal sessions running and still allows `dev_john`'s `cron` jobs to execute!

```bash
# Immediately lock password, expire account in PAM, block shell, and check processes
sudo usermod -L -e 1 -s /usr/sbin/nologin dev_john
ps -u dev_john
```

### Q23. Scenario: A junior admin mistakenly edited `/etc/sudoers` directly without `visudo`, introduced a syntax typo, and logged out. Now every `sudo` command fails with `syntax error near line 28`, and the `root` password is locked (Ubuntu default). How can this be fixed on a local Linux host?

**Answer:** If **`pkexec`** (Polkit) is installed and an admin user session is active, run **`pkexec visudo`** to authenticate via PolicyKit—which uses its own independent SUID binary (`/usr/bin/pkexec`) rather than `/etc/sudoers`—and repair line 28 immediately!

- **Detailed Explanation:** Unlike `sudo`, Polkit checks administrative group membership (`sudo` on Ubuntu, `wheel` on RHEL) independently of `/etc/sudoers`. If `pkexec` is unavailable on a minimal server, reboot into the **GRUB2** menu, append `systemd.unit=rescue.target` (or `rd.break` on RHEL / `init=/bin/bash` on Ubuntu, remount `/` `rw`), run `visudo` as `root`, and reboot cleanly.
- **Interviewer Expectation:** Knowing `pkexec visudo` for zero-downtime live recovery plus GRUB rescue/single-user recovery as the universal fallback.
- **Common Mistake:** Rebuilding the server from scratch when `pkexec visudo` fixes a broken `/etc/sudoers` file in 10 seconds without rebooting.

```bash
# Live recovery of a corrupted /etc/sudoers file via Polkit without sudo
pkexec visudo
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q24. What is the difference between `id`, `whoami`, and `who`?

**Answer:** **`whoami`** prints only the single effective username (`id -un`); **[`id`](https://man7.org/linux/man-pages/man1/id.1.html)** prints full numeric and named security context (`uid`, `gid`, all supplementary `groups`, and SELinux context `-Z` on RHEL); and **`who`** lists all users currently logged into active TTY/PTS terminals on the machine.

- **Detailed Explanation:** During permission troubleshooting or privilege-escalation verification (`sudo -u`), `id` is always preferred over `whoami` because it confirms whether supplementary groups and SELinux contexts (`unconfined_u:...`) were actually applied to the current process.
- **Interviewer Expectation:** Preferring `id` for comprehensive UID/GID/supplementary-group verification vs `who` (`w`) for active terminal sessions.
- **Common Mistake:** Confusing `whoami` (current process effective user) with `who am i` / `logname` (original user attached to the controlling terminal before `su`/`sudo`).

```bash
# Compare full effective identity vs active logged-in terminal sessions
id
who
```

### Q25. Can two different usernames in `/etc/passwd` share the exact same UID (for example, `UID 0`)?

**Answer:** Technically `/etc/passwd` allows duplicate UIDs, **but doing so is a severe security anti-pattern** (and a classic persistence backdoor technique) because the Linux kernel treats both usernames as the **exact same user** (`UID 0 = root`)!

- **Detailed Explanation:** Because kernel permission checks only inspect numeric UIDs, a second entry like `sysbackup:x:0:0::/root:/bin/bash` enjoys full unrestricted `root` privileges while obscuring audit trails (`ls -l` and `ps` map `UID 0` to whichever entry appears **first** in `/etc/passwd`). Security audits routinely scan `/etc/passwd` to guarantee `root` is the sole `UID 0` account.
- **Interviewer Expectation:** Recognizing duplicate `UID 0` accounts as a critical security vulnerability and knowing how to audit `/etc/passwd` with `awk` or `pwck`.
- **Common Mistake:** Thinking creating a second `UID 0` account provides proper per-admin accountability instead of configuring `sudo` (`%sudo` / `%wheel`) with individual UIDs.

```bash
# Audit /etc/passwd to ensure ONLY 'root' has UID 0, and run integrity check
awk -F: '$3 == 0 {print $1}' /etc/passwd
sudo pwck -r
```

### Q26. How do `/etc/passwd` and `/etc/group` integrity checks (`pwck` and `grpck`) help system administrators?

**Answer:** **[`pwck`](https://man7.org/linux/man-pages/man8/pwck.8.html)** and **[`grpck`](https://man7.org/linux/man-pages/man8/grpck.8.html)** verify the structural integrity of `/etc/passwd`, `/etc/shadow`, `/etc/group`, and `/etc/gshadow`—detecting malformed field counts, duplicate names, missing `/etc/shadow` counterparts, nonexistent home directories, or invalid login shells.

- **Detailed Explanation:** Running `sudo pwck -r` and `sudo grpck -r` (`-r` read-only report mode) is best practice during security hardening and post-migration health checks on both Ubuntu and RHEL. Similarly, if editing `/etc/passwd` or `/etc/group` manually in rare emergencies, always use **`vipw`** and **`vigr`** (the lock-safe equivalents of `visudo`).
- **Interviewer Expectation:** Mentioning `pwck -r` / `grpck -r` validation and safe file locking with `vipw` / `vigr`.
- **Common Mistake:** Editing `/etc/passwd` directly with a plain editor while a concurrent `useradd` or `passwd` command writes to it, risking file corruption.

```bash
# Run non-destructive read-only integrity checks on user and group databases
sudo pwck -r
sudo grpck -r
```

</div>
