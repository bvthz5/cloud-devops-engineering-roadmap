# 09 — Interview Q&A: Linux Systems Programming, POSIX, and Kernel Internals

Twelve deep technical interview questions commonly asked for Staff Linux Systems Engineer, SRE, Infrastructure Engineer, and Kernel Developer roles.

---

### Q1: Trace what happens step by step when a C program calls `read(fd, buf, 4096)` on Linux x86_64.
**Answer:**
1. Application invokes glibc's `read()` wrapper in Ring 3.
2. glibc loads syscall number `__NR_read` (`0`) into `rax` and arguments into `rdi`, `rsi`, `rdx`, then executes the CPU `syscall` instruction.
3. The CPU switches to Ring 0, jumps to the kernel entry stub (`entry_SYSCALL_64`), saves user registers, and dispatches `sys_call_table[0]` (`__x64_sys_read`).
4. VFS resolves `fd` in `current->files` to a `struct file`, verifies read permissions, and invokes `file->f_op->read_iter()`.
5. If the data resides in the **Page Cache**, the kernel copies bytes directly to user space via `copy_to_user()` (enforcing SMAP safety). On a cache miss, the filesystem submits a block I/O request via `blk-mq`, sleeps the task until the disk IRQ completes, populates the page cache, and then copies to `buf`.
6. Kernel returns bytes read (or negative `-errno`) in `rax` and executes `sysret`. glibc translates negative values into `errno` and returns `-1`.

---

### Q2: How does `fork()` avoid copying gigabytes of parent memory, and why must you be careful with `stdio` buffers?
**Answer:**
`fork()` uses **Copy-on-Write (CoW)**. Instead of duplicating physical RAM frames, the kernel clones only the page tables and marks shared pages read-only in both parent and child. Only when either process *writes* to a page does the CPU raise a minor page fault, prompting the kernel to allocate and copy just that single 4 KB page.
Because `libc` buffers `stdout` in user-space RAM (block-buffered when redirected to a pipe/file), calling `fork()` without `fflush(NULL)` first copies the unflushed buffer into the child—causing both parent and child to output duplicate lines when they later flush or exit.

---

### Q3: What is the difference between a Zombie process and an Orphan process, and how do you prevent zombies reliably in a C daemon?
**Answer:**
- An **Orphan** is a running child whose parent died; the kernel immediately reparents it to PID 1 (`systemd`) or the nearest subreaper, which reaps it upon exit.
- A **Zombie (`Z`)** is an already-terminated child whose exit status has not yet been collected by its still-running parent. It holds no RAM, only a `task_struct` PID slot; `kill -9` cannot remove it.
- **Prevention:** Register a `SIGCHLD` handler via `sigaction()` that saves `errno` and loops `while (waitpid(-1, NULL, WNOHANG) > 0) {}` (looping is mandatory because POSIX signals are coalesced, not queued). Alternatively, set `SA_NOCLDWAIT` or ignore `SIGCHLD` explicitly (`SIG_IGN`) if exit codes are not needed.

---

### Q4: Why must `pthread_cond_wait()` ALWAYS be placed inside a `while` loop rather than an `if` statement?
**Answer:**
Two reasons:
1. **Spurious wakeups**: POSIX explicitly permits the OS/futex subsystem to wake a waiting thread even when no thread called `pthread_cond_signal()` or `pthread_cond_broadcast()`.
2. **Stolen wakeups**: Between the moment a producer signals and the awakened consumer re-acquires the mutex, another consumer thread may run first, acquire the mutex, and empty the queue.
Checking `while (queue_is_empty)` guarantees the predicate is genuinely true while holding the mutex before proceeding.

---

### Q5: Compare `select()`, `poll()`, and `epoll`. What critical mistake breaks Edge-Triggered (`EPOLLET`) servers?
**Answer:**
- `select()` copies fixed bitmaps (`FD_SETSIZE = 1024`) into kernel space on every call and scans $O(N)$ FDs.
- `poll()` removes the 1024 FD cap but still copies the full array and performs an $O(N)$ scan per invocation.
- `epoll` persists the monitored FD set inside a kernel red-black tree and maintains an $O(1)$ ready list populated directly by socket wake-up callbacks, scaling cleanly to hundreds of thousands of connections.
- **Edge-Triggered (`EPOLLET`) pitfall:** `EPOLLET` fires only on state transitions. If a server reads only 1 KB when 4 KB arrived and goes back to `epoll_wait()`, it will **never be notified again** for the remaining 3 KB (connection hangs forever). Edge-triggered FDs **must** be `O_NONBLOCK` and read/accepted in a loop until `errno == EAGAIN || errno == EWOULDBLOCK`.

---

### Q6: When would you choose POSIX Shared Memory (`shm_open` + `mmap`) over Unix Domain Sockets (`AF_UNIX`), and what is the trade-off?
**Answer:**
- **POSIX Shared Memory** maps identical physical RAM frames into multiple processes, enabling **zero-copy** IPC at memory-bus bandwidth and sub-microsecond latency (ideal for IPC ring buffers, video frames, high-frequency telemetry). **Trade-off:** Zero built-in synchronization or message framing—you must coordinate access manually with process-shared mutexes, named semaphores, or lock-free atomics, and buggy writers can corrupt shared state.
- **Unix Domain Sockets (`AF_UNIX`)** involve kernel buffer copies, yet offer clean full-duplex framing, backpressure, `epoll` integration, kernel-verified credentials (`SO_PEERCRED`), and file descriptor passing (`SCM_RIGHTS`).

---

### Q7: Explain the exact relationship between `struct file`, `struct dentry`, `struct inode`, and `struct super_block` in Linux VFS.
**Answer:**
- **`struct super_block`**: Represents a mounted filesystem instance (e.g., `/dev/nvme0n1p2` mounted at `/`).
- **`struct inode`**: Represents one unique file's metadata and data block mapping (permissions, UID, size, timestamps, page cache pointer). It does **not** store the filename.
- **`struct dentry`**: Links a human-readable path component (filename) to an `inode` and builds the directory tree in `dcache`. Hard links are simply multiple `dentry` objects pointing to the **same `inode`**.
- **`struct file`**: Represents one process's *open handle* (`open()` call), storing its independent cursor offset (`f_pos`), access flags (`O_RDONLY`), and `file_operations` table. Two processes opening the same file get two `struct file` objects sharing one `dentry` and one `inode`.

---

### Q8: Why must kernel drivers NEVER call `memcpy()` directly on a pointer passed from user space?
**Answer:**
1. **Hardware Enforcement (SMAP)**: x86_64/arm64 CPUs with Supervisor Mode Access Prevention trigger an immediate kernel fault if Ring 0 directly accesses Ring 3 virtual addresses outside explicit helper routines.
2. **Security**: A malicious caller could pass a Ring 0 kernel address to `write()`/`read()`, tricking the driver into leaking kernel secrets or overwriting kernel code.
3. **Page Fault Handling**: User memory may be unmapped or swapped to disk; `copy_to_user()` / `copy_from_user()` register exception table entries so an invalid address returns `-EFAULT` cleanly instead of panicking the kernel.

---

### Q9: Contrast kernel `spinlock_t` and `struct mutex`. What happens if you call `copy_to_user()` while holding a spinlock?
**Answer:**
- A **`spinlock_t`** disables preemption and busy-waits on contention; it can be used in **interrupt/atomic context** as well as process context, and must be held only for brief non-blocking critical sections.
- A **`struct mutex`** puts contending tasks to sleep (yielding the CPU) and can **only** be used in process context.
- Calling `copy_to_user()` or `kmalloc(..., GFP_KERNEL)` while holding a spinlock can trigger a page fault or memory reclaim that puts the task to sleep while preemption is disabled—causing a fatal **`BUG: scheduling while atomic`** kernel crash (or hard CPU deadlock if an interrupt tries to acquire the same lock on that CPU).

---

### Q10: How does `eBPF` let engineers execute custom logic inside the Linux kernel safely without risking crashes like a buggy LKM?
**Answer:**
Every eBPF program loaded via `bpf()` passes through an **in-kernel static Verifier** before execution. The verifier simulates all possible execution paths to prove:
- The program always terminates (no unbounded loops).
- Every pointer dereference is bounds-checked and properly typed (no arbitrary kernel memory writes or NULL dereferences).
- Stack usage stays within 512 bytes and only approved kernel helper/kfunc APIs are called.
Once proven safe, the **JIT compiler** translates the bytecode into native machine instructions. Combined with **BTF + CO-RE (`libbpf`)**, one precompiled binary safely adapts to kernel struct layout differences across kernel versions with zero compiler dependencies in production.

---

### Q11: How do `ftrace`, `perf`, and `eBPF` differ, and when should you pick each?
**Answer:**
- **`ftrace`**: Built into every kernel via `/sys/kernel/tracing`; best for low-level call-graph tracing (`function_graph`) to inspect exact internal kernel function sequences and durations with zero extra tooling.
- **`perf`**: Best for statistical CPU profiling, hardware PMU microarchitecture metrics (IPC, L3 cache misses, branch mispredictions), and generating **CPU Flame Graphs** (`perf record -F 99 -a -g`).
- **`eBPF` (`bpftrace` / `libbpf`)**: Best for programmable in-kernel aggregation (latency histograms, filtering noisy events inside kernel space without streaming gigabytes to disk, continuous production telemetry, and XDP/LSM networking/security enforcement).

---

### Q12: What is `vermagic` in a Linux Kernel Module, and why do out-of-tree `.ko` files frequently fail to load after a minor kernel security update?
**Answer:**
`vermagic` (version magic) is a metadata string embedded into every `.ko` file by Kbuild encoding the exact kernel release version, SMP configuration, preemption model, and compiler ABI (`modinfo ./mod.ko`). Because Linux intentionally has **no stable internal kernel ABI**, even a minor kernel update can shift struct offsets inside `struct file` or `struct sk_buff`. The kernel rejects loading mismatched modules (`ENOEXEC: Invalid module format`) to prevent silent memory corruption. Production out-of-tree drivers use **DKMS** (Dynamic Kernel Module Support) to automatically rebuild `.ko` files whenever a new kernel package is installed.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands-On Practice →](./10-Hands-On-Practice.md) |
