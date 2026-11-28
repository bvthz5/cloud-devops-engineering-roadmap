# 02 - Azure SQL High Availability, Active Geo-Replication & Failover Groups

> **Focus:** Intra-region High Availability architectures (General Purpose vs. Business Critical vs. Hyperscale, Zone Redundancy), Active Geo-Replication readable secondaries, Failover Groups (Automatic DNS listener failover), Planned vs. Forced failover, and automated PITR + Long-Term Retention (LTR up to 10 years).

---

## 🏗️ 1. Intra-Region High Availability Architecture (Service Tier Internals)

Before looking across regions, Azure SQL Database guarantees **99.99% (up to 99.995% Zone-Redundant)** availability inside a single region using two radically different storage/compute designs:

```text
GENERAL PURPOSE (Remote Storage Architecture)      BUSINESS CRITICAL (Always On AG — 4 Replicas!)
┌───────────────────────────────────────────┐      ┌────────────────────────────────────────────┐
│  Stateless SQL Compute Node (Primary)     │      │  Primary Replica (Local SSD)               │
│  [If host crashes → Azure boots standby   │      │    ├── Sync Commit ──► Secondary 1 (AZ 2)  │
│   compute & attaches remote storage]      │      │    ├── Sync Commit ──► Secondary 2 (AZ 3)  │
└─────────────────────┬─────────────────────┘      │    └── Sync Commit ──► Read-Scale Replica  │
                      ▼                            │                        (Free ReadOnly!)    │
     Azure Premium Storage (3x LRS or ZRS)         │  [Failover < 5 sec, ZERO data loss!]       │
└───────────────────────────────────────────┘      └────────────────────────────────────────────┘
```

| Service Tier | Intra-Region HA Mechanism | Local Read-Scale Replica? | Zone Redundant SLA | Max DB Size |
| :--- | :--- | :---: | :---: | :---: |
| **General Purpose** | Stateless compute + remote Azure Storage (failover ~30s–2m) | ❌ No | `99.995%` | 4 TB |
| **Business Critical** | 4-node Always On Availability Group on local SSDs (instant sync failover!) | ✅ **1 Free Read-Only** (`ApplicationIntent=ReadOnly`) | **`99.995%`** | 4 TB |
| **Hyperscale** | Distributed Page Servers + Log Service + up to 4 HA + 30 named read replicas | ✅ **Up to 30+ Replicas** | **`99.995%`** | **100 TB** |

---

## 🌍 2. Active Geo-Replication vs. Failover Groups (Cross-Region DR)

```text
                           [ Failover Group DNS Listener Endpoints ]
                  RW: fg-prod.database.windows.net      RO: fg-prod.secondary.database.windows.net
                                     │                                     │
                                     ▼                                     ▼
               Primary Logical Server (East US) ─── Async Replication ───► Secondary Server (West US)
                ├── DB-Orders (Read/Write)                                  ├── DB-Orders (Read-Only)
                └── DB-Users  (Read/Write)                                  └── DB-Users  (Read-Only)
```

### 📊 Master Comparison Matrix:

| Feature | Active Geo-Replication | Failover Groups (Auto-Failover) |
| :--- | :--- | :--- |
| **Scope** | Individual **Database** level | **Multiple Databases** grouped together (keeps microservices in sync!) |
| **Number of Secondaries** | Up to **4 readable secondaries** in **any** Azure region | **1 secondary** logical server in another region |
| **Failover Mechanism** | **Manual only** (App/Admin triggers failover) | **Automatic** (Azure health-managed) OR **Manual** (Planned / Forced) |
| **Connection Endpoint** | Separate connection string per server (app must reconfigure!) | **Single Stable DNS Listener Endpoints** (`<fg>.database.windows.net` & `<fg>.secondary.database.windows.net`) — **ZERO app code/config changes on failover!** |
| **Azure SQL Managed Instance?** | ❌ Not supported | ✅ **Fully supported!** |
| **RPO & RTO** | RPO < 5 seconds, RTO < 30 minutes | **RPO < 5 seconds (auto), RTO < 60 seconds** |

### ⚠️ Planned vs. Forced Failover & Grace Period
- **Planned Failover (`az sql failover-group set-primary`):** Synchronizes final transaction log tail before switching roles → **ZERO data loss (`RPO = 0`)**. Ideal for scheduled DR drills!
- **Forced / Automatic Failover (`--allow-data-loss`):** Triggered during an unplanned regional catastrophe when primary is unreachable. Controlled by **`GracePeriodWithDataLossHours` (default 1 hour, min 1 hour)** — Azure waits this grace period before executing automatic failover with potential ~5 sec async log loss so brief network blips never cause split-brain failovers!

---

## 💾 3. Automated Backups: Short-Term PITR & Long-Term Retention (LTR)

Azure SQL automatically performs **Full weekly**, **Differential every 12–24 hours**, and **Transaction Log backups every 5–10 minutes** onto RA-GRS / ZRS / LRS Blob Storage (selectable per database!):
- **Short-Term Retention (PITR):** 1 to **35 days** Point-in-Time Restore down to the exact second (even restores a dropped database onto the same logical server!).
- **Geo-Restore:** Restores from the last RA-GRS geo-replicated backup into any region if no Failover Group exists (**RPO ≤ 1 hr**, **RTO ≤ 12 hrs** — cheapest DR option!).
- **Long-Term Retention (LTR):** Archives weekly, monthly, and yearly full backups in Blob Storage for up to **10 years** for HIPAA/FINRA/SOX regulatory compliance.

```bash
# 1. Create a Failover Group with Automatic Failover (1-hour grace period)
az sql failover-group create \
  --name fg-contoso-prod \
  --resource-group contoso-rg \
  --server contoso-sql-eastus \
  --partner-server contoso-sql-westus \
  --partner-resource-group contoso-dr-rg \
  --failover-policy Automatic \
  --grace-period 1 \
  --add-db contoso-db

# 2. Trigger a Zero-Data-Loss Planned DR Drill Failover to Secondary!
az sql failover-group set-primary \
  --name fg-contoso-prod \
  --resource-group contoso-dr-rg \
  --server contoso-sql-westus

# 3. Configure 10-Year Long-Term Retention (LTR) Policy
az sql db ltr-policy set \
  --resource-group contoso-rg \
  --server contoso-sql-eastus \
  --database contoso-db \
  --weekly-retention P4W \
  --monthly-retention P12M \
  --yearly-retention P10Y \
  --week-of-year 1
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Azure SQL Database Single Elastic Pool Managed Instance](./01-Azure-SQL-Database-Single-Elastic-Pool-Managed-Instance.md) | [Index](../../../README.md) | [03 - Azure Cosmos DB Multi Model NoSQL Architecture →](./03-Azure-Cosmos-DB-Multi-Model-NoSQL-Architecture.md) |
