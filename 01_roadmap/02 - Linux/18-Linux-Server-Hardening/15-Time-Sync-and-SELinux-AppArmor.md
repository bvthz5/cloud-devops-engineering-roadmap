# 15. Time Synchronization & Mandatory Access Control

## 1. Network Time Protocol (Chrony)
Accurate system timestamps are required for cryptographic verification and log forensics.

```bash
# Install chrony
sudo apt install chrony -y

# Enable and start chrony service
sudo systemctl enable --now chrony

# Verify synchronization status
chronyc tracking
chronyc sources
```

## 2. Mandatory Access Control (MAC)

Standard Linux file permissions (`chmod`/`chown`) implement **DAC (Discretionary Access Control)**: if a compromised `nginx` or `httpd` process runs as `root` or owns a file, DAC allows it to read `/etc/shadow` or open arbitrary ports. **MAC (Mandatory Access Control)** enforces kernel-level confinement policies via Linux Security Modules (LSM) *after* DAC checks pass—even `root` processes cannot violate MAC policy!

```
Process Syscall (e.g., httpd opens /srv/web/index.html)
       │
       ▼
  [1] DAC Check (UID/GID/rwx permissions) ──► Denied? ──► EACCES
       │ Allowed
       ▼
  [2] MAC Check (SELinux / AppArmor LSM)  ──► Denied? ──► EACCES + AVC / AppArmor Audit Log!
       │ Allowed
       ▼
  Operation Permitted
```

---

### A. SELinux (RHEL / Rocky / AlmaLinux / Fedora)

**SELinux (Security-Enhanced Linux)** implements **label-based MAC (Type Enforcement)**. Every process (subject) and every file, socket, or port (object) carries a security context label; the kernel only permits interactions explicitly whitelisted in policy.

#### 1. Operating Modes & Persistent Configuration
| Mode | Behavior | Recommended Usage |
|---|---|---|
| **`Enforcing`** | Actively blocks unauthorized operations and logs AVC denials. | **Production default** (never disable SELinux on RHEL/Rocky!). |
| **`Permissive`** | Allows operations to proceed, but **logs every violation** as an AVC denial. | Temporary troubleshooting & custom policy generation. |
| **`Disabled`** | Completely unloads SELinux; files created while disabled lack labels (requires full filesystem relabel `/.autorelabel` on reboot to re-enable). | Avoid in production. |

```bash
# Inspect current mode & policy details
getenforce
sestatus

# Switch mode at runtime without reboot (1 = Enforcing, 0 = Permissive)
sudo setenforce 0
sudo setenforce 1

# Persistent mode across reboots: /etc/selinux/config
# SELINUX=enforcing
# SELINUXTYPE=targeted
```

#### 2. Security Context Labels (`user:role:type:level`)
Every object and process carries a 4-field context label—**Type (`_t`)** is the primary field used by the `targeted` policy:

```text
system_u : object_r : httpd_sys_content_t : s0
   │          │               │              │
   │          │               │              └─ MLS/MCS Level (s0 = sensitivity 0; isolates containers/VMs)
   │          │               └──────────────── Type / Domain (MOST IMPORTANT for Type Enforcement)
   │          └──────────────────────────────── Role (object_r for files, system_r for daemons)
   └─────────────────────────────────────────── SELinux User (unconfined_u, system_u)
```

```bash
# View SELinux contexts on files, processes, users, and listening sockets
ls -Z /var/www/html
ps -eZ | grep httpd
id -Z
ss -tulpnZ
```

#### 3. Managing File Contexts (`semanage fcontext` + `restorecon`)
> **Golden Rule:** Never rely on `chcon` for permanent fixes—`chcon` is wiped out the next time `restorecon` or a filesystem relabel runs! Always register persistent rules with `semanage fcontext`, then apply them with `restorecon`.

```bash
# Example: Serving web files from a custom directory /srv/myapp
# 1. Register a persistent regex policy rule labeling /srv/myapp and all contents as httpd_sys_content_t
sudo semanage fcontext -a -t httpd_sys_content_t "/srv/myapp(/.*)?"

# 2. Apply the registered policy labels to disk recursively (-R = recursive, -v = verbose)
sudo restorecon -Rv /srv/myapp

# 3. Verify applied labels
ls -Zd /srv/myapp
```

#### 4. SELinux Booleans & Custom Ports
Booleans toggle pre-built policy behaviors on/off without writing custom policy modules:
```bash
# List all SELinux booleans or filter for httpd
getsebool -a | grep httpd

# Allow Nginx/Apache to make outbound proxy connections to backend APIs/DBs (-P = persist across reboots!)
sudo setsebool -P httpd_can_network_connect on

# Allow web server to listen on a non-standard port (e.g., TCP 8081)
sudo semanage port -l | grep http_port_t
sudo semanage port -a -t http_port_t -p tcp 8081
```

#### 5. Troubleshooting AVC Denials (`ausearch` & `audit2allow`)
```bash
# 1. Search audit logs for recent SELinux Access Vector Cache (AVC) denials
sudo ausearch -m avc -ts recent

# 2. Translate raw AVC denials into human-readable root causes (requires setroubleshoot-server / policycoreutils-python-utils)
sudo ausearch -m avc -ts recent | audit2why

# 3. ONLY if a legitimate custom app needs an exception not covered by fcontext/booleans/ports:
# Generate a custom Type Enforcement (.te) and compiled policy package (.pp)
sudo ausearch -m avc -ts recent | audit2allow -M my_custom_app
cat my_custom_app.te                   # ALWAYS inspect before installing!
sudo semodule -i my_custom_app.pp      # Load persistent custom policy module
```

---

### B. AppArmor (Ubuntu / Debian / SUSE)

**AppArmor** implements **path-based MAC**. Rather than tagging every file with extended-attribute labels, AppArmor attaches plaintext profiles stored in `/etc/apparmor.d/` to executable paths (e.g., `/etc/apparmor.d/usr.sbin.mysqld`, `/etc/apparmor.d/usr.bin.tcpdump`).

#### 1. Inspecting & Controlling AppArmor Profiles
```bash
# Install profile management utilities
sudo apt install -y apparmor-utils apparmor-profiles

# View loaded profiles, enforce/complain counts, and unconfined processes with open network sockets
sudo aa-status

# Switch a profile to Enforce mode (blocks violations & logs them)
sudo aa-enforce /etc/apparmor.d/usr.sbin.nginx

# Switch a profile to Complain mode (logs violations without blocking — equivalent to SELinux Permissive)
sudo aa-complain /etc/apparmor.d/usr.sbin.nginx

# Disable a profile (creates symlink in /etc/apparmor.d/disable/)
sudo aa-disable /etc/apparmor.d/usr.sbin.nginx

# Reload a manually edited profile into the kernel immediately
sudo apparmor_parser -r /etc/apparmor.d/usr.sbin.nginx
```

#### 2. Generating & Updating Profiles (`aa-genprof` & `aa-logprof`)
```bash
# 1. Create a brand-new profile interactively while exercising your custom binary
sudo aa-genprof /usr/local/bin/my-api-server
# (Run normal API requests in another terminal, then press 'S' to scan logs and allow required paths/caps, 'F' to finish)

# 2. Update existing complain/enforce profiles by interactively reviewing denied log events
sudo aa-logprof

# 3. Inspect AppArmor denials directly in kernel/audit logs
sudo dmesg | grep -i apparmor
sudo grep "apparmor=\"DENIED\"" /var/log/syslog /var/log/audit/audit.log 2>/dev/null
```

---

### C. SELinux vs AppArmor Quick Comparison

| Feature | SELinux | AppArmor |
|---|---|---|
| **Default Distros** | RHEL, Rocky Linux, AlmaLinux, Fedora, CentOS Stream | Ubuntu, Debian, openSUSE / SLES |
| **Enforcement Model** | **Label-based** (inodes/xattrs); survives file renames & hardlinks | **Path-based** (`/etc/apparmor.d/`); simpler human-readable syntax |
| **Granularity** | Extremely fine-grained (users, roles, types, ports, booleans, MCS container isolation) | Application-centric file paths, Linux capabilities, network & mount rules |
| **Troubleshooting CLI** | `ausearch -m avc`, `audit2why`, `semanage`, `restorecon` | `aa-status`, `aa-complain`, `aa-logprof`, `dmesg` |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 14 - Automatic Security Updates](./14-Automatic-Security-Updates.md) | [Index](../../../README.md) | [16 - Hands On Hardening Labs →](./16-Hands-On-Hardening-Labs.md) |
