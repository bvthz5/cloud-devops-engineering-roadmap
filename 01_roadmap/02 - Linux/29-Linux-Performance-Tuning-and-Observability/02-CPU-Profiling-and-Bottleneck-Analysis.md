# 02 — CPU Profiling and Bottleneck Analysis

When an application experiences high latency, determining whether CPU is actively executing code, waiting on kernel locks, or stalled on disk I/O—and pinpointing the exact function burning cycles—is critical.

---

## 1. Demystifying Linux Load Average

```bash
uptime
# 10:45:01 up 42 days, 1 user,  load average: 8.50, 4.20, 2.10
```
The three numbers represent average system load over the last **1, 5, and 15 minutes**.
- **What is Load?** In Linux, load average is the count of tasks that are:
  1. Currently running on a CPU core (`R` state).
  2. Waiting in the CPU run queue ready to run (`R` state).
  3. **Waiting for uninterruptible disk or network I/O (`D` state)!**
- **Interpretation:** On an 8-core CPU server:
  - Load = `4.0`: System is 50% utilized.
  - Load = `8.0`: System is exactly at 100% capacity.
  - Load = `16.0`: System is saturated; processes are waiting in queue 50% of the time.

---

## 2. CPU Metric Breakdown (`mpstat -P ALL 1`)

```text
CPU    %usr   %nice    %sys %iowait   %irq   %soft  %steal  %guest  %idle
all   45.20    0.00   12.10   28.50   0.00    2.20    0.00    0.00  12.00
```
- **`%usr` (User Space):** Time executing user application code (Java, Python, Node.js). If high, optimize code or scale out.
- **`%sys` (Kernel System):** Time executing kernel system calls (network read/writes, memory allocations, context switches).
- **`%iowait` (I/O Wait):** CPU is idle, but threads are blocked waiting for disk I/O to complete. **High iowait means the disk is the bottleneck, NOT the CPU!**
- **`%steal`:** In virtual machines / cloud (AWS/GCP), % of time the hypervisor stole CPU cycles to serve other noisy neighbor VMs.

---

## 3. Pinpointing Rogue Processes (`pidstat -u 1`)

```bash
# Show top CPU-consuming processes every second with thread breakdowns
pidstat -u 1 5
```

---

## 4. Hardware Performance Counters & Call-Graph Profiling (`perf`)

Once `pidstat` identifies a hot process, **`perf`** (Linux's official kernel profiler) reveals *which exact C/Go/Java/kernel functions* consume CPU and whether the CPU is actually executing instructions or stalled waiting on L3 cache/RAM fetches.

```bash
# Install perf (Ubuntu: linux-tools-$(uname -r); RHEL/Rocky: perf)
sudo apt-get install -y linux-tools-common linux-tools-$(uname -r)

# 1. Hardware PMC counters for a command or running PID (watch IPC = insn per cycle!)
# IPC < 0.5 indicates memory/cache stalls; IPC > 1.5 indicates compute-bound execution
sudo perf stat -d -p <PID> -- sleep 10

# 2. Sample stack traces across all CPUs at 99 Hz (avoids lockstep 100Hz timer aliasing) for 30s
sudo perf record -F 99 -a -g -- sleep 30

# Or profile a single process with DWARF call graphs (works even without frame pointers)
sudo perf record -F 99 -p <PID> --call-graph dwarf -- sleep 30

# 3. Inspect top CPU hotspots interactively or as plain text
sudo perf report --stdio --no-children | head -n 45

# 4. Live real-time function profiler (like top, but per-function!)
sudo perf top -g
```

---

## 5. CPU Flame Graphs

Text stack traces from `perf report` can be thousands of lines long. **Flame Graphs** (invented by Brendan Gregg) collapse identical call stacks into an interactive SVG visualization where **box width = % of total CPU samples**:

```text
  Y-axis = Call Stack Depth (bottom = entry point, top = leaf function currently ON-CPU)
  ┌─────────────────────────┐
  │   crypto_sha256_update  │  ◄── Wide flat plateau at top = HOTTEST CPU BOTTLENECK!
  ├─────────────────────────┴──────────┐
  │           tls_encrypt_record       │  ┌────────────────┐
  ├────────────────────────────────────┴──┤  json_marshal  │
  │              handle_http_request      └────────────────┘
  ├─────────────────────────────────────────────────────────┐
  │                       main()                            │
  └─────────────────────────────────────────────────────────┘
  X-axis = Alphabetical stack sorting (NOT chronological time!)
```

```bash
# Generate an SVG Flame Graph from perf.data
git clone --depth 1 https://github.com/brendangregg/FlameGraph.git
sudo perf script | ./FlameGraph/stackcollapse-perf.pl | ./FlameGraph/flamegraph.pl > cpu-flame.svg
```

---

## 6. Built-In Kernel Function Tracing (`ftrace`)

**`ftrace`** is built directly into the Linux kernel (`/sys/kernel/tracing`, zero external packages needed) and excels at tracing exact kernel function durations and scheduling latencies.

```bash
# Inspect available kernel tracers (nop, function, function_graph, wakeup_rt, etc.)
sudo cat /sys/kernel/tracing/available_tracers

# Trace kernel VFS read calls with microsecond execution graphs
echo function_graph | sudo tee /sys/kernel/tracing/current_tracer
echo vfs_read       | sudo tee /sys/kernel/tracing/set_ftrace_filter
echo 1              | sudo tee /sys/kernel/tracing/tracing_on
sleep 2
echo 0              | sudo tee /sys/kernel/tracing/tracing_on

# Read the traced function graph, then ALWAYS reset to nop!
sudo head -n 40 /sys/kernel/tracing/trace
echo nop | sudo tee /sys/kernel/tracing/current_tracer
echo ""  | sudo tee /sys/kernel/tracing/set_ftrace_filter
```

---

## 7. Production-Safe eBPF Profiling with `bpftrace`

**`bpftrace`** compiles lightweight scripts into sandboxed, verifier-checked **eBPF** kernel bytecode with negligible overhead—making deep dynamic kernel & user-space tracing safe on live production servers.

```bash
# Install bpftrace
sudo apt-get install -y bpftrace

# 1. Count syscalls per process name (Press Ctrl+C after 5s for summary)
sudo bpftrace -e 'tracepoint:raw_syscalls:sys_enter { @[comm] = count(); }'

# 2. Trace every new process execution in real time (catches short-lived cron/script CPU spikes top misses!)
sudo bpftrace -e 'tracepoint:syscalls:sys_enter_execve { printf("%-16s %s\n", comm, str(args->filename)); }'

# 3. Sample kernel + user stack traces at 99 Hz to find CPU hotspots
sudo bpftrace -e 'profile:hz:99 /pid/ { @[kstack, ustack, comm] = count(); }'

# 4. Histogram of CPU scheduler run-queue latency (proves CPU saturation vs lock contention)
sudo bpftrace -e 'tracepoint:sched:sched_wakeup { @qtime[args->pid] = nsecs; }
  tracepoint:sched:sched_switch /@qtime[args->next_pid]/ {
    @usecs = hist((nsecs - @qtime[args->next_pid]) / 1000);
    delete(@qtime[args->next_pid]);
  }'
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Linux Performance Methodologies USE and RED](./01-Linux-Performance-Methodologies-USE-and-RED.md) | [Index](../../../README.md) | [03 - Memory Tuning Swap PageCache and OOM →](./03-Memory-Tuning-Swap-PageCache-and-OOM.md) |
