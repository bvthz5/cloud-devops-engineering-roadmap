# 4. Password Policies and PAM (Pluggable Authentication Modules)

## 1. PAM Architecture & Workflow

**PAM (Pluggable Authentication Modules)** decouples Linux applications (`sshd`, `sudo`, `su`, `login`, `passwd`) from authentication logic. Instead of hardcoding `/etc/shadow`, LDAP, Kerberos, or MFA checks inside every binary, applications call `libpam`, which dynamically loads shared libraries (`pam_*.so`) defined in `/etc/pam.d/<service>`.

```
┌───────────────────────────┐
│  PAM-Aware Application    │  (sshd, sudo, login, passwd, crond)
└─────────────┬─────────────┘
              │ calls libpam API
              ▼
┌───────────────────────────┐
│  /etc/pam.d/<service>     │  Stack of ordered rules:
│  (e.g., /etc/pam.d/sshd)  │  <type>   <control>   <module_path>   [args]
└─────────────┬─────────────┘
              │ executes modules top-to-bottom
              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  Shared Modules (/lib/x86_64-linux-gnu/security/ or /lib64/security/)   │
│  pam_unix.so | pam_faillock.so | pam_pwquality.so | pam_limits.so | ... │
└─────────────────────────────────────────────────────────────────────────┘
```

### Configuration Directory Structure (`/etc/pam.d/`)
- **Service-Specific Files:** `/etc/pam.d/sshd`, `/etc/pam.d/sudo`, `/etc/pam.d/login`, `/etc/pam.d/passwd`.
- **Shared Common Stacks:**
  - **Debian / Ubuntu:** `common-auth`, `common-account`, `common-password`, `common-session` (managed cleanly via `sudo pam-auth-update`).
  - **RHEL / Rocky / AlmaLinux:** `system-auth` and `password-auth` (managed via `authselect`—avoid raw hand-edits that `authselect` overwrites).

> **Safety Warning:** ALWAYS keep an active **root shell** (`sudo -i`) open in a second terminal when editing `/etc/pam.d/` files! A single typo in a PAM control flag or missing `.so` path can lock out `sudo`, `ssh`, and local logins simultaneously.

---

## 2. The Four PAM Module Types (Management Groups)

Every rule in `/etc/pam.d/*` belongs to one of four lifecycle phases:

| Module Type | Purpose | Examples |
|---|---|---|
| **`auth`** | Verifies **who you are** (password, SSH key/MFA, brute-force checks) and grants credentials/group memberships. | `pam_unix.so`, `pam_faillock.so`, `pam_google_authenticator.so` |
| **`account`** | Verifies **whether you are permitted** right now (account expired? password expired? allowed login hours/access list?). | `pam_unix.so`, `pam_access.so`, `pam_time.so`, `pam_faillock.so` |
| **`password`** | Enforces complexity, history, and hashing whenever a user **updates their password**. | `pam_pwquality.so`, `pam_pwhistory.so`, `pam_unix.so` |
| **`session`** | Runs setup/teardown tasks at **session start and end** (resource limits, home dir creation, MOTD, audit logging). | `pam_limits.so`, `pam_mkhomedir.so`, `pam_systemd.so`, `pam_loginuid.so` |

---

## 3. PAM Control Flags (Stack Evaluation Semantics)

Control flags dictate how `libpam` reacts to a module's success or failure:

| Control Flag | If Module Succeeds | If Module Fails | Typical Use Case |
|---|---|---|---|
| **`required`** | Continues down stack; must succeed for overall pass | **Records failure, keeps evaluating remaining modules** (hides which check failed!) | Standard security checks (`pam_unix.so`, `pam_faillock.so`) |
| **`requisite`** | Continues down stack | **Immediately aborts stack** and denies access | Fast-fail prerequisites (`pam_pwquality.so`, `pam_nologin.so`) |
| **`sufficient`** | **Immediately grants success** (unless an earlier `required` module already failed) | Ignored; continues down stack | Fallback auth chains (e.g., try LDAP, fall back to local `pam_unix`) |
| **`optional`** | Result only matters if it is the sole module in the stack | Ignored | Non-critical helpers (`pam_motd.so`, `pam_mail.so`) |
| **`include` / `@include`** | Inserts lines from another PAM file (`include system-auth` on RHEL; `@include common-auth` on Debian/Ubuntu) | Evaluated per included rules | Centralizing authentication policy across services |

---

## 4. Password Quality & History Enforcement (`pam_pwquality`)

Install the password quality module (Debian/Ubuntu; preinstalled on RHEL/Rocky):
```bash
sudo apt install libpam-pwquality -y
```

Configure `/etc/security/pwquality.conf`:
```ini
# Minimum password length
minlen = 14

# Negative credits = minimum required characters of each class
ucredit = -1      # At least 1 uppercase letter
lcredit = -1      # At least 1 lowercase letter
dcredit = -1      # At least 1 digit
ocredit = -1      # At least 1 special character

# Reject passwords containing the username or dictionary words
usercheck = 1
dictcheck = 1

# Limit consecutive identical characters and enforce for root too
maxrepeat = 3
enforce_for_root
```

In `/etc/pam.d/common-password` (Ubuntu) or `/etc/pam.d/system-auth` (RHEL), enforce complexity + password reuse history (`remember=5`):
```ini
password requisite pam_pwquality.so retry=3
password required  pam_pwhistory.so remember=5 use_authtok
password sufficient pam_unix.so sha512 shadow try_first_pass use_authtok
```

---

## 5. Account Lockout Policy (`pam_faillock`)

`pam_faillock.so` replaces the deprecated `pam_tally2` module and protects local/SSH logins against online brute-force attacks by locking accounts after consecutive failed attempts.

### Central Policy (`/etc/security/faillock.conf`)
```ini
deny = 5               # Lock after 5 consecutive failures
fail_interval = 900    # Count failures within a 15-minute window
unlock_time = 900      # Auto-unlock after 15 minutes (0 = manual admin unlock only)
even_deny_root         # Also protect root (pair with root_unlock_time = 60 to avoid permanent lockout!)
root_unlock_time = 60
audit
silent
```

### Correct 3-Hook Stack Placement (`/etc/pam.d/system-auth` or `common-auth`)
Order matters critically in PAM:
```ini
# 1. preauth: Check if user is ALREADY locked before verifying password
auth required   pam_faillock.so preauth silent audit deny=5 unlock_time=900

# 2. Standard authentication (jumps past authfail on success)
auth [success=1 default=ignore] pam_unix.so

# 3. authfail: Record failure if pam_unix failed
auth [default=die] pam_faillock.so authfail audit deny=5 unlock_time=900

# 4. authsucc: Reset failure counter on successful authentication
auth sufficient pam_faillock.so authsucc audit deny=5 unlock_time=900

# Account stack: Required so locked accounts cannot bypass via SSH key auth without awareness
account required pam_faillock.so
```

### Inspecting & Manually Unlocking Locked Accounts
```bash
# View failed login tally for a user (or all users)
sudo faillock --user alice

# Immediately unlock an account after verifying user identity
sudo faillock --user alice --reset
```

---

## 6. Session Resource Limits (`pam_limits.so`)

`pam_limits.so` runs in the `session` stack to prevent fork bombs, file-descriptor exhaustion, and core-dump information leaks. Settings live in `/etc/security/limits.conf` or drop-in files under `/etc/security/limits.d/*.conf`:

```ini
# /etc/security/limits.d/99-hardening.conf
# <domain>     <type>   <item>      <value>
*              hard     core        0          # Disable core dumps (prevent RAM secret leaks)
*              soft     nproc       4096       # Limit processes per user (mitigate fork bombs)
*              hard     nproc       8192
*              hard     maxlogins   10         # Limit concurrent login sessions
@appusers      soft     nofile      65536      # Raise open file descriptors for high-concurrency apps
@appusers      hard     nofile      131072
```
> **Note:** For `systemd`-managed services (like Nginx or PostgreSQL), `limits.conf` is ignored—configure `LimitNOFILE=65536` and `LimitCORE=0` inside the systemd unit drop-in (`systemctl edit nginx`).

---

## 7. Password Expiration & Aging (`chage` & `/etc/login.defs`)

Set system-wide defaults for **newly created users** in `/etc/login.defs`:
```ini
PASS_MAX_DAYS   90       # Maximum password lifetime (days)
PASS_MIN_DAYS   7        # Minimum days before user can change password again
PASS_WARN_AGE   14       # Days prior to expiration to warn user at login
ENCRYPT_METHOD  YESCRYPT # Modern memory-hard password hashing (or SHA512 on older distros)
```

Apply and audit aging policies on **existing accounts** using `chage`:
```bash
# Inspect current password aging metadata for a user
sudo chage -l username
sudo passwd -S username

# Enforce 90-day max age, 7-day min age, 14-day warning, 30-day inactivity lock
sudo chage -M 90 -m 7 -W 14 -I 30 username

# Force immediate password change on next login (e.g., newly provisioned user)
sudo chage -d 0 username

# Set an absolute account expiration date (e.g., temporary contractor)
sudo chage -E 2026-12-31 contractor01
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - User and Account Security](./03-User-and-Account-Security.md) | [Index](../../../README.md) | [05 - SSH Hardening →](./05-SSH-Hardening.md) |
