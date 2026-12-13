# Redis Troubleshooting Scenarios: Production Break-Fix & Triage

> **Interview Focus:** High-stakes Redis memory, persistence, connectivity, latency, and cache-stampede incident response with exact CLI diagnostics.

---

## 📌 Scenario 6: Redis Rejects Writes With `OOM command not allowed when used memory > 'maxmemory'`

### 🚨 The Production Scenario
Checkout and session writes suddenly fail across all API pods with `ReplyError: OOM command not allowed when used memory > 'maxmemory'`. Reads (`GET`) still succeed, and Redis has not crashed, yet every `SET`, `HSET`, `LPUSH`, or `XADD` is rejected immediately.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Redis enforces hard memory bounds via two interacting directives:
1. **`maxmemory` Reached + `noeviction` Policy:** When `used_memory` reaches `maxmemory`, Redis consults `maxmemory-policy`. By default in many installations, `maxmemory-policy` is `noeviction`—meaning Redis refuses all commands that allocate additional memory and returns `OOM` errors rather than dropping keys.
2. **Missing TTLs / Unbounded Keys:** Even if an LRU/LFU policy like `volatile-lru` or `volatile-ttl` is configured, Redis can **only** evict keys that have an explicit expiration (`TTL`) set. If application code writes cache or session keys without `EX`/`PX` TTLs, zero keys are eligible for eviction, and Redis still throws `OOM`.
3. **Output Buffers & Fragmentation:** Note that `used_memory` also tracks client output buffers (e.g., pub/sub or replica buffers), so sudden buffer growth can push `used_memory` past `maxmemory`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Check live memory consumption, `maxmemory` ceiling, and fragmentation using `redis-cli INFO memory`.
- **Step 2:** Inspect the active eviction policy via `CONFIG GET maxmemory-policy` and keyspace TTL distribution via `INFO keyspace`.
- **Step 3:** If Redis is acting as a pure cache, dynamically switch `maxmemory-policy` to `allkeys-lru` (or `allkeys-lfu`) with `CONFIG SET` to restore writes immediately, and persist the change in `redis.conf` (or `CONFIG REWRITE`). If Redis holds durable sessions/queues, raise `maxmemory` (within host RAM bounds) and audit unbounded keys without TTLs.
- **Step 4:** Audit largest keys and missing-TTL prefixes using `redis-cli --bigkeys` and `TTL` checks so the leak does not recur.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect used_memory, maxmemory limit, and memory overhead
redis-cli INFO memory | grep -E "used_memory_human|maxmemory_human|mem_fragmentation_ratio"

# 2. Check current eviction policy and keyspace TTL counts (keys vs expires)
redis-cli CONFIG GET maxmemory-policy
redis-cli INFO keyspace

# 3. Immediate relief for pure cache: switch to allkeys-lru and persist to redis.conf
redis-cli CONFIG SET maxmemory-policy allkeys-lru
redis-cli CONFIG REWRITE

# 4. Audit top memory-consuming keys and sample a suspected key's TTL (-1 = no expiry)
redis-cli --bigkeys
redis-cli TTL "session:user:10492"
```

### 🔍 Command & Flag Breakdown
- `redis-cli INFO memory | grep -E "used_memory_human|maxmemory_human|mem_fragmentation_ratio"`: Queries Redis's memory telemetry section (`INFO memory`) and filters (`grep -E`) for human-readable memory usage, configured ceiling, and allocator fragmentation ratio.
- `redis-cli CONFIG GET maxmemory-policy`: Reads the live runtime value of `maxmemory-policy` (e.g., `noeviction`, `volatile-lru`, `allkeys-lru`).
- `redis-cli INFO keyspace`: Prints per-database counts of total `keys` versus `expires` (keys with a TTL), immediately revealing if keys lack expirations.
- `redis-cli CONFIG SET maxmemory-policy allkeys-lru`: Dynamically updates the eviction policy at runtime without restarting Redis so any least-recently-used key can be evicted to accept new writes.
- `redis-cli CONFIG REWRITE`: Atomically writes runtime `CONFIG SET` changes back into `/etc/redis/redis.conf` so they survive restarts.
- `redis-cli --bigkeys`: Scans the keyspace with `SCAN` (`--bigkeys`) to report the largest keys and average sizes per data type without blocking the event loop like `KEYS *`.
- `redis-cli TTL "session:user:10492"`: Returns remaining seconds until expiration (`-1` means the key exists with **no TTL**, `-2` means key does not exist).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When Redis throws `OOM command not allowed when used memory > 'maxmemory'`, it means `used_memory` hit the `maxmemory` cap and the active `maxmemory-policy` cannot free space—usually because it's set to `noeviction`, or because `volatile-lru` is set while keys were written without TTLs. I inspect `INFO memory`, `CONFIG GET maxmemory-policy`, and `INFO keyspace` to compare total `keys` against `expires`. If it's a pure cache, I immediately switch to `allkeys-lru` with `CONFIG SET` and persist it via `CONFIG REWRITE`. If the data shouldn't be evicted—like active queues or durable sessions—I scale `maxmemory` safely within host RAM and run `redis-cli --bigkeys` and TTL audits to fix the unbounded key leak in application code."

---

## 📌 Scenario 7: Application Gets `Connection refused` When Connecting to Redis

### 🚨 The Production Scenario
A newly deployed microservice pod on `10.0.2.25` fails on startup with `Error: connect ECONNREFUSED 10.0.2.10:6379` when trying to reach the Redis node (`10.0.2.10`). However, SSHing onto `10.0.2.10` and running `redis-cli ping` locally returns `PONG`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
When local `redis-cli ping` works but remote clients receive `ECONNREFUSED` (or immediate `DENIED` socket closure), one of three security defaults in `/etc/redis/redis.conf` is active:
1. **Loopback-Only Binding (`bind 127.0.0.1 ::1`):** Default packaged Redis configs bind exclusively to loopback (`127.0.0.1`), so the kernel never creates a listening socket on the host's private VPC IP (`10.0.2.10:6379`) and replies with TCP `RST` (`Connection refused`) to remote SYN packets.
2. **Protected Mode (`protected-mode yes`):** Even if `bind` is commented out (listening on `0.0.0.0`), if `protected-mode` is `yes` and no `requirepass` (or ACL user password) is configured, Redis accepts TCP connections from remote IPs and immediately rejects commands with `DENIED Redis is running in protected mode`.
3. **Firewall / Security Group or Service Crash:** If `redis-server` crashed (`systemctl status redis`), port `6379` is closed everywhere; if `ss` shows `10.0.2.10:6379` listening, a host firewall (`ufw`/`iptables`/`nftables`) or cloud Security Group may be rejecting/dropping packets. And once `requirepass` is added, clients omitting `AUTH` fail with `NOAUTH Authentication required`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Confirm the Redis daemon is active on the Redis host with `systemctl status redis` (or `redis-server`).
- **Step 2:** Check which exact IP addresses port `6379` is bound to using `ss -tlnp | grep 6379`.
- **Step 3:** Inspect `/etc/redis/redis.conf` for `bind`, `protected-mode`, and `requirepass` directives.
- **Step 4:** Bind Redis strictly to `127.0.0.1 <private_VPC_IP>` (never `0.0.0.0` on public-facing hosts), configure a strong `requirepass` (or Redis 6+ ACL), restart Redis, and test remote connectivity plus `AUTH` from the application host.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Confirm Redis service is running and inspect bound listening IP(s) on port 6379
sudo systemctl status redis-server --no-pager
sudo ss -tlnp | grep 6379

# 2. Inspect bind, protected-mode, and authentication settings in redis.conf
sudo grep -E "^(bind|protected-mode|requirepass)" /etc/redis/redis.conf
```

```ini
# /etc/redis/redis.conf — Bind to loopback + private VPC IP with authentication
bind 127.0.0.1 10.0.2.10
protected-mode yes
requirepass StrongProdSecretHere
```

```bash
# 3. Restart Redis to apply bind address changes and verify socket + remote AUTH
sudo systemctl restart redis-server
sudo ss -tlnp | grep 6379
redis-cli -h 10.0.2.10 -p 6379 -a "StrongProdSecretHere" --no-auth-warning PING
```

### 🔍 Command & Flag Breakdown
- `sudo systemctl status redis-server --no-pager`: Verifies whether the `redis-server` (or `redis` on RHEL) systemd unit is `active (running)` without paging output.
- `sudo ss -tlnp | grep 6379`: Shows listening (`-l`) TCP (`-t`) sockets with numeric addresses/ports (`-n`) and owning PIDs (`-p`), filtered to port `6379` to see whether Redis listens on `127.0.0.1:6379` only or `10.0.2.10:6379`.
- `sudo grep -E "^(bind|protected-mode|requirepass)" /etc/redis/redis.conf`: Uses extended regex (`-E`) anchored to line start (`^`) to print active (uncommented) network and auth directives.
- `sudo systemctl restart redis-server`: Restarts Redis (`bind` cannot be changed dynamically via `CONFIG SET` and requires a socket rebind on restart).
- `redis-cli -h 10.0.2.10 -p 6379 -a "StrongProdSecretHere" --no-auth-warning PING`: Connects to remote host (`-h`) on port `6379` (`-p`), authenticates with password (`-a`), suppresses the CLI cleartext-password stderr warning (`--no-auth-warning`), and sends `PING` to verify `PONG`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When `redis-cli ping` works locally on the Redis server but remote app pods get `Connection refused`, the #1 culprit is Redis's default `bind 127.0.0.1` configuration. I verify the daemon is running with `systemctl status redis-server`, then run `ss -tlnp | grep 6379`. If it shows `127.0.0.1:6379` instead of the private VPC IP or `0.0.0.0`, the kernel is rejecting remote SYNs at the socket layer. I update `/etc/redis/redis.conf` to `bind 127.0.0.1 <private-ip>`, keep `protected-mode yes` with a strong `requirepass` or ACL user so Redis isn't exposed unauthenticated, restart `redis-server`, and verify remote `PING` with `AUTH`—checking Security Groups or `ufw` if `ss` was already bound to the private IP."

---

## 📌 Scenario 8: Redis Rejects Writes With `MISCONF Redis is configured to save RDB snapshots`

### 🚨 The Production Scenario
All Redis write operations across production abruptly fail with `MISCONF Redis is configured to save RDB snapshots, but it is currently not able to persist on disk. Commands that may modify the data set are disabled`. Reads still work, and Redis memory is only at 45% of `maxmemory`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
When periodic RDB snapshotting (`save <seconds> <changes>`) or `BGSAVE` is enabled, Redis forks a child process to serialize the dataset to `dump.rdb` in `dir` (commonly `/var/lib/redis`).
1. **Safety Circuit Breaker (`stop-writes-on-bgsave-error yes`):** By default, if the latest background `BGSAVE` fails, Redis intentionally disables all write commands (`MISCONF`) to alert operators before silent data loss occurs.
2. **Why `BGSAVE` Fails:** The three most common causes are: (a) the filesystem holding `/var/lib/redis` hit `100%` disk usage (`ENOSPC`) or exhausted inodes (`df -i`), (b) incorrect ownership/permissions on `/var/lib/redis` or `dump.rdb` (`EACCES`) after a manual restore, or (c) fork failure (`ENOMEM`) because `vm.overcommit_memory = 0` prevents Linux from `fork()`ing when free RAM is less than Redis's current footprint.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Check `journalctl -u redis-server` (or `/var/log/redis/redis-server.log`) and `INFO persistence` (`rdb_last_bgsave_status`) to find the exact OS error (`No space left on device`, `Permission denied`, or `Can't save in background: fork: Cannot allocate memory`).
- **Step 2:** Inspect disk space (`df -h`), inode usage (`df -i`), and directory ownership (`ls -ld /var/lib/redis`).
- **Step 3:** Fix the underlying cause—free disk space (rotate/truncate old logs or orphaned `.rdb`/temp files), fix `chown redis:redis /var/lib/redis`, or set `sysctl vm.overcommit_memory=1` for fork `ENOMEM`.
- **Step 4:** Trigger a manual `BGSAVE` and confirm `rdb_last_bgsave_status:ok`—which **automatically** clears the `MISCONF` write block. (Only use `CONFIG SET stop-writes-on-bgsave-error no` as an emergency cache-only bypass while fixing disk.)

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect Redis logs and persistence telemetry for the exact BGSAVE failure reason
sudo journalctl -u redis-server -n 40 --no-pager
redis-cli INFO persistence | grep -E "rdb_last_bgsave_status|rdb_bgsave_in_progress"

# 2. Check disk space, inode exhaustion, and Redis data directory permissions
df -h /var/lib/redis
df -i /var/lib/redis
ls -ld /var/lib/redis /var/lib/redis/dump.rdb

# 3. Free disk space (e.g., find top disk consumers in /var) or fix directory ownership
sudo du -sh /var/log/* /var/lib/redis/* | sort -hr | head -n 10
sudo chown -R redis:redis /var/lib/redis

# 4. Trigger a clean background snapshot to verify success and automatically lift MISCONF
redis-cli BGSAVE
redis-cli INFO persistence | grep rdb_last_bgsave_status

# (Emergency cache-only mitigation if disk cleanup takes time — disable safety lock temporarily)
# redis-cli CONFIG SET stop-writes-on-bgsave-error no
```

### 🔍 Command & Flag Breakdown
- `sudo journalctl -u redis-server -n 40 --no-pager`: Prints the last 40 (`-n 40`) log lines for `redis-server` (`-u`) directly to stdout (`--no-pager`) to reveal exact `BGSAVE` errors.
- `redis-cli INFO persistence | grep -E "rdb_last_bgsave_status|rdb_bgsave_in_progress"`: Checks whether the last snapshot returned `err` or `ok` and if a `BGSAVE` child is currently running.
- `df -h /var/lib/redis` & `df -i /var/lib/redis`: Reports human-readable (`-h`) block disk usage and inode (`-i`) usage on the filesystem backing Redis's RDB directory.
- `ls -ld /var/lib/redis /var/lib/redis/dump.rdb`: Displays long-format (`-l`) permissions and ownership for the directory itself (`-d` prevents listing directory contents) and `dump.rdb`.
- `sudo du -sh /var/log/* /var/lib/redis/* | sort -hr | head -n 10`: Summarizes (`-s`) human-readable (`-h`) sizes, sorts numerically in reverse (`-hr`), and displays the top 10 largest paths (`-n 10`) to reclaim space quickly.
- `sudo chown -R redis:redis /var/lib/redis`: Recursively (`-R`) restores `redis` user/group ownership on the persistence directory.
- `redis-cli BGSAVE`: Forks a background snapshot; once it finishes with `rdb_last_bgsave_status:ok`, Redis automatically re-enables writes without restarting.
- `redis-cli CONFIG SET stop-writes-on-bgsave-error no`: Optional cache-only emergency bypass that stops Redis from blocking writes on failed RDB saves (never leave enabled on durable datasets).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "`MISCONF` is Redis's built-in safety brake: `stop-writes-on-bgsave-error` defaults to `yes`, so whenever a background `BGSAVE` fails, Redis rejects all writes to prevent silent persistence loss. I check `journalctl -u redis-server` and `INFO persistence` to see why `BGSAVE` failed, then run `df -h`, `df -i`, and `ls -ld /var/lib/redis`. Usually the disk is at 100% or `dump.rdb` has root ownership after a manual restore (or `vm.overcommit_memory` is 0 during fork). Once I free space or fix ownership, I run `redis-cli BGSAVE`—and as soon as `rdb_last_bgsave_status` returns `ok`, Redis lifts the write block automatically. For a pure ephemeral cache during an active outage, I can temporarily run `CONFIG SET stop-writes-on-bgsave-error no` to restore traffic while fixing the disk."

---

## 📌 Scenario 9: Redis Experiences Periodic Latency Spikes Every Few Minutes

### 🚨 The Production Scenario
Application p99 latency spikes from 2 ms to 4–8 seconds every 5 minutes, causing upstream request timeouts. CPU on the Redis host is under 20% on average, and network bandwidth is normal, yet `redis-cli --latency` shows multi-second freezes.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Because Redis executes commands on a **single-threaded main event loop**, anything that stalls the thread or slows memory/OS paging freezes every concurrent client:
1. **O(N) Blocking Commands (`KEYS *`, Huge `SMEMBERS` / `DEL`):** Running `KEYS *`, `HGETALL` on a 500k-field hash, or synchronous `DEL` on a multi-million-element collection blocks the event loop for seconds (`SLOWLOG` catches these).
2. **`fork()` & Copy-on-Write (`BGSAVE` / `BGREWRITEAOF`) + Transparent Huge Pages (THP):** Every few minutes when RDB `save` or AOF rewrite triggers, Redis calls `fork()`. On large datasets or VMs, copying page tables stalls the main thread (`latest_fork_usec` in `INFO persistence`). Worse, if Linux Transparent Huge Pages (THP) is `always`, every CoW write during `BGSAVE` copies a 2 MB page instead of 4 KB—exploding latency and RAM.
3. **Memory Fragmentation & Swapping (`mem_fragmentation_ratio`):** If `mem_fragmentation_ratio` (`used_memory_rss / used_memory`) drops **below `1.0`**, the kernel is swapping Redis memory pages to disk—causing multi-second stalls on key lookups. (A ratio `> 1.5` indicates allocator fragmentation wasting RSS.)

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Inspect the slowest recent commands with `SLOWLOG GET 10` to catch `KEYS *`, `FLUSHALL`, or massive O(N) operations.
- **Step 2:** Check `INFO persistence` (`latest_fork_usec`) and `INFO memory` (`mem_fragmentation_ratio`) to detect periodic `BGSAVE`/AOF fork stalls or kernel swapping (`< 1.0`).
- **Step 3:** Check OS swap usage (`free -m`) and Transparent Huge Pages (`/sys/kernel/mm/transparent_hugepage/enabled`).
- **Step 4:** Replace `KEYS *` with cursor-based `SCAN` and `DEL` with asynchronous `UNLINK`, disable THP (`never`), and adjust persistence/memory sizing (`activedefrag` or dedicated replica for backups).

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect the 10 slowest Redis commands (default threshold: >10ms)
redis-cli SLOWLOG GET 10

# 2. Check fork duration (microseconds) and memory fragmentation / swap indicator
redis-cli INFO persistence | grep -E "latest_fork_usec|rdb_last_bgsave_time_sec|aof_rewrite_in_progress"
redis-cli INFO memory | grep -E "used_memory_human|used_memory_rss_human|mem_fragmentation_ratio"

# 3. Check OS swap consumption and Transparent Huge Pages (THP) status
free -m
cat /sys/kernel/mm/transparent_hugepage/enabled

# 4. Disable THP immediately to prevent Copy-on-Write latency spikes during BGSAVE
echo never | sudo tee /sys/kernel/mm/transparent_hugepage/enabled

# 5. Safe non-blocking alternatives to KEYS * and DEL for large keys
redis-cli SCAN 0 MATCH "user:*" COUNT 100
redis-cli UNLINK "huge:legacy:set"
```

### 🔍 Command & Flag Breakdown
- `redis-cli SLOWLOG GET 10`: Fetches the 10 most recent entries from Redis's in-memory slow query log, showing execution duration (microseconds) and exact command/arguments.
- `redis-cli INFO persistence | grep -E "latest_fork_usec|rdb_last_bgsave_time_sec|aof_rewrite_in_progress"`: Displays `latest_fork_usec` (how long the last `fork()` froze the main thread in microseconds) and RDB/AOF background activity.
- `redis-cli INFO memory | grep -E "used_memory_human|used_memory_rss_human|mem_fragmentation_ratio"`: Compares logical Redis memory against OS resident set size (`RSS`); a ratio `< 1.0` proves Redis is paging to swap.
- `free -m`: Shows system RAM and swap usage in megabytes (`-m`) to confirm whether OS swapping is active.
- `cat /sys/kernel/mm/transparent_hugepage/enabled`: Prints the kernel's THP mode (the bracketed value, e.g., `[always]` vs `[never]`).
- `echo never | sudo tee /sys/kernel/mm/transparent_hugepage/enabled`: Writes `never` to the kernel sysfs knob with elevated privileges (`sudo tee`) to disable THP immediately (persist via `tmpfiles.d` or systemd unit).
- `redis-cli SCAN 0 MATCH "user:*" COUNT 100`: Iterates keys incrementally from cursor `0` matching `user:*` in small batches (`COUNT 100`) without blocking the event loop like `KEYS *`.
- `redis-cli UNLINK "huge:legacy:set"`: Unlinks the key reference immediately in O(1) and reclaims memory asynchronously in a background thread, avoiding `DEL` stalls.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Periodic latency spikes in Redis almost always map back to its single-threaded event loop or OS memory mechanics. First, I check `SLOWLOG GET 10` to rule out `KEYS *`, synchronous `DEL` on massive collections, or huge `HGETALL`/`SMEMBERS` calls—and replace them with `SCAN` and `UNLINK`. Second, if spikes align with regular intervals, I check `INFO persistence` for `latest_fork_usec` and check `/sys/kernel/mm/transparent_hugepage/enabled`; `BGSAVE` or AOF rewrites combined with Transparent Huge Pages cause massive Copy-on-Write latency spikes, so I disable THP and offload persistence to a replica if needed. Third, I check `mem_fragmentation_ratio` in `INFO memory`—if it drops below `1.0`, the OS is swapping Redis pages to disk, which stalls the single thread."

---

## 📌 Scenario 10: Redis Cache Flush / Eviction Storm Triggers Database Thundering Herd

### 🚨 The Production Scenario
Shortly after a deployment runs `FLUSHALL` (or Redis hits `maxmemory` and evicts hot keys rapidly), PostgreSQL CPU spikes to 100%, connection pools saturate, and API latency climbs to 30+ seconds—even though Redis itself shows near-zero CPU and responds to `PING` in <1 ms.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
This is a **Cache Stampede / Thundering Herd**:
1. **Mass Cache Misses (`keyspace_misses` / `evicted_keys`):** Either a manual `FLUSHALL`/`FLUSHDB`, an aggressive `maxmemory` eviction storm, or thousands of popular keys seeded at the exact same timestamp with identical static TTLs (e.g., `EX 3600`) expire simultaneously.
2. **Simultaneous Origin Recompute:** Hundreds of concurrent API workers hit Redis, receive `nil` (`keyspace_misses` skyrockets), and independently execute the same expensive SQL query against PostgreSQL simultaneously—multiplying database load by concurrency and causing cascading timeouts.
3. **Large Value Amplification:** If a single hot key (`--bigkeys`) was evicted to make room for oversized payloads, its sudden recompute storm magnifies DB I/O and serialization overhead.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Check `INFO stats` for `keyspace_hits`, `keyspace_misses` (compute cache hit ratio), `evicted_keys`, and `expired_keys`.
- **Step 2:** Inspect `redis-cli --bigkeys` and `INFO commandstats` to detect whether an oversized key caused eviction pressure or if `FLUSHALL`/`FLUSHDB` was executed (`cmdstat_flushall`).
- **Step 3:** Restore/stabilize immediately: if eviction caused the storm, scale `maxmemory` or tune `maxmemory-policy` to `allkeys-lfu` (retains hot keys better than LRU); temporarily rate-limit/shed heavy uncached endpoints or serve stale-while-revalidate fallback if supported.
- **Step 4:** Prevent recurrence in application architecture by adding **TTL jitter** (e.g., `3600 + random(0, 300)`), **singleflight / distributed mutex locking** (`SET lock:key 1 NX EX 5`) on cache miss so only one worker queries the DB, and removing `FLUSHALL` via Redis ACLs (`-@dangerous` or `rename-command`).

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect cache hit/miss counters, eviction rate, and expired key volume
redis-cli INFO stats | grep -E "keyspace_hits|keyspace_misses|evicted_keys|expired_keys"

# 2. Check if FLUSHALL / FLUSHDB or KEYS were executed recently
redis-cli INFO commandstats | grep -E "cmdstat_flush|cmdstat_keys"

# 3. Scan for oversized keys driving rapid evictions across the keyspace
redis-cli --bigkeys

# 4. Switch from LRU to LFU to better protect hot keys during memory pressure
redis-cli CONFIG SET maxmemory-policy allkeys-lfu
redis-cli CONFIG REWRITE

# 5. Atomic mutex pattern (singleflight guard) + jittered TTL in Redis commands
redis-cli SET "lock:catalog:home" "worker-42" NX EX 5
redis-cli SET "catalog:home" "{...json...}" EX 3784
```

### 🔍 Command & Flag Breakdown
- `redis-cli INFO stats | grep -E "keyspace_hits|keyspace_misses|evicted_keys|expired_keys"`: Extracts cache hit/miss totals (hit ratio = `hits / (hits + misses)`), total keys evicted by `maxmemory`, and keys expired by TTL.
- `redis-cli INFO commandstats | grep -E "cmdstat_flush|cmdstat_keys"`: Reveals call counts and CPU time for `FLUSHALL`/`FLUSHDB` or `KEYS` commands since server start.
- `redis-cli --bigkeys`: Non-blocking `SCAN`-based audit identifying abnormally large keys that force `maxmemory` evictions of many smaller hot keys.
- `redis-cli CONFIG SET maxmemory-policy allkeys-lfu` & `CONFIG REWRITE`: Switches runtime eviction to Least Frequently Used (`allkeys-lfu`) so high-frequency hot keys resist eviction, and persists the setting to `redis.conf`.
- `redis-cli SET "lock:catalog:home" "worker-42" NX EX 5`: Acquires an atomic mutex lock only if it does not exist (`NX`) with a 5-second safety expiry (`EX 5`) so only one worker recomputes the DB query on cache miss.
- `redis-cli SET "catalog:home" "{...json...}" EX 3784`: Writes the recomputed cache entry with a jittered TTL (`3600s + 184s` jitter) so keys do not expire in lockstep.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When Redis stays healthy while the database melts down, I immediately suspect a cache stampede. I check `INFO stats` for surging `keyspace_misses` and `evicted_keys`, and `INFO commandstats` to see if someone ran `FLUSHALL`, while running `redis-cli --bigkeys` to see if oversized items are forcing evictions. Short term, I stabilize the DB by enabling `allkeys-lfu` to protect hot keys, expanding `maxmemory` if needed, or temporarily shedding load/serving stale data. Long term, I fix the root cause in three places: add randomized TTL jitter so caches don't expire simultaneously, implement singleflight or Redis `SET ... NX EX` mutex locking so only one worker hits the DB on a cold miss, and disable `FLUSHALL`/`FLUSHDB` in production via Redis ACLs."
