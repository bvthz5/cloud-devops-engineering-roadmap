# 12 - Quick Revision: Azure Managed Databases Cheat Sheet

> **Focus:** High-density exam & interview recall for Azure SQL Database, Failover Groups, Cosmos DB Consistency & Partitioning, PostgreSQL Flexible Server, and Azure Cache for Redis.

---

## 🗄️ 1. Azure SQL Decision Matrix & HA/DR

| Need | Exact Azure SQL Choice | Key Details |
| :--- | :--- | :--- |
| Greenfield cloud relational app | **SQL Single DB (vCore)** | General Purpose, Business Critical (4-node AG + 1 free RO replica), **Hyperscale (100 TB)**, **Serverless** (auto-pause!) |
| Multi-tenant SaaS (spiky DBs) | **SQL Elastic Pool** | Isolated DB per tenant sharing pooled compute |
| Lift-and-shift (SQL Agent, Cross-DB) | **SQL Managed Instance (MI)** | Near-100% engine parity, native VNet injection |
| OS-level / SSRS / legacy control | **SQL Server on Azure VM** | IaaS (use Azure Hybrid Benefit + `ReadOnly` Data / `None` Log caching!) |
| Manual DR / up to 4 RO regions | **Active Geo-Replication** | Per-DB, separate connection strings, manual failover |
| **Auto DR + Zero App Config Change** | **Failover Groups** | Multi-DB, **Automatic failover (RTO < 60s, RPO < 5s)**, stable DNS `<fg>.database.windows.net` |
| Backups | **PITR (1–35 days) + LTR (up to 10 yrs)** | Full weekly, Diff 12–24h, Tx Logs every 5–10m |

---

## 🌌 2. Azure Cosmos DB Core Numbers & 5 Consistency Levels

- **SLA:** **`99.999%`** Read & Write availability with Multi-Region Writes (**< 10 ms p99**!).
- **Multi-Model APIs:** **NoSQL (Default)**, MongoDB, Cassandra, Gremlin (Graph), Table, PostgreSQL (Citus).
- **1 RU (Request Unit):** Point read of a **1 KB** JSON item by `id` + `partitionKey`.
- **Single Logical Partition Cap:** **`20 GB`** (use **Hierarchical Partition Keys** like `[/tenantId, /userId]` to beat 20 GB & avoid hot partitions!).
- **HTTP `429 RequestRateTooLarge`:** Exceeded RU/s OR **Hot Partition** skew!

### 5 Consistency Levels (Strongest → Weakest)
```text
Strong  ──►  Bounded Staleness  ──►  Session (Default!)  ──►  Consistent Prefix  ──►  Eventual
(2x RU,      (Lags by K ops          (Read-Your-Own-Writes    (Never out of order;    (Fastest/Cheapest;
NO multi-     or T seconds)           per client session!)     no gaps!)               eventual sync)
region write!)
```

---

## 🐘 3. PostgreSQL Flexible Server & ⚡ Azure Cache for Redis

### PostgreSQL / MySQL Flexible Server
- **HA:** **Zone-Redundant HA** (`99.99%` SLA, synchronous standby across AZs) + **Same-Zone HA**.
- **Built-in PgBouncer:** Toggle ON → connect on **Port `6432`** (prevents microservice `max_connections` exhaustion!).
- **Cost Saver:** **Stop/Start** Flexible Server in Dev/Test for up to 30 days + **Burstable (`B`-series)** SKU.
- **Security:** **Private Access (VNet Integration)** or **Private Endpoint** + **Microsoft Entra ID** passwordless auth.

### Azure Cache for Redis
- **Ports:** **TLS Port `6380`** ONLY (disable non-TLS `6379`!).
- **Tiers:** **Basic** (single node, dev only, no SLA) | **Standard** (Primary + Replica HA, 99.9%) | **Premium / Enterprise** (Zone Redundancy, VNet/Private Link, Clustering, **RDB/AOF Persistence**, Active Geo-Replication!).
- **Pattern:** **Cache-Aside** (check Redis → miss hits DB → `SETEX` with jittered TTL → invalidate on write).
- **Production Trap:** **NEVER run `KEYS *`** (blocks single-threaded Redis!) — always use **`SCAN`**!

---

## 💻 4. Essential Database CLI One-Liners

```bash
# Planned zero-data-loss Azure SQL Failover Group switchover
az sql failover-group set-primary -n <FG> -g <DR_RG> --server <SECONDARY_SQL>

# Pause a Dev/Test PostgreSQL Flexible Server to halt compute billing
az postgres flexible-server stop -g <RG> -n <PG_SERVER>

# Create Cosmos DB container with partition key & TTL
az cosmosdb sql container create -a <ACCT> -g <RG> -d <DB> -n <CONT> -p "/userId" --ttl 2592000

# Force minimum TLS 1.2 on Azure Cache for Redis
az redis update -g <RG> -n <REDIS> --set minimumTlsVersion=1.2 enableNonSslPort=false
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (07-Azure-Kubernetes-Service-AKS) →](../07-Azure-Kubernetes-Service-AKS/01-AKS-Architecture-Managed-Control-Plane-and-Node-Pools.md) |
