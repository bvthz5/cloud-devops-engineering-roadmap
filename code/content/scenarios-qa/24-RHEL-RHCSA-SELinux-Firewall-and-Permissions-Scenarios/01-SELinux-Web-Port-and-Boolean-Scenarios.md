# RHEL / RHCSA Scenarios: SELinux, Web Ports & Booleans

> **Interview Focus:** Diagnosing SELinux `AVC` denials across web servers, file moves vs. copies, non-standard ports, booleans, and safe `Enforcing` recovery without ever leaving SELinux disabled.

---

## 📌 Scenario 1: Apache/NGINX Returns `403 Forbidden` for `/srv/web` Despite `755` Permissions

### 🚨 The Production Scenario
A team deploys a static web application into a custom directory `/srv/web/app` on RHEL 9. POSIX permissions are `drwxr-xr-x` (`755`) on directories and `-rw-r--r--` (`644`) on `index.html`, and `httpd` is running cleanly. Yet every HTTP request returns `403 Forbidden`, and `/var/log/httpd/error_log` logs `Permission denied: [client ...] AH00035: access to /index.html denied`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Linux evaluates Discretionary Access Control (DAC—Unix `rwx` bits and ACLs) **first**, and Mandatory Access Control (MAC—SELinux) **second**. Even when DAC (`755`/`644`) allows the `apache` user to read `/srv/web`, SELinux confines the `httpd` process in the `httpd_t` domain.
- By default, `/srv` carries the `var_t` SELinux type, whereas `httpd_t` is only permitted to read web content labeled with `httpd_sys_content_t` (or read-write types like `httpd_sys_rw_content_t`).
- Because `/srv/web` is outside `/var/www/html`, SELinux policy has no default file-context mapping for it, causing the kernel to block `httpd_t` from accessing `var_t` and log an `AVC` (Access Vector Cache) denial in `/var/log/audit/audit.log`.
- Running `chcon` alone is a common trap: it updates the inode's extended attribute (`security.selinux`), which is wiped out on the next `restorecon` or filesystem relabel. Persistent remediation requires adding a policy rule with `semanage fcontext` and applying it with `restorecon`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Verify DAC permissions (`ls -ld /srv/web`) and simultaneously inspect SELinux contexts with `ls -Zd`.
- Step 2: Confirm SELinux is enforcing (`getenforce`) and query recent AVC denials (`ausearch -m AVC -ts recent`) to verify `httpd_t` is being denied access to `var_t`.
- Step 3: Add a persistent file context rule mapping `/srv/web` and all subdirectories/files to `httpd_sys_content_t` using `semanage fcontext`.
- Step 4: Apply the new policy context onto disk recursively with `restorecon -Rv`.
- Step 5: Verify the updated label with `ls -Zd` and re-test HTTP retrieval with `curl`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect SELinux enforcement mode and directory/file security contexts
getenforce
ls -Zd /srv/web /srv/web/index.html

# 2. Search audit logs for recent SELinux AVC denials
sudo ausearch -m AVC -ts recent

# 3. Register a persistent SELinux file context rule for /srv/web and all children
sudo semanage fcontext -a -t httpd_sys_content_t "/srv/web(/.*)?"

# 4. Apply the registered policy context recursively onto the filesystem
sudo restorecon -Rv /srv/web

# 5. Verify the applied context and confirm HTTP 200 response
ls -Zd /srv/web /srv/web/index.html
curl -I http://localhost/index.html
```

### 🔍 Command & Flag Breakdown
- `getenforce`: Prints the current SELinux mode (`Enforcing`, `Permissive`, or `Disabled`).
- `ls -Zd /srv/web /srv/web/index.html`: Lists directory and file metadata; `-Z` displays the SELinux context (`user:role:type:level`), and `-d` inspects the `/srv/web` directory entry itself rather than its contents.
- `sudo ausearch -m AVC -ts recent`: Queries `/var/log/audit/audit.log` as root; `-m AVC` filters for SELinux Access Vector Cache denial messages, and `-ts recent` restricts the time-start window to the last 10 minutes.
- `sudo semanage fcontext -a -t httpd_sys_content_t "/srv/web(/.*)?"`: Modifies persistent local SELinux file-context policy; `-a` adds a new rule, `-t httpd_sys_content_t` sets the target SELinux type for read-only web content, and `(/.*)?` is a regex matching both `/srv/web` itself and every file/subdirectory beneath it.
- `sudo restorecon -Rv /srv/web`: Relabels files on disk to match the SELinux policy database; `-R` operates recursively on all contents, and `-v` prints verbose output showing old-to-new label transitions.
- `curl -I http://localhost/index.html`: Fetches HTTP response headers (`-I` sends a `HEAD` request) to confirm `200 OK` instead of `403 Forbidden`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When Apache returns `403 Forbidden` on a custom path like `/srv/web` despite `755` permissions, I immediately suspect SELinux type enforcement rather than Unix permissions. I verify with `ls -Zd /srv/web` and `ausearch -m AVC -ts recent`, which typically shows `httpd_t` being denied access to `var_t`. Instead of using `chcon`—which isn't persistent across a relabel—I register a permanent rule with `semanage fcontext -a -t httpd_sys_content_t "/srv/web(/.*)?"` and apply it with `restorecon -Rv /srv/web`."

---

## 📌 Scenario 2: Files Moved With `mv` From `/home` Are Blocked by SELinux, While `cp` Files Work

### 🚨 The Production Scenario
An engineer builds updated HTML assets in `/home/devuser/release/` and deploys two files to `/var/www/html/`: `logo.png` using `cp`, and `app.html` using `mv`. Immediately afterward, `logo.png` loads cleanly (`200 OK`), while `app.html` returns `403 Forbidden` even though both files have identical `644` permissions and `root:root` ownership.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
The behavioral difference stems from how `cp` and `mv` interact with filesystem inodes and `security.selinux` extended attributes (`xattr`):
- **`cp` (Copy):** Allocates a **new inode** inside `/var/www/html`. By default, newly created files inherit the SELinux type of their parent directory (`httpd_sys_content_t`), so Apache (`httpd_t`) can read `logo.png`.
- **`mv` (Move on the same filesystem):** Performs an atomic `rename()` syscall on the **existing inode**, preserving all extended attributes—including the original `user_home_t` context from `/home/devuser/`. Even across filesystems, `mv` explicitly preserves security contexts when copying and unlinking.
- Because `httpd_t` is forbidden from reading `user_home_t` (to prevent compromised web apps from reading users' home directories), SELinux blocks `app.html` while allowing `logo.png`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Compare the SELinux contexts of both files in `/var/www/html/` using `ls -Z` to expose the `user_home_t` vs. `httpd_sys_content_t` mismatch.
- Step 2: Confirm the denial in `/var/log/audit/audit.log` using `ausearch -m AVC -ts recent`.
- Step 3: Restore the default `/var/www/html` policy context onto `app.html` (or recursively on the entire docroot) using `restorecon -Rv`.
- Step 4: Verify `ls -Z` now shows `httpd_sys_content_t` and validate HTTP access with `curl`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Compare SELinux contexts on the copied vs. moved files inside the docroot
ls -Z /var/www/html/

# 2. Confirm SELinux AVC denial referencing user_home_t
sudo ausearch -m AVC -ts recent

# 3. Restore default policy labels recursively across /var/www/html
sudo restorecon -Rv /var/www/html

# 4. Verify corrected labels and test access to the moved file
ls -Z /var/www/html/app.html
curl -I http://localhost/app.html
```

### 🔍 Command & Flag Breakdown
- `ls -Z /var/www/html/`: Lists files inside the document root; `-Z` prints each file's SELinux context so `user_home_t` (`app.html`) stands out against `httpd_sys_content_t` (`logo.png`).
- `sudo ausearch -m AVC -ts recent`: Searches the audit log; `-m AVC` selects SELinux denial events and `-ts recent` limits results to the last 10 minutes.
- `sudo restorecon -Rv /var/www/html`: Resets on-disk file labels to match `/var/www/html`'s built-in policy (`httpd_sys_content_t`); `-R` recurses through subdirectories and `-v` outputs every relabeled file.
- `ls -Z /var/www/html/app.html`: Inspects `-Z` SELinux context on the remediated file to confirm it changed from `user_home_t` to `httpd_sys_content_t`.
- `curl -I http://localhost/app.html`: Issues a `HEAD` request (`-I`) to verify Apache now serves `app.html` with `200 OK`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When you `cp` a file into `/var/www/html`, it creates a new inode that inherits the target directory's `httpd_sys_content_t` context. When you `mv` a file from `/home`, `mv` preserves the original inode and its `user_home_t` extended attribute. SELinux prevents `httpd_t` from reading `user_home_t`, causing the `403`. Running `ls -Z /var/www/html` reveals the mismatch immediately, and `restorecon -Rv /var/www/html` fixes it by reapplying the target directory's policy context—or we can deploy with `install` or `cp` followed by `restorecon`."

---

## 📌 Scenario 3: Web Service Moved to Port `8090` / `8888` Fails With "Permission denied" on Bind

### 🚨 The Production Scenario
To put NGINX or Apache behind an internal load balancer, an engineer changes the listening directive from `Listen 80` to `Listen 8090` in `/etc/httpd/conf/httpd.conf` and restarts the service. `systemctl restart httpd` immediately fails with: `(13)Permission denied: AH00072: make_sock: could not bind to address [::]:8090`. Meanwhile, external clients also cannot reach the service once started.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Two distinct RHEL security boundaries govern custom service ports:
1. **SELinux Port Labeling:** Confined daemons like `httpd_t` are only allowed to `name_bind` to TCP ports labeled with `http_port_t` (by default `80, 81, 443, 488, 8008, 8009, 8443, 9000`). Port `8090` is either unlabeled (`unreserved_port_t`) or assigned to another service type, so SELinux denies the `bind()` syscall with `EACCES` (`Permission denied`) even when `httpd` starts as `root`. (If `8090` or `8888` is already assigned to another SELinux type—such as `8888` on some policies—`semanage port -a` will report it already exists and `semanage port -m` must be used to modify it.)
2. **Host Firewall (`firewalld`):** Even after `httpd` binds locally, `firewalld` blocks inbound external traffic to `8090/tcp` unless explicitly permitted permanently.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Inspect `systemctl status httpd -l` and `journalctl -xeu httpd` to spot the `make_sock: could not bind` error.
- Step 2: Check SELinux AVC denials (`ausearch -m AVC -ts recent`) and list ports currently labeled `http_port_t` using `semanage port -l | grep http`.
- Step 3: Check whether `8090` is already mapped to another SELinux type (`semanage port -l | grep -w 8090`). Add (`-a`) or modify (`-m`) it to `http_port_t` for `tcp`.
- Step 4: Start `httpd` and verify it binds on `8090` with `ss -tlnp`.
- Step 5: Open `8090/tcp` persistently in `firewalld` and reload the firewall.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect service failure logs and recent SELinux bind denials
sudo journalctl -u httpd -n 20 --no-pager
sudo ausearch -m AVC -ts recent

# 2. Check existing http_port_t assignments and whether 8090 is already claimed
sudo semanage port -l | grep http_port_t
sudo semanage port -l | grep -w 8090

# 3. Allow httpd_t to bind to TCP port 8090 (use -m instead of -a if already defined)
sudo semanage port -a -t http_port_t -p tcp 8090

# 4. Start httpd and confirm it is listening on port 8090
sudo systemctl restart httpd
sudo ss -tlnp | grep 8090

# 5. Open port 8090/tcp permanently in firewalld and apply
sudo firewall-cmd --permanent --add-port=8090/tcp
sudo firewall-cmd --reload
sudo firewall-cmd --list-ports
```

### 🔍 Command & Flag Breakdown
- `sudo journalctl -u httpd -n 20 --no-pager`: Reads systemd logs; `-u httpd` filters by the `httpd` unit, `-n 20` shows the last 20 lines, and `--no-pager` prints directly to stdout.
- `sudo ausearch -m AVC -ts recent`: Queries audit logs; `-m AVC` shows SELinux denials (`name_bind`) and `-ts recent` limits to the last 10 minutes.
- `sudo semanage port -l | grep http_port_t`: Lists (`-l`) all SELinux port mappings and filters for `http_port_t`.
- `sudo semanage port -l | grep -w 8090`: Checks if `8090` (word-matched via `-w`) is already registered under another SELinux port type.
- `sudo semanage port -a -t http_port_t -p tcp 8090`: Registers a port in SELinux policy; `-a` adds a new mapping (swap to `-m` to modify an existing one), `-t http_port_t` assigns the web port type, `-p tcp` sets the protocol, and `8090` is the port number.
- `sudo systemctl restart httpd`: Restarts the Apache daemon after updating SELinux port policy.
- `sudo ss -tlnp | grep 8090`: Lists sockets; `-t` shows TCP, `-l` listening sockets only, `-n` numeric ports, and `-p` owning process names/PIDs.
- `sudo firewall-cmd --permanent --add-port=8090/tcp`: Writes an inbound TCP `8090` rule into `/etc/firewalld/zones/` persistent configuration (`--permanent`).
- `sudo firewall-cmd --reload`: Reloads `firewalld` from disk so `--permanent` rules take effect in the active runtime without dropping existing connections.
- `sudo firewall-cmd --list-ports`: Confirms `8090/tcp` is active in the default zone.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A bind `Permission denied` error on a high port like `8090` when running as root is a classic SELinux port-labeling denial—`httpd_t` can only bind to ports labeled `http_port_t`. I check `semanage port -l | grep http_port_t` and `grep -w 8090` to see if the port is unassigned or claimed by another type, then run `semanage port -a -t http_port_t -p tcp 8090` (or `-m` if it already exists). After restarting `httpd` and verifying the socket with `ss -tlnp`, I open `8090/tcp` persistently in `firewalld` with `--permanent` and `--reload`."

---

## 📌 Scenario 4: PHP / Web App Cannot Connect to Remote Database Even Though Network Is Open

### 🚨 The Production Scenario
A PHP application running on `httpd` (with PHP-FPM or `mod_php`) needs to connect to a PostgreSQL/MariaDB server at `10.20.30.40:5432`. From the web server shell, `nc -zv 10.20.30.40 5432` and `psql -h 10.20.30.40` succeed cleanly. Yet the PHP web request fails immediately with `SQLSTATE[HY000] [2002] Permission denied`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Interactive shell commands (`nc`, `psql`) run in your user's `unconfined_t` domain, which has unrestricted outbound network access. In contrast, Apache (`httpd_t`) runs in a confined SELinux domain where **outbound network connections are blocked by default** to contain remote code execution (RCE) or SSRF attacks.
- SELinux exposes runtime policy switches called **booleans** to enable optional daemon capabilities without rewriting policy modules.
- Specifically, `httpd_can_network_connect_db` is `off` by default, preventing `httpd_t` from initiating `name_connect` syscalls to database ports (`mysqld_port_t`, `postgresql_port_t`, `oracle_port_t`, etc.).
- Note the distinction: `httpd_can_network_connect_db` follows the principle of least privilege by allowing `httpd_t` to connect only to database ports, whereas `httpd_can_network_connect` opens outbound TCP connections to *all* ports. Always prefer the narrower boolean when connecting to a database.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Reproduce the network test from the shell (`ss`/`nc`) to confirm routing, DNS, and firewalls are not at fault.
- Step 2: Check SELinux audit logs (`ausearch -m AVC -ts recent`) for `name_connect` denials sourced from `httpd_t` (or `php-fpm`).
- Step 3: List all HTTP-related SELinux booleans (`getsebool -a | grep httpd` or `semanage boolean -l | grep httpd`).
- Step 4: Enable `httpd_can_network_connect_db` persistently with `setsebool -P` so the setting survives reboots.
- Step 5: Verify the boolean state and re-test the web application's database health endpoint.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Confirm network reachability to the DB is not the issue and check AVC denials
nc -zv 10.20.30.40 5432
sudo ausearch -m AVC -ts recent

# 2. Inspect httpd SELinux booleans and their descriptions
getsebool -a | grep httpd
sudo semanage boolean -l | grep httpd_can_network_connect

# 3. Enable database network connectivity for httpd persistently across reboots
sudo setsebool -P httpd_can_network_connect_db on

# 4. Verify the boolean is active and test the web app endpoint
getsebool httpd_can_network_connect_db
curl -f http://localhost/healthz
```

### 🔍 Command & Flag Breakdown
- `nc -zv 10.20.30.40 5432`: Tests raw TCP connectivity from an unconfined shell; `-z` scans without sending data (zero-I/O) and `-v` prints verbose connection status.
- `sudo ausearch -m AVC -ts recent`: Checks `/var/log/audit/audit.log`; `-m AVC` filters SELinux denials (`name_connect` on port `5432`) and `-ts recent` looks at the last 10 minutes.
- `getsebool -a | grep httpd`: Lists all SELinux booleans (`-a`) and filters for `httpd`-related toggles and their current `on`/`off` state.
- `sudo semanage boolean -l | grep httpd_can_network_connect`: Lists (`-l`) booleans along with both runtime and persistent states plus human-readable policy descriptions.
- `sudo setsebool -P httpd_can_network_connect_db on`: Toggles the boolean to `on`; `-P` commits the change persistently to the on-disk SELinux policy so it survives a reboot (without `-P`, it resets on reboot).
- `getsebool httpd_can_network_connect_db`: Confirms the boolean now reports `--> on`.
- `curl -f http://localhost/healthz`: Requests the app's DB health endpoint; `-f` causes `curl` to fail silently with a non-zero exit code on HTTP errors (`4xx`/`5xx`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When `nc` or `psql` from my shell reaches the database, but the PHP web app gets `Permission denied`, that tells me the network and DB firewall are fine—it's a confined domain restriction. My shell runs as `unconfined_t`, whereas Apache runs as `httpd_t`, which blocks outbound network connections by default. I verify the `name_connect` denial with `ausearch -m AVC -ts recent`, check `getsebool -a | grep httpd`, and enable the least-privilege boolean persistently with `setsebool -P httpd_can_network_connect_db on`."

---

## 📌 Scenario 5: Colleague Suggests Disabling SELinux — How to Diagnose & Fix Properly

### 🚨 The Production Scenario
During a tight deployment deadline, a custom systemd service or web app starts failing with cryptic `Permission denied` errors. A teammate says, *"Just run `setenforce 0` and set `SELINUX=disabled` in `/etc/selinux/config` so we can ship."* You need to prove whether SELinux is actually the culprit, diagnose the exact policy violation cleanly, and apply a targeted fix without disabling host-level Mandatory Access Control.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Disabling SELinux removes kernel-level MAC confinement across **every** daemon on the server—eliminating critical blast-radius containment against RCEs and path traversals—and also strips labels off newly created files, forcing an expensive full-disk relabel to ever turn it back on.
- **Controlled Triage (`Permissive` vs `Disabled`):** Temporarily toggling `setenforce 0` switches SELinux into **Permissive** mode (non-persistent, resets on reboot). The kernel stops blocking syscalls *while continuing to log every violation* to `/var/log/audit/audit.log`.
  - If the app still fails in `Permissive` mode, SELinux is **not** the root cause (it's DAC permissions, app config, or firewall).
  - If the app works in `Permissive` mode, SELinux *is* blocking it, and the exact fix is recorded in the audit log.
- **Root-Cause Policy Tools (`ausearch`, `sealert`, `audit2why`):** Every AVC denial contains `scontext` (source process type), `tcontext` (target file/port type), `tclass`, and `denied` permission. `sealert` (`setroubleshoot-server`) and `audit2why` translate raw AVC records into exact remediation (`restorecon`, `semanage fcontext`, `semanage port`, or `setsebool`), rather than blindly generating broad `audit2allow` modules.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Confirm current SELinux mode with `getenforce`.
- Step 2: Briefly switch to Permissive mode (`setenforce 0`) purely as a binary diagnostic test, reproduce the failure once, and **immediately** return to Enforcing (`setenforce 1`).
- Step 3: Inspect the captured AVC denials with `ausearch -m AVC -ts recent` and run `sealert -a /var/log/audit/audit.log` or `audit2why` to see *why* the denial happened (missing label, wrong port, or disabled boolean).
- Step 4: Apply the least-privilege fix (`restorecon`, `semanage`, or `setsebool -P`)—only falling back to `audit2allow` after reviewing the `.te` rules for a legitimate custom app with no built-in boolean/type.
- Step 5: Verify `getenforce` is `Enforcing` and re-test the application cleanly with zero new AVC denials.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Check current SELinux enforcement state
getenforce

# 2. Temporarily test in Permissive mode (diagnostic only, never permanent)
sudo setenforce 0
curl -I http://localhost/custom-endpoint
sudo setenforce 1

# 3. Inspect raw AVC denials and translate them into root-cause explanations
sudo ausearch -m AVC -ts recent
sudo ausearch -m AVC -ts recent | audit2why
sudo sealert -a /var/log/audit/audit.log

# 4. Example remediation based on diagnosis (relabel, port, or boolean), then verify
sudo restorecon -Rv /srv/app
getenforce
```

### 🔍 Command & Flag Breakdown
- `getenforce`: Prints whether SELinux is currently `Enforcing`, `Permissive`, or `Disabled`.
- `sudo setenforce 0`: Temporarily sets SELinux to `Permissive` (`0`) in memory so actions are allowed and logged as AVC warnings without modifying `/etc/selinux/config`.
- `curl -I http://localhost/custom-endpoint`: Reproduces the failing request (`-I` fetches headers) during the brief Permissive test to confirm whether SELinux is the blocker.
- `sudo setenforce 1`: Immediately restores SELinux to `Enforcing` (`1`) right after capturing the reproduction logs.
- `sudo ausearch -m AVC -ts recent`: Pulls recent (`-ts recent`) SELinux denial events (`-m AVC`) from `/var/log/audit/audit.log`.
- `sudo ausearch -m AVC -ts recent | audit2why`: Pipes raw AVC records into `audit2why`, which identifies whether a denial requires a specific boolean (`setsebool`), context fix, or policy rule.
- `sudo sealert -a /var/log/audit/audit.log`: Analyzes (`-a`) the audit log using `setroubleshoot` and prints plain-English root causes, confidence scores, and exact remediation commands.
- `sudo restorecon -Rv /srv/app`: Applies the proper SELinux context recursively (`-R`) and verbosely (`-v`) once `sealert`/`audit2why` confirms a mislabeled path.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "I never disable SELinux permanently in production because it strips kernel-level containment from every service on the host. Instead, I use `setenforce 0` as a 10-second diagnostic toggle—test once, and immediately run `setenforce 1`. If the error persists in Permissive mode, I know it's not SELinux. If it succeeds, SELinux captured the exact reason in `/var/log/audit/audit.log`. I run `ausearch -m AVC -ts recent | audit2why` or `sealert -a /var/log/audit/audit.log` to find out whether it's a wrong file label, an unregistered port, or an off boolean, fix that exact policy item with `restorecon`, `semanage`, or `setsebool -P`, and keep `Enforcing` mode intact."

---

## 📌 Scenario 6: SELinux Was Previously Disabled — Safely Re-Enabling Enforcing Mode Without Breaking Boot

### 🚨 The Production Scenario
You inherit a legacy RHEL server where a previous administrator set `SELINUX=disabled` in `/etc/selinux/config` months ago. Your security audit requires bringing the system back to `SELINUX=enforcing`. If you change `/etc/selinux/config` straight from `disabled` to `enforcing` and reboot, the server risks failing to boot or locking out SSH and systemd services.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
While SELinux is `disabled`, the kernel skips loading the SELinux policy and **does not write `security.selinux` extended attributes** onto newly created files (including `/etc/passwd`, `/etc/shadow`, systemd unit files, SSH host keys, and `/var/log/*`).
- If you jump directly from `disabled` to `enforcing` without relabeling, `systemd`, `sshd`, and core OS daemons attempt to access unlabeled (`unlabeled_t`) system files on boot, triggering widespread SELinux denials and causing boot failures or admin lockouts.
- Additionally, on **RHEL 9**, `SELINUX=disabled` in `/etc/selinux/config` is deprecated in favor of the `selinux=0` kernel boot parameter; if someone disabled it via GRUB, `grubby --update-kernel ALL --remove-args selinux=0` must also be checked.
- The safe, zero-outage two-stage migration path is:
  1. Set `SELINUX=permissive` in `/etc/selinux/config` and create `/.autorelabel` (or run `fixfiles -F onboot`), then reboot. On boot, systemd's `selinux-autorelabel.service` relabels the entire filesystem before starting services in Permissive mode.
  2. Inspect `ausearch -m AVC -b` (denials since boot) and fix any custom app paths while the system is healthy and reachable.
  3. Switch `/etc/selinux/config` to `SELINUX=enforcing` and run `setenforce 1` (no second relabel needed).

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check `/etc/selinux/config` and kernel arguments (`cat /proc/cmdline`) to see if SELinux was disabled via config file or `selinux=0`.
- Step 2: Edit `/etc/selinux/config` to `SELINUX=permissive` (and remove `selinux=0` with `grubby` if present).
- Step 3: Trigger a full filesystem relabel on next boot with `touch /.autorelabel` (or `fixfiles -F onboot`).
- Step 4: Reboot (`sudo systemctl reboot`) and allow the relabel pass to finish (this can take several minutes on large disks).
- Step 5: After boot, verify contexts (`ls -Z /etc/passwd`), inspect any boot/runtime AVCs with `ausearch -m AVC -b`, remediate custom paths if needed, then switch `/etc/selinux/config` to `SELINUX=enforcing` and run `setenforce 1`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect current SELinux config and kernel boot cmdline (check for selinux=0)
sestatus
grep -E "^SELINUX=" /etc/selinux/config
cat /proc/cmdline

# 2. (RHEL 9 if selinux=0 is in kernel args) Remove kernel disable flag
sudo grubby --update-kernel=ALL --remove-args="selinux=0"

# 3. Switch to permissive mode first and schedule a full filesystem relabel on boot
sudo sed -i 's/^SELINUX=disabled/SELINUX=permissive/' /etc/selinux/config
sudo touch /.autorelabel
sudo systemctl reboot

# --- After reboot completes and relabel finishes ---

# 4. Verify SELinux is loaded in permissive mode, labels exist, and check for boot AVCs
getenforce
ls -Z /etc/passwd /etc/shadow
sudo ausearch -m AVC -ts boot

# 5. Once clean, promote permanently to enforcing mode without rebooting
sudo sed -i 's/^SELINUX=permissive/SELINUX=enforcing/' /etc/selinux/config
sudo setenforce 1
sestatus
```

### 🔍 Command & Flag Breakdown
- `sestatus`: Displays full SELinux runtime status, config file mode, loaded policy name, and mount points.
- `grep -E "^SELINUX=" /etc/selinux/config`: Uses extended regex (`-E`) to print the active `SELINUX=` line in the configuration file.
- `cat /proc/cmdline`: Inspects active kernel boot arguments to check whether `selinux=0` disabled SELinux at boot time.
- `sudo grubby --update-kernel=ALL --remove-args="selinux=0"`: Updates all (`ALL`) bootloader entries via `grubby` to strip `--remove-args="selinux=0"` on RHEL 9 systems.
- `sudo sed -i 's/^SELINUX=disabled/SELINUX=permissive/' /etc/selinux/config`: Edits `/etc/selinux/config` in place (`-i`) to set `permissive` mode so the upcoming boot will not block services if any custom file needs relabeling.
- `sudo touch /.autorelabel`: Creates the empty `/.autorelabel` flag file in `/`, instructing systemd's autorelabel generator to relabel all mounted filesystems early during the next boot and remove the flag file afterward.
- `sudo systemctl reboot`: Reboots the host cleanly so the kernel loads SELinux and executes the autorelabel pass.
- `getenforce`: Verifies SELinux is now active (`Permissive`) after reboot rather than `Disabled`.
- `ls -Z /etc/passwd /etc/shadow`: Checks `-Z` SELinux contexts on critical files (`passwd_file_t`, `shadow_t`) to confirm relabeling succeeded.
- `sudo ausearch -m AVC -ts boot`: Queries audit logs for any `-m AVC` denials occurring since system boot (`-ts boot`).
- `sudo sed -i 's/^SELINUX=permissive/SELINUX=enforcing/' /etc/selinux/config`: Edits the config file in place (`-i`) to make `enforcing` mode persistent across future reboots.
- `sudo setenforce 1`: Switches the live kernel immediately from `Permissive` to `Enforcing` (`1`) with zero additional downtime.
- `sestatus`: Performs final verification that both `Current mode` and `Mode from config file` report `enforcing`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Flipping `/etc/selinux/config` directly from `disabled` to `enforcing` is dangerous because files created while SELinux was disabled have no `security.selinux` labels, which can break `systemd`, `sshd`, and boot. My safe process is a two-step transition: first I check `/proc/cmdline` for `selinux=0` and remove it with `grubby` if present, then I set `SELINUX=permissive`, run `touch /.autorelabel`, and reboot. After the relabel finishes, I check `ausearch -m AVC -ts boot` to verify no custom apps have denials, and only then do I update `/etc/selinux/config` to `SELINUX=enforcing` and run `setenforce 1`."
