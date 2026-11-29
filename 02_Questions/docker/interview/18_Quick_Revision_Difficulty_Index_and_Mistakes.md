<div align="center">

# 18. Quick Revision, Difficulty Question Index & Common Mistakes

**Docker Interview Preparation System • Rapid Pre-Interview Review & Difficulty Navigator**

[🏠 Master Index](./README.md) | [⬅️ Prev: 17. Commands & Dockerfile Reference](./17_Important_Docker_Commands_and_Dockerfile_Reference.md)

</div>

---

<div align="justify">

## 🎯 1. Question Bank Distribution by Difficulty & Domain

Across the 18 guides in this folder, **480+ unique, non-duplicate Docker interview questions** are organized cleanly across every difficulty tier and specialty domain:

| Difficulty / Specialty Track | Primary Modules to Study | Total Unique Questions |
|:---|:---|:---:|
| **🟢 Beginner Bank** *(Fundamentals, Images, Containers, CLI, Architecture)* | Parts 1 & 2 of Modules [`01`](./01_Docker_Fundamentals.md)–[`06`](./06_Docker_Run_Command_and_Options.md), [`11`](./11_Docker_Registry_and_Docker_Hub.md) + Section 2A below | **180+ Q&As** |
| **🟡 Intermediate Bank** *(Dockerfile, Volumes, Networking, Compose, Registry)* | Part 3 of Modules [`01`](./01_Docker_Fundamentals.md)–[`15`](./15_Cleanup_and_Disk_Management.md) + Section 2B below | **115+ Q&As** |
| **🔴 Advanced Bank** *(Internals, Overlay2, Runtime, Resources, Security, BuildKit)* | Part 4 of Modules [`01`](./01_Docker_Fundamentals.md)–[`15`](./15_Cleanup_and_Disk_Management.md) + Section 2C below | **90+ Q&As** |
| **🛠️ Scenario-Based Bank** *(Real-World Production Failures & Triage)* | Module [`16`](./16_Docker_Troubleshooting_Scenarios.md) (35 Scenarios) + Part 5 of Modules [`01`](./01_Docker_Fundamentals.md)–[`15`](./15_Cleanup_and_Disk_Management.md) (50+ Scenarios) + Section 2D below (15 Rapid Drills) | **100+ Scenarios** |
| **⌨️ Docker CLI & `docker run` Track** | Modules [`05`](./05_Docker_Containers_and_Lifecycle.md), [`06`](./06_Docker_Run_Command_and_Options.md), [`15`](./15_Cleanup_and_Disk_Management.md), [`17`](./17_Important_Docker_Commands_and_Dockerfile_Reference.md) | **60+ Q&As** |
| **📄 Dockerfile & BuildKit Track** | Module [`07`](./07_Dockerfile_and_BuildKit_Optimization.md) + [`17`](./17_Important_Docker_Commands_and_Dockerfile_Reference.md) | **32+ Q&As** |
| **🧩 Docker Compose Track** | Module [`10`](./10_Docker_Compose.md) + [`17`](./17_Important_Docker_Commands_and_Dockerfile_Reference.md) | **32+ Q&As** |

---

## ⚡ 2. Classified Rapid-Fire Questions & Answers (60 Quick-Review Drills)

### A. Beginner Rapid-Fire Bank (15 Questions)

1. **What is Docker?**  
   **[Docker](https://docs.docker.com/get-started/docker-overview/)** is an open-source containerization platform that packages an application together with all its runtime libraries and dependencies into standardized, lightweight units called **containers** that run identically across any Linux-capable host.

2. **What core problem does Docker solve?**  
   Docker eliminates the *"it works on my machine"* problem caused by mismatched OS libraries, language runtimes, and configuration drift across developer laptops, staging, and production servers.

3. **How do Containers differ from Virtual Machines (VMs)?**  
   **Virtual Machines** virtualize hardware via a hypervisor and boot a full separate Guest OS kernel per VM (GBs of size, slow boot). **Containers** virtualize at the OS level, **sharing the host Linux kernel** via namespaces and cgroups (MBs of size, sub-second startup).

4. **What is the difference between a Docker Image and a Docker Container?**  
   A **Docker Image** is an immutable, read-only layered template stored on disk, whereas a **Docker Container** is a live, isolated running (or stopped) process instance created by adding a thin **writable layer** on top of that image.

5. **What is the difference between Docker Engine and Docker CLI?**  
   **Docker CLI (`docker`)** is the command-line client that translates user commands into REST API calls, while **Docker Engine** is the complete client-server stack powered by the background **`dockerd` daemon** and `containerd`/`runc` runtime.

6. **Can containers keep running if you close the terminal running the Docker CLI?**  
   **Yes.** Detached containers (`docker run -d`) are managed by the background **`dockerd` / `containerd-shim`** processes on the host, completely independent of your interactive CLI session.

7. **What is Docker Hub?**  
   **[Docker Hub](https://docs.docker.com/docker-hub/)** is Docker's default public cloud **registry** hosting official images (`nginx`, `postgres`, `alpine`), verified publisher images, and public/private user repositories.

8. **What is the difference between `docker ps` and `docker ps -a`?**  
   **`docker ps`** lists **only currently running** containers, whereas **`docker ps -a`** lists **all** containers—including `Created`, `Exited`, `Paused`, and `Dead` states.

9. **What is the difference between `docker run` and `docker start`?**  
   **`docker run`** creates a **brand-new container** from an image and starts it immediately (`docker create` + `docker start`). **`docker start`** restarts an **existing stopped container**, preserving its container ID and writable layer edits.

10. **What does `-it` do in `docker run -it ubuntu bash`?**  
    `-i` (`--interactive`) keeps `STDIN` open so the container accepts input, and `-t` (`--tty`) allocates a pseudo-terminal so Bash renders an interactive prompt properly.

11. **What does `--rm` do in `docker run --rm`?**  
    `--rm` tells Docker to **automatically delete** the container and any anonymous volumes attached to it the instant the container's main process exits.

12. **Why is Docker complementary to (not a replacement for) Kubernetes?**  
    **Docker** builds OCI images and runs containers on a **single host** (or local Compose stack), whereas **Kubernetes** is a **cluster orchestrator** that schedules, auto-scales, self-heals, and load-balances containers across dozens or thousands of nodes.

---

### B. Intermediate Rapid-Fire Bank (15 Questions)

13. **What is the difference between `CMD` and `ENTRYPOINT` in a Dockerfile?**  
    **`ENTRYPOINT`** defines the fixed main executable of the container, whereas **`CMD`** provides default arguments to `ENTRYPOINT` (or a default command that is completely replaced when you pass arguments after the image name in `docker run`).

14. **Why should you prefer Exec form `CMD ["node", "app.js"]` over Shell form `CMD node app.js`?**  
    **Shell form** wraps your app inside `/bin/sh -c` as PID 1, which often **fails to forward `SIGTERM`** during `docker stop` (causing a 10-second hang followed by forceful `SIGKILL`). **Exec form** runs `node` directly as **PID 1**, receiving graceful shutdown signals cleanly.

15. **What is the difference between `COPY` and `ADD`?**  
    **`COPY`** transparently copies local files/folders from the build context into the image (preferred 99% of the time). **`ADD`** adds implicit magic—automatically extracting local `.tar.gz` archives and fetching remote URLs.

16. **What is the difference between `ARG` and `ENV`?**  
    **`ARG`** defines **build-time** variables (`--build-arg`) available only while building the Dockerfile. **`ENV`** defines **runtime** environment variables baked into the image config and inherited by running containers.

17. **What is the difference between `EXPOSE 80` and `-p 8080:80`?**  
    **`EXPOSE 80`** is purely **documentation metadata** inside the Dockerfile and opens zero host ports. **`-p 8080:80`** actually programs host `iptables`/NAT rules to publish container port `80` onto host port `8080`.

18. **What is the difference between `docker exec` and `docker attach`?**  
    **`docker exec -it`** spawns a **separate new shell/process** inside the running container (`exit` leaves the container running). **`docker attach`** connects your terminal directly to **PID 1** (`Ctrl+C` or `exit` can terminate the container unless detached via `Ctrl+P, Ctrl+Q`).

19. **Why do you need a `.dockerignore` file?**  
    **`.dockerignore`** excludes heavy or sensitive local folders (`.git`, `node_modules`, `.env`, build artifacts) from being uploaded into the **build context**, speeding up `docker build`, preventing cache invalidation, and blocking accidental secret leaks.

20. **Why can containers resolve each other by name on a user-defined bridge network, but NOT on the default `bridge`?**  
    User-defined bridge networks (`docker network create app-net`) run Docker's **embedded DNS server at `127.0.0.11`**, automatically resolving container names and aliases; the legacy default `bridge` (`docker0`) only allows raw IP communication.

21. **What is the difference between a Named Volume and a Bind Mount?**  
    A **Named Volume** (`db-data:/var/lib/postgresql/data`) is fully managed by Docker inside `/var/lib/docker/volumes/`, portable across hosts, and decoupled from host paths. A **Bind Mount** (`/host/app:/app`) mounts an exact host OS path directly into the container.

22. **In Docker Compose, does `depends_on` wait for a database to finish initializing?**  
    Plain `depends_on: [db]` only waits for the `db` **container to start**, NOT for PostgreSQL/MySQL inside it to accept TCP connections! For true readiness, pair a database `healthcheck` with **`depends_on: db: condition: service_healthy`**.

23. **What is the difference between an Image Tag and an Image Digest?**  
    An **Image Tag** (like `nginx:1.27` or `:latest`) is **mutable** and can be overwritten to point to a newer build tomorrow. An **Image Digest** (`nginx@sha256:4f3...`) is an **immutable cryptographic SHA-256 hash** guaranteeing the exact same bits every time.

24. **What is the difference between `docker save` and `docker export`?**  
    **`docker save`** archives a **Docker Image** preserving all layer history, tags, `ENV`, and `ENTRYPOINT`/`CMD`. **`docker export`** snapshots a **Container's** flattened filesystem into a single tarball, stripping all layer history and metadata.

25. **What is the subtle difference between `--restart always` and `--restart unless-stopped`?**  
    Both restart crashed containers automatically, **except** if an admin manually ran `docker stop` on a container before rebooting the Linux host: `always` starts it back up when `dockerd` restarts, whereas **`unless-stopped` respects the manual stop**!

---

### C. Advanced Rapid-Fire Bank (15 Questions)

26. **What happens internally across `dockerd`, `containerd`, `shim`, and `runc` during `docker run`?**  
    `docker` CLI calls `dockerd` via REST API → `dockerd` prepares `overlay2` mounts/networking and calls **`containerd`** over gRPC → `containerd` spawns **`containerd-shim-runc-v2`** → the shim invokes **`runc`**, which creates Linux namespaces/cgroups, starts PID 1, **and then `runc` exits**, leaving the lightweight shim as the daemonless parent of the container!

27. **How do Linux Namespaces and Control Groups (`cgroups`) differ in container isolation?**  
    **Linux Namespaces** (`pid`, `net`, `mnt`, `ipc`, `uts`, `user`, `cgroup`) restrict **what a container can see** (isolation). **Control Groups (`cgroups`)** restrict **how much CPU, RAM, Block I/O, and PIDs a container can consume** (resource metering & limits).

28. **How does the `overlay2` storage driver structure image and container layers?**  
    `overlay2` combines read-only image layers (**`lowerdir`**) with a thin per-container writable directory (**`upperdir`**) and internal **`workdir`**, presenting a unified view at **`merged`**. Modifying an existing image file triggers a **Copy-on-Write (`copy_up`)** copy from `lowerdir` into `upperdir`.

29. **Why is mounting `/var/run/docker.sock` inside a container a severe security risk?**  
    `/var/run/docker.sock` provides unauthenticated root API control over `dockerd`. Any process with write access to that socket can run `docker run -v /:/host --privileged alpine chroot /host` and gain **instant full root control over the underlying Linux host**.

30. **What does `Exit Code 137` vs `Exit Code 143` indicate when a container terminates?**  
    Exit codes above `128` equal `128 + signal_number`: **`143` (`128 + 15`)** means graceful termination via `SIGTERM`, while **`137` (`128 + 9`)** means forceful `SIGKILL`—either from `docker stop` timing out OR the Linux **cgroup OOM Killer** (`OOMKilled: true` in `docker inspect`).

31. **How do Multi-Stage Builds shrink production images and improve security?**  
    Multi-stage Dockerfiles compile source code in a heavy SDK stage (`FROM maven AS build`) and then `COPY --from=build /app/target/app.jar /app.jar` into a minimal final runtime stage (`FROM eclipse-temurin:21-jre-alpine` or `distroless`), leaving compilers, shells, and build credentials out of the final image.

32. **How do you safely use a private SSH key or npm token during `docker build` without leaking it in `docker image history`?**  
    Never pass secrets via `ARG`, `ENV`, or `COPY` + `RUN rm` (the secret persists forever in the earlier layer!). Use **BuildKit secret mounts**: `RUN --mount=type=secret,id=npmrc npm ci` with `docker build --secret id=npmrc,src=.npmrc .`, which mounts the secret via `tmpfs` only during that `RUN` step and writes **zero bytes** to any image layer.

33. **What is a `--privileged` container and why should it be avoided?**  
    `--privileged` grants all Linux kernel capabilities (`CAP_SYS_ADMIN`, etc.), disables Seccomp and AppArmor/SELinux confinement, and exposes all host `/dev` block devices inside the container—making container-to-host escape trivial. Drop all capabilities (`--cap-drop=ALL`) and add only specific ones (`--cap-add=NET_ADMIN`) instead.

34. **What do `:z` and `:Z` volume mount flags do on SELinux-enabled hosts (RHEL/Rocky/Fedora)?**  
    SELinux blocks containers (`container_t`) from reading unlabeled host bind-mount paths by default. Adding **`:z`** relabels the host directory for **shared** access across multiple containers, while **`:Z`** applies a **private** MCS label exclusive to that single container.

35. **Why can zombie (`<defunct>`) processes accumulate inside a Docker container, and how does `--init` solve it?**  
    In Linux, PID 1 is responsible for reaping orphaned child processes via `wait()`. Most application runtimes (Node.js, Python, Java, Bash scripts) aren't written to reap arbitrary orphans when running as PID 1; passing **`docker run --init`** injects lightweight **`tini`** as PID 1 to forward signals and reap zombies automatically.

---

### D. Rapid Scenario-Triage Drills (15 Questions)

36. **Scenario:** `docker run ubuntu` exits in `<1` second with `Exited (0)`. Why?  
    → A container lives only while **PID 1** runs; `ubuntu`'s default `CMD` is `/bin/bash`, which immediately hits EOF and exits cleanly (`0`) when started without an open interactive TTY (`-it`) or long-running foreground process.

37. **Scenario:** You deleted a 500 MB temporary file in a second `RUN rm /tmp/big.tar` line, yet the final image is still 500 MB larger! Why?  
    → Image layers are **immutable and additive**; `RUN rm` only writes a *whiteout* marker in the upper layer while the 500 MB blob remains inside the lower layer. Download, extract, and `rm` inside **one single chained `RUN` instruction**!

38. **Scenario:** `docker system df` shows 40 GB used, and `docker system prune -a` warns before running. What could go wrong?  
    → `prune -a` deletes **all images not currently referenced by an existing container**—including cached base images needed for rollbacks if their containers were removed. And adding `--volumes` will **permanently wipe any named database volume whose container happens to be removed**!

39. **Scenario:** You edited `/etc/nginx/nginx.conf` on the host using `vim` while single-file bind-mounting `-v ./nginx.conf:/etc/nginx/nginx.conf`, and the container still serves the old config! Why?  
    → Single-file bind mounts track the host file's **inode number**; editors like `vim` and `sed -i` save to a temp file and atomically replace the filename (creating a **new inode**), leaving the container mounted to the old inode! Mount the **parent directory** instead.

40. **Scenario:** An app runs `Listening on 127.0.0.1:3000` inside a container; `docker run -p 3000:3000` is set, yet `curl localhost:3000` from the host fails with `Connection reset / Empty reply`! Why?  
    → Inside a container, `127.0.0.1` is the **container's own isolated network namespace loopback**, unreachable by Docker's `eth0` bridge NAT! Bind the application server to **`0.0.0.0:3000`** instead.

41. **Scenario:** `docker compose down -v` was run in staging to "restart cleanly," and all PostgreSQL tables vanished. Why?  
    → The **`-v` (`--volumes`)** flag explicitly instructs Compose to destroy all **named volumes** declared in `compose.yaml`! Use plain `docker compose down` (or `docker compose restart`) to preserve persistent volumes.

42. **Scenario:** A Go static binary built into `FROM alpine` fails at startup with `not found` even though `/app/server` exists and has `+x` permissions! Why?  
    → The Go binary was dynamically linked against **`glibc`** on Ubuntu, whereas Alpine uses **`musl` libc** (the dynamic linker `/lib64/ld-linux-x86-64.so.2` doesn't exist in Alpine, producing a misleading `not found` error!). Compile with **`CGO_ENABLED=0`** or use `debian-slim` / `gcr.io/distroless/base`.

43. **Scenario:** You added `ARG APP_ENV=prod` at line 1 of a Dockerfile, before `FROM node:20-alpine`, and `$APP_ENV` is empty inside `RUN echo $APP_ENV`! Why?  
    → Any `ARG` declared **before `FROM`** is scoped **only to the `FROM` line itself** (e.g., `FROM node:${NODE_VER}`) and goes out of scope after `FROM`! Re-declare `ARG APP_ENV` **after** `FROM` in every stage that needs it.

44. **Scenario:** Every single 1-line code edit in your Node.js/Python repo triggers a 3-minute `npm ci` / `pip install` rebuild during `docker build`. How do you fix it?  
    → `COPY . .` was placed *before* dependency installation, busting the layer cache on every source edit! Copy **only `package.json` + `package-lock.json` first**, run `RUN npm ci`, and place `COPY . .` **afterward**.

45. **Scenario:** A single noisy container writes 50 GB of `stdout` logs and fills `/var/lib/docker/containers/` to 100%, crashing the host disk. How do you prevent this permanently?  
    → Configure the `json-file` (or `local`) logging driver with rotation limits in `/etc/docker/daemon.json`: `"log-driver": "json-file", "log-opts": {"max-size": "10m", "max-file": "3"}` (or per-container `--log-opt max-size=10m`).

---

## 🔄 3. Master Side-by-Side Comparison Tables

### A. Containers vs. Virtual Machines

| Dimension | Docker Containers | Virtual Machines (VMs) |
|:---|:---|:---|
| **Virtualization Layer** | **OS-level** (shares host Linux kernel via namespaces & cgroups) | **Hardware-level** (Hypervisor emulates CPU/RAM/NIC per VM) |
| **Guest OS Kernel** | None — shares host OS kernel | Full independent Guest OS + kernel per VM |
| **Typical Artifact Size** | **5 MB – 200 MB** | **2 GB – 20 GB+** |
| **Startup Time** | **Milliseconds to ~1 second** | **30 seconds to several minutes** |
| **Isolation Strength** | Process/namespace isolation (hardened via Seccomp/SELinux/non-root) | Hardware/hypervisor boundary (stronger multi-tenant kernel boundary) |

### B. Named Volumes vs. Bind Mounts vs. `tmpfs` Mounts

| Storage Type | Host Storage Location | Survives `docker rm`? | Primary Production Use Case |
|:---|:---|:---:|:---|
| **Named Volume** | Managed by Docker under `/var/lib/docker/volumes/<name>/_data` | **Yes** | Stateful databases (PostgreSQL, Redis), durable app uploads |
| **Bind Mount** | Exact arbitrary host path (`/etc/localtime`, `./src`) | **Yes** (on host FS) | Local live-reload dev source code, injecting host read-only configs |
| **`tmpfs` Mount** | **Host RAM only** (never touches disk or swap if locked) | **No** (wiped on stop) | Ephemeral secrets, session tokens, `/tmp` for `--read-only` containers |

### C. `CMD` + `ENTRYPOINT` Interaction Matrix

| Dockerfile Configuration | Command Executed by Default (`docker run img`) | Command Executed When Args Passed (`docker run img arg1`) |
|:---|:---|:---|
| `CMD ["echo", "hello"]` *(No ENTRYPOINT)* | `echo hello` | `arg1` *(replaces `CMD` completely)* |
| `ENTRYPOINT ["echo"]` + `CMD ["hello"]` | `echo hello` | `echo arg1` *(`arg1` replaces `CMD` and appends to `ENTRYPOINT`!)* |
| `ENTRYPOINT echo hello` *(Shell form!)* | `/bin/sh -c "echo hello"` | `/bin/sh -c "echo hello"` *(trailing `docker run` args are **ignored**!)* |

---

## ⚠️ 4. Top 15 Common Docker Interview Mistakes to Avoid

| # | Common Candidate Mistake | Correct Interview Answer |
|:---:|:---|:---|
| **1** | Saying a Docker container contains a *"lightweight Linux kernel."* | Containers **never** include a kernel; they contain userland binaries/libraries (`rootfs`) and **share the host OS kernel**. |
| **2** | Claiming **`EXPOSE 8080`** publishes port `8080` to the host machine. | `EXPOSE` is documentation metadata only; you must pass **`-p` or `-P`** at runtime to bind host ports. |
| **3** | Using **Shell form** (`ENTRYPOINT ./start.sh`) and wondering why `docker stop` takes 10s. | Shell form runs `/bin/sh -c` as PID 1, swallowing `SIGTERM`. Always use **Exec JSON form** (`["./start.sh"]`) and `exec` inside scripts. |
| **4** | Deleting temporary files or secrets in a **separate `RUN rm`** instruction. | Earlier layers are immutable; chain download + install + cleanup in a **single `RUN`** (and use BuildKit `--mount=type=secret` for secrets). |
| **5** | Putting **`COPY . .` at the top** of the Dockerfile before installing dependencies. | Any code tweak invalidates every layer below it! Copy lockfiles (`package*.json` / `requirements.txt`) and install dependencies **before** `COPY . .`. |
| **6** | Relying on `:latest` image tags in production deployments. | `:latest` is mutable and non-reproducible (and isn't even guaranteed to be newest!). Pin **immutable semantic versions or `@sha256` digests**. |
| **7** | Assuming plain **`depends_on`** in Docker Compose waits for DB readiness. | Plain `depends_on` only tracks container **startup**, not port readiness; use **`condition: service_healthy`** with a `healthcheck`. |
| **8** | Binding containerized servers to **`127.0.0.1` (`localhost`)**. | `127.0.0.1` inside a container only listens on the container's internal loopback; bind servers to **`0.0.0.0`** so `-p` port forwarding works. |
| **9** | Expecting container-name DNS resolution on the **default `bridge`** network. | Automatic container-name DNS (`127.0.0.11`) only works on **user-defined networks** (including Docker Compose's default network). |
| **10** | Adding users to the **`docker` Linux group** thinking it is restricted non-root access. | Write access to `/var/run/docker.sock` is **root-equivalent** on the Linux host; use `sudo` policies or Rootless Docker when isolation is required. |
| **11** | Running **`docker compose down -v`** or **`docker system prune --volumes`** casually. | Both commands permanently destroy **named volumes**, wiping local/staging database storage if containers are down! |
| **12** | Passing sensitive passwords via Dockerfile **`ARG` or `ENV`**. | Both `ARG` (`docker history`) and `ENV` (`docker inspect`) remain visible in plaintext metadata; inject secrets at runtime or via BuildKit `--mount=type=secret`. |
| **13** | Using **`RUN cd /app`** followed by a second `RUN npm install`. | Each `RUN` starts a fresh shell in the previous `WORKDIR`—`RUN cd` does not persist across instructions! Always use **`WORKDIR /app`**. |
| **14** | Placing `docker run` options **after** the image name (`docker run nginx -d -p 80:80`). | Anything placed *after* the image name is passed as arguments (`CMD`) to `nginx`, NOT parsed as `docker run` flags! |
| **15** | Confusing **Dangling images** with **Unused images** during cleanup. | **Dangling images** are untagged `<none>:<none>` intermediate/superseded layers (`image prune`); **Unused images** include *any* tagged image without a container (`image prune -a`). |

---

<div align="center">

[🏠 Back to Master Index](./README.md) | [⬅️ Prev: 17. Commands & Dockerfile Reference](./17_Important_Docker_Commands_and_Dockerfile_Reference.md)

</div>

</div>
