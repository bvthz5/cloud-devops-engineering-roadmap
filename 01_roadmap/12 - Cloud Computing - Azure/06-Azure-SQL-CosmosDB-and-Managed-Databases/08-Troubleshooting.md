# 08 - Troubleshooting Azure SQL, Cosmos DB, PostgreSQL & Redis

> **Focus:** Diagnosing production HTTP `429 RequestRateTooLarge` throttling and hot partitions in Cosmos DB, Azure SQL DTU/CPU contention & firewall/connection errors, PostgreSQL connection exhaustion, and Redis memory eviction/timeout spikes.

---

## 🔍 Quick Database Diagnostic Triage Matrix

| Error / Symptom | Most Likely Root Cause | First Diagnostic Check |
| :--- | :--- | :--- |
| Azure SQL `Error 40615: Cannot open server` | Client IP not allowed in SQL Firewall, or missing Private DNS Zone link | Check SQL **Networking** blade + `nslookup <srv>.database.windows.net` |
| Azure SQL `Error 40501` / Slow queries / 100% DTU | Missing indexes, parameter sniffing, or hitting Data IO / Log IO / Worker limit | Query `sys.dm_db_resource_stats` + **Query Performance Insight** |
| Cosmos DB **`HTTP 429 RequestRateTooLarge`** | Exceeded provisioned RU/s OR **Hot Partition** skewing all writes onto 1 logical partition! | Check `NormalizedRUConsumption` & `PartitionKeyStatistics` in Insights |
| Cosmos DB unexpected massive bill / slow queries | **Cross-Partition fan-out queries** (missing Partition Key in `WHERE` clause) | Inspect `x-ms-request-charge` header + Query Metrics |
| PostgreSQL `FATAL: sorry, too many clients` | Microservices exhausting `max_connections` without a connection pooler | Enable **Built-in PgBouncer** (`port 6432`) + audit `pg_stat_activity` |
| Azure Cache for Redis `RedisTimeoutException` | Server CPU > 80% (`KEYS *` blocking single thread!), big values (> 1 MB), or client ThreadPool starvation | Check Redis **Server Load**, **Cache Misses**, and **Evicted Keys** metrics |

---

## 🚨 Issue 1: Cosmos DB `HTTP 429 (RequestRateTooLarge)` & Hot Partition Skew

### Symptom
Your Cosmos DB container is provisioned at **10,000 RU/s**, average overall consumption is only 25%, yet writes constantly fail with **`HTTP 429 RequestRateTooLarge`**!

### Root Cause
**Hot Partition Anti-Pattern!** Cosmos DB evenly divides provisioned RU/s across physical partitions (e.g., 5 physical partitions = 2,000 RU/s each). If you chose a bad Partition Key like `/status` (`"active"`), `/country` (`"US"`), or `/date` (`"2026-11-28"`), **100% of writes hammer 1 single physical partition** — saturating its 2,000 RU/s ceiling while the other 8,000 RU/s sit completely idle!

### Diagnosis & Fix
```kusto
// Run in Log Analytics (AzureDiagnostics for Cosmos DB) to spot Hot Partitions & expensive queries!
CDBPartitionKeyRUConsumption
| where TimeGenerated > ago(1h)
| summarize MaxRU = max(RequestCharge_d), TotalRU = sum(RequestCharge_d) by PartitionKey_s, PartitionKeyRangeId_s
| top 10 by TotalRU desc
```
- **Short-Term Relief:** Enable **Autoscale RU/s** + verify the Cosmos SDK retry policy (`MaxRetryAttemptsOnRateLimitedRequests = 9`) respects the `x-ms-retry-after-ms` header!
- **Permanent Architectural Fix:** Migrate data (via Change Feed / Data Factory) to a new container with a **high-cardinality Partition Key** (e.g., `/userId`, `/deviceId`, or **Hierarchical Partition Key `[/tenantId, /orderId]`**) that distributes reads and writes evenly across all partitions!

---

## 🚨 Issue 2: Azure SQL Database Hitting 100% CPU / Log IO & `Error 40615` Firewall Blocks

### Symptom A (Connectivity):
`Cannot open server 'contoso-sql' requested by the login. Client with IP address '203.0.113.10' is not allowed to access the server.`
**Fix:** Add the client IP (for temporary dev), OR in production disable public access and connect through a **Private Endpoint** (`privatelink.database.windows.net`). *(Caution: Checking "Allow Azure services and resources to access this server" creates a `0.0.0.0` rule allowing ANY Azure customer's VM to reach your SQL login prompt — avoid in production!)*

### Symptom B (Performance / Resource Throttling):
Queries suddenly crawl or fail with `Error 40501: The service is currently busy`.

### Diagnostic SQL Queries (Run directly inside Azure SQL!)
```sql
-- 1. Check exact bottleneck over the last hour (CPU vs. Data IO vs. Log Write IO vs. Memory!)
SELECT TOP 20
    end_time,
    avg_cpu_percent,
    avg_data_io_percent,
    avg_log_write_percent,
    avg_memory_usage_percent
FROM sys.dm_db_resource_stats
ORDER BY end_time DESC;

-- 2. Find currently blocking / long-running active queries
SELECT r.session_id, r.blocking_session_id, r.status, r.wait_type, r.cpu_time, t.text
FROM sys.dm_exec_requests r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) t
WHERE r.session_id <> @@SPID;
```
**Fixes:**
- **`avg_cpu_percent > 90%`:** Add missing indexes flagged by **Automatic Tuning / Query Store**, fix implicit conversions, or scale vCores.
- **`avg_log_write_percent > 90%`:** Batch small single-row `INSERT`s into multi-row transactions, or upgrade from General Purpose → **Business Critical** (local NVMe log write speeds!).

---

## 🚨 Issue 3: Azure SQL Serverless Unexpected Cold-Start Login Timeouts

### Symptom
The first API request of the morning against an **Azure SQL Serverless** database fails with `Database 'appdb' on server '...' is not currently available. Please retry the connection later.`

### Root Cause
Azure SQL Serverless auto-pauses compute after the configured idle delay (e.g., 60 minutes) to save compute cost. Resuming from paused state takes **~30–60 seconds**; standard app connection timeouts (15s) abort before compute wakes up!

### Fix
1. Implement **exponential retry logic** in your application connection layer (e.g., EF Core `EnableRetryOnFailure()`, Python `tenacity`), OR
2. Disable auto-pause for latency-sensitive production APIs (or switch to **Provisioned vCore**).

---

## 🚨 Issue 4: PostgreSQL Flexible Server Exhausts `max_connections`

### Symptom
Microservices fail with `FATAL: remaining connection slots are reserved for non-replication superuser connections`.

### Diagnosis & Fix
```bash
# 1. Enable built-in PgBouncer directly on PostgreSQL Flexible Server (Zero extra VMs!)
az postgres flexible-server parameter set \
  --resource-group rg-db-prod \
  --server-name pg-erp-prod \
  --name pgbouncer.enabled \
  --value true

# 2. Point application connection strings from port 5432 -> port 6432 (PgBouncer Transaction Pooling!)
```

---

## 🚨 Issue 5: Azure Cache for Redis High Latency, Timeouts & Unexpected Key Evictions

### Symptom
Applications throw `StackExchange.Redis.RedisTimeoutException` or cache hit ratio drops below 40%.

### Root Cause Checklist
1. **Blocking Commands on Single-Threaded Redis:** Someone ran **`KEYS *`** or `FLUSHALL` in production — stalling ALL other requests for seconds! Always use non-blocking **`SCAN`** instead!
2. **Memory Pressure (`used_memory > maxmemory`):** Redis starts evicting keys (default policy `volatile-lru`) or rejecting writes (`noeviction`). Monitor **`Used Memory Percentage`** and **`Evicted Keys`**.
3. **Oversized Values (> 1 MB) or Non-TLS Port 6379:** Large payloads saturate single-threaded network I/O; always connect on **TLS Port `6380`** and keep cached values compact (< 100 KB, gzip-compressed if larger).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
