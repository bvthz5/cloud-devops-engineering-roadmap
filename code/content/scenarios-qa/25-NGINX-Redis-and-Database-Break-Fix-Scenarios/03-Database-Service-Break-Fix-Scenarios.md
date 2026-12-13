# Database Service Break-Fix Scenarios: PostgreSQL & MySQL Triage

> **Interview Focus:** Production database outage recovery covering startup failures, connection slot exhaustion, `pg_hba.conf`/socket misconfigurations, and lock/query triage.

---

## 📌 Scenario 11: PostgreSQL or MySQL Fails to Start After Config Edit or Disk Full

### 🚨 The Production Scenario
After a DBA edits `postgresql.conf` (or following a sudden VM power loss while storage was near capacity), `systemctl start postgresql` (or `mysqld`) fails immediately with `Job for postgresql.service failed because the control process exited with error code`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Database engines fail startup cleanly (refusing to boot rather than corrupting data) under three classic conditions:
1. **100% Disk Full (`ENOSPC`) on Data or WAL/Binlog Volume:** Both PostgreSQL (`pg_wal`) and MySQL (`ib_logfile` / binlogs) must write crash-recovery logs, temp files, or socket/PID files during startup. If `/var/lib/postgresql` or `/var/lib/mysql` has 0 bytes free, startup aborts immediately. (Note: **never** delete `pg_wal/` or `ibdata1` files manually—doing so destroys transactional consistency and corrupts the database!)
2. **Invalid Parameter or Syntax Error in Config:** A typo in `postgresql.conf`, `pg_hba.conf`, or `/etc/mysql/my.cnf` (e.g., setting `shared_buffers` larger than available RAM/shm, or an invalid `pg_hba.conf` auth method) causes the postmaster/mysqld parser to exit non-zero before binding ports.
3. **Stale PID / Lock File After Unclean Crash:** After an abrupt crash or container restart, a leftover `postmaster.pid` or `mysqld.pid` referencing an old PID (or a different running process with the same PID) can block startup until verified dead and safely cleared.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Inspect `systemctl status` and `journalctl -xeu` (plus the engine's native log in `/var/log/postgresql/` or `/var/log/mysql/error.log`) for the exact failure line.
- **Step 2:** Check filesystem utilization (`df -h` and `df -i`) on the data, WAL, and `/tmp` mounts. If full, reclaim space safely from rotated OS logs, old backups, or non-DB files—**never** delete `pg_wal` or InnoDB redo logs.
- **Step 3:** Validate config syntax before starting (`mysqld --validate-config`, or inspecting `postgresql.conf` / `pg_hba.conf` changes via `postgres` logs).
- **Step 4:** If a stale `postmaster.pid` is reported, verify with `ps` that no `postgres` process is actually running before removing it, then start the service and verify readiness.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect systemd unit failure and full engine startup logs
sudo systemctl status postgresql --no-pager
sudo journalctl -xeu postgresql -n 60 --no-pager
sudo tail -n 50 /var/log/postgresql/postgresql-16-main.log

# 2. Check disk space and inode availability on DB data/WAL filesystems
df -h /var/lib/postgresql /tmp
df -i /var/lib/postgresql

# 3. Validate MySQL config syntax before startup (for MySQL/MariaDB incidents)
sudo mysqld --validate-config

# 4. Verify no live postgres daemon exists before removing a confirmed stale PID file
ps -ef | grep -E "[p]ostgres"
sudo rm -f /var/lib/postgresql/16/main/postmaster.pid

# 5. Start database service and verify readiness
sudo systemctl start postgresql && sudo pg_isready
```

### 🔍 Command & Flag Breakdown
- `sudo systemctl status postgresql --no-pager`: Shows service exit code and control process status without invoking a pager (`--no-pager`).
- `sudo journalctl -xeu postgresql -n 60 --no-pager`: Pulls the last 60 (`-n 60`) systemd journal lines for `postgresql` (`-u`) with catalog explanations (`-x`) scrolled to the end (`-e`).
- `sudo tail -n 50 /var/log/postgresql/postgresql-16-main.log`: Reads the last 50 lines (`-n 50`) of PostgreSQL's native log, which often prints exact `postgresql.conf` line numbers or `FATAL` errors omitted by systemd.
- `df -h /var/lib/postgresql /tmp` & `df -i /var/lib/postgresql`: Reports human-readable (`-h`) disk space and inode (`-i`) usage for both the data directory and `/tmp` (used for temp sorts and Unix domain sockets).
- `sudo mysqld --validate-config`: Dry-runs MySQL configuration parsing across `my.cnf` includes and exits non-zero on invalid directives without starting the server.
- `ps -ef | grep -E "[p]ostgres"`: Lists all running processes in full format (`-ef`) and filters for `postgres` (the `[p]` regex trick prevents `grep` from matching itself).
- `sudo rm -f /var/lib/postgresql/16/main/postmaster.pid`: Removes a confirmed stale lock/PID file (`-f` ignores if absent) **only after** verifying zero `postgres` processes are running.
- `sudo systemctl start postgresql && sudo pg_isready`: Starts the service and executes `pg_isready` only if `start` succeeds (`&&`) to confirm PostgreSQL is accepting connections.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When PostgreSQL or MySQL fails to start, I never guess or delete WAL/log files—that's the fastest way to corrupt data. I start with `systemctl status` and `journalctl -xeu` alongside the native DB error log to capture the exact `FATAL` message. Next, I run `df -h` and `df -i` on the data and `/tmp` mounts; if the disk is 100% full, I free space safely from OS logs or old archives, or temporarily extend the volume. If it's a config typo, I revert or validate (`mysqld --validate-config` or check the exact line in `postgresql.conf`/`pg_hba.conf`). Only if logs report a stale `postmaster.pid`—and `ps -ef` confirms zero database processes are alive—do I remove the stale PID file before starting the service and verifying with `pg_isready`."

---

## 📌 Scenario 12: Application Logs `Connection refused` or `FATAL: remaining connection slots are reserved`

### 🚨 The Production Scenario
After scaling the backend API from 10 to 40 replicas, new pods log two alternating errors when connecting to PostgreSQL (`10.0.3.20:5432`): newly created staging environments fail with `Connection refused` / `no pg_hba.conf entry for host`, while production pods fail under load with `FATAL: remaining connection slots are reserved for roles with the SUPERUSER attribute`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Two separate PostgreSQL connection gates are firing:
1. **`Connection refused` / `pg_hba.conf` Rejection:** By default, PostgreSQL sets `listen_addresses = 'localhost'` in `postgresql.conf`, so port `5432` binds only to `127.0.0.1` and rejects remote TCP SYNs (`Connection refused`). Even once `listen_addresses` includes the private IP (or `'*'`), `pg_hba.conf` enforces IP + database + user + auth-method rules—missing CIDR ranges cause immediate `FATAL: no pg_hba.conf entry for host`.
2. **Connection Slot Exhaustion (`max_connections`):** Every PostgreSQL connection forks a dedicated OS backend process (~5–10 MB RAM each). By default, `max_connections = 100` with `superuser_reserved_connections = 3`. When 40 app replicas each open a 5-connection pool (200 connections), slots `1–97` fill up and slot `98` throws `remaining connection slots are reserved` for all non-superuser app roles. Simply bumping `max_connections` to 1000 causes severe CPU context-switching and OOM risk; **connection pooling (`PgBouncer` in transaction mode)** is the proper architectural fix.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** On the DB server, check bound interfaces and port `5432` with `ss -tlnp | grep 5432`. If bound only to `127.0.0.1`, update `listen_addresses` in `postgresql.conf` and restart, then verify `pg_hba.conf` CIDR rules and reload (`pg_reload_conf()`).
- **Step 2:** Connect as a superuser (using one of the 3 reserved slots!) to inspect active vs. idle connections by app/state in `pg_stat_activity`.
- **Step 3:** Immediately free stuck `idle in transaction` sessions if needed (`pg_terminate_backend`) and confirm `max_connections`.
- **Step 4:** Deploy/route app pools through `PgBouncer` (`pool_mode = transaction`) and cap per-pod application pool sizes so total client connections stay well below `max_connections`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Verify which IP addresses PostgreSQL is listening on (127.0.0.1 vs 0.0.0.0/private IP)
sudo ss -tlnp | grep 5432

# 2. Check listen_addresses in postgresql.conf and active rules in pg_hba.conf
sudo grep -E "^listen_addresses|^max_connections|^superuser_reserved_connections" /etc/postgresql/16/main/postgresql.conf
sudo grep -vE "^(#|$)" /etc/postgresql/16/main/pg_hba.conf

# 3. Connect via reserved superuser slot to audit connection states in pg_stat_activity
sudo -u postgres psql -c "SELECT state, usename, application_name, count(*) FROM pg_stat_activity GROUP BY 1, 2, 3 ORDER BY 4 DESC;"

# 4. Reload pg_hba.conf without restarting PostgreSQL (after adding new app subnet CIDR)
sudo -u postgres psql -c "SELECT pg_reload_conf();"
```

```ini
# /etc/pgbouncer/pgbouncer.ini — Transaction pooling to multiplex 500+ app clients over 40 DB slots
[databases]
prod_db = host=127.0.0.1 port=5432 dbname=prod_db

[pgbouncer]
listen_addr = 10.0.3.20
listen_port = 6432
auth_type = scram-sha-256
pool_mode = transaction
max_client_conn = 1000
default_pool_size = 40
```

### 🔍 Command & Flag Breakdown
- `sudo ss -tlnp | grep 5432`: Lists listening (`-l`) TCP (`-t`) sockets with numeric ports (`-n`) and process PIDs (`-p`), filtered to `5432` to verify whether PostgreSQL listens on `127.0.0.1` only or the network IP.
- `sudo grep -E "^listen_addresses|^max_connections|^superuser_reserved_connections" /etc/postgresql/16/main/postgresql.conf`: Extracts active socket binding and connection-limit directives using extended regex (`-E`).
- `sudo grep -vE "^(#|$)" /etc/postgresql/16/main/pg_hba.conf`: Uses inverted regex (`-vE`) to strip comments (`#`) and blank lines (`$`), showing only active client authentication rules.
- `sudo -u postgres psql -c "SELECT state, usename, application_name, count(*) FROM pg_stat_activity GROUP BY 1, 2, 3 ORDER BY 4 DESC;"`: Switches to the `postgres` OS user (`-u postgres`) to use a reserved superuser slot and runs a single SQL query (`-c`) summarizing active, `idle`, and `idle in transaction` connections.
- `sudo -u postgres psql -c "SELECT pg_reload_conf();"`: Executes (`-c`) `pg_reload_conf()` so `pg_hba.conf` edits take effect immediately without dropping active connections (note: `listen_addresses` and `max_connections` changes still require a restart).
- `pool_mode = transaction` / `max_client_conn = 1000` / `default_pool_size = 40`: PgBouncer settings allowing 1,000 incoming app connections to share 40 real PostgreSQL backend connections by returning a server slot as soon as each transaction commits.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "For `Connection refused` or `pg_hba.conf` failures, I verify listening sockets with `ss -tlnp | grep 5432`—if it's on `127.0.0.1`, `listen_addresses` in `postgresql.conf` needs the private IP and a restart—and then check `pg_hba.conf` for the client's CIDR and reload via `pg_reload_conf()`. When I see `remaining connection slots are reserved`, PostgreSQL deliberately saved 3 `superuser_reserved_connections` so I can still log in as `postgres` and query `pg_stat_activity` to see which app or `idle in transaction` connections leaked the pool. Rather than blindly cranking `max_connections`—which wastes RAM per backend process and hurts CPU scheduling—I cap per-pod app pool sizes immediately and introduce `PgBouncer` in `transaction` pool mode to multiplex hundreds of app connections onto a tight, healthy pool of backend processes."

---

## 📌 Scenario 13: Production API Slows Down Due to Database Table Lock & Long-Running Query

### 🚨 The Production Scenario
Following a schema migration deployment (`ALTER TABLE orders ADD COLUMN ...`), checkout API endpoints hang indefinitely and time out at 30 seconds. Database CPU is low (~15%), disk IOPS are flat, yet hundreds of `SELECT` and `UPDATE` queries are queued behind one stalled operation.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Database slowdowns with **low CPU** are classic **Lock Contention** (not compute exhaustion):
1. **`ACCESS EXCLUSIVE` Lock Queueing:** In PostgreSQL, DDL like `ALTER TABLE` requires an `ACCESS EXCLUSIVE` lock, which conflicts with **every** lock mode—including ordinary `SELECT`s (`ACCESS SHARE`). Worse, if a single long-running reporting `SELECT` is already running on `orders`, the `ALTER TABLE` waits in the lock queue for that `SELECT` to finish—and **every new `SELECT`/`UPDATE` queues behind the waiting `ALTER TABLE`**, bringing the entire table to a standstill!
2. **MySQL Metadata Lock (`Waiting for table metadata lock`):** Similarly, in MySQL, an uncommitted transaction or long `SELECT` holds a metadata lock (`MDL`) that blocks a pending `ALTER TABLE`, which in turn blocks all subsequent queries.
3. **Missing Indexes / Bad Query Plans:** Long-running queries performing sequential scans (`Seq Scan`) under lock or holding `idle in transaction` locks amplify the blast radius; running `EXPLAIN (ANALYZE, BUFFERS)` exposes whether a missing index or stale planner stats caused the initial slow query.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Query `pg_stat_activity` (or MySQL `SHOW FULL PROCESSLIST;`) for queries running longer than a few seconds, `wait_event_type = 'Lock'`, or `idle in transaction` sessions.
- **Step 2:** Identify the exact root blocker PID using `pg_blocking_pids(pid)` (in MySQL, check `performance_schema.metadata_locks` / `sys.innodb_lock_waits`).
- **Step 3:** Unblock production immediately by cancelling (`pg_cancel_backend(pid)`) or terminating (`pg_terminate_backend(pid)`) the root blocker—checking first whether terminating a migration DDL vs. a long reporting `SELECT` is safer.
- **Step 4:** Inspect the offending slow query's execution plan with `EXPLAIN (ANALYZE, BUFFERS)` (on a read replica or safe transaction) to add missing indexes (`CREATE INDEX CONCURRENTLY`), and enforce `lock_timeout` + `statement_timeout` on future migrations.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. PostgreSQL: Find blocked queries, their wait events, and exact blocking PIDs
sudo -u postgres psql -c "
SELECT pid, now() - query_start AS duration, state, wait_event_type, wait_event,
       pg_blocking_pids(pid) AS blocked_by, left(query, 80) AS query
FROM pg_stat_activity
WHERE state <> 'idle'
ORDER BY duration DESC;"

# 2. Gracefully cancel the blocking query (SIGINT) or terminate the session (SIGTERM)
sudo -u postgres psql -c "SELECT pg_cancel_backend(18422);"
sudo -u postgres psql -c "SELECT pg_terminate_backend(18422);"

# 3. Inspect real execution timings and buffer hits/reads of a slow query
sudo -u postgres psql -c "EXPLAIN (ANALYZE, BUFFERS) SELECT * FROM orders WHERE customer_id = 9012 AND status = 'PENDING';"

# 4. Prevent future DDL lock storms by setting lock_timeout before migrations and building indexes concurrently
sudo -u postgres psql -c "SET lock_timeout = '3s'; ALTER TABLE orders ADD COLUMN IF NOT EXISTS notes text;"
sudo -u postgres psql -c "CREATE INDEX CONCURRENTLY idx_orders_cust_status ON orders (customer_id, status);"
```

```sql
-- MySQL equivalent: Inspect running queries and lock-waiting threads
SHOW FULL PROCESSLIST;
KILL 18422;
```

### 🔍 Command & Flag Breakdown
- `sudo -u postgres psql -c "..."`: Runs the diagnostic SQL query (`-c`) as the `postgres` OS superuser (`-u postgres`).
- `pg_blocking_pids(pid)`: Built-in PostgreSQL function returning an array of PIDs actively holding locks that block `pid`, pinpointing the head of the lock chain immediately.
- `WHERE state <> 'idle' ORDER BY duration DESC`: Filters out truly idle pooled connections while keeping `active` and `idle in transaction` sessions sorted longest-first.
- `pg_cancel_backend(18422)`: Sends `SIGINT` to cancel only the current query on PID `18422` while keeping the client session open.
- `pg_terminate_backend(18422)`: Sends `SIGTERM` to forcibly close PID `18422` and roll back its uncommitted transaction—essential when a session is `idle in transaction` holding locks.
- `EXPLAIN (ANALYZE, BUFFERS)`: Actually executes the query (`ANALYZE`) and prints real row counts, operator timings, and shared buffer cache hits vs. disk reads (`BUFFERS`)—note: wrap write queries in `BEGIN; EXPLAIN ANALYZE ...; ROLLBACK;`.
- `SET lock_timeout = '3s';`: Aborts a migration automatically if it cannot acquire its table lock within 3 seconds, preventing it from piling up `SELECT` queries behind it.
- `CREATE INDEX CONCURRENTLY`: Builds an index without taking a write-blocking lock on the table (`SHARE` lock is avoided).
- `SHOW FULL PROCESSLIST;` / `KILL 18422;`: MySQL commands to list full untruncated queries/states (e.g., `Waiting for table metadata lock`) and terminate the blocking thread ID.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When API requests hang while DB CPU and disk IOPS are flat, I immediately suspect lock contention rather than query compute saturation. In PostgreSQL, I query `pg_stat_activity` along with `pg_blocking_pids(pid)`—or `SHOW FULL PROCESSLIST` in MySQL—to trace the lock queue back to the single root blocker, which is often an `idle in transaction` session or a long `SELECT` holding back a migration `ALTER TABLE` (`ACCESS EXCLUSIVE` lock). I clear the outage by cancelling or terminating that root PID with `pg_cancel_backend` or `pg_terminate_backend`. Afterward, I use `EXPLAIN (ANALYZE, BUFFERS)` to fix any underlying sequential scan with `CREATE INDEX CONCURRENTLY`, and require every migration to set a short `lock_timeout` so future DDL fails fast instead of wedging production traffic."
