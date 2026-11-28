# 02 — Process and Thread Programming: `fork`, `exec`, and `pthreads`

Concurrency on Linux is built on two fundamental abstractions: **processes** (isolated virtual address spaces created via `fork`/`exec`) and **POSIX threads** (`pthreads`, lightweight execution streams sharing a single address space via the Linux `clone()` syscall). Mastering process lifecycles, zombie prevention, mutexes, condition variables, and semaphores is critical for writing reliable daemons, web servers, and container runtimes.

---

## 1. Linux Process Internals & Copy-on-Write (`fork`)

Inside the Linux kernel, every process and thread is represented by a `struct task_struct`. When a process calls `fork()`:

1. The kernel duplicates the parent's `task_struct`, file descriptor table, and page tables—**not** the physical memory pages themselves.
2. Both parent and child page table entries are marked **read-only** with a **Copy-on-Write (CoW)** flag.
3. Execution resumes immediately after `fork()` in **both** processes:
   - In the **parent**, `fork()` returns the **child's PID** (`> 0`).
   - In the **child**, `fork()` returns **`0`**.
   - On failure (e.g., hitting `RLIMIT_NPROC` or `ENOMEM`), `fork()` returns **`-1`**.
4. The first time either process writes to a shared page, the CPU triggers a page fault; the kernel allocates a fresh 4 KB physical frame, copies only that page, and marks it writable.

```text
  Before write (immediately after fork):
  Parent Page Table ──┐
                      ├──► [ Physical RAM Page (Read-Only, CoW) ]
  Child Page Table  ──┘

  After Child writes to heap variable:
  Parent Page Table ────► [ Original Physical Page (Writable) ]
  Child Page Table  ────► [ New 4 KB Physical Copy (Writable) ]
```

> **Classic `stdio` Bug:** Always call `fflush(NULL)` before `fork()`. Because `stdout` is block-buffered when redirected to a file or pipe, unflushed data in the C library buffer gets duplicated into the child process and printed twice!

---

## 2. Replacing a Process Image: The `exec` Family

`fork()` creates a clone of the caller; to run a *different* binary, the child calls one of the `exec` functions. Under the hood, all variants wrap the single kernel syscall `execve(const char *pathname, char *const argv[], char *const envp[])`.

| Function | Searches `PATH`? | Argument Style | Custom `envp`? |
| :--- | :---: | :--- | :---: |
| `execl(path, arg0, ..., NULL)` | No | Variadic list | No |
| `execlp(file, arg0, ..., NULL)` | Yes | Variadic list | No |
| `execle(path, arg0, ..., NULL, envp)` | No | Variadic list | Yes |
| `execv(path, argv)` | No | Array (`char *[]`) | No |
| `execvp(file, argv)` | Yes | Array (`char *[]`) | No |
| `execve(path, argv, envp)` | No | Array (`char *[]`) | Yes (Raw Syscall) |

**What survives `execve()`?** The PID, PPID, current working directory, UID/GID, signal masks, and **open file descriptors** (unless opened with `O_CLOEXEC` / `FD_CLOEXEC`). Code, heap, stack, and memory mappings are completely replaced. If `exec` returns at all, an error occurred—use `_exit(127)` in the child (not `exit()`, which would flush parent-inherited stdio buffers twice).

---

## 3. Reaping Children: `waitpid()` and Preventing Zombies

When a child terminates, the kernel releases its memory and open files but retains its small `task_struct` entry (PID, exit status, resource usage) until the parent collects it. During this interval, the child is in state **`Z` (Zombie / defunct)**.

- **Orphan Process**: Parent exits before child; the kernel reparents the child to PID 1 (`systemd`) or the nearest subreaper, which automatically reaps it.
- **Zombie Process**: Child exits, but a long-running parent never calls `wait()` / `waitpid()`. Zombies cannot be killed with `SIGKILL` because they are already dead; accumulating thousands exhausts the system PID table (`/proc/sys/kernel/pid_max`).

### Inspecting Exit Status Macros

```c
int status;
pid_t pid = waitpid(-1, &status, WNOHANG);
if (pid > 0) {
    if (WIFEXITED(status)) {
        printf("Child %d exited with code %d\n", pid, WEXITSTATUS(status));
    } else if (WIFSIGNALED(status)) {
        printf("Child %d killed by signal %d\n", pid, WTERMSIG(status));
    }
}
```

### Complete Working C Example: `fork` + `execvp` + Race-Free `SIGCHLD` Reaper

Why loop `waitpid(-1, &status, WNOHANG)` inside the `SIGCHLD` handler? Because standard POSIX signals are **not queued**—if 5 children exit simultaneously, the kernel may deliver only a single `SIGCHLD`.

```c
#define _POSIX_C_SOURCE 200809L

#include <errno.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

static volatile sig_atomic_t children_reaped = 0;

/* Async-signal-safe SIGCHLD handler: saves errno, loops WNOHANG */
static void sigchld_handler(int signo) {
    (void)signo;
    int saved_errno = errno;
    int status;
    pid_t pid;

    while ((pid = waitpid(-1, &status, WNOHANG)) > 0) {
        children_reaped++;
    }
    errno = saved_errno;
}

int main(void) {
    struct sigaction sa;
    sa.sa_handler = sigchld_handler;
    sigemptyset(&sa.sa_mask);
    /* SA_RESTART auto-restarts interrupted syscalls; SA_NOCLDSTOP ignores SIGSTOP */
    sa.sa_flags = SA_RESTART | SA_NOCLDSTOP;

    if (sigaction(SIGCHLD, &sa, NULL) < 0) {
        perror("sigaction");
        return EXIT_FAILURE;
    }

    const int num_children = 3;
    for (int i = 0; i < num_children; i++) {
        fflush(NULL);
        pid_t pid = fork();
        if (pid < 0) {
            perror("fork");
            return EXIT_FAILURE;
        }
        if (pid == 0) {
            /* Child process replaces itself with /bin/echo */
            char msg[64];
            snprintf(msg, sizeof(msg), "Hello from worker child #%d (PID %d)", i + 1, getpid());
            char *args[] = { "echo", msg, NULL };
            execvp("echo", args);
            perror("execvp");
            _exit(127);
        }
    }

    /* Wait until all children have been asynchronously reaped */
    while (children_reaped < num_children) {
        pause();
    }

    printf("Parent (PID %d): all %d children cleanly reaped (zero zombies).\n",
           getpid(), (int)children_reaped);
    return EXIT_SUCCESS;
}
```

---

## 4. POSIX Threads (`pthreads`) Architecture

On Linux, threads are implemented as kernel-scheduled lightweight processes (NPTL — Native POSIX Thread Library) created via `clone(CLONE_VM | CLONE_FS | CLONE_FILES | CLONE_SIGHAND | CLONE_THREAD, ...)`.

```text
  Single Process Virtual Address Space (PID = 4200)
  ┌──────────────────────────────────────────────────────────────┐
  │  SHARED across all threads:                                  │
  │    - Text (code) segment      - Global / static variables    │
  │    - Heap (malloc/free)       - Open File Descriptor Table   │
  │    - Signal handlers          - Current working directory    │
  ├───────────────────────┬──────────────────────┬───────────────┤
  │ Thread 1 (TID 4200)   │ Thread 2 (TID 4201)  │ Thread 3 ...  │
  │  - Private Stack      │  - Private Stack     │  - Private    │
  │  - CPU Registers      │  - CPU Registers     │    Stack      │
  │  - Thread-local errno │  - Thread-local errno│  - Signal mask│
  └───────────────────────┴──────────────────────┴───────────────┘
```

### Core `pthreads` Lifecycle API (Compile with `-pthread`)

- **`pthread_create(&tid, attr, start_routine, arg)`**: Spawns a new thread executing `start_routine(arg)`. Returns `0` on success or a positive error code directly (does **not** set `errno`).
- **`pthread_join(tid, &retval)`**: Blocks until thread `tid` terminates and reclaims its stack and kernel resources. Failing to join a joinable thread creates a **zombie thread** leaking its stack (~8 MB virtual memory).
- **`pthread_detach(tid)`**: Marks a thread so its resources are reclaimed automatically upon exit; detached threads cannot be joined.

---

## 5. Race Conditions and Synchronization Primitives

Because threads share the heap and global memory, even a simple increment `counter++` is **not atomic**—it compiles into three machine instructions (`LOAD`, `ADD`, `STORE`). Two threads running on separate CPU cores can interleave these instructions and silently lose updates (a **data race**).

### Synchronization Primitives Compared

| Primitive | Header / Type | Primary Use Case | Ownership / Semantics |
| :--- | :--- | :--- | :--- |
| **Mutex** | `<pthread.h>` `pthread_mutex_t` | Mutual exclusion around critical sections | Owned by locking thread; only that thread may unlock |
| **Condition Variable** | `<pthread.h>` `pthread_cond_t` | Sleep efficiently until shared predicate becomes true | Always paired with a mutex; must wait in a `while` loop |
| **POSIX Semaphore** | `<semaphore.h>` `sem_t` | Counting resource permits or cross-thread signaling | No ownership; Thread A can `sem_wait`, Thread B can `sem_post` |
| **RW Lock** | `<pthread.h>` `pthread_rwlock_t` | Read-heavy data structures | Multiple concurrent readers OR one exclusive writer |
| **C11 Atomics** | `<stdatomic.h>` `_Atomic` | Lock-free counters, flags, state machines | Hardware atomic CPU instructions (`LOCK XADD`, CAS) |

### Golden Rules of `pthread_cond_t`

1. Always hold the associated mutex when checking the condition and calling `pthread_cond_wait(&cond, &mtx)`.
2. `pthread_cond_wait()` atomically unlocks the mutex and sleeps; when woken, it re-acquires the mutex before returning.
3. **ALWAYS wrap `pthread_cond_wait()` in a `while (!condition)` loop**—never an `if` statement—to guard against **spurious wakeups** (kernel/OS waking a thread without a signal) and **stolen wakeups** (another thread consuming the work before you re-acquire the mutex).

---

## 6. Complete Thread-Safe Producer-Consumer in C (`pthreads`)

This production-style bounded ring buffer uses a `pthread_mutex_t` and two `pthread_cond_t` variables (`not_empty`, `not_full`) with zero busy-waiting:

```c
#define _POSIX_C_SOURCE 200809L

#include <pthread.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

#define QUEUE_CAPACITY 8
#define TOTAL_ITEMS    32

typedef struct {
    int buffer[QUEUE_CAPACITY];
    size_t head;
    size_t tail;
    size_t count;
    bool done;
    pthread_mutex_t mtx;
    pthread_cond_t not_empty;
    pthread_cond_t not_full;
} bounded_queue_t;

static void queue_init(bounded_queue_t *q) {
    q->head = q->tail = q->count = 0;
    q->done = false;
    pthread_mutex_init(&q->mtx, NULL);
    pthread_cond_init(&q->not_empty, NULL);
    pthread_cond_init(&q->not_full, NULL);
}

static void queue_destroy(bounded_queue_t *q) {
    pthread_mutex_destroy(&q->mtx);
    pthread_cond_destroy(&q->not_empty);
    pthread_cond_destroy(&q->not_full);
}

static void queue_push(bounded_queue_t *q, int item) {
    pthread_mutex_lock(&q->mtx);
    while (q->count == QUEUE_CAPACITY) {
        pthread_cond_wait(&q->not_full, &q->mtx);
    }
    q->buffer[q->tail] = item;
    q->tail = (q->tail + 1) % QUEUE_CAPACITY;
    q->count++;
    pthread_cond_signal(&q->not_empty);
    pthread_mutex_unlock(&q->mtx);
}

static bool queue_pop(bounded_queue_t *q, int *out_item) {
    pthread_mutex_lock(&q->mtx);
    while (q->count == 0 && !q->done) {
        pthread_cond_wait(&q->not_empty, &q->mtx);
    }
    if (q->count == 0 && q->done) {
        pthread_mutex_unlock(&q->mtx);
        return false;
    }
    *out_item = q->buffer[q->head];
    q->head = (q->head + 1) % QUEUE_CAPACITY;
    q->count--;
    pthread_cond_signal(&q->not_full);
    pthread_mutex_unlock(&q->mtx);
    return true;
}

static void *producer_fn(void *arg) {
    bounded_queue_t *q = (bounded_queue_t *)arg;
    for (int i = 1; i <= TOTAL_ITEMS; i++) {
        queue_push(q, i);
    }
    pthread_mutex_lock(&q->mtx);
    q->done = true;
    pthread_cond_broadcast(&q->not_empty); /* Wake ALL waiting consumers */
    pthread_mutex_unlock(&q->mtx);
    return NULL;
}

static void *consumer_fn(void *arg) {
    bounded_queue_t *q = (bounded_queue_t *)arg;
    long sum = 0;
    int item = 0;
    while (queue_pop(q, &item)) {
        sum += item;
    }
    return (void *)sum;
}

int main(void) {
    bounded_queue_t q;
    queue_init(&q);

    pthread_t prod, cons1, cons2;
    pthread_create(&prod, NULL, producer_fn, &q);
    pthread_create(&cons1, NULL, consumer_fn, &q);
    pthread_create(&cons2, NULL, consumer_fn, &q);

    void *r1 = NULL, *r2 = NULL;
    pthread_join(prod, NULL);
    pthread_join(cons1, &r1);
    pthread_join(cons2, &r2);

    long total = (long)r1 + (long)r2;
    printf("Consumer 1 sum=%ld, Consumer 2 sum=%ld, Total=%ld (Expected %d)\n",
           (long)r1, (long)r2, total, TOTAL_ITEMS * (TOTAL_ITEMS + 1) / 2);

    queue_destroy(&q);
    return EXIT_SUCCESS;
}
```

### POSIX Counting Semaphore (`sem_t`) Example Pattern

When limiting concurrency to `N` worker slots (e.g., max 4 simultaneous DB connections), a POSIX semaphore is simpler than a mutex + condvar:

```c
#include <semaphore.h>

sem_t pool_slots;
sem_init(&pool_slots, 0, 4); /* pshared=0 (threads in same process), initial value=4 */

/* Worker thread acquires a permit (blocks if 0), does work, then releases */
sem_wait(&pool_slots);
/* ... critical bounded resource usage ... */
sem_post(&pool_slots);

sem_destroy(&pool_slots);
```

Compile any `pthreads` / semaphore program with `-pthread` (which sets both compiler preprocessor flags and links `libpthread`):

```bash
gcc -std=c17 -Wall -Wextra -Werror -pthread -O2 prodcons.c -o prodcons
./prodcons
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - C Programming, POSIX, and System Calls](./01-C-Programming-POSIX-and-System-Calls.md) | [Index](../../../README.md) | [03 - IPC and Linux Socket Programming in C →](./03-IPC-and-Linux-Socket-Programming-in-C.md) |
