<div align="center">

# 14. Advanced Docker Internals — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 13. Docker Security](./13_Docker_Security.md) | [➡️ Next: 15. Cleanup & Disk Management](./15_Cleanup_and_Disk_Management.md)

</div>

---

<div align="justify">

## 📊 Topic Classification & Overview

| Part | Section | Question Range | Primary Focus |
| :--- | :--- | :--- | :--- |
| **Part 1** | ⚡ Quick Revision | `Q1 – Q7` | UnionFS, Copy-on-Write, runtime stack, OCI bundle, BuildKit, `docker events`, Swarm mode |
| **Part 2** | 🟢 Beginner | `Q8 – Q12` | `daemon.json`, Engine REST API, `HEALTHCHECK` state machine, plugins, Swarm roles |
| **Part 3** | 🟡 Intermediate | `Q13 – Q18` | `overlay2` mount layers, `shim` & `runc` handoff, `copy_up` penalty, storage drivers, BuildKit DAG, Swarm Raft/mesh |
| **Part 4** | 🔴 Advanced | `Q19 – Q22` | `buildx` QEMU vs native, `overlay2` whiteouts, remote build caches, Rootless internals |
| **Part 5** | 🛠️ Scenario-Based | `Q23 – Q25` | Zero-downtime `dockerd` reload (`live-restore`), 2 GB `copy_up` spike, 3 AM `docker events` forensics |
| **Part 6** | ⭐ FAQs | `Q26 – Q28` | Host kernel vs hypervisor, `/var/lib/docker/overlay2` layout, why Docker split its daemon |

---

## 🗂️ `overlay2` Storage Driver Directory Layers

| `overlay2` Layer | Read / Write Mode | Backing Source | Exact Technical Role |
| :--- | :--- | :--- | :--- |
| **`lowerdir`** | Read-Only (`ro`) | Immutable Docker image layers (`diff/` dirs) | Stacked base and intermediate image layers shared across all containers using the same image |
| **`upperdir`** | Read-Write (`rw`) | Thin container-specific writable layer (`diff/`) | Stores all newly created files, `copy_up` modified files, and whiteout deletion markers |
| **`workdir`** | Internal Kernel Scratch | Empty directory on the same filesystem as `upperdir` | Used internally by the Linux OverlayFS kernel module to prepare atomic `copy_up` and rename operations |
| **`merged`** | Unified View (`rw`) | Kernel OverlayFS virtual mountpoint | The single combined filesystem tree mounted as `/` (`rootfs`) inside the running container |

---

## ⚙️ Container Runtime Stack (`dockerd` → `containerd` → `shim` → `runc`)

| Component | Daemon / Short-Lived | Protocol / Interface | Core Responsibility |
| :--- | :--- | :--- | :--- |
| **`dockerd`** | Long-running daemon | HTTP REST API (`/var/run/docker.sock`) | Handles CLI requests, Docker builds, high-level networks, volumes, and image management; calls `containerd` over gRPC |
| **`containerd`** | Long-running daemon | gRPC API (`/run/containerd/containerd.sock`) | Industry-standard CNCF container supervisor managing image pulls/unpacking and container lifecycle execution |
| **`containerd-shim-runc-v2`** | Per-container daemon | `ttrpc` / stdio pipes | Stays alive as the direct parent of the container process; holds `stdout`/`stderr` pipes open, reaps exit codes, enables daemonless restarts |
| **`runc`** | **Short-lived CLI binary** | OCI Runtime Spec (`config.json`) | Calls Linux `clone()`/`unshare()` syscalls to create namespaces, `cgroups`, and `pivot_root`, starts the app, and **exits immediately** |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is a Union Filesystem in Docker, and which storage driver is the modern Linux standard?

**Difficulty:** Beginner | **Answer:** A Union Filesystem stacks multiple read-only image directories and one thin writable container directory into a single unified directory view, with [`overlay2`](https://docs.docker.com/engine/storage/drivers/overlayfs-driver/) serving as the default, recommended storage driver on all modern Linux distributions.

### Q2. What is the Copy-on-Write (CoW) mechanism in Docker containers?

**Difficulty:** Beginner | **Answer:** [Copy-on-Write (CoW)](https://docs.docker.com/engine/storage/drivers/#copy-on-write-cow-strategy) allows multiple containers to share read-only image layers cleanly until a container modifies an existing file, at which point Docker copies only that file up into the container's private writable layer before editing it.

### Q3. What are the respective roles of `dockerd`, `containerd`, and `runc` when starting a container?

**Difficulty:** Beginner | **Answer:** [`dockerd`](https://docs.docker.com/engine/daemon/) exposes the Docker Engine API, delegates lifecycle supervision to `containerd` over gRPC, which spawns a `containerd-shim-runc-v2` process that invokes `runc` to create the Linux namespaces and start the container process.

### Q4. What is an OCI Runtime Bundle (`config.json` + `rootfs`)?

**Difficulty:** Beginner | **Answer:** An [OCI Runtime Bundle](https://docs.docker.com/engine/daemon/alternative-runtimes/) is the standardized on-disk contract passed to `runc`, consisting of a `rootfs` directory (the container's `merged` filesystem) and a `config.json` file specifying namespaces, `cgroups`, mounts, capabilities, and the entrypoint command.

### Q5. What is BuildKit in Docker, and how does it improve `docker build` performance?

**Difficulty:** Beginner | **Answer:** [BuildKit](https://docs.docker.com/build/buildkit/) is Docker's default next-generation build engine that compiles `Dockerfile` stages into a concurrent Directed Acyclic Graph (DAG), skipping unused stages and adding secret mounts, cache mounts, and faster layer transfers.

### Q6. How do you stream real-time container and daemon lifecycle events in Docker?

**Difficulty:** Beginner | **Answer:** Running [`docker events`](https://docs.docker.com/reference/cli/docker/system/events/) streams real-time daemon events—including container `create`, `start`, `die`, `oom`, `health_status`, volume `mount`, and network `connect`—directly from `dockerd`.

### Q7. What is Docker Swarm mode at a high level?

**Difficulty:** Beginner | **Answer:** [Docker Swarm mode](https://docs.docker.com/engine/swarm/) is a lightweight native clustering and orchestration engine built directly into Docker Engine (`docker swarm init`) that manages declarative `docker service` replicas across manager and worker Linux hosts without external dependencies.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. How is the `/etc/docker/daemon.json` file used to configure and tune the Docker Engine?

**Difficulty:** Beginner | **Answer:** [`/etc/docker/daemon.json`](https://docs.docker.com/engine/daemon/config/) is the central JSON configuration file read by `dockerd` on Linux to set global daemon behavior such as storage drivers, log rotation (`log-opts`), custom `data-root`, DNS servers, registry mirrors, and `live-restore`.

- **Technical Explanation:** Configuring settings declaratively in `/etc/docker/daemon.json` is cleaner and more maintainable than overriding systemd unit flags (`ExecStart=/usr/bin/dockerd -H ...`). In fact, defining the same option in both `daemon.json` and systemd CLI flags causes `dockerd` startup to fail with a conflict error.
- **Important Interview Points:** Many non-disruptive changes (like log configuration or debug logging) can be reloaded dynamically with `sudo systemctl reload docker` (`SIGHUP`) without restarting `dockerd`.

```json
{
  "storage-driver": "overlay2",
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" },
  "live-restore": true
}
```

### Q9. How does the Docker CLI communicate with the Docker Engine REST API?

**Difficulty:** Beginner | **Answer:** The `docker` CLI is a thin client that translates every command (such as `docker ps` or `docker run`) into HTTP requests sent to the [Docker Engine REST API](https://docs.docker.com/reference/api/engine/) listening on the local Unix domain socket `/var/run/docker.sock` (or remote TCP/SSH).

- **Technical Explanation:** Because the client and daemon are decoupled over HTTP REST, you can query `dockerd` directly using `curl --unix-socket /var/run/docker.sock` or connect your local `docker` CLI to a remote Linux host securely via `DOCKER_HOST=ssh://user@remote-host` or `docker context`.
- **Important Interview Points:** Never expose `dockerd` on unauthenticated TCP port `2375` over a network; always use SSH contexts or mutual TLS (`2376`).

```bash
# Query running containers directly from the Docker Engine REST API via Unix socket
curl -s --unix-socket /var/run/docker.sock http://localhost/containers/json | head -c 200
```

### Q10. How does the Docker `HEALTHCHECK` state machine (`starting`, `healthy`, `unhealthy`) work?

**Difficulty:** Beginner | **Answer:** When a container defines a [`HEALTHCHECK`](https://docs.docker.com/reference/dockerfile/#healthcheck), its health status initializes as `starting`, transitions to `healthy` as soon as a probe exits `0`, and flips to `unhealthy` only after `--retries` consecutive probes fail (exit `1` or exceed `--timeout`).

- **Technical Explanation:** Four tuning flags control the state machine: `--interval` (time between checks, default `30s`), `--timeout` (max execution window per check, default `30s`), `--start-period` (grace window for slow-booting apps like Java/databases where failures do not count toward retries), and `--retries` (default `3`).
- **Important Interview Points:** Standalone Docker Engine does **not** automatically restart an `unhealthy` container by itself! It updates container status, emits a `health_status: unhealthy` event, and lets `docker compose` (`condition: service_healthy`) or Swarm reschedule tasks.

```dockerfile
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
```

### Q11. How does Docker's plugin architecture extend volumes, networking, and authorization?

**Difficulty:** Beginner | **Answer:** [Docker Engine plugins](https://docs.docker.com/engine/extend/) are out-of-process extensions communicating with `dockerd` via HTTP-over-Unix-sockets in `/run/docker/plugins/` to add custom volume storage backends, multi-host network drivers, log drivers, and API authorization (`authz`) policies.

- **Technical Explanation:** Modern managed plugins (`docker plugin install`) run inside their own isolated `runc` containers under `/var/lib/docker/plugins/` independent of regular `docker ps` workloads. For example, an `authz` plugin intercepts every Engine REST API call to block unauthorized flags like `--privileged` or host `/` bind mounts.
- **Important Interview Points:** Because plugins run out-of-process, a crashed third-party volume or logging plugin will not crash `dockerd` itself.

```bash
# List installed managed Docker Engine plugins
docker plugin ls
```

### Q12. In Docker Swarm theory, what is the difference between Manager nodes, Worker nodes, and a declarative `docker service`?

**Difficulty:** Beginner | **Answer:** In [Docker Swarm](https://docs.docker.com/engine/swarm/key-concepts/), **Manager nodes** maintain cluster state, orchestrate scheduling, and serve the Swarm API, **Worker nodes** solely execute assigned containers (tasks), and a **`docker service`** defines the desired replica count, image, and rolling-update policy.

- **Technical Explanation:** Unlike `docker run` (imperative single-container launch), `docker service create --replicas 3` is declarative: if a Worker node crashes, the Manager leader detects the lost heartbeat and automatically reschedules replacement tasks onto healthy nodes to restore the desired count of 3.
- **Important Interview Points:** Managers can also run workloads by default unless set to `docker node update --availability drain <manager>`, which isolates control-plane stability in production clusters.

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. How do `lowerdir`, `upperdir`, `workdir`, and `merged` work together inside the `overlay2` storage driver?

**Difficulty:** Intermediate | **Answer:** When starting a container, [`overlay2`](https://docs.docker.com/engine/storage/drivers/overlayfs-driver/#how-the-overlay2-driver-works) runs a Linux `mount -t overlay` syscall combining stacked read-only image layers (`lowerdir`), a fresh container-writable directory (`upperdir`), and an atomic scratch directory (`workdir`) into the unified `merged` mountpoint.

- **Technical Explanation:** To avoid hitting the Linux kernel page-size limit on mount options when an image has dozens of layers, `overlay2` creates short, 26-character symbolic links inside `/var/lib/docker/overlay2/l/` pointing to each layer's `diff` directory. Inside the container, `pivot_root` makes `merged/` appear as `/`.
- **Important Interview Points:** You can inspect the exact paths of `LowerDir`, `UpperDir`, `WorkDir`, and `MergedDir` for any image or running container using `docker inspect` under `.GraphDriver.Data`.

```bash
# Inspect exact overlay2 host paths for a running container
docker inspect -f '{{json .GraphDriver.Data}}' web-app
```

### Q14. Why does `runc` exit immediately after creating a container, and what does `containerd-shim-runc-v2` do?

**Difficulty:** Intermediate | **Answer:** `runc` is a lightweight command-line OCI runtime that configures namespaces/`cgroups`, `exec`s the container process, and exits so no heavy runtime daemon overhead persists per container. [`containerd-shim-runc-v2`](https://github.com/containerd/containerd/blob/main/core/runtime/v2/README.md) remains as the tiny (~5–10 MB) parent process of the container.

- **Technical Explanation:** If `containerd` or `dockerd` directly parented the container process, restarting `dockerd` would close `stdout`/`stderr` pipes (`SIGPIPE`) and orphan processes to `systemd` (`PID 1`), losing exit codes. Instead, the `shim` holds open container file descriptors/TTYs, reaps child processes if needed, and reports the final exit status back to `containerd` whenever it reconnects.
- **Important Interview Points:** On any Linux host running 5 containers, `ps aux | grep shim` shows 5 `containerd-shim-runc-v2` processes and **zero** running `runc` processes!

```bash
# Observe containerd-shim-runc-v2 parenting the container PID on a Linux host
ps -ef | grep -E "dockerd|containerd-shim"
```

### Q15. Why does modifying a large file from an image layer hurt first-write I/O performance (`copy_up`) and bloat disk usage?

**Difficulty:** Intermediate | **Answer:** `overlay2` performs Copy-on-Write at the **entire file level**, not at the block level. When a container modifies even 1 byte of a 1 GB file residing in `lowerdir`, the kernel synchronously copies the entire 1 GB file into `upperdir` (`copy_up`) before completing the `write()` syscall.

- **Technical Explanation:** During `copy_up`, the write call blocks until the full file finishes copying from `lowerdir` to `upperdir`, causing sudden I/O latency spikes and duplicating 1 GB on `/var/lib/docker`. Subsequent writes to that file hit `upperdir` at normal speed, because `copy_up` happens only once per file per container.
- **Important Interview Points:** This is the primary technical reason write-heavy databases (PostgreSQL, MySQL) **must** use Docker Volumes (`--mount type=volume`), which completely bypass `overlay2` and write directly to the native Linux `ext4`/`xfs` filesystem.

### Q16. How does `overlay2` compare to `btrfs` and `zfs` storage drivers on Linux?

**Difficulty:** Intermediate | **Answer:** [`overlay2`](https://docs.docker.com/engine/storage/drivers/select-storage-driver/) is a file-level union filesystem backed by battle-tested `ext4` or `xfs` (requiring `d_type=true`), whereas `btrfs` and `zfs` are block-level Copy-on-Write filesystems using subvolumes and snapshots.

- **Technical Explanation:** Because `overlay2` shares Linux page cache memory across multiple containers reading the same `lowerdir` `libc.so` or binary inode, memory density is exceptionally high. While `btrfs`/`zfs` avoid whole-file `copy_up` penalties via block-level CoW, they consume significantly more RAM (especially ZFS ARC) and fragment under heavy container churn.
- **Important Interview Points:** For 99% of Linux production workloads, `overlay2` on `xfs` (formatted with `ftype=1`) or `ext4` is Docker's official standard.

### Q17. How does BuildKit use LLB (Low-Level Builder) DAG execution and `RUN --mount=type=cache` to speed up builds?

**Difficulty:** Intermediate | **Answer:** BuildKit compiles `Dockerfile` text into **LLB (Low-Level Builder)**—a binary intermediate dependency graph—allowing independent stages in a multi-stage `Dockerfile` to execute **in parallel** while skipping unreferenced stages entirely.

- **Technical Explanation:** Additionally, `RUN --mount=type=cache,target=/root/.cache/pip` mounts a persistent BuildKit-managed cache directory across separate `docker build` runs. Even when `requirements.txt` changes and invalidates the layer cache, `pip`/`apt`/`go`/`npm` reuses previously downloaded wheels/modules instead of redownloading from the internet, without baking cache files into the final image!
- **Important Interview Points:** Distinguish `RUN --mount=type=cache` (persists across builds on the builder, excluded from image) from layer caching (reuses an entire unchanged `RUN` snapshot).

```dockerfile
# syntax=docker/dockerfile:1
FROM golang:1.23-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod go mod download
```

### Q18. How does Docker Swarm's Raft consensus group and Ingress Routing Mesh work conceptually?

**Difficulty:** Intermediate | **Answer:** Swarm Manager nodes form an encrypted **[Raft consensus group](https://docs.docker.com/engine/swarm/raft/)** requiring a strict quorum majority ($\lfloor N/2 \rfloor + 1$) to commit cluster state, while the **Ingress Routing Mesh** uses Linux IPVS (`ipvsadm`) and an overlay network so any node accepts traffic on a published service port and routes it to an active container task.

- **Technical Explanation:** Because Raft tolerates up to $\lfloor (N-1)/2 \rfloor$ manager failures, production Swarms use odd manager counts (**3 or 5 managers**—a 2-manager cluster actually has *lower* availability than 1 manager because losing either node breaks majority!). Meanwhile, IPVS load-balances incoming requests in kernel space even if the hit node runs zero replicas of that service.
- **Important Interview Points:** Never deploy an even number of Raft managers (2 or 4), and avoid >7 managers due to Raft replication chatter latency.

---

## 🔴 Part 4: Advanced Interview Questions

### Q19. How does `docker buildx` perform multi-platform (`linux/amd64`, `linux/arm64`) builds using QEMU `binfmt_misc` vs native builder nodes?

**Difficulty:** Advanced | **Answer:** [`docker buildx`](https://docs.docker.com/build/building/multi-platform/) builds multi-architecture OCI image indexes either by emulating foreign CPU instructions via Linux kernel **`binfmt_misc` + QEMU user-mode emulation**, or by dispatching platform-specific stages natively through cross-compilation (`$BUILDPLATFORM` / `$TARGETARCH`) or multi-node `buildx` builders.

- **Technical Explanation:** With QEMU emulation, an `x86_64` host translates every `arm64` instruction inside `RUN` steps in user space—convenient, but 5–10x slower for heavy C++/Rust/Webpack compilation. Using `FROM --platform=$BUILDPLATFORM golang:1.23` runs the compiler at native host CPU speed while setting `GOARCH=$TARGETARCH` to emit native `arm64` and `amd64` binaries packed under one manifest list.
- **Important Interview Points:** A multi-arch `buildx --push` outputs an **OCI Image Index** (manifest list) so `docker pull myapp:1.0` automatically selects `linux/arm64` on Apple Silicon/Graviton and `linux/amd64` on Intel/AMD servers.

```bash
# Build and push a multi-arch manifest list for amd64 and arm64
docker buildx build --platform linux/amd64,linux/arm64 -t org/myapp:1.0 --push .
```

### Q20. How do whiteout files and opaque directories represent deleted files in `overlay2`?

**Difficulty:** Advanced | **Answer:** Because `lowerdir` image layers are strictly read-only, deleting a file or directory inside a container or `RUN rm` step cannot alter `lowerdir`. Instead, `overlay2` creates a special **`0,0` character device "whiteout" file** (or an `trusted.overlay.opaque="y"` extended attribute for directories) inside `upperdir` to hide the underlying object from `merged`.

- **Technical Explanation:** When `rm /etc/sample.conf` runs, the Linux OverlayFS driver creates a character device node with major/minor number `0, 0` at `upperdir/etc/sample.conf`. When reading `merged/etc`, the kernel sees the `0,0` character device and omits `sample.conf` from directory listings—while the original bytes still sit untouched inside `lowerdir`.
- **Important Interview Points:** Understanding whiteout files explains both why `RUN rm bigfile.zip` never shrinks an image if `bigfile.zip` was added in an earlier `RUN` layer, and why deleted secrets remain recoverable from layer tarballs.

### Q21. How do BuildKit remote and inline caches (`--cache-to` / `--cache-from`) accelerate ephemeral build environments?

**Difficulty:** Advanced | **Answer:** On ephemeral build hosts where local `/var/lib/docker` cache starts empty, BuildKit's [`--cache-to` and `--cache-from`](https://docs.docker.com/build/cache/backends/) export build cache metadata and layer blobs externally (to a container registry or local directory) and pull only matching unchanged layer digests on future builds.

- **Technical Explanation:** `type=inline` embeds simple cache metadata directly inside the pushed production image config (only final-stage layers), whereas `type=registry,ref=org/app:buildcache,mode=max` stores **all** intermediate multi-stage builder layers in a separate registry tag. BuildKit queries remote layer hashes first and lazily downloads blobs only when needed.
- **Important Interview Points:** Always specify `mode=max` with `type=registry` for multi-stage `Dockerfile`s; default `mode=min` only caches layers present in the final runtime stage, missing the expensive compilation stage!

```bash
# Export and reuse full multi-stage BuildKit cache via a registry tag
docker buildx build \
  --cache-from type=registry,ref=org/myapp:cache \
  --cache-to type=registry,ref=org/myapp:cache,mode=max \
  -t org/myapp:1.0 --push .
```

### Q22. How does Rootless Docker execute `dockerd` and networking (`rootlesskit` / `slirp4netns`) without host root privileges?

**Difficulty:** Advanced | **Answer:** [Rootless Docker](https://docs.docker.com/engine/security/rootless/#how-it-works) launches `dockerd`, `containerd`, and `runc` inside a Linux `user` and `mount` namespace created by `rootlesskit`, mapping subordinate UID ranges from `/etc/subuid` using the `newuidmap`/`newgidmap` helpers and handling packet forwarding in user space via `slirp4netns` or `pasta`.

- **Technical Explanation:** Because unprivileged Linux users cannot create host-level `docker0` bridges or modify root `iptables`, `slirp4netns`/`pasta` creates a TAP interface inside the rootless network namespace and translates container TCP/UDP packets into ordinary unprivileged socket calls on the host OS, storing daemon state in `~/.local/share/docker` instead of `/var/lib/docker`.
- **Important Interview Points:** For `cgroups` resource limits (`--memory`, `--cpus`) to work in Rootless Docker, the Linux host must run **`cgroups v2`** with systemd user delegation enabled.

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. You need to restart the `dockerd` systemd service on a Linux host for a daemon config update without stopping running production containers. How does this work internally?

**Difficulty:** Intermediate | **Answer:** Enabling `"live-restore": true` in `/etc/docker/daemon.json` prevents `dockerd` from sending `SIGTERM` to `containerd` on shutdown. Because each container is parented by its independent `containerd-shim-runc-v2` process, running containers keep executing and serving network traffic while `dockerd` restarts and reconnects.

- **Technical Explanation:** Without `live-restore`, stopping `systemctl stop docker` instructs `dockerd` to gracefully stop all managed containers by default. With `live-restore: true`, `dockerd` detaches cleanly, `shim` buffers recent logs in ring buffers, and once `dockerd` starts back up, it re-attaches to `containerd` and adopts all running containers seamlessly.
- **Important Interview Points:** Note that `live-restore` is incompatible with Docker Swarm mode (since Swarm orchestration requires active manager/agent daemon heartbeats) and is meant for standalone Docker Engine hosts.

```bash
# Verify live-restore is active before restarting dockerd
docker info --format '{{.LiveRestoreEnabled}}'
sudo systemctl restart docker
```

### Q24. A container modifies a single line in a 2 GB dataset file baked into an image layer, causing a 15-second freeze on first request and doubling disk usage. Explain the `overlay2` cause and fix.

**Difficulty:** Advanced | **Answer:** The 15-second freeze and +2 GB disk spike are caused by `overlay2`'s whole-file `copy_up` behavior: opening a 2 GB `lowerdir` file with write flags (`O_WRONLY`/`O_RDWR`) forces the Linux kernel to copy all 2 GB into `upperdir` synchronously before writing the single line. Fix this by moving the mutable dataset onto a Docker named volume or bind mount.

- **Technical Explanation:** Volumes mount directly onto a subdirectory inside `merged`, bypassing `overlay2` union mechanics completely so standard Linux block-level page-cache writes occur instantaneously without duplicating the 2 GB file.
- **Important Interview Points:** Even `chmod` or `chown` (`touch` metadata updates) on large files inside `Dockerfile` `RUN` layers triggers a full `copy_up` duplicate layer—always set ownership via `COPY --chown=10001:10001` instead of a separate `RUN chown -R`!

### Q25. An intermittent container crash happened between 03:00 and 03:15 AM, and the container auto-restarted (`--restart=always`). How do you reconstruct the exact failure timeline using Docker internals?

**Difficulty:** Intermediate | **Answer:** Query `dockerd`'s historical event stream using [`docker events --since --until`](https://docs.docker.com/reference/cli/docker/system/events/) filtered by container name, combined with `docker inspect` (`RestartCount`, `OOMKilled`, `ExitCode`) to see whether the kernel fired an `oom` event prior to `die` and `start`.

- **Technical Explanation:** When `--restart=always` restarts a crashed container, `docker ps` resets the `STATUS` uptime (`Up 4 hours`), hiding the 3 AM outage from casual inspection unless you check `RestartCount` or historical daemon events (`oom` -> `die (exitCode=137)` -> `start`).
- **Important Interview Points:** `docker events` keeps a bounded in-memory buffer inside `dockerd` (default ~1000 events), making `--since` and `--until` an invaluable native forensic tool on Linux hosts.

```bash
# Reconstruct exact 03:00-03:15 container crash and OOM events
docker events --since "2026-11-29T03:00:00" --until "2026-11-29T03:15:00" \
  --filter 'container=api-svc'
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Does Docker use a hypervisor on Linux, or do containerized processes run directly on the host kernel?

**Difficulty:** Beginner | **Answer:** On **Linux**, Docker uses **zero hypervisor**—containerized processes are ordinary native Linux processes executed directly on the host kernel, isolated via namespaces and `cgroups`. (Only Docker Desktop on Windows/macOS spins up a lightweight Linux VM because containers require a Linux kernel.)

- **Technical Explanation:** If you run `nginx` inside a container on Ubuntu, running `ps aux | grep nginx` on the Ubuntu host shows that exact `nginx` process running natively with its real host PID alongside a container-scoped `PID 1` inside its `pid` namespace.
- **Important Interview Points:** Distinguishing native Linux Docker (zero VM overhead) from Docker Desktop on macOS/Windows (uses LinuxKit/WSL2 VM) clears up one of the most common junior interview traps.

### Q27. Where are image layers and writable container layers physically stored under `/var/lib/docker/overlay2`?

**Difficulty:** Intermediate | **Answer:** Under `/var/lib/docker/overlay2/` (default `data-root`), each image layer and each container's writable `upperdir` gets its own hashed directory containing `diff/` (actual filesystem contents), `link` (short symlink ID), `lower` (parent layer links), and—for running containers—`work/` and `merged/`.

- **Technical Explanation:** Meanwhile, `/var/lib/docker/image/overlay2/` stores JSON content-addressable manifest and layer metadata mapping image SHA-256 digests to their physical `overlay2/<cache-id>/diff` directories, while `/var/lib/docker/containers/<container-id>/` holds `config.v2.json`, `hostconfig.json`, and `*-json.log` stdout logs.
- **Important Interview Points:** **Never** manually `rm -rf` individual subdirectories inside `/var/lib/docker/overlay2/`—doing so corrupts `dockerd`'s layer graph metadata; always use `docker image/container/system prune`.

### Q28. Why did Docker split its monolithic daemon into `dockerd`, `containerd`, and `runc`?

**Difficulty:** Intermediate | **Answer:** Docker modularized its original monolithic engine to standardize container execution under the **Open Container Initiative (OCI)** (`runc`), decouple running container processes from daemon restarts (`shim` + `containerd`), and provide a clean, reusable supervisor (`containerd`) across the Linux ecosystem.

- **Technical Explanation:** Before Docker 1.11, upgrading or crashing the single Docker daemon killed every running container on the host. Extracting OCI-compliant `runc` and CNCF `containerd` gave operators daemonless container stability (`live-restore`) and guaranteed that an OCI image built once runs identically on any compliant Linux runtime.
- **Important Interview Points:** Mentioning both **OCI standardization** and **decoupling container uptime from daemon restarts** earns top marks from senior interviewers.

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 13. Docker Security](./13_Docker_Security.md) | [➡️ Next: 15. Cleanup & Disk Management](./15_Cleanup_and_Disk_Management.md)

</div>

</div>
