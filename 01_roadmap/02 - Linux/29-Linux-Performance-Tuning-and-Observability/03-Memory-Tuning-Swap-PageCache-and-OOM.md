# 03 — Memory Tuning: Swap, PageCache, Leak Profiling & OOM

Linux aggressively utilizes unused RAM for **PageCache** (caching disk reads and writes). A Linux server with "only 100MB free RAM" is usually completely healthy because the kernel will instantly reclaim PageCache when applications request memory.

---

## 1. Reading Memory with `free -h`

```text
               total        used        free      shared  buff/cache   available
Mem:            31Gi        18Gi       1.2Gi       512Mi        12Gi        12Gi
Swap:          8.0Gi       256Mi       7.7Gi
```
- **`used`:** Memory actively allocated by application processes (anonymous memory).
- **`buff/cache`:** Memory used by kernel to cache disk blocks and files.
- **`available`:** **The most important metric.** The amount of memory available to start new applications without swapping (Free + reclaimable PageCache).

---

## 2. Linux Swappiness (`vm.swappiness`)

`vm.swappiness` (range 0 to 100 or 200 in modern kernels) controls the kernel's preference to reclaim anonymous memory to swap vs reclaiming PageCache:
- `vm.swappiness = 60` (Default): Balanced.
- `vm.swappiness = 10` or `1`: Recommended for high-performance databases (PostgreSQL, MySQL, Redis, Elasticsearch). Prevents paging active application memory to slow disk while maintaining emergency swap headroom.

```bash
# Check current swappiness
cat /proc/sys/vm/swappiness

# Set swappiness permanently
echo "vm.swappiness = 10" | sudo tee /etc/sysctl.d/99-swappiness.conf
sudo sysctl -p /etc/sysctl.d/99-swappiness.conf
```

---

## 3. Process Memory Accounting (`pmap`, `/proc/<pid>/smaps`, `smem`)

Standard `ps`/`top` reports **RSS (Resident Set Size)**, which double-counts shared libraries (`glibc`, `libssl`) across every worker process—making 20 Nginx workers appear to consume 20x more shared RAM than they really do!

| Metric | Meaning | When to Use |
| :--- | :--- | :--- |
| **VSS / VSZ** | Total virtual address space mapped (includes untouched allocations) | Rarely reflects real RAM pressure. |
| **RSS** | Physical RAM pages resident (includes full size of shared libraries) | Quick process check, but overcounts multi-process apps. |
| **PSS (Proportional Set Size)** | Private RAM + `(Shared RAM / # of processes sharing it)` | **Best metric for summing real host memory usage.** |
| **USS (Unique Set Size)** | Private RAM strictly owned by this PID alone | **Exact RAM freed if you kill this process** — best for spotting memory leaks! |

```bash
# 1. Inspect detailed per-mapping memory breakdown (heap, stack, .so libs, anon mappings)
pmap -x <PID>

# 2. Read kernel-calculated RSS, PSS, Private_Dirty, and Swap directly from /proc
cat /proc/<PID>/smaps_rollup
grep -E "^(Size|Rss|Pss|Private_Dirty|Swap):" /proc/<PID>/smaps | head -n 30

# 3. Rank all processes accurately by USS and PSS (sudo apt install smem)
sudo smem -t -k -s uss -r | head -n 15
```

---

## 4. Kernel Slab Memory Analysis (`slabtop`)

If `free -h` shows low `available` RAM but the sum of all user processes' PSS does not explain it, the memory is inside the **Linux kernel slab allocator** (e.g., millions of cached `dentry` / `inode` structures from scanning millions of small files, or a kernel driver memory leak).

```bash
# Interactive real-time kernel slab cache inspector (-s c sorts by total cache size)
sudo slabtop -s c -o | head -n 25

# Check total reclaimable vs unreclaimable kernel slab memory
grep -iE "Slab|SReclaimable|SUnreclaim|PageTables" /proc/meminfo
```

---

## 5. Profiling Application Memory Leaks (`valgrind` & Live Tracking)

When an application's **USS / `Private_Dirty`** climbs relentlessly over hours until OOM kills it:

### Development / Staging Heap Leak Detection (`valgrind`)
For compiled C/C++/Rust binaries, **Valgrind Memcheck** tracks every `malloc`/`new`/`free` call to pinpoint the exact source file and line number leaking memory:
```bash
sudo apt-get install -y valgrind

# Run binary under Valgrind with full stack traces and origin tracking
valgrind --leak-check=full --show-leak-kinds=all --track-origins=yes --log-file=valgrind.log ./my_service --test
```
> **Note:** Valgrind slows execution by 10x–30x, so run it in staging/CI—never on live production traffic. For live production leak profiling without restarts, use eBPF (`memleak-bpfcc -p <PID>` from `bpfcc-tools`) or language-native profilers (`pprof` for Go, `tracemalloc` for Python, `jcmd` / JFR for JVM).

---

## 6. Investigating & Tuning the OOM Killer (`oom_score_adj`)

When RAM + Swap is 100% exhausted, the kernel Out-Of-Memory (OOM) killer selects a sacrificial process based on its `oom_score` (0–1000) and terminates it with `SIGKILL`.

```bash
# Check if OOM killer has triggered (kernel ring buffer & systemd journal)
sudo dmesg -T | grep -i -E 'killed process|oom_reaper|out of memory'
sudo journalctl -k | grep -i "killed process"

# Inspect a process's live OOM score and manual adjustment
cat /proc/<PID>/oom_score
cat /proc/<PID>/oom_score_adj
```

### Protecting Critical Daemons (`oom_score_adj`)
The kernel allows tuning `/proc/<pid>/oom_score_adj` between **`-1000`** (completely immune from OOM Killer) and **`+1000`** (first candidate killed):
- Protect SSH (`sshd`) and critical databases from being killed before runaway batch workers.
- Configure permanently inside a `systemd` unit drop-in (`sudo systemctl edit postgresql`):
  ```ini
  [Service]
  OOMScoreAdjust=-900
  ```
- Or apply immediately at runtime:
  ```bash
  echo -900 | sudo tee /proc/$(pgrep -o postgres)/oom_score_adj
  ```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - CPU Profiling and Bottleneck Analysis](./02-CPU-Profiling-and-Bottleneck-Analysis.md) | [Index](../../../README.md) | [04 - Disk IO Analysis and Storage Bottlenecks →](./04-Disk-IO-Analysis-and-Storage-Bottlenecks.md) |
