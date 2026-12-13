# Chapter 36 — Docker and Containerization

---

## ⚡ Chapter 36: Core Questions & Answers

### Q1. How do Virtual Machines and Containers compare?

**Difficulty:** Beginner | **Answer:** **Virtual Machines (VMs)** virtualize physical hardware using a hypervisor so each VM runs a complete guest operating system (OS) with its own kernel, whereas **Containers** virtualize at the OS level by running isolated user-space processes that share the host machine's Linux (or Windows) kernel.

- **Key Architectural Differences:**
  - **VMs:** Run a full Guest OS (`kernel + system libraries + app`) on top of a **Hypervisor** (Type-1 like VMware ESXi/KVM/Hyper-V or Type-2 like VirtualBox). High memory/disk footprint (gigabytes) and slow boot times (tens of seconds to minutes), but strong hardware-level isolation.
  - **Containers:** Use Linux kernel features—**Namespaces** (isolating PIDs, network, mounts, UTS, IPC, users) and **cgroups** (enforcing CPU, memory, and I/O limits)—plus **OverlayFS** union filesystems. Footprint is tens of megabytes and startup takes milliseconds.
  - **Complementary in Production:** Cloud infrastructure commonly runs containers *inside* VMs (e.g., Kubernetes worker nodes on EC2 or Azure VMs) to combine VM multi-tenant isolation with container portability and density.

```text
Virtual Machines (Hardware Virtualization)       Containers (OS-Level Virtualization)
┌──────────────┐ ┌──────────────┐                ┌──────────────┐ ┌──────────────┐
│  App A       │ │  App B       │                │  App A       │ │  App B       │
│  Bins / Libs │ │  Bins / Libs │                │  Bins / Libs │ │  Bins / Libs │
├──────────────┤ ├──────────────┤                └──────┬───────┘ └──────┬───────┘
│  Guest OS    │ │  Guest OS    │                       │                │
│  (Kernel)    │ │  (Kernel)    │                ┌──────┴────────────────┴───────┐
├──────────────┴─┴──────────────┤                │   Container Runtime (Docker / │
│          Hypervisor           │                │      containerd + runc)       │
├───────────────────────────────┤                ├───────────────────────────────┤
│          Host OS              │                │       Host OS Kernel          │
├───────────────────────────────┤                ├───────────────────────────────┤
│      Physical Hardware        │                │      Physical Hardware        │
└───────────────────────────────┘                └───────────────────────────────┘
```

| Dimension | Virtual Machines (VMs) | Containers |
| :--- | :--- | :--- |
| **Virtualization Layer** | Hardware layer (Hypervisor) | OS kernel layer (Namespaces + cgroups) |
| **OS Overhead** | Full Guest OS + kernel per VM | Shares host OS kernel; only user-space binaries/libs |
| **Startup Time** | Seconds to minutes | Milliseconds to ~1 second |
| **Image / Disk Size** | Gigabytes (GB) | Megabytes (MB) |
| **Isolation Boundary** | Hardware-enforced (strongest) | Kernel process isolation (weaker unless using gVisor/Kata) |
| **Portability** | Hypervisor/cloud-format dependent | OCI standard; runs identically across laptop, CI, and cloud |

---

### Q2. What is Docker architecture (`docker` CLI, `dockerd`, `containerd`, `runc`)?

**Difficulty:** Intermediate | **Answer:** Docker follows a **client-server modular architecture** where the **`docker` CLI** sends REST API requests to the **`dockerd`** daemon, which delegates container lifecycle and image management to **`containerd`**, which in turn invokes the OCI-compliant **`runc`** runtime to spawn isolated Linux processes.

- **Component Responsibilities:**
  1. **`docker` CLI (Client):** Parses commands (`docker run`, `docker build`, `docker ps`) and sends HTTP/JSON requests over a local Unix socket (`/var/run/docker.sock`) or remote TLS TCP socket (`:2376`) to `dockerd`.
  2. **`dockerd` (Docker Daemon):** Exposes the Docker REST API, manages high-level objects (networks, volumes, BuildKit image builds, swarm, logging), and talks to `containerd` over gRPC.
  3. **`containerd` (High-Level Container Runtime):** Industry-standard CNCF daemon that manages image pulls/pushes, snapshot/overlay storage, container execution supervision, and `containerd-shim` processes.
  4. **`containerd-shim` & `runc` (Low-Level OCI Runtime):** `runc` reads the OCI runtime spec (`config.json`), configures Linux **namespaces**, **cgroups**, **seccomp**, and **capabilities**, starts the container process, and exits. `containerd-shim` stays alive as the container's parent so `dockerd` or `containerd` can restart without killing running containers.

```text
┌────────────┐   REST API    ┌──────────┐    gRPC     ┌────────────┐
│ docker CLI │ ────────────► │ dockerd  │ ──────────► │ containerd │
└────────────┘  (docker.sock)└──────────┘             └─────┬──────┘
                                                            │ spawns
                                                            ▼
                                                   ┌─────────────────┐
                                                   │ containerd-shim │
                                                   └────────┬────────┘
                                                            │ invokes once
                                                            ▼
                                                   ┌─────────────────┐
                                                   │  runc (OCI)     │ ──► Container Process
                                                   └─────────────────┘     (Namespaces + cgroups)
```

---

### Q3. What is Docker Engine?

**Difficulty:** Beginner | **Answer:** **Docker Engine** is the core open-source client-server application and containerization runtime platform installed on a host OS that builds, ships, and runs Docker containers.

- **Three Core Parts of Docker Engine:**
  1. **Server (`dockerd`):** Persistent background daemon that manages images, containers, networks, and storage volumes.
  2. **REST API:** Interface specifying how programs and the CLI communicate with `dockerd`.
  3. **Command-Line Interface (`docker` CLI):** User-facing tool that consumes the REST API.
- **Docker Engine vs. Docker Desktop:**
  - **Docker Engine** runs natively on Linux hosts (Ubuntu, RHEL, Debian) without a GUI or VM.
  - **Docker Desktop** (macOS, Windows, Linux) bundles Docker Engine inside a lightweight Linux VM (e.g., WSL 2 on Windows, Apple Virtualization Framework on macOS) along with a GUI, Kubernetes toggle, and credential helpers.

---

### Q4. What is the difference between Docker images and containers?

**Difficulty:** Beginner | **Answer:** A **Docker image** is an **immutable, read-only template** composed of stacked filesystem layers and metadata (instructions, environment variables, default command), whereas a **Docker container** is a **live, runnable instance** of an image with a thin writable top layer and isolated runtime state (PIDs, network IP, memory).

- **How Copy-on-Write (CoW) Works:**
  - Multiple containers started from the same `nginx:1.27-alpine` image share the exact same underlying read-only layers on disk (`Overlay2`).
  - When a container writes or modifies a file, the storage driver copies only that file into the container's ephemeral **read-write layer** (`upperdir`), keeping the base image untouched.
  - Deleting a container destroys its writable layer unless data is stored in a volume or bind mount.

| Aspect | Docker Image | Docker Container |
| :--- | :--- | :--- |
| **State** | Static, immutable, read-only | Dynamic, running/stopped instance |
| **Analogy** | Class definition / ISO file | Object instance / running process |
| **Filesystem** | Stacked read-only layers (`lowerdir`) | Image layers + thin read-write top layer (`upperdir`) |
| **Lifecycle Commands** | `docker build`, `docker pull`, `docker tag` | `docker run`, `docker start`, `docker exec`, `docker rm` |
| **Persistence** | Remains until `docker rmi` / pruned | Ephemeral writable layer lost upon `docker rm` |

---

### Q5. What are the essential Docker CLI commands?

**Difficulty:** Beginner | **Answer:** The Docker CLI organizes commands around **images**, **containers**, **inspection/debugging**, and **system cleanup**, allowing engineers to build, run, troubleshoot, and clean container workloads quickly.

```bash
# ── Image Lifecycle ──────────────────────────────────────────────────
docker build -t myapp:1.0.0 .                 # Build image from ./Dockerfile
docker pull nginx:1.27-alpine                 # Pull image from registry
docker images                                 # List local images
docker rmi myapp:1.0.0                        # Remove an image

# ── Container Lifecycle ──────────────────────────────────────────────
docker run -d --name api -p 8080:8080 \
  -e ENV=prod --restart unless-stopped myapp:1.0.0   # Run detached container
docker ps -a                                  # List running (-a includes stopped)
docker stop api && docker rm api              # Gracefully stop (SIGTERM) & remove

# ── Debugging & Inspection ───────────────────────────────────────────
docker logs -f --tail 100 api                 # Stream last 100 log lines
docker exec -it api /bin/sh                   # Open interactive shell inside container
docker inspect api                            # Full JSON metadata (IP, mounts, env)
docker stats                                  # Live CPU, memory, network, block I/O

# ── Cleanup ──────────────────────────────────────────────────────────
docker system prune -af --volumes             # Remove unused containers, images, networks, volumes
```

- **Key Flags to Remember:**
  - `-d` (detached background), `--rm` (auto-remove container on exit—great for one-off CLI runs), `-p host:container` (port publish), `-v name:/path` (volume mount), `--env-file .env` (inject env vars).

---

### Q6. What is a `Dockerfile` and how does layer caching work?

**Difficulty:** Intermediate | **Answer:** A **`Dockerfile`** is a declarative text script of instructions (`FROM`, `WORKDIR`, `COPY`, `RUN`, `ENV`, `EXPOSE`, `USER`, `CMD`/`ENTRYPOINT`) that Docker/BuildKit executes sequentially to assemble a container image, caching each instruction's resulting filesystem diff as an **immutable layer**.

- **How Layer Caching Works:**
  - Before executing an instruction, Docker checks if the base layer and the exact instruction (and checksums of any `COPY`/`ADD` source files) match an existing cached layer.
  - **Cache Invalidation Cascade:** Once *any* layer changes (for example, editing source code), that layer **and every subsequent instruction below it** must be re-executed.
  - **Golden Ordering Rule:** Place **least-frequently changing** layers (OS packages, language runtime, dependency manifests) at the top, and **most-frequently changing** layers (`COPY . .` source code) near the bottom.

```dockerfile
FROM node:22-alpine

WORKDIR /app

# 1. Copy only dependency manifests first — cached unless package*.json changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 2. Copy application source last — frequent edits only rebuild this layer
COPY src/ ./src/

USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
```

- **Extra Optimization Tips:**
  - Always include a **`.dockerignore`** file (excluding `.git`, `node_modules`, `.env`, `dist`, test artifacts) so irrelevant file changes don't bust the `COPY` cache or bloat the build context.
  - Combine chained shell commands (`apt-get update && apt-get install -y ... && rm -rf /var/lib/apt/lists/*`) into a single `RUN` layer so temporary package caches aren't persisted in an intermediate layer.

---

### Q7. What is the difference between `CMD` and `ENTRYPOINT`?

**Difficulty:** Intermediate | **Answer:** **`ENTRYPOINT`** defines the **fixed executable** that always runs when the container starts, while **`CMD`** provides **default arguments** to `ENTRYPOINT` (or a default command if no `ENTRYPOINT` is set) that can be easily overridden at `docker run` time.

- **Exec Form vs. Shell Form (Critical Distinction):**
  - **Exec Form (`["executable", "arg1"]`):** Runs directly as **PID 1**, receives OS signals (`SIGTERM`, `SIGINT`) cleanly for graceful shutdown, and does not spawn `/bin/sh -c`. **Always preferred.**
  - **Shell Form (`executable arg1`):** Wraps the command inside `/bin/sh -c "..."`, meaning the shell becomes PID 1 and may swallow `SIGTERM` signals, causing 10-second `docker stop` timeouts before `SIGKILL`.

```dockerfile
# Pattern: ENTRYPOINT fixes the binary, CMD sets overridable default flags
FROM alpine:3.20
ENTRYPOINT ["ping"]
CMD ["-c", "3", "1.1.1.1"]
```

- **Runtime Override Behavior:**
  - `docker run my-ping` → runs `ping -c 3 1.1.1.1`
  - `docker run my-ping -c 1 8.8.8.8` → overrides `CMD`, running `ping -c 1 8.8.8.8`
  - `docker run --entrypoint /bin/sh my-ping` → explicitly overrides `ENTRYPOINT`

| Instruction | Purpose | Overridden by `docker run <args>`? | Best Practice Usage |
| :--- | :--- | :--- | :--- |
| **`ENTRYPOINT`** | Main binary/executable for the container | No (becomes args appended to `ENTRYPOINT`; requires `--entrypoint`) | Executable containers, CLI wrappers, entrypoint init scripts |
| **`CMD`** | Default command or default flags for `ENTRYPOINT` | Yes (completely replaced by trailing arguments) | Default server flags, dev/debug default commands |

---

### Q8. What are Docker volumes?

**Difficulty:** Beginner | **Answer:** **Docker volumes** are Docker-managed persistent storage locations stored on the host filesystem (typically under `/var/lib/docker/volumes/` on Linux) that outlive the container lifecycle and enable stateful databases, shared caches, and backups without tying containers to host directory paths.

- **Why Volumes Are Essential:**
  - Container writable layers are ephemeral and suffer copy-on-write overhead.
  - Volumes bypass the UnionFS (`Overlay2`) storage driver, providing **native host I/O performance** for databases (PostgreSQL, Redis, MySQL).
  - Multiple containers can mount the same volume simultaneously, and Docker CLI provides native management (`docker volume create`, `ls`, `inspect`, `rm`, `prune`).

```bash
# Create a named volume and attach it to PostgreSQL
docker volume create pgdata
docker run -d --name postgres \
  -e POSTGRES_PASSWORD=secret \
  -v pgdata:/var/lib/postgresql/data \
  postgres:16-alpine
```

- **Key Behavior:** When mounting an *empty* named volume onto a non-empty container directory (like `/var/lib/postgresql/data`), Docker pre-populates the volume with the image's existing files in that directory.

---

### Q9. What are bind mounts and how do they differ from named volumes?

**Difficulty:** Intermediate | **Answer:** A **bind mount** maps an **explicit host filesystem path** (e.g., `./src:/app/src`) directly into a container, whereas a **named volume** is an **abstracted storage unit fully managed by Docker** without depending on host directory structure.

- **When to Use Which:**
  - **Use Bind Mounts** during **local development** for live code hot-reloading, injecting local config files (e.g., `./nginx.conf:/etc/nginx/nginx.conf:ro`), or reading host sockets/logs.
  - **Use Named Volumes** for **persistent production/stateful data** (databases, queues), cross-platform portability (Windows/macOS/Linux), and driver plugins (NFS, EBS, Azure Disk).
  - **Use `tmpfs` Mounts** (`--mount type=tmpfs,destination=/tmp`) for sensitive in-memory secrets or temporary scratch data that must never hit disk.

```bash
# Bind mount (read-only config file from current host directory)
docker run -d -p 80:80 \
  --mount type=bind,source="$(pwd)/nginx.conf",target=/etc/nginx/nginx.conf,readonly \
  nginx:1.27-alpine

# Named volume (Docker-managed persistent state)
docker run -d \
  --mount type=volume,source=app_uploads,target=/var/app/uploads \
  myapp:1.0.0
```

| Dimension | Named Volume | Bind Mount | `tmpfs` Mount |
| :--- | :--- | :--- | :--- |
| **Host Location** | Managed by Docker (`/var/lib/docker/volumes/`) | Any explicit host path (`/home/user/...`) | Host RAM only (never written to disk) |
| **Portability** | High (works identically on Linux/macOS/Windows) | Low (depends on host OS path & permissions) | Linux hosts only |
| **Pre-population** | Copies image target directory contents if empty | Hides/shadows image directory contents | Always starts empty |
| **Primary Use Case** | Databases, stateful app storage, shared artifacts | Local dev hot-reload, injecting config files | Ephemeral secrets, high-speed scratch space |

---

### Q10. How does Docker container networking (`bridge`, `host`, `none`, DNS `127.0.0.11`) work?

**Difficulty:** Intermediate | **Answer:** Docker connects containers using Linux **network namespaces**, **`veth` (virtual Ethernet) pairs**, **Linux bridges**, and **`iptables` NAT rules**. By attaching containers to user-defined networks, Docker provides automatic **embedded DNS resolution at `127.0.0.11`** so containers reach each other by service or container name.

- **Core Network Drivers:**
  1. **`bridge` (Default vs. User-Defined):**
     - **Default `bridge` (`docker0`):** Containers get private IPs (e.g., `172.17.0.x`), reach the Internet via NAT masquerading, and can communicate by IP—but **lack automatic DNS name resolution**.
     - **User-Defined `bridge` (`docker network create app-net`):** Creates an isolated bridge with **automatic DNS service discovery via `127.0.0.11`**, allowing `api` to connect directly to `postgres:5432` without hardcoding IPs or exposing ports to the host.
  2. **`host`:** Removes network isolation between container and host; the container binds directly to the host's network stack and interfaces (`localhost` on container = `localhost` on host). Highest throughput, zero NAT overhead, Linux-only, port conflicts possible.
  3. **`none`:** Disables all networking except loopback (`lo`)—ideal for air-gapped batch jobs or security-sensitive processing.
  4. **`overlay` / `macvlan`:** `overlay` spans multiple Docker Swarm hosts via VXLAN tunnels; `macvlan` assigns containers physical-network MAC addresses directly on the LAN.

```text
┌─────────────────────────── User-Defined Bridge (app-net: 172.20.0.0/16) ───────────────────────────┐
│                                                                                                     │
│  ┌──────────────────┐         DNS Query: "db"         ┌────────────────────────┐                    │
│  │ Container: api   │ ──────────────────────────────► │ Docker Embedded DNS    │                    │
│  │ (172.20.0.2)     │ ◄────────────────────────────── │ 127.0.0.11 (returns .3)│                    │
│  └────────┬─────────┘                                 └────────────────────────┘                    │
│           │ veth0                                                                                   │
│           ├─────────────────────────► [ Linux Bridge (br-xxxx) ] ◄───────────────┐                  │
│                                                   │                              │ veth1            │
│                                            NAT / iptables               ┌────────┴─────────┐        │
│                                                   ▼                     │ Container: db    │        │
│                                          Host eth0 (-p 8080:8080)       │ (172.20.0.3)     │        │
│                                                                         └──────────────────┘        │
└─────────────────────────────────────────────────────────────────────────────────────────────────────┘
```

---

### Q11. How does Docker Compose work?

**Difficulty:** Beginner | **Answer:** **Docker Compose** (`docker compose`) is a declarative multi-container orchestration tool that defines an application's services, networks, volumes, health checks, and environment configurations in a single **`compose.yaml`** file and manages the entire stack lifecycle with one command.

- **What `docker compose up -d` Automates:**
  - Creates a dedicated **user-defined bridge network** so all services discover each other by service name (e.g., `db`, `redis`).
  - Provisions **named volumes** and attaches bind mounts.
  - Builds local `Dockerfile`s if needed, enforces startup ordering via `depends_on` + `condition: service_healthy`, and streams aggregated logs (`docker compose logs -f`).

```yaml
services:
  api:
    build:
      context: .
      dockerfile: Dockerfile
    ports:
      - "8080:8080"
    environment:
      DATABASE_URL: postgres://app:${DB_PASSWORD}@db:5432/appdb
    depends_on:
      db:
        condition: service_healthy
    networks:
      - backend

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: appdb
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d appdb"]
      interval: 5s
      timeout: 3s
      retries: 5
    networks:
      - backend

volumes:
  pg_data:

networks:
  backend:
```

---

### Q12. How do multi-stage Docker builds work?

**Difficulty:** Intermediate | **Answer:** **Multi-stage Docker builds** use multiple `FROM` statements inside a single `Dockerfile`—compiling source code and installing build toolchains in an early **builder stage**, then copying *only* the final compiled binary or bundle into a minimal **runtime stage** (`scratch`, `distroless`, or `alpine`).

- **Why Multi-Stage Builds Matter:**
  - **Dramatically Smaller Images:** Eliminates compilers (`gcc`, `go`, `rustc`, `maven`), SDKs, and dev dependencies—shrinking images from ~1 GB down to 10–50 MB.
  - **Reduced Attack Surface:** Fewer binaries and OS packages mean drastically fewer CVEs and no shells/package managers in production containers.
  - **Zero Build-Script Glue:** Replaces fragile external shell scripts that previously ran a builder container, extracted artifacts, and built a second image.

```dockerfile
# ── Stage 1: Builder (full toolchain ~850 MB) ───────────────────────
FROM golang:1.23-alpine AS builder
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-s -w" -o /out/server ./cmd/server

# ── Stage 2: Runtime (distroless non-root ~20 MB) ───────────────────
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=builder /out/server /server
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/server"]
```

---

### Q13. How do container registries (Docker Hub, ACR, ECR, GHCR) work?

**Difficulty:** Intermediate | **Answer:** A **container registry** is an OCI-compliant artifact distribution service that stores, versions, signs, scans, and serves container image **manifests** and **content-addressable layers (blobs)** over HTTPS using the OCI Distribution Specification.

- **Image Naming Anatomy (`registry/namespace/repository:tag` or `@sha256:digest`):**
  - Example: `ghcr.io/acme-org/billing-api:v2.4.1` or `123456789012.dkr.ecr.us-east-1.amazonaws.com/api@sha256:9f86...`
  - **Content-Addressable Storage:** Every layer is hashed (`sha256`). If 20 images share the same `alpine:3.20` base layer, the registry stores and transfers that layer **only once**.
  - **Mutable Tags vs. Immutable Digests:** Tags like `:latest` or `:v1` can be overwritten; pinning by `@sha256:...` digest guarantees bit-for-bit reproducible deployments.

| Registry | Provider | Authentication Mechanism | Key Enterprise Features |
| :--- | :--- | :--- | :--- |
| **Docker Hub** | Docker Inc. | Docker ID / Access Token (`docker login`) | Largest public ecosystem of Official Images; pull rate limits for anonymous/free tiers |
| **Amazon ECR** | AWS | Short-lived IAM tokens (`aws ecr get-login-password`) or OIDC | IAM-native policies, cross-region replication, Amazon Inspector scanning, pull-through cache |
| **Azure Container Registry (ACR)** | Microsoft Azure | Entra ID / Managed Identity / OIDC (`az acr login`) | Geo-replication, ACR Tasks (cloud builds), Private Link, Defender for Containers |
| **GitHub Container Registry (GHCR)** | GitHub | `GITHUB_TOKEN` or Personal Access Token (`ghcr.io`) | Tight GitHub Actions integration, repo-linked permissions, Cosign/attestation support |

---

### Q14. What are Docker security best practices (non-root, minimal base/distroless, scanning, capabilities)?

**Difficulty:** Advanced | **Answer:** Securing Docker containers follows **defense in depth** across the build, registry, and runtime layers—ensuring containers run as **non-root users**, use **minimal or distroless base images**, undergo automated **CVE scanning & signing**, and drop unnecessary **Linux kernel capabilities**.

- **Essential Security Controls:**
  1. **Run as Non-Root (`USER`):** By default, processes inside a container run as `uid=0` (`root`). If an attacker escapes the container, root inside maps to root on the host (unless rootless/userns-remap is enabled). Always create and switch to a non-root user (`USER 10001:10001` or `nonroot`).
  2. **Minimal / Distroless Base Images:** Prefer `gcr.io/distroless/*`, `chainguard/*`, or `alpine` over full `ubuntu`/`debian` images—removing shells (`bash`/`sh`), `curl`, and package managers reduces exploitability.
  3. **Drop Linux Capabilities & Block Privilege Escalation:** Drop all capabilities and add back only what is strictly required (e.g., `NET_BIND_SERVICE`), and enforce `no-new-privileges`.
  4. **Read-Only Root Filesystem:** Mount the container root filesystem read-only (`--read-only`) and explicitly allow writes only to specific `tmpfs` or volume paths.
  5. **Image Vulnerability Scanning & Provenance:** Scan images in CI and registries using **Trivy**, **Grype**, or **Docker Scout**; generate SBOMs and sign images with **Sigstore Cosign**.
  6. **Never Bake Secrets into Images or `ENV`:** Secrets placed in `COPY`, `ARG`, or `ENV` remain visible in `docker history` and image layers. Use BuildKit secret mounts (`RUN --mount=type=secret`) during builds and inject runtime secrets via orchestrator secret mounts or Vault.

```bash
# Hardened production container run flags
docker run -d --name secure-api \
  --user 10001:10001 \
  --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --cap-drop ALL \
  --security-opt no-new-privileges:true \
  --memory 512m --cpus 1.0 \
  ghcr.io/acme/api@sha256:abc123...
```
