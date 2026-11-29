<div align="center">

# 17. Important Docker Commands, Dockerfile & Compose Reference

**Docker Interview Preparation System • Classified Syntax, Flags & Instructions**

[🏠 Master Index](./README.md) | [⬅️ Prev: 16. Troubleshooting Scenarios](./16_Docker_Troubleshooting_Scenarios.md) | [➡️ Next: 18. Quick Revision & Difficulty Index](./18_Quick_Revision_Difficulty_Index_and_Mistakes.md)

</div>

---

<div align="justify">

## 📋 Reference Classification Overview

This cheat sheet organizes **all essential modern Docker CLI commands, `docker run` flags, all 17 `Dockerfile` instructions, and `docker compose` V2 commands** (plus deprecated syntax replacements) into 10 quick-lookup tables.

| # | Reference Group | Included Items |
|:---:|:---|:---|
| **1** | **Daemon, System & Context CLI** | `systemctl`, `journalctl`, `docker version`, `docker info`, `docker context`, `docker events` |
| **2** | **Image Lifecycle & Registry CLI** | `docker image ls`, `pull`, `push`, `build`, `tag`, `rmi`, `inspect`, `history`, `save`, `load`, `login` |
| **3** | **Container Lifecycle & Inspection CLI** | `docker run`, `create`, `start`, `stop`, `restart`, `pause`, `kill`, `rm`, `ps`, `logs`, `exec`, `stats`, `cp` |
| **4** | **`docker run` Master Options** | `-d`, `-it`, `-p`, `-P`, `--name`, `--rm`, `-e`, `--env-file`, `-v`, `--mount`, `--network`, `--restart`, `--memory`, `--cpus`, `--user`, `--read-only` |
| **5** | **All 17 `Dockerfile` Instructions** | `FROM`, `RUN`, `CMD`, `ENTRYPOINT`, `COPY`, `ADD`, `WORKDIR`, `ENV`, `ARG`, `EXPOSE`, `USER`, `VOLUME`, `LABEL`, `SHELL`, `HEALTHCHECK`, `STOPSIGNAL`, `ONBUILD` |
| **6** | **Volumes & Networks CLI** | `docker volume create\|ls\|inspect\|rm\|prune`, `docker network ls\|create\|inspect\|connect\|disconnect\|rm\|prune` |
| **7** | **Docker Compose V2 CLI** | `docker compose up`, `down`, `ps`, `logs`, `exec`, `run`, `build`, `pull`, `restart`, `stop`, `start`, `config`, `rm` |
| **8** | **Disk Usage & Cleanup (`prune`) CLI** | `docker system df`, `system prune`, `container prune`, `image prune`, `volume prune`, `builder prune` |
| **9** | **Modern vs. Deprecated Docker Syntax** | Legacy commands/flags interviewers test vs. current best-practice replacements |

---

## 1. Daemon, System & Context Management

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **`systemctl ... docker`** | `sudo systemctl start\|stop\|restart\|enable\|status docker` | Manages the `dockerd` systemd service unit on Linux hosts. |
| **`journalctl -u docker`** | `sudo journalctl -u docker -xe --no-pager` | Inspects `dockerd` startup errors, storage driver failures, and malformed `daemon.json` logs. |
| **[`docker version`](https://docs.docker.com/reference/cli/docker/version/)** | `docker version` | Prints **both** Docker Client and Docker Engine (Daemon) versions, Go runtime, and API versions. |
| **[`docker info`](https://docs.docker.com/reference/cli/docker/info/)** | `docker info` | Displays host-wide daemon details: container/image counts, storage driver (`overlay2`), cgroup version, logging driver, and CPUs/RAM. |
| **[`docker context`](https://docs.docker.com/reference/cli/docker/context/)** | `docker context ls`, `docker context use <name>` | Switches the CLI target endpoint cleanly between local `/var/run/docker.sock`, Docker Desktop, and remote SSH daemons. |
| **[`docker events`](https://docs.docker.com/reference/cli/docker/system/events/)** | `docker events --filter 'type=container'` | Streams real-time daemon lifecycle events (`create`, `start`, `die`, `oom`, `health_status`). |

---

## 2. Image & Registry Management

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`docker image ls`](https://docs.docker.com/reference/cli/docker/image/ls/)** | `docker image ls -a`, `docker images --digests` | Lists local images (`--digests` reveals immutable `@sha256:...` manifest digests). |
| **[`docker build`](https://docs.docker.com/reference/cli/docker/image/build/)** | `docker build -t app:1.0 -f Dockerfile .` | Builds an image via BuildKit (`--no-cache` bypasses layer cache; `--target` stops at a multi-stage stage). |
| **[`docker pull`](https://docs.docker.com/reference/cli/docker/image/pull/)** / **[`push`](https://docs.docker.com/reference/cli/docker/image/push/)** | `docker pull nginx:1.27-alpine`, `docker push org/app:1.0` | Downloads or uploads image layers to/from Docker Hub or a private OCI registry. |
| **[`docker tag`](https://docs.docker.com/reference/cli/docker/image/tag/)** | `docker tag app:1.0 myuser/app:1.0` | Creates a new repository:tag alias pointing to the exact same local `IMAGE ID` (copies 0 bytes). |
| **[`docker rmi`](https://docs.docker.com/reference/cli/docker/image/rm/)** | `docker rmi app:1.0`, `docker image rm <id>` | Untags/deletes local image layers not referenced by other tags or existing containers. |
| **[`docker image history`](https://docs.docker.com/reference/cli/docker/image/history/)** | `docker image history --no-trunc app:1.0` | Shows each layer's creation command and byte size to pinpoint bloated `RUN`/`COPY` steps. |
| **[`docker save`](https://docs.docker.com/reference/cli/docker/image/save/)** / **[`load`](https://docs.docker.com/reference/cli/docker/image/load/)** | `docker save -o img.tar app:1.0` / `docker load -i img.tar` | Exports/imports complete **images** (preserving all layers, tags, `ENV`, and `CMD`) for air-gapped transfers. |
| **[`docker login`](https://docs.docker.com/reference/cli/docker/login/)** / **[`logout`](https://docs.docker.com/reference/cli/docker/logout/)** | `docker login -u user --password-stdin registry.io` | Authenticates CLI to a registry (`--password-stdin` avoids leaking credentials in shell history). |
| **[`docker manifest inspect`](https://docs.docker.com/reference/cli/docker/manifest/inspect/)** | `docker manifest inspect nginx:1.27` | Queries remote registry metadata and supported OS/CPU architectures (`amd64`, `arm64`) **without pulling**. |

---

## 3. Container Lifecycle & Runtime Inspection

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`docker create`](https://docs.docker.com/reference/cli/docker/container/create/)** / **[`start`](https://docs.docker.com/reference/cli/docker/container/start/)** | `docker create --name web nginx` → `docker start web` | `create` prepares the writable layer (`Created` state) without starting PID 1; `start` launches an existing stopped container. |
| **[`docker stop`](https://docs.docker.com/reference/cli/docker/container/stop/)** / **[`kill`](https://docs.docker.com/reference/cli/docker/container/kill/)** | `docker stop -t 30 web`, `docker kill -s SIGHUP web` | `stop` sends graceful `SIGTERM` then `SIGKILL` after grace timeout (10s default); `kill` sends immediate `SIGKILL` (or `-s` signal). |
| **[`docker pause`](https://docs.docker.com/reference/cli/docker/container/pause/)** / **[`unpause`](https://docs.docker.com/reference/cli/docker/container/unpause/)** | `docker pause web` / `docker unpause web` | Freezes/thaws container processes instantly in RAM using the Linux `cgroups` freezer without terminating PID 1. |
| **[`docker ps`](https://docs.docker.com/reference/cli/docker/container/ls/)** | `docker ps`, `docker ps -a`, `docker ps -s` | Lists running containers (`-a` includes exited/created containers; `-s` displays writable layer size). |
| **[`docker logs`](https://docs.docker.com/reference/cli/docker/container/logs/)** | `docker logs -f --tail 100 -t web` | Streams captured `stdout`/`stderr` output (`-f` follow, `--tail` recent lines, `-t` timestamps). |
| **[`docker exec`](https://docs.docker.com/reference/cli/docker/container/exec/)** vs **[`attach`](https://docs.docker.com/reference/cli/docker/container/attach/)** | `docker exec -it web /bin/sh` | `exec` spawns a **new secondary process** safely; `attach` connects directly to **PID 1** (`Ctrl+C` can stop the container!). |
| **[`docker inspect`](https://docs.docker.com/reference/cli/docker/inspect/)** | `docker inspect -f '{{.State.OOMKilled}}' web` | Outputs complete low-level JSON metadata (IPs, mounts, exit code, `OOMKilled`, env vars). |
| **[`docker stats`](https://docs.docker.com/reference/cli/docker/container/stats/)** / **[`top`](https://docs.docker.com/reference/cli/docker/container/top/)** | `docker stats --no-stream`, `docker top web` | `stats` shows live CPU%, MEM/LIMIT, NET I/O, BLOCK I/O, and PIDs; `top` lists host PIDs running inside the container. |
| **[`docker update`](https://docs.docker.com/reference/cli/docker/container/update/)** | `docker update --memory 1g --restart unless-stopped web` | Dynamically updates CPU, memory, or restart policy on a **running** container without recreating it. |
| **[`docker cp`](https://docs.docker.com/reference/cli/docker/container/cp/)** | `docker cp web:/etc/nginx/nginx.conf ./` | Copies files between host and a **running or stopped** container. |

---

## 4. `docker run` Essential Options (`docker run [OPTIONS] IMAGE [CMD] [ARG...]`)

| Flag | Example | Interview Purpose |
|:---|:---|:---|
| **`-d`** | `docker run -d nginx` | Detached mode: runs container in background and prints container ID. |
| **`-it`** | `docker run -it ubuntu bash` | Combines `-i` (keep `STDIN` open) + `-t` (allocate pseudo-TTY) for interactive shells. |
| **`-p` / `-P`** | `-p 127.0.0.1:8080:80` / `-P` | Maps specific `hostIP:hostPort:containerPort` (`-p`) or random high ports for all `EXPOSE`d ports (`-P`). |
| **`--name`** | `--name api-prod` | Assigns a deterministic container name (also acts as DNS hostname on user-defined bridge networks). |
| **`--rm`** | `docker run --rm alpine env` | Automatically deletes the container and its anonymous volumes immediately upon exit. |
| **`-e` / `--env-file`** | `-e LOG_LEVEL=info --env-file .env` | Injects runtime environment variables individually (`-e`) or in bulk (`--env-file`). |
| **`-v` / `--mount`** | `--mount type=volume,src=db,dst=/var/lib/postgresql/data` | Attaches persistent named volumes, host bind mounts, or in-memory `tmpfs` mounts. |
| **`--network`** | `--network backend-net` | Connects container to a user-defined bridge, `host`, `none`, or `overlay` network. |
| **`--restart`** | `--restart unless-stopped` | Policies: `no` (default), `on-failure[:max]`, `always`, `unless-stopped`. |
| **`--memory` / `--cpus`** | `--memory 512m --cpus "1.5"` | Enforces hard Linux `cgroup` RAM ceiling (`OOMKill` on breach) and CPU CFS quota. |
| **`--entrypoint`** | `--entrypoint /bin/sh app:1.0` | Overrides the image's baked-in `ENTRYPOINT` executable for debugging. |
| **`--workdir` / `--user`** | `-w /app -u 1001:1001` | Sets working directory and forces non-root UID:GID execution. |
| **`--read-only`** | `--read-only --tmpfs /tmp` | Makes container root filesystem immutable so attackers cannot tamper with binaries on disk. |

---

## 5. All 17 `Dockerfile` Instructions

| Instruction | Example Syntax | Purpose & Key Interview Rule |
|:---|:---|:---|
| **`FROM`** | `FROM python:3.12-slim AS builder` | Initializes a new build stage and sets base image (must be first instruction, except global `ARG`). |
| **`ARG`** | `ARG APP_VERSION=1.0.0` | **Build-time only** variable (`--build-arg`); disappears from running container unless assigned to `ENV`. |
| **`ENV`** | `ENV NODE_ENV=production` | Persists environment variables both during remaining `RUN` steps **and** inside running containers. |
| **`WORKDIR`** | `WORKDIR /usr/src/app` | Sets working directory for subsequent `RUN`, `CMD`, `ENTRYPOINT`, `COPY`, `ADD` (auto-creates dir; never use `RUN cd`!). |
| **`COPY`** | `COPY --chown=node:node package*.json ./` | Preferred instruction to copy local files/dirs from build context into image cleanly and predictably. |
| **`ADD`** | `ADD rootfs.tar.xz /` | Like `COPY`, plus **auto-extracts local compressed tarballs** (avoid `ADD <url>`; prefer `COPY` for ordinary files). |
| **`RUN`** | `RUN apt-get update && apt-get install -y curl && rm -rf /var/lib/apt/lists/*` | Executes build commands and commits a new read-only image layer; chain cleanup in the **same `RUN`** to keep layers small! |
| **`EXPOSE`** | `EXPOSE 8080/tcp` | **Metadata documentation only**—does NOT open host ports unless `-p` or `-P` is passed at `docker run`. |
| **`USER`** | `USER 10001:10001` | Drops privileges from `root` to a non-root UID/username for subsequent `RUN`, `CMD`, and `ENTRYPOINT`. |
| **`VOLUME`** | `VOLUME ["/var/lib/mysql"]` | Declares an external mountpoint; subsequent Dockerfile `RUN` edits to that directory are discarded! |
| **`CMD`** | `CMD ["uvicorn", "main:app", "--host", "0.0.0.0"]` | Default runtime command or default arguments to `ENTRYPOINT`; **easily overridden** by trailing args on `docker run`. |
| **`ENTRYPOINT`** | `ENTRYPOINT ["python3", "cli.py"]` | Configures container to run as a fixed executable; `docker run` trailing args are **appended** rather than replacing it. |
| **`HEALTHCHECK`** | `HEALTHCHECK --interval=30s CMD ["wget", "-qO-", "http://localhost:8080/health"]` | Tells Docker how to probe internal application health (`starting` → `healthy` / `unhealthy`). |
| **`LABEL`** | `LABEL org.opencontainers.image.version="1.2"` | Attaches key-value OCI metadata (author, commit SHA, license) inspectable via `docker image inspect`. |
| **`SHELL`** | `SHELL ["/bin/bash", "-o", "pipefail", "-c"]` | Overrides the default `/bin/sh -c` shell used for **shell-form** `RUN`, `CMD`, and `ENTRYPOINT` commands. |
| **`STOPSIGNAL`** | `STOPSIGNAL SIGQUIT` | Customizes the signal `docker stop` sends to PID 1 for graceful shutdown (e.g., Nginx uses `SIGQUIT`). |
| **`ONBUILD`** | `ONBUILD COPY . /app` | Registers a delayed trigger executed only when a downstream child image uses this image in its `FROM`. |

---

## 6. Docker Compose V2 (`docker compose`) & Cleanup (`prune`)

| Command | Purpose & Critical Interview Distinction |
|:---|:---|
| **`docker compose up -d --build`** | Builds missing/updated images, creates default project network & volumes, and starts all services detached. |
| **`docker compose down`** vs **`down -v`** | `down` stops and removes containers + project network while **preserving named volumes**; **`down -v` deletes named volumes too!** |
| **`docker compose exec`** vs **`run --rm`** | `exec` runs inside an **already running** service container; `run --rm` spins up a **brand-new one-off** task container (e.g., DB migration). |
| **`docker compose config`** | Parses, interpolates `.env` variables, merges override YAML files, and validates final Compose configuration. |
| **`docker system df [-v]`** | Reports exact disk space used and reclaimable across Images, Containers, Local Volumes, and Build Cache. |
| **`docker system prune`** vs **`prune -a`** | `system prune` removes stopped containers, unused networks, dangling `<none>` images, and dangling build cache; **`-a` additionally deletes ALL unused tagged images** (and `--volumes` deletes unused volumes!). |

---

## 7. Modern vs. Deprecated Docker Syntax

| Legacy / Deprecated Form | Modern Recommended Form | Why It Changed |
|:---|:---|:---|
| `docker-compose up` (V1 Python hyphen binary) | **`docker compose up`** (V2 Go CLI plugin) | Compose V1 reached End-of-Life; V2 is faster, built into Docker CLI, and uses `compose.yaml` (no `version:` field needed). |
| `docker run --link db:database app` | **`docker network create app-net`** + `--network app-net` | `--link` is deprecated on default bridge; user-defined bridges provide automatic embedded DNS (`127.0.0.11`) & dynamic attachment. |
| `MAINTAINER Name <email>` in Dockerfile | **`LABEL org.opencontainers.image.authors="..."`** | `MAINTAINER` is deprecated in favor of flexible, standardized OCI `LABEL` key-value metadata. |
| `-v /host/path:/container/path` (implicit dir creation) | **`--mount type=bind,src=/host/path,dst=/container/path`** | `--mount` is explicit, readable, supports `tmpfs` options, and fails fast instead of silently creating root-owned empty host dirs. |

---

<div align="center">

[🏠 Back to Master Index](./README.md) | [⬅️ Prev: 16. Troubleshooting Scenarios](./16_Docker_Troubleshooting_Scenarios.md) | [➡️ Next: 18. Quick Revision & Difficulty Index](./18_Quick_Revision_Difficulty_Index_and_Mistakes.md)

</div>

</div>
