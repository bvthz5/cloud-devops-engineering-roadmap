# 06 — VFS Filesystem Internals and Deep Kernel Tracing (`ftrace`, `perf`, `eBPF`)

"Everything is a file" on Linux is made possible by the **Virtual Filesystem Switch (VFS)**—an object-oriented abstraction layer inside the kernel that lets identical syscalls (`open`, `read`, `write`, `stat`) seamlessly operate on `ext4`, `xfs`, `btrfs`, `nfs`, `overlayfs`, sockets, pipes, and `/proc`. When performance degrades inside VFS, the page cache, or any kernel subsystem, modern Linux engineers rely on three native kernel observability layers: **`ftrace`**, **`perf`**, and **`eBPF`**.

---

## 1. Virtual Filesystem Switch (VFS) Core Data Structures

When a process opens `/var/log/app.log`, the kernel connects four fundamental VFS objects together:

```text
  Process (struct task_struct)
    └── files (struct files_struct)
          └── fd_array[3] ──► struct file (Per-open-FD state: f_pos, f_flags, f_op)
                                  │
                                  ▼  f_path.dentry
                              struct dentry ("app.log" — Path namespace + dcache)
                                  │
                                  ▼  d_inode (Multiple hard-link dentries -> 1 inode)
                              struct inode (Metadata: i_ino, mode, uid, size, i_mapping)
                                  │                    │
                                  ▼  i_sb              ▼  i_mapping (struct address_space)
                              struct super_block    Page Cache (4 KB RAM pages of file data)
                              (Mounted ext4/xfs)
```

| VFS Structure | Kernel Header | What It Represents | Key Fields & Operations |
| :--- | :--- | :--- | :--- |
| **`struct super_block`** | `<linux/fs.h>` | One **mounted filesystem** instance | Block size (`s_blocksize`), root dentry (`s_root`), dirty inode list, `super_operations` (`statfs`, `sync_fs`) |
| **`struct inode`** | `<linux/fs.h>` | One **unique file or directory** on disk/RAM | Inode number (`i_ino`), permissions (`i_mode`), UID/GID, size (`i_size`), timestamps, `i_nlink`, `inode_operations` (`lookup`, `create`, `unlink`). **Does NOT store the filename!** |
| **`struct dentry`** | `<linux/dcache.h>` | One **directory entry** binding a filename to an inode | Name string (`d_name`), parent pointer (`d_parent`), target `d_inode`, hash linkages for fast path lookup |
| **`struct file`** | `<linux/fs.h>` | One **open file description** created by `open()` | Current byte offset (`f_pos`), flags (`O_RDONLY`, `O_APPEND`), credentials, `file_operations` (`.read`, `.write`, `.mmap`) |

> **Why Deleting an Open File Does Not Free Disk Space Immediately:** `unlink()` removes the `dentry` and decrements `inode->i_nlink` to `0`. However, as long as any running process holds an open `struct file` referencing that `inode` (`i_count > 0`), the VFS retains the inode and data blocks on disk until the final `close()` occurs.

---

## 2. Dentry Cache (`dcache`), Inode Cache, and Page Cache

Path resolution (`/usr/local/bin/envoy`) would require dozens of slow disk reads per syscall if not heavily cached in RAM:

- **Dentry Cache (`dcache`)**: Hash table in SLUB kernel memory caching resolved path components. Also caches **negative dentries** (paths that returned `ENOENT`), accelerating repeated lookups of missing library paths (`LD_LIBRARY_PATH`).
- **Inode Cache (`icache`)**: Keeps recently accessed `struct inode` objects (`ext4_inode_cache`, `xfs_inode`) resident in slab memory.
- **Page Cache (`struct address_space`)**: Unified kernel RAM cache mapping `(inode, file_offset)` -> 4 KB physical pages via an XArray radix tree. Both `read()`/`write()` and `mmap()` share the exact same physical pages, ensuring coherence.

### Dirty Page Writeback Mechanics

When a process calls `write()`, the kernel copies data into the **Page Cache**, marks the pages **dirty**, and returns immediately (asynchronous buffered I/O). Background kernel writeback threads (`kworker/flush-*`) flush dirty pages to disk asynchronously based on sysctl thresholds:

| Sysctl Parameter | Default (Typical) | Behavior |
| :--- | :--- | :--- |
| `vm.dirty_background_ratio` | `10` (% of available RAM) | Background `flush` threads begin asynchronous writeback |
| `vm.dirty_ratio` | `20` (% of available RAM) | Processes performing `write()` are **synchronously throttled** until dirty pages drop |
| `vm.dirty_expire_centisecs` | `3000` (30 seconds) | Dirty pages older than 30s are forced to disk on next wakeup |
| `vm.vfs_cache_pressure` | `100` | Controls tendency to reclaim `dcache`/`icache` vs page cache (`>100` reclaims dcache aggressively) |

Inspect live cache & slab usage:

```bash
# View Page Cache and SReclaimable (dcache + icache)
cat /proc/meminfo | grep -E "Cached|Dirty|Writeback|SReclaimable"

# Inspect top kernel slab caches in real time
sudo slabtop -s c
```

---

## 3. Kernel Tracing Stack Overview

```text
  Observability Tools:    ftrace / trace-cmd        perf                bpftrace / libbpf (eBPF)
                                 │                   │                             │
  Kernel Instrumentation:  ──────┴───────────────────┴─────────────────────────────┴──────
                           [ Tracepoints ]  [ Kprobes / Fentry ]  [ Uprobes ]  [ Hardware PMU ]
                               (Static)        (Dynamic Kernel)    (User Space)  (CPU Counters)
```

---

## 4. `ftrace`: Built-In Kernel Function Tracer

**`ftrace`** is built directly into every modern Linux kernel with zero external dependencies and exposes a file-based control API via `tracefs` at **`/sys/kernel/tracing`** (historically `/sys/kernel/debug/tracing`).

### Core `tracefs` Control Files

- `available_tracers`: Supported tracers (`nop`, `function`, `function_graph`, `blk`, `wakeup`).
- `current_tracer`: Selects active tracer (`nop` disables function tracing).
- `set_ftrace_filter`: Limits tracing to specific kernel function names (supports globs like `vfs_*`).
- `set_ftrace_pid`: Traces only a single PID to minimize overhead.
- `tracing_on`: Master switch (`1` enabled, `0` paused).
- `trace` / `trace_pipe`: Snapshot output (`trace`) vs streaming blocking consumer (`trace_pipe`).
- `events/`: Static kernel tracepoints (e.g., `events/syscalls/sys_enter_openat/enable`).

### Practical `ftrace` Workflow

```bash
cd /sys/kernel/tracing

# 1. Reset any previous tracing state
echo 0 > tracing_on
echo nop > current_tracer
echo > set_ftrace_filter
echo > trace

# 2. Trace VFS read call graph with microsecond execution durations
echo function_graph > current_tracer
echo vfs_read > set_graph_function
echo 1 > tracing_on

# Run a quick workload in another shell or inline, then stop
head -n 1 /etc/hostname > /dev/null
echo 0 > tracing_on

# 3. Read formatted kernel call tree
head -n 30 trace

# 4. Always clean up after tracing!
echo nop > current_tracer
echo > set_graph_function
```

> **Pro Tip:** In production, use **`trace-cmd`** (the CLI wrapper for `ftrace`) to record cleanly without manual file manipulation: `sudo trace-cmd record -p function_graph -g vfs_read -F cat /etc/hostname && trace-cmd report`.

---

## 5. `perf`: Hardware PMU Counters, Probes, and Flame Graphs

**`perf`** taps directly into the CPU's Hardware Performance Monitoring Unit (PMU) plus kernel software events, tracepoints, `kprobes`, and user-space `uprobes`.

```bash
# 1. Measure CPU cycles, instructions, IPC, cache misses, and branch misses
perf stat -d ./my_server_benchmark

# 2. Live top-like view of hottest kernel + user-space functions
sudo perf top -g

# 3. Sample all CPUs at 99 Hz with DWARF/frame-pointer call stacks for 30s
sudo perf record -F 99 -a -g -- sleep 30

# 4. Inspect interactive TUI report
sudo perf report --stdio | head -n 40

# 5. Trace syscalls like strace with far lower overhead (uses raw_syscalls tracepoint)
sudo perf trace -p <PID>

# 6. Dynamic kprobe: count every kernel vfs_open() call without modifying kernel code
sudo perf probe --add vfs_open
sudo perf stat -e probe:vfs_open -a sleep 5
sudo perf probe --del probe:vfs_open
```

### Generating CPU Flame Graphs with `perf`

```bash
# Capture stack traces and collapse into Brendan Gregg's FlameGraph SVG
sudo perf record -F 99 -a -g -- sleep 30
sudo perf script | stackcollapse-perf.pl | flamegraph.pl > cpu_flamegraph.svg
```

Wide plateaus at the top of a flame graph immediately expose which user-space or kernel functions consume the largest fraction of on-CPU time.

---

## 6. `eBPF`: Safe In-Kernel Programmability

**eBPF (Extended Berkeley Packet Filter)** lets you run sandboxed, event-driven mini-programs inside the Linux kernel at native machine-code speed—without writing risky C kernel modules or rebooting.

### eBPF Execution Pipeline

```text
  User Space (C / bpftrace)
        │  clang -target bpf -O2 -g
        ▼
  eBPF Bytecode (.o) ──► bpf(BPF_PROG_LOAD) syscall
                               │
                               ▼
  ┌──────────────────────────────────────────────────────────┐
  │ 1. In-Kernel Verifier (Static Safety Prover)             │
  │    - Proves bounded termination (no infinite loops)      │
  │    - Rejects uninitialized reads / out-of-bounds pointers│
  │    - Enforces valid helper calls & stack <= 512 bytes    │
  └────────────────────────────┬─────────────────────────────┘
                               ▼
  ┌──────────────────────────────────────────────────────────┐
  │ 2. In-Kernel JIT Compiler -> Native x86_64 / arm64 code  │
  └────────────────────────────┬─────────────────────────────┘
                               ▼
  Attached Hooks: kprobe / tracepoint / fentry / uprobe / XDP / tc / LSM
                               │
                               ▼
  BPF Maps (Hash, Array, RingBuf, Per-CPU) ◄──► User-space reader / exporter
```

### Key eBPF Hook Types

- **Tracing**: `kprobe`/`kretprobe` (any kernel function), `fentry`/`fexit` (ultra-fast trampoline hooks), `tracepoint` (stable kernel ABI), `uprobe` (user binaries/shared libraries like `libssl.so`).
- **Networking**: **XDP** (eXpress Data Path—drops/redirects packets at NIC driver level *before* `sk_buff` allocation, handling >20 Mpps/core), `tc` (Traffic Control), socket filters.
- **Security**: `LSM` (Linux Security Module hooks for runtime container enforcement—used by Cilium Tetragon & Falco).

### `bpftrace` Production One-Liners

```bash
# 1. Trace every file opened system-wide with PID, process name, and filename
sudo bpftrace -e 'tracepoint:syscalls:sys_enter_openat {
    printf("%-6d %-16s %s\n", pid, comm, str(args->filename));
}'

# 2. Build a live latency histogram (ns) of VFS read calls
sudo bpftrace -e '
  kprobe:vfs_read { @start[tid] = nsecs; }
  kretprobe:vfs_read /@start[tid]/ {
      @read_latency_ns = hist(nsecs - @start[tid]);
      delete(@start[tid]);
  }'

# 3. Count syscalls grouped by process name every 5 seconds
sudo bpftrace -e 'tracepoint:raw_syscalls:sys_enter { @[comm] = count(); }'
```

### `libbpf` + CO-RE (Compile Once – Run Everywhere)

Older BCC tools shipped an entire Clang/LLVM compiler onto production servers and required `linux-headers` on every node. Modern production eBPF agents (Cilium, Falco, Pixie, Datadog) use **`libbpf` + CO-RE**:
- The kernel exports its exact internal struct layouts via **BTF (BPF Type Format)** at `/sys/kernel/btf/vmlinux`.
- Engineers compile their eBPF C program **once** on a CI server using `vmlinux.h` (`bpftool btf dump file /sys/kernel/btf/vmlinux format c > vmlinux.h`).
- At load time on any target Linux host, `libbpf` reads `/sys/kernel/btf/vmlinux` and automatically relocates struct field offsets so a single tiny binary works seamlessly across kernel versions `5.4` through `6.12+`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Kernel Module and Device Driver Development](./05-Kernel-Module-and-Device-Driver-Development.md) | [Index](../../../README.md) | [07 - Real-World Scenarios →](./07-Real-World-Scenarios.md) |
