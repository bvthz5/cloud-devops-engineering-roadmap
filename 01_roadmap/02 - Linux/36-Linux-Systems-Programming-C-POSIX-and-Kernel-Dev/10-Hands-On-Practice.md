# 10 — Hands-On Practice Labs: C/POSIX, `epoll`, `pthreads`, LKMs, and Kernel Tracing

Complete these four progressive, production-grade labs on a Linux workstation or disposable Linux VM (Ubuntu 24.04 / Debian 12 / Rocky Linux 9).

> **Safety Warning for Labs 3 & 4:** Never compile or load experimental Linux Kernel Modules on a production host. Run Lab 3 inside an isolated VM (KVM/QEMU, VirtualBox, Vagrant, or cloud sandbox) with kernel headers installed (`sudo apt install -y build-essential linux-headers-$(uname -r)`).

---

## Lab 1: Build and Stress-Test a Multi-Client `epoll` TCP Echo Server in C

### Objective
Build a single-threaded, non-blocking, edge-triggered (`EPOLLET`) TCP echo server capable of handling thousands of concurrent clients using `epoll_create1`, `epoll_ctl`, and `epoll_wait`, complete with a clean `Makefile`.

### Step 1: Create Workspace and `epoll_server.c`

```bash
mkdir -p ~/sysprog-labs/lab1-epoll && cd ~/sysprog-labs/lab1-epoll
```

Create `epoll_server.c`:

```c
#define _POSIX_C_SOURCE 200809L

#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/epoll.h>
#include <sys/socket.h>
#include <unistd.h>

#define LISTEN_PORT 9001
#define MAX_EVENTS  128
#define BUF_SIZE    4096

static volatile sig_atomic_t keep_running = 1;

static void handle_sigint(int sig) {
    (void)sig;
    keep_running = 0;
}

static int set_nonblocking(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    if (flags < 0) return -1;
    return fcntl(fd, F_SETFL, flags | O_NONBLOCK);
}

static ssize_t write_all_nb(int fd, const char *buf, size_t len) {
    size_t sent = 0;
    while (sent < len) {
        ssize_t n = write(fd, buf + sent, len - sent);
        if (n < 0) {
            if (errno == EINTR) continue;
            if (errno == EAGAIN || errno == EWOULDBLOCK) break;
            return -1;
        }
        sent += (size_t)n;
    }
    return (ssize_t)sent;
}

int main(void) {
    signal(SIGPIPE, SIG_IGN); /* Prevent crash when writing to closed client socket */
    struct sigaction sa = {0};
    sa.sa_handler = handle_sigint;
    sigaction(SIGINT, &sa, NULL);

    int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (listen_fd < 0) { perror("socket"); return EXIT_FAILURE; }

    int opt = 1;
    setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port = htons(LISTEN_PORT);

    if (bind(listen_fd, (struct sockaddr *)&addr, sizeof(addr)) < 0 ||
        listen(listen_fd, SOMAXCONN) < 0 ||
        set_nonblocking(listen_fd) < 0) {
        perror("bind/listen/nonblock");
        close(listen_fd);
        return EXIT_FAILURE;
    }

    int epfd = epoll_create1(EPOLL_CLOEXEC);
    if (epfd < 0) { perror("epoll_create1"); close(listen_fd); return EXIT_FAILURE; }

    struct epoll_event ev = { .events = EPOLLIN | EPOLLET, .data.fd = listen_fd };
    if (epoll_ctl(epfd, EPOLL_CTL_ADD, listen_fd, &ev) < 0) {
        perror("epoll_ctl");
        close(epfd);
        close(listen_fd);
        return EXIT_FAILURE;
    }

    struct epoll_event events[MAX_EVENTS];
    printf("[PID %d] epoll TCP echo server listening on 0.0.0.0:%d\n", getpid(), LISTEN_PORT);

    while (keep_running) {
        int nfds = epoll_wait(epfd, events, MAX_EVENTS, 1000);
        if (nfds < 0) {
            if (errno == EINTR) continue;
            perror("epoll_wait");
            break;
        }
        for (int i = 0; i < nfds; i++) {
            int fd = events[i].data.fd;
            if (fd == listen_fd) {
                for (;;) {
                    struct sockaddr_in cli;
                    socklen_t cli_len = sizeof(cli);
                    int cfd = accept(listen_fd, (struct sockaddr *)&cli, &cli_len);
                    if (cfd < 0) {
                        if (errno == EAGAIN || errno == EWOULDBLOCK) break;
                        perror("accept");
                        break;
                    }
                    set_nonblocking(cfd);
                    struct epoll_event cev = { .events = EPOLLIN | EPOLLET, .data.fd = cfd };
                    if (epoll_ctl(epfd, EPOLL_CTL_ADD, cfd, &cev) < 0) {
                        perror("epoll_ctl client");
                        close(cfd);
                    }
                }
            } else {
                char buf[BUF_SIZE];
                bool close_conn = false;
                for (;;) {
                    ssize_t n = read(fd, buf, sizeof(buf));
                    if (n > 0) {
                        if (write_all_nb(fd, buf, (size_t)n) < 0) {
                            close_conn = true;
                            break;
                        }
                    } else if (n == 0) {
                        close_conn = true;
                        break;
                    } else {
                        if (errno == EAGAIN || errno == EWOULDBLOCK) break;
                        close_conn = true;
                        break;
                    }
                }
                if (close_conn) {
                    close(fd);
                }
            }
        }
    }

    printf("\nShutting down cleanly...\n");
    close(epfd);
    close(listen_fd);
    return EXIT_SUCCESS;
}
```

### Step 2: Create `Makefile`, Build, and Test Multiple Concurrent Clients

Create `Makefile` (ensure recipe lines begin with a literal TAB character):

```makefile
CC     := gcc
CFLAGS := -std=c17 -Wall -Wextra -Werror -g -O2
TARGET := epoll_server

.PHONY: all clean

all: $(TARGET)

$(TARGET): epoll_server.c
	$(CC) $(CFLAGS) -o $@ $<

clean:
	rm -f $(TARGET)
```

Build and verify with 50 simultaneous client connections:

```bash
make
./epoll_server &
SRV_PID=$!

# Open 50 parallel TCP clients using Python
python3 -c '
import socket, concurrent.futures
def ping(i):
    with socket.create_connection(("127.0.0.1", 9001), timeout=3) as s:
        msg = f"client-{i}\n".encode()
        s.sendall(msg)
        assert s.recv(64) == msg
with concurrent.futures.ThreadPoolExecutor(max_workers=50) as ex:
    list(ex.map(ping, range(50)))
print("All 50 concurrent TCP echo clients succeeded!")
'

# Inspect open file descriptors and listening socket
ls -l /proc/$SRV_PID/fd
ss -tlnp | grep 9001

kill -INT $SRV_PID
```

---

## Lab 2: Thread-Safe Producer-Consumer (`pthreads`, Mutex, Condvar, and Sanitizers)

### Objective
Compile and run a multi-threaded producer-consumer workload and validate **zero race conditions** with ThreadSanitizer (`-fsanitize=thread`) and **zero memory leaks** with AddressSanitizer (`-fsanitize=address`).

### Step 1: Create `prodcons.c`

```bash
mkdir -p ~/sysprog-labs/lab2-pthreads && cd ~/sysprog-labs/lab2-pthreads
```

Create `prodcons.c`:

```c
#define _POSIX_C_SOURCE 200809L

#include <pthread.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

#define CAP         16
#define NUM_ITEMS   10000
#define CONSUMERS   4

typedef struct {
    int data[CAP];
    size_t head, tail, count;
    bool finished;
    pthread_mutex_t lock;
    pthread_cond_t not_empty;
    pthread_cond_t not_full;
} queue_t;

static void q_push(queue_t *q, int val) {
    pthread_mutex_lock(&q->lock);
    while (q->count == CAP) {
        pthread_cond_wait(&q->not_full, &q->lock);
    }
    q->data[q->tail] = val;
    q->tail = (q->tail + 1) % CAP;
    q->count++;
    pthread_cond_signal(&q->not_empty);
    pthread_mutex_unlock(&q->lock);
}

static bool q_pop(queue_t *q, int *out) {
    pthread_mutex_lock(&q->lock);
    while (q->count == 0 && !q->finished) {
        pthread_cond_wait(&q->not_empty, &q->lock);
    }
    if (q->count == 0 && q->finished) {
        pthread_mutex_unlock(&q->lock);
        return false;
    }
    *out = q->data[q->head];
    q->head = (q->head + 1) % CAP;
    q->count--;
    pthread_cond_signal(&q->not_full);
    pthread_mutex_unlock(&q->lock);
    return true;
}

static void *producer(void *arg) {
    queue_t *q = (queue_t *)arg;
    for (int i = 1; i <= NUM_ITEMS; i++) {
        q_push(q, i);
    }
    pthread_mutex_lock(&q->lock);
    q->finished = true;
    pthread_cond_broadcast(&q->not_empty);
    pthread_mutex_unlock(&q->lock);
    return NULL;
}

static void *consumer(void *arg) {
    queue_t *q = (queue_t *)arg;
    long *subtotal = calloc(1, sizeof(long));
    int v = 0;
    while (q_pop(q, &v)) {
        *subtotal += v;
    }
    return subtotal;
}

int main(void) {
    queue_t q = { .lock = PTHREAD_MUTEX_INITIALIZER,
                  .not_empty = PTHREAD_COND_INITIALIZER,
                  .not_full = PTHREAD_COND_INITIALIZER };

    pthread_t prod, cons[CONSUMERS];
    pthread_create(&prod, NULL, producer, &q);
    for (int i = 0; i < CONSUMERS; i++) {
        pthread_create(&cons[i], NULL, consumer, &q);
    }

    pthread_join(prod, NULL);
    long grand_total = 0;
    for (int i = 0; i < CONSUMERS; i++) {
        long *sub = NULL;
        pthread_join(cons[i], (void **)&sub);
        grand_total += *sub;
        free(sub);
    }

    long expected = (long)NUM_ITEMS * (NUM_ITEMS + 1) / 2;
    printf("Grand Total = %ld (Expected = %ld) -> %s\n",
           grand_total, expected, (grand_total == expected) ? "PASS" : "FAIL");
    return (grand_total == expected) ? EXIT_SUCCESS : EXIT_FAILURE;
}
```

### Step 2: Verify with ThreadSanitizer & AddressSanitizer

```bash
# 1. Verify zero data races with TSan
gcc -std=c17 -Wall -Wextra -Werror -g -O1 -pthread -fsanitize=thread prodcons.c -o prodcons_tsan
./prodcons_tsan

# 2. Verify zero heap leaks / invalid memory accesses with ASan
gcc -std=c17 -Wall -Wextra -Werror -g -O1 -pthread -fsanitize=address,undefined prodcons.c -o prodcons_asan
./prodcons_asan
```

---

## Lab 3: Compile, Load, Inspect, and Unload a Minimal Linux Kernel Module (VM Only)

### Objective
Build an out-of-tree Loadable Kernel Module using Kbuild, inspect its `vermagic` and metadata, insert it into a VM kernel, verify runtime logs in `dmesg`, and unload it cleanly.

```bash
mkdir -p ~/sysprog-labs/lab3-lkm && cd ~/sysprog-labs/lab3-lkm
```

### Step 1: Write `hello_mod.c`

```c
#include <linux/init.h>
#include <linux/kernel.h>
#include <linux/module.h>
#include <linux/moduleparam.h>

static int repeat = 1;
module_param(repeat, int, 0444);
MODULE_PARM_DESC(repeat, "Number of greeting lines to log on load");

static int __init hello_mod_init(void)
{
    int i;
    for (i = 0; i < repeat; i++)
        pr_info("hello_mod: [%d/%d] Kernel module loaded on CPU %d\n",
                i + 1, repeat, smp_processor_id());
    return 0;
}

static void __exit hello_mod_exit(void)
{
    pr_info("hello_mod: Kernel module unloaded cleanly\n");
}

module_init(hello_mod_init);
module_exit(hello_mod_exit);

MODULE_LICENSE("GPL");
MODULE_AUTHOR("Cloud DevOps Roadmap Lab");
MODULE_DESCRIPTION("Safe Hello World LKM");
MODULE_VERSION("0.1");
```

### Step 2: Write Kbuild `Makefile` (TAB-indented recipes)

```makefile
obj-m += hello_mod.o
KDIR  := /lib/modules/$(shell uname -r)/build

all:
	$(MAKE) -C $(KDIR) M=$(CURDIR) modules

clean:
	$(MAKE) -C $(KDIR) M=$(CURDIR) clean
```

### Step 3: Build, Inspect, Load, Verify, and Unload

```bash
# Compile against running VM kernel headers
make

# Verify metadata and vermagic matches `uname -r`
modinfo ./hello_mod.ko
uname -r

# Load module with custom parameter
sudo insmod ./hello_mod.ko repeat=3

# Verify presence in kernel module table, sysfs, and ring buffer
lsmod | grep hello_mod
cat /sys/module/hello_mod/parameters/repeat
dmesg | grep hello_mod

# Unload cleanly and verify exit message
sudo rmmod hello_mod
dmesg | grep hello_mod | tail -n 2
```

---

## Lab 4: Trace `openat` System Calls and VFS Latency with `ftrace` and `perf`

### Objective
Observe live `openat()` file-open events directly inside the Linux kernel using `ftrace` tracepoints and `perf trace`, then cleanly reset all tracing hooks.

### Part A: `ftrace` Static Tracepoint Tracing

```bash
# Switch to root for /sys/kernel/tracing access
sudo -i
cd /sys/kernel/tracing

# 1. Ensure clean starting state
echo 0 > tracing_on
echo nop > current_tracer
echo > trace

# 2. Enable only the sys_enter_openat syscall tracepoint
echo 1 > events/syscalls/sys_enter_openat/enable
echo 1 > tracing_on

# 3. Trigger a known file open
cat /etc/os-release > /dev/null
sleep 1

# 4. Stop tracing and inspect captured kernel trace events
echo 0 > tracing_on
grep -E "cat-|os-release" trace | head -n 15

# 5. ALWAYS clean up tracefs state when finished
echo 0 > events/syscalls/sys_enter_openat/enable
echo > trace
exit
```

### Part B: Low-Overhead Syscall & VFS Profiling with `perf`

```bash
# Trace only openat syscalls made by `ls /etc` using perf (far faster than strace)
sudo perf trace -e openat ls /etc > /dev/null

# Measure CPU hardware counters (cycles, instructions, IPC, cache misses) for `find`
perf stat -d find /usr/include -maxdepth 2 > /dev/null
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview Q&A](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
