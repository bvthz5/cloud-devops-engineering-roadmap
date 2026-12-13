# AZ-104 Monitor & Maintain (`Domain 5`): Azure Monitor, KQL, Alerts, Backup & Site Recovery

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Domain 5: Monitor and maintain Azure resources (10–15%)* — *Metrics & Diagnostic Logs, Azure Monitor Agent (`AMA`) & Data Collection Rules (`DCR`), Log Analytics & KQL Queries, Alerts & Action Groups, Insights, Recovery Services vs. Backup Vaults, Azure Backup & Azure Site Recovery (`ASR`).*

![AZ-104 Monitoring and BCDR: Azure Monitor, KQL, Alerts, Azure Backup and Site Recovery](../../../../../../assets/certifications/azure/18-az104-monitor-kql-backup-asr.jpg)

---

## 1. Azure Monitor: Metrics, Logs, `AMA` + `DCR` & Insights

**In simple words:** **Azure Monitor** splits telemetry into **Metrics** *(lightweight numeric time-series numbers every minute — retained **`93 days`**)* and **Logs** *(rich event records stored in a **Log Analytics Workspace** and queried via **KQL**)*.

| Telemetry Source | How It Works & Collection Method |
|---|---|
| **Platform Metrics** | Automatically collected free from every Azure resource (`CPU %`, `Disk Queue`, `HTTP 5xx`). Plot & split via **Metrics Explorer** |
| **Activity Log** | Control-plane audit trail (*"Who deleted VM1 at 2:14 PM?"*). Retained **`90 days`** free by default; send to Log Analytics via Diagnostic Settings for long retention |
| **Resource Logs & Diagnostic Settings** | Data-plane internal service logs (`Key Vault audit`, `Storage reads`, `NSG/Firewall logs`). Create **Diagnostic Settings** to stream to **Log Analytics**, **Storage Account**, **Event Hubs**, or Partner SIEMs *(up to **`5`** diagnostic settings per resource!)* |
| **Azure Monitor Agent (`AMA`) + `DCR`** | **Replaces legacy Log Analytics / MMA agent!** Installed on Azure/Arc VMs using **Data Collection Rules (`DCR`)** to control **exactly** which Windows Event Logs, Linux Syslog facilities, and Performance Counters go to which workspace |
| **Azure Monitor Insights** | Pre-built curated dashboards: **`VM Insights`** (CPU/Mem/Disk + **Dependency Agent Service Map**), **`Storage Insights`**, **`Network Insights`**, **`Container Insights`** |

### Essential `KQL` (`Kusto Query Language`) Patterns for AZ-104
```kql
// Find failed VM heartbeat or top high-CPU hosts in the last 24 hours
Perf
| where TimeGenerated > ago(24h)
| where ObjectName == "Processor" and CounterName == "% Processor Time"
| summarize AvgCPU = avg(CounterValue) by Computer, bin(TimeGenerated, 1h)
| where AvgCPU > 80
| top 10 by AvgCPU desc
```

---

## 2. Alerts, Action Groups & Alert Processing Rules

| Alert Type | Evaluates Against & Key Rule |
|---|---|
| **Metric Alert** | Near real-time numeric checks; supports **Static** thresholds (`CPU > 85%`) AND **Dynamic** ML thresholds (`learns seasonal baselines!`) |
| **Log Search Alert** | Runs scheduled **KQL query** against Log Analytics workspace (e.g., `count > 5 HTTP 500 errors in 10 min`) |
| **Activity Log Alert** | Free real-time alert when management events happen (`VM Deleted`, `Policy Updated`, **Service Health outage advisories**) |

- **Action Groups:** Define **WHO** gets notified and **WHAT** automation triggers when an alert fires (`Email`, `SMS`, `Push`, `Voice`, `Webhook`, **`Azure Function`**, **`Logic App`**, **`Automation Runbook`**, `ITSM`).
- **Alert Processing Rules (`Formerly Action Rule`):** Temporarily **suppress notifications during planned maintenance windows** (e.g., Sunday 2–4 AM patching) OR globally attach/override an Action Group across an entire Resource Group/Subscription!

### Step-by-Step: Create Metric Alert + Action Group (`Portal`)
1. Open **Monitor -> Alerts -> + Create -> Alert rule**.
2. Select **Scope** (target VM / App Service plan) -> **Condition** (`Percentage CPU > 80%`, `5 min` evaluation).
3. Under **Actions -> + Create action group** -> add Email/Webhook receiver -> give rule **Severity (`0` Critical to `4` Verbose)** -> **Create**.

---

## 3. Azure Backup: Vault Types, Policies & Restore Options

### Recovery Services Vault vs. Azure Backup Vault (`AZ-104 Exam Rule!`)

| Vault Type | Supported Workloads (`Know the Split!`) |
|---|---|
| **Recovery Services Vault** | **Azure VMs**, **Azure Files**, **SQL Server in Azure VMs**, SAP HANA in VMs, **MARS Agent** (Windows Server/Client files), **MABS / DPM**, **Azure Site Recovery (`ASR`)** |
| **Azure Backup Vault** *(Newer Vault)* | **Azure Managed Disks**, **Azure Blobs**, **Azure Database for PostgreSQL**, **Azure Kubernetes Service (`AKS`)** |

### Critical Azure Backup Settings & Safeguards
1. **Vault Storage Redundancy (`GRS` default / `LRS` / `ZRS`):**
   - **MUST be configured BEFORE the first item is protected!** Once the first backup starts, vault redundancy becomes **locked/immutable**!
   - **Cross-Region Restore (`CRR`):** Requires **`GRS` (or `RA-GRS`)** vault — lets you restore VMs directly into the **paired secondary region** anytime without waiting for a Microsoft-declared disaster!
2. **Soft Delete (`Default ON`):** Retains deleted backup data for **`14 days` free** against ransomware/accidental deletion (Enhanced Soft Delete can be set `Always On`).
3. **Instant Restore Snapshots:** VM backup keeps local disk snapshots for **`1` to `5` days (`default 2 days`)** for ultra-fast restore before transferring recovery points into the Vault!
4. **MARS Agent vs. MABS / DPM:**
   - **`MARS Agent`:** Directly backs up **Files, Folders & System State** on Windows (`max 3/day`) directly to Recovery Services Vault — **NO Linux support & NO bare-metal / application-aware SQL/Exchange!**
   - **`MABS` / `DPM`:** On-prem backup server supporting Hyper-V/VMware VMs, Linux, SQL, Exchange, and bare-metal recovery.
5. **Restoring Azure VMs:**
   - **File Recovery (`Instant`):** Downloads a lightweight `.exe` script mounting the recovery point as an **iSCSI virtual drive** (`expires after 12 hours`!) to drag-and-drop individual files.
   - **Full VM / Disk Restore:** Either **Create new VM**, **Restore disks**, or **Replace existing disks** (`replaces live OS/data disk directly in place!`).

---

## 4. Azure Site Recovery (`ASR` — Cross-Region Disaster Recovery)

**In simple words:** Whereas **Azure Backup** preserves historical snapshots (`hours` RPO), **Azure Site Recovery (`ASR`)** continuously replicates VM disk writes every **`~30 seconds` (`RPO < 5 min`)** to a secondary Azure region so you can fail over whole multi-tier apps in minutes (`RTO`).

### Architecture & Replication Flow
- **Primary Region (`Source VM`)** -> Mobility/Extension writes -> **Cache Storage Account** in Primary Region -> **Recovery Services Vault + Target Managed Disks** in **Secondary Region**.
- **Recovery Plans:** Group dependent VMs + **Automation Runbooks** so SQL DB starts **Group 1** -> App Tier starts **Group 2** -> Web Tier + Public IP DNS update runs **Group 3** in exact sequence!

### Step-by-Step: Replicate, Test & Fail Over an Azure VM (`ASR`)
1. Open your **Recovery Services Vault** in the **TARGET (Secondary)** region! *(Wait: Vault CANNOT be in the same source region you are protecting!)*
2. Go to **Site Recovery -> Enable replication** -> select Source Region, VMs, Target Region, Target VNet/Subnet, and **Replication Policy** (`RPO threshold`, recovery point retention).
3. Always run a **Test Failover** first into an **isolated non-production Test VNet** -> verify VMs boot cleanly -> **Clean up test failover**.
4. During an outage or migration, run **Failover** -> verify health -> click **Commit** -> optionally click **Re-protect** to reverse replication back toward the original region for **Failback**!
