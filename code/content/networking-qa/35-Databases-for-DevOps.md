# Chapter 35 — Databases for DevOps

---

## ⚡ Chapter 35: Core Questions & Answers

### Q1. What are database fundamentals for DevOps engineers?

**Difficulty:** Beginner | **Answer:** While developers design queries and schemas, **DevOps/SRE engineers** own **database availability, durability, security, backups, scaling, and observability**—ensuring stateful data survives hardware failures, traffic spikes, and human error without data loss.

- **Core Concepts Every DevOps Engineer Must Know:**
  1. **Stateful vs Stateless:** Application containers can be killed and replaced freely; databases persist state on durable block storage (EBS/NVMe/RAID) and require careful failover, locking, and backup procedures.
  2. **ACID Guarantees (Relational DBs):** **A**tomicity (all-or-nothing), **C**onsistency (valid constraints), **I**solation (concurrent transactions don't corrupt each other), **D**urability (committed writes survive crashes via write-ahead logs).
  3. **RPO & RTO:**
     - **RPO (Recovery Point Objective):** Maximum acceptable data loss window (e.g., <5 seconds with PITR/sync replication).
     - **RTO (Recovery Time Objective):** Maximum acceptable downtime during restore/failover (e.g., <2 minutes).

---

### Q2. How do SQL (relational) and NoSQL databases compare?

**Difficulty:** Beginner | **Answer:** **SQL (Relational)** databases store structured data in normalized tables with enforced schemas, joins, and strong **ACID** transactions, whereas **NoSQL** databases trade strict schemas or cross-row joins for horizontal sharding, flexible data models, and specialized access patterns (key-value, document, wide-column, graph).

| Dimension | SQL (PostgreSQL, MySQL) | NoSQL (MongoDB, Redis, DynamoDB, Cassandra) |
| :--- | :--- | :--- |
| **Data Model** | Tables, rows, fixed columns, foreign keys | Documents (JSON), Key-Value, Wide-Column, or Graph |
| **Schema** | Strict schema-on-write | Flexible / schema-less (validated in app) |
| **Transactions** | Full multi-row/multi-table ACID | Often single-document/item atomic (eventual consistency in distributed clusters) |
| **Scaling Pattern** | Vertical + Read Replicas (sharding is complex) | Built-in horizontal partitioning / sharding |
| **Best Use Cases** | Financial ledgers, orders, auth, relational SaaS | Caches/sessions (Redis), catalogs (Mongo), massive IoT telemetry (Cassandra) |

---

### Q3. How do MySQL (InnoDB) and PostgreSQL architectures compare?

**Difficulty:** Intermediate | **Answer:** **MySQL (with InnoDB)** and **PostgreSQL** are the two dominant open-source relational databases. **MySQL** uses a multi-threaded single-process architecture with pluggable storage engines (`InnoDB`), whereas **PostgreSQL** uses a process-per-connection architecture with deep SQL standard compliance, rich data types (`JSONB`, arrays, `PostGIS`), and transactional DDL.

| Feature | MySQL 8 (InnoDB) | PostgreSQL |
| :--- | :--- | :--- |
| **Concurrency Model** | Single daemon (`mysqld`), thread-per-connection | Multi-process (`postmaster` + backend process per connection) |
| **MVCC Implementation** | Undo logs + clustered primary-key B-tree (`InnoDB`) | Tuple versioning inside heap pages (requires `autovacuum`) |
| **Connection Cost** | Relatively lightweight threads | Higher per-connection RAM (~5–10 MB); strongly benefits from `PgBouncer` |
| **DDL & Extensions** | Implicit commit on most DDL | Transactional DDL (rollback `ALTER TABLE`!), `JSONB`, `pgvector`, `PostGIS` |
| **Replication Logs** | Binary Log (`binlog`) — statement/row-based | Write-Ahead Log (`WAL`) — physical block & logical replication |

---

### Q4. How do you install, harden, and configure a production database server?

**Difficulty:** Intermediate | **Answer:** Securing a production database starts with **network isolation** (never expose `3306` or `5432` to `0.0.0.0/0`), **mandatory TLS encryption**, **strong authentication**, and **OS/memory tuning** tailored to database workloads.

- **Production Hardening & Configuration Checklist:**
  1. **Network & Firewall Isolation:** Bind to private IP/localhost (`bind-address` / `listen_addresses`), place in private VPC subnets, and restrict security groups strictly to app servers/bastions.
  2. **Encryption in Transit & at Rest:** Require TLS (`require_secure_transport=ON` in MySQL, `hostssl` in `pg_hba.conf`) and enable KMS-encrypted volumes + encrypted backups.
  3. **Remove Defaults & Harden Auth:** Run `mysql_secure_installation` (remove anonymous users/test DB), disable remote `root`/`postgres` login, and use `scram-sha-256` (Postgres) or `caching_sha2_password` (MySQL).
  4. **Memory & Storage Tuning:** Allocate ~25% RAM to `shared_buffers` (Postgres) or ~60–75% RAM to `innodb_buffer_pool_size` (dedicated MySQL), mount data on dedicated SSD/NVMe with `noatime`, and avoid swap thrashing.

---

### Q5. How do database users, roles, and least-privilege permissions work?

**Difficulty:** Beginner | **Answer:** Database access must follow the **Principle of Least Privilege**: never run application backends as the superuser (`root` / `postgres`). Instead, create separate **roles/users** for migrations, app runtime, read-only analytics, and backups—scoped to specific databases, schemas, and operations.

- **Standard Role Separation Pattern:**
  - **Admin / Migration User:** Used *only* by CI/CD migration pipelines (`CREATE`, `ALTER`, `DROP`).
  - **Application Runtime User:** Granted only `SELECT`, `INSERT`, `UPDATE`, `DELETE` on application tables (cannot drop tables or read system catalogs).
  - **Read-Only / BI User:** Granted `SELECT` only, routed to a **read replica** so heavy analytical queries never slow production writes.

```sql
-- PostgreSQL least-privilege application user example
CREATE ROLE app_user WITH LOGIN PASSWORD 'strong-secret-from-vault';
GRANT CONNECT ON DATABASE orders_db TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;
```

---

### Q6. How do logical and physical database backups (`mysqldump`, `pg_dump`, WAL/binlog) work?

**Difficulty:** Intermediate | **Answer:** **Logical backups** (`pg_dump`, `mysqldump`) export SQL/logical data portable across versions and OS architectures, whereas **physical backups** (`pg_basebackup`, Percona XtraBackup, EBS snapshots) copy raw binary data files for much faster backup and restore of large databases—paired with **WAL/binlog archiving** for continuous durability.

| Dimension | Logical Backup (`pg_dump`, `mysqldump`) | Physical Backup (`pg_basebackup`, Snapshots) |
| :--- | :--- | :--- |
| **Output** | SQL statements or custom archive (`-Fc`) | Raw data directory blocks / volume snapshots |
| **Speed (Large DBs >100 GB)** | Slow backup and **very slow restore** (replays SQL + rebuilds indexes) | **Fast** (block-level copy / incremental snapshots) |
| **Portability** | High (works across major versions & cloud engines) | Low (must match exact major DB version & architecture) |
| **Consistency Flag** | `pg_dump` (MVCC snapshot) / `mysqldump --single-transaction` | Coordinated checkpoint + archived WAL / binlogs |

```bash
# Consistent logical backups
pg_dump -Fc -h 127.0.0.1 -U backup_user orders_db > orders_$(date +%F).dump
mysqldump --single-transaction --routines --triggers orders_db | gzip > orders_$(date +%F).sql.gz
```

---

### Q7. How do database restoration and Point-in-Time Recovery (PITR) work?

**Difficulty:** Intermediate | **Answer:** **Point-in-Time Recovery (PITR)** lets you restore a database to **any exact second in the past** (for example, 10 seconds before an accidental `DELETE FROM users;` without a `WHERE` clause) by combining a **physical base backup** with continuously archived **Write-Ahead Logs (WAL)** or **MySQL binary logs**.

```text
[ Base Backup (02:00) ] ──► + [ WAL / Binlog Segments (02:00 → 14:22:50) ] ──► Clean DB @ 14:22:50
                                       (Stops right before bad DROP @ 14:23:00!)
```

- **How PITR Works Step-by-Step:**
  1. **Continuous Archiving (Before Incident):** Base backups run nightly (`pg_basebackup` / snapshot), while `archive_command` (or `pgBackRest` / `WAL-G` / AWS RDS) ships every completed WAL/binlog segment to durable object storage (S3/GCS).
  2. **Restore Base Backup:** Provision a clean instance and restore the most recent base backup prior to the incident timestamp.
  3. **Replay Logs to Target Time:** Configure `recovery_target_time = '2026-12-13 14:22:50 UTC'` (PostgreSQL) or replay with `mysqlbinlog --stop-datetime=...` until right before the bad transaction, then promote the instance.
- **Golden Rule:** Always restore to a **new/staging instance** first to verify data before swapping production traffic.

---

### Q8. How does database replication (primary-replica, synchronous vs asynchronous) work?

**Difficulty:** Intermediate | **Answer:** **Database replication** continuously streams changes from a **Primary** (read/write) node to one or more **Replicas** (read-only) to provide **high availability (failover)** and **read scaling**.

- **Synchronous vs Asynchronous Replication:**
  - **Asynchronous (Default in RDS/PostgreSQL/MySQL):** Primary commits locally and returns success to the client immediately, streaming WAL/binlogs to replicas in the background. *Pros:* Lowest write latency, survives slow/down replicas. *Cons:* Recent commits can be lost if the primary crashes (**RPO > 0**), and replicas experience **replication lag**.
  - **Synchronous:** Primary waits for at least one replica to flush the transaction log before acknowledging the commit. *Pros:* **Zero data loss (RPO = 0)** on primary failure. *Cons:* Higher write latency (round-trip to replica) and availability risk if no standby acknowledges.
- **Common Topologies:** Primary → Read Replicas (offload reporting/read traffic) and Multi-AZ Primary + Standby (automated health check + DNS/VIP failover).

---

### Q9. Why is connection pooling (`PgBouncer`, `RDS Proxy`) essential at scale?

**Difficulty:** Intermediate | **Answer:** Opening a database connection consumes significant **CPU (TCP+TLS handshake)** and **RAM** on the database server, and serverless/microservice fleets (Lambda, Kubernetes pods) can easily open thousands of mostly idle connections—exhausting `max_connections`. A **connection pooler** (`PgBouncer`, `ProxySQL`, `AWS RDS Proxy`) multiplexes thousands of short-lived client connections onto a small pool of persistent backend DB connections.

```text
[ 500 App Pods / Lambdas ] ──(500 client conns)──► [ PgBouncer / RDS Proxy ] ──(25 DB conns)──► [ PostgreSQL ]
```

- **Pooling Modes (e.g., `PgBouncer`):**
  - **Session Pooling:** Server connection held for the entire client session (safest compatibility, least multiplexing).
  - **Transaction Pooling (Recommended):** Server connection is assigned **only for the duration of a transaction**, then immediately returned to the pool for other clients—dramatically reducing DB memory and CPU contention.
  - **Statement Pooling:** Returned after each single query (no multi-statement transactions).

---

### Q10. How do you monitor database health and performance (slow queries, locks, connections, replication lag)?

**Difficulty:** Intermediate | **Answer:** Effective database observability tracks **throughput, latency, saturation, locks, and replication health** using built-in telemetry (`pg_stat_statements`, `performance_schema`), exporters (`postgres_exporter`, `mysqld_exporter`), and alerts before users see `504` timeouts.

- **The 5 Key Signals to Monitor & Alert On:**
  1. **Slow Queries (`pg_stat_statements` / MySQL Slow Query Log):** Identify top queries by total execution time and missing indexes using `EXPLAIN (ANALYZE, BUFFERS)`.
  2. **Lock Contention & Long Transactions:** Watch `pg_stat_activity` (`wait_event_type = 'Lock'`) and `idle in transaction` sessions—long-running transactions block `VACUUM` and queue writes.
  3. **Connection Saturation:** Alert when `active_connections / max_connections > 80%`.
  4. **Replication Lag:** Measure byte/second lag on replicas (`pg_stat_replication`, `Seconds_Behind_Master`). High lag causes stale reads and bloats WAL disk usage.
  5. **Resource & Maintenance Health:** Disk space (WAL growth can fill 100% disk and crash the DB!), IOPS/CPU saturation, cache hit ratio (`>99%` ideal for OLTP), and PostgreSQL **transaction ID wraparound / dead tuples**.

```sql
-- Find active queries running longer than 5 seconds in PostgreSQL
SELECT pid, now() - query_start AS duration, state, wait_event_type, left(query, 100)
FROM pg_stat_activity
WHERE state != 'idle' AND (now() - query_start) > interval '5 seconds'
ORDER BY duration DESC;
```