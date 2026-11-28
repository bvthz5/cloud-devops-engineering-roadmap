# 13. File Integrity Monitoring, Rootkit Checkers & Security Auditing

Hardening a server is not a one-time task—you must continuously detect unauthorized file tampering (**AIDE**), hidden kernel/userland rootkits (**rkhunter** / **chkrootkit**), configuration drift (**Lynis**), compliance gaps (**OpenSCAP / CIS / DISA STIG**), and malware (**ClamAV**).

---

## 1. Advanced Intrusion Detection Environment (AIDE)

AIDE creates a cryptographic baseline hash (SHA-256/SHA-512) of critical system binaries, libraries, and `/etc` configs, alerting you if an attacker backdoors `/usr/sbin/sshd` or `/bin/ls`.

```bash
# Install AIDE
sudo apt install aide -y

# Initialize baseline database (run ONLY on a clean, known-good host!)
sudo aideinit

# Move baseline database into production path (store a read-only copy off-host too!)
sudo mv /var/lib/aide/aide.db.new /var/lib/aide/aide.db

# Run integrity check manually
sudo aide --check

# After legitimate OS patching, re-baseline so expected package changes aren't flagged forever
sudo aide --update
sudo mv /var/lib/aide/aide.db.new /var/lib/aide/aide.db
```

---

## 2. Rootkit Scanners (`rkhunter` & `chkrootkit`)

Scans for known rootkit signatures, hidden files/processes, modified system utilities, suspicious kernel modules, and promiscuous network interfaces.

```bash
# Install rootkit checkers
sudo apt install rkhunter chkrootkit -y

# Update rkhunter definitions & record baseline file properties
sudo rkhunter --update
sudo rkhunter --propupd

# Run system checks (--sk skips interactive keypress prompts; --rwo reports warnings only)
sudo rkhunter --check --sk --rwo
sudo chkrootkit
```

---

## 3. System Security Auditing with Lynis

**Lynis** is an agentless, open-source security auditing tool for Linux/Unix that performs 300+ deep host checks covering bootloaders, kernel sysctls, SSH, PAM, filesystems, compilers, malware tools, logging, and firewalls.

```bash
# Install Lynis (Ubuntu/Debian or RHEL/Rocky via EPEL)
sudo apt install lynis -y

# Run a full local system security audit
sudo lynis audit system

# Non-interactive automated audit (ideal for CI/CD & cron)
sudo lynis audit system --quick --cronjob
```

### Interpreting Lynis Output & Hardening Index
At the end of every scan, Lynis prints a summary:
```text
  Hardening index : 68 [#############       ]
  Tests performed : 264
  Warnings (2):
    ! Firewall not active or empty ruleset [FIRE-4512]
    ! SSH option PermitRootLogin is not disabled [SSH-7408]
  Suggestions (34):
    * Install a PAM module for password strength testing [AUTH-9262]
    * Configure minimum/maximum password age in /etc/login.defs [AUTH-9286]
```
- **Hardening Index (0–100):** A relative baseline score (aim for **75–85+** on production servers; track improvement over time rather than chasing an unrealistic 100).
- **`[WARNING]` (High Priority):** Security exposures or missing critical controls—remediate first.
- **`[SUGGESTION]` (Defense-in-Depth):** Hardening recommendations evaluated against your workload requirements.
- **Inspecting Detailed Remediation & Logs:**
  ```bash
  # Look up exact rationale and fix details for any test ID
  sudo lynis show details SSH-7408

  # Full technical log and machine-parsable key=value report
  sudo less /var/log/lynis.log
  sudo grep -E "^(warning|suggestion)\[\]=" /var/log/lynis-report.dat
  ```

---

## 4. Compliance & Vulnerability Scanning with OpenSCAP (CIS / DISA STIG)

Enterprise regulated environments (PCI-DSS, HIPAA, FedRAMP, SOC 2) require automated, auditable verification against official **CIS Benchmarks** or **DISA STIG** baselines using **OpenSCAP** (`oscap`) and the **SCAP Security Guide (SSG)**.

```bash
# Install OpenSCAP scanner + official SCAP Security Guide benchmarks
# RHEL / Rocky / AlmaLinux:
sudo dnf install -y openscap-scanner scap-security-guide

# Ubuntu / Debian:
sudo apt install -y libopenscap8 ssg-base ssg-debderived ssg-debian
```

### Inspect Available Benchmark Profiles & Execute Compliance Scan
```bash
# 1. List all available compliance profiles inside the SSG DataStream XML
oscap info /usr/share/xml/scap/ssg/content/ssg-rl9-ds.xml
# Common profiles:
#   xccdf_org.ssgproject.content_profile_cis              (CIS Level 2 Server)
#   xccdf_org.ssgproject.content_profile_cis_server_l1    (CIS Level 1 Server)
#   xccdf_org.ssgproject.content_profile_stig             (DISA STIG)

# 2. Evaluate the host against CIS Level 1 Server and produce an HTML audit report + ARF XML
sudo oscap xccdf eval \
  --profile xccdf_org.ssgproject.content_profile_cis_server_l1 \
  --results-arf /tmp/cis-arf.xml \
  --report /tmp/cis-report.html \
  /usr/share/xml/scap/ssg/content/ssg-rl9-ds.xml

# 3. Generate a reviewable Bash or Ansible remediation playbook for failed controls!
# NEVER blindly run --remediate in production without reviewing the generated script first.
oscap xccdf generate fix \
  --fix-type ansible \
  --result-id "" \
  /tmp/cis-arf.xml > /tmp/cis-remediation.yml

oscap xccdf generate fix \
  --fix-type bash \
  --result-id "" \
  /tmp/cis-arf.xml > /tmp/cis-remediation.sh
```

---

## 5. Malware & Virus Scanning with ClamAV

While Linux servers face fewer traditional desktop viruses, **ClamAV** is essential on mail relays, file/Samba/NFS servers, CI/CD artifact repositories, and user-upload web gateways to stop Linux ELF trojans, web shells, cryptominers, and Windows malware hosted on Linux shares.

```bash
# 1. Install ClamAV CLI + background scanner daemon
sudo apt install -y clamav clamav-daemon

# 2. Update virus signature databases (stop freshclam daemon momentarily if locked)
sudo systemctl stop clamav-freshclam
sudo freshclam
sudo systemctl enable --now clamav-freshclam

# 3. On-demand recursive scan (-r = recursive, -i = print ONLY infected files)
sudo clamscan -r -i /var/www /tmp /home

# 4. Scan and safely isolate infected files into a non-executable quarantine directory
sudo mkdir -p /var/quarantine && sudo chmod 700 /var/quarantine
sudo clamscan -r -i --move=/var/quarantine /srv/samba/uploads

# 5. Fast daemon-backed scan (avoids reloading ~1 GB signature DB on every invocation)
sudo systemctl enable --now clamav-daemon
sudo clamdscan --fdpass --multiscan /srv/samba/uploads
```

---

## 6. Security Tooling Quick Comparison

| Tool | Primary Purpose | Ideal Cadence |
|---|---|---|
| **AIDE** | Cryptographic File Integrity Monitoring (FIM) | Daily cron / systemd timer (with off-host DB verification) |
| **rkhunter / chkrootkit** | Rootkit, hidden binary & backdoor detection | Daily / weekly automated check |
| **Lynis** | Host hardening audit & configuration scoring | After initial provisioning + monthly / pre-release |
| **OpenSCAP (`oscap`)** | Formal CIS / DISA STIG compliance + remediation generation | Weekly / quarterly audit & golden AMI build pipeline |
| **ClamAV** | Malware, web-shell & uploaded file scanning | Real-time on uploads (`clamdscan`) + nightly `/tmp`/`/var/www` |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 12 - Auditd and Log Monitoring](./12-Auditd-and-Log-Monitoring.md) | [Index](../../../README.md) | [14 - Automatic Security Updates →](./14-Automatic-Security-Updates.md) |
