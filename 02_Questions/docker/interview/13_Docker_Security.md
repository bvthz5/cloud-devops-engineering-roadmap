<div align="center">

# 13. Docker Security — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 12. Resource Management](./12_Docker_Resource_Management.md) | [➡️ Next: 14. Advanced Docker Internals](./14_Advanced_Docker_Internals.md)

</div>

---

<div align="justify">

## 📊 Topic Classification & Overview

| Part | Section | Question Range | Primary Focus |
| :--- | :--- | :--- | :--- |
| **Part 1** | ⚡ Quick Revision | `Q1 – Q7` | Core isolation, non-root execution, `--privileged`, capabilities, `docker.sock`, scanning |
| **Part 2** | 🟢 Beginner | `Q8 – Q12` | Namespaces vs `cgroups`, UID mapping, secret leaks, minimal images, digest pinning |
| **Part 3** | 🟡 Intermediate | `Q13 – Q18` | Namespace types, `--cap-drop`, `--read-only`, BuildKit & runtime secrets, Content Trust |
| **Part 4** | 🔴 Advanced | `Q19 – Q22` | `seccomp` syscall filtering, AppArmor & SELinux (`:z`/`:Z`), `userns-remap` vs Rootless |
| **Part 5** | 🛠️ Scenario-Based | `Q23 – Q25` | Hardening Nginx on low ports, SELinux volume denials, replacing `docker.sock` mounts |
| **Part 6** | ⭐ FAQs | `Q26 – Q28` | Containers vs VMs isolation, deleted layer secrets, production security checklist |

---

## 🛡️ Linux Defense-in-Depth Layers in Docker

| Security Layer | Primary Mechanism | Threat Mitigated | Docker CLI / Dockerfile Control |
| :--- | :--- | :--- | :--- |
| **Linux Namespaces** | Kernel visibility isolation (`pid`, `net`, `mnt`, `ipc`, `uts`, `cgroup`, `user`) | Seeing/modifying host or sibling container processes, mounts, and network interfaces | Created automatically per container (`--userns` optional) |
| **Control Groups (`cgroups`)** | Kernel resource accounting and throttling (CPU, RAM, PIDs, Block I/O) | Host resource starvation, fork bombs, and noisy-neighbor denial of service | `--memory`, `--cpus`, `--pids-limit` |
| **Non-Root User** | Runs container process as unprivileged UID/GID instead of `UID 0` | Root privilege escalation on the host if a container filesystem or kernel bug occurs | `USER 10001:10001` or `--user 10001:10001` |
| **Linux Capabilities** | Splits omnipotent `root` power into granular kernel privileges | Raw packet spoofing, kernel module loading, ownership overrides, clock tampering | `--cap-drop=ALL --cap-add=NET_BIND_SERVICE` |
| **Seccomp** | Berkeley Packet Filter (BPF) syscall allowlist on the Linux kernel | Kernel exploit surface via ~44 dangerous syscalls (`reboot`, `mount`, `kexec_load`) | Enabled by default (`--security-opt seccomp=...`) |
| **AppArmor / SELinux** | Mandatory Access Control (MAC) confining file paths and process labels | Unauthorized host file reads/writes even if `UID 0` breaks out of mount constraints | `docker-default` profile / `:z` & `:Z` labels |
| **Read-Only Rootfs** | Mounts container `upperdir` root filesystem as immutable | Attackers writing web shells, rootkits, or modified binaries after exploitation | `--read-only --tmpfs /tmp:rw,noexec,nosuid` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. How does Docker isolate containers from the host and each other?

**Difficulty:** Beginner | **Answer:** Docker combines [Linux Namespaces](https://docs.docker.com/engine/security/#linux-kernel-capabilities) to isolate what a container can see (processes, network, mounts) with Control Groups (`cgroups`), Linux Capabilities, `seccomp`, and MAC profiles (AppArmor/SELinux) to restrict what it can use and execute on the shared Linux kernel.

### Q2. Why should containers NOT run as the `root` user in production?

**Difficulty:** Beginner | **Answer:** By default, `root` (`UID 0`) inside a container maps directly to `UID 0` on the Linux host kernel; if an attacker exploits a runtime or volume vulnerability, running as [non-root](https://docs.docker.com/develop/security-best-practices/) prevents immediate host-level root compromise.

### Q3. What is a `--privileged` container in Docker, and why is it dangerous?

**Difficulty:** Beginner | **Answer:** Running with [`--privileged`](https://docs.docker.com/reference/cli/docker/container/run/#privileged) grants all Linux kernel capabilities, disables AppArmor/SELinux and `seccomp` filters, and exposes all host `/dev` block devices, making container escape to the host trivial.

### Q4. What are Linux Capabilities in Docker (`--cap-drop` and `--cap-add`)?

**Difficulty:** Beginner | **Answer:** [Linux Capabilities](https://docs.docker.com/engine/containers/run/#runtime-privilege-and-linux-capabilities) break traditional `root` power into fine-grained privileges (such as `NET_BIND_SERVICE` or `CHOWN`), letting operators drop all capabilities (`--cap-drop=ALL`) and add back only the exact capability an application requires.

### Q5. What does running a container with a read-only root filesystem (`--read-only`) accomplish?

**Difficulty:** Beginner | **Answer:** The [`--read-only`](https://docs.docker.com/reference/cli/docker/container/run/#read-only) flag mounts the container's root filesystem as immutable so attackers cannot overwrite application binaries, inject malicious scripts, or persist malware inside the container layer.

### Q6. Why is mounting `/var/run/docker.sock` inside a container a severe security risk?

**Difficulty:** Beginner | **Answer:** Exposing the [Docker daemon socket](https://docs.docker.com/engine/security/#docker-daemon-attack-surface) (`/var/run/docker.sock`) gives any process inside that container unauthenticated root-equivalent control over `dockerd`, enabling it to launch a `--privileged` container mounting the host `/` filesystem.

### Q7. What is image vulnerability scanning in Docker (`docker scout`)?

**Difficulty:** Beginner | **Answer:** Image scanning with tools like [`docker scout`](https://docs.docker.com/scout/) inspects OS packages and language dependencies inside image layers against CVE databases to detect known security vulnerabilities before containers reach production.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. What is the difference between Linux Namespaces and Control Groups (`cgroups`) in Docker security?

**Difficulty:** Beginner | **Answer:** **Linux Namespaces** isolate *visibility* (what processes, network interfaces, and filesystems a container sees), whereas **[Control Groups (`cgroups`)](https://docs.docker.com/engine/containers/resource_constraints/)** restrict *resource consumption* (how much CPU, RAM, I/O, and PIDs a container can consume).

- **Technical Explanation:** Namespaces wrap global kernel resources so a container believes it has its own process tree (`PID 1`) and network stack. Meanwhile, `cgroups v2` meters and throttles hardware usage so a compromised container running a fork bomb or memory leak cannot crash the entire Linux host.
- **Important Interview Points:** Namespaces provide *isolation*; `cgroups` prevent *denial-of-service (DoS)*. A common misconception is saying `cgroups` hide processes—process hiding is strictly handled by the `pid` namespace.

```bash
# Enforce both isolation (default namespaces) and cgroup DoS protection
docker run -d --name safe-app --memory="256m" --cpus="0.5" --pids-limit=100 nginx:1.27-alpine
```

### Q9. Why does `UID 0` inside a standard Docker container pose a host-level risk, and how do `USER` and `--user` mitigate it?

**Difficulty:** Beginner | **Answer:** Without user-namespace remapping, container `UID 0` is the exact same kernel identity as host `UID 0`, restricted only by dropped capabilities and namespaces. Setting the [`USER`](https://docs.docker.com/reference/dockerfile/#user) instruction in a `Dockerfile` or `--user` at runtime drops process execution to an unprivileged numeric UID.

- **Technical Explanation:** If a container running as `UID 0` has a bind-mounted host directory or hits a runtime vulnerability (like historical `runc` CVEs), the process already possesses `UID 0` ownership rights on host files. Creating a dedicated system user (`UID 10001`) ensures the process has zero administrative privileges inside or outside the container.
- **Important Interview Points:** Always specify numeric `UID:GID` (e.g., `USER 10001:10001`) rather than just a username so Linux kernel security policies can verify non-root status without parsing `/etc/passwd` inside the image.

```dockerfile
# Create an unprivileged system user and drop root before CMD
RUN groupadd -g 10001 appgrp && useradd -r -u 10001 -g appgrp -s /sbin/nologin appuser
USER 10001:10001
```

### Q10. Why should sensitive secrets never be passed via `ENV` or `ARG` in a `Dockerfile`?

**Difficulty:** Beginner | **Answer:** Values passed via [`ARG`](https://docs.docker.com/reference/dockerfile/#arg) or [`ENV`](https://docs.docker.com/reference/dockerfile/#env) are permanently baked into the image's JSON metadata and build history, making them visible in plain text to anyone who pulls the image or runs `docker inspect` / `docker history`.

- **Technical Explanation:** Even if an `ARG` is used only during `RUN` (for example, fetching private packages), `docker history --no-trunc <image>` exposes the full command and expanded build argument. Similarly, `ENV` variables appear in `docker inspect` and `/proc/<pid>/environ` inside the container.
- **Important Interview Points:** Never store passwords, tokens, or TLS private keys in `Dockerfile` instructions. Use BuildKit `--mount=type=secret` for build-time credentials and secret files (`/run/secrets/`) at runtime.

```bash
# Anyone with image read access can extract baked ARG/ENV values
docker history --no-trunc myapp:1.0
docker inspect --format '{{json .Config.Env}}' myapp:1.0
```

### Q11. How do minimal, `alpine`, and `distroless` base images improve container security?

**Difficulty:** Beginner | **Answer:** Minimal and [distroless base images](https://docs.docker.com/build/building/best-practices/#choose-the-right-base-image) strip out package managers (`apt`, `apk`), shells (`/bin/sh`, `bash`), and network utilities (`curl`, `nc`), drastically shrinking both the CVE count and an attacker's post-exploitation toolset.

- **Technical Explanation:** Full OS images like `ubuntu` or `python:3.12` ship hundreds of system libraries with frequent CVEs and shell binaries that aid reverse-shell attacks. Using multi-stage builds to compile in a full SDK stage and copying only the static binary into `scratch` or distroless leaves nothing for an attacker to execute except the app itself.
- **Important Interview Points:** Fewer installed packages directly reduces false-positive alert fatigue in `docker scout`. Note that distroless images lack `/bin/sh`, so `CMD` and `ENTRYPOINT` must use JSON exec form (`["/app/server"]`).

### Q12. Why should production `Dockerfile` builds pin image digests (`@sha256:...`) instead of mutable tags like `:latest`?

**Difficulty:** Beginner | **Answer:** Image tags like `:latest` or even `:1.27-alpine` are mutable pointers that registry maintainers—or a compromised upstream account—can overwrite at any time, whereas a cryptographic [`@sha256` digest](https://docs.docker.com/dhi/core-concepts/digests/) guarantees bit-for-bit immutability.

- **Technical Explanation:** Docker content-addresses image manifests using SHA-256 hashes. When you write `FROM node:22-alpine@sha256:...`, the Docker client verifies the downloaded manifest's cryptographic hash locally, preventing unexpected breaking updates or supply-chain tag poisoning.
- **Important Interview Points:** Combine human-readable tag + digest (`image:tag@sha256:...`) so engineers know the version at a glance while Docker enforces immutable content verification.

```dockerfile
# Mutable tag + immutable SHA-256 content digest
FROM alpine:3.20@sha256:beefdbd8a1da6d2915566fde36db9db0b524eb737fc57cd1367effd16dc0d06d
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Which specific Linux Namespaces (`pid`, `net`, `mnt`, `ipc`, `uts`, `cgroup`, `user`) isolate a Docker container?

**Difficulty:** Intermediate | **Answer:** Docker places every container into isolated [Linux kernel namespaces](https://docs.docker.com/engine/security/#kernel-namespaces): `pid` (process IDs), `net` (network interfaces/ports), `mnt` (mount points), `ipc` (shared memory/semaphores), `uts` (hostname), `cgroup` (cgroup root view), and optionally `user` (UID/GID mapping).

- **Technical Explanation:** Because of `pid` isolation, the container's main process sees itself as `PID 1` and cannot signal host processes; `net` gives it an independent loopback and virtual Ethernet (`veth`) interface; `mnt` confines its root filesystem via `pivot_root`. Bypassing namespaces with flags like `--pid=host` or `--network=host` collapses that isolation boundary.
- **Important Interview Points:** Six namespaces (`pid`, `net`, `mnt`, `ipc`, `uts`, `cgroup`) are enabled by default on modern Linux Docker Engines, while the `user` namespace requires explicit `userns-remap` configuration or Rootless mode.

```bash
# Inspect the isolated kernel namespace inodes of a running container's PID
PID=$(docker inspect -f '{{.State.Pid}}' safe-app)
sudo ls -l /proc/$PID/ns
```

### Q14. How do `--cap-drop=ALL`, `--cap-add`, and `--security-opt=no-new-privileges:true` harden container runtime privileges?

**Difficulty:** Intermediate | **Answer:** By default, Docker grants containers a reduced set of ~14 Linux capabilities (such as `CHOWN`, `SETUID`, and `NET_RAW`). Passing [`--cap-drop=ALL`](https://docs.docker.com/engine/containers/run/#runtime-privilege-and-linux-capabilities) removes every capability, `--cap-add` restores only essential ones, and `no-new-privileges:true` blocks privilege escalation via `setuid`/`setgid` binaries.

- **Technical Explanation:** Default capabilities like `CAP_NET_RAW` let attackers craft raw ICMP/ARP spoofing packets inside a compromised container, while `CAP_SETUID` combined with a leftover `suid` binary can elevate privileges. Combining `--cap-drop=ALL` with `--security-opt=no-new-privileges:true` ensures child processes can never gain more privileges than their parent.
- **Important Interview Points:** Most high-port web APIs (`8080`, `3000`) need **zero** Linux capabilities (`--cap-drop=ALL` alone works cleanly). Only low-port listeners (`<1024`) need `--cap-add=NET_BIND_SERVICE`.

```bash
# Drop all kernel capabilities and block setuid privilege escalation
docker run -d --cap-drop=ALL --security-opt=no-new-privileges:true -p 8080:8080 my-api:1.0
```

### Q15. How do you run a stateful or web application inside a `--read-only` root filesystem container (`--tmpfs`)?

**Difficulty:** Intermediate | **Answer:** When [`--read-only`](https://docs.docker.com/reference/cli/docker/container/run/#read-only) locks the container's `upperdir`, applications that write temporary PID files, caches, or sockets fail unless you attach scoped writable mounts via `--tmpfs` (in-memory) or named volumes for persistent state.

- **Technical Explanation:** For example, Nginx writes temporary proxy buffers to `/var/cache/nginx` and its PID file to `/var/run`. Mounting `--tmpfs /tmp:rw,noexec,nosuid,size=64m` provides fast RAM-backed scratch space that automatically wipes on container restart and blocks binary execution (`noexec`).
- **Important Interview Points:** Always attach `noexec,nosuid,nodev` mount options to `--tmpfs` directories; otherwise an attacker could download a malicious binary into `/tmp` and execute it directly from memory.

```bash
# Immutable rootfs with locked-down RAM scratch mounts for Nginx
docker run -d --read-only \
  --tmpfs /var/cache/nginx:rw,noexec,nosuid,size=64m \
  --tmpfs /var/run:rw,noexec,nosuid,size=16m \
  nginx:1.27-alpine
```

### Q16. How do you securely inject build-time credentials using BuildKit `--mount=type=secret` without leaking them into image layers?

**Difficulty:** Intermediate | **Answer:** BuildKit's [`RUN --mount=type=secret`](https://docs.docker.com/build/building/secrets/) mounts a host file or environment secret as a temporary in-memory `tmpfs` file at `/run/secrets/<id>` strictly for the duration of that single `RUN` instruction, leaving zero trace in the final image layers or build cache metadata.

- **Technical Explanation:** Unlike `COPY .npmrc` followed by `RUN rm .npmrc`—which permanently persists `.npmrc` inside the earlier `lowerdir` layer tarball—BuildKit never commits secret mounts to the `overlay2` layer diff. Once the `RUN` process exits, the secret mount vanishes completely.
- **Important Interview Points:** Interviewers love asking how to authenticate to private `pip`/`npm`/`go` registries during `docker build`. BuildKit `--mount=type=secret` (or `--mount=type=ssh` for SSH agent forwarding) is the modern gold-standard answer.

```dockerfile
# syntax=docker/dockerfile:1
FROM python:3.12-slim
RUN --mount=type=secret,id=pip_conf,target=/etc/pip.conf \
    pip install --no-cache-dir -r requirements.txt
```

```bash
# Pass the local secret file securely at build time
docker build --secret id=pip_conf,src=./pip.conf -t my-python-app:1.0 .
```

### Q17. How does Docker handle runtime secrets securely in Docker Compose and Swarm (`/run/secrets/`) compared to environment variables?

**Difficulty:** Intermediate | **Answer:** [Docker Secrets](https://docs.docker.com/compose/how-tos/use-secrets/) mount sensitive values as read-only in-memory files under `/run/secrets/<secret_name>` inside the container rather than injecting them into `ENV` variables, preventing accidental exposure in crash dumps, debug logs, and `docker inspect`.

- **Technical Explanation:** Many web frameworks log `process.env` or `os.environ` automatically on unhandled exceptions, leaking `DB_PASSWORD` into centralized log files. With file-based secrets (supported natively by official Postgres/MySQL images via `POSTGRES_PASSWORD_FILE=/run/secrets/db_pass`), only authorized UIDs can read the `tmpfs`-backed secret file.
- **Important Interview Points:** In Swarm mode, secrets are encrypted at rest in the Raft log and transmitted over mutual TLS solely to nodes running tasks assigned that secret; in standalone Docker Compose, `secrets:` bind-mounts host secret files read-only into `/run/secrets/`.

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_pass
    secrets:
      - db_pass
secrets:
  db_pass:
    file: ./db_password.txt
```

### Q18. What is Docker Content Trust (`DOCKER_CONTENT_TRUST=1`), and how does image signing protect supply chain integrity?

**Difficulty:** Intermediate | **Answer:** [Docker Content Trust (DCT)](https://docs.docker.com/engine/security/trust/) uses digital cryptographic signatures (historically Notary v1, alongside modern OCI signing tools like Cosign/Notation) so the Docker client verifies both the publisher's identity and exact image digest before pulling or running an image.

- **Technical Explanation:** When `export DOCKER_CONTENT_TRUST=1` is set in the shell, `docker pull`, `docker run`, and `docker build` reject unsigned images or tampered tags—even if a registry server itself is compromised by an attacker who replaces an image manifest.
- **Important Interview Points:** Digest pinning (`@sha256`) verifies *integrity* (content hasn't changed), whereas cryptographic image signing verifies *provenance and authenticity* (who built and approved the image).

```bash
# Enforce cryptographic signature verification on pull/run in current shell
export DOCKER_CONTENT_TRUST=1
docker pull alpine:3.20
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q19. How does Docker's default `seccomp` profile restrict container system calls?

**Difficulty:** Advanced | **Answer:** Docker's default [`seccomp` (Secure Computing Mode)](https://docs.docker.com/engine/security/seccomp/) profile attaches an eBPF syscall filter to every container that blocks ~44 dangerous Linux system calls out of 300+ (such as `reboot`, `mount`, `swapon`, `kexec_load`, `init_module`, and `clock_settime`).

- **Technical Explanation:** Because all containers share a single Linux host kernel, a vulnerability in an obscure kernel syscall can allow container escape. Docker operates `seccomp` on a default-deny basis (`SCMP_ACT_ERRNO`) with an explicit allowlist of safe user-space syscalls, blocking kernel-level administrative calls even if a process holds `UID 0` inside the container.
- **Important Interview Points:** Never pass `--security-opt seccomp=unconfined` in production to silence permission errors; instead, inspect blocked syscalls via kernel audit logs and craft a tighter custom JSON `seccomp` profile if needed.

```bash
# Verify default seccomp and AppArmor security options enabled on Docker Engine
docker info --format '{{.SecurityOptions}}'
# Output cue: [name=apparmor name=seccomp,profile=builtin name=cgroupns]
```

### Q20. How do AppArmor (`docker-default`) and SELinux (`svirt_lxc_net_t`, `:z` vs `:Z`) enforce Mandatory Access Control on containers?

**Difficulty:** Advanced | **Answer:** [AppArmor](https://docs.docker.com/engine/security/apparmor/) (Ubuntu/Debian) uses path-based profiles (`docker-default`) to block access to sensitive `/proc` and `/sys` paths, whereas SELinux (RHEL/Fedora/Rocky) uses label-based type enforcement (`container_t` / `svirt_lxc_net_t`) with MCS categories to isolate containers and host volumes.

- **Technical Explanation:** Under SELinux enforcing mode, a container process labeled `container_t` cannot read or write host bind mounts unless the host directory bears `container_file_t`. Appending `:z` relabels the host directory for **shared** access across multiple containers, while `:Z` assigns a unique Multi-Category Security (MCS) label restricting access strictly to that **single private** container.
- **Important Interview Points:** Crucial warning: **never** run `-v /:/host:Z` or `-v /etc:/etc:Z` on an SELinux host—relabeling system directories with `:Z` breaks host OS services and SSH logins immediately!

```bash
# Private (:Z) vs shared (:z) SELinux volume relabeling on RHEL/Rocky Linux
docker run -d -v /srv/app-data:/data:Z my-api:1.0
```

### Q21. What is the architectural difference between User Namespace Remapping (`userns-remap`) and Rootless Docker?

**Difficulty:** Advanced | **Answer:** With [`userns-remap`](https://docs.docker.com/engine/security/userns-remap/), `UID 0` inside containers is mapped to an unprivileged high UID (e.g., `100000`) on the host while `dockerd` itself still runs as host `root`. In [Rootless Docker](https://docs.docker.com/engine/security/rootless/), **both** the `dockerd` daemon and all containers run entirely inside a non-root user's namespace.

- **Technical Explanation:** `userns-remap` configures `/etc/subuid` and `/etc/subgid` via `/etc/docker/daemon.json`, protecting the host from container breakouts while keeping native root networking speed. Rootless Docker goes one step further—eliminating `dockerd` daemon-level root vulnerabilities too—by using `rootlesskit` and user-space networking (`slirp4netns` or `pasta`).
- **Important Interview Points:** Rootless Docker cannot bind host privileged ports `<1024` natively without tweaking `net.ipv4.ip_unprivileged_port_start` via `sysctl`, and has slight network throughput overhead compared to `userns-remap`.

### Q22. What exactly happens under the hood when `--privileged` is passed vs granular `--device` and `--cap-add` flags?

**Difficulty:** Advanced | **Answer:** Passing `--privileged` sets the full `CapEff` bitmask (all 40+ kernel capabilities), disables `seccomp` and AppArmor/SELinux confinement, mounts `/sys` read-write, and grants `rwm` cgroup access to every host block device (`/dev/sda`, `/dev/nvme0n1`). Granular `--device` and `--cap-add` expose only the single device or capability needed.

- **Technical Explanation:** With `/dev/sda` accessible inside a `--privileged` container, a two-line command (`mkdir /mnt/h && mount /dev/sda1 /mnt/h`) mounts the entire host disk and writes to `/mnt/h/etc/crontab`, achieving instant host takeover. By contrast, `--device=/dev/snd` or `--cap-add=NET_ADMIN` keeps `seccomp`, MAC confinement, and host disk isolation intact.
- **Important Interview Points:** If an interviewer asks *"A hardware agent needs USB/GPU access; should we use `--privileged`?"*, always answer **No—use `--device=/dev/bus/usb/...` or `--gpus` with minimal `--cap-add`**.

```bash
# Safe hardware passthrough WITHOUT using --privileged
docker run -d --device=/dev/ttyUSB0 --cap-drop=ALL my-serial-worker:1.0
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. A security audit flags an Nginx container running as `root` on port `80` with full default capabilities and a writable root filesystem. How do you harden it completely?

**Difficulty:** Advanced | **Answer:** Switch to the official unprivileged image (`nginxinc/nginx-unprivileged:alpine`, which listens on port `8080` as `UID 101`), map host port `-p 80:8080`, drop all capabilities (`--cap-drop=ALL`), enforce `no-new-privileges`, and enable `--read-only` with `--tmpfs` scratch mounts.

- **Technical Explanation:** Standard `nginx:alpine` starts master processes as `UID 0` solely to bind port `80` and write `/var/cache/nginx`. Listening on unprivileged container port `8080` eliminates the need for `UID 0` and even `CAP_NET_BIND_SERVICE`, while host port publishing (`-p 80:8080`) still serves external HTTP traffic on port `80`.
- **Important Interview Points:** Combining non-root `UID`, `--cap-drop=ALL`, `--read-only`, `no-new-privileges`, and `cgroups` limits represents a textbook production-hardened container deployment.

```bash
docker run -d --name hardened-web -p 80:8080 --user 101:101 \
  --read-only --tmpfs /tmp:rw,noexec,nosuid,size=32m \
  --cap-drop=ALL --security-opt=no-new-privileges:true \
  --memory="128m" --pids-limit=64 nginxinc/nginx-unprivileged:1.27-alpine
```

### Q24. On an RHEL Linux host with SELinux enforcing, a container fails with `Permission denied` on a bind-mounted directory even though `chmod 777` is set on the host. Why, and should you use `:z` or `:Z`?

**Difficulty:** Intermediate | **Answer:** Standard Linux DAC permissions (`chmod 777`) are evaluated *before* SELinux Mandatory Access Control (MAC); SELinux blocks the `container_t` process because the host folder lacks the `container_file_t` context label. Use `:Z` if only this single container mounts the folder, or `:z` if multiple containers share it.

- **Technical Explanation:** Inspecting `ls -ldZ /srv/uploads` on the host reveals a default label like `var_t` or `unlabeled_t`, and `/var/log/audit/audit.log` logs an `avc: denied` event. Adding `:Z` instructs Docker to relabel `/srv/uploads` recursively with `container_file_t` plus a private MCS category pair specific to that container instance.
- **Important Interview Points:** Never disable host SELinux (`setenforce 0`) to fix container volume errors—interviewers treat `setenforce 0` as a major red flag when `:z`/`:Z` solves it cleanly.

```bash
# Check host SELinux context before and after mounting with private :Z label
ls -ldZ /srv/uploads
docker run -d -v /srv/uploads:/app/uploads:Z my-upload-svc:1.0
```

### Q25. A developer wants to mount `/var/run/docker.sock` into a monitoring container just to read container metadata. Why do you block this, and what safer alternatives exist?

**Difficulty:** Advanced | **Answer:** Even mounting `/var/run/docker.sock:ro` (read-only) does **not** restrict HTTP `POST` requests over the Unix domain socket! A compromised container can still call `POST /containers/create` on the Docker Engine API to spawn a root host-mounted container. Instead, place a read-only Docker Socket Proxy in front of the socket or run Rootless Docker.

- **Technical Explanation:** Linux filesystem read-only mount flags (`:ro`) prevent deleting or renaming the socket inode, not sending `connect()`/`write()` HTTP API payloads into the Unix socket stream. A dedicated lightweight HTTP reverse proxy container can filter Docker REST API endpoints, allowing `GET /containers/json` while returning `403 Forbidden` on `POST`, `DELETE`, and `/exec`.
- **Important Interview Points:** Remembering that `-v /var/run/docker.sock:/var/run/docker.sock:ro` is **still root-equivalent** is one of the highest-signal senior Docker security interview answers.

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Are Docker containers as secure as Virtual Machines for untrusted multi-tenant workloads?

**Difficulty:** Intermediate | **Answer:** No. Standard Docker containers share a single host Linux kernel, creating a wider syscall attack surface than hardware-virtualized VMs (which isolate each guest OS kernel behind a hypervisor like KVM).

- **Technical Explanation:** A kernel privilege-escalation vulnerability (`dirty pipe`, `dirty cow`) exploited inside a standard container compromises the shared host kernel and every sibling container on that machine. For hostile or untrusted multi-tenant code, organizations pair containers with microVMs or user-space sandboxed kernels (such as `gVisor` `runsc` via `--runtime=runsc`).
- **Important Interview Points:** State clearly: containers excel at *trusted/internal microservice density*, whereas untrusted code execution demands VM boundaries or sandboxed OCI runtimes.

### Q27. If a secret was accidentally committed in an early `RUN` layer and deleted in a later `RUN rm` layer, is the image safe to push?

**Difficulty:** Beginner | **Answer:** **No.** Docker image layers are immutable and additive; `RUN rm secret.key` only writes a whiteout marker in the upper layer while the secret remains intact inside the underlying layer tarball.

- **Technical Explanation:** Anyone who runs `docker save myimage:1.0 -o img.tar` can untar each layer archive and read `secret.key` in seconds. To fix this properly, rotate/revoke the leaked credential immediately and rebuild the image from scratch using BuildKit `--mount=type=secret` or a multi-stage `Dockerfile` where only compiled artifacts are copied into the final stage.
- **Important Interview Points:** Even multi-stage builds only omit secrets from the *final* pushed image—any secret leaked must still be rotated if an intermediate image was ever pushed to a registry.

### Q28. What is your end-to-end production Docker security checklist for an interview?

**Difficulty:** Intermediate | **Answer:** Secure Docker across three phases: **Build** (minimal/distroless pinned images, multi-stage builds, `USER` non-root, BuildKit secrets, `docker scout` CVE scan), **Ship** (immutable `@sha256` digests and image signing), and **Run** (`--cap-drop=ALL`, `no-new-privileges`, `--read-only`, `cgroups` limits, default `seccomp`/MAC, and never exposing `docker.sock` or `--privileged`).

- **Technical Explanation:** Defense-in-depth ensures no single misconfiguration leads to host compromise: if an application RCE occurs, `--read-only` blocks payload persistence, non-root + `--cap-drop=ALL` blocks privilege escalation, `seccomp`/AppArmor blocks kernel exploits, and `--memory`/`--pids-limit` blocks host DoS.
- **Important Interview Points:** Structuring your answer into **Build -> Ship -> Run** demonstrates clear architectural thinking in interviews.

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 12. Resource Management](./12_Docker_Resource_Management.md) | [➡️ Next: 14. Advanced Docker Internals](./14_Advanced_Docker_Internals.md)

</div>

</div>
