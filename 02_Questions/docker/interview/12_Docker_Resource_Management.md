<div align="center">

# 12. Docker Resource Management — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 11. Registry & Docker Hub](./11_Docker_Registry_and_Docker_Hub.md) | [➡️ Next: 13. Docker Security](./13_Docker_Security.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Kernel Enforcement (`cgroups`)** | Default unbounded container behavior, Linux Control Groups (`cgroup v1` vs unified `cgroup v2`), `/sys/fs/cgroup/` |
| **Memory, Swap & OOM Killer** | `--memory` (`-m`) hard ceiling vs `--memory-reservation` soft limit, `--memory-swap` math, `Exit Code 137`, `OOMKilled`, `--oom-kill-disable` |
| **CPU & Process Quotas** | `--cpus` (CFS hard quota), `--cpu-shares` (contention weight), `--cpuset-cpus` (core/NUMA pinning), `--pids-limit` (fork-bomb defense) |
| **Live Updates & Monitoring** | `docker update` without container restart, `docker stats` (`--no-stream`), Block I/O (`--device-write-bps`), `--shm-size`, `--ulimit` |
| **Health Status & Restart Policies** | `HEALTHCHECK` (`starting`, `healthy`, `unhealthy`), why `unhealthy` doesn't auto-restart alone, `--restart` interaction with crashes |

---

## 📊 CPU & Memory Resource Flags Summary Table

| Flag | Type | Cgroup v2 Controller File | Exact Enforcement Behavior |
|:---|:---:|:---|:---|
| **`--memory` (`-m`)** | Hard Limit | `memory.max` | Strict RAM ceiling (`512m`, `2g`); exceeding it triggers Linux **OOM Killer (`Exit 137`)** |
| **`--memory-reservation`** | Soft Limit | `memory.low` | Guaranteed/target threshold enforced **only** when the Linux host is low on free RAM |
| **`--memory-swap`** | Hard Limit | `memory.swap.max` | **Total `RAM + Swap`** ceiling (`--memory=512m --memory-swap=512m` = **0 Swap**!) |
| **`--oom-kill-disable`** | OOM Flag | `memory.oom.group` / v1 oom | Disables kernel OOM kill for container (**dangerous** without `-m`—can hang host OS!) |
| **`--cpus`** | Hard Limit | `cpu.max` | Caps total CPU cores/time-slices (e.g., `--cpus="1.5"` = 150ms CPU per 100ms period; throttles, never kills) |
| **`--cpu-shares` (`-c`)** | Soft Weight | `cpu.weight` | Relative scheduling priority (default `1024` in v1); active **only during CPU contention** |
| **`--cpuset-cpus`** | Affinity | `cpuset.cpus` | Pins container threads strictly to specific physical/logical CPU cores (`"0,1"` or `"0-3"`) |
| **`--pids-limit`** | Hard Limit | `pids.max` | Caps maximum processes/threads inside container (`200`), neutralizing fork bombs |

---

## 📊 `--memory-swap` Configuration Matrix (Assuming `--memory=512m`)

| `--memory` | `--memory-swap` | Effective RAM | Effective Swap | Resulting Container Behavior |
|:---:|:---:|:---:|:---:|:---|
| `512m` | *(omitted / unset)* | `512m` | **`512m`** | Default: total `memory + swap` becomes `2x --memory` (`1024m` total) |
| `512m` | **`512m`** | `512m` | **`0m` (Disabled)** | **Zero swap allowed**—predictable latency without disk swap thrashing |
| `512m` | **`768m`** | `512m` | **`256m`** | Container gets `512m` RAM plus `768m - 512m = 256m` swap |
| `512m` | **`-1`** | `512m` | **Unlimited Host Swap** | Container can consume as much swap space as exists on the Linux host |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. How much host CPU and memory can a Docker container use by default?

**Difficulty:** Beginner | **Answer:** By default, a Docker container has **[no resource constraints](https://docs.docker.com/engine/containers/resource_constraints/)** and can consume up to **100% of the host's available CPU cycles, RAM, and PIDs** unless explicit quota flags are configured.

### Q2. Which Linux kernel feature enforces Docker CPU, memory, and PID limits?

**Difficulty:** Beginner | **Answer:** Docker delegates resource accounting, throttling, and hard ceilings directly to **Linux Control Groups (`cgroups` v1 and unified `cgroups` v2)** exposed under `/sys/fs/cgroup/`.

### Q3. What does container `Exit Code 137` indicate?

**Difficulty:** Beginner | **Answer:** **`Exit Code 137`** follows the Unix signal formula `128 + 9 (SIGKILL)`, meaning the container process was forcefully terminated by **`SIGKILL`**—most commonly by the Linux kernel **OOM Killer** or `docker kill` / `docker stop` grace-timeout expiration.

### Q4. How do you verify whether a stopped container died specifically from Out-Of-Memory (OOM)?

**Difficulty:** Beginner | **Answer:** Run **`docker inspect --format '{{.State.OOMKilled}}' <container>`**—it returns `true` if the kernel cgroup OOM Killer terminated the container, and `false` if a user or daemon sent `SIGKILL`.

### Q5. How do you prevent a container with `--memory=1g` from using any swap space at all?

**Difficulty:** Beginner | **Answer:** Set **`--memory=1g --memory-swap=1g`**—because [`--memory-swap`](https://docs.docker.com/engine/containers/resource_constraints/#--memory-swap-details) represents the **combined `RAM + Swap` total**, setting both values equal leaves `0` bytes for swap.

### Q6. Which command displays real-time CPU%, memory usage, I/O, and PID counts for running containers?

**Difficulty:** Beginner | **Answer:** Run **[`docker stats`](https://docs.docker.com/reference/cli/docker/container/stats/)** for a live terminal dashboard across all running containers, or `docker stats --no-stream` to capture an instant one-shot snapshot for scripts.

### Q7. Can you update CPU or memory limits on a running container without stopping it?

**Difficulty:** Beginner | **Answer:** **Yes**—run **[`docker update --cpus="2" --memory="1g" --memory-swap="2g" <container>`](https://docs.docker.com/reference/cli/docker/container/update/)** to adjust Linux cgroup limits dynamically on a live container with zero restart downtime.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. Explain how Linux `cgroups` (v1 vs v2) work behind Docker's resource flags.

**Difficulty:** Beginner | **Answer:** While Linux **namespaces** isolate what a container *sees* (PIDs, network, mounts), Linux **[Control Groups (`cgroups`)](https://docs.docker.com/engine/containers/runmetrics/)** govern how much hardware a container *can consume* (RAM, CPU time, Block I/O, PID count).

- **Technical Explanation:** Modern Linux distributions (Ubuntu 22.04+, Debian 11+, RHEL 9+) run **cgroup v2**, which replaces cgroup v1's split per-resource folder hierarchy with a single unified hierarchy under `/sys/fs/cgroup/` and enables rootless container resource delegation plus accurate buffered page-cache/I/O accounting. Check which version `dockerd` uses via `docker info | grep -i "Cgroup Version"`.
- **Important Interview Points:** Always pair the classic one-sentence contrast: *Namespaces provide isolation (visibility); cgroups provide resource metering and limits.*

```bash
# Check active Cgroup version (1 or 2) and cgroup driver (systemd vs cgroupfs)
docker info --format 'Cgroup Version: {{.CgroupVersion}} | Driver: {{.CgroupDriver}}'
```

### Q9. Compare hard memory limits (`--memory`) and soft reservations (`--memory-reservation`).

**Difficulty:** Beginner | **Answer:** **[`--memory` (`-m`)](https://docs.docker.com/engine/containers/resource_constraints/#memory)** sets a strict **hard ceiling** that a container can never exceed without triggering OOM termination, whereas **`--memory-reservation`** sets a **soft target** that only reclaims container memory when the Linux host itself experiences memory pressure.

- **Technical Explanation:** Under normal conditions with ample free host RAM, a container configured with `--memory=1g --memory-reservation=512m` can freely burst up to `1g`. If host RAM becomes scarce, the kernel aggressively shrinks the container's reclaimable memory back toward `512m`, while still killing it immediately if usage hits `1g`.
- **Important Interview Points:** Note the difference between exceeding `--cpus` (**throttled**—slows down) vs exceeding `--memory` (**killed** with `SIGKILL` / `Exit 137`).

```bash
# Allow bursting up to 1 GiB hard limit while targeting 512 MiB under host contention
docker run -d --name api --memory="1g" --memory-reservation="512m" myorg/api:1.0
```

### Q10. Compare `--cpus` and `--cpu-shares`, and explain why `--cpu-shares` appears to do nothing on an idle host.

**Difficulty:** Beginner | **Answer:** **[`--cpus="1.5"`](https://docs.docker.com/engine/containers/resource_constraints/#cpu)** enforces an **absolute hard CPU ceiling** (at most 1.5 cores worth of CPU time per second even if the host is idle), whereas **`--cpu-shares`** (`-c`, default `1024`) is a **relative proportional weight** evaluated **only when containers compete for 100% saturated CPUs**.

- **Technical Explanation:** If Container A has `--cpu-shares=2048` and Container B has `--cpu-shares=1024` on a busy single-core host, A gets `2/3` (`66%`) and B gets `1/3` (`33%`) of CPU cycles. However, if Container A is idle, Container B freely uses **100%** of the CPU! Use `--cpus` whenever you want predictable maximum CPU limits.
- **Important Interview Points:** Explaining that `--cpu-shares` never caps idle CPU capacity clears up one of the biggest Docker CPU misconceptions.

```bash
# Hard cap at 1.5 CPU cores vs relative 512 weight (half of default 1024) under contention
docker run -d --name worker-capped --cpus="1.5" myorg/worker:1.0
docker run -d --name batch-lowprio --cpu-shares=512 myorg/batch:1.0
```

### Q11. How do you read every column of `docker stats`, and why is `CPU %` sometimes over `100%`?

**Difficulty:** Beginner | **Answer:** **[`docker stats`](https://docs.docker.com/reference/cli/docker/container/stats/)** reports `CPU %`, `MEM USAGE / LIMIT`, `MEM %`, `NET I/O` (cumulative rx/tx bytes), `BLOCK I/O` (disk reads/writes), and `PIDS` (active process/thread count); `CPU %` scales per logical core (`100%` = 1 full core, so `250%` means 2.5 cores utilized on a multi-core host!).

- **Technical Explanation:** Notice `LIMIT` in `MEM USAGE / LIMIT`: if `--memory` was never set on a container, `LIMIT` equals the **entire physical RAM of the Linux host** (for example, `31.2GiB`), immediately revealing unguarded containers at risk of starving the server.
- **Important Interview Points:** Knowing why `CPU %` legitimately reads `400%` on an 8-core machine (4 full cores busy) prevents misdiagnosing normal multi-threaded workloads in interviews.

```bash
# Capture a formatted one-shot resource snapshot of all running containers
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.PIDs}}"
```

### Q12. Explain container `HEALTHCHECK` states (`starting`, `healthy`, `unhealthy`). Does standalone Docker restart `unhealthy` containers automatically?

**Difficulty:** Beginner | **Answer:** When a `HEALTHCHECK` is configured, a container begins in **`starting`** (grace window `start-period`), transitions to **`healthy`** on exit code `0`, and flips to **`unhealthy`** after `retries` consecutive non-zero probes—crucially, standalone Docker Engine **does NOT automatically restart** an `unhealthy` container!

- **Technical Explanation:** Docker `--restart` policies trigger **only when PID 1 actually exits/terminates**. If a deadlocked web server stays running as PID 1 while returning HTTP `500` to `HEALTHCHECK`, `docker ps` shows `Up 2 hours (unhealthy)` and emits a `health_status: unhealthy` event on `docker events`, leaving PID 1 alive unless Swarm mode or an external monitor acts on it.
- **Important Interview Points:** This is a classic trick question—state explicitly that `--restart=always` restarts **exited** containers, **not** running `unhealthy` containers on standalone Docker Engine!

```bash
# Run Nginx with CLI healthcheck flags and inspect health log output
docker run -d --name web \
  --health-cmd="wget -qO- http://127.0.0.1:80/ >/dev/null || exit 1" \
  --health-interval=10s --health-retries=3 --health-start-period=5s nginx:1.27-alpine
docker inspect --format '{{json .State.Health}}' web
```

### Q13. How do Docker `--restart` policies behave when a container gets OOM-killed (`Exit Code 137`)?

**Difficulty:** Beginner | **Answer:** Because an OOM kill terminates PID 1 with non-zero **`Exit Code 137`**, containers running under **`--restart=on-failure[:max-retries]`**, **`always`**, or **`unless-stopped`** are **automatically restarted** by `dockerd` with exponential backoff delays (`100ms`, `200ms`, `400ms`... up to `1m`).

- **Technical Explanation:** Unbounded `always` or `unless-stopped` on a container with a startup memory leak can cause an endless **OOM crash-loop** (`Restarting (137) 5 seconds ago`). Using `--restart=on-failure:5` caps automatic restarts at 5 consecutive non-zero exits so runaway crash-loops stop cleanly after alerting, and `docker inspect -f '{{.RestartCount}}' <container>` reveals how many times it bounced.
- **Important Interview Points:** Mention exponential restart backoff + `RestartCount` inspection via `docker inspect` when diagnosing crash-looping containers.

```bash
# Cap automatic crash-loop restarts at 5 attempts on non-zero exit codes
docker run -d --name parser --memory="256m" --restart=on-failure:5 myorg/parser:1.0
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. Explain `--memory-swap` behavior in detail across all four flag combinations.

**Difficulty:** Intermediate | **Answer:** **[`--memory-swap`](https://docs.docker.com/engine/containers/resource_constraints/#--memory-swap-details)** defines the **sum of physical RAM plus disk swap** (`RAM + Swap`), not swap alone, and requires `--memory` to be set alongside it.

- **Technical Explanation:** Four rules govern `--memory-swap`: (1) if omitted while `--memory=512m` is set, Docker defaults `--memory-swap` to **`2x` `--memory` (`1024m`)**, granting `512m` swap; (2) setting `--memory-swap` **equal** to `--memory` (`512m` and `512m`) grants **`0` swap**; (3) setting `--memory-swap=768m` with `--memory=512m` grants `256m` swap; and (4) `--memory-swap=-1` allows unlimited host swap. For latency-sensitive APIs and caches (Redis), disabling container swap (`--memory-swap` == `--memory`) avoids severe disk-thrashing tail latencies before OOM triggers.
- **Important Interview Points:** Candidates frequently think `--memory=512m --memory-swap=512m` gives `512m` of swap on top of `512m` RAM—correcting that (`512m - 512m = 0` swap!) immediately impresses interviewers.

```bash
# Strictly cap container at 512 MiB RAM with ZERO swap allowed
docker run -d --name redis --memory="512m" --memory-swap="512m" redis:7-alpine
```

### Q15. Trace exactly what happens in the Linux kernel when a container breaches its `--memory` limit.

**Difficulty:** Intermediate | **Answer:** When a container's non-reclaimable anonymous memory (RSS) cannot fit inside `--memory` (and any allowed swap is exhausted) even after evicting clean filesystem page cache, the kernel invokes the **cgroup OOM Killer**, sends **`SIGKILL` (`9`)** to the highest `oom_score` process inside that cgroup, logs an OOM event in `dmesg` and `docker events`, and records `OOMKilled: true` with `ExitCode: 137`.

- **Technical Explanation:** Notice the kernel tries hard *not* to kill the container prematurely: first it reclaims clean page-cache buffers belonging to that cgroup. Only when hard allocations (`malloc` / heap growth) still exceed `memory.max` does it kill the container process—leaving all sibling containers and host daemons completely unharmed!
- **Important Interview Points:** Mention kernel page-cache reclamation *before* OOM triggers, plus checking both `docker inspect` (`State.OOMKilled`) and host `dmesg -T | grep -i oom`.

```bash
# Watch real-time container OOM and die events directly from the Docker daemon
docker events --filter 'event=oom' --filter 'event=die'
```

### Q16. Why is `--oom-kill-disable` dangerous if used without `--memory`?

**Difficulty:** Intermediate | **Answer:** Passing **[`--oom-kill-disable`](https://docs.docker.com/engine/containers/resource_constraints/#--oom-kill-disable)** tells the Linux kernel never to OOM-kill processes inside that container; if `--memory` is omitted, a memory leak in that container can exhaust **100% of host RAM**, forcing the global kernel OOM Killer to kill critical **Linux host processes** (`sshd`, `systemd`, `dockerd`)!

- **Technical Explanation:** Even *with* `--memory=512m --oom-kill-disable`, when the container hits `512m` and cannot get OOM-killed, its processes **hang/freeze indefinitely** waiting for memory pages inside kernel space (`D` uninterruptible sleep state). Therefore, Docker best practice is almost never disabling the OOM killer; instead, right-size `--memory` and tune `--oom-score-adj` only when prioritizing critical infrastructure containers over batch containers.
- **Important Interview Points:** Clearly state the two failure modes: without `-m` it kills the **host OS**; with `-m` it **freezes/deadlocks** the container instead of failing fast.

### Q17. Compare `--cpus="2"` and `--cpuset-cpus="0,1"`. When do you need CPU pinning?

**Difficulty:** Intermediate | **Answer:** **`--cpus="2"`** grants up to 2 cores worth of CPU time scheduled flexibly across *any* available host CPU cores, whereas **`--cpuset-cpus="0,1"`** restricts container threads via **CPU affinity** to execute **exclusively on physical/logical cores `0` and `1`**.

- **Technical Explanation:** Under `--cpus="2"` on a 16-core server, the Linux CFS scheduler may migrate container threads across cores 0..15 every few milliseconds, invalidating L1/L2 CPU caches and crossing dual-socket NUMA memory boundaries. High-frequency trading, media encoding, or dedicated database containers combine `--cpuset-cpus="0,1"` (and `--cpuset-mems="0"`) to guarantee cache locality and isolate noisy neighbors onto separate physical cores.
- **Important Interview Points:** `--cpus` = *how much* CPU time; `--cpuset-cpus` = *which exact* physical CPU cores.

```bash
# Pin latency-critical engine strictly to CPU cores 2 and 3
docker run -d --name engine --cpuset-cpus="2,3" --memory="2g" myorg/engine:1.0
```

### Q18. What is `--pids-limit`, and how does it stop a container fork bomb from crashing the Linux host?

**Difficulty:** Intermediate | **Answer:** **[`--pids-limit=<N>`](https://docs.docker.com/reference/cli/docker/container/run/#pids-limit)** enforces `pids.max` on the container's cgroup, capping the total combined number of **processes and OS threads** the container can spawn so a runaway fork loop fails locally with `Resource temporarily unavailable` (`EAGAIN`) instead of exhausting the Linux host's global PID table (`kernel.pid_max`).

- **Technical Explanation:** Because all containers share a **single Linux kernel**, an unconstrained container executing `:(){ :|:& };:` or leaking thousands of Java/Python worker threads can exhaust host-wide PID slots—preventing administrators from even running `ssh` or `ps` on the host! Setting `--pids-limit=200` (or `pids_limit` globally in `/etc/docker/daemon.json`) isolates PID exhaustion strictly inside the offending container.
- **Important Interview Points:** Remember Linux counts **every OS thread (`LWP`) as a task/PID** in `pids.max`—so size `--pids-limit` high enough for multi-threaded runtimes like JVM or Go (`200`–`500`, not `10`!).

```bash
# Cap container at 200 total processes + threads to contain fork bombs or thread leaks
docker run -d --name untrusted-worker --pids-limit=200 --memory="512m" myorg/worker:1.0
```

### Q19. How does `docker update` work on live containers, and what is the common `--memory-swap` error trap?

**Difficulty:** Intermediate | **Answer:** **[`docker update`](https://docs.docker.com/reference/cli/docker/container/update/)** writes updated CPU, memory, or `--restart` policy values straight into the running container's Linux cgroup files without stopping PID 1, provided any new `--memory` ceiling remains **less than or equal to** the container's active `--memory-swap` limit!

- **Technical Explanation:** If a container originally started with `--memory=512m` (which implicitly set `--memory-swap=1024m`), running `docker update --memory=2g web` alone fails with `Memory limit should be smaller than already set memoryswap limit`. Passing **both** flags together (`docker update --memory=2g --memory-swap=2g web`) updates both cgroup limits cleanly in one atomic operation.
- **Important Interview Points:** Note what `docker update` *can* change live (CPU, memory, swap, blkio-weight, restart policy) vs what it *cannot* change (ports, volumes, env vars, image—those require recreating the container).

```bash
# Raise RAM to 2 GiB (zero swap), cap CPU at 2 cores, and update restart policy live
docker update --memory="2g" --memory-swap="2g" --cpus="2" --restart=unless-stopped web
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. How does `--cpus="1.5"` map to Linux CFS `--cpu-period` and `--cpu-quota` in `/sys/fs/cgroup/`, and why can CPU throttling spike latency?

**Difficulty:** Advanced | **Answer:** Docker translates `--cpus="1.5"` into a **100ms Completely Fair Scheduler (CFS) window** (`--cpu-period=100000` microseconds) and a **150ms CPU time budget** (`--cpu-quota=150000` microseconds, written as `150000 100000` in cgroup v2 `cpu.max`).

- **Technical Explanation:** Because CPU time is summed across **all** container threads simultaneously, if an 8-thread Node/Java/Go app bursts across 4 cores at once, it burns its entire `150ms` budget in just `37.5ms` of wall-clock time (`4 * 37.5ms = 150ms`)—and the kernel **freezes (throttles) every thread in that container for the remaining `62.5ms`** until the next `100ms` window starts! That explains why multi-threaded apps can suffer severe p99 latency spikes even when average 1-minute `docker stats` CPU looks low (`50%`).
- **Important Interview Points:** Explaining multi-threaded CFS quota exhaustion + `nr_throttled` inside `/sys/fs/cgroup/cpu.stat` is a senior-caliber answer rarely missed by top interviewers.

```bash
# Check cgroup v2 CPU quota (cpu.max) and throttling counters (nr_throttled) inside container
docker exec api sh -c 'cat /sys/fs/cgroup/cpu.max && grep throttled /sys/fs/cgroup/cpu.stat'
```

### Q21. Why do unconfigured JVM, Node.js, or Python worker pools frequently get OOM-killed inside containers?

**Difficulty:** Advanced | **Answer:** Standard Linux pseudo-files inside a container (`/proc/meminfo`, `/proc/cpuinfo`, `free -m`, `nproc`) still report the **underlying physical host's total RAM and CPU cores** rather than the container's cgroup limits, tricking non-cgroup-aware apps into over-allocating heap or spawning too many worker processes!

- **Technical Explanation:** On a 64 GiB, 32-core host, a Gunicorn formula `workers = 2 * CPU + 1` spawns 65 worker processes inside a `512m` container and triggers instant OOM `Exit 137`; similarly, Node.js V8 or older JVM configs must align heap ceilings beneath `--memory`. Modern JDKs (`Java 11/17/21+`) enable `-XX:+UseContainerSupport` by default (`-XX:MaxRAMPercentage=75.0`), leaving 25% headroom for off-heap metaspace, thread stacks, and native buffers, while Node 20+ honors cgroup memory or `NODE_OPTIONS="--max-old-space-size=384"`.
- **Important Interview Points:** Always leave `20–25%` off-heap headroom between language runtime heap max (`384m`) and Docker `--memory` (`512m`) so native C libraries and thread stacks don't trigger cgroup OOM!

```bash
# Notice free -m inside a 256m-limited container still prints total HOST memory!
docker run --rm --memory="256m" alpine sh -c 'free -m && cat /sys/fs/cgroup/memory.max'
```

### Q22. How does Docker limit disk Block I/O (`--device-write-bps`, `--device-read-iops`), and why did cgroup v1 struggle with buffered writes?

**Difficulty:** Advanced | **Answer:** Docker restricts per-device disk throughput and IOPS using **`--device-read-bps`**, **`--device-write-bps`**, **`--device-read-iops`**, and **`--device-write-iops`** (mapped to `io.max` in cgroup v2), preventing a log-heavy or backup container from saturating NVMe/SSD queues.

- **Technical Explanation:** Under legacy **cgroup v1**, `--device-write-bps` throttled **Direct I/O (`O_DIRECT`)** reliably, whereas standard buffered `write()` calls landed in global kernel page cache and were flushed asynchronously by host `kworker` threads outside the container's blkio cgroup! Unified **cgroup v2** links memory and I/O controllers together so asynchronous writeback flushing is properly charged and throttled against the originating container.
- **Important Interview Points:** Mentioning Direct I/O (`oflag=direct`) vs buffered page-cache writeback in cgroup v2 demonstrates genuine production Linux storage understanding.

```bash
# Throttle container writes on /dev/sda to 20 MiB/s and 500 write IOPS
docker run --rm --device-write-bps /dev/sda:20mb --device-write-iops /dev/sda:500 \
  alpine dd if=/dev/zero of=/tmp/test.bin bs=1M count=60 oflag=direct
```

### Q23. How do `--shm-size` and `--ulimit` prevent subtle database, browser, and high-concurrency crashes in Docker?

**Difficulty:** Advanced | **Answer:** Docker mounts `/dev/shm` (`tmpfs` shared memory) at a conservative **`64m` default** regardless of `--memory`—requiring **`--shm-size="512m"`** (or `1g`) for PostgreSQL parallel queries, PyTorch DataLoaders, and headless Chromium—while **`--ulimit nofile=65536:65536`** controls per-container open file/socket descriptors.

- **Technical Explanation:** When PostgreSQL or headless Chrome exceeds `64m` in `/dev/shm`, it crashes with `Bus error (core dumped)` or `No space left on device` even when gigabytes of `--memory` remain free! Note that every byte written to `/dev/shm` resides in RAM and **counts directly against the container's `--memory` cgroup quota**.
- **Important Interview Points:** Connecting `Bus error` in Chromium/PyTorch/Postgres containers to Docker's `64m` `/dev/shm` default is an unforgettable real-world debugging insight.

```bash
# Expand /dev/shm to 512 MiB and set soft:hard open file descriptor limits
docker run -d --name proxy --memory="1g" --shm-size="512m" \
  --ulimit nofile=65536:65536 nginx:1.27-alpine
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q24. Scenario: Your payment container exited overnight with `Exited (137)`. Management asks whether someone manually killed it (`docker stop`/`kill`) or if it ran out of RAM. How do you prove the exact cause?

**Difficulty:** Intermediate | **Answer:** Inspect the container's state JSON via **`docker inspect -f 'OOM={{.State.OOMKilled}} Exit={{.State.ExitCode}} Finished={{.State.FinishedAt}}' <container>`**, and corroborate with host kernel **`dmesg -T | grep -i -E 'killed process|oom'`** or `journalctl -k`.

- **Technical Explanation:** Both `docker kill` (or `docker stop` hitting its 10s `SIGKILL` timeout when PID 1 ignores `SIGTERM`) **and** the Linux OOM Killer produce `Exit Code 137`. However, **only** kernel cgroup memory exhaustion flips `.State.OOMKilled` to `true` and writes `Memory cgroup out of memory: Killed process <PID>` into the Linux kernel ring buffer (`dmesg`).
- **Important Interview Points:** Never assume `137` automatically equals OOM—always check `.State.OOMKilled` (`true` = OOM; `false` = external `SIGKILL` or `docker stop` timeout after ignoring `SIGTERM`).

```bash
# Definitively distinguish OOM kill (OOM=true) from manual SIGKILL / stop timeout (OOM=false)
docker inspect -f 'OOM={{.State.OOMKilled}} Exit={{.State.ExitCode}}' payment-api
sudo dmesg -T | grep -i "memory cgroup out of memory" | tail -n 5
```

### Q25. Scenario: A runaway report-generation container is pegging all 8 host CPUs at `800%` and eating `85%` of host RAM, starving your live API container on the same server. How do you stabilize the server without killing the report job?

**Difficulty:** Intermediate | **Answer:** Identify the culprit immediately with **`docker stats --no-stream`**, clamp its live CPU and memory cgroups dynamically using **`docker update --cpus="1.0" --cpu-shares=256 --memory="2g" --memory-swap="3g" <report_container>`**, and then bake those limits permanently into `compose.yaml` or your run command.

- **Technical Explanation:** Note that if the report container is *currently* holding `6 GiB` RSS in RAM, trying to drop `--memory` below its active RSS (`2g`) will either fail kernel write validation or immediately trigger OOM inside that cgroup—so inspect its live `MEM USAGE` in `docker stats` first, set `--memory` slightly above current RSS to prevent further growth while immediately throttling CPU (`--cpus="1.0"`), and tighten `--memory` permanently after the job finishes!
- **Important Interview Points:** Mentioning checking current `MEM USAGE` *before* clamping `--memory` lower on a live job shows seasoned operational judgment.

```bash
# Check live RSS first, then throttle runaway CPU & cap further RAM growth immediately
docker stats --no-stream report-worker
docker update --cpus="1.0" --cpu-shares=256 --memory="4g" --memory-swap="4g" report-worker
```

### Q26. Scenario: You run `docker update --memory 2g cache` on a container originally launched with `-m 512m`, and Docker rejects it with `Memory limit should be smaller than already set memoryswap limit`. Why, and what fixes it?

**Difficulty:** Intermediate | **Answer:** When `cache` originally started with `-m 512m` and no `--memory-swap` flag, Docker automatically set `memory-swap` to `2x 512m = 1024m`; raising `--memory` to `2g` (`2048m`) violates the kernel rule `memory <= memory-swap` unless you update **both** flags together: `docker update --memory 2g --memory-swap 2g cache` (or `4g`).

- **Technical Explanation:** Inspect the active swap ceiling anytime via `docker inspect -f '{{.HostConfig.Memory}} / {{.HostConfig.MemorySwap}}' cache` (printed in bytes). Updating both ceilings simultaneously satisfies cgroup controller validation in a single step.
- **Important Interview Points:** Frequent hands-on troubleshooting question—always pass `--memory-swap` whenever raising `--memory` via `docker update`.

```bash
# Inspect current Memory vs MemorySwap (bytes), then raise both ceilings together
docker inspect -f 'RAM={{.HostConfig.Memory}} SwapTotal={{.HostConfig.MemorySwap}}' cache
docker update --memory="2g" --memory-swap="2g" cache
```

### Q27. Scenario: An HTTP service capped at `--cpus="0.5"` averages only `20%` CPU in `docker stats`, yet clients suffer `200ms` latency stalls under bursty traffic. How do you prove and fix Docker CPU throttling?

**Difficulty:** Advanced | **Answer:** Inspect `/sys/fs/cgroup/cpu.stat` inside the container (or the container's cgroup directory on the host) for rapidly climbing **`nr_throttled`** and **`throttled_usec`** counters—proving multi-threaded bursts exhaust the `50ms` per `100ms` CFS slice early—and raise `--cpus` (for example, `--cpus="1.5"` with `--cpu-shares=512`) while matching app worker thread counts to the CPU quota.

- **Technical Explanation:** Average CPU utilization over 1-second or 60-second windows hides micro-bursts happening inside `100ms` CFS intervals: 4 worker threads waking simultaneously on an incoming request burn `50ms` of CPU budget in `12.5ms` wall time and sit frozen for `87.5ms`! Giving burst headroom via `--cpus="1.5"` while lowering `--cpu-shares` protects host contention without inducing artificial CFS stalls.
- **Important Interview Points:** Contrast `docker stats` (macro average CPU %) with `cpu.stat` `nr_throttled` (micro-window CFS stalls).

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q28. Does `MEM USAGE` in `docker stats` include Linux filesystem page cache, and can page cache cause a false OOM kill?

**Difficulty:** Intermediate | **Answer:** Linux cgroups track both anonymous process memory (RSS/heap) and file-backed page cache, though modern Docker CLI (`docker stats`) subtracts reclaimable `inactive_file` cache so displayed `MEM USAGE` closely reflects active working-set memory—and clean page cache **never causes an OOM kill** because the kernel evicts clean cached file pages automatically under pressure.

- **Technical Explanation:** Beginners running `dd` or reading large log files inside a container often worry when raw cgroup `memory.current` climbs near `memory.max`, when in reality the kernel simply uses spare quota for disk read caching and drops those cached pages transparently the instant the app needs heap RAM.
- **Important Interview Points:** Distinguish **reclaimable page cache** (evicted safely) from **anonymous RSS / `tmpfs` `/dev/shm`** (cannot be evicted without swap -> triggers OOM).

### Q29. What happens if you run `docker run --cpus="8"` on a Linux host that only has `4` CPU cores?

**Difficulty:** Beginner | **Answer:** Docker Engine **immediately rejects** the command before creating the container with `Error response from daemon: range of CPUs is from 0.01 to 4.00, as there are only 4 CPUs available`.

- **Technical Explanation:** Unlike `--memory` (where Docker technically allows setting `-m` higher than free RAM or overcommitting sum of containers across a host), Docker validates `--cpus` strictly against the host's online logical CPU count (`nproc`). Note, however, that you *can* run four separate containers each with `--cpus="2"` on a 4-core host (overcommitting aggregate limits across containers).
- **Important Interview Points:** Distinguish *single-container validation* (`--cpus` cannot exceed host CPUs) from *multi-container overcommit* (sum of `--cpus` across 10 containers can exceed host CPUs and shares fairly under contention).

### Q30. What essential resource and reliability flags should every production container configure?

**Difficulty:** Beginner | **Answer:** Every production container should define **`--memory`** + **`--memory-swap`** (hard RAM & swap ceiling), **`--cpus`** (burst ceiling), **`--pids-limit`** (fork/thread leak cap), **`--restart=unless-stopped`** (or `on-failure:5`), a **`HEALTHCHECK`**, and bounded **log rotation** (`--log-opt max-size=10m --log-opt max-file=3`) so neither RAM, CPU, PIDs, nor `/var/lib/docker/containers` logs can starve the host.

- **Technical Explanation:** Forgetting log rotation alongside CPU/RAM limits is a classic production blind spot: an unconstrained `json-file` log from a noisy container can fill `100%` of the host root disk (`/var/lib/docker`) and bring down every container on the box just as surely as a memory leak!
- **Important Interview Points:** Tying CPU + RAM + PIDs + Disk Log Rotation together into one concise production checklist leaves a strong closing impression.

```bash
# Production-hardened resource & stability baseline for a standalone container
docker run -d --name prod-api \
  --memory="512m" --memory-swap="512m" \
  --cpus="1.5" --pids-limit=200 \
  --restart=unless-stopped \
  --log-driver json-file --log-opt max-size=10m --log-opt max-file=3 \
  myorg/api:1.4.0
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 11. Registry & Docker Hub](./11_Docker_Registry_and_Docker_Hub.md) | [➡️ Next: 13. Docker Security](./13_Docker_Security.md)

</div>

</div>
