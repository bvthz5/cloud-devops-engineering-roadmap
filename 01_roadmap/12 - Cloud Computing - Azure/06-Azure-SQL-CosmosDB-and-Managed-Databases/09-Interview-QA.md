# 09 - Interview Q&A: Azure SQL, Cosmos DB, PostgreSQL & Redis

> **Focus:** Senior Cloud & Database Reliability Engineering (DBRE) interview questions covering Azure SQL deployment models, Active Geo-Replication vs. Failover Groups, Cosmos DB 5 Consistency Levels & Partition Keys, Request Units (RUs), PostgreSQL Flexible Server HA, and Redis Caching Patterns.

---

### Q1. Compare Azure SQL Single Database, Elastic Pool, Managed Instance, and SQL Server on Azure VM. When do you choose each?
**Answer:**
| Model | Type | Best Use Case & Key Feature |
| :--- | :--- | :--- |
| **SQL Single Database** | PaaS | Modern greenfield cloud apps; isolated compute/storage; supports **Serverless** (auto-pause) & **Hyperscale** (100 TB). |
| **SQL Elastic Pool** | PaaS | **Multi-tenant SaaS** with dozens/hundreds of isolated databases sharing pooled compute for spiky, unpredictable workloads. |
| **SQL Managed Instance (MI)** | PaaS | **Lift-and-shift enterprise migrations** requiring near-100% SQL Server engine parity: **SQL Server Agent, Cross-DB Queries, CLR, Service Broker, native VNet injection**. |
| **SQL Server on Azure VM** | IaaS | Legacy apps requiring direct OS-level access, custom third-party OS agents, SSRS/SSAS, or exact older SQL Server versions. |

---

### Q2. Compare Azure SQL **Active Geo-Replication** vs. **Failover Groups**. Why do production apps prefer Failover Groups?
**Answer:**
- **Active Geo-Replication:** Configured **per database**, supports up to **4 readable secondaries** in any region, requires **manual failover**, and each server has a **separate connection string** (app must be reconfigured on DR!).
- **Failover Groups:** Groups **multiple databases** together with 1 secondary server, supports **Automatic Failover** (RTO < 60s, RPO < 5s), and provides **two stable DNS Listener Endpoints** (`<fg>.database.windows.net` for Read/Write and `<fg>.secondary.database.windows.net` for Read-Only) — meaning applications survive a full regional failover with **ZERO connection string changes**!

---

### Q3. Name all 5 Azure Cosmos DB Consistency Levels from Strongest to Weakest and explain the real-world trade-offs.
**Answer:**
1. **Strong:** Linearizability — reads ALWAYS return the latest committed write globally. Highest latency, **2x read RU cost**, **CANNOT use Multi-Region Writes**! Use for bank account ledger balances.
2. **Bounded Staleness:** Reads lag writes by at most $K$ versions or $T$ seconds (global order preserved). Great for global stock tickers / leaderboards.
3. **Session *(Default — 80%+ of workloads)*:** Guarantees **Read-Your-Own-Writes** & monotonic reads/writes within a client session token at low latency and half the RU cost of Strong. Ideal for e-commerce carts & user profiles.
4. **Consistent Prefix:** Reads never see out-of-order writes (if `A, B, C` were written, readers may see `A` or `A, B`, never `A, C`). Ideal for social media comments / sports scores.
5. **Eventual:** Weakest ordering, lowest latency, lowest RU cost — replicas eventually converge. Ideal for non-critical counters (likes, page views, IoT telemetry).

---

### Q4. What is a Cosmos DB Request Unit (RU), and what makes a GOOD vs. BAD Partition Key?
**Answer:**
- **Request Unit (RU):** Normalized currency blending CPU, IOPS, and memory needed for a database operation (**1 RU = point read of a 1 KB JSON item by `id` + `partitionKey`**; writes cost ~5–10 RUs; cross-partition queries can cost hundreds of RUs!).
- **Good Partition Key:** High cardinality (thousands/millions of unique values), evenly spreads storage AND request volume across partitions, and frequently appears in your `WHERE` clauses (e.g., `/userId`, `/tenantId`, or **Hierarchical Partition Key `[/tenantId, /userId]`**).
- **Bad Partition Key:** Low cardinality (`/country`, `/status`, `/isActive`) or monotonically increasing timestamps (`/createdDate`) — concentrates 100% of writes onto a single physical partition (**Hot Partition → `HTTP 429` throttling**) and hits the **20 GB single logical partition cap**!

---

### Q5. How does Azure SQL **Business Critical** achieve instant intra-region failover compared to **General Purpose**?
**Answer:**
- **General Purpose** decouples stateless SQL compute from remote Azure Premium Storage. On a host failure, Azure spins up a standby compute node and re-attaches the remote storage files (~30 sec–2 min failover).
- **Business Critical** runs a **4-node Always On Availability Group** with ultra-fast **local NVMe SSDs** on every replica, synchronously replicating transactions across replicas (and across Availability Zones when Zone-Redundant!). On failure, traffic switches to an already-warm synchronized secondary in **< 5 seconds with zero data loss**, AND includes **1 free Read-Only replica** (`ApplicationIntent=ReadOnly`) to offload reporting queries!

---

### Q6. What are the advantages of **Azure Database for PostgreSQL Flexible Server** over legacy Single Server?
**Answer:**
1. **Zone-Redundant High Availability** (synchronous standby in a second AZ with automatic failover).
2. **Stop/Start capability** (pause Dev/Test databases for up to 30 days to slash compute bills!).
3. **Built-in PgBouncer** connection pooling (port `6432`) for high-concurrency microservice architectures.
4. **Burstable (`B`-series) SKU** + custom maintenance windows + native VNet Integration / Private Endpoint + Microsoft Entra ID passwordless authentication.

---

### Q7. Why should you NEVER check "Allow Azure services and resources to access this server" on a Production Azure SQL Server firewall?
**Answer:**
Enabling that toggle adds an internal firewall rule (`0.0.0.0` to `0.0.0.0`) that allows traffic from **ANY Azure datacenter IP across ALL Azure customers and tenants** — not just your own subscription! An attacker spinning up a free VM in another tenant can hit your SQL login endpoint directly. In production, always set **Public Network Access = Disabled** and connect strictly via **Azure Private Endpoints**!

---

### Q8. Explain the difference between Azure SQL DTU vs. vCore purchasing models.
**Answer:**
- **DTU (Database Transaction Unit — Legacy):** Bundled opaque measure blending CPU, memory, and I/O together (Basic, Standard, Premium). Simple for tiny apps, **no Azure Hybrid Benefit**, limited transparency.
- **vCore (Modern Standard):** Transparent independent scaling of **vCPUs, RAM, and Storage**, supports **General Purpose, Business Critical, Hyperscale, and Serverless**, AND unlocks **Azure Hybrid Benefit** (saving up to 55% with existing SQL Server licenses) + Reserved Capacity!

---

### Q9. How does Azure Cache for Redis ensure High Availability and prevent data loss if a cache node restarts?
**Answer:**
- **Standard / Premium / Enterprise Tiers** automatically provision a **Primary + Replica pair** (and **Zone Redundancy** across 2–3 Availability Zones on Premium/Enterprise) with automatic leader election and failover.
- **Persistence (Premium / Enterprise):** Supports **RDB snapshots** (periodic point-in-time dumps to Azure Storage) and **AOF (Append-Only File)** (logs every write command for near-zero cache warm-up loss after catastrophic restarts).
- **Clustering (Premium / Enterprise):** Shards dataset across up to 10+ shards for multi-TB in-memory throughput.

---

### Q10. How can an application authenticate to Azure SQL Database or PostgreSQL Flexible Server with ZERO stored database passwords?
**Answer:**
Enable **Microsoft Entra ID-only Authentication** on the database server, attach a **Managed Identity** (or AKS Workload Identity) to the application compute, create a contained database user mapped to that Entra identity (`CREATE USER [uami-app] FROM EXTERNAL PROVIDER; ALTER ROLE db_datareader ADD MEMBER [uami-app];`), and configure the database driver with `Authentication=Active Directory Managed Identity` (SQL) or pass the Entra OAuth JWT token as the Postgres password!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
