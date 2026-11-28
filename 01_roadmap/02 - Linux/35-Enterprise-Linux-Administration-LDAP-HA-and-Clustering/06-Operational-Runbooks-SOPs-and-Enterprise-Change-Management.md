# 06 — Operational Runbooks, SOPs, and Enterprise Change Management

Technology alone does not produce five-nines reliability—**operational discipline does**. A 2024 SRE industry consensus consistently shows that **60–70% of major production outages are triggered by planned changes** (bad configs, uncoordinated patching, untested failovers), not hardware failure. Well-engineered **Runbooks**, **Standard Operating Procedures (SOPs)**, **Change Management**, and **Patch Rings** turn fragile tribal knowledge into calm, repeatable engineering execution.

---

## 1. Runbooks vs SOPs vs Playbooks

| Document Type | Primary Purpose | Audience & Trigger | Example |
| :--- | :--- | :--- | :--- |
| **Incident Runbook** | Step-by-step tactical guide to diagnose, mitigate, and recover from a **specific alert or failure** | On-call SRE/DevOps triggered by PagerDuty/Alertmanager at 3:00 AM | `RB-HA-004: Pacemaker Node UNCLEAN / Split-Brain Recovery` |
| **SOP (Standard Operating Procedure)** | Repeatable compliance-audited workflow for **routine planned operations** | Sysadmins/Ops during scheduled maintenance | `SOP-OS-012: Monthly Enterprise Linux Security Patching` |
| **Playbook** | High-level strategic coordination guide for multi-team or complex scenarios | Incident Commander, Security, Engineering leads | `PB-DR-001: Primary Region Complete Failover` |

---

## 2. Anatomy of a Production-Grade Incident Runbook

A great runbook can be executed accurately by a tired engineer seeing the system for the very first time at 3:00 AM. It must be **version-controlled in Git**, linked directly in Prometheus/PagerDuty alert annotations (`runbook_url`), and follow a strict deterministic structure:

1. **Metadata Header**: Owner team, Slack channel, last verified date, affected services, severity/SLA.
2. **Trigger & Symptoms**: Exact alert name, PromQL condition, and user-facing impact.
3. **Blast Radius & Safety Warnings**: What happens if a command is run on the wrong host (e.g., *"NEVER run `pcs cluster stop --all` during single-node maintenance!"*).
4. **Pre-Flight Checks**: Read-only verification commands confirming cluster health, quorum, and backups *before* changing state.
5. **Diagnostic Decision Tree**: Exact copy-paste commands + expected healthy vs unhealthy output.
6. **Step-by-Step Remediation**: Idempotent commands with concrete placeholders clearly marked (`<NODE_NAME>`).
7. **Verification Criteria**: Objective metrics/commands proving service recovery.
8. **Rollback Procedure**: Explicit backout steps if remediation worsens the incident.
9. **Escalation Path**: Primary/Secondary on-call, vendor support contract ID (Red Hat/Canonical), Incident Commander bridge.

### Example Production Runbook Template

```markdown
# RUNBOOK: RB-HA-002 — Planned Pacemaker Node Maintenance & Kernel Reboot

- **Owner**: Core Infrastructure SRE (`#infra-oncall`)
- **Last Tested**: 2026-10-15 (Automated Staging Drill)
- **Expected Impact**: Zero downtime (VIP & services migrate cleanly in < 5s)
- **Prerequisite**: All 3 cluster nodes currently `Online`, quorum healthy, zero failed resources.

## 1. Pre-Flight Checks (READ-ONLY)
Run on any cluster node:
```bash
sudo pcs status
sudo corosync-quorumtool -s
```
**STOP** if `Quorate: No`, fewer than 3 nodes are `Online`, or any `Failed Resource Actions` exist.

## 2. Drain Target Node
```bash
sudo pcs node standby <TARGET_NODE>
```
Verify all resources migrated cleanly to healthy peer nodes:
```bash
sudo pcs status resources
curl -fsSI https://vip.corp.example.com/healthz
```

## 3. Execute Maintenance / Patching
SSH directly to `<TARGET_NODE>` inside a `tmux` session:
```bash
tmux new -s maint-$(date +%F)
sudo dnf update -y
sudo needs-restarting -r || sudo reboot
```

## 4. Rejoin & Verify
After `<TARGET_NODE>` boots back up:
```bash
sudo pcs status nodes
sudo pcs node unstandby <TARGET_NODE>
sudo pcs status
```
Confirm `<TARGET_NODE>` shows `Online` and Corosync ring shows zero packet loss (`corosync-cfgtool -s`).

## 5. Rollback Procedure
If the updated kernel causes panic or failed boot:
1. Connect via out-of-band BMC (iDRAC/iLO/Serial Console).
2. Select the previous known-good kernel entry in GRUB2.
3. Keep node in `standby` until root cause is investigated; do NOT unstandby an unstable node.
```

---

## 3. Enterprise Change Management & Risk Control

Formal change management (aligned with ITIL/SOC 2) prevents unreviewed Friday-afternoon disasters while keeping low-risk automation fast.

### Change Categories

| Change Type | Risk Level | Approval Requirement | Examples |
| :--- | :--- | :--- | :--- |
| **Standard Change** | Low, pre-approved, repeatable SOP | Automated / Pre-authorized (no CAB wait) | Rotating TLS certs via Certbot, applying monthly security patches via tested Ansible ring |
| **Normal Change** | Medium–High, non-routine | Peer review + Change Advisory Board (CAB) + backout plan | Upgrading PostgreSQL 15 → 16, migrating LDAP to AD, changing Pacemaker STONITH config |
| **Emergency Change** | Critical P0/P1 outage or active zero-day CVE | Expedited Incident Commander / VP approval + retrospective audit | Emergency firewall block during DDoS, critical OpenSSL zero-day hotfix |

### Mandatory Pre-Flight & Rollback Controls
Before executing *any* non-trivial Linux change:
1. **Configuration Snapshots**: Track `/etc` automatically in local Git using **`etckeeper`** (`sudo etckeeper commit "Pre-change snapshot CHG-4821"`).
2. **Package Transaction Rollback**: On RHEL/Rocky, record `sudo dnf history list` so you can revert with `sudo dnf history undo <TX_ID>`.
3. **Storage / VM Snapshots**: Take an LVM thin snapshot (`lvcreate -s -n snap_pre_patch ...`), ZFS snapshot (`zfs snapshot rpool/ROOT@pre-chg4821`), or hypervisor snapshot—and set a reminder to **delete snapshots within 24–48 hours** so copy-on-write overhead does not fill storage!
4. **Change Freeze Windows**: Enforce automated deployment freezes during peak revenue events (e.g., Black Friday, fiscal quarter close) unless approved as an Emergency Change.

---

## 4. Automated Patch Rings (Staged Fleet Rollout)

Patching 500 production servers simultaneously turns a single broken vendor package or kernel regression into a total company outage. Enterprise fleets deploy updates using **Concentric Patch Rings** with mandatory **bake/soak times** and **automated health gates**:

```text
  +--------------------+     24h Soak     +--------------------+     48h Soak
  |  Ring 0: Canary    | ================>|  Ring 1: Dev/QA    | ================>
  |  (2-5 Lab/Canary)  |  Metrics Green?  |  (Non-Prod Fleet)  |  Metrics Green?
  +--------------------+                  +--------------------+
                                                                       |
                                                                       v
  +--------------------+    Manual/Auto   +--------------------+   72h Soak
  |  Ring 3B: Prod B   | <================|  Ring 3A: Prod A   | <================
  |  (Remaining 50% /  |   Wave A Green?  |  (First 50% HA /   |  +--------------------+
  |   Primary Peers)   |                  |   Standby Peers)   |  |  Ring 2: Staging   |
  +--------------------+                  +--------------------+  |  (Prod Mirror)     |
                                                                  +--------------------+
```

### Critical Patch Ring Rules for HA Clusters
* **Never put both HA peers (`lb-01` and `lb-02`, or `db-primary` and `db-standby`) in the same patch wave!** Assign odd nodes (`*-01`, `*-03`) to **Wave A** and even nodes (`*-02`, `*-04`) to **Wave B**.
* **Automated Abort Criteria**: Halt progression immediately if error rates spike > 0.5%, p99 latency increases > 20%, kernel panics/OOMs appear in `journald`, or any `systemd` unit enters `failed` state.
* **Reboot Detection**: Use `needs-restarting -r` (RHEL/Rocky/Alma) or check `/var/run/reboot-required` (Ubuntu/Debian) to avoid unnecessary reboots when only user-space packages changed.

---

## 5. CMDB & Source-of-Truth Inventory Documentation

Spreadsheets go stale within 48 hours. Modern enterprise Linux fleets maintain a **Configuration Management Database (CMDB)** / **Source of Truth (SoT)**—such as **NetBox**, **ServiceNow CMDB**, or Git-backed inventory—directly feeding **Ansible Dynamic Inventory** and monitoring targets:

| Asset Attribute | Why It Matters During an Incident |
| :--- | :--- |
| **Hostname / FQDN / IP / Out-of-Band BMC IP** | Lets on-call reach iDRAC/iLO immediately when SSH is dead |
| **Environment & Patch Ring (`prod-wave-a`)** | Prevents accidental changes to production or simultaneous peer reboots |
| **Service Owner & Escalation Team** | Eliminates 20 minutes wasted figuring out who owns an alerting host |
| **Hardware / Hypervisor Host / AZ** | Detects anti-affinity violations (two HA peers on the same ESXi host) |
| **OS Version, Kernel & EOL Date** | Enables compliance dashboards and automated EOL migration planning |
| **Backup Policy & DR Tier (RPO/RTO)** | Guarantees zero orphaned "unbacked-up" production servers |

---

## 6. Post-Incident Reviews (Blameless Postmortems)

Every P0/P1 outage or near-miss feeds directly back into runbook and system hardening through a **Blameless Postmortem** completed within 48–72 hours:

1. **Focus on Systems, Not Humans**: Ask *"Why did the system allow a single command to drop production?"* instead of *"Who typed the command?"*
2. **Exact UTC Timeline**: Detection (MTTD), engagement, mitigation, full resolution (MTTR).
3. **Contributing Factors (5 Whys)**: Distinguish proximate trigger (e.g., expired cert) from systemic root cause (e.g., no automated monitoring alert at 30 days pre-expiry).
4. **Concrete Action Items with Owners & Due Dates**:
   * **Prevent**: Add CI validation, pre-flight script check, or automated renewal.
   * **Detect**: Add Prometheus alert linked to `runbook_url`.
   * **Mitigate**: Update the exact Incident Runbook with commands discovered during the outage.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Enterprise Backup Strategies, Replication, and Disaster Recovery](./05-Enterprise-Backup-Strategies-Replication-and-Disaster-Recovery.md) | [Index](../../../README.md) | [07 - Real-World Scenarios →](./07-Real-World-Scenarios.md) |
