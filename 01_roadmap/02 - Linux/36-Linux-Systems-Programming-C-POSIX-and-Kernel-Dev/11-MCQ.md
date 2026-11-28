# 11 — Multiple Choice Questions: Linux Systems Programming, POSIX, and Kernel Dev

Test your mastery of C/POSIX system calls, process/thread concurrency, IPC, `epoll`, custom kernel compilation, device drivers, VFS internals, and kernel tracing.

---

### Q1. Where MUST a POSIX feature test macro such as `#define _POSIX_C_SOURCE 200809L` be placed in a C source file?
- [ ] A) Inside `main()` before calling any POSIX function
- [ ] B) After `#include <stdio.h>` and before `#include <unistd.h>`
- [ ] C) Before the very first `#include` directive in the translation unit
- [ ] D) Inside the `LDFLAGS` variable of the `Makefile`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: C</b><br>
System headers inspect feature test macros via <code>&lt;features.h&gt;</code> the first time any standard header is included. Defining <code>_POSIX_C_SOURCE</code> after any <code>#include</code> is ignored and leaves POSIX declarations hidden under strict ISO C flags like <code>-std=c17</code>.
</details>

---

### Q2. Why is it unsafe to check `errno != 0` to determine whether `read()` or `open()` failed?
- [ ] A) `errno` is deprecated in POSIX.1-2008
- [ ] B) Successful system calls do NOT reset `errno` back to `0`, so it may retain a stale error from an earlier failed call
- [ ] C) `errno` is shared across all threads without locking
- [ ] D) `read()` never sets `errno`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<code>errno</code> is thread-local, but POSIX specifies that successful calls do not clear it. Always check the function's return value (e.g., <code>&lt; 0</code> or <code>NULL</code>) first, and inspect <code>errno</code> only when failure is indicated.
</details>

---

### Q3. Immediately after `fork()` succeeds on Linux, how does the kernel handle the parent's physical RAM pages?
- [ ] A) It eagerly duplicates every physical RAM page before returning to user space
- [ ] B) It marks shared page table entries read-only with Copy-on-Write (CoW), copying an individual 4 KB page only when either process writes to it
- [ ] C) It swaps all parent pages to disk so the child gets clean RAM
- [ ] D) It shares writable memory permanently, identical to `pthread_create()`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Linux implements Copy-on-Write (CoW) in <code>fork()</code>, making process creation fast and memory-efficient, especially when the child immediately calls <code>execve()</code>.
</details>

---

### Q4. Why must a `SIGCHLD` signal handler loop `while (waitpid(-1, &status, WNOHANG) > 0)` instead of calling `waitpid()` only once?
- [ ] A) `waitpid()` only works when called twice in a row
- [ ] B) Standard POSIX signals are coalesced (not queued), so multiple simultaneous child exits may deliver only a single `SIGCHLD`
- [ ] C) `WNOHANG` forces `waitpid()` to return `-1` on the first call
- [ ] D) Otherwise `execvp()` fails in subsequent children

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
If multiple child processes exit while <code>SIGCHLD</code> is pending or blocked, only one signal is delivered. Looping with <code>WNOHANG</code> reaps every terminated child without blocking the handler.
</details>

---

### Q5. Why must `pthread_cond_wait(&cond, &mutex)` ALWAYS be wrapped in a `while (!predicate)` loop instead of an `if (!predicate)` block?
- [ ] A) Because `pthread_cond_wait()` does not re-acquire `mutex` before returning
- [ ] B) To guard against spurious wakeups and stolen wakeups where another thread consumes the condition before this thread runs
- [ ] C) Because C17 forbids calling `pthread` functions inside `if` blocks
- [ ] D) Because `pthread_cond_signal()` wakes up zero threads half the time

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
POSIX permits spurious wakeups, and even on legitimate wakeups another consumer thread may acquire the mutex first and invalidate the condition. Re-checking the predicate in a <code>while</code> loop guarantees correctness.
</details>

---

### Q6. Which Linux IPC mechanism provides the highest throughput and lowest latency (zero-copy) for bulk data exchange between unrelated local processes?
- [ ] A) Anonymous `pipe()`
- [ ] B) Named pipe (`mkfifo()`)
- [ ] C) POSIX Shared Memory (`shm_open()` + `mmap()`)
- [ ] D) Loopback TCP (`127.0.0.1`)

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: C</b><br>
<code>shm_open()</code> + <code>mmap(..., MAP_SHARED, ...)</code> maps the same physical RAM pages into both processes' address spaces, eliminating kernel-space buffer copies completely (though requiring explicit synchronization).
</details>

---

### Q7. When using `epoll` in Edge-Triggered (`EPOLLET`) mode on a TCP socket, which requirement is mandatory to prevent stalled connections?
- [ ] A) Keep the socket in blocking mode and read exactly 1 byte per event
- [ ] B) Set the socket to `O_NONBLOCK` and loop `read()`/`accept()` until it returns `-1` with `errno == EAGAIN || errno == EWOULDBLOCK`
- [ ] C) Limit total connections to `FD_SETSIZE` (1024)
- [ ] D) Re-register the socket with `EPOLL_CTL_ADD` after every read

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<code>EPOLLET</code> notifies only on state transitions. Failing to drain all buffered bytes/connections leaves remaining data unseen by future <code>epoll_wait()</code> calls, hanging the connection; non-blocking mode prevents the drain loop from blocking the event loop.
</details>

---

### Q8. In the official Linux kernel source tree (`kernel.org`), which directory contains the VFS layer and filesystem implementations like `ext4`, `xfs`, and `overlayfs`?
- [ ] A) `mm/`
- [ ] B) `block/`
- [ ] C) `fs/`
- [ ] D) `drivers/storage/`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: C</b><br>
<code>fs/</code> houses the VFS core (<code>open.c</code>, <code>dcache.c</code>, <code>inode.c</code>) and all filesystem implementations, whereas <code>block/</code> contains the block I/O layer and schedulers, and <code>mm/</code> contains memory management and the page cache.
</details>

---

### Q9. When testing a newly compiled custom Linux kernel on a remote server or VM, what is the safest GRUB command to boot into the custom kernel ONLY once so a hard reset falls back to the stock kernel?
- [ ] A) `sudo grub-set-default custom`
- [ ] B) `sudo grub-reboot "<menuentry>"`
- [ ] C) `sudo rm /boot/vmlinuz-old && sudo update-grub`
- [ ] D) `sudo insmod bzImage`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<code>grub-reboot</code> sets a one-time boot entry for the next reboot only. If the custom kernel panics, power-cycling automatically reverts to the stable default kernel.
</details>

---

### Q10. Why MUST a Linux character device driver use `copy_to_user()` / `copy_from_user()` instead of `memcpy()` when exchanging data with a user-space buffer?
- [ ] A) `memcpy()` does not exist in the Linux kernel
- [ ] B) Direct dereferencing violates CPU SMAP protections, bypasses address validation (security vulnerability), and panics the kernel on unmapped/swapped user pages
- [ ] C) `copy_to_user()` automatically compresses the buffer
- [ ] D) `memcpy()` only copies 4 bytes at a time

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
<code>copy_to_user()</code> and <code>copy_from_user()</code> validate user address ranges, temporarily handle SMAP safely, and register exception-table fixups so invalid user pointers cleanly return <code>-EFAULT</code> instead of crashing the kernel.
</details>

---

### Q11. What happens if a Linux kernel driver calls `copy_from_user()` or `kmalloc(4096, GFP_KERNEL)` while holding a `spinlock_t`?
- [ ] A) The kernel automatically upgrades the spinlock into a mutex
- [ ] B) It triggers a fatal `BUG: scheduling while atomic` error or CPU deadlock because code holding a spinlock is strictly forbidden from sleeping
- [ ] C) Performance improves by 2x
- [ ] D) Nothing; spinlocks and mutexes are interchangeable in kernel space

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Acquiring a spinlock disables preemption. Calling any function that may sleep (like <code>copy_from_user()</code> on a page fault or <code>GFP_KERNEL</code> memory allocation) while atomic violates kernel invariants and causes crashes or deadlocks. Use <code>struct mutex</code> in process context instead.
</details>

---

### Q12. In the Linux VFS layer, where is a file's human-readable name (e.g., `nginx.conf`) stored?
- [ ] A) Inside `struct super_block`
- [ ] B) Inside `struct inode`
- [ ] C) Inside `struct dentry`
- [ ] D) Inside `struct address_space`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: C</b><br>
<code>struct inode</code> stores metadata (permissions, size, UID/GID, timestamps, block mappings) but NOT the filename. <code>struct dentry</code> maps filename strings to inodes, which is how multiple hard links (multiple dentries) can point to one shared inode.
</details>

---

### Q13. Which component guarantees that an `eBPF` program cannot crash the Linux kernel with an infinite loop or out-of-bounds memory write?
- [ ] A) `gcc -Wall -Werror`
- [ ] B) The in-kernel eBPF Verifier during `bpf(BPF_PROG_LOAD)`
- [ ] C) `valgrind` running in user space
- [ ] D) `systemd-journald`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Before JIT compilation, the Linux kernel's eBPF Verifier performs static path analysis to prove termination, bounds-checked pointer accesses, valid helper usage, and stack safety, rejecting unsafe bytecode before it can ever run.
</details>

---

### Q14. `insmod ./mydriver.ko` fails immediately with `Invalid module format`. What is the most likely root cause?
- [ ] A) The file is missing `chmod +x` execute permissions
- [ ] B) A `vermagic` mismatch: the module was compiled against different kernel headers/configuration than the running `uname -r` kernel
- [ ] C) The module printed too many `pr_info()` messages
- [ ] D) `/dev/mydriver` was not created beforehand with `mknod`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
Kbuild stamps every <code>.ko</code> with a <code>vermagic</code> string matching the exact kernel version and build flags. If <code>modinfo ./mydriver.ko</code> does not match <code>uname -r</code>, the kernel refuses to load it with <code>ENOEXEC</code> (Invalid module format).
</details>

---

### Q15. Which `gcc` sanitizer combination catches heap use-after-free, buffer overflows, and memory leaks at runtime during C testing with only ~2x overhead?
- [ ] A) `-O3 -s`
- [ ] B) `-fsanitize=address,undefined -g -fno-omit-frame-pointer`
- [ ] C) `-static -nostdlib`
- [ ] D) `-E -S`

<details>
<summary><b>View Answer</b></summary>
<b>Correct Answer: B</b><br>
AddressSanitizer (<code>-fsanitize=address</code>, which includes LeakSanitizer on Linux) and UndefinedBehaviorSanitizer (<code>-fsanitize=undefined</code>) instrument memory operations to catch UAF, overflows, and leaks immediately with readable stack traces.
</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands-On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
