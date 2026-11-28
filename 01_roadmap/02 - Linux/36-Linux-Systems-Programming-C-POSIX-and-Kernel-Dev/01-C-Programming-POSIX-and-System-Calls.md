# 01 — C Programming, POSIX Standards, and Linux System Calls

Linux is written primarily in C, and every high-level runtime (Python, Go, Rust, Node.js, the JVM) ultimately talks to the Linux kernel through the C Application Binary Interface (ABI) and POSIX system calls. Understanding the GNU C toolchain, dynamic linking, POSIX feature test macros, and direct file I/O system calls is the foundation of systems engineering, performance tuning, and kernel development.

---

## 1. The Linux C Toolchain Architecture

Compiling a C program on Linux is a four-stage pipeline orchestrated by `gcc` (or `clang`):

```text
  app.c
    │
    ▼  1. Preprocessor (cpp / gcc -E)
    │     Expands #include, #define macros, strips comments -> app.i
    ▼  2. Compiler (cc1 / gcc -S)
    │     Translates C AST into target assembly (x86_64 / arm64) -> app.s
    ▼  3. Assembler (as / gcc -c)
    │     Assembles instructions into ELF relocatable object file -> app.o
    ▼  4. Linker (ld / gcc)
    │     Resolves external symbols, links libc / static / shared libs
    ▼
  ./app  (Executable and Linkable Format — ELF binary)
```

### Essential `gcc` Compiler Flags

| Flag | Purpose | When to Use |
| :--- | :--- | :--- |
| `-std=c17` | Enforces ISO C17 standard compliance | Always specify an explicit C standard |
| `-Wall -Wextra` | Enables standard and extra compiler warnings | Every build (development and CI) |
| `-Werror` | Treats all compiler warnings as build-failing errors | CI pipelines and strict production code |
| `-g` / `-g3` | Embeds DWARF debugging symbols (line numbers, macros) | Local debugging, `gdb`, `valgrind`, `perf` |
| `-O2` | Standard production optimization (inlining, loop opts) | Production releases |
| `-O0` | Disables optimizations for exact line-by-line stepping | Interactive `gdb` sessions |
| `-fsanitize=address,undefined` | Instruments binary with AddressSanitizer (ASan) & UBSan | Catching overflows, UAF, UB during testing |
| `-D_FORTIFY_SOURCE=2` | Compile/runtime buffer-overflow checks on `libc` functions | Hardened production builds (requires `-O2`) |
| `-fPIE -pie` | Builds Position-Independent Executable for ASLR security | Production binaries |

### Production `Makefile` Pattern

A clean `Makefile` tracks header dependencies, isolates build flags, and declares `.PHONY` targets so filenames like `clean` never collide with build rules:

```makefile
CC      := gcc
CFLAGS  := -std=c17 -Wall -Wextra -Wpedantic -g -O2
LDFLAGS :=
TARGET  := filecopy
SRCS    := main.c io_utils.c
OBJS    := $(SRCS:.c=.o)

.PHONY: all clean debug

all: $(TARGET)

$(TARGET): $(OBJS)
	$(CC) $(CFLAGS) -o $@ $^ $(LDFLAGS)

%.o: %.c
	$(CC) $(CFLAGS) -c -o $@ $<

debug: CFLAGS := -std=c17 -Wall -Wextra -g3 -O0 -fsanitize=address,undefined
debug: clean $(TARGET)

clean:
	rm -f $(OBJS) $(TARGET)
```

### Inspection & Debugging Utilities

```bash
# Inspect shared library dependencies of an ELF binary
ldd /usr/bin/ls

# List exported and undefined symbols in an object file or library
nm -D --defined-only /lib/x86_64-linux-gnu/libc.so.6 | grep " open$"

# Inspect ELF headers, dynamic section, and interpreter (ld-linux)
readelf -h -l ./filecopy

# Disassemble compiled machine code alongside C source lines
objdump -d -S ./filecopy | less

# Interactive source-level debugging with GDB
gdb ./filecopy
(gdb) break main
(gdb) run src.txt dst.txt
(gdb) bt            # Print call stack backtrace
(gdb) info locals   # Print local variables
(gdb) x/16bx buf    # Examine 16 bytes in hex at address buf

# Detect memory leaks, invalid reads/writes, and uninitialized reads
valgrind --leak-check=full --show-leak-kinds=all --track-origins=yes ./filecopy src.txt dst.txt
```

---

## 2. Static vs Shared Libraries on Linux

| Characteristic | Static Library (`.a`) | Shared Library (`.so`) |
| :--- | :--- | :--- |
| **Format** | `ar` archive of `.o` object files | ELF shared object compiled with `-fPIC` |
| **Linking Time** | Copied directly into binary at compile/link time | Resolved at runtime by dynamic linker (`ld-linux-x86-64.so.2`) |
| **Binary Size** | Larger standalone binary | Smaller binary; single `.so` shared in RAM across processes |
| **Security Patching** | Requires recompiling every dependent binary | Updating `.so` patches all dynamically linked binaries immediately |
| **Runtime Dependencies** | Zero external library dependency (portable) | Requires compatible `.so` version (`SONAME`) on target host |

### Building Static vs Shared Libraries

```bash
# 1. Build a Static Library (libmathutil.a)
gcc -Wall -Wextra -O2 -c mathutil.c -o mathutil.o
ar rcs libmathutil.a mathutil.o
gcc main.c -L. -lmathutil -o app_static

# 2. Build a Shared Library (libmathutil.so.1.0)
gcc -Wall -Wextra -O2 -fPIC -c mathutil.c -o mathutil.o
gcc -shared -Wl,-soname,libmathutil.so.1 -o libmathutil.so.1.0 mathutil.o
ln -sf libmathutil.so.1.0 libmathutil.so.1
ln -sf libmathutil.so.1 libmathutil.so

# Link against shared library and embed runtime search path (RPATH/RUNPATH)
gcc main.c -L. -lmathutil -Wl,-rpath,'$ORIGIN' -o app_shared

# Or register system-wide shared library path
echo "/usr/local/lib/mylibs" | sudo tee /etc/ld.so.conf.d/mylibs.conf
sudo ldconfig
```

> **Runtime Resolution Order:** The dynamic linker searches `DT_RPATH` (if `DT_RUNPATH` is absent), `LD_LIBRARY_PATH`, `DT_RUNPATH`, `/etc/ld.so.cache` (built by `ldconfig`), and finally default paths (`/lib`, `/usr/lib`).

---

## 3. POSIX (IEEE 1003) and Feature Test Macros

**POSIX** (Portable Operating System Interface, IEEE Std 1003) defines a standardized C API, shell environment, and utilities so systems code compiles cleanly across Linux, BSD, macOS, and commercial UNIX systems.

Because ISO C headers (`<stdio.h>`, `<stdlib.h>`, `<time.h>`) only expose strict ISO C symbols when compiled with `-std=c17`, POSIX and Linux-specific declarations (`sigaction`, `clock_gettime`, `getline`, `epoll_create1`, `strndup`) are hidden unless you define a **Feature Test Macro (FTM)** *before* the very first `#include`:

| Feature Test Macro | Scope Exposed |
| :--- | :--- |
| `#define _POSIX_C_SOURCE 200809L` | POSIX.1-2008 / POSIX.1-2017 interfaces (`sigaction`, `dprintf`, `openat`, `clock_gettime`) |
| `#define _XOPEN_SOURCE 700` | Single UNIX Specification v4 (POSIX.1-2008 + XSI extensions such as `nftw`, `strptime`) |
| `#define _GNU_SOURCE` | All POSIX, XSI, BSD, and Linux/GNU extensions (`accept4`, `pipe2`, `memmem`, `CPU_SET`, `asprintf`) |

```c
/* MUST appear before ANY system #include */
#define _POSIX_C_SOURCE 200809L

#include <fcntl.h>
#include <stdio.h>
#include <unistd.h>
```

---

## 4. How a Linux System Call Works

User-space processes execute in unprivileged CPU **Ring 3** and cannot directly touch disk controllers, page tables, or network hardware. To request privileged kernel services, user code transitions into **Ring 0** via a **system call**:

```text
  User Space (Ring 3)
  ┌──────────────────────────────────────────────────────────┐
  │ Application calls:  n = read(fd, buf, count);            │
  │         │                                                │
  │         ▼                                                │
  │ glibc wrapper (libc.so.6):                               │
  │   rax = __NR_read (0 on x86_64)                          │
  │   rdi = fd, rsi = buf, rdx = count                       │
  │   executes CPU instruction: `syscall`                    │
  └─────────────────────────┬────────────────────────────────┘
                            │  Hardware privilege switch (Ring 3 -> Ring 0)
                            ▼
  Kernel Space (Ring 0)
  ┌──────────────────────────────────────────────────────────┐
  │ entry_SYSCALL_64 -> sys_call_table[rax] -> __x64_sys_read│
  │   1. Validates fd and user-space buffer pointer          │
  │   2. Dispatches through VFS -> filesystem -> page cache  │
  │   3. Copies bytes safely into user buffer (copy_to_user) │
  │   4. Returns bytes read (>= 0) or negative error (-EBADF)│
  │   5. Executes `sysret` back to Ring 3                    │
  └─────────────────────────┬────────────────────────────────┘
                            │
                            ▼
  glibc wrapper checks return value:
    if (ret < 0 && ret >= -4095) { errno = -ret; return -1; }
    else return ret;
```

### x86_64 System Call Register Convention

- **Syscall Number**: `rax`
- **Arguments 1–6**: `rdi`, `rsi`, `rdx`, `r10`, `r8`, `r9` (note: `r10` replaces `rcx` because `syscall` clobbers `rcx` with return RIP)
- **Return Value**: `rax` (`-4095` to `-1` represent negated `errno` codes)

---

## 5. POSIX File I/O System Calls and Error Handling

Every Linux process starts with three standard file descriptors: `0` (`STDIN_FILENO`), `1` (`STDOUT_FILENO`), and `2` (`STDERR_FILENO`). File descriptors are small non-negative integers indexing into the kernel's per-process open file table.

| System Call | Header | Purpose & Key Semantics |
| :--- | :--- | :--- |
| `open(path, flags, mode)` | `<fcntl.h>` | Opens/creates file; combine `O_RDONLY`/`O_WRONLY`/`O_RDWR` with `O_CREAT`, `O_TRUNC`, `O_APPEND`, `O_CLOEXEC`, `O_NONBLOCK` |
| `read(fd, buf, count)` | `<unistd.h>` | Reads *up to* `count` bytes; returns `>0` (bytes read), `0` (EOF), or `-1` (`errno` set; retry on `EINTR`) |
| `write(fd, buf, count)` | `<unistd.h>` | Writes *up to* `count` bytes; **partial writes are valid**—always loop until all bytes are written |
| `close(fd)` | `<unistd.h>` | Decrements open file description refcount; releases FD slot; always check return value for delayed I/O errors |
| `lseek(fd, offset, whence)` | `<unistd.h>` | Repositions file offset (`SEEK_SET`, `SEEK_CUR`, `SEEK_END`); fails with `ESPIPE` on pipes/sockets |
| `stat` / `fstat` / `lstat` | `<sys/stat.h>` | Retrieves inode metadata (`st_size`, `st_mode`, `st_ino`, `st_mtime`); `lstat` does not follow symlinks |

### Thread-Safe Error Handling: `errno`, `perror`, `strerror`

- **`errno`** (`<errno.h>`): Thread-local integer (`__errno_location()`) set *only* when a syscall or library function fails (typically returning `-1` or `NULL`). **Never check `errno` before checking the return value**, because successful calls do not reset `errno` to `0`.
- **`perror(const char *msg)`**: Prints `"msg: <human-readable error>\n"` directly to `stderr`.
- **`strerror(int errnum)`**: Returns a pointer to a descriptive string (not guaranteed thread-safe across all platforms; use POSIX `strerror_r()` in multithreaded programs).

### Complete Working C Example: Safe POSIX File Copy & `fstat()` Inspector

```c
#define _POSIX_C_SOURCE 200809L

#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#define IO_BUF_SIZE 8192

/* Reliable write loop handling partial writes and EINTR signal interruptions */
static ssize_t write_all(int fd, const unsigned char *buf, size_t len) {
    size_t total = 0;
    while (total < len) {
        ssize_t n = write(fd, buf + total, len - total);
        if (n < 0) {
            if (errno == EINTR) {
                continue; /* Interrupted by signal; safely retry */
            }
            return -1;
        }
        total += (size_t)n;
    }
    return (ssize_t)total;
}

int main(int argc, char *argv[]) {
    if (argc != 3) {
        fprintf(stderr, "Usage: %s <source_file> <dest_file>\n", argv[0]);
        return EXIT_FAILURE;
    }

    int src_fd = open(argv[1], O_RDONLY | O_CLOEXEC);
    if (src_fd < 0) {
        fprintf(stderr, "open(%s) failed: %s\n", argv[1], strerror(errno));
        return EXIT_FAILURE;
    }

    struct stat st;
    if (fstat(src_fd, &st) < 0) {
        perror("fstat");
        close(src_fd);
        return EXIT_FAILURE;
    }

    if (!S_ISREG(st.st_mode)) {
        fprintf(stderr, "Error: %s is not a regular file\n", argv[1]);
        close(src_fd);
        return EXIT_FAILURE;
    }

    printf("Copying inode %lu (%lld bytes, mode %04o)...\n",
           (unsigned long)st.st_ino,
           (long long)st.st_size,
           st.st_mode & 07777);

    int dst_fd = open(argv[2], O_WRONLY | O_CREAT | O_TRUNC | O_CLOEXEC, 0644);
    if (dst_fd < 0) {
        perror("open destination");
        close(src_fd);
        return EXIT_FAILURE;
    }

    /* Demonstrate lseek(): verify we start at byte offset 0 */
    off_t pos = lseek(src_fd, 0, SEEK_CUR);
    if (pos < 0) {
        perror("lseek");
    }

    unsigned char buf[IO_BUF_SIZE];
    ssize_t nread;
    while ((nread = read(src_fd, buf, sizeof(buf))) != 0) {
        if (nread < 0) {
            if (errno == EINTR) {
                continue;
            }
            perror("read");
            close(src_fd);
            close(dst_fd);
            return EXIT_FAILURE;
        }
        if (write_all(dst_fd, buf, (size_t)nread) < 0) {
            perror("write_all");
            close(src_fd);
            close(dst_fd);
            return EXIT_FAILURE;
        }
    }

    if (close(dst_fd) < 0) {
        perror("close destination");
        close(src_fd);
        return EXIT_FAILURE;
    }
    close(src_fd);

    printf("Copy completed successfully.\n");
    return EXIT_SUCCESS;
}
```

Compile and test:

```bash
gcc -std=c17 -Wall -Wextra -Werror -g -O2 filecopy.c -o filecopy
./filecopy /etc/hosts /tmp/hosts.copy
```

---

## 6. Direct `syscall()` Invocation

When a brand-new Linux kernel system call does not yet have a glibc wrapper (historically `gettid()`, `futex()`, `io_uring_setup()`, `pidfd_open()`), user-space programs invoke it directly via `syscall(2)`:

```c
#define _GNU_SOURCE
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <sys/syscall.h>
#include <unistd.h>

int main(void) {
    /* Invoke SYS_gettid directly via kernel syscall number */
    long tid = syscall(SYS_gettid);

    const char msg[] = "Direct SYS_write syscall bypassing stdio buffering!\n";
    long ret = syscall(SYS_write, STDOUT_FILENO, msg, sizeof(msg) - 1);
    if (ret < 0) {
        fprintf(stderr, "SYS_write failed: %s\n", strerror(errno));
        return 1;
    }

    printf("PID = %d, Kernel Thread ID (TID) = %ld\n", getpid(), tid);
    return 0;
}
```

> **Performance Note:** High-frequency read-only syscalls like `clock_gettime()`, `gettimeofday()`, and `getcpu()` are accelerated by the kernel's **vDSO** (Virtual Dynamic Shared Object), which maps read-only kernel timing pages directly into user space so glibc can answer them without a Ring 0 context switch.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (35-Enterprise-Linux-Administration-LDAP-HA-and-Clustering)](../35-Enterprise-Linux-Administration-LDAP-HA-and-Clustering/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Process and Thread Programming: fork, exec, and pthreads →](./02-Process-and-Thread-Programming-fork-exec-pthreads.md) |
