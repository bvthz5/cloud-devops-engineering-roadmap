# 11 - MCQ: Azure SQL, Cosmos DB, PostgreSQL & Azure Cache for Redis

> **Focus:** AZ-104, AZ-305 & DP-300 scenario-based questions covering Azure SQL tiers & HA/DR, Cosmos DB Consistency Levels, Partition Keys & RUs, PostgreSQL Flexible Server, and Redis Caching.

---

### Question 1
An enterprise is migrating a legacy SQL Server workload to Azure PaaS that relies heavily on **SQL Server Agent jobs**, **Cross-Database Queries**, and **Service Broker**, with minimal code changes. Which Azure SQL deployment option should they choose?
- A) Azure SQL Single Database (Basic)
- B) Azure SQL Elastic Pool
- C) **Azure SQL Managed Instance (MI)**
- D) Azure Cosmos DB for NoSQL

### Question 2
A SaaS provider runs **80 isolated customer databases** whose workloads spike at different hours of the day and sit mostly idle overnight. Which Azure SQL option optimizes cost while preserving strict database-per-tenant isolation?
- A) **Azure SQL Elastic Pool**
- B) Merging all 80 customers into one table on SQL VM
- C) 80 separate Business Critical databases
- D) Azure Cache for Redis

### Question 3
Your application connects to Azure SQL Database and requires **automatic regional failover with ZERO connection string changes** during a primary region outage. Which DR feature provides a single stable Read/Write DNS listener endpoint (`<fg>.database.windows.net`)?
- A) Active Geo-Replication
- B) Geo-Restore
- C) **Azure SQL Failover Groups**
- D) Long-Term Retention (LTR)

### Question 4
Which Azure SQL service tier supports databases up to **100 TB** using a distributed storage page-server architecture and up to 30+ read-scale replicas?
- A) General Purpose (vCore)
- B) Business Critical (vCore)
- C) **Hyperscale**
- D) DTU Standard S3

### Question 5
A globally distributed shopping cart application uses **Azure Cosmos DB with Multi-Region Writes enabled**. Shoppers must immediately read their own cart updates without doubling read RU costs. Which consistency level should you configure?
- A) Strong (note: unsupported with Multi-Region Writes!)
- B) **Session** (Default — guarantees Read-Your-Own-Writes per client session at low latency & 1x RU!)
- C) Eventual
- D) Serializable

### Question 6
Your Cosmos DB container is provisioned at **10,000 RU/s**, average overall utilization is 20%, yet clients frequently receive **`HTTP 429 RequestRateTooLarge`** errors. What is the most likely root cause?
- A) Session consistency is enabled
- B) A **low-cardinality Partition Key** (e.g., `/country` or `/status`) causing a **Hot Partition** that saturates 1 single physical partition!
- C) TLS 1.2 is disabled
- D) Multi-region reads are enabled

### Question 7
What is the maximum storage size of a **single logical partition** in Azure Cosmos DB?
- A) 2 GB
- B) **20 GB**
- C) 200 GB
- D) Unlimited

### Question 8
Which Azure Cosmos DB consistency level guarantees that readers **never see out-of-order writes** (e.g., if `A, B, C` were written, readers may see `A` or `A, B`, never `A, C`), without requiring session tokens or strong linearizability?
- A) Eventual
- B) **Consistent Prefix**
- C) Strong
- D) Bounded Staleness

### Question 9
An enterprise runs 60 microservices against **Azure Database for PostgreSQL Flexible Server** and hits `FATAL: sorry, too many clients already`. What built-in Flexible Server capability resolves connection exhaustion without deploying extra VMs?
- A) Enabling Long-Term Retention
- B) Switching from General Purpose to Burstable B1ms
- C) **Enabling built-in PgBouncer** (Transaction connection pooling on Port `6432`)
- D) Disabling SSL/TLS

### Question 10
Why is enabling **"Allow Azure services and resources to access this server"** in an Azure SQL Server firewall considered a security anti-pattern in production?
- A) It disables Transparent Data Encryption (TDE)
- B) It opens the SQL firewall (`0.0.0.0`) to **ALL Azure subscriptions and tenants globally**, not just your own VNet; use **Private Endpoints** instead!
- C) It breaks Entra ID authentication
- D) It doubles vCore pricing

### Question 11
Which default port does **Azure Cache for Redis** use for encrypted TLS connections, and which Redis command should NEVER be executed in production because it blocks the single-threaded event loop?
- A) Port `6379` | `GET`
- B) **Port `6380` | `KEYS *`** (use non-blocking `SCAN` instead!)
- C) Port `1433` | `SETEX`
- D) Port `5432` | `HGETALL`

### Question 12
Which Azure SQL Database service tier natively includes **1 free local Read-Only replica** (via `ApplicationIntent=ReadOnly`) powered by a 4-node Always On Availability Group on local NVMe SSDs?
- A) Basic DTU
- B) General Purpose Serverless
- C) **Business Critical**
- D) Geo-Restore

---

<details>
<summary><strong>✅ Click to Reveal Answer Key & Explanations</strong></summary>

1. **C) Azure SQL Managed Instance (MI)** — Provides near-100% SQL Server engine compatibility (SQL Agent, cross-DB queries, Service Broker, VNet-native deployment).
2. **A) Azure SQL Elastic Pool** — Pools vCores/DTUs across dozens/hundreds of isolated tenant databases whose utilization peaks occur at different times.
3. **C) Azure SQL Failover Groups** — Exposes stable Read/Write (`<fg>.database.windows.net`) and Read-Only DNS listener endpoints with automatic failover (< 60s RTO).
4. **C) Hyperscale** — Scales up to 100 TB with decoupled Page Servers, Log Service, rapid backups/restores, and up to 30+ read replicas.
5. **B) Session** — Strong consistency cannot be used with Multi-Region Writes and costs 2x RUs; Session gives Read-Your-Own-Writes per client at optimal latency and cost.
6. **B) Low-cardinality Partition Key causing a Hot Partition** — Cosmos DB splits RU/s evenly across physical partitions; skewed writes saturate one partition's RU cap while others sit idle.
7. **B) 20 GB** — Every single logical partition key value caps at 20 GB (use **Hierarchical Partition Keys** when tenants can exceed 20 GB!).
8. **B) Consistent Prefix** — Guarantees monotonic ordering (no gaps/out-of-order writes) at low latency and cost.
9. **C) Enabling built-in PgBouncer (Port 6432)** — Multiplexes thousands of short-lived microservice connections cleanly onto a small backend pool.
10. **B) Opens the firewall to ALL Azure customers globally** — Always disable public access and use **Azure Private Endpoints** in production.
11. **B) Port `6380` | `KEYS *`** — Always disable non-TLS port `6379`, connect over TLS `6380`, and use `SCAN` instead of blocking `KEYS *`.
12. **C) Business Critical** — Uses a 4-replica Always On AG on local SSDs, enabling < 5s intra-region failover and 1 free Read-Scale secondary!

</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
