# 07 — Real-World Systems Programming & Kernel Production Scenarios

Production failures in low-level Linux infrastructure rarely appear as clean stack traces—they surface as unexplained CPU spin loops, silent memory starvation inside kernel slabs, mysterious tail-latency spikes, or kernel panics. Below are four realistic engineering war stories and their exact diagnostic runbooks.

---

## Scenario 1: C10K `epoll` TCP Server Hitting `EMFILE` and Spinning at 100% CPU

### Incident Summary
A high-throughput C `epoll` proxy handling 12,000 concurrent connections suddenly freezes new connections while CPU pegs at **100% on the event-loop core**. Logs are flooded with thousands of lines per second: `accept() failed: Too many open files (EMFILE)`.

### Root Cause
1. The systemd service inherited a low per-process file descriptor limit (`LimitNOFILE=4096`), causing `accept()` to fail with `EMFILE` once active sockets + logs + epoll FDs reached 4,096.
2. In a **level-triggered** `epoll` loop, when `accept()` returns `EMFILE`, the pending client connection **remains inside the kernel's accept queue**. On the very next iteration, `epoll_wait()` immediately returns the listening socket as readable again—creating a tight 100% CPU busy-spin loop!

### Diagnosis & Production Resolution

```bash
# 1. Inspect live FD count vs hard/soft limits of the running process
PID=$(pgrep -x myproxy)
ls /proc/$PID/fd | wc -l
cat /proc/$PID/limits | grep "Max open files"

# 2. Check system-wide FD allocation (allocated / unused / max)
cat /proc/sys/fs/file-nr
sysctl fs.nr_open fs.file-max net.core.somaxconn
```

**Two-Layer Fix:**
1. **OS / systemd tuning**: Raise `fs.file-max`, `fs.nr_open` (e.g., `1048576`), `net.core.somaxconn=65535`, and set `LimitNOFILE=524288` in the systemd unit file.
2. **Defensive C Code (Reserve-FD Pattern)**: At server startup, keep one dummy `idle_fd = open("/dev/null", O_RDONLY | O_CLOEXEC)` open. When `accept()` fails with `EMFILE`, close `idle_fd`, call `accept()` to drain the queued socket and immediately `close()` it gracefully, then re-open `/dev/null` into `idle_fd` (or temporarily remove `listen_fd` from `epoll` with a backoff timer). This completely eliminates the 100% CPU busy-spin.

---

## Scenario 2: Dentry and Inode Slab Cache Exhaustion on a Build/API Node

### Incident Summary
A 64 GB RAM production server shows only 1.2 GB `available` memory, containers start getting OOM-killed, yet summing RSS across all user processes (`ps aux --sort=-rss`) accounts for less than 14 GB. Where did the missing ~48 GB of RAM go?

### Root Cause
A misconfigured sidecar daemon was calling `stat()` millions of times per hour on unique, non-existent temporary paths. Every failed path lookup created a **negative `struct dentry`** in kernel SLUB slab memory. Over days, `dentry` and `ext4_inode_cache` slabs ballooned to 42 GB of `SReclaimable` memory, causing extreme allocation latency under memory pressure.

### Diagnosis & Production Resolution

```bash
# 1. Check /proc/meminfo for runaway SReclaimable / Slab usage
grep -E "MemTotal|MemAvailable|Slab|SReclaimable|SUnreclaim" /proc/meminfo

# 2. Identify the exact bloated kernel slab cache
sudo slabtop -o -s c | head -n 15
# Look for massive active objects in: dentry, ext4_inode_cache, kmalloc-*

# 3. Inspect negative dentry counts
cat /proc/sys/fs/dentry-state
# Columns: nr_dentry  nr_unused  age_limit  want_pages  nr_negative  dummy
```

**Resolution:**
1. **Immediate emergency relief** (only when memory fragmentation threatens OOM—briefly slows path lookups):
   ```bash
   sudo sync && echo 2 | sudo tee /proc/sys/vm/drop_caches
   ```
   *(Value `2` frees reclaimable dentries & inodes without discarding the file page cache!)*
2. **Tuning & root fix**: Increase `vm.vfs_cache_pressure=200` in `/etc/sysctl.d/99-vfs.conf` so the kernel reclaims `dcache`/`icache` more aggressively relative to page cache, and fix the application generating unbounded non-existent path probes.

---

## Scenario 3: Tracing Hidden Kernel Latency Spikes with `ftrace` and `bpftrace`

### Incident Summary
A low-latency database service averages 1.8 ms write latency, yet every ~30 seconds its p99.9 latency spikes to **280 ms**. CPU utilization is under 25% and disk IOPS look normal on 1-minute averages.

### Diagnosis with `bpftrace` & `ftrace`

```bash
# 1. Measure vfs_write / ext4_sync_file tail latency in real time with bpftrace
sudo bpftrace -e '
  kprobe:vfs_fsync_range { @ts[tid] = nsecs; }
  kretprobe:vfs_fsync_range /@ts[tid]/ {
      $ms = (nsecs - @ts[tid]) / 1000000;
      if ($ms > 50) {
          printf("SLOW fsync: pid=%d comm=%s latency=%dms\n", pid, comm, $ms);
      }
      @fsync_ms = hist($ms);
      delete(@ts[tid]);
  }'

# 2. Pinpoint exact blocking kernel function using ftrace function_graph + threshold
cd /sys/kernel/tracing
echo 0 > tracing_on
echo function_graph > current_tracer
echo 50000 > tracing_thresh         # Only log functions taking > 50,000 us (50ms)
echo <DB_PID> > set_ftrace_pid
echo 1 > tracing_on
sleep 35
echo 0 > tracing_on
cat trace | head -n 40
# Cleanup: echo nop > current_tracer; echo 0 > tracing_thresh; echo > set_ftrace_pid
```

### Root Cause & Fix
`ftrace` revealed 240 ms stalls inside `balance_dirty_pages()` and `jbd2_log_wait_commit()`: the kernel accumulated gigabytes of dirty pages for 30 seconds (`vm.dirty_expire_centisecs=3000`) and then hit `vm.dirty_ratio`, synchronously throttling the database thread during a giant burst flush.

**Fix:** Lower `vm.dirty_background_bytes=67108864` (64 MB) and `vm.dirty_bytes=268435456` (256 MB) so dirty pages stream smoothly to NVMe continuously instead of bursting every 30 seconds.

---

## Scenario 4: Hardening an Out-of-Tree Driver Before Production Deployment

### Incident Summary
An engineering team wrote a custom hardware telemetry character driver. Under single-threaded unit tests it worked cleanly, but during a concurrent load test on a staging VM it triggered an instant kernel crash: `BUG: scheduling while atomic` followed by a kernel Oops on module unload.

### Root Causes Identified
1. **Sleeping inside a spinlock**: The driver used `spin_lock(&dev_lock)` around `copy_to_user()` and `kmalloc(size, GFP_KERNEL)`—both of which can sleep!
2. **Race on module unload (`rmmod`)**: `mychar_exit()` freed `kbuf` *before* calling `device_destroy()` and `cdev_del()`, letting an in-flight `read()` dereference freed memory.
3. **Unchecked `copy_from_user()`**: Ignoring the return value allowed truncated/invalid user pointers to corrupt internal buffer offsets.

### Hardening Checklist
- Replace `spin_lock()` with `mutex_lock_interruptible()` whenever sleeping calls (`copy_*_user`, `GFP_KERNEL`) execute inside the critical section.
- Teardown in **exact reverse order of initialization**: `device_destroy()` -> `class_destroy()` -> `cdev_del()` -> `unregister_chrdev_region()` -> `kfree()`.
- Always verify drivers inside a QEMU/KVM test kernel built with **`CONFIG_KASAN=y`** (Kernel AddressSanitizer), **`CONFIG_PROVE_LOCKING=y`** (`lockdep` deadlock/atomic-sleep detector), and **`CONFIG_DEBUG_KMEMLEAK=y`** before ever touching production hardware.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - VFS Filesystem Internals and Kernel Tracing](./06-VFS-Filesystem-Internals-and-Kernel-Tracing.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
