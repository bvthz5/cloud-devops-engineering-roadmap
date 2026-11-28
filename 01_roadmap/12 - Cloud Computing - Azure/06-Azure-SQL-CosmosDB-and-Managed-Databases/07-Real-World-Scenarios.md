# 07 - Real-World Scenarios: Multi-Region Global Databases, SaaS Multi-Tenancy & Caching

> **Focus:** Designing real-world Azure Database architectures covering Multi-Region Active-Active Cosmos DB, Multi-Tenant SaaS SQL Elastic Pools, Private VNet PostgreSQL Flexible Server HA, and Cache-Aside + Write-Through Azure Cache for Redis.

---

## 🌍 Scenario 1: Global E-Commerce Product Catalog & Shopping Cart (Multi-Region Cosmos DB)

### Problem Statement
A global retail platform serves shoppers in North America, Europe, and Japan. They demand:
- **< 10 ms p99 read AND write latency** in all 3 continents simultaneously.
- A user adding an item to their cart must immediately see it on the next page reload, while global catalog inventory updates can propagate within a second.
- Seamless survival if an entire Azure region goes dark (`99.999%` availability SLA!).

### Production Architecture Solution

```text
  [US Shoppers] ──► East US (Write/Read)  ◄═══ Multi-Region Writes ═══► West Europe (Write/Read) ◄── [EU Shoppers]
                                          ▲
                                          └─── Multi-Region Writes ───► Japan East (Write/Read) ◄── [APAC Shoppers]

  • Azure Cosmos DB for NoSQL (Multi-Region Writes Enabled → 99.999% R/W SLA!)
  • Consistency Level: Session Consistency (Default — guarantees Read-Your-Own-Writes per user!)
  • Partition Key: Hierarchical Partition Key [/tenantId, /userId] (Eliminates 20 GB limit & hot partitions!)
  • Conflict Resolution: Last-Writer-Wins (LWW) on timestamp or Custom Stored Procedure for cart merge
```

### Why Every Decision Matters
1. **Why Session Consistency (Not Strong)?** **Strong Consistency** is physically impossible with Multi-Region Writes and doubles read RU cost + adds cross-ocean synchronous latency! **Session Consistency** gives every shopper strict read-your-own-writes locally in < 10 ms at half the RU cost!
2. **Hierarchical Partition Keys (HPK):** Partitioning carts by `[/tenantId, /userId]` prevents hot partitions and overcomes the 20 GB single logical partition cap while keeping single-user cart queries single-partition (1 RU point reads!).
3. **Autoscale Provisioned Throughput:** Configured from `400 → 4,000 RU/s` (scales instantaneously between 10% and 100% of max RU/s during flash sales without HTTP `429` throttling!).

---

## 🏢 Scenario 2: Multi-Tenant B2B SaaS Platform (Azure SQL Elastic Pools vs. Hyperscale)

### Problem Statement
A SaaS HR software vendor hosts **120 isolated customer databases** (regulatory requirement: strict database-per-tenant data isolation). Each customer's usage is spiky (heavy on Monday mornings and payroll Fridays, 5% CPU the rest of the week). Provisioning 120 standalone vCore databases wastes **\$22,000/month** on idle compute!

### Production Solution: **Azure SQL Elastic Pool (vCore General Purpose, Zone-Redundant)**
- Place all 120 databases inside an **Azure SQL Elastic Pool** sharing a unified pool of e.g. `16 vCores` (with per-database `min = 0 vCore` and `max = 4 vCore` burst caps so no single noisy-neighbor customer starves the other 119!).
- **Cost Reduction:** Cuts monthly SQL spend by **~65–75%** while maintaining strict tenant-level database isolation, Transparent Data Encryption (TDE), and individual database PITR backups!
- **When a Tenant Outgrows the Pool:** Seamlessly move that single enterprise whale out of the Elastic Pool into its own dedicated **Azure SQL Hyperscale** database (up to 100 TB, instant snapshots, multiple read replicas) with zero app redesign.

---

## 🐘 Scenario 3: Mission-Critical Open-Source ERP on PostgreSQL Flexible Server

### Problem Statement
A FinTech startup migrates an on-premises PostgreSQL 16 cluster to Azure, requiring:
- Zero public internet exposure (strictly private VNet).
- Automatic zero-data-loss failover across Availability Zones.
- Passwordless authentication from AKS pods (no static `PGPASSWORD` in K8s secrets!).
- High connection concurrency from 80 microservices (5,000+ client connections).

### Production Architecture Design
- **Deployment:** **Azure Database for PostgreSQL Flexible Server** (Memory Optimized `Standard_E4ds_v5`) with **Private Access (VNet Integration)** or **Private Endpoint** + Private DNS (`*.postgres.database.azure.com`).
- **High Availability:** **Zone-Redundant HA** — maintains a synchronous hot standby in a second Availability Zone with automatic failover (~60–120s, **99.99% SLA**).
- **Connection Pooling:** Enable **Built-in PgBouncer** (`port 6432`, transaction pooling mode) directly on Flexible Server — multiplexes 5,000 microservice connections cleanly onto ~200 backend Postgres processes without OOM!
- **Identity:** Enable **Microsoft Entra ID Authentication** so AKS pods authenticate using **Workload Identity** short-lived OAuth tokens instead of static database passwords!

---

## ⚡ Scenario 4: Eliminating Database CPU Spikes with Azure Cache for Redis (Cache-Aside Pattern)

### Problem Statement
An e-commerce API hits **98% CPU** on Azure SQL during peak promotions because 90% of queries fetch identical product details and pricing rules repeatedly.

### Production Caching Architecture (Cache-Aside + Stampede Protection)
1. **Tier Selection:** Deploy **Azure Cache for Redis Enterprise (or Premium with Zone Redundancy + VNet Private Endpoint + RDB/AOF persistence)** — TLS 1.2 enforced on **Port `6380`** (non-TLS port `6379` disabled!).
2. **Application Flow:**
   - API checks Redis (`GET product:9021`) → **Cache Hit** returns in **< 1 ms** (never touches Azure SQL!).
   - **Cache Miss:** API queries Azure SQL → writes JSON into Redis with a randomized jitter TTL (`SETEX product:9021 300+rand(0,60) <json>`) to prevent synchronized cache stampedes!
   - On price update, application invalidates the key immediately (`DEL product:9021`).
3. **Result:** Azure SQL CPU drops from **98% → 18%**, p99 API latency falls from **420 ms → 12 ms**, and SQL compute can be scaled down by 50%!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Cache for Redis and Database Caching](./06-Azure-Cache-for-Redis-and-Database-Caching.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
