<div align="center">

# 02. Docker Architecture and Runtime — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Client-Server & OCI Runtime**

[⬅️ Prev: 01. Docker Fundamentals](./01_Docker_Fundamentals.md) | [🏠 Master Index](./README.md) | [➡️ Next: 03. Installation, Daemon & Service Management](./03_Installation_Daemon_and_Service_Management.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Client-Server Architecture** | Docker Client (`docker`), Docker Daemon (`dockerd`), Docker Host, Registry & Docker Hub |
| **API & Transport Layer** | Docker Engine REST API, Unix domain socket (`/var/run/docker.sock`), SSH transport, TLS TCP (`2376` vs `2375`) |
| **Modular Runtime Stack** | `dockerd` -> `containerd` -> `containerd-shim-runc-v2` -> `runc` execution hierarchy |
| **OCI Standards & Bundles** | Open Container Initiative (OCI) Image Spec, Runtime Spec (`config.json` + `rootfs`), Distribution Spec |
| **Storage & Resilience** | OverlayFS (`lowerdir`, `upperdir`, `merged`), Copy-on-Write (CoW), daemonless survival (`live-restore: true`) |

---

## 📊 Quick Comparison: Docker Runtime Stack

| Component | Layer Role | Stays Running per Container? | Primary Responsibility |
|:---|:---|:---|:---|
| **`docker` (CLI)** | User Client | No (exits when command finishes) | Parses CLI flags and sends HTTP REST requests to `dockerd` |
| **`dockerd`** | Engine Daemon | 1 per host | Exposes Docker REST API, manages networks, volumes, builds (BuildKit), and calls `containerd` |
| **`containerd`** | High-Level Runtime | 1 per host | Manages image pull/unpack, snapshots, and container lifecycle via gRPC |
| **`containerd-shim-runc-v2`** | Per-Container Shim | **Yes (1 per running container)** | Parent of container PID 1; holds `stdio` pipes open and reports exit codes after `runc` exits |
| **`runc`** | Low-Level OCI Runtime | **No (exits immediately after spawn)** | Talks to Linux kernel to set up `namespaces`, `cgroups`, and `pivot_root`, starts process, then exits |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What architectural model does Docker use?

**Difficulty:** Beginner | **[Docker](https://docs.docker.com/get-started/docker-overview/#docker-architecture)** uses a **client-server architecture** in which the Docker CLI client (`docker`) sends commands over a REST API to the Docker Daemon (`dockerd`), which builds, runs, and manages containers on the Docker Host.

### Q2. What is `dockerd`?

**Difficulty:** Beginner | **[`dockerd`](https://docs.docker.com/reference/cli/dockerd/)** is the persistent background **Docker Daemon** process running on the host that listens for Docker API requests and manages high-level Docker objects including images, containers, networks, and volumes.

### Q3. What is meant by the "Docker Host"?

**Difficulty:** Beginner | The **Docker Host** is the physical or virtual Linux machine running the `dockerd` and `containerd` daemons, hosting local image layer storage (`/var/lib/docker`), volumes, virtual bridge networks, and active containers.

### Q4. Which socket does the Docker CLI connect to by default on Linux?

**Difficulty:** Beginner | By default on Linux, the **[Docker CLI](https://docs.docker.com/reference/cli/docker/)** communicates locally with `dockerd` over the inter-process Unix domain socket **`unix:///var/run/docker.sock`** without exposing any network port.

### Q5. What is the Open Container Initiative (OCI)?

**Difficulty:** Beginner | The **[Open Container Initiative (OCI)](https://opencontainers.org/)** is a Linux Foundation governance body established by Docker and industry partners that standardizes container formats through three vendor-neutral specifications: the **Runtime Spec**, **Image Spec**, and **Distribution Spec**.

### Q6. Which low-level OCI runtime does Docker use by default to spawn containers?

**Difficulty:** Beginner | Docker uses **`runc`**, the reference implementation of the OCI Runtime Specification, to interface directly with the Linux kernel (`namespaces`, `cgroups`, capabilities, and `seccomp`) and spawn the isolated container process.

### Q7. Where do Docker registries fit in Docker's architecture?

**Difficulty:** Beginner | A **[Docker Registry](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-registry/)** (defaulting to **[Docker Hub](https://docs.docker.com/docker-hub/)**) is a stateless, content-addressable storage and distribution service from which `dockerd`/`containerd` pulls image manifests and compressed layer blobs and to which `docker image push` uploads built images.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. Explain the complete Docker architecture and how its core components interact.

**Difficulty:** Beginner | **Answer:** **[Docker architecture](https://docs.docker.com/get-started/docker-overview/#docker-architecture)** consists of three main pillars: the **Docker Client (`docker`)**, the **Docker Host** (running `dockerd`, `containerd`, and `runc`), and a **Docker Registry** (such as Docker Hub).

- **Technical Explanation:** An engineer runs a command in the **Docker Client**, which translates it into an HTTP REST API call to **`dockerd`** on the Docker Host. If the requested image is missing locally, the host pulls layers from the **Registry**, delegates container creation to **`containerd`** and **`runc`**, and attaches requested networks and volumes.
- **Important Interview Points:** Clearly mention both the client-server REST API boundary and the modular runtime chain (`dockerd` -> `containerd` -> `runc`); don't describe `dockerd` as monolithic anymore.

```bash
# Inspect both Client and Server (Engine, containerd, runc) components on the host
docker version
```

### Q9. What is the difference between Docker Engine and the Docker CLI?

**Difficulty:** Beginner | **Answer:** **[Docker Engine](https://docs.docker.com/engine/)** refers to the complete client-server containerization runtime stack (`dockerd` daemon + REST API + `docker` CLI, backed by `containerd` and `runc`). The **[Docker CLI (`docker`)](https://docs.docker.com/reference/cli/docker/)** is strictly the stateless command-line client binary that sends API requests to the daemon.

- **Technical Explanation:** You can install `docker-ce-cli` on a lightweight laptop with zero daemon running locally and point it at a remote Linux server's `dockerd`. All heavy lifting—image caching, layer mounting, IP allocation, and container execution—happens inside the server-side Engine, never inside the CLI binary.
- **Important Interview Points:** Highlight that the CLI is just one REST API consumer—SDKs (Python/Go) and scripts can talk to `dockerd` directly without the CLI.

```bash
# Query the Docker Engine REST API directly over the Unix socket without using the Docker CLI
curl --silent --unix-socket /var/run/docker.sock http://localhost/_ping
# Output: OK
```

### Q10. How does the Docker Client communicate with the Docker Daemon (`dockerd`)?

**Difficulty:** Beginner | **Answer:** The Docker Client communicates with **[`dockerd`](https://docs.docker.com/reference/cli/dockerd/)** using a versioned **HTTP REST API** transported over one of three endpoints: a local **Unix domain socket** (`unix:///var/run/docker.sock`), an **SSH tunnel** (`ssh://user@host`), or a **TCP socket** (`tcp://host:2376` with mutual TLS).

- **Technical Explanation:** Every CLI action maps to a standard HTTP call—for instance, `docker container ls` sends `GET /v1.47/containers/json` over `/var/run/docker.sock`. For streaming operations like `docker container logs -f` or `docker container exec -it`, the connection upgrades to hijack raw bidirectional streams.
- **Important Interview Points:** Mention `/var/run/docker.sock` as the Linux default and emphasize that remote TCP connections must always be encrypted with mutual TLS (`2376`).

```bash
# Inspect containers in raw JSON via the REST API over /var/run/docker.sock
curl --silent --unix-socket /var/run/docker.sock http://localhost/containers/json | head -c 200
```

### Q11. What is the role of a Docker Registry, and how do public and private registries differ?

**Difficulty:** Beginner | **Answer:** A **[Docker Registry](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-registry/)** stores named **repositories** of tagged image manifests and immutable compressed layer blobs, acting as the central distribution hub between image build systems and target Docker hosts.

- **Technical Explanation:** **Public registries** like Docker Hub allow anyone to pull open-source base images (`nginx`, `alpine`), subject to pull rate limits. **Private registries** (such as self-hosted OCI Distribution `registry:2`, Harbor, or private Docker Hub repos) enforce authentication, role-based access control, and vulnerability policies for proprietary application code.
- **Important Interview Points:** Clarify the terminology difference between a **Registry** (the service, e.g., Docker Hub) and a **Repository** (a collection of tagged versions of one image, e.g., `library/nginx`).

```bash
# Pull an image from the default registry vs an explicit custom registry hostname
docker image pull nginx:1.27-alpine
docker image pull registry.example.com:5000/payments-api:1.4.0
```

### Q12. Can containers keep running when you close the Docker CLI terminal window?

**Difficulty:** Beginner | **Answer:** **Yes**, provided the container was started in **detached mode (`-d` / `--detach`)**. Because containers run as child processes of `containerd-shim` on the server side rather than children of the `docker` CLI process, closing your terminal only disconnects the client.

- **Technical Explanation:** Even if you run a container in foreground attached mode (`docker container run -it ubuntu bash`), pressing the detach key sequence **`Ctrl+P` followed by `Ctrl+Q`** detaches the CLI session cleanly without sending `SIGHUP` or `SIGTERM` to PID 1 inside the container. Conversely, typing `exit` or `Ctrl+C` in foreground mode terminates PID 1 and stops the container.
- **Important Interview Points:** Contrast `-d` (background daemon-managed) with foreground interactive sessions, and mention the `Ctrl+P, Ctrl+Q` detach shortcut.

```bash
# Start a container detached so it runs independently of your SSH/terminal session
docker container run -d --name web-bg nginx:alpine
docker container ls --filter name=web-bg
```

### Q13. How can a local Docker CLI control a Docker Daemon running on a remote Linux host?

**Difficulty:** Beginner | **Answer:** Since the Docker Client and Daemon are decoupled over an API, you can target a remote Linux host's `dockerd` cleanly using **[Docker Contexts](https://docs.docker.com/engine/manage-resources/contexts/)**, the `-H` (`--host`) CLI flag over **SSH**, or the `DOCKER_HOST` environment variable.

- **Technical Explanation:** Using `ssh://user@remote-host` requires zero open Docker TCP ports on the remote firewall—the local `docker` CLI establishes a standard SSH connection and forwards API traffic securely to the remote host's `/var/run/docker.sock`.
- **Important Interview Points:** Recommend **SSH-backed Docker Contexts** as the simplest, safest modern approach over exposing TCP sockets.

```bash
# Execute a one-off Docker CLI command against a remote Linux host over SSH
docker -H ssh://devops@192.168.1.50 container ls
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. Walk through the exact internal step-by-step flow when you execute `docker container run -d -p 8080:80 nginx:alpine`.

**Difficulty:** Intermediate | **Answer:** Executing [`docker container run`](https://docs.docker.com/reference/cli/docker/container/run/) triggers a multi-step pipeline across the CLI, `dockerd`, Registry, OverlayFS, networking, `containerd`, `containerd-shim`, and `runc`.

- **Technical Explanation:**
  1. **CLI -> `dockerd`:** `docker` parses flags and sends `POST /containers/create` over `/var/run/docker.sock` to `dockerd` (pulling `nginx:alpine` from Docker Hub first via `POST /images/create` if missing locally).
  2. **Storage & Network Prep:** `dockerd`/`containerd` mounts read-only layers + a writable Overlay2 `upperdir`, allocates a virtual Ethernet pair (`veth`) on `docker0`, and programs `iptables`/`nftables` port forwarding (`8080 -> 80`).
  3. **Runtime Spawn:** `dockerd` calls `containerd` over gRPC -> `containerd` generates an OCI bundle and launches `containerd-shim-runc-v2` -> the shim invokes **`runc`**, which creates Linux `namespaces`/`cgroups`, pivots root, starts `nginx` (PID 1), and **`runc` exits**, leaving the shim as the container's parent.
- **Important Interview Points:** Walking cleanly through **API -> Pull -> Overlay2/Net -> `containerd` -> `shim` -> `runc` (exits)** is the gold-standard answer interviewers look for.

### Q15. What is the exact role of `containerd` in Docker's architecture?

**Difficulty:** Intermediate | **Answer:** **`containerd`** is the industry-standard, CNCF-graduated **high-level container runtime daemon** that manages the complete container lifecycle on a host—image pulling/pushing, content-addressable blob storage, filesystem snapshotting, and container execution supervision.

- **Technical Explanation:** Docker extracted core container execution logic out of `dockerd` into `containerd` in 2016 so `dockerd` could focus on higher-level developer UX (REST API, BuildKit orchestration, Docker networks, volumes, Compose), while `containerd` handles rock-solid, low-overhead runtime management via gRPC (`/run/containerd/containerd.sock`).
- **Important Interview Points:** Know that `dockerd` sits *above* `containerd` (storing Docker-managed containers under the `moby` namespace inside `containerd`).

```bash
# Verify both dockerd and containerd daemons are active on a Linux host
systemctl is-active containerd.service docker.service
```

### Q16. What is the role of `runc`, and why does `runc` exit immediately after starting a container?

**Difficulty:** Intermediate | **Answer:** **`runc`** is a lightweight, standalone CLI binary (not a persistent daemon) that implements the **[OCI Runtime Specification](https://opencontainers.org/)**. It reads an OCI bundle (`config.json` + `rootfs`), makes the Linux syscalls (`clone`, `unshare`, `pivot_root`) to create and start the containerized process, and **exits immediately**.

- **Technical Explanation:** Because a container is simply a standard Linux process isolated by kernel `namespaces` and `cgroups`, no runtime supervisor needs to "emulate" instructions while the app runs. Exiting `runc` right after spawning PID 1 avoids keeping a heavy runtime binary in memory for every container and allows `runc` binaries to be upgraded on disk without restarting running containers.
- **Important Interview Points:** Emphasize that **`runc` is a short-lived CLI spawner, NOT a long-running daemon**.

```bash
# Check installed OCI low-level runtime version directly
runc --version
```

### Q17. Why does `containerd-shim-runc-v2` become the parent process of every running container?

**Difficulty:** Intermediate | **Answer:** Once `runc` spawns the container and exits, **`containerd-shim-runc-v2`** stays alive as the lightweight per-container parent process (~5–10 MB RAM) to enable **daemonless containers**—decoupling running containers from both `runc` and `containerd`/`dockerd` restarts.

- **Technical Explanation:** The shim performs three essential Linux OS tasks: (1) it keeps the container's `stdin`/`stdout`/`stderr` FIFO pipes open so a container doesn't crash with `SIGPIPE` if `dockerd` restarts; (2) it acts as a subreaper (`PR_SET_CHILD_SUBREAPER`) for reparented processes; and (3) it captures PID 1's exit status via `wait()` and reports it back to `containerd`.
- **Important Interview Points:** Mentioning **`stdio` pipe retention** and **exit-code reaping** explains *why* a shim process must exist per container.

```bash
# Observe containerd-shim-runc-v2 parenting the container's nginx process on Linux
ps -ef --forest | grep -E "containerd-shim|nginx"
```

### Q18. How does Docker materialize a container from read-only image layers and a thin writable layer?

**Difficulty:** Intermediate | **Answer:** Docker uses a **Union Filesystem**—by default the Linux kernel's **[`overlay2` storage driver](https://docs.docker.com/engine/storage/drivers/overlayfs-driver/)**—to stack immutable read-only image layers (`lowerdir`) underneath an empty per-container writable directory (`upperdir`) and present them as a single unified filesystem (`merged`).

- **Technical Explanation:** Reading an unmodified file reads directly from the shared `lowerdir` layers with zero duplication across 50 containers of the same image. When a container modifies an existing file, OverlayFS triggers **Copy-on-Write (`copy_up`)**, copying that file upward into the container's private `upperdir` before writing changes, while deleted files are hidden using special character **whiteout** entries.
- **Important Interview Points:** Know the four Overlay2 directories: **`lowerdir`** (image layers), **`upperdir`** (writable container layer), **`workdir`** (internal atomic staging), and **`merged`** (container's `/` view).

```bash
# Inspect the exact Overlay2 lowerdir, upperdir, and merged paths of a container
docker container inspect --format '{{json .GraphDriver.Data}}' web-bg
```

### Q19. How do the OCI Image Spec and OCI Runtime Spec work together?

**Difficulty:** Intermediate | **Answer:** The **[OCI Image Specification](https://opencontainers.org/)** defines how an at-rest container image is packaged (manifest, image index, JSON config, and tar+gzip filesystem layers), whereas the **OCI Runtime Specification** defines how an unpacked filesystem bundle (`rootfs` + `config.json`) is executed as a running container.

- **Technical Explanation:** When `containerd` pulls an OCI Image from a registry, its snapshotter unpacks the compressed image layers onto disk (`rootfs`) and translates image metadata (`ENV`, `Entrypoint`, `WorkingDir`, `User`) plus host flags (`--memory`, `-v`) into an OCI Runtime `config.json` file consumed by `runc` (or alternative OCI runtimes like `crun` or `runsc`/gVisor).
- **Important Interview Points:** This clean split allows swapping low-level runtimes (`--runtime=runsc`) without rebuilding a single Docker image!

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. What happens to running containers when `dockerd` stops—and how does `live-restore` change this?

**Difficulty:** Advanced | **Answer:** **By default**, stopping `dockerd` (`systemctl stop docker`) cleanly sends `SIGTERM` (followed by `SIGKILL` after timeout) to **stop all running containers** managed by Docker. Enabling **`"live-restore": true`** in `/etc/docker/daemon.json` overrides this so containers continue running uninterrupted via `containerd-shim` while `dockerd` is down or upgrading.

- **Technical Explanation:** With **[Live Restore](https://docs.docker.com/engine/daemon/live-restore/)** enabled, `dockerd` skips shutting down containers on exit and reconnects to existing `containerd-shim` processes upon startup. While `dockerd` is offline, container networking and volume mounts keep serving production traffic, though log buffer pipes pause if they fill up until `dockerd` returns (`live-restore` is unsupported in Swarm mode).
- **Important Interview Points:** Candidates very frequently assume containers *always* survive `systemctl stop docker` out of the box—clarifying **default stops containers vs `"live-restore": true` keeps them running** is a major differentiator!

```bash
# Check whether Live Restore is currently enabled on the Docker Daemon
docker system info --format 'LiveRestoreEnabled: {{.LiveRestoreEnabled}}'
```

### Q21. How does `dockerd` communicate internally with `containerd`?

**Difficulty:** Advanced | **Answer:** `dockerd` communicates with `containerd` as a client over a high-performance **gRPC API** bound to the local Unix socket **`/run/containerd/containerd.sock`**, isolating all Docker-managed containers and images inside the **`moby` namespace** within `containerd`.

- **Technical Explanation:** Because `containerd` supports multi-tenant namespaces (`ctr namespaces ls`), `dockerd` places its workloads under `moby` while tools like `nerdctl` or BuildKit can coexist on the same `containerd` instance in separate namespaces without colliding.
- **Important Interview Points:** Mention **gRPC over `/run/containerd/containerd.sock`** and the **`moby`** namespace if asked how `ctr` sees Docker containers (`sudo ctr -n moby containers ls`).

```bash
# Inspect Docker-managed containers directly at the containerd layer using the moby namespace
sudo ctr --namespace moby containers ls
```

### Q22. What is inside an OCI Runtime Bundle, and where does it live on a Linux Docker host?

**Difficulty:** Advanced | **Answer:** An **OCI Runtime Bundle** is a directory on disk containing exactly two required artifacts: a **`config.json`** file specifying namespaces, cgroups, mounts, Linux capabilities, `seccomp` rules, and `process.args`, plus a **`rootfs`** directory holding the mounted union filesystem.

- **Technical Explanation:** For every running container on Linux, `containerd` generates a transient runtime state directory under `/run/containerd/io.containerd.runtime.v2.task/moby/<container-id>/` containing `config.json` and the `rootfs` mountpoint, passing that path to `runc create`.
- **Important Interview Points:** Knowing `/run/containerd/.../config.json` proves hands-on familiarity with Linux runtime internals rather than textbook memorization.

### Q23. Why is binding `dockerd` to unencrypted TCP port `2375` considered catastrophic in security audits?

**Difficulty:** Advanced | **Answer:** Exposing **[`dockerd`](https://docs.docker.com/engine/security/protect-access/)** on TCP port **`2375`** enables **unencrypted, unauthenticated Docker REST API access**. Anyone able to reach port `2375` over the network gains instant, passwordless `root` control over the underlying Linux host.

- **Technical Explanation:** An attacker reaching `:2375` can execute `docker run -v /:/host alpine chroot /host sh`, mounting the host's root filesystem with UID 0 and planting SSH keys or cryptominers within seconds. Remote TCP access must strictly bind to **`2376` with `--tlsverify`** (client + server X.509 certificates) or remain local-only accessed via SSH contexts.
- **Important Interview Points:** Remember the port numbers: **`2375` = unencrypted (NEVER expose)**, **`2376` = TLS-encrypted**.

---

## 🛠️ Part 5: Scenario-Based Questions

### Q24. Scenario: During an incident check on a Linux server, a teammate runs `ps auxf` and panics because `nginx` is running under `containerd-shim-runc-v2` instead of `dockerd`. How do you explain what they are seeing?

**Difficulty:** Intermediate | **Answer:** Reassure them that this is **normal, healthy modern Docker architecture**. `dockerd` does not parent containers directly; instead, `containerd` spawns one `containerd-shim-runc-v2` process per container, `runc` starts `nginx` and exits, and the shim remains the direct parent of `nginx`.

- **Technical Explanation:** You can correlate the shim process back to the exact Docker container by inspecting the `<container-id>` argument in the `containerd-shim-runc-v2 -id <hash>` command line and matching it against `docker container ls --no-trunc` or `docker container top <name>`.
- **Important Interview Points:** Show how to map host PIDs (`docker inspect --format '{{.State.Pid}}'`) to container processes cleanly.

```bash
# Map a running Docker container directly to its host Linux PID
docker container inspect --format 'Host PID: {{.State.Pid}}' web-bg
```

### Q25. Scenario: You must apply a minor patch update to `docker-ce` on a single-host production Linux server running critical stateless API containers without dropping active requests. How do you prepare the daemon?

**Difficulty:** Advanced | **Answer:** Before upgrading `docker-ce`, enable **`"live-restore": true`** inside `/etc/docker/daemon.json` and apply it smoothly with `sudo systemctl reload docker` (`SIGHUP`), which activates Live Restore without restarting `dockerd` or existing containers.

- **Technical Explanation:** Verify `LiveRestoreEnabled: true` via `docker system info`. Now when package upgrade restarts `docker.service`, `dockerd` exits and restarts cleanly while `containerd-shim-runc-v2` and kernel `iptables` port forwarding keep serving live HTTP requests to the running containers.
- **Important Interview Points:** Using `systemctl reload docker` (instead of `restart`) to turn *on* `live-restore` first avoids an initial outage!

### Q26. Scenario: A container repeatedly opens and appends 1 line to a 1 GB lookup file that was baked into an image layer, causing first-write latency spikes and doubling disk consumption in `/var/lib/docker/overlay2`. Why?

**Difficulty:** Advanced | **Answer:** **[OverlayFS (`overlay2`)](https://docs.docker.com/engine/storage/drivers/overlayfs-driver/)** performs Copy-on-Write (`copy_up`) at the **entire file level**, not at the disk block level. The very first byte modified in a 1 GB `lowerdir` image file forces the kernel to copy all 1 GB synchronously into the container's writable `upperdir`.

- **Technical Explanation:** Subsequent writes hit the copied `upperdir` file at normal speed, but running 10 containers that each touch 1 byte of that 1 GB image file consumes **10 GB** of redundant host disk space in `/var/lib/docker/overlay2`. Fix this by placing large mutable files on a **Docker Volume**, which bypasses OverlayFS completely.
- **Important Interview Points:** File-level `copy_up` overhead is the #1 architectural reason write-heavy workloads must use Docker Volumes.

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q27. Why did Docker split its original monolithic daemon into `dockerd`, `containerd`, and `runc`?

**Difficulty:** Beginner | **Answer:** Early Docker (`< 1.11`) packed API handling, image builds, networking, and low-level kernel container creation into a single monolithic daemon—meaning any daemon crash or upgrade killed every container, and outside ecosystems couldn't reuse the runtime cleanly.

- **Technical Explanation:** Splitting out **`runc`** (donated to OCI in 2015) and **`containerd`** (donated to CNCF in 2017) established open industry standards, enabled daemonless container survival via shims, and improved security and stability through smaller, focused binaries.
- **Important Interview Points:** Tie modularity directly to **OCI standardization** and **zero-downtime daemon maintenance**.

### Q28. Does `runc` stay running in memory for every active container?

**Difficulty:** Beginner | **Answer:** **No.** `runc` executes only for a few milliseconds during container creation/start to configure kernel `namespaces`, `cgroups`, and `rootfs`, launches the container's entrypoint process, and **exits completely**. Only `containerd-shim-runc-v2` remains in memory per active container.

- **Technical Explanation:** You can verify this anytime on a Linux host running 20 containers: `pgrep -a runc` returns nothing, while `pgrep -a containerd-shim` lists 20 lightweight shim processes.
- **Important Interview Points:** One of the fastest ways interviewers test real runtime knowledge vs surface-level reading.

### Q29. Can `containerd` pull images and run containers without `dockerd` installed at all?

**Difficulty:** Intermediate | **Answer:** **Yes.** `containerd` is a complete, standalone container runtime capable of pulling OCI images from Docker Hub and launching containers via `runc` without `dockerd` present on the machine.

- **Technical Explanation:** Administrators interact with standalone `containerd` using **`ctr`** (its built-in low-level debug CLI) or **`nerdctl`** (a Docker-compatible CLI for `containerd` supporting `nerdctl run` and `nerdctl compose`), though `dockerd` remains standard when full Docker Engine API, Buildx, and native Docker plugin workflows are desired.
- **Important Interview Points:** Distinguish `ctr` (minimal debug tool, no user-friendly port-mapping/Compose UX) from `docker` CLI + `dockerd`.

---

<div align="center">

[⬅️ Prev: 01. Docker Fundamentals](./01_Docker_Fundamentals.md) | [🏠 Master Index](./README.md) | [➡️ Next: 03. Installation, Daemon & Service Management](./03_Installation_Daemon_and_Service_Management.md)

</div>

</div>
