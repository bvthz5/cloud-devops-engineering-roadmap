# 04 — How Docker Uses Memory, Swap, `tmpfs` & `overlay2` Storage

Docker containers do **not** reserve private fixed RAM like Virtual Machines. Every container runs as isolated Linux processes sharing the **host kernel**, governed by **Linux Control Groups (`cgroups` v1 / v2)**.

---

## 1. How Container Memory Works Under the Hood

- **No Static Pre-Allocation:** Launching `docker run --memory=2g nginx` does *not* subtract 2 GB from host RAM immediately. The container only consumes physical pages as its processes allocate memory (`RSS`) or read files (`Page Cache`).
- **What Counts Inside `memory.current` (cgroup v2)?**
  1. **Process Anonymous RAM (`anon`)**: Heap, stack, application buffers.
  2. **Container Page Cache (`file`)**: Files read/written by the container (yes—shared page cache charged to the cgroup that pulled it in!).
  3. **Kernel Slab (`slab`)**: `dentry` and `inode` metadata objects allocated on behalf of the container.
  4. **`tmpfs` & `/dev/shm`**: Any files written to an in-memory `tmpfs` mount inside the container are billed directly to the container's cgroup memory limit!

---

## 2. Docker Memory & Swap Flags (Exact Mechanics)

```bash
docker run -d \
  --name api \
  --memory=512m \
  --memory-reservation=384m \
  --memory-swap=1g \
  --shm-size=256m \
  --mount type=tmpfs,destination=/app/cache,tmpfs-size=64m \
  my-api:1.0
```

| Flag | Default | Exact Behavior |
|---|---|---|
| **`-m` / `--memory`** | Unlimited (can OOM-crash the whole host!) | Hard upper limit of physical RAM (`memory.max`). Exceeding it (after swap is full) triggers the **cgroup OOM Killer** → **`Exit Code 137`** (`OOMKilled: true`). |
| **`--memory-reservation`** | `0` (unset) | Soft threshold (`memory.low` / `soft_limit`). Only enforced when the **host node** experiences memory contention. Must be `< --memory`. |
| **`--memory-swap`** | `2 × --memory` | **TRAP:** Represents **`RAM + Swap` combined**, NOT swap alone! Setting `--memory=512m --memory-swap=1g` gives **512m RAM + 512m Swap**. Setting `--memory=512m --memory-swap=512m` **disables swap** (`0` swap). Setting `-1` allows unlimited swap. |
| **`--shm-size`** | **`64m`** | Size of `/dev/shm` (`tmpfs`). Too small for headless Chrome, PyTorch DataLoaders, or PostgreSQL parallel workers → crashes with `Bus error` or `No space left on `/dev/shm``. |
| **`--oom-kill-disable`** | `false` | Dangerous unless `--memory` is set: freezes the container instead of killing it, risking host-wide lockups. |

---

## 3. Docker Storage Architecture: `overlay2`, Volumes, Bind Mounts & `tmpfs`

| Storage Mechanism | Where Data Lives on Host | Survives `docker rm`? | Memory / I/O Impact |
|---|---|---|---|
| **Container Writable Layer (`overlay2`)** | `/var/lib/docker/overlay2/<id>/diff` (`upperdir`) | **No** | Uses **Copy-on-Write (`copy_up`)**; heavy writes bloat container disk & pollute host Page Cache. |
| **Named Volume (`-v pgdata:/var/lib/postgresql/data`)** | `/var/lib/docker/volumes/<name>/_data` | **Yes** | Bypasses `overlay2` union overhead; native filesystem speed for databases. |
| **Bind Mount (`--mount type=bind,src=...,dst=...`)** | Any host directory | **Yes** | Direct host VFS access; watch UID/GID and SELinux `:z`/`:Z` labels. |
| **`tmpfs` Mount (`--mount type=tmpfs,dst=/tmp`)** | **Host RAM (volatile)** | **No** (wiped on stop) | Zero disk I/O; ideal for ephemeral secrets/tokens, **counts toward `--memory`**. |

### `overlay2` Directory Stack
```text
Container View  ──►  merged/   (unified read+write view seen inside container)
                        ▲
         ┌──────────────┴──────────────┐
     upperdir/                     lowerdir/
  (thin R/W layer)         (read-only stacked image layers)
```
When a container modifies an existing file from an image layer, `overlay2` performs **`copy_up`**: copies the entire file from `lowerdir` into `upperdir` before writing!

---

## 4. Inspecting Container Memory Live

```bash
docker stats --no-stream                                 # Live MEM USAGE / LIMIT, MEM %, PIDS
docker inspect -f '{{.State.OOMKilled}} Exit={{.State.ExitCode}}' api
# Inside container (cgroups v2):
cat /sys/fs/cgroup/memory.current
cat /sys/fs/cgroup/memory.max
```
> **JVM / Node.js / Go Container Gotcha:** Legacy runtimes read `/proc/meminfo` (the *host's* 64 GB RAM) instead of `/sys/fs/cgroup/memory.max` (the container's 512 MB limit)! Always use modern cgroup-aware runtimes (`Java 11+` `-XX:MaxRAMPercentage=75.0`, `Node 20+`, Go `GOMEMLIMIT`) so the garbage collector respects container limits.
