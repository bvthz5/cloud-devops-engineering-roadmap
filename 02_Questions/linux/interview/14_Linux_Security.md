<div align="center">

# 14. Linux Security — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[🏠 Master Index](./README.md) | [⬅️ Prev: 13. Scheduling & Automation](./13_Scheduling_and_Automation.md) | [➡️ Next: 15. Kernel & Architecture](./15_Linux_Kernel_and_Architecture.md)

</div>

---

<div align="justify">

## 📊 Topic Classification Overview

| Category | Core Concepts & Tools Covered |
|:---|:---|
| **Privilege Management** | `root` (`UID 0`) risks, Principle of Least Privilege, `sudo`, `/etc/sudoers`, `/etc/sudoers.d/`, `visudo` |
| **File & Mount Security** | SUID/SGID/Sticky bit auditing (`find / -perm /6000`), world-writable files, `/tmp` hardening (`noexec,nosuid,nodev`) |
| **Authentication & PAM** | Password aging (`/etc/login.defs`, `chage`), PAM (`/etc/pam.d/`, `auth`, `account`, `password`, `session`), `pam_pwquality`, `pam_faillock` |
| **SSH & Host Firewall Theory** | SSH daemon hardening concepts (`sshd_config`: key-based auth, `PermitRootLogin`, `AllowUsers`); kernel `netfilter`, `ufw` (Ubuntu) vs `firewalld` (RHEL) concepts |
| **Mandatory Access Control (MAC)** | SELinux on RHEL (`Enforcing`/`Permissive`/`Disabled`, `user:role:type:level`, `ls -Z`, `restorecon`, `semanage`, booleans) vs AppArmor on Ubuntu (`aa-status`, `enforce`/`complain`) |
| **Auditing, Patching & Hardening** | `auditd` (`/var/log/audit/audit.log`, `ausearch`, `aureport`), `unattended-upgrades` vs `dnf update --security`, attack surface reduction |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

1. **What makes the `root` account (`UID 0`) uniquely powerful in Linux?**
   Any process running with effective [**`UID 0`**](https://man7.org/linux/man-pages/man7/credentials.7.html) (and full kernel capabilities) bypasses standard Discretionary Access Control (DAC) permission checks, making direct shared `root` logins dangerous and untraceable to an individual administrator.

2. **Why must you edit `/etc/sudoers` exclusively with `visudo`?**
   [**`visudo(8)`**](https://man7.org/linux/man-pages/man8/visudo.8.html) locks `/etc/sudoers` against simultaneous edits and validates syntax before saving; saving a malformed file directly with a normal editor breaks `sudo` system-wide.

3. **What is the core difference between DAC and MAC in Linux?**
   **Discretionary Access Control (DAC)** lets file owners set `rwx` permissions and ACLs at their discretion, whereas **Mandatory Access Control (MAC)** (SELinux or AppArmor) enforces kernel-level security policies centrally even against `root` processes.

4. **Which Mandatory Access Control framework is default on RHEL vs Ubuntu/Debian?**
   **RHEL/Rocky/AlmaLinux** uses **SELinux** (inode label-based Type Enforcement), whereas **Ubuntu/Debian** uses **AppArmor** (filepath-based application confinement profiles).

5. **What are the four PAM management groups configured inside `/etc/pam.d/`?**
   [**PAM**](https://man7.org/linux/man-pages/man7/pam.7.html) organizes authentication workflows into four module types: **`auth`** (verify identity), **`account`** (check account validity/expiry), **`password`** (update credentials/complexity), and **`session`** (setup/teardown user environment and limits).

6. **How do you quickly check SELinux and AppArmor status from the terminal?**
   Run [**`getenforce`**](https://man7.org/linux/man-pages/man8/getenforce.8.html) (or `sestatus`) on RHEL to see if SELinux is `Enforcing`, `Permissive`, or `Disabled`, and run `sudo aa-status` on Ubuntu/Debian to inspect loaded AppArmor profiles.

7. **What kernel subsystem powers host-based firewalls in Linux?**
   Both `ufw` (Ubuntu/Debian) and `firewalld` (RHEL) are user-space management frontends that configure packet-filtering rules inside the Linux kernel's [**`netfilter`**](https://docs.kernel.org/networking/netfilter-hooks.html) (`nftables`/`iptables`) subsystem.

8. **Which daemon records tamper-evident kernel-level security events in Linux?**
   The [**`auditd`**](https://man7.org/linux/man-pages/man8/auditd.8.html) daemon captures system calls, file watches, privilege escalations, and MAC denials into `/var/log/audit/audit.log`, queried via `ausearch` and summarized via `aureport`.

---

## 🟢 Part 2: Basic Interview Questions

### Q9. Why should administrators avoid direct `root` logins, and how does `sudo` enforce least privilege?

**Answer:** Logging in directly as `root` (`UID 0`) eliminates individual accountability and increases the blast radius of typos or compromised sessions. [**`sudo(8)`**](https://man7.org/linux/man-pages/man8/sudo.8.html) lets administrators authenticate with their own credentials to run only authorized privileged commands while recording a detailed audit trail.

- **Detailed Explanation:** Every `sudo` invocation logs the invoking username, working directory, TTY, target user, and exact command executed (`/var/log/auth.log` on Ubuntu/Debian; `/var/log/secure` on RHEL). Furthermore, privileges can be scoped down to specific binaries (for example, allowing an operator to run `systemctl restart nginx` without full root shell access), upholding the **Principle of Least Privilege**.
- **Interviewer Expectation:** Highlighting individual accountability (audit trail), granular command scoping, and avoiding shared root credentials.
- **Common Mistake:** Granting `ALL=(ALL) NOPASSWD: ALL` to every developer by default, negating command restriction and password verification.

```bash
# Inspect recent sudo command executions in the system journal
sudo journalctl _COMM=sudo -n 20 --no-pager
```

### Q10. How are `sudo` rules structured in `/etc/sudoers` and `/etc/sudoers.d/`, and why is `visudo` mandatory?

**Answer:** `sudo` policies follow the syntax `who host=(runas_user:runas_group) commands` inside `/etc/sudoers` or modular drop-in files under `/etc/sudoers.d/`. You must always edit them using [**`visudo`**](https://man7.org/linux/man-pages/man8/visudo.8.html) (or `visudo -f /etc/sudoers.d/team`) so syntax errors are caught before installation.

- **Detailed Explanation:** On Ubuntu/Debian, members of the **`sudo`** group receive full administrative privileges, whereas on RHEL/Rocky/AlmaLinux, the **`wheel`** group serves this role (`%wheel ALL=(ALL) ALL`). Placing custom rules in `/etc/sudoers.d/<name>` (permissions `0440`, no dots or `~` in filenames) keeps OS package upgrades clean.
- **Interviewer Expectation:** Knowing the `sudo` vs `wheel` group difference across Ubuntu and RHEL, `/etc/sudoers.d/` drop-ins, and `visudo -c` syntax checking.
- **Common Mistake:** Naming a drop-in file `/etc/sudoers.d/app.conf`—by default `sudo` ignores filenames in `/etc/sudoers.d/` containing a period (`.`) to skip backup files!

```bash
# Validate syntax of a modular drop-in file safely
sudo visudo -f /etc/sudoers.d/webadmins
sudo visudo -c
```

### Q11. What are the core SSH daemon security hardening concepts in `/etc/ssh/sshd_config`?

**Answer:** Conceptually, securing the OpenSSH daemon (`sshd`) centers on replacing brute-forceable passwords with **asymmetric cryptographic key authentication** and restricting which accounts are allowed to establish administrative sessions.

- **Detailed Explanation:** In `/etc/ssh/sshd_config` (or `/etc/ssh/sshd_config.d/*.conf`), key hardening controls include:
  - **Key-Based vs Password Auth:** Public keys sit in `~/.ssh/authorized_keys` (`0600` inside `0700` `~/.ssh`), while the private key never leaves the client; setting `PasswordAuthentication no` and `KbdInteractiveAuthentication no` eliminates password-guessing attacks.
  - **Root & User Restrictions:** Setting `PermitRootLogin no` forces admins to authenticate as standard users first and escalate via `sudo`, while `AllowUsers` or `AllowGroups` explicitly whitelists permitted OS accounts. Always validate changes with `sshd -t` before reloading `ssh` (Ubuntu) or `sshd` (RHEL).
- **Interviewer Expectation:** Explaining asymmetric key auth advantages, `PermitRootLogin no`, `PasswordAuthentication no`, `AllowUsers`, and `sshd -t` validation.
- **Common Mistake:** Disabling `PasswordAuthentication` and reloading `sshd` before testing that public-key login and `~/.ssh` permissions (`700`/`600`) actually work in a separate session.

```bash
# Validate sshd configuration syntax before reloading the daemon
sudo sshd -t && sudo systemctl reload sshd
```

### Q12. How do you audit a Linux filesystem for risky SUID, SGID, and world-writable files?

**Answer:** **SUID (`4000`)** and **SGID (`2000`)** bits allow an executable to run with the privileges of its file owner or group (often `root`) rather than the user running it. Auditing them regularly with [**`find(1)`**](https://man7.org/linux/man-pages/man1/find.1.html) prevents privilege escalation from rogue or misconfigured binaries.

- **Detailed Explanation:** An unexpected SUID-root binary (such as `vim`, `python3`, or `find`) lets any local user spawn an instant root shell. Similarly, world-writable files (`-perm -0002`) allow unprivileged users to tamper with scripts or configs, and world-writable directories lacking the sticky bit (`1000`) allow users to delete others' files.
- **Interviewer Expectation:** Writing accurate `find` permission masks (`/6000` for SUID or SGID, `-0002` for world-writable) and explaining SUID privilege escalation risk.
- **Common Mistake:** Confusing `-perm -6000` (requires **both** SUID and SGID set) with `-perm /6000` (matches **either** SUID or SGID set).

```bash
# Find all SUID or SGID binaries across local filesystems
sudo find / -xdev -type f -perm /6000 -ls 2>/dev/null
# Find world-writable directories missing the sticky bit
sudo find / -xdev -type d \( -perm -0002 -a ! -perm -1000 \) 2>/dev/null
```

### Q13. How are password aging policies configured for new users versus existing users?

**Answer:** Default password aging parameters for **newly created** accounts are defined in `/etc/login.defs`, whereas aging policies for **existing** accounts (stored in `/etc/shadow`) are inspected and modified using [**`chage(1)`**](https://man7.org/linux/man-pages/man1/chage.1.html).

- **Detailed Explanation:** Directives like `PASS_MAX_DAYS`, `PASS_MIN_DAYS`, and `PASS_WARN_AGE` inside `/etc/login.defs` are copied into `/etc/shadow` only at `useradd` time—editing `/etc/login.defs` does **not** retroactively update existing users. For existing accounts, `chage -l <user>` displays expiration dates, `chage -M 90 <user>` sets maximum password age, and `chage -d 0 <user>` forces an immediate password reset on next login.
- **Interviewer Expectation:** Distinguishing `/etc/login.defs` (future users) from `chage` (existing users in `/etc/shadow`).
- **Common Mistake:** Editing `PASS_MAX_DAYS` in `/etc/login.defs` and assuming existing user accounts automatically inherit the new 90-day policy.

```bash
sudo chage -l alice                 # View password aging details
sudo chage -M 90 -m 7 -W 14 alice   # Max 90d, min 7d, 14d warning
sudo chage -d 0 alice               # Force password change on next login
```

### Q14. How are security updates inspected and automated on Ubuntu/Debian versus RHEL systems?

**Answer:** Timely security patching closes known CVEs in the kernel and user-space libraries without requiring major version upgrades. Ubuntu/Debian automates security patching via **`unattended-upgrades`**, while RHEL/Rocky/AlmaLinux uses **`dnf update --security`** and **`dnf-automatic`**.

- **Detailed Explanation:** On RHEL-based distributions, errata metadata allows administrators to list advisories (`dnf updateinfo list security`) and install strictly security patches (`sudo dnf update --security -y`) without pulling unrelated feature updates. On Ubuntu/Debian, `/etc/apt/apt.conf.d/50unattended-upgrades` pulls packages specifically from the `${distro_codename}-security` pocket automatically. Note that kernel updates require a reboot (checked via `/var/run/reboot-required` on Ubuntu or `needs-restarting -r` on RHEL).
- **Interviewer Expectation:** Knowing distro-specific security patching tools (`unattended-upgrades` vs `dnf --security` / `dnf-automatic`) and post-patch service/kernel restart checks.
- **Common Mistake:** Updating `glibc`, `openssl`, or `linux-image`/`kernel` packages and assuming running processes use the patched code without restarting affected services (`needs-restarting -s`) or rebooting.

```bash
# RHEL security-only patching and reboot check
sudo dnf updateinfo list security
sudo dnf update --security -y && sudo needs-restarting -r
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q15. What is PAM (Pluggable Authentication Modules), and how do its four management groups work?

**Answer:** [**PAM**](https://man7.org/linux/man-pages/man7/pam.7.html) is a modular authentication framework that decouples Linux applications (`login`, `sshd`, `sudo`, `passwd`) from underlying authentication mechanisms. Instead of hardcoding `/etc/shadow` checks, PAM-aware programs consult per-service policy stacks in `/etc/pam.d/`.

- **Detailed Explanation:** Each PAM configuration file chains shared library modules (`pam_unix.so`, `pam_faillock.so`, `pam_limits.so`) across four management groups:
  - **`auth`:** Verifies who the user is (checks passwords, tokens) and grants credentials.
  - **`account`:** Verifies non-credential authorization (is the account expired, locked, or permitted at this time?).
  - **`password`:** Enforces complexity rules and updates authentication tokens (`passwd`).
  - **`session`:** Performs post-login setup and logout cleanup (creating home directories via `pam_mkhomedir.so`, applying `/etc/security/limits.conf` via `pam_limits.so`, mounting namespaces).
- **Interviewer Expectation:** Naming all four PAM groups (`auth`, `account`, `password`, `session`) and explaining why PAM modularizes authentication across services.
- **Common Mistake:** Editing `/etc/pam.d/common-*` (Ubuntu) or `/etc/pam.d/system-auth` (RHEL) carelessly without keeping an active root terminal open to test login first.

```bash
ls /etc/pam.d/                  # View per-service PAM policy files
grep -v '^#' /etc/pam.d/sudo    # Inspect PAM stack used by sudo
```

### Q16. How do `pam_pwquality` and `pam_faillock` enforce password complexity and brute-force lockouts?

**Answer:** **`pam_pwquality`** enforces password strength rules (length, character classes, dictionary checks) during password changes, while **`pam_faillock`** tracks consecutive failed authentication attempts and temporarily locks targeted accounts to stop brute-force guessing.

- **Detailed Explanation:** Password complexity settings live centrally in `/etc/security/pwquality.conf` (such as `minlen = 14`, `dcredit = -1`, `ucredit = -1`, `difok = 4`), replacing legacy `pam_cracklib`. Account lockout settings live in `/etc/security/faillock.conf` (for example, `deny = 5`, `unlock_time = 900`), replacing deprecated `pam_tally2`. Administrators view and clear lockouts using the `faillock` command.
- **Interviewer Expectation:** Referencing modern `pam_pwquality` (`/etc/security/pwquality.conf`) and `pam_faillock` (`faillock --user <name> --reset`) rather than obsolete `pam_tally2`.
- **Common Mistake:** Trying to unlock a `pam_faillock`-locked account using `passwd -u` or `usermod -U`—those modify `/etc/shadow` password locks, whereas failed-attempt counters must be cleared via `faillock --reset`!

```bash
faillock --user bob                     # Inspect failed login tally for bob
sudo faillock --user bob --reset        # Unlock account locked by pam_faillock
```

### Q17. Explain Discretionary Access Control (DAC) versus Mandatory Access Control (MAC) in Linux.

**Answer:** Under **DAC** (standard `rwx` permissions and POSIX ACLs), resource owners control access to their own files, and any compromised daemon running as `root` or a service user has unrestricted access to everything that UID can read or write. **MAC** adds a kernel-enforced confinement policy via **Linux Security Modules (LSM)** that restricts processes strictly to authorized actions regardless of UID.

- **Detailed Explanation:** Linux evaluates **DAC first**, and **MAC second**—access is granted only if *both* checks pass (MAC never overrides a `chmod 000` DAC denial). For example, if a vulnerability compromises an `nginx` worker process, MAC prevents that process from reading `/etc/shadow` or writing outside web directories even if DAC permissions were misconfigured as world-readable/writable.
- **Interviewer Expectation:** Explaining the two-stage evaluation order (DAC checked before MAC) and containment of compromised daemons.
- **Common Mistake:** Thinking SELinux or AppArmor can grant access when standard Linux file permissions (`chmod`/`chown`) deny it.

```bash
# Inspect both DAC permissions (-l) and SELinux MAC context (-Z) together
ls -laZ /var/www/html
```

### Q18. What are the three SELinux modes on RHEL/Rocky Linux, and how do you inspect or switch them?

**Answer:** SELinux operates in one of three modes: **`Enforcing`** (blocks policy violations and logs `AVC` denials), **`Permissive`** (allows all actions to succeed while logging `AVC` denials for troubleshooting), and **`Disabled`** (completely turns off SELinux enforcement and labeling).

- **Detailed Explanation:** Use `getenforce` or `sestatus` to inspect the current mode. `sudo setenforce 0` switches temporarily at runtime to `Permissive`, and `sudo setenforce 1` switches back to `Enforcing` (neither persists across reboots and neither can toggle `Disabled`). Persistent configuration is managed in `/etc/selinux/config` (`SELINUX=enforcing` or `permissive`), while completely disabling SELinux on modern RHEL 9+ requires kernel parameter `selinux=0` via `grubby`.
- **Interviewer Expectation:** Knowing `Enforcing` vs `Permissive` vs `Disabled`, `getenforce`/`setenforce`, and using `Permissive` temporarily to diagnose issues instead of disabling SELinux.
- **Common Mistake:** Permanently setting `SELINUX=disabled` at the first sign of a permission issue instead of testing with `setenforce 0` and fixing the file label or boolean.

```bash
getenforce                  # Output: Enforcing, Permissive, or Disabled
sudo setenforce 0           # Temporarily switch to Permissive for debugging
sudo setenforce 1           # Return immediately to Enforcing
```

### Q19. What is AppArmor on Ubuntu/Debian, and how does it differ architecturally from SELinux?

**Answer:** [**AppArmor**](https://man7.org/linux/man-pages/man7/apparmor.7.html) is the default Mandatory Access Control LSM on Ubuntu and Debian. Unlike SELinux—which attaches security labels to filesystem inodes—AppArmor confines programs using human-readable, **filepath-based profiles** stored in `/etc/apparmor.d/`.

- **Detailed Explanation:** Each AppArmor profile defines which file paths, capabilities (such as `capability net_bind_service`), and libraries a specific binary (e.g., `/usr/sbin/mysqld` -> `/etc/apparmor.d/usr.sbin.mysqld`) may access. Profiles operate in **`enforce` mode** (blocks + logs violations) or **`complain` mode** (allows + logs violations to `journald`/`auditd`, analogous to SELinux Permissive), toggled with `aa-enforce` and `aa-complain` from `apparmor-utils`.
- **Interviewer Expectation:** Contrasting AppArmor's **path-based** profiles (`/etc/apparmor.d/`, `enforce` vs `complain`) with SELinux's **inode label-based** Type Enforcement.
- **Common Mistake:** Assuming moving or renaming a file behaves identically in AppArmor and SELinux—because AppArmor matches file paths, moving a file into an allowed path automatically grants access, whereas SELinux retains the old inode label on `mv`.

```bash
sudo aa-status                                  # View loaded profiles and modes
sudo aa-complain /etc/apparmor.d/usr.sbin.cupsd # Set profile to complain mode
sudo aa-enforce /etc/apparmor.d/usr.sbin.cupsd  # Restore enforce mode
```

### Q20. Explain Linux host-based firewall concepts (`netfilter`, default-deny posture, and `ufw` vs `firewalld`).

**Answer:** From a Linux system administration standpoint, a host-based firewall enforces a local **default-deny inbound security posture** directly inside the kernel's [**`netfilter`**](https://docs.kernel.org/networking/netfilter-hooks.html) framework. Only explicitly authorized services (such as administrative SSH) and stateful return traffic for established host sessions are permitted.

- **Detailed Explanation:** Modern Linux kernels use `nftables` under the hood, managed via distribution-native administrative tools:
  - **Ubuntu/Debian (`ufw` — Uncomplicated Firewall):** Provides straightforward stateful host rules (`ufw default deny incoming`, `ufw allow OpenSSH`, `ufw enable`), ideal for single-purpose servers.
  - **RHEL/Rocky/AlmaLinux (`firewalld`):** Uses dynamic **trust zones** (`public`, `internal`, `drop`) via `firewall-cmd`, applying runtime changes without flushing active stateful kernel tracking tables; note that `firewall-cmd` edits are runtime-only unless `--permanent` (followed by `--reload`) is specified.
- **Interviewer Expectation:** Explaining kernel `netfilter`, stateful default-deny inbound posture, and the administrative distinction between `ufw` and `firewalld` (`--permanent` vs runtime).
- **Common Mistake:** Adding a rule on RHEL with `firewall-cmd --add-service=...` without `--permanent`, causing the rule to vanish after the next `firewalld` reload or server reboot.

```bash
# Ubuntu/Debian (ufw) vs RHEL (firewalld) conceptual status & service allow
sudo ufw status verbose                                         # Ubuntu / Debian
sudo firewall-cmd --list-all && sudo firewall-cmd --reload      # RHEL / Rocky
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q21. Explain SELinux security contexts (`user:role:type:level`) and the difference between `chcon`, `restorecon`, and `semanage fcontext`.

**Answer:** Every process and file on an SELinux system carries a four-part label **`user:role:type:level`** (inspected via `ls -Z` and `ps -eZ`), where the third field—**`type`** (ending in `_t`, such as `httpd_sys_content_t`)—drives **Type Enforcement** rules.

- **Detailed Explanation:** SELinux policy rules specify which process domain (`httpd_t`) can read/write which file type (`httpd_sys_content_t`). While `chcon` changes a file's context directly on disk, that manual change is **overwritten** whenever `restorecon` or a full filesystem relabel runs because it is not recorded in the central policy database. For permanent custom directory paths, register the mapping first with `semanage fcontext -a -t <type> "/path(/.*)?"` and then apply it to disk using `restorecon -Rv /path`.
- **Interviewer Expectation:** Identifying `type` (`_t`) as the primary enforcement field and knowing why `semanage fcontext` + `restorecon` must be used instead of `chcon` in production.
- **Common Mistake:** Using `chcon -R -t httpd_sys_content_t /srv/www` alone—which works temporarily until a scheduled relabel reverts `/srv/www` back to `var_t` and causes an unexpected outage.

```bash
ls -dZ /srv/webapp
sudo semanage fcontext -a -t httpd_sys_content_t "/srv/webapp(/.*)?"
sudo restorecon -Rv /srv/webapp
```

### Q22. What are SELinux booleans (`getsebool` / `setsebool`), and why are they preferred over custom policy modules?

**Answer:** **SELinux booleans** are built-in, vendor-tested policy switches that let administrators toggle optional daemon capabilities (such as allowing a service to read user home directories or NFS shares) at runtime without compiling custom SELinux policies.

- **Detailed Explanation:** `getsebool -a` (or `semanage boolean -l`, which includes human-readable descriptions) lists hundreds of pre-authored switches. `sudo setsebool <boolean> on` changes the toggle in memory immediately, while adding the **`-P` flag** (`sudo setsebool -P <boolean> on`) compiles the change into the persistent policy store across reboots.
- **Interviewer Expectation:** Knowing `getsebool`, `semanage boolean -l`, and the critical `-P` persistence flag on `setsebool`.
- **Common Mistake:** Forgetting `-P` when running `setsebool`, causing the service to break weeks later after a scheduled kernel reboot.

```bash
semanage boolean -l | grep httpd_enable_homedirs
sudo setsebool -P httpd_enable_homedirs on
```

### Q23. How does the Linux Audit daemon (`auditd`) track security-relevant events, and how do you query logs with `ausearch` and `aureport`?

**Answer:** Unlike standard `syslog`, [**`auditd(8)`**](https://man7.org/linux/man-pages/man8/auditd.8.html) subscribes directly to the Linux kernel's audit subsystem to record security-critical syscalls, file modifications, capability usage, and SELinux/AppArmor denials with exact UIDs (`auid` login UID vs effective `uid`).

- **Detailed Explanation:** Persistent audit rules are placed in `/etc/audit/rules.d/*.rules` and compiled via `augenrules --load` (inspect active rules with `auditctl -l`). For example, watching `/etc/passwd` and `/etc/shadow` for writes (`-p wa -k identity_changes`) tags every modification with a searchable key. Because `/var/log/audit/audit.log` uses epoch timestamps and structured fields, use `ausearch -k <key> -i` (`-i` interprets numeric UIDs/timestamps into human-readable names/dates) and `aureport --summary` or `aureport -au` for authentication summaries.
- **Interviewer Expectation:** Explaining login `auid` tracking (which persists even after `sudo su -`!), `/etc/audit/rules.d/`, `ausearch -i`, and `aureport`.
- **Common Mistake:** Thinking `sudo su -` hides who edited `/etc/sudoers`—kernel `auditd` preserves the original immutable login `auid` across privilege escalations!

```bash
# Watch /etc/shadow for writes or attribute changes in /etc/audit/rules.d/identity.rules
# -w /etc/shadow -p wa -k shadow_watch
sudo ausearch -k shadow_watch -i
sudo aureport -au --summary
```

### Q24. How do filesystem mount options (`noexec`, `nosuid`, `nodev`) harden world-writable directories like `/tmp` and `/dev/shm`?

**Answer:** World-writable directories (`/tmp`, `/var/tmp`, `/dev/shm`) are prime staging locations where attackers drop malicious binaries or exploit scripts. Mounting them as dedicated filesystems with **`noexec`**, **`nosuid`**, and **`nodev`** in `/etc/fstab` blocks execution and privilege escalation at the VFS layer.

- **Detailed Explanation:**
  - **`nosuid`:** Prevents any SUID or SGID bits on binaries inside that mount from taking effect.
  - **`nodev`:** Prevents character or block special device files on that mount from being interpreted (stopping rogue `/dev/sda` node creation in chroots/mounts).
  - **`noexec`:** Blocks direct execution (`execve`) of any binary or script residing on that filesystem, even if its permissions are `0755`.
- **Interviewer Expectation:** Accurately defining each of the three mount options (`nosuid`, `nodev`, `noexec`) and naming `/tmp`, `/var/tmp`, and `/dev/shm` as standard CIS Benchmark targets.
- **Common Mistake:** Assuming `chmod` alone secures `/tmp`, or forgetting `/dev/shm` (shared memory `tmpfs`), which is also world-writable in RAM by default.

```bash
# Verify mount security flags on /tmp and /dev/shm
findmnt -no TARGET,OPTIONS /tmp /dev/shm
# Remount /dev/shm immediately with hardened options
sudo mount -o remount,noexec,nosuid,nodev /dev/shm
```

### Q25. How do you safely grant restricted `sudo` privileges in `/etc/sudoers.d/` without inadvertently allowing shell escapes?

**Answer:** When granting `sudo` access to specific commands, you must specify **full absolute binary paths**, restrict command-line arguments where dangerous flags exist, and never grant `sudo` on interactive editors, pagers, or interpreters that can spawn a root shell.

- **Detailed Explanation:** Allowing `sudo /usr/bin/vim /etc/app.conf`, `sudo /usr/bin/less /var/log/messages`, `sudo /usr/bin/find`, or `sudo /bin/tar` lets a user trivially type `:!/bin/bash` (in `vim`/`less`) to gain an unrestricted `root` shell! Instead, use **`sudoedit` (`sudo -e`)** for editing specific config files (which runs the user's editor as their *unprivileged* UID on a temporary copy) and enable `Defaults noexec` in `sudoers` to block child `execve()` shell escapes from paged utilities.
- **Interviewer Expectation:** Knowing shell-escape risks in `vim`/`less`/`awk`/`find`, recommending `sudoedit` for file edits, and requiring absolute paths.
- **Common Mistake:** Granting `sudo /usr/bin/vim /etc/nginx/nginx.conf` thinking the user can only edit that single file, when `:!sh` inside `vim` immediately opens a root shell.

```text
# Safe /etc/sudoers.d/appops entry using sudoedit and explicit systemctl subcommands
%appops ALL=(root) sudoedit /etc/myapp/config.ini, /usr/bin/systemctl restart myapp.service
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q26. On a RHEL server, you move a directory from `/home/admin/html` to `/var/www/html` using `mv`, verify `755`/`644` permissions, yet the web service returns `Permission denied`. Why did this happen and how do you fix it?

**Answer:** In SELinux, moving (`mv`) files within the same filesystem preserves the **original inode and its SELinux context** (`user_home_t`), whereas copying (`cp`) creates new inodes inheriting the target directory's context (`httpd_sys_content_t`). The confined `httpd_t` daemon is blocked by SELinux Type Enforcement from reading `user_home_t` files despite `755` DAC permissions.

- **Detailed Explanation:** Verify by running `ls -Z /var/www/html` (showing `user_home_t`) and checking `/var/log/audit/audit.log` (`ausearch -m avc -ts recent`) for an `AVC: denied { getattr read }` entry. Because `/var/www/html` already has a built-in default mapping in SELinux policy, simply run `sudo restorecon -Rv /var/www/html` to reset labels to `httpd_sys_content_t` immediately.
- **Interviewer Expectation:** Explaining `mv` (preserves source SELinux context) vs `cp` (inherits destination parent context), verifying via `ls -Z` and `ausearch -m avc`, and fixing via `restorecon -Rv`.
- **Common Mistake:** Running `chmod -R 777 /var/www/html` out of frustration—which creates a severe DAC vulnerability without fixing the SELinux `user_home_t` denial at all!

```bash
ls -laZ /var/www/html                       # Reveals wrong 'user_home_t' label
sudo ausearch -m avc -ts recent             # Confirms SELinux AVC denial
sudo restorecon -Rv /var/www/html           # Restores 'httpd_sys_content_t'
```

### Q27. An administrator bypassed `visudo` and saved a syntax error inside `/etc/sudoers.d/ops`. Now `sudo` refuses to run for all users, and `root` password login is disabled over SSH. How can this be recovered and prevented?

**Answer:** When any file in `/etc/sudoers` or `/etc/sudoers.d/` contains a syntax error, `sudo` fails closed to avoid misinterpreting security policy. If Polkit (`pkexec`) is installed and the user belongs to the administrative group (`sudo`/`wheel`), you can often recover without rebooting using **`pkexec visudo -f /etc/sudoers.d/ops`**.

- **Detailed Explanation:** `pkexec` uses Polkit policy rather than `/etc/sudoers`, prompting for the admin user's password and launching `visudo` as `root` to repair or remove the broken drop-in file. If `pkexec` is unavailable, recovery requires console access via GRUB rescue/single-user mode to mount the root filesystem read-write and fix the file. Prevention is strict: always edit via `sudo visudo -f /etc/sudoers.d/<file>` and validate in automated workflows using `visudo -cf <temp_file>` before copying (`install -m 0440`).
- **Interviewer Expectation:** Knowing `pkexec visudo -f ...` as an online recovery path (plus console rescue fallback) and `visudo -cf` for prevention.
- **Common Mistake:** Writing directly to `/etc/sudoers.d/ops` via `echo "..." | sudo tee /etc/sudoers.d/ops` without testing syntax on a staging file via `visudo -cf` first.

```bash
# Online recovery via Polkit if sudoers is broken
pkexec visudo -f /etc/sudoers.d/ops
# Safe scripted validation pattern before installing a sudoers drop-in
visudo -cf /tmp/ops.sudoers && sudo install -o root -g root -m 0440 /tmp/ops.sudoers /etc/sudoers.d/ops
```

### Q28. Security compliance asks how you perform baseline OS hardening on a newly provisioned production Linux server. What systematic steps do you describe?

**Answer:** Baseline Linux OS hardening follows defense-in-depth across six pillars: **attack surface minimization, identity & access control, SSH daemon hardening, Mandatory Access Control, host firewalling, and continuous auditing/patching** (aligned with CIS Benchmarks).

- **Detailed Explanation:**
  1. **Minimize Surface:** Remove unnecessary packages/compilers and disable unused services (`systemctl --type=service --state=running`, `systemctl mask`).
  2. **Access & PAM:** Disable direct `root` login, enforce scoped `sudo` via `/etc/sudoers.d/`, and configure `pam_pwquality` + `pam_faillock` + `chage` policies.
  3. **SSH & Host Firewall:** Enforce key-only SSH (`PermitRootLogin no`, `PasswordAuthentication no`) and enable a default-deny inbound host firewall (`ufw` or `firewalld`).
  4. **Filesystem & MAC:** Keep SELinux (`Enforcing`) or AppArmor (`enforce`) active, apply `noexec,nosuid,nodev` on `/tmp` and `/dev/shm`, and audit SUID binaries.
  5. **Auditing & Updates:** Enable `auditd` rules on sensitive files (`/etc/shadow`, `/etc/sudoers`) and configure automated security updates (`unattended-upgrades` / `dnf-automatic`).
- **Interviewer Expectation:** Delivering a structured, prioritized, OS-focused checklist rather than listing random commands.
- **Common Mistake:** Focusing solely on SSH while ignoring local privilege escalation vectors like unpatched kernels, disabled SELinux/AppArmor, SUID binaries, and missing `auditd` logs.

```bash
# Quick baseline verification commands
systemctl list-unit-files --type=service --state=enabled
sestatus 2>/dev/null || sudo aa-status
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q29. What is the security and operational difference between `su`, `su -`, and `sudo -i`?

**Answer:** `su` switches to `root` (or another user) **requiring the target user's password** while keeping your current non-login shell environment; `su -` (`su -l`) simulates a clean full root login environment (still requiring `root`'s shared password); whereas **`sudo -i`** provides a clean root login shell using **your own password** and `/etc/sudoers` authorization with full audit logging.

- **Interviewer Expectation:** Distinguishing target-password (`su`/`su -`) vs caller-password (`sudo -i`) and non-login (`su`) vs clean login environment (`su -` / `sudo -i`).
- **Common Mistake:** Sharing the `root` password across a team to use `su -` instead of locking the `root` password (`passwd -l root`) and using `sudo -i` when an interactive root shell is genuinely required.

```bash
sudo -i     # Preferred: clean root login environment authenticated via caller's sudo policy
```

### Q30. Why is switching SELinux from `Disabled` to `Enforcing` much more disruptive than switching from `Permissive` to `Enforcing`?

**Answer:** While in `Permissive` mode, the kernel continues labeling every newly created file on disk accurately, so `setenforce 1` works instantaneously. When SELinux is `Disabled`, no security labels (`security.selinux` extended attributes) are written to new or modified inodes, so re-enabling SELinux requires a **full filesystem relabel** (`touch /.autorelabel` or `fixfiles -F onboot`) during a reboot—otherwise boot services will fail due to unlabeled files (`unlabeled_t`).

- **Interviewer Expectation:** Explaining missing `xattr` labels when `Disabled` and knowing to reboot into `Permissive` first to complete relabeling safely before switching to `Enforcing`.
- **Common Mistake:** Changing `SELINUX=disabled` directly to `SELINUX=enforcing` and rebooting without relabeling or testing in `Permissive` first, risking an unbootable system!

```bash
# Safe procedure when re-enabling SELinux after it was Disabled:
# 1) Set SELINUX=permissive in /etc/selinux/config, schedule relabel, and reboot
sudo fixfiles -F onboot
```

### Q31. Where are authentication, `sudo`, and SSH login security events logged on Ubuntu/Debian versus RHEL?

**Answer:** On **Ubuntu/Debian**, authentication and privilege events are logged to **`/var/log/auth.log`**, whereas on **RHEL/Rocky/AlmaLinux**, they are logged to **`/var/log/secure`**. Additionally, both distributions track binary login records in `/var/log/wtmp` (viewed via `last`) and failed login attempts in `/var/log/btmp` (viewed via `sudo lastb`).

- **Interviewer Expectation:** Knowing `/var/log/auth.log` (Debian/Ubuntu) vs `/var/log/secure` (RHEL), plus `last` and `lastb` for binary login accounting.
- **Common Mistake:** Running `cat /var/log/wtmp` or `cat /var/log/btmp` directly—they are binary records that corrupt terminal output unless read via `last` and `lastb`!

```bash
sudo tail -n 25 /var/log/auth.log   # Ubuntu / Debian
sudo tail -n 25 /var/log/secure     # RHEL / Rocky / AlmaLinux
sudo lastb -n 10                    # Last 10 failed login attempts
```

### Q32. When is `NOPASSWD:` in `/etc/sudoers` acceptable, and when is it a security anti-pattern?

**Answer:** `NOPASSWD:` skips interactive password verification when invoking `sudo`. It is acceptable **only** for tightly scoped, non-interactive service accounts running a single specific script or read-only diagnostic command (since automated cron/monitoring jobs cannot type passwords), and is a severe anti-pattern when paired with `ALL` commands on human user accounts.

- **Interviewer Expectation:** Balancing automation practicality (narrowly scoped service commands) against workstation/human account compromise risks.
- **Common Mistake:** Placing a `NOPASSWD:` rule *above* a general `%wheel ALL=(ALL) ALL` rule in `/etc/sudoers`—in `sudoers`, when multiple rules match a user, the **last** matching rule wins!

```text
# Scoped automation rule (place AFTER broad group rules so it is not overridden)
monitor_agent ALL=(root) NOPASSWD: /usr/sbin/smartctl -H /dev/sda
```

</div>
