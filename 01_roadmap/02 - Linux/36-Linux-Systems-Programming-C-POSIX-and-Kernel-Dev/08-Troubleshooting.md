# 08 — Troubleshooting C Programs, `pthreads`, and Linux Kernel Modules

Diagnosing crashes across Ring 3 (segmentation faults, heap corruption, multithreaded deadlocks) and Ring 0 (module load rejections, kernel Oopses) requires methodical tooling rather than guesswork.

---

## 1. Segmentation Faults (`SIGSEGV`) and Core Dumps with `gdb`

A `SIGSEGV` (exit code `139` = `128 + 11`) occurs when a process accesses an unmapped virtual address (NULL dereference, dangling pointer), writes to read-only memory (string literals), or overflows its stack (infinite recursion).

### Enabling and Analyzing Core Dumps

```bash
# 1. Compile with full debug symbols
gcc -std=c17 -Wall -Wextra -g3 -O0 server.c -o server

# 2. Enable unlimited core dump size in current shell
ulimit -c unlimited
cat /proc/sys/kernel/core_pattern   # Check if systemd-coredump handles dumps

# 3. Inspect dumps managed by systemd-coredump
coredumpctl list
coredumpctl gdb ./server            # Automatically opens latest dump in GDB

# 4. Or load a standalone core file manually
gdb ./server ./core.12345
```

### Essential GDB Post-Mortem Commands

```gdb
(gdb) bt full                  # Full stack backtrace with all local variables
(gdb) frame 2                  # Switch to caller stack frame #2
(gdb) list                     # Show C source lines around crash point
(gdb) info registers rip rsp   # Inspect instruction pointer and stack pointer
(gdb) p *conn_ptr              # Dereference and print struct contents
(gdb) x/16bx buf               # Hex dump 16 bytes at buf
(gdb) info proc mappings       # Check if crashing address lies in valid VMA
```

---

## 2. Memory Leaks, Buffer Overflows, and Use-After-Free (`ASan` & `valgrind`)

Heap corruption bugs often corrupt unrelated memory silently and crash much later. Use **AddressSanitizer (ASan)** during development/CI (~2x slowdown, catches stack/heap/global overflows & UAF instantly) and **Valgrind** when you cannot recompile a binary (~15–20x slowdown).

```bash
# Method A: AddressSanitizer + UndefinedBehaviorSanitizer (Fastest, Best for CI)
gcc -std=c17 -Wall -Wextra -g -O1 -fno-omit-frame-pointer \
    -fsanitize=address,undefined app.c -o app_asan
./app_asan
# ASan prints exact stack traces for:
#   - heap-use-after-free (freed at X, accessed at Y)
#   - heap-buffer-overflow / stack-buffer-overflow
#   - LeakSanitizer: detected memory leaks

# Method B: Valgrind Memcheck (Zero recompilation needed; compile with -g)
valgrind --leak-check=full --show-leak-kinds=all \
         --track-origins=yes --error-exitcode=1 ./app
```

| Error Pattern | Typical Root Cause | Fix |
| :--- | :--- | :--- |
| `Invalid write of size 1` | Missing `+ 1` for `\0` terminator in `malloc(strlen(s))` | Allocate `strlen(s) + 1` |
| `Heap-use-after-free` | Pointer used after `free(ptr)` | Set `ptr = NULL` immediately after `free()` |
| `Definitely lost` | Lost last pointer to heap block before `free()` | Ensure cleanup on all error-return branches |
| `Conditional jump depends on uninitialised value` | Reading uninitialized stack/heap bytes | Use `calloc()` or `memset()` / `= {0}` |

---

## 3. Deadlocks and Data Races in `pthreads`

### Symptom
Process stops responding while CPU usage drops to **0%**. Classic cause: **AB-BA Lock Ordering Inversion** (Thread 1 holds Mutex A waiting on B; Thread 2 holds Mutex B waiting on A) or forgetting `pthread_mutex_unlock()` on an early `return`.

### Live Deadlock Inspection with `gdb`

```bash
# Attach non-destructively to the hung multithreaded PID
sudo gdb -p <PID>

(gdb) info threads              # List all active threads
(gdb) thread apply all bt       # Print stack traces of EVERY thread!
# Look for threads stuck inside __lll_lock_wait / futex_wait
(gdb) thread 2
(gdb) frame 3
(gdb) p mutex_b.__data.__owner  # Reveals the exact Kernel TID holding mutex_b!
(gdb) detach
(gdb) quit
```

### Catching Data Races Automatically with ThreadSanitizer (TSan)

```bash
gcc -std=c17 -Wall -Wextra -g -O1 -pthread -fsanitize=thread race.c -o race_tsan
./race_tsan
# Reports exact conflicting read/write lines and locking state!
# (Note: ASan and TSan cannot be enabled simultaneously in the same binary.)
```

---

## 4. Kernel Module Load Failures & Version Magic (`vermagic`) Mismatch

| Error Message on `insmod` | Root Cause | Diagnostic & Fix |
| :--- | :--- | :--- |
| `Invalid module format` (`ENOEXEC`) | **`vermagic` mismatch**: `.ko` compiled against different kernel headers/config (`SMP`, `PREEMPT`, GCC version) than `uname -r` | Compare `modinfo ./mod.ko \| grep vermagic` vs `uname -r`; install exact `linux-headers-$(uname -r)` and recompile |
| `Required key not available` (`EKEYREJECTED`) | **UEFI Secure Boot** enforces kernel module lockdown (`CONFIG_MODULE_SIG_FORCE`), rejecting unsigned out-of-tree `.ko` files | Sign module with a MOK key (`mokutil --import` + `scripts/sign-file sha256`) or disable Secure Boot in dev VM |
| `Unknown symbol in module` (`ENOENT`) | Missing dependency module OR calling `EXPORT_SYMBOL_GPL` function without `MODULE_LICENSE("GPL")` | Check `dmesg \| tail` for exact missing symbol; load dependency via `modprobe` or add `MODULE_LICENSE("GPL")` |
| `Device or resource busy` on `rmmod` | Module reference count `> 0` (a process still holds `/dev/mychardev` open) | Check `lsmod \| grep mychardev` and close open FDs (`lsof /dev/mychardev`) |

---

## 5. Kernel Oops, Panics, and Taint Flags

- **Kernel Oops**: A severe non-fatal kernel fault (e.g., NULL pointer dereference in a driver during process context). The kernel kills the offending task, dumps CPU registers and a call trace to `dmesg`, and marks the kernel **tainted (`D`)**. The host may remain unstable.
- **Kernel Panic** (`Kernel panic - not syncing`): Fatal error inside an interrupt handler, PID 1 (`init`), or when `kernel.panic_on_oops=1` is set. The kernel halts immediately to prevent silent disk corruption.

### Decoding Oops Logs & Kernel Taint Flags

```bash
# 1. Inspect raw kernel taint bitmask (0 = clean, untainted kernel)
cat /proc/sys/kernel/tainted

# 2. Decode exact human-readable taint flags
#    Common flags: P = Proprietary module, O = Out-of-tree module,
#                  E = Unsigned module, D = Kernel Oops occurred, W = Kernel WARNING
dmesg | grep -iE "taint|BUG:|Oops:|Call Trace:" -A 20

# 3. Map raw kernel hex offsets (myfunc+0x34/0x80) back to exact C source line numbers
./scripts/decode_stacktrace.sh /usr/lib/debug/boot/vmlinux-$(uname -r) < oops.log
```

> **Production Crash Capture:** Configure **`kdump` + `kexec`** on production servers so a Kernel Panic boots a minimal capture kernel and saves full RAM to `/var/crash/vmcore` for offline analysis with the `crash` utility.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real-World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview Q&A →](./09-Interview-QA.md) |
