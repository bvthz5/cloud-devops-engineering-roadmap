<div align="center">

# 06. Docker Run Command and Options — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 05. Containers & Lifecycle](./05_Docker_Containers_and_Lifecycle.md) | [➡️ Next: 07. Dockerfile & BuildKit](./07_Dockerfile_and_BuildKit_Optimization.md)

</div>

---

<div align="justify">

## 📊 Topic Classification

| Category | Subtopics Covered |
|:---|:---|
| **Command Parsing & Execution** | `docker run [OPTIONS] IMAGE [COMMAND] [ARG...]` positional order, internal API flow, `--pull` policies |
| **Execution Modes & Streams** | Foreground vs Detached (`-d`), `STDIN` (`-i`) + pseudo-TTY (`-t`) pairing, piped `STDIN` without `-t`, `--rm`, `--init` |
| **Networking & Port Publishing** | Explicit `-p [ip:]host:container[/udp]` vs ephemeral `-P`, `0.0.0.0` vs `127.0.0.1` security, `--network` |
| **Config, Storage & Overrides** | `-e` vs `--env-file` precedence, `-v` vs `--mount`, `--entrypoint` vs trailing `COMMAND`, `--workdir` (`-w`) |
| **Resilience, Limits & Hardening** | `--restart` (`no`, `on-failure`, `always`, `unless-stopped`), `--memory`, `--cpus`, `--user`, `--read-only` + `--tmpfs` |

---

## 🎛️ Complete `docker run` 19-Options Reference Matrix

| Option / Flag | Syntax | Core Purpose | Example |
|:---|:---|:---|:---|
| **`-d`, `--detach`** | `-d` | Runs container in the background and prints its full container ID | `docker run -d nginx:alpine` |
| **`-it`** (`-i` + `-t`) | `-i -t` / `-it` | Keeps `STDIN` open (`-i`) and allocates an interactive pseudo-TTY (`-t`) | `docker run -it ubuntu:24.04 /bin/bash` |
| **`-p`, `--publish`** | `-p [ip:]host:cont[/proto]` | Binds a specific host IP/port to a container port (`tcp` default, or `udp`) | `docker run -p 127.0.0.1:8080:80 nginx` |
| **`-P`, `--publish-all`** | `-P` | Maps every `EXPOSE`d image port to random ephemeral host ports | `docker run -d -P nginx:alpine` |
| **`--name`** | `--name <string>` | Assigns a predictable human-readable name and internal DNS hostname | `docker run -d --name api-v1 my-api:1.0` |
| **`--rm`** | `--rm` | Automatically deletes the container and its anonymous volumes upon exit | `docker run --rm alpine echo "clean"` |
| **`-e`, `--env`** | `-e KEY=VAL` / `-e KEY` | Sets runtime environment variables (or inherits `KEY` from host shell) | `docker run -e LOG_LEVEL=debug app:1.0` |
| **`--env-file`** | `--env-file <path>` | Loads bulk `KEY=VALUE` environment variables from a local text file | `docker run --env-file ./app.env app:1.0` |
| **`-v`, `--volume`** | `-v src:dest[:ro]` | Mounts a named volume or host bind path using concise colon syntax | `docker run -v pgdata:/var/lib/postgresql/data postgres:16` |
| **`--mount`** | `--mount type=...,src=...,dst=...` | Mounts `volume`, `bind`, or `tmpfs` storage using explicit key-value pairs | `docker run --mount type=bind,src=/cfg,dst=/etc/app,ro app` |
| **`--network`** | `--network <name>` | Attaches container to `bridge`, `host`, `none`, or a custom network | `docker run -d --network backend-net redis:7` |
| **`--restart`** | `--restart <policy>` | Configures automatic daemon restart behavior (`no`, `on-failure`, `always`, `unless-stopped`) | `docker run -d --restart unless-stopped nginx` |
| **`--memory`, `-m`** | `--memory <bytes>` | Enforces a hard Linux `cgroup` RAM ceiling (`b`, `k`, `m`, `g`) | `docker run -d --memory 512m app:1.0` |
| **`--cpus`** | `--cpus <decimal>` | Caps CPU bandwidth quota to a fractional number of host cores | `docker run -d --cpus="1.5" worker:1.0` |
| **`--entrypoint`** | `--entrypoint <binary>` | Overrides the image's `ENTRYPOINT` executable at runtime | `docker run -it --entrypoint /bin/sh app:1.0` |
| **`--workdir`, `-w`** | `--workdir <abs_path>` | Sets the initial working directory for the executed process | `docker run --rm -w /src node:20 npm test` |
| **`--user`, `-u`** | `--user <UID[:GID]>` | Runs PID 1 under a specific non-root username or numeric `UID:GID` | `docker run -u 1000:1000 app:1.0` |
| **`--read-only`** | `--read-only` | Mounts the container's root filesystem (`rootfs`) as strictly read-only | `docker run --read-only --tmpfs /tmp app:1.0` |
| **`--init`** | `--init` | Injects `tini` (`docker-init`) as PID 1 to forward signals and reap zombies | `docker run -d --init node:20-alpine node server.js` |

---

## 🔁 Restart Policies Comparison Table

| Policy | Restarts on Exit `0`? | Restarts on Non-Zero Crash? | Restarts After `dockerd` / Host Reboot? | Best Use Case |
|:---|:---|:---|:---|:---|
| **`no`** *(default)* | No | No | No | Ephemeral CLI jobs, debugging, interactive shells |
| **`on-failure[:max]`** | No | Yes (with exponential backoff up to optional `max` retries) | Only if container was running before reboot or failed non-zero | Batch workers that should finish cleanly (`0`) or retry transient crashes |
| **`always`** | Yes | Yes | **Yes — even if manually stopped via `docker stop` earlier!** | Critical infrastructure agents that must never stay stopped |
| **`unless-stopped`** | Yes | Yes | **Yes — UNLESS an operator manually ran `docker stop` before reboot** | Standard long-running production web servers, APIs, and databases |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is the exact positional syntax of the `docker run` command?

**Difficulty:** Beginner | **Answer:** The syntax is [`docker run [OPTIONS] IMAGE[:TAG|@DIGEST] [COMMAND] [ARG...]`](https://docs.docker.com/reference/cli/docker/container/run/), where all Docker flags **must** appear before `IMAGE`, and everything after `IMAGE` overrides the image's default `CMD`.

### Q2. What does the `-d` (`--detach`) option do in `docker run`?

**Difficulty:** Beginner | **Answer:** Passing [`-d`](https://docs.docker.com/reference/cli/docker/container/run/#detach) starts the container in the background detached from your current shell, prints its 64-character container ID, and immediately returns control of your terminal prompt.

### Q3. Why should you specify `--name` in `docker run`?

**Difficulty:** Beginner | **Answer:** Without [`--name`](https://docs.docker.com/reference/cli/docker/container/run/#name), Docker generates a random adjective-surname (like `quirky_turing`); setting an explicit name enforces uniqueness on the host and creates a predictable DNS hostname on custom bridge networks.

### Q4. What does `--rm` do when running a container?

**Difficulty:** Beginner | **Answer:** [`--rm`](https://docs.docker.com/reference/cli/docker/container/run/#rm) tells the Docker daemon to automatically delete the container's writable layer and any attached anonymous volumes the moment PID 1 exits, preventing disk clutter from one-off tasks.

### Q5. What does `-w` (`--workdir`) control in `docker run`?

**Difficulty:** Beginner | **Answer:** [`-w /path`](https://docs.docker.com/reference/cli/docker/container/run/#workdir) (`--workdir`) overrides the image's `WORKDIR` instruction (creating the directory if missing) so the container's command and any subsequent `docker exec` sessions start inside `/path`.

### Q6. How do you run a container as a non-root user at runtime even if the image defaults to `root`?

**Difficulty:** Beginner | **Answer:** Pass [`-u <UID>:<GID>`](https://docs.docker.com/reference/cli/docker/container/run/#user) (e.g., `docker run -u 1000:1000` or `-u "$(id -u):$(id -g)"`), which overrides the Dockerfile `USER` directive and drops root process privileges immediately on start.

### Q7. When should you pass `--init` to `docker run`?

**Difficulty:** Beginner | **Answer:** Pass [`--init`](https://docs.docker.com/reference/cli/docker/container/run/#init) whenever your main application (such as Node.js, Python, Java, or a shell script) spawns child processes or fails to handle `SIGTERM` properly as Linux PID 1, allowing `tini` to forward signals and reap zombies.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. What happens behind the scenes step-by-step when you run `docker run nginx:alpine`?

**Difficulty:** Beginner | **Answer:** [`docker run`](https://docs.docker.com/reference/cli/docker/container/run/) is a composite command: the Docker CLI sends REST API calls to `dockerd` to check local storage for `nginx:alpine` (pulling it from the registry if missing), allocate a new container filesystem (`overlay2`) and network endpoint, and instruct `containerd` + `runc` to spawn PID 1 inside isolated namespaces and `cgroups`.

- **Technical Explanation:** Specifically, the CLI calls `POST /containers/create` (returning `404` if the image is absent, triggering `POST /images/create` to pull layers, then retrying create) followed by `POST /containers/{id}/start`. Finally, `runc` configures the rootfs, mounts `/proc` and `/sys`, applies Seccomp/AppArmor profiles, and `execve`s the entrypoint.
- **Important Interview Points:** Summarizing the 4 logical stages (**Check/Pull Image → Create Container Layer & Network → Allocate Namespaces/Cgroups via `runc` → Execute Entrypoint/CMD**) cleanly answers a top fresher screening question.

```bash
# Force Docker to always verify and pull the newest registry image before creating
docker run --pull=always -d --name web nginx:alpine
```

### Q9. Why does flag placement strictly before vs after the image name matter in `docker run`?

**Difficulty:** Beginner | **Answer:** Docker's CLI parser stops reading `docker run` options the instant it encounters the **`IMAGE`** token. Any flags written **before** `IMAGE` configure the Docker daemon, whereas any flags written **after** `IMAGE` are passed untouched as command-line arguments to the program **inside** the container.

- **Technical Explanation:** In `docker run --rm alpine ls -la /etc`, `--rm` is consumed by Docker, `alpine` selects the image, and `ls -la /etc` replaces the image's default `CMD`. Reversing them (`docker run alpine --rm`) causes Docker to try executing a binary literally named `--rm` inside Alpine, failing with `executable file not found`.
- **Important Interview Points:** This positional rule is one of the most common CLI traps in live coding interviews—always follow `docker run [DOCKER_FLAGS] <IMAGE> [APP_CMD_AND_ARGS]`.

```bash
# Correct: -d and -p before image (for Docker); nginx flags after image (for Nginx)
docker run -d -p 8080:80 nginx:alpine nginx -g "daemon off;"
```

### Q10. What is the difference between Foreground mode and Detached mode (`-d`)?

**Difficulty:** Beginner | **Answer:** By default (**Foreground mode**), `docker run` attaches your terminal directly to the container's `STDOUT`/`STDERR` and blocks your shell until the container exits. **Detached mode** (`-d`) runs the container asynchronously in the background, freeing your terminal immediately while `dockerd` captures logs in the background.

- **Technical Explanation:** In foreground mode, pressing `Ctrl+C` forwards `SIGINT` to PID 1 (unless `--sig-proxy=false` is set), typically stopping the container. Notice that `-d` alone does **not** keep a container alive—if PID 1 finishes immediately (like `docker run -d alpine echo hi`), a detached container still exits right away.
- **Important Interview Points:** Beginners often think `-d` "forces a container to stay running forever." Clarify that `-d` only detaches your terminal; PID 1 must still be a long-running foreground service.

```bash
# Run Redis in background detached mode vs one-off foreground version check
docker run -d --name cache redis:7-alpine
docker run --rm redis:7-alpine redis-server --version
```

### Q11. What do `-i` and `-t` each do individually, and why are they combined as `-it`?

**Difficulty:** Beginner | **Answer:** [`-i` (`--interactive`)](https://docs.docker.com/reference/cli/docker/container/run/#interactive) keeps the container's `STDIN` stream open so it can receive input, while [`-t` (`--tty`)](https://docs.docker.com/reference/cli/docker/container/run/#tty) allocates a virtual Linux terminal (**pseudo-TTY**) for prompts, line editing, and terminal formatting. Pairing them as `-it` provides a normal interactive shell session.

- **Technical Explanation:** If you run `docker run -t ubuntu bash` (without `-i`), you see the `root@id:/#` prompt printed, but your keystrokes never reach bash because `STDIN` is closed! Conversely, if you run `docker run -i ubuntu bash` (without `-t`), commands execute when typed, but there is no visible prompt, tab completion, or `vim`/`top` cursor control.
- **Important Interview Points:** Explaining the exact failure symptom when omitting `-i` vs omitting `-t` instantly proves you understand Linux standard streams vs terminal devices (`/dev/pts/0`).

```bash
# Open a full interactive terminal session with open STDIN + pseudo-TTY
docker run --rm -it alpine:3.20 /bin/sh
```

### Q12. How does `-p` (`--publish`) differ from `-P` (`--publish-all`)?

**Difficulty:** Beginner | **Answer:** [`-p <host_port>:<container_port>`](https://docs.docker.com/reference/cli/docker/container/run/#publish) explicitly maps a chosen host port to a container port (whether `EXPOSE`d in the Dockerfile or not). `-P` (`--publish-all`) automatically maps **every** port declared via `EXPOSE` in the image to a random high ephemeral port on the host (typically `32768–60999`).

- **Technical Explanation:** `-P` prevents host port collisions when spinning up multiple test instances of the same service concurrently, requiring `docker port <container>` or `docker ps` to look up which ephemeral port was assigned. `-p` gives deterministic endpoints required by production reverse proxies and developers (`localhost:8080`).
- **Important Interview Points:** Remember the `-p` reading order: **Host on the left, Container on the right** (`HOST:CONTAINER`). Also note `-P` does nothing at all if the image's `Dockerfile` omitted `EXPOSE`.

```bash
# Explicit port mapping (host 8080 -> container 80) vs automatic ephemeral mapping
docker run -d --name web-fixed -p 8080:80 nginx:alpine
docker run -d --name web-random -P nginx:alpine && docker port web-random
```

### Q13. How does `--network` control container connectivity during `docker run`?

**Difficulty:** Beginner | **Answer:** [`--network`](https://docs.docker.com/reference/cli/docker/container/run/#network) selects which network namespace stack the container joins on boot: the default `bridge` (`docker0`), a **user-defined bridge** (which adds automatic container-name DNS), `host` (sharing the Linux host's NIC directly), or `none` (complete network isolation).

- **Technical Explanation:** Containers placed on the default `bridge` without `--network` can only reach each other by raw IP address, whereas containers launched with `--network app-net` query Docker's embedded DNS server (`127.0.0.11`) to resolve sibling `--name` values automatically.
- **Important Interview Points:** Always recommend a custom user-defined network (`--network my-net`) over the default `bridge` for multi-container communication, and note that `-p` flags are ignored when `--network host` is used because the container binds directly to host ports.

```bash
# Create an isolated bridge network and attach both API and Redis with DNS resolution
docker network create backend-net
docker run -d --name redis --network backend-net redis:7-alpine
docker run -d --name api --network backend-net -e REDIS_HOST=redis my-api:1.0
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. What is the security difference between `-p 8080:80` and `-p 127.0.0.1:8080:80`, and how do you publish UDP ports?

**Difficulty:** Intermediate | **Answer:** `-p 8080:80` defaults to `0.0.0.0:8080:80` (and `[::]:8080` on IPv6), exposing port `8080` on **every** network interface of the Linux host to external networks. Prefixing [`-p 127.0.0.1:8080:80`](https://docs.docker.com/engine/network/packet-filtering-firewalls/) restricts access strictly to the host's local loopback interface (`localhost`). To publish UDP (such as DNS `53`), append `/udp`.

- **Technical Explanation:** On Linux, Docker inserts `DNAT` rules into the `iptables` `PREROUTING` chain, which evaluates **before** standard host firewall `INPUT` rules (`ufw` or `firewalld`). Consequently, `-p 5432:5432` exposes a database to the LAN/internet even if `ufw deny 5432` is active! Binding to `127.0.0.1` prevents external packets from ever matching the NAT rule.
- **Important Interview Points:** Mentioning the `iptables` + `ufw` bypass hazard and defaulting internal databases/caches to `127.0.0.1:host:container` is a standout security answer.

```bash
# Bind Postgres strictly to localhost TCP and publish CoreDNS over UDP + TCP
docker run -d -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=devpass postgres:16
docker run -d -p 1053:53/udp -p 1053:53/tcp coredns/coredns
```

### Q15. What is the difference between `-e` and `--env-file`, and what is the variable precedence order?

**Difficulty:** Intermediate | **Answer:** [`-e KEY=VAL`](https://docs.docker.com/reference/cli/docker/container/run/#env) injects individual environment variables inline on the CLI, whereas `--env-file ./app.env` loads dozens of `KEY=VAL` lines cleanly from a file. When the same key is defined in multiple places, **explicit `-e` flags win highest precedence**, overriding `--env-file`, which in turn overrides the image's `Dockerfile` `ENV` defaults.

- **Technical Explanation:** If you pass `-e SECRET_KEY` **without** `=VAL`, Docker reads the current value of `$SECRET_KEY` from your host shell environment. Note that inside `--env-file`, quotes (`"val"`) are treated **literally** as part of the value by `docker run` (unlike bash sourcing), so write `PORT=8080` without quotes in `.env` files passed to `--env-file`.
- **Important Interview Points:** Know both the 3-tier precedence (`-e` > `--env-file` > `Dockerfile ENV`) and the literal-quote behavior inside `--env-file` files.

```bash
# Load base config from file while overriding LOG_LEVEL specifically via -e
docker run -d --env-file ./prod.env -e LOG_LEVEL=debug my-api:1.0
```

### Q16. What are the four `--restart` policies, and how does `always` differ from `unless-stopped`?

**Difficulty:** Intermediate | **Answer:** Docker supports four [`--restart`](https://docs.docker.com/engine/containers/start-containers-automatically/) policies: `no` (default, never restart), `on-failure[:max-retries]` (restart only on non-zero exit codes), `always`, and `unless-stopped`. Both `always` and `unless-stopped` restart crashed or `0`-exited containers continuously, **except** across a Docker daemon/host reboot after a manual `docker stop`.

- **Technical Explanation:** If an engineer intentionally stops a container via `docker stop web` for maintenance and the Linux server later reboots (restarting `dockerd`), a container configured with `--restart always` **starts back up automatically**, whereas `--restart unless-stopped` respects the operator's prior manual `stop` state and stays stopped. Also note a restart policy only activates **after** a container has successfully started and stayed up for at least 10 seconds to prevent tight CPU spin loops (using exponential backoff: 100ms, 200ms, 400ms...).
- **Important Interview Points:** That exact daemon-reboot distinction between `always` and `unless-stopped` is one of the top 5 most-asked Docker CLI questions in DevOps interviews.

```bash
# Recommended production restart policy vs bounded batch retry policy
docker run -d --restart unless-stopped --name nginx-proxy nginx:alpine
docker run -d --restart on-failure:5 --name etl-job my-etl:1.0
```

### Q17. Why do official Docker docs recommend `--mount` over `-v` in `docker run`?

**Difficulty:** Intermediate | **Answer:** While [`-v`](https://docs.docker.com/engine/storage/volumes/#choose-the-v-or---mount-flag) packs source, target, and options into an order-dependent colon string (`src:dst:opts`), [`--mount`](https://docs.docker.com/reference/cli/docker/container/run/#mount) uses explicit, self-documenting comma-separated `key=value` pairs (`type=bind|volume|tmpfs,src=...,dst=...`). Crucially, their behavior differs when a bind-mounted host directory is missing!

- **Technical Explanation:** If `/host/cfg/app.yaml` does not exist on the host, `docker run -v /host/cfg/app.yaml:/etc/app.yaml` **silently creates an empty `root`-owned directory** named `app.yaml` on the host, causing confusing container startup errors ("is a directory"). By contrast, `--mount type=bind,src=/host/cfg/app.yaml,dst=/etc/app.yaml` **fails fast with a clear error** stating the source path does not exist.
- **Important Interview Points:** Highlighting the missing-host-path trap (`-v` creates an empty root directory vs `--mount` fails safely) shows genuine production debugging experience.

```bash
# Explicit --mount bind syntax that fails cleanly if ./config.yaml is missing
docker run -d --name api \
  --mount type=bind,src="$(pwd)/config.yaml",dst=/etc/app/config.yaml,readonly \
  my-api:1.0
```

### Q18. How do you override `ENTRYPOINT` at runtime, and why does `--entrypoint "/bin/sh -c"` fail?

**Difficulty:** Intermediate | **Answer:** Pass [`--entrypoint <executable>`](https://docs.docker.com/reference/cli/docker/container/run/#entrypoint) **before** the image name to replace the image's baked-in `ENTRYPOINT` binary. `--entrypoint` accepts **only a single executable path** (not space-separated arguments), so any arguments to that executable must be placed **after** the image name.

- **Technical Explanation:** Running `docker run --entrypoint "/bin/sh -c" alpine "echo hi"` fails because Docker searches `$PATH` for a single file literally named `"/bin/sh -c"` (with a space in the filename). Furthermore, overriding `--entrypoint` automatically clears any default `CMD` baked into the image, so you supply arguments cleanly after `IMAGE`.
- **Important Interview Points:** Know the exact pattern for running shell commands on rigid CLI-tool images (like `curl`, `jq`, or custom Go binaries): `--entrypoint /bin/sh <image> -c "<commands>"`.

```bash
# Correct: binary in --entrypoint before image; flags/args after image
docker run --rm -it --entrypoint /bin/sh my-locked-app:1.0 -c "env && ls -la"
```

### Q19. Why can't you combine `--rm` and `--restart always` on the same `docker run` command?

**Difficulty:** Intermediate | **Answer:** Ephemeral auto-removal (`--rm`) and automatic crash recovery (`--restart`) are **logically mutually exclusive**: `--rm` instructs Docker to destroy the container immediately upon exit, whereas `--restart` requires the exited container to remain intact so `dockerd` can restart it.

- **Technical Explanation:** If you run `docker run -d --rm --restart always nginx`, the Docker CLI immediately aborts client-side with `Conflicting options: --restart and --rm`. `--rm` is strictly for foreground sessions, ad-hoc debugging containers, or short-lived batch jobs where zero state or restart supervision is desired.
- **Important Interview Points:** Don't guess that one flag silently overrides the other—state clearly that the Docker CLI rejects the command upfront with a conflicting-options validation error.

```bash
# Ephemeral one-off job (--rm) vs supervised long-lived daemon (--restart)
docker run --rm alpine:3.20 date
docker run -d --restart on-failure:3 worker:1.0
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. Why does `cat schema.sql | docker run -it postgres psql` fail in automated scripts?

**Difficulty:** Advanced | **Answer:** When standard input is piped from a file or non-interactive background job, `STDIN` is a **Unix pipe rather than a terminal device**. Passing `-t` (`--tty`) demands a host TTY, causing Docker to abort immediately with **`the input device is not a TTY`**.

- **Technical Explanation:** Even when forced, allocating a TTY (`-t`) enables kernel line discipline transformations (`\n` → `\r\n` CRLF conversion and control-character interpretation like `^C` / `^D`), which corrupts binary streams such as `tar` archives or raw database dumps! Whenever piping data into `docker run` or `docker exec`, pass **`-i` alone** (never `-it`).
- **Important Interview Points:** Distinguishing interactive humans (`-it`) from piped/scripted automation (`-i` only) is a classic hands-on troubleshooting question.

```bash
# Correct: keep STDIN open (-i) WITHOUT allocating a TTY (-t) when piping files
docker run --rm -i --network backend-net postgres:16 \
  psql -h db -U postgres -d appdb < ./schema.sql
```

### Q21. How do `--memory` and `--memory-swap` interact, and what happens if you omit limits?

**Difficulty:** Advanced | **Answer:** Without [`--memory`](https://docs.docker.com/engine/containers/resource_constraints/#memory), a single leaking container can consume **100% of host RAM**, triggering the Linux kernel OOM killer against critical host processes (even `sshd` or `dockerd`). Setting `--memory 512m` caps resident RAM via `cgroups`, while Docker defaults `--memory-swap` to **2× `--memory`** (allowing an extra `512m` of disk swap unless restricted).

- **Technical Explanation:** Because `--memory-swap` represents the **combined sum of RAM + Swap**, setting `--memory 512m --memory-swap 512m` leaves `0` bytes for swap, enforcing a strict 512 MB ceiling with predictable latency instead of disk thrashing. You can also add `--memory-reservation 256m` as a soft limit enforced only when the host experiences memory pressure.
- **Important Interview Points:** Be careful with the math: `--memory 512m --memory-swap 1g` grants 512 MB RAM + 512 MB swap (not 1 GB swap), and equal values (`512m` / `512m`) disable container swap completely.

```bash
# Cap RAM strictly at 512 MiB with zero swap thrashing allowed
docker run -d --name api --memory 512m --memory-swap 512m my-api:1.0
```

### Q22. How does `--cpus` differ from `--cpu-shares` when limiting container CPU usage?

**Difficulty:** Advanced | **Answer:** [`--cpus="1.5"`](https://docs.docker.com/engine/containers/resource_constraints/#cpu) sets a **hard ceiling** via the Linux Completely Fair Scheduler (CFS) bandwidth quota—the container can never exceed 1.5 CPU cores of compute time per 100ms period, even if the host is completely idle. `--cpu-shares` (default `1024`) sets a **soft proportional weight** enforced **only** when multiple containers actively contend for saturated CPUs.

- **Technical Explanation:** Internally, `--cpus="1.5"` configures `--cpu-period=100000` (100ms) and `--cpu-quota=150000` (150ms across cores). Note that CPU throttling **never** kills a container (unlike memory OOM kills)—exceeding `--cpus` simply queues runnable threads until the next 100ms CFS scheduling window, increasing tail latency.
- **Important Interview Points:** Contrast memory exhaustion (**hard OOM `SIGKILL` / `Exit 137`**) against CPU exhaustion (**CFS throttling / higher response latency, zero crashes**).

```bash
# Hard cap at 1.5 cores + soft contention weight of 512 (half default priority)
docker run -d --name worker --cpus="1.5" --cpu-shares 512 worker:1.0
```

### Q23. How do you combine `--read-only`, `--tmpfs`, and `--user` to harden a production container?

**Difficulty:** Advanced | **Answer:** Passing [`--read-only`](https://docs.docker.com/reference/cli/docker/container/run/#read-only) mounts the container's `overlay2` root filesystem read-only so attackers cannot drop binaries or tamper with code, [`--tmpfs`](https://docs.docker.com/engine/storage/tmpfs/) carves out small in-memory writable scratch paths (like `/tmp`) that vanish on stop, and [`--user 10001:10001`](https://docs.docker.com/reference/cli/docker/container/run/#user) prevents UID `0` privilege escalation.

- **Technical Explanation:** Most exploits rely on downloading a payload into `/tmp` or `/var/tmp` and executing it as `root`. Combining `--read-only` with `--tmpfs /tmp:rw,noexec,nosuid,size=64m` blocks both rootfs modification and binary execution from `/tmp`, while numeric `UID:GID` guarantees the kernel verifies non-root identity without needing `/etc/passwd` lookup.
- **Important Interview Points:** Adding `noexec,nosuid,size=64m` options onto `--tmpfs` alongside `--cap-drop=ALL` demonstrates strong defense-in-depth Docker runtime mastery.

```bash
# Hardened container: non-root UID, immutable rootfs, bounded non-executable /tmp in RAM
docker run -d --name secure-api \
  --user 10001:10001 \
  --read-only \
  --tmpfs /tmp:rw,noexec,nosuid,size=64m \
  --cap-drop=ALL \
  my-api:1.0
```

### Q24. Why is passing sensitive credentials via `-e DB_PASSWORD=secret` dangerous, and where do they leak?

**Difficulty:** Advanced | **Answer:** Passing literal secrets in `docker run -e DB_PASSWORD=secret` leaks the credential in at least **three places**: your shell command history (`~/.bash_history`), the host's `/proc` command-line table (`ps aux`) while `docker run` executes, and permanently in plaintext inside `docker inspect` (`Config.Env`) for any user or tool with Docker API access.

- **Technical Explanation:** Furthermore, inside the container, child subprocesses inherit `environ` automatically, and debug crash dumps often serialize `process.env` / `os.environ` straight into logs! Safer single-host patterns mount a `0400`-permission secret file read-only into `/run/secrets/db_password` via `--mount type=bind,readonly` and point the app via `-e DB_PASSWORD_FILE=/run/secrets/db_password`.
- **Important Interview Points:** Mentioning the `*_FILE` pattern supported by official Docker Library images (`POSTGRES_PASSWORD_FILE`, `MYSQL_ROOT_PASSWORD_FILE`) shows practical awareness of how standard images solve `-e` secret exposure.

```bash
# Mount secret file read-only instead of exposing plaintext password in docker inspect
docker run -d --name db \
  --mount type=bind,src=/etc/host-secrets/pg_pass.txt,dst=/run/secrets/pg_pass,ro \
  -e POSTGRES_PASSWORD_FILE=/run/secrets/pg_pass \
  postgres:16-alpine
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q25. A developer runs `docker run nginx:alpine -d -p 8080:80` and receives `exec: "-d": executable file not found in $PATH`. Why did this happen?

**Difficulty:** Beginner | **Answer:** Because `-d -p 8080:80` was written **after** the image name `nginx:alpine`, Docker treated `-d -p 8080:80` as the replacement `CMD` passed to the image's entrypoint rather than as `docker run` flags! Moving `-d -p 8080:80` **before** `nginx:alpine` fixes it immediately.

- **Technical Explanation:** Specifically, `nginx:alpine` has an `ENTRYPOINT ["/docker-entrypoint.sh"]` script that inspects its first argument: when the first argument starts with `-` or isn't `nginx`, it tries to `exec "$@"` directly—causing it to attempt executing a binary named `-d`.
- **Important Interview Points:** Always verify option order first whenever `docker run` complains about an option flag not being a valid executable.

```bash
# Broken: flags placed after image name
# docker run nginx:alpine -d -p 8080:80

# Fixed: all Docker runtime options placed strictly before the image name
docker run -d -p 8080:80 nginx:alpine
```

### Q26. You launched Redis on a Linux VM with `docker run -d -p 6379:6379 redis:7`, enabled `ufw` to block port `6379`, yet external machines can still read Redis without authentication! Why, and how do you fix it?

**Difficulty:** Intermediate | **Answer:** `-p 6379:6379` binds `0.0.0.0:6379` and inserts `DNAT` rules into the Linux `iptables` `PREROUTING` chain, routing external traffic directly to the container's `FORWARD` chain **before `ufw`'s `INPUT` block rules ever inspect the packet**. Recreate the container with `-p 127.0.0.1:6379:6379` (or omit `-p` entirely and use `--network`).

- **Technical Explanation:** If only sibling containers on the same host need Redis, Redis shouldn't publish **any** host port—attach both containers to a custom bridge network (`--network app-net`) and connect to `redis:6379` internally. If host tools need access, binding `127.0.0.1:6379:6379` drops non-loopback packets at the routing layer.
- **Important Interview Points:** Never publish internal database or cache ports on `0.0.0.0`; combine internal bridge networks with `127.0.0.1` host bindings when local host debugging is needed.

```bash
# Replace exposed 0.0.0.0 binding with localhost-only loopback binding
docker stop redis && docker rm redis
docker run -d --name redis -p 127.0.0.1:6379:6379 redis:7-alpine
```

### Q27. You stopped an old container (`docker stop legacy-worker`) two weeks ago, but after patching and rebooting the Linux server last night, `legacy-worker` started running again on its own! Why, and how do you fix it without deleting the container yet?

**Difficulty:** Intermediate | **Answer:** `legacy-worker` was originally created with **`--restart always`**, which instructs the Docker daemon (`dockerd`) on startup to boot **every** container bearing that policy—even containers manually stopped prior to the host reboot. Run `docker update --restart unless-stopped legacy-worker && docker stop legacy-worker` to fix it in-place.

- **Technical Explanation:** Unlike container port mappings or mounts (which are immutable after `docker create`), a container's restart policy can be updated dynamically via `docker update`. Switching to `unless-stopped` records the manual `stop` intent persistently across future daemon restarts while keeping the stopped container around until decommissioning is approved.
- **Important Interview Points:** Pairing the root cause (`--restart always` vs `unless-stopped`) with the zero-recreation fix (`docker update`) shows sharp operational command knowledge.

```bash
# Change restart policy in-place so manual stop persists across future host reboots
docker container update --restart unless-stopped legacy-worker
docker container stop legacy-worker
```

### Q28. Security compliance requires running Nginx with `docker run --read-only nginx:alpine`, but the container crashes immediately with `mkdir() "/var/cache/nginx/client_temp" failed (30: Read-only file system)`. How do you solve this cleanly?

**Difficulty:** Advanced | **Answer:** Keep `--read-only` enabled on the root filesystem and selectively mount ephemeral in-memory **`--tmpfs`** directories (or volumes) at the exact scratch paths Nginx requires at runtime: `/var/cache/nginx`, `/var/run` (for `nginx.pid`), and `/tmp` (or `/etc/nginx/conf.d` if entrypoint templates run).

- **Technical Explanation:** Read-only root filesystems rarely work out-of-the-box for stateful daemons that write PID files, sockets, or temp buffers. Inspecting startup error logs (or running briefly without `--read-only` and checking `docker diff <container>`) reveals every path the process touches during startup so you can carve out minimal `--tmpfs` mounts.
- **Important Interview Points:** Mention using `docker container diff` during testing—it lists every `A` (added) and `C` (changed) file path inside a running container, giving you the exact list of `--tmpfs` paths needed for `--read-only` mode!

```bash
# Run Nginx with an immutable rootfs plus targeted RAM-backed scratch directories
docker run -d --name hardened-nginx -p 8080:80 \
  --read-only \
  --tmpfs /var/cache/nginx:rw,noexec,nosuid,size=64m \
  --tmpfs /var/run:rw,noexec,nosuid,size=16m \
  --tmpfs /etc/nginx/conf.d:rw,noexec,nosuid,size=16m \
  nginx:alpine
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q29. If I start a container WITHOUT `-p` or `-P`, can other containers on the same host still talk to it?

**Difficulty:** Beginner | **Answer:** **Yes!** Port publishing (`-p` / `-P`) is strictly for exposing container ports **outside** to the Docker host and external networks. Containers attached to the same bridge network can reach **every listening port** of sibling containers directly over the virtual Ethernet bridge without `-p`.

- **Technical Explanation:** Inside a shared Docker bridge network (`172.18.0.0/16`), traffic flows directly container-to-container across the Linux kernel `veth` bridge without NAT port translation. Keeping backend databases unpublished (no `-p`) while letting the API container reach `postgres:5432` over `--network app-net` is standard least-privilege architecture.
- **Important Interview Points:** Never publish backend container ports to the host just so another container on the same machine can connect to `localhost:<port>`.

```bash
# Database has NO -p flag, yet api-server reaches db:5432 over app-net
docker run -d --name db --network app-net -e POSTGRES_PASSWORD=secret postgres:16
```

### Q30. How can you pass an environment variable into `docker run` without typing its value in your bash history?

**Difficulty:** Beginner | **Answer:** Pass `-e VAR_NAME` **without `=value`**, which instructs the Docker CLI to read `VAR_NAME` from your current shell's exported environment (e.g., populated via `read -rsp "Password: " DB_PASS && export DB_PASS`) so the secret never appears in `~/.bash_history` or `ps aux` arguments.

- **Technical Explanation:** Keep in mind that while bare `-e DB_PASS` protects **host shell history and `ps aux`**, the resolved value is still sent to `dockerd` and stored inside the container's `Config.Env` (visible via `docker inspect`). For full protection against `docker inspect`, mount a secret file via `--mount` instead.
- **Important Interview Points:** Pointing out both what bare `-e VAR` protects (shell history + CLI args) and what it still exposes (`docker inspect`) demonstrates thorough security understanding.

```bash
# Prompt silently in shell and pass variable into docker run without exposing it in history
read -rsp "Enter API Token: " API_TOKEN && echo
API_TOKEN="$API_TOKEN" docker run --rm -e API_TOKEN my-cli:1.0
```

### Q31. If `nginx:latest` is already cached locally, will `docker run nginx:latest` check Docker Hub for a newer version?

**Difficulty:** Beginner | **Answer:** **No**—by default (`--pull=missing`), `docker run` checks only whether the `nginx:latest` tag exists in local image storage; if present, it launches immediately from the local cache **even if upstream `nginx:latest` was updated weeks ago**. Pass `--pull=always` to force a registry digest check.

- **Technical Explanation:** `:latest` is not magical or auto-updating—it is simply the default string tag applied when no `:tag` is specified. Modern Docker CLI supports `--pull=missing` (default), `--pull=always` (always query registry for newer digest), and `--pull=never` (fail immediately if image is not already cached locally, useful in air-gapped environments).
- **Important Interview Points:** Bust the `:latest` myth clearly: `:latest` neither guarantees the newest upstream image locally without `--pull=always` nor provides reproducible deployments compared to pinned semantic/digest tags (`nginx:1.27-alpine`).

```bash
# Ensure Docker checks registry digest and pulls updates even if tag exists locally
docker run -d --pull=always --name web -p 8080:80 nginx:1.27-alpine
```

</div>

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 05. Containers & Lifecycle](./05_Docker_Containers_and_Lifecycle.md) | [➡️ Next: 07. Dockerfile & BuildKit](./07_Dockerfile_and_BuildKit_Optimization.md)

</div>
