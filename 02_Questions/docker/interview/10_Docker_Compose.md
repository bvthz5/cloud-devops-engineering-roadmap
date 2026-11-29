<div align="center">

# 10. Docker Compose — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 09. Docker Networking](./09_Docker_Networking.md) | [➡️ Next: 11. Registry & Docker Hub](./11_Docker_Registry_and_Docker_Hub.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Compose Architecture & V2** | Purpose of Docker Compose, `docker compose` (V2 Go CLI plugin) vs `docker-compose` (EOL V1 Python), `compose.yaml`, obsolete `version:` |
| **Core `compose.yaml` Schema** | `services`, `image` + `build`, `ports`, `volumes`, `networks`, `restart`, `secrets`, `configs`, `profiles`, `deploy.resources` |
| **Environment & Startup Control** | `environment` vs `env_file` vs `.env` YAML interpolation, `depends_on` startup order vs `condition: service_healthy` + `healthcheck` |
| **All 15 Lifecycle Commands** | `up`, `up -d`, `down` (`-v`), `ps`, `logs`, `logs -f`, `exec`, `run --rm`, `build`, `pull`, `restart`, `stop`, `start`, `config`, `rm` |
| **Scaling, Overrides & Troubleshooting** | `--scale` port conflicts, `-p` / `COMPOSE_PROJECT_NAME`, `compose.override.yaml` & `-f` merging, orphans, stale image/config scenarios |

---

## 📊 Docker Compose V2 vs Legacy V1 Comparison

| Feature / Aspect | **`docker compose` (Compose V2 — Current)** | **`docker-compose` (Compose V1 — Deprecated/EOL)** |
|:---|:---|:---|
| **CLI Invocation** | `docker compose <command>` (space — native Docker CLI plugin) | `docker-compose <command>` (hyphen — standalone binary) |
| **Implementation Language** | Written in **Go**, integrated directly into Docker CLI | Written in **Python** (reached End-of-Life in July 2023) |
| **Canonical Filename** | **`compose.yaml`** (or `compose.yml`; still reads `docker-compose.yml`) | `docker-compose.yml` |
| **Top-Level `version:` Key** | **Obsolete** (Compose Specification ignores it and logs a warning) | Required (`version: "2"`, `"3.8"`, etc.) |
| **Container Naming** | Hyphenated: `<project>-<service>-1` | Underscored: `<project>_<service>_1` |
| **Build Engine & Features** | Native BuildKit, `profiles`, `compose watch`, `--wait`, GPU/resources | Legacy builder, lacked modern Compose Spec features |

---

## 📊 Core `compose.yaml` Keys & CLI Commands Comparison

| `compose.yaml` Key | Purpose | CLI Command | Exact Lifecycle Behavior |
|:---|:---|:---|:---|
| **`services`** | Defines application containers (`api`, `db`, `cache`) | **`docker compose up -d`** | Builds/pulls, creates network/volumes, starts detached; **recreates** changed services |
| **`image` / `build`** | Pulls pre-built image or builds from `Dockerfile` context | **`docker compose down`** | Stops & **removes** containers + project network (**preserves** named volumes unless `-v`) |
| **`ports` / `volumes`** | Publishes host ports & mounts named volumes / bind paths | **`docker compose stop` / `start`** | Halts or resumes existing containers **without** deleting containers or networks |
| **`networks`** | Defines custom isolated bridges (`frontend`, `backend`) | **`docker compose restart`** | Restarts processes inside existing containers (**does NOT** reload `compose.yaml` edits!) |
| **`environment` / `env_file`** | Injects runtime environment variables into containers | **`docker compose exec` vs `run`** | `exec` runs inside an **existing** running container; `run --rm` starts a **new** one-off container |
| **`depends_on` / `healthcheck`** | Controls startup/shutdown dependency & readiness gates | **`docker compose config`** | Validates YAML, interpolates `.env` vars, merges `-f` files, outputs final config |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is Docker Compose, and why do teams use it?

**Difficulty:** Beginner | **Answer:** **[Docker Compose](https://docs.docker.com/compose/)** is a declarative tool for defining and running multi-container Docker applications on a single host using a YAML file (`compose.yaml`), replacing error-prone multi-line `docker run` scripts with a single `docker compose up` workflow.

### Q2. What is the standard filename in Compose V2, and is `version: '3.8'` still required?

**Difficulty:** Beginner | **Answer:** **[`compose.yaml`](https://docs.docker.com/compose/intro/compose-application-model/)** is the preferred modern filename (though `docker-compose.yml` remains supported for backward compatibility), and the top-level **`version:`** field is **obsolete**—Docker Compose V2 ignores it and prints a deprecation warning.

### Q3. What is the difference between `docker compose` (with a space) and `docker-compose` (with a hyphen)?

**Difficulty:** Beginner | **Answer:** **`docker compose`** is **[Compose V2](https://docs.docker.com/compose/releases/migrate/)**, a fast Go-based plugin bundled directly with the Docker CLI, whereas **`docker-compose`** was the legacy Python-based V1 standalone binary that reached End-of-Life in 2023.

### Q4. Does `docker compose down` delete named volumes and database data by default?

**Difficulty:** Beginner | **Answer:** **No**—**[`docker compose down`](https://docs.docker.com/reference/cli/docker/compose/down/)** stops and removes containers and the project's networks, while **preserving named volumes** safely on disk unless you explicitly pass **`docker compose down -v`** (`--volumes`).

### Q5. What does `docker compose config` do?

**Difficulty:** Beginner | **Answer:** **[`docker compose config`](https://docs.docker.com/reference/cli/docker/compose/config/)** validates syntax, substitutes `.env` variables, merges any override files (`-f`), and prints the final resolved YAML configuration without starting any containers.

### Q6. How do services defined in the same `compose.yaml` communicate with each other?

**Difficulty:** Beginner | **Answer:** Compose automatically creates a dedicated user-defined bridge network (`<project>_default`) and registers every **service name** (such as `db` or `redis`) in Docker's embedded DNS (`127.0.0.11`), so services connect directly via `redis:6379` using internal container ports.

### Q7. What is the difference between `docker compose stop` and `docker compose down`?

**Difficulty:** Beginner | **Answer:** **[`docker compose stop`](https://docs.docker.com/reference/cli/docker/compose/stop/)** sends `SIGTERM` to halt running containers while keeping their writable layers and networks intact for a fast `docker compose start`, whereas **`docker compose down`** stops **and deletes** both the containers and the project network.

### Q8. How do you view and follow real-time logs for one specific Compose service?

**Difficulty:** Beginner | **Answer:** Run **[`docker compose logs -f <service_name>`](https://docs.docker.com/reference/cli/docker/compose/logs/)** (optionally adding `--tail=100` and `-t` for timestamps) to stream live `stdout`/`stderr` output solely from that service's containers.

---

## 🟢 Part 2: Beginner Interview Questions

### Q9. Explain the core top-level blocks of a modern `compose.yaml` file.

**Difficulty:** Beginner | **Answer:** A modern **[`compose.yaml`](https://docs.docker.com/reference/compose-file/)** organizes multi-container infrastructure into five primary top-level blocks: **`services`** (container definitions), **`networks`** (custom bridges), **`volumes`** (persistent managed storage), **`configs`** (non-sensitive config files), and **`secrets`** (sensitive credentials).

- **Technical Explanation:** Only `services` is mandatory for a basic stack; if `networks` is omitted, Compose provisions `<project>_default` automatically. By contrast, any named volume mounted inside a service (such as `pgdata:/var/lib/postgresql/data`) **must** also be declared under the top-level `volumes:` key, unlike host bind mounts (`./src:/app/src`).
- **Important Interview Points:** Forgetting to declare a named volume in top-level `volumes:` causes an immediate schema validation error in `docker compose up`.

```yaml
services:
  api:
    build: .
    ports: ["8080:8080"]
  db:
    image: postgres:16-alpine
    volumes: ["pgdata:/var/lib/postgresql/data"]

volumes:
  pgdata:
```

### Q10. What happens when a service specifies both `build:` and `image:` in `compose.yaml`?

**Difficulty:** Beginner | **Answer:** When both **[`build:`](https://docs.docker.com/reference/compose-file/build/)** and **`image:`** are defined on a service, Docker Compose builds the `Dockerfile` from the `build` context and **tags the resulting local image** with the exact `image:` repository:tag name instead of auto-generating `<project>-<service>:latest`.

- **Technical Explanation:** If `image: myorg/api:1.2` already exists locally or in a registry, plain `docker compose up` reuses it unless you pass `--build` (or set `pull_policy: build`). Combining both keys also allows running `docker compose build` followed by `docker compose push` to publish the built artifact straight to a registry.
- **Important Interview Points:** Remember that once an image is built locally, subsequent `docker compose up` runs **do not** automatically rebuild `Dockerfile` changes unless `--build` is passed.

```yaml
services:
  api:
    build:
      context: ./backend
      dockerfile: Dockerfile
    image: myorg/backend-api:1.2.0
```

### Q11. Compare `docker compose up`, `up -d`, `start`, and `restart`.

**Difficulty:** Beginner | **Answer:** **[`docker compose up`](https://docs.docker.com/reference/cli/docker/compose/up/)** builds/pulls images, creates networks/volumes, and attaches logs in the foreground (`Ctrl+C` stops them), while **`up -d`** runs everything detached in the background; **`start`** only boots existing stopped containers, and **`restart`** bounces running container processes **without** applying `compose.yaml` edits.

- **Technical Explanation:** `docker compose up -d` is declarative and idempotent: it computes a configuration hash for each service and recreates **only** the services whose `compose.yaml` definition changed, leaving unchanged database containers untouched. Neither `start` nor `restart` creates missing containers or picks up modified ports, volumes, or environment variables.
- **Important Interview Points:** Always state that applying `compose.yaml` changes requires `docker compose up -d`, **not** `docker compose restart`.

```bash
# Start stack in background, then apply a compose.yaml edit only to changed services
docker compose up -d
docker compose up -d --no-deps api
```

### Q12. Compare `docker compose exec` and `docker compose run --rm` with practical examples.

**Difficulty:** Beginner | **Answer:** **[`docker compose exec`](https://docs.docker.com/reference/cli/docker/compose/exec/)** spawns a new command or shell inside an **already running** service container, whereas **[`docker compose run --rm`](https://docs.docker.com/reference/cli/docker/compose/run/)** launches a **brand-new ephemeral container** using that service's image, network, and volumes, deleting it automatically on exit.

- **Technical Explanation:** Use `exec` for live debugging (`docker compose exec db psql -U postgres`). Use `run --rm` for one-off administrative tasks like database schema migrations, test suites, or dependency installs—importantly, `docker compose run` intentionally **does not publish** the service's `ports:` by default (unless `--service-ports` is passed) so it never collides with an already running `api` container!
- **Important Interview Points:** Mentioning why `docker compose run` skips `ports:` mapping by default (preventing host port collisions during migrations) is an instant standout point.

```bash
# Open interactive shell in running 'db' vs run one-off schema migration in new container
docker compose exec db psql -U appuser -d appdb
docker compose run --rm api python manage.py migrate
```

### Q13. Explain `docker compose ps`, `logs`, `build`, `pull`, and `rm` in daily Compose operations.

**Difficulty:** Beginner | **Answer:** **`ps`** lists project containers and health/port states; **`logs`** inspects aggregated or per-service logs; **`build`** compiles `build:` services (`--no-cache`); **`pull`** fetches updated registry images for `image:` services; and **`rm`** deletes **stopped** service containers (`docker compose rm -fsv` stops and removes with anonymous volumes).

- **Technical Explanation:** Unlike global `docker ps`, running `docker compose ps` scopes output exclusively to the current Compose project (`-a` includes exited one-off or crashed containers). Pairing `docker compose pull && docker compose up -d` is the standard single-host rolling update command when tags move upstream.
- **Important Interview Points:** Distinguish `docker compose ps` (project-scoped) from `docker ps` (host-wide across all projects).

```bash
# Pull latest images, recreate updated containers, verify health, and tail logs
docker compose pull && docker compose up -d
docker compose ps
docker compose logs -f --tail=50
```

### Q14. How do `restart` policies work in `compose.yaml`?

**Difficulty:** Beginner | **Answer:** Compose supports four **[`restart`](https://docs.docker.com/reference/compose-file/services/#restart)** policies per service: **`"no"`** (default—never restart), **`always`** (always restart on exit and after `dockerd` reboot), **`on-failure[:max-retries]`** (restart only on non-zero exit codes), and **`unless-stopped`** (restart always unless manually stopped prior to a daemon restart).

- **Technical Explanation:** Note that in YAML 1.1/1.2 parsers, unquoted `no` can occasionally be misinterpreted by external YAML linters as boolean `false`, so quoting `"no"` is good hygiene. Production long-running services on single-host Docker deployments almost universally use `restart: unless-stopped`.
- **Important Interview Points:** Contrast `always` (restarts even a manually `docker stop`-ped container after a Linux host reboot) with `unless-stopped` (respects manual stops across host reboots).

```yaml
services:
  worker:
    image: myorg/worker:1.0
    restart: unless-stopped
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q15. Explain the exact difference between `.env`, `env_file:`, and `environment:` in Docker Compose.

**Difficulty:** Intermediate | **Answer:** The project root **`.env`** file supplies variables for **YAML interpolation (`${TAG}`)** inside `compose.yaml` itself before containers are created, whereas **`env_file:`** and **`environment:`** inject runtime environment variables **inside the container OS process**.

- **Technical Explanation:** Putting `POSTGRES_TAG=16` in `.env` lets `image: postgres:${POSTGRES_TAG}` resolve in `compose.yaml`, without automatically exposing `POSTGRES_TAG` inside every container's `env`. Inside a container, runtime precedence from highest to lowest is: `docker compose run -e` > `environment:` > `env_file:` > `Dockerfile` `ENV`.
- **Important Interview Points:** Confusing `.env` (YAML substitution input) with `env_file:` (container runtime injection) is one of the most common Compose interview pitfalls—always verify resolved values with `docker compose config`.

```yaml
services:
  api:
    image: myorg/api:${APP_VERSION:-1.0.0} # Interpolated from host shell or project .env
    env_file: ["./config/api.env"]         # Bulk-injected into container process
    environment:
      LOG_LEVEL: info                      # Overrides same key in env_file
```

### Q16. Why doesn't `depends_on: [db]` guarantee database readiness, and how do you fix it properly?

**Difficulty:** Intermediate | **Answer:** Basic `depends_on` waits only until the `db` **container process starts (`PID 1` running)**, not until PostgreSQL or MySQL finishes initializing TCP sockets; combining **`healthcheck`** on `db` with **`depends_on` -> `condition: service_healthy`** forces Compose to wait until the database genuinely accepts connections.

- **Technical Explanation:** A database container transitions to `Running` within milliseconds while still running initial entrypoint SQL scripts or WAL recovery for several seconds, causing a fast-starting `api` container to crash with `Connection refused`. Adding `condition: service_completed_successfully` also lets `api` wait for a one-off `migrations` service to exit `0` before booting!
- **Important Interview Points:** Mention all three modern `depends_on` conditions in Compose V2: `service_started` (default), `service_healthy`, and `service_completed_successfully`.

```yaml
services:
  db:
    image: postgres:16-alpine
    environment: { POSTGRES_PASSWORD: secret }
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      timeout: 3s
      retries: 5
  api:
    build: .
    depends_on:
      db:
        condition: service_healthy
```

### Q17. How does Docker Compose namespace resources via Project Names (`-p` / `COMPOSE_PROJECT_NAME`)?

**Difficulty:** Intermediate | **Answer:** Compose prefixes every created container, network, and volume with a **project name**—defaulting to the lowercase parent directory name—which you can lock explicitly using top-level **`name:`** in `compose.yaml`, **`-p <project>`** on the CLI, or **`COMPOSE_PROJECT_NAME`**.

- **Technical Explanation:** Because isolation relies on this prefix (`myapp-api-1`, `myapp_default`, `myapp_pgdata`), running two isolated environments (`dev` and `qa`) from the exact same `compose.yaml` on one host works cleanly via `docker compose -p app-dev up -d` and `docker compose -p app-qa up -d` (provided host ports differ). Conversely, renaming a project folder without setting `name:` causes Compose to treat existing volumes and containers as a different project!
- **Important Interview Points:** Setting top-level `name: billing-stack` inside `compose.yaml` prevents git clone directory names from changing volume/network names across developer machines.

```bash
# Run two completely isolated Compose stacks from one compose.yaml using -p
docker compose -p staging up -d
docker compose -p staging ps
```

### Q18. How do `compose.override.yaml` and multiple `-f` Compose files merge configurations?

**Difficulty:** Intermediate | **Answer:** By default, running `docker compose up` automatically loads **`compose.yaml` plus `compose.override.yaml`** (if present) for local dev tweaks, while passing explicit **`-f compose.yaml -f compose.prod.yaml`** disables auto-override loading and merges files in strict left-to-right order.

- **Technical Explanation:** During merging, later files override single-value scalar keys (`image`, `command`, `restart`) from earlier files, while multi-value collections (`ports`, `volumes`, `environment`) are merged/appended together. Always inspect the merged result with `docker compose -f compose.yaml -f compose.prod.yaml config` before deploying.
- **Important Interview Points:** Remember that specifying *any* `-f` flag stops Compose from reading `compose.override.yaml` automatically—keeping production clean of local bind mounts and debug ports.

```bash
# Merge base architecture with production overrides and verify merged YAML
docker compose -f compose.yaml -f compose.prod.yaml config
docker compose -f compose.yaml -f compose.prod.yaml up -d
```

### Q19. What are Docker Compose `profiles`, and how do they simplify optional services?

**Difficulty:** Intermediate | **Answer:** Assigning **[`profiles:`](https://docs.docker.com/compose/how-tos/profiles/)** (such as `profiles: ["debug", "tools"]`) to optional services like `pgadmin`, `mailpit`, or test runners keeps them skipped during normal `docker compose up` unless explicitly activated via **`--profile <name>`** or `COMPOSE_PROFILES`.

- **Technical Explanation:** Core services (`api`, `db`) omit the `profiles` key so they always start by default. When debugging locally, running `docker compose --profile debug up -d` starts core services *plus* all services tagged with `debug` in a single unified `compose.yaml` without maintaining separate YAML files.
- **Important Interview Points:** Services without `profiles:` always start; services *with* `profiles:` start **only** when their profile is active (or directly targeted on the CLI).

```bash
# Start core stack + optional admin/debug tools tagged with profiles: ["debug"]
docker compose --profile debug up -d
```

### Q20. How do you scale a service with `--scale`, and why do static host port mappings break scaling?

**Difficulty:** Intermediate | **Answer:** Run **`docker compose up -d --scale worker=3`** (or configure `deploy.replicas: 3`) to launch three parallel instances (`project-worker-1..3`), ensuring the scaled service either **omits host `ports:`** or uses a **host port range** (`"8080-8085:80"`) so replicas do not collide on the same host port.

- **Technical Explanation:** If a service maps `"8080:80"`, replica 1 grabs host `0.0.0.0:8080` and replica 2 immediately fails with `Bind for 0.0.0.0:8080 failed: port is already allocated`. In real Compose architectures, scaled `api` replicas expose port `80` internally only (`expose: ["80"]`) while a single unscaled `nginx` reverse-proxy container publishes `80:80` and load-balances across `http://api:80` via Docker's embedded DNS.
- **Important Interview Points:** Never set `container_name:` or a single static host port (`8080:80`) on any service intended to scale beyond `1` replica!

```bash
# Scale stateless background workers to 4 instances cleanly
docker compose up -d --scale worker=4
```

### Q21. How do `secrets` and `configs` work in standalone Docker Compose, and why are they safer than `environment:`?

**Difficulty:** Intermediate | **Answer:** Compose **[`secrets`](https://docs.docker.com/compose/how-tos/use-secrets/)** mount sensitive files (from a host file or host environment variable) read-only inside the container at **`/run/secrets/<secret_name>`**, preventing credentials from leaking in plaintext via `docker inspect`, `ps`, crash dumps, or child process environments.

- **Technical Explanation:** Official images like `postgres`, `mysql`, and `mariadb` natively support the `_FILE` convention (`POSTGRES_PASSWORD_FILE: /run/secrets/db_password`), reading the secret straight from the mounted file at startup. Similarly, top-level `configs:` mounts read-only configuration files (like `nginx.conf`) into specific container paths cleanly.
- **Important Interview Points:** Mention both security leakage of `environment:` (`docker inspect` shows every env var to anyone with Docker socket access) and the official `*_FILE` pattern.

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_PASSWORD_FILE: /run/secrets/db_pass
    secrets: ["db_pass"]

secrets:
  db_pass:
    file: ./secrets/db_password.txt
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q22. How do you design strict 3-tier network isolation (`frontend` + `internal: true` `backend`) in `compose.yaml`?

**Difficulty:** Advanced | **Answer:** Define two custom networks in `compose.yaml`—`frontend` (standard bridge) and `backend` (**`internal: true`**)—attach `proxy` only to `frontend`, `db` only to `backend`, and `api` to **both** `frontend` and `backend`.

- **Technical Explanation:** Because `proxy` and `db` share zero common networks, Docker's kernel isolation rules drop any direct packet from a compromised web proxy toward the database, nor can `proxy` even resolve `db` in DNS. Setting `internal: true` on `backend` additionally strips default NAT internet routing from `db` so data cannot be exfiltrated outbound.
- **Important Interview Points:** This exact `compose.yaml` pattern is frequently requested on whiteboards to test practical least-privilege Docker design.

```yaml
services:
  proxy:
    image: nginx:1.27-alpine
    ports: ["80:80"]
    networks: ["frontend"]
  api:
    build: ./api
    networks: ["frontend", "backend"]
  db:
    image: postgres:16-alpine
    networks: ["backend"]

networks:
  frontend: {}
  backend:
    internal: true
```

### Q23. How do you enforce CPU, memory, and PID quotas in modern `compose.yaml` on standalone Docker Engine?

**Difficulty:** Advanced | **Answer:** In Compose V2, configure **`deploy.resources.limits`** (`cpus`, `memory`, `pids`) and **`deploy.resources.reservations`** directly inside each service block—Compose V2 enforces these cgroup limits natively during standard `docker compose up` without needing Swarm mode!

- **Technical Explanation:** Historically in legacy Compose V1 (`version: "3"`), `deploy.resources` was ignored outside `docker stack deploy`, forcing users back to `version: "2.4"` keys (`mem_limit`, `cpus`). Modern Compose Specification unifies both, translating `deploy.resources.limits` directly into Linux cgroup ceilings (`--cpus`, `--memory`, `--pids-limit`).
- **Important Interview Points:** Calling out that Compose V2 honors `deploy.resources.limits` natively in non-Swarm `docker compose up` corrects an outdated V1 myth many engineers still repeat.

```yaml
services:
  api:
    image: myorg/api:1.0
    deploy:
      resources:
        limits:
          cpus: "1.50"
          memory: 512M
          pids: 150
        reservations:
          memory: 256M
```

### Q24. What are "orphan containers" in Docker Compose, and how do you handle them safely?

**Difficulty:** Advanced | **Answer:** An **orphan container** is a container carrying the current Compose project's label (`com.docker.compose.project`) whose service name was **renamed or deleted** from `compose.yaml`; passing **`--remove-orphans`** to `docker compose up -d` or `docker compose down` cleans them up automatically.

- **Technical Explanation:** If you rename service `redis` to `valkey` in `compose.yaml` and run `docker compose up -d`, `project-redis-1` keeps running in the background holding ports or RAM while Compose warns `Found orphan containers`. However, if you intentionally run multiple split Compose files sharing one `-p` project name, passing `--remove-orphans` on one file will delete containers belonging to the other file!
- **Important Interview Points:** Know both why orphans appear (renaming/removing services in YAML) and the multi-file shared `-p` caveat with `--remove-orphans`.

```bash
# Recreate stack and prune leftover containers from removed/renamed services
docker compose up -d --remove-orphans
```

### Q25. Explain `--wait` and `develop.watch` (`docker compose watch`) in modern Compose V2 workflows.

**Difficulty:** Advanced | **Answer:** Passing **`docker compose up -d --wait`** blocks the CLI until all services reach `running` **and** `healthy` (ideal for automated test scripts), while **`develop.watch`** (`docker compose watch`) syncs edited source files (`action: sync`) or triggers automatic image rebuilds (`action: rebuild`) when lockfiles change.

- **Technical Explanation:** Unlike bind-mounting an entire project directory (which frequently overwrites container-compiled Linux `node_modules` with macOS/Windows host files), `docker compose watch` syncs `src/` edits cleanly while running `rebuild` only when `package.json` or `requirements.txt` changes. Meanwhile, `up -d --wait --wait-timeout 60` exits non-zero if any healthcheck fails to turn `healthy` within 60 seconds.
- **Important Interview Points:** Mentioning `docker compose up -d --wait` for deterministic readiness checks shows crisp, up-to-date Compose V2 fluency.

```bash
# Start stack in background and block CLI until every healthcheck passes
docker compose up -d --wait --wait-timeout 60
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q26. Scenario: You changed `API_URL` and added a volume in `compose.yaml`, then ran `docker compose restart api`, yet `docker compose exec api env` still shows the old value. Why?

**Difficulty:** Beginner | **Answer:** **`docker compose restart`** only stops and starts the existing container instance using the metadata frozen when that container was originally created; you must run **`docker compose up -d api`** so Compose detects the YAML diff and **recreates** the container.

- **Technical Explanation:** In Docker Engine, container creation parameters (environment variables, mounts, port bindings, networks) are immutable on a container object unless recreated. `docker compose up -d` compares the stored `com.docker.compose.config-hash` label on `project-api-1` against the current `compose.yaml`, cleanly replacing only `api`.
- **Important Interview Points:** Distinguish process restart (`docker compose restart`, picks up bind-mounted config file edits on disk) from container recreation (`docker compose up -d`, required for `compose.yaml` edits).

```bash
# Recreate 'api' alone with updated compose.yaml settings without touching 'db'
docker compose up -d --no-deps api
```

### Q27. Scenario: You fixed a bug in your Python/Go source code (copied via `COPY . .` in `Dockerfile`), ran `docker compose up -d`, and the bug is still running! Why?

**Difficulty:** Beginner | **Answer:** Once a service's local image exists, `docker compose up -d` **reuses the cached image** rather than rebuilding the `Dockerfile` on every startup; run **`docker compose up -d --build`** (or `docker compose build api && docker compose up -d api`) to rebuild and recreate the container.

- **Technical Explanation:** Without a bind mount, source code lives inside immutable image layers built at `docker build` time. Compose V2 also supports `pull_policy: build` inside `compose.yaml` if you want `docker compose up` to rebuild local source unconditionally every time.
- **Important Interview Points:** Pair `--build` with `--force-recreate` only when testing non-deterministic steps; normally `--build` automatically triggers recreation whenever the image ID changes.

```bash
# Force image rebuild from Dockerfile and recreate updated containers immediately
docker compose up -d --build
```

### Q28. Scenario: On a fresh machine, `docker compose up -d` starts `db` and `backend`, `backend` immediately exits `1` (`Connection refused` on `db:5432`), and running `docker compose start backend` 10 seconds later works. How do you fix this permanently?

**Difficulty:** Intermediate | **Answer:** Add a native readiness **`healthcheck`** (`pg_isready` or `mysqladmin ping`) to `db` with sufficient `start_period`/`retries`, set **`depends_on: db: condition: service_healthy`** on `backend`, and configure `restart: on-failure:5` plus connection retry backoff in the app.

- **Technical Explanation:** On a fresh volume (`first boot`), PostgreSQL initializes `initdb` and creates databases before listening on TCP `5432`, which takes several seconds longer than warm restarts. Relying on both `service_healthy` (startup sequencing) **and** application-level connection retries handles both initial cold boots and transient mid-runtime database restarts gracefully.
- **Important Interview Points:** Interviewers love hearing defense-in-depth: `condition: service_healthy` handles boot ordering, while app retry logic + `restart: unless-stopped` handles runtime DB hiccups after startup!

```yaml
# Add start_period so slow first-time DB initialization isn't counted as failed retries
healthcheck:
  test: ["CMD-SHELL", "pg_isready -U appuser -d appdb"]
  start_period: 15s
  interval: 5s
  retries: 5
```

### Q29. Scenario: A developer ran `docker compose down -v` to "reset stuck containers" and wiped out their local seeded Postgres database. Why did that happen, and how can critical volumes be guarded?

**Difficulty:** Intermediate | **Answer:** The `-v` (`--volumes`) flag instructed `docker compose down` to **permanently delete all project-managed named volumes** declared under `volumes:` alongside anonymous volumes; marking critical pre-created volumes as **`external: true`** prevents `docker compose down -v` from deleting them.

- **Technical Explanation:** Compose refuses to delete any volume declared with `external: true` because its lifecycle is managed outside `compose.yaml` via `docker volume create prod_seed_pgdata`. For normal container resets without data loss, developers should run plain `docker compose down` (without `-v`) or `docker compose up -d --force-recreate`.
- **Important Interview Points:** Highlight both the danger of reflexive `down -v` muscle memory and how `external: true` acts as a deletion safeguard in Compose.

```yaml
volumes:
  pgdata:
    external: true
    name: shared_seeded_pgdata
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q30. What is the difference between a `Dockerfile` and `compose.yaml`, and do you need both?

**Difficulty:** Beginner | **Answer:** A **`Dockerfile`** is an imperative build recipe that packages **one single application image**, whereas **`compose.yaml`** is a declarative runtime manifest that orchestrates **multiple containers, networks, and volumes together** (referencing pre-built registry images, local `Dockerfile`s, or both).

- **Technical Explanation:** You do not need a `Dockerfile` to run off-the-shelf services like `postgres` and `redis` in `compose.yaml`, and you still need a `Dockerfile` whenever Compose builds your custom application code via `build: .`.
- **Important Interview Points:** Summarize cleanly in one line: *`Dockerfile` builds an image; Docker Compose runs and connects a multi-container stack.*

### Q31. How do `${VAR:-default}` and `${VAR:?err}` work in `compose.yaml` variable substitution?

**Difficulty:** Intermediate | **Answer:** **`${VAR:-default}`** substitutes `default` whenever `VAR` is unset or empty, whereas **`${VAR:?error_message}`** immediately aborts `docker compose` with `error_message` if a mandatory variable (like `DB_PASSWORD`) is missing or empty.

- **Technical Explanation:** Using `${DB_PASSWORD:?DB_PASSWORD must be set in .env}` prevents Compose from silently booting containers with blank credentials when a developer forgets to copy `.env.example` to `.env`. To write a literal dollar sign inside `compose.yaml` (for example, in a regex or password hash), escape it by doubling: `$$`.
- **Important Interview Points:** Knowing `${VAR:-fallback}`, `${VAR:?mandatory}`, and `$$` literal escaping solves virtually every YAML variable bug in interviews.

```yaml
services:
  db:
    image: postgres:${PG_TAG:-16-alpine}
    environment:
      POSTGRES_PASSWORD: ${DB_PASSWORD:?Set DB_PASSWORD in .env first}
```

### Q32. Can Docker Compose be used in production, and what are its architectural limits?

**Difficulty:** Intermediate | **Answer:** Yes, Docker Compose V2 is widely used for **single-host production deployments** (internal tools, edge appliances, small-to-medium apps), paired with `restart: unless-stopped`, `healthcheck`, `deploy.resources.limits`, and explicit image digests/tags—its primary boundary is that it manages **a single Docker Engine host** without multi-node failover or automated cross-server scheduling.

- **Technical Explanation:** On a single Linux server, `docker compose -f compose.yaml -f compose.prod.yaml up -d` provides deterministic networking, persistent volumes, secret mounts, and resource limits cleanly without cluster operational overhead.
- **Important Interview Points:** Give a balanced engineering answer: Compose is completely legitimate for single-node workloads, whereas multi-host high availability requires a multi-node orchestrator.

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 09. Docker Networking](./09_Docker_Networking.md) | [➡️ Next: 11. Registry & Docker Hub](./11_Docker_Registry_and_Docker_Hub.md)

</div>

</div>
