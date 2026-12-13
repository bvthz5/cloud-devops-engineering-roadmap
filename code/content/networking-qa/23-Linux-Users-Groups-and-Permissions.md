# Chapter 23 — Linux Users, Groups and Permissions

---

## ⚡ Chapter 23: Core Questions & Answers

### Q1. How does Linux user and group management work?

**Difficulty:** Beginner | **Answer:** Linux enforces multi-user isolation by assigning every account a numeric **User ID (UID)**, a **primary Group ID (GID)**, and optional **supplementary groups**. The kernel evaluates all file access and process capabilities purely using these numeric UIDs and GIDs, while usernames and group names exist for human readability.

- **Three Categories of Linux Users:**
  1. **Root / Superuser (`UID 0`):** Unrestricted administrative privileges across the entire system.
  2. **System / Service Accounts (`UID 1–999`):** Non-interactive accounts created for daemons (e.g., `nginx`, `postgres`, `www-data`) with `/usr/sbin/nologin` or `/bin/false` shells for least-privilege isolation.
  3. **Regular Users (`UID >= 1000`):** Interactive login accounts with home directories under `/home/<user>`.
- **Essential User & Group Administration Commands:**
  ```bash
  # Create a user with home directory (-m) and bash shell (-s)
  sudo useradd -m -s /bin/bash alice

  # Set or change password
  sudo passwd alice

  # Create a group and add alice to supplementary groups (-aG = append + group)
  # CRITICAL: Always use -a with -G; omitting -a overwrites existing supplementary groups!
  sudo groupadd devops
  sudo usermod -aG devops,docker alice

  # Inspect current or target user identity (UID, GID, all groups)
  id alice

  # Lock, unlock, or delete user + home directory (-r)
  sudo usermod -L alice
  sudo userdel -r alice
  ```

---

### Q2. What are `/etc/passwd` and `/etc/shadow`?

**Difficulty:** Beginner | **Answer:** **`/etc/passwd`** is a world-readable (`644`) colon-delimited file storing public user account metadata (username, UID, GID, home directory, login shell), whereas **`/etc/shadow`** is a root-restricted (`640` or `000`) file storing salted password hashes and password aging policies so unprivileged users cannot run offline cracking attacks against password hashes.

- **Format of `/etc/passwd` (7 colon-separated fields):**
  ```text
  alice:x:1001:1001:Alice DevOps:/home/alice:/bin/bash
    │   │  │    │       │           │          └── 7. Login shell (/usr/sbin/nologin disables login)
    │   │  │    │       │           └───────────── 6. Home directory
    │   │  │    │       └───────────────────────── 5. GECOS / Full name comment
    │   │  │    └───────────────────────────────── 4. Primary GID
    │   │  └────────────────────────────────────── 3. UID
    │   └───────────────────────────────────────── 2. Placeholder 'x' (hash lives in /etc/shadow)
    └───────────────────────────────────────────── 1. Username
  ```
- **Format of `/etc/shadow` (9 colon-separated fields):**
  ```text
  alice:$y$j9T$SaltValue...$HashValue...:19800:0:99999:7:::
  ```
  - Field 2 contains the algorithm ID (`$6$` = SHA-512, `$y$` = yescrypt), random salt, and password hash—or `!` / `*` if the account is locked or has no password login.
  - Fields 3–8 track last password change (days since Jan 1, 1970), min/max age, warning days, inactivity lock, and account expiration date.
  - *(Note: Group definitions similarly live in **`/etc/group`** and **`/etc/gshadow`**.)*

---

### Q3. How does `chmod` work (symbolic and octal)?

**Difficulty:** Beginner | **Answer:** **`chmod`** (change mode) modifies the read (`r`), write (`w`), and execute (`x`) permissions of files and directories for three classes of users—**Owner (`u`)**, **Group (`g`)**, and **Others (`o`)**—using either **symbolic notation** (relative changes like `u+x`) or **octal numeric notation** (absolute 3- or 4-digit bitmasks like `750`).

- **What `r`, `w`, `x` Mean on Files vs. Directories:**
  - **`r` (4):** File = read contents; Directory = list filenames (`ls`).
  - **`w` (2):** File = modify/truncate contents; Directory = create, rename, or delete files inside it (even if you do not own the file!).
  - **`x` (1):** File = execute as program/script; Directory = traverse (`cd` into it and access file inodes/metadata).
- **Octal Calculation (`r=4`, `w=2`, `x=1`):**
  - `7` (`4+2+1` = `rwx`), `6` (`4+2` = `rw-`), `5` (`4+1` = `r-x`), `4` (`r--`), `0` (`---`).
  - Example: `chmod 750 deploy.sh` → Owner `rwx` (7), Group `r-x` (5), Others `---` (0).
- **Symbolic Notation (`[ugoa][+-=][rwx]`):**
  ```bash
  chmod u+x deploy.sh          # Add execute permission for owner only
  chmod g+w,o-rwx config.yaml  # Add group write, remove all access for others
  chmod -R a+rX /var/www/html  # Capital X adds +x ONLY to directories and already-executable files
  ```

---

### Q4. How do `chown` and `chgrp` work?

**Difficulty:** Beginner | **Answer:** **`chown`** changes the user owner and/or group owner of files and directories (`chown user:group path`), while **`chgrp`** specifically changes only the group ownership—both typically requiring `root`/`sudo` privileges to transfer file ownership to another user.

- **Common Syntax & Patterns:**
  ```bash
  # Change both owner and group
  sudo chown www-data:www-data /var/www/app

  # Change only owner (keep current group)
  sudo chown alice report.txt

  # Change only group using chown (colon prefix) or chgrp
  sudo chown :devops /opt/shared
  sudo chgrp devops /opt/shared

  # Recursively update ownership for an application directory
  sudo chown -R appuser:appgroup /var/lib/myapp

  # Copy ownership from a reference file
  sudo chown --reference=/etc/nginx/nginx.conf /etc/nginx/conf.d/site.conf
  ```
- **Security Tip:** Be cautious with `chown -R` in directories containing user-controlled symlinks; by default GNU `chown -R` does not follow symlinks (`-P`), preventing symlink-traversal privilege escalation.

---

### Q5. What is `umask`?

**Difficulty:** Intermediate | **Answer:** **`umask`** (user file-creation mode mask) is a per-process/shell bitmask that **subtracts** (masks out) permissions from the system's default base permissions whenever a new file or directory is created.

- **How `umask` Calculates Initial Permissions:**
  - **Base Defaults:** New directories start with **`777`** (`rwxrwxrwx`); new regular files start with **`666`** (`rw-rw-rw-`, never executable by default).
  - **Formula:** `Effective Permissions = Base Default AND (NOT umask)` (essentially subtracting masked bits).

| `umask` Value | Masked Bits | New Directory (`777 - umask`) | New File (`666 - umask`) | Typical Usage |
| :--- | :--- | :--- | :--- | :--- |
| **`0022`** (Default) | No write for group/others | `755` (`rwxr-xr-x`) | `644` (`rw-r--r--`) | Standard server/root default |
| **`0002`** | No write for others | `775` (`rwxrwxr-x`) | `664` (`rw-rw-r--`) | Shared team collaboration directories |
| **`0027`** | No write for group; none for others | `750` (`rwxr-x---`) | `640` (`rw-r-----`) | Hardened enterprise servers |
| **`0077`** | None for group or others | `700` (`rwx------`) | `600` (`rw-------`) | Private keys, `~/.ssh`, sensitive secrets |

```bash
umask          # View current umask (e.g., 0022)
umask -S       # Symbolic view (u=rwx,g=rx,o=rx)
umask 0027     # Set stricter umask for current shell session
```

---

### Q6. What are SUID, SGID, and the sticky bit?

**Difficulty:** Intermediate | **Answer:** **SUID (`4`)**, **SGID (`2`)**, and the **Sticky Bit (`1`)** are three special Linux permission bits (the first digit of a 4-digit octal mode like `4755`) that alter execution identity or directory deletion/inheritance rules beyond standard `rwx` permissions.

| Special Bit | Octal | Letter in `ls -l` | Effect on Files | Effect on Directories |
| :--- | :--- | :--- | :--- | :--- |
| **SUID** (Set User ID) | `4000` | `s` (or `S` if no `x`) in owner field (`rwsr-xr-x`) | Process executes with the **file owner's UID** (e.g., `/usr/bin/passwd` runs as `root` to edit `/etc/shadow`) | Ignored on Linux |
| **SGID** (Set Group ID) | `2000` | `s` (or `S`) in group field (`rwxr-sr-x`) | Process executes with the **file group's GID** | New files/subdirs created inside **inherit the directory's group** (great for shared team folders) |
| **Sticky Bit** | `1000` | `t` (or `T`) in others field (`rwxrwxrwt`) | Ignored on modern Linux | Only the **file owner, directory owner, or `root`** can delete/rename files inside (e.g., `/tmp`) |

```bash
# Set SGID on a shared project folder so all new files belong to group 'devops'
sudo chmod 2775 /srv/shared-code

# Set Sticky Bit on a shared dropbox directory (like /tmp)
sudo chmod 1777 /srv/dropbox

# Audit system for unexpected SUID binaries (common privilege-escalation vector)
find / -xdev -perm -4000 -type f 2>/dev/null
```

---

### Q7. What are Linux Access Control Lists (ACLs)?

**Difficulty:** Intermediate | **Answer:** **POSIX Access Control Lists (ACLs)** extend classic single-owner/single-group Unix permissions by letting you grant or deny `rwx` access to **multiple specific users and multiple specific groups** on any individual file or directory, plus define **default ACLs** inherited by newly created files.

- **When Standard Permissions Are Not Enough:** Suppose `/srv/app` is owned by `alice:devs`, but you need `bob` (not in `devs`) to have read-only access and `ci-runner` to have read-write access—without creating extra OS groups.
- **Inspecting & Managing ACLs (`getfacl`, `setfacl`):**
  - In `ls -l`, a `+` after the permission string (e.g., `-rw-r--r--+`) indicates an extended ACL is attached.
  ```bash
  # View current ACLs on a directory
  getfacl /srv/app

  # Grant user 'bob' read+execute and 'ci-runner' full rwx
  sudo setfacl -m u:bob:rx,u:ci-runner:rwx /srv/app

  # Set a Default ACL (-d) so all future files created inside inherit bob's rx access
  sudo setfacl -d -m u:bob:rx /srv/app

  # Remove a specific user's ACL entry (-x) or strip all ACLs (-b)
  sudo setfacl -x u:bob /srv/app
  sudo setfacl -b /srv/app
  ```

---

### Q8. How do `sudo` and `/etc/sudoers` work?

**Difficulty:** Intermediate | **Answer:** **`sudo`** (superuser do) allows authorized non-root users to run specific commands as `root` (or another user) according to fine-grained rules in **`/etc/sudoers`** and **`/etc/sudoers.d/`**, providing accountability through full command audit logging without sharing the `root` password.

- **Rule Syntax in `/etc/sudoers`:**
  ```text
  # user/group   hosts = (run_as_user:run_as_group)   [NOPASSWD:] commands
  %sudo          ALL=(ALL:ALL) ALL
  deploy         ALL=(root) NOPASSWD: /usr/bin/systemctl restart nginx, /usr/bin/systemctl status nginx
  ```
- **Best Practices for Managing `sudo`:**
  1. **Always edit via `visudo` (`sudo visudo -f /etc/sudoers.d/deploy`):** `visudo` validates syntax and acquires a file lock before saving—preventing a typo from locking every administrator out of `sudo`.
  2. **Use `/etc/sudoers.d/` Drop-in Files:** Keep package updates clean instead of editing `/etc/sudoers` directly.
  3. **Principle of Least Privilege:** Grant exact binary paths (with fixed arguments where possible) rather than `ALL`, and avoid granting `sudo` to editors (`vim`, `less`, `find`) that allow escaping to a root shell.
  4. **Audit Logs:** Every `sudo` invocation is logged to `/var/log/auth.log` (Debian/Ubuntu) or `/var/log/secure` (RHEL/Rocky) and `journalctl`.

---

### Q9. How do you troubleshoot Linux permission issues?

**Difficulty:** Intermediate | **Answer:** Troubleshooting Linux permission errors ("Permission denied" or "Operation not permitted") requires checking **four independent layers** in order: the **caller's identity (`UID/GID`)**, **every parent directory's execute (`+x`) bit** along the full path, **file `rwx`/ACL/immutable attributes**, and **Mandatory Access Control (SELinux/AppArmor)** or filesystem mount flags.

- **Step-by-Step Diagnostic Checklist:**
  1. **Verify Process Identity (`id`, `ps`):** Check which user/group the failing service actually runs as (`ps -eo user,group,comm | grep nginx`). Remember: adding a user to a group requires a **new login session** or service restart for the new GID to apply!
  2. **Check the Entire Directory Path (`namei -l`):** A process needs `+x` (traverse) on **every** parent directory from `/` down to the target file—even if the file itself is `777`.
     ```bash
     namei -l /var/www/app/config/settings.json
     ```
  3. **Check ACLs & Immutable Flags (`getfacl`, `lsattr`):**
     - An ACL `mask` (`getfacl file`) can silently restrict group/user permissions even when `ls -l` looks permissive.
     - Immutable bit (`lsattr file` showing `----i--------`) blocks even `root` from modifying/deleting a file until removed with `sudo chattr -i file`.
  4. **Check Mount Options (`findmnt` / `mount`):** Read-only (`ro`) or `noexec` mounts block writes or script execution regardless of `chmod 777`.
  5. **Check SELinux / AppArmor Logs:**
     - On RHEL/Rocky (`getenforce` = `Enforcing`), check `/var/log/audit/audit.log` (`ausearch -m avc -ts recent`) or file contexts (`ls -Z`).
     - On Ubuntu/Debian, check `sudo aa-status` and `dmesg | grep -i apparmor`.
