# 17. Troubleshooting Hardening Scenarios

## Scenario 1: Locked out of SSH after configuration change
- **Cause:** Firewall port missing or password auth disabled before adding SSH key.
- **Resolution:** Access system via Cloud Console / IPMI / VNC console, fix `/etc/ssh/sshd_config`, run `sudo sshd -t`, and restart service.

## Scenario 2: Fail2Ban locked out legitimate administrator IP
- **Resolution:** Connect via secondary interface/console and unban administrator IP:
  ```bash
  sudo fail2ban-client set sshd unbanip ADMIN_IP_ADDRESS
  ```

## Scenario 3: Application blocked by SELinux
- **Investigation:** Check audit logs for SELinux AVC denials:
  ```bash
  sudo ausearch -m avc -ts recent
  ```
- **Resolution:** Check file labels (`ls -Z`), booleans (`getsebool -a`), or port contexts (`semanage port -l`) first; only use `audit2allow` to generate a custom policy module if no built-in policy fits.

---

## 4. Linux Incident Response & Live Forensics Workflow

When a production Linux server shows indicators of compromise (unexpected CPU cryptominer, unauthorized SSH login, suspicious outbound C2 beacon, or altered binaries), **do NOT immediately reboot or blindly delete files**—rebooting destroys volatile RAM evidence (in-memory payloads, network sockets, unencrypted keys), and deleting artifacts hides how the attacker got in.

```
┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐   ┌─────────────┐
│1.Preparation│──►│2. Detection │──►│3.Containment│──►│4.Live Triage│──►│5.Eradication│──►│6. Recovery  │
│ Immutable   │   │ SIEM/Auditd │   │ Isolate SG/ │   │ Volatile RAM│   │ Forensic    │   │ Rebuild from│
│ AMIs, Logs  │   │ Alerts, FIM │   │ Firewall    │   │ Procs/Net/  │   │ Root-Cause  │   │ Clean Image │
│ Off-Host    │   │ Anomalies   │   │ Snapshot    │   │ Persistence │   │ Analysis    │   │ Rotate Keys │
└─────────────┘   └─────────────┘   └─────────────┘   └─────────────┘   └─────────────┘   └─────────────┘
```

### Phase 1 & 2: Preparation & Detection
- Ship `auditd` and `journald` logs off-host in real time (an attacker with root can wipe local `/var/log/`).
- Watch for triggers: failed `aide --check`, unexpected outbound traffic spikes, anomalous root logins, or unknown listening ports.

### Phase 3: Containment & Evidence Preservation (Order of Volatility)
1. **Network Containment (Keep Host Alive!):** In AWS/GCP/Azure, swap the instance's **Security Group / Firewall** to a quarantine group blocking all outbound/inbound traffic except your forensic jump host IP—**do not terminate or reboot** yet.
2. **Capture Cloud Disk Snapshot:** Snapshot all attached EBS/Persistent Disk volumes immediately for offline forensic analysis.
3. **Follow RFC 3227 Order of Volatility** (most volatile first):
   - CPU registers & RAM (capture live memory dump via **AVML** or **LiME** to an external NFS/S3 target before touching disk).
   - Active network connections & kernel routing/ARP tables.
   - Running processes & open file descriptors (`/proc`).
   - Disk filesystems, logs, and persistence configs.
4. **Chain of Custody:** Redirect all triage output to an external/dedicated collection directory and hash collected evidence immediately (`sha256sum triage-bundle.tar.gz > triage-bundle.sha256`).

### Phase 4: Live Triage Command Playbook

#### 1. Active Sessions & Authentication History
```bash
# Who is logged in right now and what are they executing?
w
who -a

# Recent successful logins (with source IPs) and failed brute-force attempts
last -a -n 30
sudo lastb -a -n 30
```

#### 2. Process Tree & In-Memory / Deleted Binaries
Attackers routinely drop a binary in `/tmp`, execute it, and immediately `rm` the binary on disk—the process stays running from RAM, revealing `(deleted)` in `/proc/<pid>/exe`!
```bash
# Full hierarchical process tree (spot odd child shells spawned by www-data/nginx/postgres!)
ps auxf

# Detect processes executing from deleted binaries or /tmp /dev/shm
sudo ls -al /proc/*/exe 2>/dev/null | grep -E "deleted|/tmp|/dev/shm"

# Inspect full command line, environment secrets, and open files for a suspicious PID
tr '\0' ' ' < /proc/<PID>/cmdline; echo
tr '\0' '\n' < /proc/<PID>/environ
sudo ls -al /proc/<PID>/fd
```

#### 3. Network Sockets & Open Files
```bash
# All listening TCP/UDP sockets with owning PIDs and process names
sudo ss -tulpn

# All active established outbound connections (hunt for reverse shells / C2 beacons)
sudo ss -antp state established

# Correlate network connections and deleted open files (unlinked binaries/logs still held open)
sudo lsof -i -n -P
sudo lsof +L1
```

#### 4. Persistence Mechanisms Hunt
Attackers plant multiple backdoors to survive reboots. Audit every standard Linux persistence vector:
```bash
# 1. User and system cron jobs + systemd timers
for u in $(cut -f1 -d: /etc/passwd); do echo "=== $u ==="; sudo crontab -u "$u" -l 2>/dev/null; done
ls -la /etc/cron* /var/spool/cron/crontabs/ 2>/dev/null
systemctl list-timers --all

# 2. Enabled/recently modified systemd units
systemctl list-unit-files --state=enabled
ls -lt /etc/systemd/system/ /usr/local/lib/systemd/system/ 2>/dev/null

# 3. Rogue privileged accounts (any non-root account with UID 0!) and SSH backdoor keys
awk -F: '$3 == 0 {print $1}' /etc/passwd
sudo find /home /root -name "authorized_keys" -exec ls -la {} \; -exec cat {} \;

# 4. Shared library hijacking, startup scripts & shell profiles
cat /etc/ld.so.preload 2>/dev/null
ls -la /etc/rc.local /etc/profile.d/ /root/.bashrc
```

#### 5. Recently Modified Files, SUID Binaries & Log Forensics
```bash
# Files modified in the last 48 hours (excluding pseudo-filesystems)
sudo find / -xdev -mtime -2 -not -path "/proc/*" -not -path "/sys/*" -ls 2>/dev/null | head -n 100

# Unexpected SUID root binaries (privilege escalation backdoors)
sudo find / -xdev -perm -4000 -type f 2>/dev/null

# Auditd execution & privilege escalation trail + systemd journal logs
sudo ausearch -m EXECVE -ts recent | tail -n 50
sudo ausearch -m USER_AUTH,USER_LOGIN -ts today
sudo journalctl -u ssh -u sshd --since "24 hours ago" --no-pager
```

### Phase 5 & 6: Eradication & Clean Recovery
- **Never trust a root-compromised host:** Even if you delete the visible backdoor, kernel rootkits or hidden persistence hooks may remain.
- **Rebuild from Golden Image:** Provision a fresh server from a verified immutable AMI/image with the root vulnerability patched (e.g., vulnerable web framework, leaked SSH key, exposed database port).
- **Rotate ALL Credentials:** Assume every secret readable on the compromised host is stolen—rotate SSH keys, database passwords, TLS private keys, IAM roles/API tokens, and `.env` secrets immediately.
- **Post-Incident Review:** Document timeline, root cause, detection gap, and add preventive controls (new `auditd` rule, WAF block, least-privilege IAM, or OpenSCAP check).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 16 - Hands On Hardening Labs](./16-Hands-On-Hardening-Labs.md) | [Index](../../../README.md) | [18 - Interview Questions and Answers →](./18-Interview-Questions-and-Answers.md) |
