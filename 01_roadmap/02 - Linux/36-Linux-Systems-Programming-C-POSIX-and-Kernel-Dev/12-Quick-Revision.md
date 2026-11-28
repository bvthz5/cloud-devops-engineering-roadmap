# 12 — Quick Revision Cheat Sheet: Linux Systems Programming & Kernel Dev

A high-density reference for C/POSIX system calls, concurrency, `epoll`, kernel source layout, custom kernel compilation, device drivers, VFS internals, and kernel tracing.

---

## 1. C Toolchain, Debugging & Sanitizers

```bash
# Strict production compile
gcc -std=c17 -Wall -Wextra -Werror -g -O2 -D_FORTIFY_SOURCE=2 app.c -o app

# Debug build with AddressSanitizer + UndefinedBehaviorSanitizer (UAF, leaks, overflows)
gcc -std=c17 -Wall -Wextra -g3 -O1 -fno-omit-frame-pointer -fsanitize=address,undefined app.c -o app_asan

# Data-race detection for pthreads (cannot combine with ASan)
gcc -std=c17 -Wall -Wextra -g -O1 -pthread -fsanitize=thread app.c -o app_tsan

# Valgrind full leak & uninitialized-read check
valgrind --leak-check=full --show-leak-kinds=all --track-origins=yes ./app

# Binary & shared library inspection
ldd ./app                      # Shared library dependencies
nm -D ./libfoo.so              # Exported dynamic symbols
readelf -h -d ./app            # ELF headers & RPATH/RUNPATH
coredumpctl gdb ./app          # Open latest core dump in GDB -> `bt full`, `thread apply all bt`
```

---

## 2. POSIX System Calls, `pthreads`, IPC & `epoll` Reference

| Domain | Key Syscalls / APIs | Critical Rules to Remember |
| :--- | :--- | :--- |
| **File I/O** | `open`, `read`, `write`, `close`, `lseek`, `fstat` | Define `#define _POSIX_C_SOURCE 200809L` first; loop `write()` for partial writes & `EINTR`; check return value before `errno` |
| **Processes** | `fork`, `execve`/`execvp`, `waitpid`, `sigaction` | `fork()` uses Copy-on-Write; `fflush(NULL)` before `fork()`; reap zombies with `while (waitpid(-1, &st, WNOHANG) > 0)` in `SIGCHLD` |
| **Threads** | `pthread_create`, `pthread_join`, `pthread_detach`, `pthread_mutex_t`, `pthread_cond_t`, `sem_t` | Compile with `-pthread`; ALWAYS wrap `pthread_cond_wait()` in a `while (!cond)` loop; prevent AB-BA deadlocks with consistent lock order |
| **IPC** | `pipe`, `mkfifo`, `shm_open`+`mmap`, `mq_open`, `socket(AF_UNIX)` | Close unused `pipe()` ends; `shm_open`+`mmap` is zero-copy (needs manual locking); `AF_UNIX` supports `SCM_RIGHTS` & `SO_PEERCRED` |
| **Sockets & `epoll`** | `socket`, `setsockopt(SO_REUSEADDR)`, `bind`, `listen`, `accept`, `epoll_create1`, `epoll_ctl`, `epoll_wait` | Use `htons`/`inet_pton`; `epoll` is $O(1)$ per ready FD; `EPOLLET` requires `O_NONBLOCK` + draining loops until `EAGAIN`/`EWOULDBLOCK` |

---

## 3. Linux Kernel Source Tree Map (`kernel.org`)

| Directory | Subsystem | Directory | Subsystem |
| :--- | :--- | :--- | :--- |
| `arch/` | CPU arch code (`x86/`, `arm64/`, `riscv/`) | `include/` | Kernel (`linux/`) & User ABI (`uapi/`) headers |
| `kernel/` | Scheduler (`sched/`), signals, `bpf/`, `trace/` | `block/` | `blk-mq` block layer & I/O schedulers |
| `mm/` | Buddy allocator, SLUB, page cache, OOM killer | `security/` | LSMs (SELinux, AppArmor, Landlock) |
| `fs/` | VFS core (`dcache.c`, `inode.c`), `ext4`, `xfs` | `ipc/` | POSIX `mqueue`, SysV `shm`/`sem`/`msg` |
| `net/` | `sk_buff`, TCP/IP, Netfilter, `AF_UNIX`, XDP | `scripts/` | Kbuild, Kconfig, `scripts/config`, `sign-file` |
| `drivers/` | Hardware & virtio drivers (>60% of tree) | `tools/` | `tools/perf`, `bpftool`, `testing/selftests` |

---

## 4. Custom Kernel Compilation & Safe GRUB Rollback

```bash
cp -v /boot/config-$(uname -r) .config
scripts/config --disable SYSTEM_TRUSTED_KEYS --disable SYSTEM_REVOCATION_KEYS
scripts/config --set-str CONFIG_LOCALVERSION "-custom"
make olddefconfig && make menuconfig          # or `make localmodconfig` for fast VM build
make -j$(nproc)                               # Build arch/x86/boot/bzImage + .ko modules
sudo make INSTALL_MOD_STRIP=1 modules_install # -> /lib/modules/<ver>/
sudo make install                             # -> /boot/vmlinuz-<ver>
sudo update-initramfs -c -k <ver> && sudo update-grub   # Debian/Ubuntu (dracut + grub2-mkconfig on RHEL)
sudo grub-reboot "<Advanced...custom>"        # One-shot safe boot (auto-reverts on hard reset!)
```

---

## 5. Out-of-Tree LKM & Character Device Driver Lifecycle

```text
  Init Sequence:   alloc_chrdev_region() -> cdev_init() -> cdev_add() -> class_create() -> device_create()
  Exit Sequence:   device_destroy() -> class_destroy() -> cdev_del() -> unregister_chrdev_region()
```

- **Must-Haves**: `MODULE_LICENSE("GPL")`, Kbuild `Makefile` (`obj-m += mod.o`), `copy_to_user()`/`copy_from_user()` (NEVER direct `__user` deref!).
- **Locking Rule**: Use `struct mutex` in process context whenever code may sleep (`copy_*_user`, `GFP_KERNEL`); use `spinlock_t` ONLY for non-sleeping / atomic / IRQ sections.
- **Commands**: `make`, `modinfo ./mod.ko` (check `vermagic`), `sudo insmod ./mod.ko`, `lsmod`, `dmesg -wT`, `sudo rmmod mod`, `cat /proc/sys/kernel/tainted`.

---

## 6. VFS Internals & Kernel Tracing (`ftrace`, `perf`, `eBPF`)

- **VFS Chain**: `task_struct -> files_struct -> fd -> struct file (f_pos, f_op) -> struct dentry (filename, dcache) -> struct inode (metadata, i_mapping -> Page Cache) -> struct super_block (mounted FS)`.
- **Slab / Cache Inspection**: `sudo slabtop -s c`, `grep -E "Cached|Dirty|SReclaimable" /proc/meminfo`, `vm.vfs_cache_pressure`, `vm.dirty_ratio`.

```bash
# ftrace (via /sys/kernel/tracing)
echo function_graph > /sys/kernel/tracing/current_tracer
echo vfs_read > /sys/kernel/tracing/set_graph_function
echo 1 > /sys/kernel/tracing/tracing_on && head -n 20 /sys/kernel/tracing/trace_pipe
echo 0 > /sys/kernel/tracing/tracing_on && echo nop > /sys/kernel/tracing/current_tracer

# perf (PMU stats, sampling, syscall trace, Flame Graphs)
perf stat -d ./app
sudo perf record -F 99 -a -g -- sleep 30 && sudo perf report
sudo perf trace -e openat -p <PID>

# eBPF / bpftrace (Verifier + JIT + BTF CO-RE /sys/kernel/btf/vmlinux)
sudo bpftrace -e 'tracepoint:syscalls:sys_enter_openat { printf("%d %s %s\n", pid, comm, str(args->filename)); }'
sudo bpftrace -e 'kprobe:vfs_read { @s[tid]=nsecs; } kretprobe:vfs_read /@s[tid]/ { @ns=hist(nsecs-@s[tid]); delete(@s[tid]); }'
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Section (03 - Networking) →](../../03%20-%20Networking/01-OSI-and-TCPIP-Models/01-OSI-7-Layer-Reference-Model.md) |
