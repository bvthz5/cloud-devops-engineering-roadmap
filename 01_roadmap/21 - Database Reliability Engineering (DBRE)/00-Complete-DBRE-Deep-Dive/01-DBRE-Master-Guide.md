# 01 — Complete Database Reliability Engineering (DBRE) Deep Dive

**DBRE** applies SRE principles—automation, replication safety, zero-downtime schema changes, connection pooling, and disaster recovery—to stateful data stores.

---

## 1. PostgreSQL Internals, MVCC, Vacuum & WAL
- **WAL (Write-Ahead Logging):** Every insert/update/delete is appended sequentially to WAL segments (`pg_wal/`) *before* modifying heap data pages—guaranteeing crash durability (`ACID`) and powering streaming replication.
- **MVCC (Multi-Version Concurrency Control):** Readers never block writers and writers never block readers; PostgreSQL keeps old row tuples until **`autovacuum`** cleans dead tuples (`VACUUM`) and prevents **Transaction ID (XID) Wraparound**.
- **Indexing & Query Diagnostics:** Use `EXPLAIN (ANALYZE, BUFFERS)` to catch sequential scans on large tables, missing composite indexes, or bloat.

---

## 2. Connection Pooling (`PgBouncer` / `RDS Proxy`)
Each PostgreSQL backend process consumes **~5–10 MB RAM** and OS context-switching overhead. Opening 3,000 direct microservice connections crashes the DB!
- **`PgBouncer` (`6432`):** Sits in front of PostgreSQL (`5432`) in **`transaction` pooling mode**, multiplexing thousands of app connections onto ~50–100 real server connections.

---

## 3. Replication, Failover, PITR & Zero-Downtime Migrations
- **RPO vs RTO:**
  - **RPO (Recovery Point Objective):** Max acceptable data loss (e.g., `0` with synchronous replication; `<5s` with async WAL streaming + continuous WAL archiving to S3).
  - **RTO (Recovery Time Objective):** Max acceptable downtime to restore (`Patroni` + `etcd` achieves automatic HA failover in `~15–30s`).
- **PITR (Point-in-Time Recovery):** Base physical backup (`pg_basebackup`) + continuous WAL replay lets you restore a database to the exact second (`14:32:05 UTC`) right before an accidental `DELETE`!
- **Zero-Downtime Schema Migrations (`Flyway` / `Liquibase`):** Follow **Expand-and-Contract** (add nullable column → dual-write → backfill → switch reads → drop old column). Never run `CREATE INDEX` without `CONCURRENTLY` on hot production tables!
