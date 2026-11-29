<div align="center">

# 16. Docker Troubleshooting Scenarios — Production Interview Guide

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 15. Cleanup & Disk Management](./15_Cleanup_and_Disk_Management.md) | [➡️ Next: 17. Commands & Dockerfile Reference](./17_Important_Docker_Commands_and_Dockerfile_Reference.md)

</div>

---

<div align="justify">

## 🧭 Master 5-Domain Scenario Classification Index (All 35 Scenarios)

| Domain | Troubleshooting Area | Scenarios Covered (Exact Numbers) | Key Diagnostic Commands |
| :--- | :--- | :--- | :--- |
| **1. Lifecycle & Signals** | Crash loops, immediate exits, `Created` state, Compose startup order, healthchecks, hung apps, exit codes `137`/`143`, `CRLF`/shebangs, zombies, slow `docker stop` | **1, 2, 3, 19, 21, 24, 26, 27, 28, 31** | `docker ps -a`, `docker logs --tail 50`, `docker inspect`, `docker top` |
| **2. Networking & DNS** | Unreachable `Up` apps (`127.0.0.1`), port conflicts, container-to-container connectivity, default `bridge` DNS failure, reaching host DB, Compose `--scale` ports | **4, 5, 12, 18, 32, 34** | `docker port`, `ss -tulpn`, `docker network inspect`, `getent hosts` |
| **3. Builds & Registries** | Failed `pull`/`push`/`login`, broken `docker build`, 1.4 GB bloated images, `arm64` vs `amd64` `exec format error`, leaked layer secrets, `rmi` conflicts, 3.8 GB build context | **6, 7, 17, 22, 23, 25, 29, 30, 33** | `docker buildx imagetools inspect`, `docker history`, `docker system df` |
| **4. Storage & Permissions** | Shadowed/missing volume files, UID & SELinux `Permission denied`, 100% `/var/lib/docker` disk, lost DB data, single-file bind mount inode desync | **10, 11, 16, 20, 35** | `docker inspect -f '{{json .Mounts}}'`, `ls -ldnZ`, `docker system df -v` |
| **5. Daemon, Logs & Resources** | `docker.sock` connection failure, `dockerd` startup crash, memory leaks/OOMKills, CPU throttling, empty `docker logs` | **8, 9, 13, 14, 15** | `systemctl status docker`, `journalctl -u docker`, `docker stats --no-stream` |

---

## 🛠️ Production Docker Troubleshooting Scenarios (1 – 35)

### Scenario 1: Container Is Continuously Restarting (`Restarting (1) 5 seconds ago`)

**Difficulty:** Scenario-Based | **Interview Answer:** A crash loop occurs when the container's `PID 1` process fails on startup (due to a missing environment variable, invalid config, or unreachable dependency) while a restart policy (`--restart=always` or `unless-stopped`) repeatedly relaunches it. You diagnose it via `docker logs` and `docker inspect` before fixing the underlying error.

- **Possible Root Causes:** Missing required `ENV` secret/URL, syntax error in mounted config file, port conflict inside container, or unhandled startup exception.
- **Troubleshooting & Output Cues:** `docker ps` shows `Restarting (1) ...` (where `1` is the exit code). Because `docker exec` fails while a container is restarting, read `docker logs --tail 50 <container>` and check `.State.ExitCode` / `.RestartCount`.
- **Correct Resolution:** Stop the loop (`docker update --restart=no <id>` or `docker stop <id>`), inspect the stack trace or test interactively by overriding `--entrypoint /bin/sh`, fix the config/env, and redeploy.

```bash
docker logs --tail 50 api-svc
docker inspect -f 'ExitCode={{.State.ExitCode}} Restarts={{.RestartCount}} Error={{.State.Error}}' api-svc
```

### Scenario 2: Container Exits Immediately After Startup (`Exited (0)` vs `Exited (1)`)

**Difficulty:** Scenario-Based | **Interview Answer:** A container lives only as long as its foreground `PID 1` process runs. `Exited (0)` means `PID 1` finished cleanly and exited (e.g., running `ubuntu` without an interactive TTY or starting Nginx/Apache as a background daemon), whereas `Exited (1)` indicates an application startup crash.

- **Possible Root Causes:** Backgrounding the server (`service nginx start` instead of `nginx -g "daemon off;"`), running a base OS shell (`docker run -d alpine`) with nothing keeping `stdin` open, or an uncaught error (`Exited (1)`).
- **Troubleshooting & Output Cues:** `docker ps -a` shows `Exited (0) 1 second ago` with empty `docker logs` (daemonized/completed process) or `Exited (1)` with an error message in `docker logs`.
- **Correct Resolution:** Ensure `CMD`/`ENTRYPOINT` keeps the main application strictly in the **foreground** (e.g., `nginx -g "daemon off;"`), or pass `-it` when launching interactive shell containers.

```bash
docker ps -a --filter "name=web"
# Keep Nginx attached to PID 1 foreground instead of daemonizing
docker run -d --name web -p 8080:80 nginx:1.27-alpine nginx -g "daemon off;"
```

### Scenario 3: Container Is Stuck in `Created` State and Never Starts

**Difficulty:** Scenario-Based | **Interview Answer:** `Created` means Docker allocated the container's metadata and `overlay2` `upperdir` filesystem, but `runc` failed before or during container startup—or someone ran `docker create` without `docker start`. Check `.State.Error` via `docker inspect` or attempt `docker start` to surface the exact kernel/daemon error.

- **Possible Root Causes:** Host port already bound at start time, invalid host bind-mount path or missing OCI runtime binary, cgroup allocation failure, or disk exhaustion on `/var/lib/docker`.
- **Troubleshooting & Output Cues:** `docker ps -a` lists `STATUS: Created`; running `docker start <container>` prints the exact `Error response from daemon` (such as `failed to create shim task` or `port is already allocated`).
- **Correct Resolution:** Resolve the conflicting port, mount path, or daemon resource constraint shown in `.State.Error`, remove the broken container (`docker rm`), and recreate it cleanly.

```bash
docker inspect -f '{{.State.Status}}: {{.State.Error}}' stuck-app
docker start stuck-app
```

### Scenario 4: Application Is `Up` in `docker ps`, But Cannot Be Accessed from Host or Browser

**Difficulty:** Scenario-Based | **Interview Answer:** The #1 cause is the application inside the container listening on **`127.0.0.1` (container loopback)** instead of **`0.0.0.0` (all interfaces)**, or forgetting `-p <host>:<container>` when starting the container. Because each container has an isolated network namespace, traffic forwarded by Docker's bridge (`eth0`) cannot reach `127.0.0.1` inside the container!

- **Possible Root Causes:** Dev servers (`Flask`, `Vite`, `Express`, `FastAPI`) defaulting to `127.0.0.1`, missing `-p` port publish flag, `EXPOSE` mistaken for `-p`, or wrong container target port mapped (`-p 8080:80` when app listens on `3000`).
- **Troubleshooting & Output Cues:** `docker ps` `PORTS` shows `8080/tcp` (exposed only, no `0.0.0.0:8080->`) or `curl localhost:8080` fails with `Connection reset by peer` while `docker exec app netstat -tlpn` shows `127.0.0.1:3000`.
- **Correct Resolution:** Bind the application inside the container to `0.0.0.0` (e.g., `uvicorn app:main --host 0.0.0.0 --port 3000`) and publish the exact matching port with `-p 8080:3000`.

```bash
docker port web-api
# Verify inside container whether socket listens on 127.0.0.1 (broken) vs 0.0.0.0 (working)
docker exec web-api ss -tlpn
```

### Scenario 5: `Bind for 0.0.0.0:8080 failed: port is already allocated`

**Difficulty:** Scenario-Based | **Interview Answer:** Another Linux host process (such as host Nginx/Apache) or another running Docker container (`docker-proxy`) is already listening on TCP port `8080` on the host OS. Identify the conflicting owner with `ss -tulpn` and `docker ps`, then either stop the conflicting service or publish a different host port.

- **Possible Root Causes:** Duplicate container still running from an earlier test, host-installed service occupying port `8080`, or binding `0.0.0.0:8080` twice across two Compose projects.
- **Troubleshooting & Output Cues:** `sudo ss -tulpn | grep :8080` reveals either `docker-proxy` (pointing to an existing container visible in `docker ps --filter "publish=8080"`) or a native host daemon PID.
- **Correct Resolution:** Stop/remove the old container (`docker stop <old>`) or map an available host port (`-p 8081:8080`) without changing the internal container port.

```bash
docker ps --filter "publish=8080"
sudo ss -tulpn | grep ':8080 '
```

### Scenario 6: `docker pull` Fails (`manifest unknown`, `429 Too Many Requests`, Auth, or DNS)

**Difficulty:** Scenario-Based | **Interview Answer:** `docker pull` failures fall into four clear buckets: non-existent tag/typo (`manifest for ... not found`), anonymous Docker Hub pull rate limits (`toomanyrequests: 429`), expired/missing registry credentials (`unauthorized`), or broken host/daemon DNS resolution (`dial tcp: lookup registry-1.docker.io: no such host`).

- **Possible Root Causes:** Typo in image tag (e.g., `python:3.12-alpin`), shared NAT IP hitting Docker Hub's 100 pulls / 6h anonymous limit, missing `docker login`, or stale `/etc/resolv.conf` on the Linux host.
- **Troubleshooting & Output Cues:** Read the exact stderr code: `manifest unknown` = bad tag/arch; `toomanyrequests` = rate limit; `unauthorized: authentication required` = auth; `i/o timeout` / `no such host` = network/DNS.
- **Correct Resolution:** Verify exact tags via `docker buildx imagetools inspect`, authenticate via `docker login` (or configure `"registry-mirrors"` in `/etc/docker/daemon.json`), and fix `"dns"` in `daemon.json` if host DNS fails.

```bash
# Authenticate to lift anonymous pull rate limits and verify remote tag manifest
docker login
docker buildx imagetools inspect nginx:1.27-alpine
```

### Scenario 7: `docker build` Fails (`COPY failed: file not found`, Stale `apt` Cache, or Broken `RUN`)

**Difficulty:** Scenario-Based | **Interview Answer:** `COPY failed: file not found in build context` happens either when the file matches a rule inside `.dockerignore` or when the path lies outside the build context directory (`../config`). Meanwhile, `404 Not Found` during `RUN apt-get install` occurs when `RUN apt-get update` was cached in an earlier separate layer!

- **Possible Root Causes:** Overly broad `.dockerignore` (`*` or `config/`), passing wrong build context path at the end of `docker build`, or splitting `RUN apt-get update` and `RUN apt-get install` into two `Dockerfile` lines.
- **Troubleshooting & Output Cues:** BuildKit outputs `ERROR: failed to compute cache key: "/app.jar": not found` (context/`.dockerignore` issue) or `Unable to fetch some archives, maybe run apt-get update` (stale cached index).
- **Correct Resolution:** Check `.dockerignore`, run `docker build` from the repository root context, always chain `RUN apt-get update && apt-get install -y ... && rm -rf /var/lib/apt/lists/*` in a **single `RUN` layer**, or force a fresh build with `--no-cache`.

```dockerfile
# Always combine update + install + cleanup in ONE atomic RUN instruction
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
```

### Scenario 8: `Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?`

**Difficulty:** Scenario-Based | **Interview Answer:** `Cannot connect to the Docker daemon` means `dockerd` is not running or `DOCKER_HOST` / `docker context` points to an unreachable socket (whereas `permission denied` on `docker.sock` means your user lacks `docker` group membership). Verify daemon status via `systemctl status docker` and check active CLI contexts via `docker context ls`.

- **Possible Root Causes:** `docker.service` / `docker.socket` stopped or crashed, `DOCKER_HOST` environment variable or active `docker context` pointing to an unreachable socket, or user not added to the `docker` group (`permission denied` variant).
- **Troubleshooting & Output Cues:** `systemctl is-active docker` returns `inactive` or `failed`; `ls -l /var/run/docker.sock` shows missing socket or `srw-rw---- 1 root docker`.
- **Correct Resolution:** Start the daemon (`sudo systemctl enable --now docker`), reset stale contexts (`docker context use default` / `unset DOCKER_HOST`), and if seeing socket permission denial, run `sudo usermod -aG docker $USER && newgrp docker`.

```bash
sudo systemctl status docker --no-pager
docker context ls
```

### Scenario 9: Docker Daemon (`dockerd`) Fails to Start (`systemctl status docker` Shows `failed`)

**Difficulty:** Scenario-Based | **Interview Answer:** When `dockerd` refuses to start on Linux, the top three causes are a JSON syntax error or duplicate flag conflict in `/etc/docker/daemon.json`, 100% disk/inode exhaustion on `/var/lib/docker`, or an incompatible storage driver/firewall backend. Inspect `journalctl -xeu docker.service` to read `dockerd`'s exact fatal startup message.

- **Possible Root Causes:** Trailing comma in `/etc/docker/daemon.json`, setting `"hosts": [...]` in `daemon.json` while `systemd` passes `-H fd://` on `ExecStart`, or zero free bytes on `/var/lib/docker`.
- **Troubleshooting & Output Cues:** `sudo journalctl -u docker.service -n 50 --no-pager` prints `unable to configure the Docker daemon with file /etc/docker/daemon.json` or `no space left on device`. You can also test `sudo dockerd --validate` before restarting!
- **Correct Resolution:** Validate syntax with `jq . /etc/docker/daemon.json` and `sudo dockerd --validate`, free disk space if `df -h /var/lib/docker` is 100%, and run `sudo systemctl restart docker`.

```bash
sudo journalctl -u docker.service -n 40 --no-pager
sudo dockerd --validate --config-file=/etc/docker/daemon.json
```

### Scenario 10: Container Cannot See Expected Files or Mounting a Volume Hides Image Files

**Difficulty:** Scenario-Based | **Interview Answer:** Mounting a **host bind mount** (`-v /host/empty:/app`) onto a non-empty container directory (`/app`) completely **shadows/obscures** all files baked into `/app` during `docker build`! Conversely, writing to the wrong path inside the container (e.g., `/data` vs `/var/lib/data`) leaves mounts appearing empty.

- **Possible Root Causes:** Bind-mounting an empty host directory over `/app` (hiding `node_modules` or `dist/` built into the image), typo in target mount path, or relative path confusion.
- **Troubleshooting & Output Cues:** `docker inspect -f '{{json .Mounts}}' <container>` reveals exact `Source` and `Destination` paths; `docker exec <container> ls -la /app` shows an empty folder matching the empty host directory.
- **Correct Resolution:** Mount host bind mounts only onto dedicated data/config subdirectories (`/app/config`), use a **named Docker volume** (which automatically populates preexisting image files when newly created!), or mask subpaths like `-v /app/node_modules`.

```bash
# Inspect active container mounts and exact host Source -> container Destination mapping
docker inspect -f '{{range .Mounts}}{{.Type}}: {{.Source}} -> {{.Destination}}{{"\n"}}{{end}}' my-app
```

### Scenario 11: Container Fails with `Permission denied` When Writing to a Mounted Volume or Host Directory

**Difficulty:** Scenario-Based | **Interview Answer:** `Permission denied` on mounts happens for two main reasons: (1) a hardened non-root container (`USER 10001` or `postgres` `UID 999`) tries writing to a bind-mounted host directory owned by `root:root` (`0:0`) with `755` permissions, or (2) SELinux on RHEL/Rocky/Fedora blocks access because `:Z` / `:z` volume relabeling was omitted.

- **Possible Root Causes:** UID/GID mismatch between container `USER` and host directory owner (`ls -ldn`), SELinux enforcing `avc: denied` without `:Z`, or accidental `:ro` read-only mount option.
- **Troubleshooting & Output Cues:** Check container UID (`docker exec app id`) against numeric host directory ownership (`ls -ldn /srv/data`) and SELinux context (`ls -ldZ /srv/data`).
- **Correct Resolution:** Align host directory ownership to the container's numeric UID (`sudo chown -R 10001:10001 /srv/data`) and append `:Z` (private) or `:z` (shared) on SELinux-enabled Linux hosts.

```bash
docker run --rm my-app id
sudo chown -R 10001:10001 /srv/app-data
docker run -d -v /srv/app-data:/app/data:Z my-app
```

### Scenario 12: Container Cannot Communicate with Another Container on the Same Host

**Difficulty:** Scenario-Based | **Interview Answer:** Containers on the same host fail to communicate when they sit on **different isolated custom bridge networks**, when the `internal` or ICC (`com.docker.network.bridge.enable_icc=false`) setting disables inter-container traffic, or when host `iptables`/`ufw`/`firewalld` drops packets across `br-*` interfaces.

- **Possible Root Causes:** Container A is on `frontend_net` while Container B is on `backend_net` with no shared network, container connected to `--network none`, or Linux `net.ipv4.ip_forward=0`.
- **Troubleshooting & Output Cues:** `docker inspect -f '{{json .NetworkSettings.Networks}}' <c1> <c2>` shows non-overlapping networks; `sysctl net.ipv4.ip_forward` returns `0` if kernel IP forwarding was disabled.
- **Correct Resolution:** Attach both containers to a shared user-defined bridge network (`docker network connect shared-net <container>`) and verify `sysctl net.ipv4.ip_forward=1`.

```bash
# Connect both containers to a common user-defined bridge network
docker network create backend-net
docker network connect backend-net api-svc
docker network connect backend-net redis-cache
```

### Scenario 13: Container Consumes Excessive Memory (Approaching Host Exhaustion or `OOMKilled`)

**Difficulty:** Scenario-Based | **Interview Answer:** Without `--memory` limits, a single memory-leaking container (or unconfigured JVM/Node.js heap sizing itself to 64 GB host RAM) can exhaust host memory and trigger the Linux kernel OOM killer (`Exit Code 137`). Enforce `--memory` limits and align language runtime heap caps (`JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75.0"`).

- **Possible Root Causes:** Application memory leak, missing `--memory` cgroup cap, unbounded worker processes, or runtime heap exceeding container limits.
- **Troubleshooting & Output Cues:** `docker stats --no-stream` shows `MEM USAGE / LIMIT` climbing continuously; after a crash, `docker inspect -f '{{.State.OOMKilled}}'` returns `true` and `dmesg -T | grep -i oom` logs the kernel kill.
- **Correct Resolution:** Set explicit `--memory="512m" --memory-swap="512m"` constraints, tune runtime heap flags (`--max-old-space-size` for Node, `MaxRAMPercentage` for Java), and profile the memory leak.

```bash
docker stats --no-stream
docker inspect -f 'OOMKilled={{.State.OOMKilled}} ExitCode={{.State.ExitCode}}' java-api
```

### Scenario 14: Container Consumes Excessive CPU (Throttling Latency or Starving Sibling Containers)

**Difficulty:** Scenario-Based | **Interview Answer:** An unconstrained runaway loop, crypto/compression spike, or excessive thread pool inside one container can saturate all host CPU cores; conversely, setting `--cpus` too low on a multi-threaded app causes Linux CFS quota throttling (`nr_throttled`), spiking tail latency even when host CPU sits idle!

- **Possible Root Causes:** Infinite busy-wait loop, spinlocks, too many worker threads (`nproc` reading 32 host cores inside a `0.5` CPU container!), or overly tight `--cpus` quota.
- **Troubleshooting & Output Cues:** `docker stats` shows `CPU %` at `400%+` (consuming 4 full cores) or `docker top <container>` isolates the runaway worker PID; `/sys/fs/cgroup/.../cpu.stat` (`nr_throttled`) proves CFS throttling.
- **Correct Resolution:** Cap noisy containers with `--cpus="2.0"` (or prioritize critical services via `--cpu-shares`), and configure thread counts (`GOMAXPROCS`, `UV_THREADPOOL_SIZE`, Gunicorn workers) to match the container's CPU quota rather than total host cores.

```bash
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"
docker update --cpus="1.5" worker-svc
```

### Scenario 15: `docker logs <container>` Returns Empty Output Even Though the App Is Running

**Difficulty:** Scenario-Based | **Interview Answer:** `docker logs` captures **only** output written to `PID 1`'s **`stdout` and `stderr`** streams (and requires a supported driver like `json-file` or `local`). If an application writes logs directly to internal files (like `/var/log/app/production.log`), buffers stdout in Python (`PYTHONUNBUFFERED` unset), or uses `"log-driver": "none"`/`"syslog"`, `docker logs` appears completely blank!

- **Possible Root Causes:** App logging to a file inside `upperdir` instead of `/dev/stdout`, Python stdout block-buffering when non-interactive, or non-local logging driver configured.
- **Troubleshooting & Output Cues:** `docker inspect -f '{{.HostConfig.LogConfig.Type}}' <container>` checks the log driver; `docker exec <container> ls -lh /var/log/` checks internal log files.
- **Correct Resolution:** Configure the app to log directly to `stdout`/`stderr` (or symlink `/var/log/app.log -> /dev/stdout` like official `nginx` images do), set `ENV PYTHONUNBUFFERED=1` for Python apps, and use `json-file` or `local` log drivers.

```dockerfile
# Prevent silent stdout block buffering in Python containers and route file logs to stdout
ENV PYTHONUNBUFFERED=1
RUN ln -sf /dev/stdout /var/log/myapp/access.log && ln -sf /dev/stderr /var/log/myapp/error.log
```

### Scenario 16: Docker Disk Usage (`/var/lib/docker`) Reaches 95–100% Capacity

**Difficulty:** Scenario-Based | **Interview Answer:** Rapid `/var/lib/docker` exhaustion is typically caused by unrotated `*-json.log` files on noisy containers, accumulated BuildKit caches and old image tags, stopped containers with huge `upperdir` files, or orphaned anonymous volumes. Audit first with `docker system df` and `du`, truncate bloated logs in place, and run targeted `prune` commands.

- **Possible Root Causes:** Missing `max-size` log rotation in `/etc/docker/daemon.json`, hundreds of unpruned build tags, or temp files written inside running containers (`docker ps -s`).
- **Troubleshooting & Output Cues:** `docker system df` breaks down reclaimable bytes across Images, Containers, Volumes, and Build Cache; `sudo du -xh --max-depth=1 /var/lib/docker` exposes huge `containers/` JSON logs.
- **Correct Resolution:** Truncate runaway active logs (`sudo truncate -s 0 /var/lib/docker/containers/*/*-json.log`), run `docker container/image/builder prune` (never blind `--volumes`!), and configure `max-size: "10m"` in `daemon.json`.

```bash
docker system df
sudo find /var/lib/docker/containers/ -name "*-json.log" -size +100M -exec truncate -s 0 {} +
docker system prune --filter "until=24h" -f
```

### Scenario 17: Built Docker Image Size Is 1.4 GB Instead of ~100 MB

**Difficulty:** Scenario-Based | **Interview Answer:** Bloated images happen when compilers, SDKs, `node_modules` devDependencies, and `apt` caches remain in a single-stage `Dockerfile` built on a full OS base (`ubuntu`/`node:22`), or when temporary archives are downloaded in one `RUN` step and deleted in a separate `RUN rm` step! Fix this using **multi-stage builds** + slim/alpine/distroless runtime images.

- **Possible Root Causes:** Single-stage build shipping `gcc`/`maven`/`go` toolchain, missing `.dockerignore` copying `.git` and local build artifacts, or separate `RUN` cleanup layers leaving dead bytes in `lowerdir`.
- **Troubleshooting & Output Cues:** `docker history --human <image>` immediately highlights which exact `COPY` or `RUN` layer added hundreds of megabytes.
- **Correct Resolution:** Compile in `FROM golang:1.23 AS build`, copy **only** the final artifact into `FROM alpine:3.20` or distroless (`COPY --from=build`), chain download+extract+delete in a single `RUN`, and maintain a strict `.dockerignore`.

```bash
# Pinpoint exact Dockerfile instructions inflating image size
docker history --human --no-trunc bloated-app:1.0
```

### Scenario 18: Container Cannot Resolve Another Container by Name (`Temporary failure in name resolution`)

**Difficulty:** Scenario-Based | **Interview Answer:** Docker's **default `bridge` network (`docker0`) does NOT support automatic DNS service discovery** by container name! Only **user-defined bridge networks** (`docker network create ...` or networks created automatically by `docker compose`) run Docker's embedded DNS server at `127.0.0.11`.

- **Possible Root Causes:** Launching standalone containers via `docker run` without `--network <custom-net>` (landing them on default `bridge`), typo in container/network alias name, or connecting across two separate Compose networks.
- **Troubleshooting & Output Cues:** `docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}' api` outputs `bridge`; `docker exec api cat /etc/resolv.conf` shows host DNS instead of `nameserver 127.0.0.11`.
- **Correct Resolution:** Create a user-defined bridge network (`docker network create app-net`) and attach both containers (`--network app-net`) so `127.0.0.11` resolves container names automatically.

```bash
docker network create app-net
docker run -d --name db --network app-net postgres:16-alpine
docker run -d --name api --network app-net my-api:1.0  # Resolves "db" via 127.0.0.11!
```

### Scenario 19: Docker Compose Backend Crashes at Startup Because Database Isn't Ready Yet

**Difficulty:** Scenario-Based | **Interview Answer:** Plain `depends_on: [db]` in `compose.yaml` only waits until the `db` container **process starts** (`Up`), **not** until PostgreSQL/MySQL finishes initializing storage and accepting TCP connections! Combine a `healthcheck` (`pg_isready`) on the `db` service with `depends_on: db: condition: service_healthy` (plus retry/backoff in app code).

- **Possible Root Causes:** Assuming plain `depends_on` waits for port readiness; PostgreSQL first-boot schema initialization taking 5–10 seconds while the Node/Go API tries connecting in 200ms.
- **Troubleshooting & Output Cues:** `docker compose logs api` shows `ECONNREFUSED 172.18.0.2:5432` right as `db` logs `database system is starting up`.
- **Correct Resolution:** Define a `healthcheck` on `db` using `pg_isready -U postgres` and gate `api` startup with `condition: service_healthy` in `compose.yaml`.

```yaml
services:
  db:
    image: postgres:16-alpine
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 5
  api:
    image: my-api:1.0
    depends_on:
      db:
        condition: service_healthy
```

### Scenario 20: Database Data Disappears Every Time the Container Is Removed and Recreated

**Difficulty:** Scenario-Based | **Interview Answer:** Either no persistent volume was mounted to the database's exact internal data directory (e.g., `/var/lib/postgresql/data` or `/var/lib/mysql`), or someone ran `docker compose down -v` / `docker rm -v` on an anonymous volume! Always bind a **named volume** to the exact database data path verified in image docs.

- **Possible Root Causes:** Typo in container mount path (e.g., mounting `-v pgdata:/var/lib/postgres` instead of `/var/lib/postgresql/data`, or Postgres 18+ `/var/lib/postgresql`), relying on auto-created anonymous volumes without naming them, or running `docker compose down -v`.
- **Troubleshooting & Output Cues:** `docker inspect -f '{{json .Mounts}}' db` shows either an unnamed 64-char hash volume changing on every `docker run`, or a path mismatch against `PGDATA`.
- **Correct Resolution:** Mount an explicit **named volume** (`-v pgdata:/var/lib/postgresql/data`) and stop Compose stacks with `docker compose down` (**never** `-v` unless intentionally wiping dev data).

```bash
# Persist PostgreSQL state cleanly across container deletions using a named volume
docker run -d --name pg-db -e POSTGRES_PASSWORD_FILE=/run/secrets/pw \
  -v pgdata:/var/lib/postgresql/data postgres:16-alpine
```

### Scenario 21: `HEALTHCHECK` Reports `(unhealthy)` Even Though the Application Works Fine

**Difficulty:** Scenario-Based | **Interview Answer:** The #1 real-world cause is a `HEALTHCHECK` command invoking **`curl` or `wget` inside a minimal/slim/distroless image where `curl` is not installed** (`exit code 127: curl: not found`), or probing the wrong port/path/redirect (`301`/`401` failing `curl -f`)! Inspect `.State.Health` to read the exact failing probe output.

- **Possible Root Causes:** Missing `curl`/`wget` binary inside `debian-slim`, `alpine`, or `node:slim`; app listening on IPv4 `127.0.0.1` while `localhost` resolves to IPv6 `[::1]` inside `alpine` `wget`; or slow Java startup without `--start-period`.
- **Troubleshooting & Output Cues:** `docker inspect --format '{{json .State.Health}}' <container>` displays the last 5 healthcheck exit codes and exact `Output` (`sh: curl: not found` or `Connection refused`).
- **Correct Resolution:** Inspect `.State.Health`, use `127.0.0.1` instead of `localhost` to avoid IPv6 resolution mismatches, install `wget`/`curl` or use a native runtime probe (`node -e "fetch(...)"`), and set `--start-period=30s`.

```bash
# Read the exact stdout/stderr and exit code of failed HEALTHCHECK runs!
docker inspect --format '{{json .State.Health}}' web-api
```

### Scenario 22: `docker login` Authentication to Docker Hub or a Private Registry Fails

**Difficulty:** Scenario-Based | **Interview Answer:** `docker login` failures usually stem from using an account password when 2FA requires a **Personal Access Token (PAT)**, omitting the explicit registry hostname (`docker login registry.example.com`), host system clock skew invalidating TLS/OAuth tokens, or a corrupted credential helper in `~/.docker/config.json`.

- **Possible Root Causes:** Typing password instead of PAT, expired token, corporate proxy MITM untrusted CA certificate (`x509: certificate signed by unknown authority`), or broken `credsStore` (`desktop.exe` / `pass` left in `~/.docker/config.json`).
- **Troubleshooting & Output Cues:** `Error saving credentials` points to a broken `credsStore` in `~/.docker/config.json`; `401 Unauthorized` points to bad PAT/username; `x509` points to missing `/etc/docker/certs.d/<registry>/ca.crt`.
- **Correct Resolution:** Pass tokens securely via `--password-stdin` (`cat token.txt | docker login -u myuser --password-stdin registry.example.com`), verify `timedatectl` NTP sync, and place private registry CA certs in `/etc/docker/certs.d/<host>/ca.crt`.

```bash
# Safe non-interactive CLI login without leaking credentials in bash_history
cat ./pat_token.txt | docker login registry.example.com -u buildbot --password-stdin
```

### Scenario 23: `docker push` Fails with `denied: requested access to the resource is denied`

**Difficulty:** Scenario-Based | **Interview Answer:** Even after a successful `docker login`, `docker push` fails with `requested access to the resource is denied` almost always because the image was **not tagged with your exact registry namespace/username** (e.g., `docker push myapp:1.0` tries pushing to Docker Official Images `library/myapp`, which nobody owns!), or your PAT has `Read-Only` scope.

- **Possible Root Causes:** Missing `<username>/` or `<registry>/<project>/` prefix on `docker tag`, expired login session for that specific registry hostname, or token lacking `Read & Write` push permissions.
- **Troubleshooting & Output Cues:** `The push refers to repository [docker.io/library/myapp]` immediately reveals the missing `<username>/` prefix!
- **Correct Resolution:** Retag the image with the full target repository namespace (`docker tag myapp:1.0 myorg/myapp:1.0`) and verify the token has write/push privileges.

```bash
# Tag local image with exact registry + namespace before pushing
docker tag myapp:1.0 registry.example.com/backend/myapp:1.0
docker push registry.example.com/backend/myapp:1.0
```

### Scenario 24: Container Shows `Up` in `docker ps`, Yet the Application Inside Is Hung / Unresponsive

**Difficulty:** Scenario-Based | **Interview Answer:** `docker ps` showing `Up` only proves that `PID 1` still exists in the kernel process table—**not** that the application event loop or thread pool is responsive! Deadlocks, exhausted DB connection pools, full disk I/O stalls, or `cgroups` memory-swap thrashing cause hung `Up` containers without a `HEALTHCHECK`.

- **Possible Root Causes:** Application deadlock, exhausted connection pool blocking all worker threads without timeouts, `100%` memory limit causing swap thrashing, or no `HEALTHCHECK` configured to detect liveness failure.
- **Troubleshooting & Output Cues:** Check `docker stats --no-stream` (`0.00%` CPU = deadlocked/waiting on network timeout; `100%` CPU = infinite loop), inspect `docker logs --since 10m`, and run `docker top <id>` or `docker exec <id> ps aux`.
- **Correct Resolution:** Capture diagnostic thread dumps (`kill -SIGQUIT 1` for JVM/Go) before restarting (`docker restart <id>`), configure outbound DB/HTTP request timeouts, and add an HTTP `HEALTHCHECK` endpoint.

```bash
docker stats --no-stream hung-api
docker top hung-api
docker logs --since 5m hung-api
```

### Scenario 25: Image Built on Apple Silicon (`arm64`) Fails on Linux `x86_64` Server with `exec format error`

**Difficulty:** Scenario-Based | **Interview Answer:** `exec user process caused: exec format error` means the Linux `x86_64` (`amd64`) kernel tried executing an `arm64` (`aarch64`) binary compiled on an Apple Silicon (M1/M2/M3/M4) laptop! Build images targeting `--platform linux/amd64` (or push a multi-arch `linux/amd64,linux/arm64` manifest list via `docker buildx`).

- **Possible Root Causes:** Running plain `docker build` on an `arm64` Mac (which defaults to building `linux/arm64` layers) and deploying that single-arch tag to an `amd64` Linux server, or an entrypoint script missing its `#!/bin/sh` shebang header!
- **Troubleshooting & Output Cues:** `docker inspect -f '{{.Architecture}}' <image>` returns `arm64` while `uname -m` on the Linux server returns `x86_64`.
- **Correct Resolution:** Build and push a multi-platform image (`docker buildx build --platform linux/amd64,linux/arm64 --push ...`) so both `arm64` laptops and `amd64` servers pull native binaries transparently.

```bash
# Verify image CPU architecture vs Linux host CPU architecture
docker image inspect -f '{{.Os}}/{{.Architecture}}' myorg/api:1.0
uname -m
docker buildx build --platform linux/amd64,linux/arm64 -t myorg/api:1.0 --push .
```

### Scenario 26: Distinguishing `Exit Code 137` vs `Exit Code 143` After Unexpected Container Termination

**Difficulty:** Scenario-Based | **Interview Answer:** On Linux, exit codes above `128` follow $128 + \text{signal number}$: **`143` ($128 + 15$)** means the process received `SIGTERM` (`15`) and shut down gracefully, whereas **`137` ($128 + 9$)** means it was forcefully killed by `SIGKILL` (`9`)—either by the Linux kernel **OOM killer** OR because `docker stop` timed out after 10 seconds!

- **Possible Root Causes:** `137` with `OOMKilled=true` = container exceeded `--memory` or host RAM; `137` with `OOMKilled=false` = `docker stop` waited 10s after `SIGTERM` and issued `SIGKILL`; `143` = normal graceful shutdown.
- **Troubleshooting & Output Cues:** Always check `docker inspect -f 'Exit={{.State.ExitCode}} OOM={{.State.OOMKilled}}' <id>`—never assume `137` is 100% OOM without checking `OOMKilled`!
- **Correct Resolution:** If `OOMKilled=true`, fix the leak or raise `--memory`; if `OOMKilled=false` with `Exit 137`, fix `PID 1` signal handling (JSON exec form `CMD`) or extend `--stop-timeout 30`.

```bash
# Definitively separate Kernel OOMKill from docker stop SIGKILL timeout
docker inspect -f 'ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}}' worker-1
```

### Scenario 27: `exec ./entrypoint.sh: no such file or directory` Even Though `entrypoint.sh` Clearly Exists

**Difficulty:** Scenario-Based | **Interview Answer:** When Linux `execve` says `no such file or directory` for a script that visibly exists in `ls -la`, it means **the interpreter path on line 1 (`#!`) does not exist**—either because Windows Git saved `CRLF` (`\r\n`) line endings (turning `#!/bin/sh` into `#!/bin/sh\r`!) OR because the script specifies `#!/bin/bash` inside an `alpine` image that only has `/bin/sh`!

- **Possible Root Causes:** Building on Windows or cloning with `core.autocrlf=true` injecting `\r` carriage returns, or `#!/bin/bash` inside `alpine` / `slim` images lacking `bash`.
- **Troubleshooting & Output Cues:** `docker run --rm --entrypoint head my-img -n 1 /app/entrypoint.sh | cat -A` reveals `#!/bin/sh^M$` (`^M` = `\r`) or `#!/bin/bash`.
- **Correct Resolution:** Enforce `LF` line endings via `.gitattributes` (`*.sh text eol=lf`) or strip `\r` in the `Dockerfile` (`sed -i 's/\r$//' entrypoint.sh`), and use POSIX `#!/bin/sh` (or install `apk add --no-cache bash`).

```dockerfile
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && chmod +x /usr/local/bin/entrypoint.sh
ENTRYPOINT ["entrypoint.sh"]
```

### Scenario 28: Hundreds of `<defunct>` Zombie Processes Accumulate Inside a Long-Running Container

**Difficulty:** Scenario-Based | **Interview Answer:** On Linux, `PID 1` is responsible for calling `wait()` to reap exited orphaned child processes. Unlike `systemd` on a host OS, ordinary apps (`node`, `python`, `java`, shell scripts) running as container `PID 1` rarely reap unknown grandchildren—causing dead `<defunct>` zombie entries to pile up until `--pids-limit` or the kernel PID table is exhausted!

- **Possible Root Causes:** Container `PID 1` spawning subprocesses (cron helpers, PDF renderers, shell commands) that fork and exit without `PID 1` reaping their exit status.
- **Troubleshooting & Output Cues:** `docker top <container>` or `docker exec <container> ps aux` shows dozens of rows in `Z` / `Z+` state (`[sh] <defunct>`).
- **Correct Resolution:** Pass **`--init`** on `docker run` (or `init: true` in `compose.yaml`), which injects Docker's tiny `tini` binary as `PID 1` to forward signals cleanly and reap all zombie child processes automatically.

```bash
# Inject tini as PID 1 to reap zombie processes and forward signals properly
docker run -d --init --pids-limit=256 my-worker:1.0
```

### Scenario 29: Sensitive API Key Deleted in a Later `RUN rm secret.key` Layer Is Still Recoverable

**Difficulty:** Scenario-Based | **Interview Answer:** Docker image layers are immutable: `COPY secret.key .` followed by `RUN rm secret.key` only writes an `overlay2` whiteout marker in the upper layer while the plaintext `secret.key` stays permanently inside the lower layer's `.tar` archive! Rotate the compromised secret immediately and rebuild using BuildKit `--mount=type=secret`.

- **Possible Root Causes:** Copying `.env`, SSH private keys, or `.npmrc` in an early `Dockerfile` step and trying to delete them in a subsequent `RUN` instruction.
- **Troubleshooting & Output Cues:** `docker history` shows the `COPY` layer size intact, and `docker save img:1.0 | tar -tv` lists the underlying layer archives containing the secret file.
- **Correct Resolution:** Immediately **revoke/rotate** the exposed credential, delete the poisoned image tags from the registry, add `.env`/`*.key` to `.dockerignore`, and inject build secrets strictly via `RUN --mount=type=secret,id=...`.

```dockerfile
# syntax=docker/dockerfile:1
RUN --mount=type=secret,id=npmrc,target=/root/.npmrc npm ci --omit=dev
```

### Scenario 30: `docker rmi` Fails with `conflict: unable to delete ... image is being used by stopped container`

**Difficulty:** Scenario-Based | **Interview Answer:** Even a stopped (`Exited` or `Created`) container holds a read-only `lowerdir` mount reference to its parent image layers so it could theoretically be restarted with `docker start`. Remove the stopped container(s) referencing that image first, then delete the image—avoiding blind `docker rmi -f` which merely untags the image!

- **Possible Root Causes:** Exited test containers created without `--rm` still pointing to the image ID, or child tags sharing the same layers.
- **Troubleshooting & Output Cues:** `docker ps -a --filter ancestor=<image>` lists the exact stopped container IDs locking that image.
- **Correct Resolution:** Remove the referencing stopped containers (`docker rm $(docker ps -aq --filter ancestor=<image>)`), then run `docker rmi <image>`.

```bash
# Find and remove stopped containers locking an image before running docker rmi
docker ps -a --filter "ancestor=myapp:1.0"
docker rm $(docker ps -aq --filter "ancestor=myapp:1.0" --filter "status=exited")
docker rmi myapp:1.0
```

### Scenario 31: `docker stop` Always Hangs for Exactly 10 Seconds Before Forcefully Killing the Container

**Difficulty:** Scenario-Based | **Interview Answer:** A 10-second `docker stop` hang means `PID 1` ignored `SIGTERM`, forcing Docker to wait out the default 10-second grace timeout and send `SIGKILL` (`Exit 137`). Almost always, the `Dockerfile` used **shell form** (`CMD node server.js`), which wraps the app inside `/bin/sh -c` as `PID 1`—and `/bin/sh` does **not** forward `SIGTERM` to child processes!

- **Possible Root Causes:** Shell-form `CMD` or `ENTRYPOINT` (`CMD python app.py`), or a wrapper `entrypoint.sh` calling `node server.js` without **`exec`** (`exec node server.js`).
- **Troubleshooting & Output Cues:** `docker top <container>` shows `/bin/sh -c node server.js` as `PID 1` instead of `node server.js` directly!
- **Correct Resolution:** Always write `CMD`/`ENTRYPOINT` in **JSON exec form** (`CMD ["node", "server.js"]`) and use `exec "$@"` on the final line of any shell entrypoint script so the app replaces the shell as true `PID 1`.

```dockerfile
# JSON exec form ensures the application itself runs as PID 1 and receives SIGTERM directly
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "server.js"]
# Inside entrypoint.sh final line: exec "$@"
```

### Scenario 32: Container Cannot Connect to PostgreSQL/Redis Running Natively on the Docker Host (`localhost` Trap)

**Difficulty:** Scenario-Based | **Interview Answer:** Inside a bridge-networked container, `localhost` (`127.0.0.1`) refers to **the container's own isolated network loopback**, not the Linux host machine! On Linux Docker Engine, pass **`--add-host=host.docker.internal:host-gateway`**, ensure the host DB listens on `docker0` / `0.0.0.0` (not just host `127.0.0.1`), and allow the `docker0` subnet in `pg_hba.conf` / `ufw`.

- **Possible Root Causes:** Connecting to `localhost:5432` from inside the container, forgetting `--add-host=host.docker.internal:host-gateway` on Linux (unlike Docker Desktop, Linux Engine doesn't inject `host.docker.internal` automatically!), or host Postgres listening strictly on `127.0.0.1`.
- **Troubleshooting & Output Cues:** `Connection refused` on `127.0.0.1:5432` (hitting empty container loopback) or `no such host` on `host.docker.internal` when `--add-host` is omitted on Linux.
- **Correct Resolution:** Add `--add-host=host.docker.internal:host-gateway` (or `extra_hosts: ["host.docker.internal:host-gateway"]` in Compose), point `DB_HOST=host.docker.internal`, and verify host firewall/listen bindings.

```bash
# Map host.docker.internal cleanly on native Linux Docker Engine
docker run -d --add-host=host.docker.internal:host-gateway \
  -e DB_HOST=host.docker.internal my-api:1.0
```

### Scenario 33: `docker build` Hangs for Minutes on `Sending build context to Docker daemon 3.8GB`

**Difficulty:** Scenario-Based | **Interview Answer:** Before executing `Dockerfile` instructions, the build client tars/indexes the build context directory passed to `docker build .`. Without a `.dockerignore` file—or if someone mistakenly runs `docker build -f app/Dockerfile ~` from their home or root folder—gigabytes of `.git`, `node_modules`, `venv`, or local database volumes get streamed to the builder!

- **Possible Root Causes:** Missing `.dockerignore` file, local `node_modules`/`dist`/`.git`/`data/` sitting inside the project root, or running `docker build /` / `~` as the build context path.
- **Troubleshooting & Output Cues:** Build logs stall on transferring gigabytes of build context even when the `Dockerfile` only copies a 5 KB script.
- **Correct Resolution:** Create a strict `.dockerignore` at the build context root excluding `.git`, `node_modules`, `.venv`, `*.log`, and local data folders, and scope the build context strictly to the project directory.

```text
# .dockerignore — drastically shrinks build context and prevents secret leaks
.git
node_modules
.venv
dist
*.log
.env*
```

### Scenario 34: Scaling a Service with `docker compose up -d --scale api=3` Fails with `port is already allocated`

**Difficulty:** Scenario-Based | **Interview Answer:** Three container replicas on the same Linux host **cannot all bind to the exact same static host port** (e.g., `ports: ["8080:8080"]`)—Replica 1 grabs host port `8080`, and Replicas 2 and 3 fail immediately! Either publish an ephemeral host port range (`"8080-8082:8080"` or `"8080"` without a host port) or remove host `ports:` on `api` and place an Nginx/Caddy reverse-proxy container in front.

- **Possible Root Causes:** Hardcoding static `"<host_port>:<container_port>"` on a service intended to scale horizontally on one host.
- **Troubleshooting & Output Cues:** `docker compose up -d --scale api=3` starts `api-1` cleanly and throws `Bind for 0.0.0.0:8080 failed: port is already allocated` on `api-2` and `api-3`.
- **Correct Resolution:** Remove `ports:` from `api` (keeping it internal on the Compose bridge network) and let a reverse proxy container publish `80:80` while load-balancing across Docker's internal DNS round-robin for `http://api:8080`.

```yaml
services:
  proxy:
    image: nginx:1.27-alpine
    ports: ["80:80"]        # Single entry port on host; proxies to http://api:8080
  api:
    image: my-api:1.0       # No static host port -> scales cleanly to --scale api=3!
```

### Scenario 35: Editing a Single-File Bind Mount (`-v ./nginx.conf:/etc/nginx/nginx.conf`) on the Host Doesn't Update Inside the Container

**Difficulty:** Scenario-Based | **Interview Answer:** Linux single-file bind mounts track the file's **exact filesystem inode**, not its filename! Text editors like `vim`, `nano` (atomic save), or `sed -i` write changes to a temporary file and `rename()` it over `./nginx.conf`—assigning a **brand-new inode** on the host while the running container stays mounted to the stale deleted inode!

- **Possible Root Causes:** Bind-mounting an individual file (`-v /host/app.conf:/etc/app/app.conf`) instead of its parent directory, then editing the host file with `vim` or `sed -i`.
- **Troubleshooting & Output Cues:** `ls -i ./nginx.conf` on the host shows a different inode number than `docker exec web ls -i /etc/nginx/nginx.conf` (`Device or resource busy` also occurs if the container itself tries `sed -i` on a single-file mount!).
- **Correct Resolution:** **Bind-mount the parent configuration directory** (`-v ./conf.d:/etc/nginx/conf.d:ro`) instead of a single file so atomic file saves and `nginx -s reload` pick up new inodes immediately without restarting the container!

```bash
# Mount the parent config directory (not a single file!) so atomic edits sync cleanly
docker run -d --name web -v ./conf.d:/etc/nginx/conf.d:ro nginx:1.27-alpine
docker exec web nginx -s reload
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 15. Cleanup & Disk Management](./15_Cleanup_and_Disk_Management.md) | [➡️ Next: 17. Commands & Dockerfile Reference](./17_Important_Docker_Commands_and_Dockerfile_Reference.md)

</div>

</div>
