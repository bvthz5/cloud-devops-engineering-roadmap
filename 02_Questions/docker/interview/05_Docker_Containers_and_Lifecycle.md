<div align="center">

# 05. Docker Containers and Lifecycle — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 04. Images & Layers](./04_Docker_Images_and_Layers.md) | [➡️ Next: 06. Docker Run & Options](./06_Docker_Run_Command_and_Options.md)

</div>

---

<div align="justify">

## 📊 Topic Classification

| Category | Subtopics Covered |
|:---|:---|
| **Container Fundamentals** | Container definition, Image vs Container architecture, thin writable layer (`upperdir`), multi-container instantiation |
| **Lifecycle States & Exit Codes** | `created`, `running`, `paused`, `restarting`, `removing`, `exited`, `dead`; exit codes `0`, `1`, `126`, `127`, `137`, `143` |
| **PID 1 & Process Model** | Foreground PID 1 lifecycle rule, `SIGTERM` vs `SIGKILL` handling, zombie reaping (`--init` / `tini`), one-concern-per-container |
| **Lifecycle CLI Commands** | `docker container create`, `start`, `run`, `stop` (`-t`), `restart`, `pause`/`unpause`, `kill`, `wait`, `rename`, `rm` (`-f`, `-v`), `prune` |
| **Inspection & Troubleshooting** | `ps` (`-a`), `logs` (`-f`, `--tail`, `--timestamps`), `exec` vs `attach` (`Ctrl+P Ctrl+Q`), `inspect -f`, `top`, `stats`, `cp`, `update` |

---

## 🖼️ Docker Image vs Docker Container

| Dimension | Docker Image | Docker Container |
|:---|:---|:---|
| **Core Nature** | Read-only, immutable OCI artifact containing filesystem layers and config metadata | Live or stopped runtime instance of an image with isolated namespaces, cgroups, and a writable layer |
| **Mutability** | Strictly immutable once built (changing content creates a new image SHA) | Ephemeral read-write top layer (`upperdir`) tracks runtime file changes until removed |
| **Storage Footprint** | Consumes disk space on `/var/lib/docker/overlay2` for stacked layers | Adds near-zero initial disk overhead because all containers share the base image's read-only layers |
| **Process Execution** | Passive artifact at rest; runs zero processes | Executes an isolated Linux process tree anchored by **PID 1** when in the `running` state |
| **Multiplicity** | One image can sit unused or back hundreds of containers simultaneously | Many independent containers can be launched concurrently from a single image |
| **Primary Commands** | `docker image build`, `pull`, `push`, `ls`, `rm` | `docker container run`, `start`, `stop`, `exec`, `logs`, `rm` |

---

## 🔄 Container Lifecycle States Reference

| State | Meaning | Typical Trigger |
|:---|:---|:---|
| **`created`** | Container metadata, network config, and writable layer are allocated, but no process has started yet | `docker create <image>` (or `docker run` failing before process launch) |
| **`running`** | Container's main process (**PID 1**) is actively executing on the host kernel | `docker run`, `docker start`, `docker restart`, `docker unpause` |
| **`paused`** | Processes remain in memory, but CPU scheduling is frozen via the Linux `cgroups` freezer | `docker pause <container>` |
| **`restarting`** | Container exited and is currently waiting on its backoff timer before restarting | Active `--restart` policy (`always`, `unless-stopped`, `on-failure`) |
| **`removing`** | Container is actively tearing down mounts, network endpoints, and writable layers | `docker rm` or automatic cleanup via `docker run --rm` |
| **`exited`** | PID 1 terminated naturally or via signal; filesystem and logs remain intact on disk | Process completion, crash, `docker stop`, or `docker kill` |
| **`dead`** | Defunct state where removal failed midway (usually due to a busy mount or device lock) | Failed `docker rm` when external host mounts or storage drivers lock `overlay2` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is a Docker container?

**Difficulty:** Beginner | **Answer:** A **[Docker container](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/)** is a lightweight, isolated Linux process (or group of processes) created from a read-only image, bounded by kernel namespaces for isolation and `cgroups` for CPU/memory resource limits.

### Q2. What is the main difference between a Docker image and a Docker container?

**Difficulty:** Beginner | **Answer:** A **[Docker image](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-an-image/)** is an immutable, read-only template stored on disk, whereas a **container** is a runnable instance of that image with its own isolated process space, network interface, and thin writable layer.

### Q3. Why does a Docker container exit immediately as soon as its main command finishes?

**Difficulty:** Beginner | **Answer:** A container's lifecycle is tied directly to its primary foreground process (**[PID 1](https://docs.docker.com/engine/containers/multi-service_container/)**); the instant PID 1 completes or crashes, the container has no main process left to supervise and transitions immediately to the `exited` state.

### Q4. What is the difference between `docker ps` and `docker ps -a`?

**Difficulty:** Beginner | **Answer:** [`docker ps`](https://docs.docker.com/reference/cli/docker/container/ls/) (alias for `docker container ls`) lists **only currently running** containers, whereas `docker ps -a` (`--all`) displays containers in **every state**, including `created`, `exited`, and `dead`.

### Q5. How do you rename an existing Docker container without recreating it?

**Difficulty:** Beginner | **Answer:** Run [`docker rename <old_name> <new_name>`](https://docs.docker.com/reference/cli/docker/container/rename/) (or `docker container rename`), which updates the container's human-readable name and embedded DNS alias immediately whether the container is running or stopped.

### Q6. Can you modify CPU or memory limits on a running container without restarting it?

**Difficulty:** Beginner | **Answer:** Yes—[`docker update`](https://docs.docker.com/reference/cli/docker/container/update/) (e.g., `docker update --memory 512m --memory-swap 1g --cpus 1.5 web`) dynamically adjusts Linux `cgroup` limits and restart policies on live containers without downtime.

### Q7. What does `docker wait` do?

**Difficulty:** Beginner | **Answer:** [`docker wait <container>`](https://docs.docker.com/reference/cli/docker/container/wait/) blocks the terminal until one or more target containers stop, then prints their numeric exit codes—making it useful in automation scripts waiting on batch containers.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. What are all the states in a Docker container's lifecycle?

**Difficulty:** Beginner | **Answer:** A Docker container moves across seven official **[lifecycle states](https://docs.docker.com/reference/cli/docker/container/ls/#filter)**: `created`, `running`, `paused`, `restarting`, `removing`, `exited`, and `dead`. Most healthy workloads spend their lifetime transitioning between `created` → `running` → `exited`.

- **Technical Explanation:** `docker create` places a container in `created`; `docker start` launches PID 1 into `running`; `docker pause` freezes execution into `paused`; and process exit moves it to `exited`. `restarting` appears during crash-loop backoff, while `dead` indicates an incomplete cleanup where storage mounts remained busy.
- **Important Interview Points:** Interviewers check that you distinguish `paused` (memory retained, CPU frozen) from `exited` (process terminated). A common mistake is thinking `stopped` is a separate state in `docker inspect`—stopped containers actually show `Status: "exited"`.

```bash
# Filter containers by a specific lifecycle state
docker container ls -a --filter "status=exited"
```

### Q9. What is the difference between `docker run`, `docker create`, and `docker start`?

**Difficulty:** Beginner | **Answer:** [`docker create`](https://docs.docker.com/reference/cli/docker/container/create/) prepares a stopped container (`created` state) from an image without starting it, [`docker start`](https://docs.docker.com/reference/cli/docker/container/start/) boots an existing stopped/created container, and [`docker run`](https://docs.docker.com/reference/cli/docker/container/run/) combines `pull` (if missing) + `create` + `start` into a single command creating a **brand-new** container every time.

- **Technical Explanation:** Every invocation of `docker run nginx` allocates a new container ID, fresh network namespace, and empty writable layer. By contrast, `docker start web` reuses the existing container ID, configuration, and any files previously written to its writable layer.
- **Important Interview Points:** Never use `docker run` to resume a stopped container or you will spawn duplicate containers. `docker create` is useful when you need to copy config files in via `docker cp` before first boot.

```bash
# Prepare, populate config, and start an existing container cleanly
docker container create --name app nginx:alpine
docker container cp ./nginx.conf app:/etc/nginx/nginx.conf
docker container start app
```

### Q10. What happens internally when you run `docker stop` versus when a container exits naturally?

**Difficulty:** Beginner | **Answer:** When a container's main process finishes its task on its own, it terminates immediately and records its exit code (typically `0`). When you run [`docker stop`](https://docs.docker.com/reference/cli/docker/container/stop/), Docker sends **`SIGTERM`** to PID 1, waits a default **10-second** grace period (`-t` / `--time`), and sends **`SIGKILL`** if the process still hasn't exited.

- **Technical Explanation:** `SIGTERM` lets web servers and databases drain active requests, flush buffers, and close sockets cleanly (often exiting with `0` or `143`). If PID 1 ignores `SIGTERM` or hangs past the timeout, the kernel forcibly terminates it with `SIGKILL` (`Exit 137`).
- **Important Interview Points:** Mention both exact signals (`SIGTERM` then `SIGKILL`) and the 10-second default timeout configurable via `-t`. Regardless of whether it stopped via command or natural completion, its state becomes `exited`.

```bash
# Give a database container 30 seconds to flush buffers before SIGKILL
docker container stop -t 30 postgres-db
```

### Q11. How can you run multiple independent containers from a single Docker image?

**Difficulty:** Beginner | **Answer:** You can run dozens of isolated containers from the same image by giving each container a unique `--name` and distinct host port mappings (e.g., `-p 8081:80`, `-p 8082:80`) via [`docker run`](https://docs.docker.com/reference/cli/docker/container/run/). All instances share the image's read-only layers in storage while receiving separate writable layers and namespaces.

- **Technical Explanation:** Under the `overlay2` storage driver, the base image layers (`lowerdir`) are stored once on disk and mapped read-only across every container. Each container gets its own tiny `upperdir` for runtime writes plus isolated PID, UTS, IPC, and network namespaces.
- **Important Interview Points:** Emphasize storage efficiency—10 containers from a 200 MB image do **not** consume 2 GB of disk. Host ports must not collide on the same IP, though internal container ports (`80`) can all remain identical.

```bash
# Launch two isolated Nginx containers sharing the exact same image layers
docker run -d --name web-1 -p 8081:80 nginx:alpine
docker run -d --name web-2 -p 8082:80 nginx:alpine
```

### Q12. How do you remove stopped and running containers safely?

**Difficulty:** Beginner | **Answer:** Use [`docker rm <container>`](https://docs.docker.com/reference/cli/docker/container/rm/) (`docker container rm`) to delete stopped containers, add `-v` (`--volumes`) to simultaneously clean up attached **anonymous** volumes, or use `docker container prune` to remove all stopped containers at once. Removing a running container requires stopping it first or passing `-f` (`--force`), which sends `SIGKILL`.

- **Technical Explanation:** By default, Docker refuses to remove a running container to prevent accidental service disruption and ungraceful data corruption. Passing `docker rm -f` bypasses the `SIGTERM` shutdown window and kills the process immediately.
- **Important Interview Points:** Highlight that `docker rm -v` deletes **anonymous** volumes only—it never deletes **named** volumes. In production, always prefer `docker stop && docker rm` over `docker rm -f` for graceful shutdown.

```bash
# Gracefully stop, remove with anonymous volumes, and prune remaining exited containers
docker stop web-1 && docker rm -v web-1
docker container prune -f
```

### Q13. How do you view and filter container logs effectively?

**Difficulty:** Beginner | **Answer:** [`docker logs`](https://docs.docker.com/reference/cli/docker/container/logs/) reads output written by the container's processes to standard streams (`STDOUT` and `STDERR`). Combine `-f` (`--follow`) to stream live output, `--tail N` to limit initial history, and `-t` (`--timestamps`) or `--since` to narrow down incident windows.

- **Technical Explanation:** Under the default `json-file` logging driver, the Docker daemon captures PID 1's `STDOUT`/`STDERR` pipes and writes JSON lines on the host under `/var/lib/docker/containers/<id>/<id>-json.log`. Because logs live outside the process memory, `docker logs` works on both running and `exited` containers.
- **Important Interview Points:** Never skip `--tail` on long-running production containers or Docker may dump gigabytes of historical logs to your terminal. If an app writes only to `/var/log/app.log` inside the container instead of `STDOUT`/`STDERR`, `docker logs` will appear empty.

```bash
# Stream the last 100 lines with RFC3339 timestamps from the past 15 minutes
docker container logs -f --tail 100 --timestamps --since 15m api-server
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. What is the difference between `docker stop` and `docker kill`?

**Difficulty:** Intermediate | **Answer:** [`docker stop`](https://docs.docker.com/reference/cli/docker/container/stop/) initiates a **graceful** shutdown by sending `SIGTERM` and waiting up to 10 seconds before issuing `SIGKILL`. [`docker kill`](https://docs.docker.com/reference/cli/docker/container/kill/) skips the grace period and sends **`SIGKILL`** immediately by default (or a custom signal via `-s`, such as `-s SIGHUP` for live config reloads).

- **Technical Explanation:** `SIGKILL` (`9`) is handled directly by the Linux kernel and cannot be caught, blocked, or ignored by the container's application, causing instant termination and potential corruption of uncommitted writes. However, `docker kill -s HUP nginx` is a safe operational pattern to tell Nginx or Prometheus to reload config files in-place.
- **Important Interview Points:** Don't assume `docker kill` can only destroy containers—mentioning `docker kill -s SIGHUP` for zero-downtime config reload strongly differentiates intermediate candidates from beginners.

```bash
# Reload Nginx configuration cleanly via SIGHUP vs immediate forced termination
docker container kill -s SIGHUP reverse-proxy
docker container kill hung-worker
```

### Q15. How does `docker pause` differ from `docker stop`?

**Difficulty:** Intermediate | **Answer:** [`docker pause`](https://docs.docker.com/reference/cli/docker/container/pause/) suspends all processes in a container using the Linux **`cgroups` freezer** subsystem while keeping their exact RAM state intact, whereas `docker stop` terminates the processes completely and releases all RAM back to the host.

- **Technical Explanation:** Pausing sends **no signals** (`SIGSTOP` is not used because processes could observe it); the kernel scheduler simply stops scheduling the container's threads until `docker unpause` resumes them from the exact CPU instruction. While paused, open TCP connections remain allocated in kernel memory (though clients may time out if paused too long).
- **Important Interview Points:** Mention the `cgroups` freezer mechanism and memory retention: a paused container still consumes its full resident RAM allocation, whereas a stopped (`exited`) container consumes zero RAM and only disk space.

```bash
# Freeze a CPU-intensive container temporarily and resume without losing RAM state
docker container pause batch-indexer
docker container unpause batch-indexer
```

### Q16. What is the difference between `docker exec` and `docker attach`?

**Difficulty:** Intermediate | **Answer:** [`docker exec`](https://docs.docker.com/reference/cli/docker/container/exec/) spawns a **brand-new secondary process** (such as `/bin/sh`) inside an already running container's namespaces, whereas [`docker attach`](https://docs.docker.com/reference/cli/docker/container/attach/) connects your terminal directly to the `STDIN`/`STDOUT`/`STDERR` streams of the existing **PID 1** process.

- **Technical Explanation:** When you exit a shell started with `docker exec -it web sh`, only that temporary shell process ends and PID 1 keeps running untouched. When attached via `docker attach`, pressing `Ctrl+C` or `exit` sends signals/EOF directly to PID 1, which usually **terminates the entire container** unless you detach using **`Ctrl+P` followed by `Ctrl+Q`**.
- **Important Interview Points:** Always know the **`Ctrl+P`, `Ctrl+Q`** escape sequence for detaching without killing PID 1, and state clearly that `docker exec -it` is the safe standard for interactive debugging.

```bash
# Safe interactive shell via secondary process (exiting does NOT stop the container)
docker container exec -it api-server /bin/sh
```

### Q17. How do you access and debug a running container interactively, and what if `bash` is missing?

**Difficulty:** Intermediate | **Answer:** Run [`docker exec -it <container> /bin/sh`](https://docs.docker.com/reference/cli/docker/container/exec/) (or `/bin/bash` on Debian/Ubuntu images) to open an interactive shell inside the container's namespaces. If the container runs as a restricted non-root user, pass `-u 0` (`--user root`) to inspect protected paths.

- **Technical Explanation:** Minimal images like `alpine` and `busybox` omit GNU `bash` to save space and only include POSIX `/bin/sh` (`ash`), causing `docker exec -it app bash` to fail with `executable file not found in $PATH`. Distroless or `FROM scratch` containers contain **no shell at all**, so you debug them via `docker logs`, `docker inspect`, or `docker cp`.
- **Important Interview Points:** Always fall back from `/bin/bash` to `/bin/sh` on Alpine images, and note that distroless images intentionally exclude shells to shrink attack surface against remote code execution.

```bash
# Open a POSIX shell as root inside a minimal Alpine-based running container
docker container exec -it -u 0 payments-api /bin/sh
```

### Q18. How do you monitor processes and live CPU/memory usage without shelling into a container?

**Difficulty:** Intermediate | **Answer:** Use [`docker top <container>`](https://docs.docker.com/reference/cli/docker/container/top/) to list running processes inside the container from the host's perspective, and [`docker stats`](https://docs.docker.com/reference/cli/docker/container/stats/) to view real-time CPU%, memory usage/limit, network I/O, and block I/O read from kernel `cgroups`.

- **Technical Explanation:** Because container processes are ordinary threads on the shared host kernel, `docker top` queries the host `/proc` table without requiring `ps` or `top` binaries inside the container (meaning it works even on `scratch`/`distroless` images!). Passing `docker stats --no-stream` prints a single point-in-time snapshot ideal for scripts and health checks.
- **Important Interview Points:** Point out that `docker top` displays **host PIDs** (not the container-namespace PIDs starting at 1), and `--no-stream` avoids locking terminal scripts in a continuous refresh loop.

```bash
# List host-mapped processes and capture a single resource usage snapshot
docker container top api-server
docker container stats --no-stream api-server
```

### Q19. How do you query specific container fields cleanly using `docker inspect`?

**Difficulty:** Intermediate | **Answer:** [`docker inspect`](https://docs.docker.com/reference/cli/docker/inspect/) outputs the complete low-level JSON document describing a container's state, network settings, mounts, and runtime config. Passing `-f` (`--format`) with a **Go template** extracts exact values without needing external JSON parsers.

- **Technical Explanation:** Instead of scrolling through hundreds of lines of JSON, templates like `'{{.State.ExitCode}}'`, `'{{.State.Pid}}'`, or `'{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'` pull targeted metadata directly from the Docker Engine API response.
- **Important Interview Points:** Memorize 2–3 high-value inspect paths (`State.Status`, `State.OOMKilled`, and `NetworkSettings.Networks`)—interviewers frequently ask how to grab a container's internal IP or OOM status from the CLI.

```bash
# Extract container IP address, host PID, and OOMKilled flag via Go templates
docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' api-server
docker inspect -f 'Status={{.State.Status}} PID={{.State.Pid}} OOM={{.State.OOMKilled}}' api-server
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. Why is PID 1 special inside a Linux container, and what problem does `--init` (`tini`) solve?

**Difficulty:** Advanced | **Answer:** Under Linux kernel rules, **PID 1** serves as the namespace `init` process: it **ignores unhandled signals like `SIGTERM`** unless the process explicitly registers a signal handler, and it is responsible for **reaping orphaned zombie child processes**. Passing [`docker run --init`](https://docs.docker.com/reference/cli/docker/container/run/#init) injects `docker-init` (`tini`) as PID 1 to forward signals cleanly and reap zombies.

- **Technical Explanation:** Most application runtimes (`node`, `python`, `java`, shell scripts) are not written to behave like an OS `init` daemon. Without `--init`, running a process that ignores default `SIGTERM` causes `docker stop` to hang for the full 10-second timeout before violently killing it with `SIGKILL`, and crashed subprocesses can accumulate as `<defunct>` zombies exhausting the PID table.
- **Important Interview Points:** Connect both kernel behaviors—(1) special PID 1 signal masking on Linux and (2) `waitpid()` zombie reaping—and explain how `--init` fixes slow 10-second `docker stop` delays.

```bash
# Run tini as PID 1 so child processes receive SIGTERM and zombies are reaped
docker run -d --init --name worker node:20-alpine node worker.js
```

### Q21. Can a container run multiple processes, and why is "one concern per container" best practice?

**Difficulty:** Advanced | **Answer:** Technically yes—a container is a PID namespace that can fork multiple processes or run a process manager like `supervisord`. However, **[one main service concern per container](https://docs.docker.com/engine/containers/multi-service_container/)** is best practice because coupling multiple services breaks lifecycle visibility, independent scaling, and clean log separation.

- **Technical Explanation:** Docker tracks health and exit status **only for PID 1**: if Nginx runs as PID 1 and a background PHP-FPM worker silently dies inside the same container, Docker still thinks the container is healthy (`running`). Furthermore, intertwining two services mixes their `STDOUT` streams in `docker logs` and forces you to rebuild/restart both whenever one changes.
- **Important Interview Points:** Clarify the wording carefully: "one **concern** per container" does not forbid a single service like Nginx or PostgreSQL from forking worker child processes—it means decoupling distinct roles (web server, app runtime, database) into separate networked containers.

```bash
# Anti-pattern check: verify only one logical service tree is running inside a container
docker container top web-frontend
```

### Q22. What do container exit codes `0`, `1`, `126`, `127`, `137`, and `143` mean?

**Difficulty:** Advanced | **Answer:** Container exit codes follow POSIX conventions (`0` = success, `1–125` = app error, `126/127` = execution errors, and `128 + N` = killed by Linux signal `N`). Specifically, **`137`** (`128 + 9`) means killed by `SIGKILL` (often OOM killer or `docker stop` timeout), and **`143`** (`128 + 15`) means graceful termination via `SIGTERM`.

- **Technical Explanation:** Exit **`0`** means PID 1 finished cleanly; **`1`** indicates an unhandled application crash or invalid config; **`126`** means the target binary/entrypoint exists but lacks `+x` execute permission; and **`127`** means the binary or command was not found in `$PATH` (or its dynamic linker/shebang interpreter is missing, such as running a `glibc` binary on `musl`-based Alpine).
- **Important Interview Points:** Knowing the `128 + signal_number` formula (`137 = SIGKILL`, `143 = SIGTERM`, `130 = SIGINT/Ctrl+C`) and the Alpine `glibc`/`musl` gotcha behind misleading `127` errors is a classic senior-impression answer.

```bash
# Check the exact numeric exit code and error message of a failed container
docker inspect -f 'ExitCode={{.State.ExitCode}} Error={{.State.Error}}' failed-app
```

### Q23. How does `docker restart` differ from destroying and recreating a container?

**Difficulty:** Advanced | **Answer:** [`docker restart`](https://docs.docker.com/reference/cli/docker/container/restart/) runs `stop` followed by `start` on the **same container instance**, preserving its container ID, writable layer (`upperdir`) modifications, and creation-time environment variables. Destroying and recreating (`rm` + `run`) allocates a brand-new container with a clean writable layer and pulls in any updated image or env config.

- **Technical Explanation:** Because container configuration (`-e`, `-p`, `-v`, image digest) is baked into the container's `config.v2.json` at creation time, `docker restart` **cannot** apply a newly pulled image tag or add a new published port. It clears volatile RAM and resets PID 1, which resolves transient memory leaks or reloadable file changes, while keeping runtime filesystem state.
- **Important Interview Points:** A very common beginner misconception is running `docker pull app:latest && docker restart app` expecting the container to upgrade—you must `stop`, `rm`, and `run` a new container to switch image layers.

```bash
# Restart PID 1 in-place with a 15-second graceful stop timeout
docker container restart -t 15 api-server
```

### Q24. Why does a container enter the `dead` state, and how do you resolve it?

**Difficulty:** Advanced | **Answer:** A container enters the **`dead`** state when `docker rm` fails partway through deleting the container's runtime resources—most commonly because an external process or submount on the Linux host still holds an open lock (`EBUSY`) on `/var/lib/docker/overlay2/<id>`.

- **Technical Explanation:** A `dead` container cannot be started or executed into; its metadata stays registered so Docker does not orphan leaked mounts. Resolving it involves checking `dmesg` or `findmnt | grep <id>` for busy host mount points, releasing or unmounting the stuck mount, and retrying `docker rm -f <id>`.
- **Important Interview Points:** Never manually `rm -rf /var/lib/docker/overlay2/...` while the Docker daemon is active, as doing so corrupts Docker's internal layer database.

```bash
# Identify any dead containers and force cleanup once mount locks clear
docker container ls -a --filter "status=dead"
docker container rm -f <dead_container_id>
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q25. You run `docker run -d ubuntu` and `docker ps` shows nothing running (`Exited (0)`). Why did it exit immediately, and how do you troubleshoot immediate exits?

**Difficulty:** Intermediate | **Answer:** Base OS images like `ubuntu` or `alpine` set their default `CMD` to `/bin/bash` or `/bin/sh`. When started in detached mode (`-d`) without an open `STDIN` (`-i`), the shell immediately reads `EOF`, exits cleanly with **`Exit (0)`**, and stops the container.

- **Technical Explanation:** Containers are not virtual machines running background `systemd` daemons—they stay alive **only** while PID 1 runs in the foreground. For general troubleshooting when an app container exits immediately: (1) check `docker ps -a` for the exit code, (2) read `docker logs <id>` for startup stack traces, and (3) inspect `State.OOMKilled` and `State.Error` via `docker inspect`. (Avoid launching daemonized servers like `nginx -g "daemon on;"`—always run services in foreground mode like `nginx -g "daemon off;"`.)
- **Important Interview Points:** Distinguish `Exited (0)` (process completed or daemonized into the background, abandoning PID 1!) from non-zero crashes (`1`, `127`, `137`).

```bash
# Diagnose why a container exited immediately after launch
docker container ls -a --last 3
docker container logs <container_id>
```

### Q26. A container crashes immediately on startup due to a bad internal config file, so `docker exec` fails. How do you inspect or extract files from a stopped container?

**Difficulty:** Intermediate | **Answer:** You have two clean native methods: use [`docker cp`](https://docs.docker.com/reference/cli/docker/container/cp/) directly on the **stopped** container to copy files out (or fixed files back in), or snapshot the stopped container into a temporary debug image via [`docker commit`](https://docs.docker.com/reference/cli/docker/container/commit/) and launch it with `--entrypoint /bin/sh`.

- **Technical Explanation:** Because a stopped (`exited`) container's `overlay2` layers remain intact on disk until `docker rm`, `docker cp` reads directly from the filesystem tar stream without needing a running PID. If you need to explore directories interactively, `docker commit broken-app debug-img` captures the exact stopped state so you can bypass the crashing startup script using `--entrypoint`.
- **Important Interview Points:** Many candidates mistakenly believe `docker cp` requires a running container—pointing out that `docker cp` and `docker export` work on stopped containers demonstrates practical hands-on experience.

```bash
# Method 1: Copy logs/configs directly out of a stopped container
docker container cp broken-app:/etc/app/config.yaml ./config.yaml

# Method 2: Snapshot the stopped state and inspect interactively via overridden entrypoint
docker container commit broken-app temp-debug:latest
docker run --rm -it --entrypoint /bin/sh temp-debug:latest
```

### Q27. An engineer ran `docker attach prod-api` to watch output and realizes pressing `Ctrl+C` might kill production. How do they detach safely?

**Difficulty:** Intermediate | **Answer:** They must press the two-key detach sequence **`Ctrl+P` followed by `Ctrl+Q`**, which instructs the Docker CLI client to disconnect from PID 1's TTY streams without sending `SIGINT` (`Ctrl+C`) to the container process.

- **Technical Explanation:** `docker attach` binds the local terminal straight to PID 1 when the container was started with `-it` (if started without `-i`, `Ctrl+C` may still proxy signals unless `--sig-proxy=false` was passed!). Teams avoid this hazard entirely by viewing output via `docker logs -f` (read-only stream) and running commands via `docker exec -it`.
- **Important Interview Points:** Mention `docker attach --sig-proxy=false` for read-only signal-safe observation if `attach` is ever strictly needed, and reinforce `docker logs -f` as the right tool for watching output.

```bash
# Safe alternative to watch live output without attaching to PID 1
docker container logs -f --tail 50 prod-api
```

### Q28. A container terminated overnight with `Exited (137)`. How do you prove whether an operator stopped it or the Linux OOM Killer terminated it?

**Difficulty:** Advanced | **Answer:** Inspect the container's state object using `docker inspect -f '{{.State.OOMKilled}} {{.State.FinishedAt}}' <container>`. If `OOMKilled` is `true`, the Linux kernel's `cgroup` Out-Of-Memory killer sent `SIGKILL` because the container exceeded its memory limit; if `false`, an external `SIGKILL` (`docker kill`, `docker stop` timeout, or host `kill -9`) terminated it.

- **Technical Explanation:** Both scenarios produce exit code `137` (`128 + 9`), so the exit code alone is ambiguous. You can further corroborate daemon-initiated stops vs kernel OOM events by checking [`docker events --since 12h --filter container=<name>`](https://docs.docker.com/reference/cli/docker/system/events/) (which logs `oom`, `stop`, `kill`, and `die` events) and host `dmesg -T | grep -i oom`.
- **Important Interview Points:** Combining `State.OOMKilled` with `docker events` gives an airtight root-cause workflow in production interviews.

```bash
# Differentiate OOM kill from manual docker stop/kill on Exit 137
docker inspect -f 'ExitCode={{.State.ExitCode}} OOMKilled={{.State.OOMKilled}}' api-worker
docker system events --since 12h --until 1m --filter "container=api-worker"
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q29. Does `docker stop` or `docker restart` delete data written inside a container?

**Difficulty:** Beginner | **Answer:** **No**—stopping or restarting a container preserves every file written to its writable container layer (`upperdir`). That data is permanently destroyed **only** when the container itself is deleted via `docker rm` (or `docker container prune`).

- **Technical Explanation:** A stopped container still has its full directory tree stored under `/var/lib/docker/overlay2/<layer-id>/diff` on the host disk. However, relying on this writable layer for databases or uploads is dangerous because routine image upgrades require `docker rm` + `docker run`, which wipes the writable layer unless Docker Volumes are used.
- **Important Interview Points:** Separate "survives `stop`/`start`" (writable layer) from "survives `rm` and container replacement" (volumes/bind mounts).

```bash
# Inspect how much data each container's writable layer (sizeRw) holds on disk
docker container ls -a --size
```

### Q30. Why shouldn't you patch application code in production using `docker cp` or `docker exec`?

**Difficulty:** Intermediate | **Answer:** Modifying files inside a running container creates **configuration drift** ("pet containers") that violates **immutable infrastructure**: the moment the container crashes and gets recreated from its image, every manual hotfix disappears.

- **Technical Explanation:** Changes applied via `docker cp` or `apt install` inside `docker exec` sit exclusively in that single container's ephemeral `upperdir` and are never recorded in the `Dockerfile` or image registry. Any replacement container launched from the image tag reverts immediately to the unpatched state, reintroducing the bug.
- **Important Interview Points:** State the golden rule clearly: use `docker exec` and `docker cp` strictly for **diagnostics and emergency data recovery**, then bake fixes into a new `Dockerfile` image build.

```bash
# Audit which files inside a container drifted from the original read-only image
docker container diff api-server
```

### Q31. What is the difference between classic commands (`docker ps`, `docker rm`) and management commands (`docker container ls`, `docker container rm`)?

**Difficulty:** Beginner | **Answer:** Functionality is **100% identical**—Docker introduced **[management subcommands](https://docs.docker.com/engine/manage-resources/containers/)** (`docker container ...`, `docker image ...`, `docker volume ...`, `docker network ...`) to group the growing CLI logically by resource type while keeping classic top-level commands (`ps`, `run`, `exec`, `rm`) as permanent shorthand aliases.

- **Technical Explanation:** Before management commands, `docker rm` (containers) vs `docker rmi` (images) and `docker ps` vs `docker images` lacked consistent naming patterns, and `docker prune` had no clear namespace until `docker container prune` / `docker image prune` arrived.
- **Important Interview Points:** Know both forms effortlessly: `docker ps` = `docker container ls`, `docker rm` = `docker container rm`, and note that subcommands like `docker container prune` only exist under the `docker container` namespace.

```bash
# Equivalent modern management syntax and classic shorthand alias
docker container ls -a
docker ps -a
```

</div>

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 04. Images & Layers](./04_Docker_Images_and_Layers.md) | [➡️ Next: 06. Docker Run & Options](./06_Docker_Run_Command_and_Options.md)

</div>
