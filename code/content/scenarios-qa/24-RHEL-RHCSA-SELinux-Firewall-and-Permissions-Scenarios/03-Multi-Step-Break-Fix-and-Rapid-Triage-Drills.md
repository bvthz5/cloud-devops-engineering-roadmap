# RHEL / RHCSA Scenarios: Multi-Step Break-Fix & Rapid Triage Drills

> **Interview Focus:** Structured, layer-by-layer RHEL troubleshooting under time pressure, script execution mechanics, and production-safe change hygiene codified in automation.

---

## 📌 Scenario 13: Website on a New Server Is Completely Unreachable — Multi-Layer Diagnosis

### 🚨 The Production Scenario
A newly provisioned RHEL 9 web server serving a static portal on non-standard port `8088` from `/srv/portal` is unreachable from client browsers (`Connection timed out` or `Connection refused`). Multiple things may be misconfigured simultaneously—the service may not be running or enabled, the port may violate SELinux policy, the document root may have the wrong SELinux context, and the host firewall may be dropping traffic.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
In RHCSA break-fix exams and real production incidents, "the website doesn't work" rarely has a single failure point—it spans **four stacked layers** from bottom (process) to top (network edge):
1. **Service & Config Layer (`systemd` / `httpd`):** Is `httpd` running, `enabled` on boot, and free of syntax errors (`httpd -t`)?
2. **Socket & SELinux Port Layer (`ss` + `semanage port`):** Is `httpd` actually listening on `0.0.0.0:8088` / `[::]:8088` rather than `127.0.0.1` or failing `bind()` because `8088/tcp` lacks the `http_port_t` SELinux label?
3. **Filesystem & SELinux Content Layer (`curl localhost` + `ls -Zd` + `ausearch`):** If `curl http://localhost:8088` returns `403 Forbidden`, `/srv/portal` likely has `var_t` instead of `httpd_sys_content_t` (or missing `0755`/`0644` DAC permissions).
4. **Host Firewall Layer (`firewalld`):** Even when `curl http://localhost:8088` returns `200 OK`, external clients time out (`No route to host` / ICMP admin-prohibited) if `8088/tcp` is missing from the active `firewalld` zone.

Testing `curl` locally on loopback *before* blaming the network immediately separates application/SELinux errors (`403`/`500`) from firewall/routing drops.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check `systemctl status httpd` and `ss -tlnp` to verify whether the daemon is running and bound to the expected interface/port (`8088`).
- Step 2: If `httpd` failed to start, validate syntax (`httpd -t`) and check `ausearch -m AVC -ts recent` + `semanage port -l | grep http_port_t`—label port `8088/tcp` as `http_port_t` if missing, then `systemctl enable --now httpd`.
- Step 3: Test locally with `curl -i http://localhost:8088`. If it returns `403`, inspect `ls -Zd /srv/portal` and fix persistent labeling with `semanage fcontext` + `restorecon -Rv`.
- Step 4: Inspect `firewall-cmd --list-all`, open `8088/tcp` with `--permanent`, and run `firewall-cmd --reload`.
- Step 5: Re-verify from both loopback and an external client/IP.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Layer 1 & 2: Inspect service state, listening sockets, and SELinux port labels
sudo systemctl status httpd --no-pager
sudo ss -tlnp | grep -E "httpd|8088"
sudo semanage port -l | grep http_port_t

# 2. Remediate SELinux port binding if 8088/tcp is missing, then enable and start httpd
sudo semanage port -a -t http_port_t -p tcp 8088
sudo systemctl enable --now httpd

# 3. Layer 3: Test locally on loopback and check SELinux file context on /srv/portal
curl -i http://localhost:8088
ls -Zd /srv/portal
sudo semanage fcontext -a -t httpd_sys_content_t "/srv/portal(/.*)?"
sudo restorecon -Rv /srv/portal

# 4. Layer 4: Inspect firewalld rules, permit 8088/tcp permanently, and verify
sudo firewall-cmd --list-all
sudo firewall-cmd --permanent --add-port=8088/tcp
sudo firewall-cmd --reload
sudo firewall-cmd --list-all
```

### 🔍 Command & Flag Breakdown
- `sudo systemctl status httpd --no-pager`: Prints `httpd` unit active/enabled status and recent log lines without opening a pager (`--no-pager`).
- `sudo ss -tlnp | grep -E "httpd|8088"`: Shows TCP (`-t`), listening (`-l`), numeric (`-n`) sockets with owning process (`-p`), piped to extended regex grep (`-E`) for `httpd` or port `8088`.
- `sudo semanage port -l | grep http_port_t`: Lists (`-l`) SELinux port assignments and filters for ports allowed by `httpd_t` (`http_port_t`).
- `sudo semanage port -a -t http_port_t -p tcp 8088`: Adds (`-a`) TCP (`-p tcp`) port `8088` to type `http_port_t` (`-t`) so `httpd` can bind to it.
- `sudo systemctl enable --now httpd`: Enables `httpd` to start automatically on boot (`enable`) and starts it immediately (`--now`).
- `curl -i http://localhost:8088`: Tests the local HTTP server directly on loopback (`-i` includes response headers) to isolate app/SELinux issues from firewall drops.
- `ls -Zd /srv/portal`: Displays the SELinux context (`-Z`) of the `/srv/portal` directory entry itself (`-d`).
- `sudo semanage fcontext -a -t httpd_sys_content_t "/srv/portal(/.*)?"`: Adds (`-a`) a persistent file-context rule mapping `/srv/portal` and all subpaths (`(/.*)?`) to `httpd_sys_content_t` (`-t`).
- `sudo restorecon -Rv /srv/portal`: Applies the persistent SELinux label recursively (`-R`) with verbose output (`-v`).
- `sudo firewall-cmd --list-all`: Inspects active runtime services, ports, and interfaces in the default `firewalld` zone.
- `sudo firewall-cmd --permanent --add-port=8088/tcp`: Writes `8088/tcp` into persistent `firewalld` zone configuration (`--permanent`).
- `sudo firewall-cmd --reload`: Reloads `firewalld` so the `--permanent` port rule becomes active immediately in the runtime without breaking existing connections.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a web server is unreachable, I troubleshoot bottom-up in four layers so I don't miss stacked faults. First, `systemctl status httpd` and `ss -tlnp` confirm whether the daemon is running and bound to the right interface and port. Second, if it fails to bind, I check `semanage port -l | grep http_port_t` and add the custom port. Third, I run `curl -i http://localhost:8088`—if loopback returns `403`, I fix `/srv/portal` with `ls -Zd`, `semanage fcontext`, and `restorecon -Rv`. Finally, once `curl localhost` returns `200`, I inspect `firewall-cmd --list-all`, open the port with `--permanent`, and run `--reload`."

---

## 📌 Scenario 14: Given a Server With an Unknown Fault and 15 Minutes — Triage Playbook

### 🚨 The Production Scenario
You receive an urgent ticket: *"Production RHEL node `app-03` is misbehaving—services are failing, requests hang, and nobody knows what changed."* You have a 15-minute SLA window to systematically pinpoint the root cause across systemd, logs, disk, memory, SELinux, and networking without guessing randomly.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Under time pressure, ad-hoc guessing wastes precious minutes. A disciplined **6-vector triage sweep** takes under 90 seconds and catches ~95% of Linux host faults:
1. **Failed Units (`systemctl --failed`):** Immediately reveals crashed daemons, failed mount units, or broken timer/network targets.
2. **Kernel & Systemd Errors (`journalctl -p err -b`):** Surfaces high-severity errors (`err`, `crit`, `alert`, `emerg`) since the current boot—exposing OOM kills, syntax errors, auth failures, and hardware/I/O timeouts.
3. **Storage & Inode Exhaustion (`df -h` and `df -i`):** A `100%` full `/var` or `/` partition (or `100%` `IUse%` inode exhaustion from millions of tiny files) silently breaks database writes, logging, systemd temp files, and logins.
4. **Memory & Swap Thrashing (`free -h`):** Low `available` memory or heavy swap usage explains severe latency and OOM-killer terminations.
5. **SELinux Denials (`ausearch -m AVC -ts recent`):** Uncovers silent MAC blocks on newly moved files, changed ports, or modified service configs.
6. **Network Interface & Address State (`ip -br a`):** Confirms interfaces are `UP` with the expected IPv4/IPv6 addresses rather than `DOWN` or missing DHCP leases.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1 (0–1 min): Run `systemctl --failed` and `journalctl -p err -b --no-pager` to identify broken services and kernel/daemon error signatures.
- Step 2 (1–2 min): Run `df -h`, `df -i`, and `free -h` to rule out disk full, inode exhaustion, or memory/OOM pressure.
- Step 3 (2–3 min): Run `ausearch -m AVC -ts recent` to catch SELinux enforcement blocks.
- Step 4 (3–4 min): Run `ip -br a` and `ss -tlnp` to verify NIC link state, IPs, and listening ports.
- Step 5 (4–15 min): Drill straight into the failing subsystem flagged by Steps 1–4 (`journalctl -u <unit>`, `systemctl cat <unit>`, config validation, and targeted remediation).

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Check failed systemd units and all priority >= err logs since current boot
systemctl --failed
sudo journalctl -p err -b --no-pager

# 2. Check filesystem space, inode usage, and memory/swap availability
df -h
df -i
free -h

# 3. Check for recent SELinux AVC denials
sudo ausearch -m AVC -ts recent

# 4. Check concise network interface link/IP state and active listening sockets
ip -br a
sudo ss -tlnp
```

### 🔍 Command & Flag Breakdown
- `systemctl --failed`: Lists only systemd units currently in a `failed` state (`--failed`), immediately spotlighting crashed services or mounts.
- `sudo journalctl -p err -b --no-pager`: Queries the systemd journal; `-p err` filters for priority `err` (3) and higher (`crit`, `alert`, `emerg`), `-b` restricts to the current boot, and `--no-pager` prints directly without paging.
- `df -h`: Reports mounted filesystem disk space utilization in human-readable units (`-h`, MiB/GiB).
- `df -i`: Reports inode utilization (`-i`) per filesystem, catching cases where space remains (`df -h` < 100%) but `IUse%` hits `100%`.
- `free -h`: Displays RAM and swap usage in human-readable units (`-h`), highlighting the `available` column and swap pressure.
- `sudo ausearch -m AVC -ts recent`: Searches `/var/log/audit/audit.log` for SELinux `-m AVC` denials within the last 10 minutes (`-ts recent`).
- `ip -br a`: Prints a brief (`-br`) one-line-per-interface summary of addresses (`a`), link `UP`/`DOWN` state, and assigned IPs.
- `sudo ss -tlnp`: Lists TCP (`-t`), listening (`-l`), numeric (`-n`) sockets along with owning processes (`-p`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "With 15 minutes on an unknown fault, I run a structured 90-second sweep before touching anything. First, `systemctl --failed` and `journalctl -p err -b --no-pager` tell me what crashed since boot. Next, `df -h`, `df -i`, and `free -h` rule out full disks, inode exhaustion, and memory/OOM pressure. Then `ausearch -m AVC -ts recent` catches SELinux blocks, and `ip -br a` plus `ss -tlnp` confirm interfaces and listening ports. Once one of those vectors lights up, I focus the remaining 13 minutes fixing and verifying that exact root cause."

---

## 📌 Scenario 15: A Script Runs With `bash script.sh` but Fails as `./script.sh`

### 🚨 The Production Scenario
An engineer pulls a deployment helper `deploy.sh` onto a RHEL 9 host. Running `bash deploy.sh` works cleanly, yet running `./deploy.sh` from `/usr/local/bin` or a cron job fails with either `bash: ./deploy.sh: Permission denied` or `bash: ./deploy.sh: /bin/bash^M: bad interpreter: No such file or directory`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Calling `bash script.sh` invokes `/usr/bin/bash` directly and passes `script.sh` as a readable data file argument—bypassing both the execute bit and kernel shebang parsing. Executing `./script.sh` relies on the Linux kernel's `execve()` syscall, which enforces three strict requirements:
1. **Execute Bit (`+x`) & Mount `noexec`:** `execve()` requires the `+x` (and `+r`) permission bits for the calling user (`ls -l`), and the underlying filesystem must not be mounted with `noexec` (`findmnt -T`).
2. **Valid Shebang (`#!` on line 1):** Without a valid `#!` header (e.g., `#!/bin/bash` or `#!/usr/bin/env bash`) at byte 0 of line 1 (no leading UTF-8 BOM or blank line), execution either falls back inconsistently or fails.
3. **CRLF (`\r\n`) Line Endings From Windows Editors:** If the script was authored or saved on Windows with `\r\n` (`CRLF`) line endings, `execve()` reads line 1 literally up to `\n` (`LF`). The trailing `\r` (`^M`) becomes part of the interpreter path—making the kernel search for a nonexistent binary named `/bin/bash^M` (`bad interpreter: No such file or directory`), whereas `bash script.sh` treats `#!...^M` as a harmless comment!

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check file permissions (`ls -l deploy.sh`) and mount options (`findmnt -T deploy.sh`) to verify `+x` is set and the partition is not `noexec`.
- Step 2: Inspect line 1 and line endings using `head -n 1 deploy.sh`, `file deploy.sh`, and `cat -A deploy.sh` (looking for `^M$` / `CRLF`).
- Step 3: Strip Windows CRLF line endings with `dos2unix deploy.sh` (or `sed -i 's/\r$//' deploy.sh`) and ensure line 1 is a valid shebang (`#!/bin/bash`).
- Step 4: Add executable permission (`chmod +x deploy.sh` or `chmod 750 deploy.sh`).
- Step 5: Execute `./deploy.sh` directly to confirm clean execution.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect file permissions, mount flags (noexec?), shebang line, and line endings
ls -l deploy.sh
findmnt -T deploy.sh
head -n 1 deploy.sh
file deploy.sh
cat -A deploy.sh | head -n 3

# 2. Convert CRLF (\r\n) line endings to Unix LF (\n)
dos2unix deploy.sh
# (Fallback if dos2unix is not installed: sed -i 's/\r$//' deploy.sh)

# 3. Grant execute permission and test direct kernel execution
chmod +x deploy.sh
./deploy.sh
```

### 🔍 Command & Flag Breakdown
- `ls -l deploy.sh`: Shows long-format (`-l`) permissions and ownership so missing execute (`x`) bits are immediately obvious.
- `findmnt -T deploy.sh`: Prints the mount point and mount options for the target file (`-T`) to check whether `noexec` is blocking direct execution.
- `head -n 1 deploy.sh`: Prints only the first line (`-n 1`) to verify the `#!` shebang path (e.g., `#!/bin/bash`).
- `file deploy.sh`: Identifies file type and line terminator format (explicitly flags `with CRLF line terminators` when saved from Windows).
- `cat -A deploy.sh | head -n 3`: Displays non-printing characters (`-A` equals `-vET`), exposing trailing `\r` as `^M$` on the first three lines (`head -n 3`).
- `dos2unix deploy.sh`: Strips `\r` (`CR`) characters in place, converting Windows `CRLF` line endings to POSIX `LF`.
- `chmod +x deploy.sh`: Adds the execute bit (`+x`) for owner, group, and others (or use `chmod 750` for tighter access) so `execve()` can run it directly.
- `./deploy.sh`: Invokes the script directly via kernel `execve()` shebang parsing to verify the fix.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When `bash script.sh` works but `./script.sh` fails, it's because `bash` just reads the file as input, whereas `./script.sh` goes through the kernel's `execve()` syscall. I check `ls -l` for missing `+x`, `findmnt -T` for `noexec`, and `head -n 1` plus `file` or `cat -A` for two sneaky issues: a missing/broken `#!` shebang or Windows `CRLF` line endings, which make the kernel look for `/bin/bash^M`. Running `dos2unix` (or `sed -i 's/\r$//'`) and `chmod +x` fixes direct execution."

---

## 📌 Scenario 16: Safe Production Change Workflow & Preventing Recurring Configuration Bugs

### 🚨 The Production Scenario
During a previous incident, an engineer edited `/etc/ssh/sshd_config` and `/etc/fstab` directly in production without backups or validation—leaving a typo that broke SSH logins after reboot and required console recovery. Your lead asks: *"Walk me through your exact change-control workflow for modifying critical Linux configs safely, verifying persistence, and ensuring this manual mistake never recurs."*

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Recurring production outages from host configuration edits almost always happen because of **three missing guardrails**:
1. **No Rollback Safety Net or Pre-Flight Validation:** Editing `/etc/fstab`, `/etc/sudoers`, `/etc/httpd/conf/httpd.conf`, or `/etc/ssh/sshd_config` without a timestamped `.bak` copy or parser check (`sshd -t`, `visudo -c`, `findmnt --verify`, `httpd -t`) risks locking out admins or hanging boot. Even when editing live configs, replacing via a validated temp file + `mv` makes updates **atomic** (preventing half-written reads).
2. **Runtime vs. Persistence Drift:** Applying runtime-only fixes (`setenforce 1`, `firewall-cmd --add-port`, `systemctl start`, `chcon`, `mount`) without their persistent counterparts (`--permanent`, `systemctl enable`, `semanage fcontext`, `/etc/fstab`) causes the outage to return silently on the next reboot.
3. **Configuration Drift ("Snowflake" Servers):** One-off SSH fixes diverge across hosts and disappear when servers are rebuilt. Codifying the validated state in **Ansible** (idempotent playbooks/roles) and **Kickstart** (baseline provisioning) guarantees repeatable, version-controlled infrastructure.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1 (**Backup**): Take a timestamped, mode/context-preserving backup (`cp -a`) outside `/etc/cron.*` or `conf.d/*.conf` drop-in directories (so daemons don't accidentally include `.bak` files!).
- Step 2 (**Atomic Validate & Edit**): Stage or edit using domain validators (`visudo`, `sshd -t`, `httpd -t`, `findmnt --verify`) and apply atomically before touching the running daemon.
- Step 3 (**Graceful Apply & Keep Backdoor Session Open**): Reload rather than blindly restarting when supported, and when modifying `sshd` or `firewalld`, keep your existing SSH session open while testing a *second* connection.
- Step 4 (**Confirm Persistence**): Verify the change survives restarts/reboots (`systemctl is-enabled`, `firewall-cmd --list-all --permanent`, `semanage fcontext -l -C`, `mount -a` / `findmnt --verify`).
- Step 5 (**Codify in Automation**): Port the fix into Git-tracked **Ansible** playbooks (for existing fleets) and **Kickstart** templates (for new builds) so configuration drift cannot reintroduce the bug.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Create a timestamped backup preserving permissions and SELinux contexts
sudo cp -a /etc/ssh/sshd_config /var/backups/sshd_config.$(date +%F_%H%M).bak

# 2. Validate changes safely before reloading (atomic temp check / syntax validators)
sudo sshd -t -f /etc/ssh/sshd_config
sudo visudo -c
sudo findmnt --verify

# 3. Reload service gracefully and verify persistence across reboots
sudo systemctl reload sshd
sudo systemctl is-enabled sshd
sudo firewall-cmd --list-all --permanent
sudo semanage fcontext -l -C
```

```yaml
# 4. Codify the validated fix in Ansible so it is idempotent and version-controlled
- name: Ensure custom web port and SELinux/firewall persistence
  hosts: webservers
  become: true
  tasks:
    - name: Label /srv/portal persistently as httpd_sys_content_t
      community.general.sefcontext:
        target: '/srv/portal(/.*)?'
        setype: httpd_sys_content_t
        state: present

    - name: Allow port 8088/tcp persistently in firewalld
      ansible.posix.firewalld:
        port: 8088/tcp
        permanent: true
        immediate: true
        state: enabled
```

### 🔍 Command & Flag Breakdown
- `sudo cp -a /etc/ssh/sshd_config /var/backups/sshd_config.$(date +%F_%H%M).bak`: Archives (`-a`, preserving ownership, mode, timestamps, and SELinux context) a timestamped `.bak` copy (`%F` = `YYYY-MM-DD`, `%H%M` = `HHMM`) into `/var/backups/` rather than inside a `*.d/` drop-in folder where daemons might parse it.
- `sudo sshd -t -f /etc/ssh/sshd_config`: Runs `sshd` in test mode (`-t`) against the specified config file (`-f`) to catch syntax or directive errors before reloading.
- `sudo visudo -c`: Runs syntax checking (`-c`) across `/etc/sudoers` and `/etc/sudoers.d/*`.
- `sudo findmnt --verify`: Validates `/etc/fstab` syntax, mount points, UUIDs, and filesystem options (`--verify`) before rebooting.
- `sudo systemctl reload sshd`: Reloads configuration without dropping active SSH sessions (keeping a live recovery session open while testing a new SSH login).
- `sudo systemctl is-enabled sshd`: Confirms the service unit is enabled to start automatically across reboots.
- `sudo firewall-cmd --list-all --permanent`: Audits persistent (`--permanent`) firewall rules on disk rather than just ephemeral runtime state.
- `sudo semanage fcontext -l -C`: Lists (`-l`) only local SELinux file-context customizations (`-C`) so all non-default overrides are documented and reproducible.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Before touching any critical RHEL config, I always take a timestamped backup with `cp -a` outside `conf.d` include paths so I have an instant rollback. Then I edit atomically or via safe wrappers and run syntax/pre-flight validators—like `sshd -t`, `visudo -c`, `httpd -t`, or `findmnt --verify`—before reloading, keeping an existing SSH session open while testing a new one. Next, I verify both runtime and persistent state (`systemctl is-enabled`, `firewall-cmd --list-all --permanent`, `semanage fcontext -l -C`) so fixes survive reboots. Finally, to prevent recurring configuration drift, I codify the verified state into Git-tracked Ansible playbooks and Kickstart templates."
