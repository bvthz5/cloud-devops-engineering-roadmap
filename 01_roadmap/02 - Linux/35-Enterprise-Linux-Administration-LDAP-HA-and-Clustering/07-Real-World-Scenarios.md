# 07 — Real-World Enterprise Linux Production Scenarios

These four production incident scenarios mirror the highest-severity challenges Enterprise Linux, SRE, and DevOps engineers encounter in real on-call rotations.

---

## Scenario 1: Split-Brain Cluster Outage Recovery (Dual-Primary DRBD / Pacemaker)

### Incident Summary
During a core switch firmware upgrade, the dedicated heartbeat VLAN between a 2-node active-passive NFS/DRBD cluster (`nfs-01` and `nfs-02`) dropped packets for 45 seconds. Someone had previously disabled STONITH (`stonith-enabled=false`) during initial setup because "IPMI wasn't wired yet." When the network recovered, monitoring paged P1: **Both nodes had promoted DRBD to `Primary`, mounted `/export/data`, and accepted diverging NFS writes.** Now DRBD refuses to connect (`StandAlone` state) to protect data.

### Root Cause Analysis
1. Disabling STONITH + running a 2-node cluster without a QDevice tie-breaker allowed both partitions to believe the peer was dead.
2. Both sides wrote independent filesystem blocks, causing diverging DRBD generation UUIDs (`Split-Brain detected, dropping connection!`).

### Production Diagnostic & Safe Recovery
1. **Freeze cluster automation immediately** so Pacemaker does not bounce resources while you inspect data:
   ```bash
   sudo pcs property set maintenance-mode=true
   ```
2. **Inspect DRBD status and determine the Split-Brain "Victim"** (the node with fewer/older business-critical writes, validated with application owners):
   ```bash
   sudo drbdadm status
   sudo dmesg -T | grep -i split-brain
   ```
3. **On the Victim node (`nfs-02`)**, unmount, demote to Secondary, and instruct DRBD to discard its diverging blocks:
   ```bash
   sudo umount /export/data
   sudo drbdadm secondary r0
   sudo drbdadm disconnect r0
   sudo drbdadm connect --discard-my-data r0
   ```
4. **On the Survivor node (`nfs-01`)**, reconnect to begin block resynchronization toward `nfs-02`:
   ```bash
   sudo drbdadm disconnect r0
   sudo drbdadm connect r0
   watch -n 2 drbdadm status   # Wait until UpToDate/UpToDate
   ```
5. **Re-enable Pacemaker & Permanent Remediation**:
   * Exit maintenance mode (`sudo pcs property set maintenance-mode=false`), verify `pcs status`.
   * **Postmortem Fix**: Wire out-of-band IPMI/SBD STONITH fencing (`stonith-enabled=true`) and deploy a 3rd-host `corosync-qnetd` QDevice so Split-Brain can never occur again.

---

## Scenario 2: Fleet-Wide Active Directory SSH Outage During Kerberos Clock Skew

### Incident Summary
At 09:15 UTC, engineers across the organization report that SSH logins to all 40 Linux production servers joined to Active Directory fail with `Permission denied, please try again`—even with verified correct passwords. Local service accounts still work.

### Root Cause Analysis
An internal hypervisor host migration pushed an uncalibrated VMware/KVM host clock forward by **7 minutes and 12 seconds** on the Linux cluster. Because Kerberos v5 enforces a strict maximum clock skew of **±5 minutes (300 seconds)** to defeat replay attacks, the Active Directory KDC rejected every Kerberos AS-REQ timestamp with `KRB5KRB_AP_ERR_SKEW`.

### Production Diagnostic & Solution
1. **Access an affected host using the Break-Glass Local Account** (via Out-of-Band Console / Bastion emergency local user—*never* lock out break-glass root/local console access!).
2. **Check SSSD & Kerberos logs**:
   ```bash
   sudo grep -iE "skew|krb5|preauth" /var/log/sssd/krb5_child.log
   # Output: Preauthentication failed: Clock skew too great (-1765328347)
   ```
3. **Verify time drift against AD Domain Controllers (NTP sources)**:
   ```bash
   chronyc tracking
   # System time : 432.184 seconds fast of NTP time  <-- Exceeds 300s Kerberos limit!
   ```
4. **Force immediate step correction & validate NTP pool**:
   ```bash
   sudo chronyc -a makestep
   chronyc sources -v
   ```
5. **Flush negative SSSD cache and verify authentication**:
   ```bash
   sudo sss_cache -E
   sudo systemctl restart sssd
   kinit jdoe@CORP.EXAMPLE.COM && klist
   ```
6. **Preventive Hardening**: Point `/etc/chrony.conf` to redundant internal AD/stratum-1 NTP servers, disable hypervisor guest clock sync drift overrides, and alert in Prometheus whenever `abs(node_timex_offset_seconds) > 30`.

---

## Scenario 3: Failed Backup Restore Discovered During Quarterly DR Drill

### Incident Summary
During a scheduled quarterly Disaster Recovery drill, an SRE attempts to restore the `orders_prod` PostgreSQL database from the nightly S3 `restic` snapshot into a sandbox VM. Two shocking failures surface immediately:
1. The backup job reported `SUCCESS` every night for 4 months, yet `orders_prod.sql.gz` inside the snapshot is only **20 bytes** (an empty gzip header)!
2. On another host running `borgbackup`, the encryption key was stored only in `/root/.borg-key`—which would be lost if the server suffered total disk/region loss.

### Root Cause Analysis
1. The nightly cron script ran `pg_dump orders_prod | gzip > /var/backups/orders_prod.sql.gz` **without `set -o pipefail`**. When the `backup_ro` DB role password expired 4 months ago, `pg_dump` failed with exit code 1, `gzip` compressed 0 bytes and returned exit code `0`, and `restic` happily backed up the empty 20-byte file!
2. Encryption keys were never escrowed outside the backed-up host.

### Production Solution & Permanent Hardening
1. **Fix Shell Script Error Propagation**:
   ```bash
   #!/usr/bin/env bash
   set -euo pipefail   # Fails immediately if pg_dump fails anywhere in a pipeline!
   ```
   Or better: use **`pg_dump -Fc`** (native custom compressed format) or **`pgBackRest`** with built-in checksum verification and zero-byte guards.
2. **Escrow Encryption Keys Out-of-Band**: Store `RESTIC_PASSWORD` / `borg key export` in an offline enterprise vault / multi-region AWS Secrets Manager + hardware-locked emergency recovery packet.
3. **Automate Restore Testing**: Schedule a weekly ephemeral CI/sandbox job that restores the latest snapshot, boots PostgreSQL, runs `SELECT count(*) FROM orders;`, and pages on-call if the automated restore check hasn't succeeded within 7 days (dead-man's switch alert).

---

## Scenario 4: Zero-Downtime OS & Kernel Patching of an HA Web Fleet

### Incident Summary
A Critical (CVSS 9.8) Linux kernel vulnerability is disclosed on Tuesday afternoon. Security mandates remediation across a 2-node Keepalived+HAProxy tier (`lb-01`, `lb-02`) and a 6-node application tier (`app-01`..`app-06`) within 24 hours—with **zero customer-facing HTTP 5xx errors**.

### Production Execution Plan
1. **Immediate Mitigation (Zero-Reboot Bridge)**:
   * On Ubuntu Pro / RHEL nodes supporting live patching, apply the CVE hotfix immediately (`sudo canonical-livepatch refresh` or `sudo dnf kpatch auto`) to close active exploit exposure across all 8 nodes within 10 minutes with zero restarts.
2. **Rolling Kernel Upgrade — Application Tier (Patch Waves)**:
   * Group hosts into **Wave A (`app-01, app-03, app-05`)** and **Wave B (`app-02, app-04, app-06`)**.
   * Via Ansible / HAProxy Runtime API, gracefully mark Wave A servers `MAINT` so in-flight HTTP requests drain cleanly:
     ```bash
     echo "set server be_web/app-01 state maint" | sudo socat stdio /run/haproxy/admin.sock
     ```
   * Patch & reboot Wave A, wait for health checks (`200 OK` on `/healthz`), set state back to `ready`, soak for 15 minutes watching p99 latency & 5xx metrics, then repeat for Wave B.
3. **Rolling Kernel Upgrade — Load Balancer Tier (`lb-02` BACKUP First, Then `lb-01` MASTER)**:
   * Patch and reboot **BACKUP (`lb-02`)** first; confirm `keepalived` and `haproxy` start cleanly.
   * Gracefully shift the VIP from `lb-01` to `lb-02` by stopping `keepalived` on `lb-01` (`sudo systemctl stop keepalived`)—`lb-02` assumes the VIP in < 3 seconds via Gratuitous ARP.
   * Patch and reboot `lb-01`. Because `nopreempt` is configured, traffic stays smoothly on `lb-02` with zero double-failover flap!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Operational Runbooks, SOPs, and Enterprise Change Management](./06-Operational-Runbooks-SOPs-and-Enterprise-Change-Management.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
