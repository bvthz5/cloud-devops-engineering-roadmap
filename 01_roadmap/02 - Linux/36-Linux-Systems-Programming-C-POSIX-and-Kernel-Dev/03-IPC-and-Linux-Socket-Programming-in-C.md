# 03 — Inter-Process Communication (IPC) and Linux Socket Programming in C

Because Linux processes have isolated virtual address spaces, cooperating services—such as Nginx workers, Docker CLI talking to `dockerd`, systemd daemons, or distributed microservices—rely on kernel-mediated **Inter-Process Communication (IPC)** and **BSD/POSIX Network Sockets**. To scale to tens of thousands of simultaneous connections (the C10K/C1M problem), Linux provides `epoll` for $O(1)$ event-driven I/O multiplexing.

---

## 1. Linux IPC Mechanisms Comparison

| IPC Mechanism | Scope | Data Model | Direction | Synchronization | Best Use Case |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Anonymous `pipe()`** | Related processes (parent/child) | Byte stream | Unidirectional | Kernel-managed | Shell pipelines (`cmd1 \| cmd2`), parent-child streams |
| **Named Pipe (`mkfifo`)** | Unrelated local processes | Byte stream | Unidirectional | Kernel-managed | Simple local producer-consumer via filesystem path |
| **POSIX Shared Memory (`shm_open` + `mmap`)** | Unrelated local processes | Raw memory region | Bidirectional | **Manual** (mutex / `sem_open`) | Ultra-low-latency zero-copy bulk data (HFT, video, DB buffers) |
| **POSIX Message Queue (`mq_open`)** | Unrelated local processes | Priority messages | Bidirectional | Kernel-managed | Structured message passing with priority ordering |
| **Unix Domain Socket (`AF_UNIX`)** | Unrelated local processes | Stream or Datagram | Full-duplex | Kernel-managed | Local RPC (`docker.sock`, `systemd`), passing FDs (`SCM_RIGHTS`) |

---

## 2. Anonymous Pipes (`pipe`) and Named Pipes (`mkfifo`)

### Anonymous `pipe()`

`pipe(int fds[2])` allocates an in-kernel circular buffer (default 64 KB on Linux; writes `<= PIPE_BUF` [4096 bytes] are guaranteed atomic). `fds[0]` is the read end and `fds[1]` is the write end.

> **Critical Rule:** After `fork()`, each process **must close the pipe end it does not use**. If the reader keeps `fds[1]` open, `read()` will block forever instead of returning `0` (EOF) when the writer exits.

```c
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/wait.h>
#include <unistd.h>

int main(void) {
    int pfd[2];
    if (pipe(pfd) < 0) {
        perror("pipe");
        return EXIT_FAILURE;
    }

    pid_t pid = fork();
    if (pid == 0) {
        close(pfd[1]); /* Child only reads */
        char buf[128];
        ssize_t n = read(pfd[0], buf, sizeof(buf) - 1);
        if (n > 0) {
            buf[n] = '\0';
            printf("Child received via pipe: %s\n", buf);
        }
        close(pfd[0]);
        _exit(0);
    }

    close(pfd[0]); /* Parent only writes */
    const char *msg = "Kernel pipe payload";
    if (write(pfd[1], msg, strlen(msg)) < 0) {
        perror("write");
    }
    close(pfd[1]); /* Closing write end sends EOF to child */
    waitpid(pid, NULL, 0);
    return EXIT_SUCCESS;
}
```

### Named Pipes (`mkfifo`)

A FIFO lives as a special file (`p` in `ls -l`) in the filesystem, allowing unrelated processes to communicate. Opening a FIFO for `O_RDONLY` blocks until another process opens it for `O_WRONLY` (unless `O_NONBLOCK` is passed):

```c
#include <fcntl.h>
#include <sys/stat.h>
#include <unistd.h>

/* Create FIFO with mode 0666 (masked by umask) */
mkfifo("/tmp/telemetry.fifo", 0666);

/* Writer process: */
int wfd = open("/tmp/telemetry.fifo", O_WRONLY);
write(wfd, "cpu=42%\n", 8);
close(wfd);
```

---

## 3. POSIX Shared Memory (`shm_open` + `mmap`) and Message Queues (`mq_open`)

### Zero-Copy POSIX Shared Memory

POSIX shared memory objects live in the in-memory `tmpfs` mounted at `/dev/shm/`. Once both processes call `mmap(..., MAP_SHARED, ...)`, writes by Process A are immediately visible to Process B in RAM without a single kernel `read()`/`write()` copy!

```c
#define _POSIX_C_SOURCE 200809L
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <unistd.h>

#define SHM_NAME "/metrics_shm_demo"
#define SHM_SIZE 4096

int main(void) {
    int fd = shm_open(SHM_NAME, O_CREAT | O_RDWR, 0600);
    if (fd < 0) { perror("shm_open"); return EXIT_FAILURE; }

    if (ftruncate(fd, SHM_SIZE) < 0) { perror("ftruncate"); return EXIT_FAILURE; }

    char *addr = mmap(NULL, SHM_SIZE, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    close(fd); /* Mapping remains valid after closing fd */
    if (addr == MAP_FAILED) { perror("mmap"); return EXIT_FAILURE; }

    snprintf(addr, SHM_SIZE, "requests_per_sec=125400");
    printf("Wrote to /dev/shm%s: %s\n", SHM_NAME, addr);

    munmap(addr, SHM_SIZE);
    shm_unlink(SHM_NAME); /* Remove object when all consumers are done */
    return EXIT_SUCCESS;
}
```

### POSIX Message Queues (`mq_open`)

Unlike byte-stream pipes, POSIX message queues preserve **discrete message boundaries** and deliver higher-priority messages first. Link with `-lrt` on older glibc versions:

```c
#define _POSIX_C_SOURCE 200809L
#include <fcntl.h>
#include <mqueue.h>
#include <stdio.h>
#include <string.h>

int main(void) {
    struct mq_attr attr = { .mq_flags = 0, .mq_maxmsg = 10, .mq_msgsize = 256, .mq_curmsgs = 0 };
    mqd_t mq = mq_open("/job_queue", O_CREAT | O_RDWR, 0600, &attr);

    const char *urgent = "ALERT: disk_full";
    mq_send(mq, urgent, strlen(urgent) + 1, 10); /* Priority 10 */

    char rx[256];
    unsigned int prio = 0;
    ssize_t n = mq_receive(mq, rx, sizeof(rx), &prio);
    if (n > 0) {
        printf("Received (prio=%u): %s\n", prio, rx);
    }

    mq_close(mq);
    mq_unlink("/job_queue");
    return 0;
}
```

---

## 4. Unix Domain Sockets (`AF_UNIX`)

Unix domain sockets use the exact same socket API as TCP/UDP, but bypass the TCP/IP stack (no routing, checksums, or IP headers), delivering ~2x lower latency locally. They also support **passing open file descriptors** between processes (`SCM_RIGHTS`) and kernel-verified **peer credentials** (`SO_PEERCRED`: UID/GID/PID):

```c
#include <sys/socket.h>
#include <sys/un.h>
#include <string.h>
#include <unistd.h>

int fd = socket(AF_UNIX, SOCK_STREAM, 0);
struct sockaddr_un addr = {0};
addr.sun_family = AF_UNIX;
strncpy(addr.sun_path, "/run/myapp.sock", sizeof(addr.sun_path) - 1);

unlink(addr.sun_path); /* Remove stale socket file before bind */
bind(fd, (struct sockaddr *)&addr, sizeof(addr));
listen(fd, 128);
```

---

## 5. Linux Network Socket Programming (TCP and UDP)

### TCP Connection Lifecycle

```text
   TCP Server                                    TCP Client
   ──────────                                    ──────────
   socket(AF_INET, SOCK_STREAM, 0)
   setsockopt(SO_REUSEADDR)
   bind(0.0.0.0:8080)
   listen(fd, SOMAXCONN)
   accept()  ◄─────────── 3-Way Handshake ────── socket() + connect()
       │     (SYN -> SYN-ACK -> ACK)                 │
   recv() / send()  ◄──── Full-Duplex Stream ──► send() / recv()
   close()                                       close()
```

> **Network Byte Order:** x86_64/arm64 CPUs are little-endian, whereas network protocols use **big-endian**. Always convert ports and IPv4 addresses with `htons()`, `htonl()`, `ntohs()`, `ntohl()`, and `inet_pton()` / `inet_ntop()`.

### Minimal UDP Datagram Server (`sendto` / `recvfrom`)

UDP is connectionless and preserves datagram boundaries (one `sendto()` corresponds to one `recvfrom()`):

```c
#define _POSIX_C_SOURCE 200809L
#include <arpa/inet.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

int main(void) {
    int sock = socket(AF_INET, SOCK_DGRAM, 0);
    if (sock < 0) { perror("socket"); return EXIT_FAILURE; }

    struct sockaddr_in srv = {0};
    srv.sin_family = AF_INET;
    srv.sin_addr.s_addr = htonl(INADDR_ANY);
    srv.sin_port = htons(9090);

    if (bind(sock, (struct sockaddr *)&srv, sizeof(srv)) < 0) {
        perror("bind");
        close(sock);
        return EXIT_FAILURE;
    }

    char buf[1500];
    struct sockaddr_in cli;
    socklen_t cli_len = sizeof(cli);

    ssize_t n = recvfrom(sock, buf, sizeof(buf) - 1, 0,
                         (struct sockaddr *)&cli, &cli_len);
    if (n > 0) {
        buf[n] = '\0';
        char ip[INET_ADDRSTRLEN];
        inet_ntop(AF_INET, &cli.sin_addr, ip, sizeof(ip));
        printf("UDP from %s:%u -> %s\n", ip, ntohs(cli.sin_port), buf);
        sendto(sock, buf, (size_t)n, 0, (struct sockaddr *)&cli, cli_len);
    }

    close(sock);
    return EXIT_SUCCESS;
}
```

---

## 6. High-Concurrency I/O Multiplexing: `select` vs `poll` vs `epoll`

Spawning one thread per connection fails at 10,000+ connections due to stack memory overhead and scheduler thrashing. Instead, modern servers (Nginx, Redis, Envoy, Node.js/libuv) run an **event loop** over non-blocking sockets using Linux **`epoll`**:

| Mechanism | Complexity per Wait | FD Limit | Kernel State | Scalability |
| :--- | :--- | :--- | :--- | :--- |
| `select()` | $O(N)$ linear bitmap scan | Hard limit `FD_SETSIZE` (1024) | Re-copied from user space every call | Poor (>1,000 FDs) |
| `poll()` | $O(N)$ linear array scan | Unlimited (`RLIMIT_NOFILE`) | Re-copied from user space every call | Moderate |
| **`epoll`** | **$O(1)$ per ready event** | Unlimited (`RLIMIT_NOFILE`) | Stored inside kernel RB-tree + ready list | **C10K / C1M+** |

### Level-Triggered (LT) vs Edge-Triggered (`EPOLLET`)

- **Level-Triggered (default)**: `epoll_wait()` keeps notifying you as long as unread bytes remain in the socket receive buffer. Safer and simpler.
- **Edge-Triggered (`EPOLLET`)**: `epoll_wait()` notifies you **only once** when state transitions (e.g., empty -> readable). You **must** mark FDs `O_NONBLOCK` and drain `read()`/`accept()` in a loop until it returns `-1` with `errno == EAGAIN || errno == EWOULDBLOCK`.

### Non-Blocking `epoll` TCP Server Core Pattern

```c
#define _POSIX_C_SOURCE 200809L
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/epoll.h>
#include <unistd.h>

#define MAX_EVENTS 64

static int set_nonblocking(int fd) {
    int flags = fcntl(fd, F_GETFL, 0);
    return (flags < 0) ? -1 : fcntl(fd, F_SETFL, flags | O_NONBLOCK);
}

int main(void) {
    int listen_fd = socket(AF_INET, SOCK_STREAM, 0);
    int opt = 1;
    setsockopt(listen_fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr = {0};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_ANY);
    addr.sin_port = htons(8080);

    if (bind(listen_fd, (struct sockaddr *)&addr, sizeof(addr)) < 0 ||
        listen(listen_fd, SOMAXCONN) < 0 ||
        set_nonblocking(listen_fd) < 0) {
        perror("server setup");
        return EXIT_FAILURE;
    }

    int epfd = epoll_create1(EPOLL_CLOEXEC);
    struct epoll_event ev = { .events = EPOLLIN | EPOLLET, .data.fd = listen_fd };
    epoll_ctl(epfd, EPOLL_CTL_ADD, listen_fd, &ev);

    struct epoll_event events[MAX_EVENTS];
    printf("epoll TCP echo server listening on :8080\n");

    for (;;) {
        int nfds = epoll_wait(epfd, events, MAX_EVENTS, -1);
        for (int i = 0; i < nfds; i++) {
            int fd = events[i].data.fd;
            if (fd == listen_fd) {
                /* Edge-triggered: drain ALL pending connections */
                for (;;) {
                    int cfd = accept(listen_fd, NULL, NULL);
                    if (cfd < 0) {
                        if (errno == EAGAIN || errno == EWOULDBLOCK) break;
                        perror("accept");
                        break;
                    }
                    set_nonblocking(cfd);
                    struct epoll_event cev = { .events = EPOLLIN | EPOLLET, .data.fd = cfd };
                    epoll_ctl(epfd, EPOLL_CTL_ADD, cfd, &cev);
                }
            } else {
                /* Drain ALL available bytes on client socket */
                char buf[4096];
                for (;;) {
                    ssize_t n = read(fd, buf, sizeof(buf));
                    if (n > 0) {
                        ssize_t w = write(fd, buf, (size_t)n);
                        (void)w;
                    } else if (n == 0) {
                        close(fd); /* Automatically removes fd from epoll */
                        break;
                    } else {
                        if (errno == EAGAIN || errno == EWOULDBLOCK) break;
                        close(fd);
                        break;
                    }
                }
            }
        }
    }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Process and Thread Programming: fork, exec, and pthreads](./02-Process-and-Thread-Programming-fork-exec-pthreads.md) | [Index](../../../README.md) | [04 - Linux Kernel Source Tree and Custom Compilation →](./04-Linux-Kernel-Source-Tree-and-Custom-Compilation.md) |
