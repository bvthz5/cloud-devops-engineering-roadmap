<div align="center">

# 15. Docker Cleanup & Disk Management — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 14. Advanced Docker Internals](./14_Advanced_Docker_Internals.md) | [➡️ Next: 16. Troubleshooting Scenarios](./16_Docker_Troubleshooting_Scenarios.md)

</div>

---

<div align="justify">

## 📊 Topic Classification & Overview

| Part | Section | Question Range | Primary Focus |
| :--- | :--- | :--- | :--- |
| **Part 1** | ⚡ Quick Revision | `Q1 – Q7` | `docker system df`, dangling vs unused images, stopped containers, volumes, BuildKit cache |
| **Part 2** | 🟢 Beginner | `Q8 – Q12` | Reading `RECLAIMABLE`, `rm -v`, granular `container`/`image`/`network` prune commands |
| **Part 3** | 🟡 Intermediate | `Q13 – Q18` | `system prune` vs `-a` vs `--volumes`, anonymous vs named volume prune, `until`/`label` filters, log rotation |
| **Part 4** | 🔴 Advanced | `Q19 – Q22` | Hidden `/var/lib/docker` space hogs, BuildKit GC policies, truncating live `json.log`, moving `data-root` |
| **Part 5** | 🛠️ Scenario-Based | `Q23 – Q25` | Disk still 95% full after `system prune`, stopped DB `--volumes` disaster, safe live production cleanup |
| **Part 6** | ⭐ FAQs | `Q26 – Q28` | Why Docker never auto-deletes data, `local` vs `json-file` driver, manual `/var/lib/docker` deletion trap |

---

## 🧹 `docker prune` Commands & Data Risk Matrix

| Command | Exact Objects Removed | Affects Running Containers? | Production Data Loss Risk |
| :--- | :--- | :--- | :--- |
| **`docker container prune`** | All stopped (`Exited` / `Created`) containers & their `upperdir` + logs | ❌ No | 🟢 **Low** (unless someone expected to `docker start` a stopped stateful container) |
| **`docker image prune`** | **Dangling images only** (`<none>:<none>` untagged layers) | ❌ No | 🟢 **Safe** (frees orphaned intermediate/superseded layers) |
| **`docker image prune -a`** | **All unused images** not referenced by at least one existing container | ❌ No | 🟡 **Medium** (deletes cached base/rollback images; forces slower re-pulls) |
| **`docker network prune`** | User-defined networks with zero attached containers | ❌ No | 🟢 **Safe** (default `bridge`, `host`, `none` are never removed) |
| **`docker builder prune`** | Unused BuildKit build cache entries (`-a` clears all build cache) | ❌ No | 🟢 **Safe** (only slows down the next `docker build`) |
| **`docker volume prune`** | Unused **anonymous** volumes by default (`-a` / `--all` removes unused **named** volumes too!) | ❌ No | 🔴 **High** (`-a` permanently destroys unmounted database/stateful data!) |
| **`docker system prune`** | Stopped containers + unused networks + dangling images + dangling build cache | ❌ No | 🟢 **Low-Medium** (volumes and tagged unused images are preserved) |
| **`docker system prune -a --volumes`** | Everything in `system prune` **PLUS** all unused tagged images **AND** unused volumes | ❌ No | 🚨 **CRITICAL** (wipes any volume whose DB container happens to be stopped!) |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. How do you check how much disk space Docker is consuming across categories?

**Difficulty:** Beginner | **Answer:** Run [`docker system df`](https://docs.docker.com/reference/cli/docker/system/df/) for a high-level summary of **Images**, **Containers**, **Local Volumes**, and **Build Cache**, or `docker system df -v` for a detailed per-image, per-container, and per-volume disk breakdown.

### Q2. What is the difference between a dangling image and an unused image in Docker?

**Difficulty:** Beginner | **Answer:** A [**dangling image**](https://docs.docker.com/engine/manage-resources/pruning/#prune-images) is completely untagged (`<none>:<none>`) because a newer build overwrote its tag, whereas an **unused image** still has a valid `repository:tag` (like `postgres:16`) but currently has zero running or stopped containers using it.

### Q3. Do stopped (`Exited` or `Created`) containers still consume disk space on the Linux host?

**Difficulty:** Beginner | **Answer:** Yes—until removed with [`docker rm`](https://docs.docker.com/reference/cli/docker/container/rm/) or `docker container prune`, every stopped container retains its writable `overlay2` `upperdir` filesystem changes plus its unrotated `*-json.log` stdout/stderr log file under `/var/lib/docker/containers/<id>/`.

### Q4. How do you list orphaned (dangling) Docker volumes not attached to any container?

**Difficulty:** Beginner | **Answer:** Run [`docker volume ls -f dangling=true`](https://docs.docker.com/engine/manage-resources/pruning/#prune-volumes) to list all local volumes currently not referenced by any running or stopped container.

### Q5. Why does BuildKit build cache grow continuously on build servers, and how do you inspect it?

**Difficulty:** Beginner | **Answer:** BuildKit preserves layer snapshots and `--mount=type=cache` directories across builds to accelerate rebuilds; you inspect its exact size with [`docker builder du`](https://docs.docker.com/reference/cli/docker/builder/du/) (or `docker buildx du`) and reclaim space with `docker builder prune`.

### Q6. Why are Docker volumes excluded by default when you run `docker system prune`?

**Difficulty:** Beginner | **Answer:** [`docker system prune`](https://docs.docker.com/reference/cli/docker/system/prune/) deliberately omits volumes by default because volumes hold persistent stateful data (like databases), and automatically deleting volumes while a database container is temporarily stopped for maintenance would cause irreversible data loss.

### Q7. How do you prevent container stdout/stderr logs from filling up `/var/lib/docker`?

**Difficulty:** Beginner | **Answer:** Configure [log rotation](https://docs.docker.com/engine/logging/drivers/json-file/) globally in `/etc/docker/daemon.json` (or per container via `--log-opt max-size=10m --log-opt max-file=3`) so Docker automatically rolls and deletes old log chunks instead of letting `*-json.log` grow infinitely.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. How do you interpret `SIZE` vs `RECLAIMABLE` in `docker system df` output?

**Difficulty:** Beginner | **Answer:** In [`docker system df`](https://docs.docker.com/reference/cli/docker/system/df/), **`SIZE`** shows total physical disk space consumed by deduplicated layers/volumes/containers, while **`RECLAIMABLE`** shows the exact byte count (and percentage) that can be safely freed right now without touching active containers.

- **Technical Explanation:** Because multiple images share common base layers (`alpine`, `debian`), `docker images` exaggerates total disk usage if summed manually. `docker system df` calculates true deduplicated storage on `/var/lib/docker` and subtracts any layers locked by running or stopped containers when reporting `RECLAIMABLE`.
- **Important Interview Points:** Always run `docker system df` **first** during any disk-full incident before running any `prune` command so you know whether Images, Containers, Volumes, or Build Cache is the real culprit.

```bash
# Summary view vs granular per-item disk audit
docker system df
docker system df -v
```

### Q9. How are `<none>:<none>` dangling images created, and how do you safely remove only them?

**Difficulty:** Beginner | **Answer:** Whenever you run `docker build -t myapp:latest .` multiple times, the newly built image steals the `myapp:latest` tag, leaving the previous image's unshared layers untagged as `<none>:<none>`. Running [`docker image prune`](https://docs.docker.com/reference/cli/docker/image/prune/) removes **only** those untagged dangling images.

- **Technical Explanation:** If an older untagged image is still used by a running or stopped container, Docker protects its layers and refuses to delete it until that container is removed. You can view dangling images explicitly beforehand using `docker images -f "dangling=true"`.
- **Important Interview Points:** Note that multi-stage builds or pulled multi-arch digests can occasionally show `<none>` under `TAG` while still serving as active parent cache layers; `docker image prune` safely cleans only truly unreferenced dangling images.

```bash
# Preview dangling images first, then remove them cleanly
docker images -f "dangling=true"
docker image prune -f
```

### Q10. Why do anonymous volumes silently accumulate on Docker hosts, and how does `--rm` or `docker rm -v` prevent it?

**Difficulty:** Beginner | **Answer:** When an image's `Dockerfile` declares `VOLUME ["/var/lib/mysql"]` (like official database images) and a user runs `docker run` **without** naming a volume, Docker auto-creates a 64-character random **anonymous volume** that stays behind on disk even after `docker rm <container>`!

- **Technical Explanation:** Plain `docker rm` removes only the container's `upperdir` and JSON logs, leaving anonymous volumes orphaned inside `/var/lib/docker/volumes/<random-hash>/_data`. Passing `--rm` at `docker run` time (for ephemeral containers) or `docker rm -v <container>` explicitly cleans up attached anonymous volumes alongside the container (`named` volumes are never deleted by `rm -v`).
- **Important Interview Points:** Distinguishing how `docker rm -v` deletes **anonymous** volumes while sparing **named** volumes is a classic Docker CLI detail.

```bash
# Remove a stopped container AND any anonymous volumes attached to it
docker rm -v old-test-container
```

### Q11. What is the difference between `docker image prune` and `docker image prune -a`?

**Difficulty:** Beginner | **Answer:** Plain [`docker image prune`](https://docs.docker.com/reference/cli/docker/image/prune/) removes only untagged **dangling** images (`<none>:<none>`), whereas `docker image prune -a` (`--all`) deletes **every image on the host**—tagged or untagged—that is not currently associated with at least one existing container.

- **Technical Explanation:** On a shared build or staging server, running `docker image prune -a` wipes pre-pulled base images (`node:22-alpine`, `golang:1.23`) and previous release tags (`myapp:1.4.1`) needed for rapid rollbacks if no container currently references them.
- **Important Interview Points:** Interviewers frequently test whether candidates blindly type `-af` everywhere; explain that `docker image prune` is safe daily hygiene, while `-a` requires time/label filters in production.

```bash
# Safe daily cleanup vs aggressive unused-image wipe
docker image prune -f
docker image prune -a --filter "until=168h" -f
```

### Q12. When do unused Docker networks accumulate, and what does `docker network prune` remove?

**Difficulty:** Beginner | **Answer:** Tools like `docker compose` create a dedicated bridge network per project; if containers are removed manually with `docker rm` instead of `docker compose down`, those custom bridge networks remain orphaned, consuming Linux `br-*` interfaces and subnet IP pools until [`docker network prune`](https://docs.docker.com/reference/cli/docker/network/prune/) removes them.

- **Technical Explanation:** Every user-defined bridge network allocates a private subnet (e.g., `172.18.0.0/16`) from Docker's `default-address-pools`. Leaving ~30 orphaned Compose networks on a host exhausts Docker's default subnet pool, causing `could not find an available, non-overlapping IPv4 address pool` errors on new deployments!
- **Important Interview Points:** Built-in networks (`bridge`, `host`, `none`) are permanently protected and never removed by `docker network prune`.

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Compare `docker system prune`, `docker system prune -a`, and `docker system prune -a --volumes`.

**Difficulty:** Intermediate | **Answer:**
- [`docker system prune`](https://docs.docker.com/reference/cli/docker/system/prune/): Removes stopped containers, unused networks, dangling `<none>:<none>` images, and dangling build cache.
- `docker system prune -a`: Adds **all unused tagged images** and **all build cache**.
- `docker system prune -a --volumes`: Adds **unused volumes**—making it destructive to persistent unmounted state.

- **Technical Explanation:** Notice that `docker system prune` is simply an umbrella shortcut executing `container prune`, `network prune`, `image prune`, and `builder prune` in sequence. Adding `-a` expands image and builder pruning to `--all`; adding `--volumes` appends volume pruning.
- **Important Interview Points:** Note a subtle inconsistency in Docker CLI flags: `docker system prune -a --volumes` removes **both anonymous and named** unused volumes in modern Docker versions, whereas standalone `docker volume prune` (since Docker Engine 23.0) only removes *anonymous* volumes unless `-a` is passed!

```bash
# Standard safe maintenance prune (spares tagged images and all volumes)
docker system prune -f
```

### Q14. How did `docker volume prune` behavior change in modern Docker Engine (v23.0+) regarding anonymous vs named volumes?

**Difficulty:** Intermediate | **Answer:** Starting in Docker Engine v23.0+, [`docker volume prune`](https://docs.docker.com/reference/cli/docker/volume/prune/) removes **only unused anonymous (unnamed) volumes** by default to protect named stateful data; deleting unused **named** volumes now requires explicitly passing `docker volume prune -a` (`--all`).

- **Technical Explanation:** Historically, `docker volume prune` deleted every unattached volume indiscriminately, causing operators to accidentally wipe named `postgres_data` volumes whenever a database container was removed prior to recreation. Docker separated anonymous scratch volumes (`local` random hash, labeled internally as anonymous) from deliberate named volumes (`docker volume create pgdata`).
- **Important Interview Points:** Highlighting this modern Docker Engine v23+ behavior immediately signals hands-on up-to-date Docker operational experience.

```bash
# Modern Docker CLI: remove orphaned anonymous volumes ONLY (preserves named volumes)
docker volume prune -f

# Explicitly include unused named volumes too (DANGEROUS on stateful hosts!)
docker volume prune -a -f
```

### Q15. How do `--filter "until=..."` and `--filter "label!=..."` make automated Docker pruning safe?

**Difficulty:** Intermediate | **Answer:** Time filters (`--filter "until=72h"`) ensure Docker only deletes images, containers, or build caches created more than 72 hours ago, while label filters (`--filter "label!=keep"`) shield critical golden base images or data volumes from automated cleanup scripts.

- **Technical Explanation:** Without an `until` grace window, a scheduled cron running `docker image prune -a` could delete a freshly built image in the 2-second gap between `docker build` finishing and `docker run` starting! Note that `--volumes` does **not** support the `until` timestamp filter because volumes lack creation-immutable build timestamps in the same way, so volumes rely on `label` filters.
- **Important Interview Points:** Combine `--filter "until=168h"` (7 days) with `--filter "label!=protected=true"` when automating weekly host cleanup.

```bash
# Prune unused images older than 7 days except images labeled keep=true
docker image prune -a --filter "until=168h" --filter "label!=keep=true" -f
```

### Q16. How do you configure `json-file` log rotation globally vs per container, and does updating `daemon.json` fix already running containers?

**Difficulty:** Intermediate | **Answer:** Set `"log-driver": "json-file"` with `"log-opts": {"max-size": "10m", "max-file": "3"}` in [`/etc/docker/daemon.json`](https://docs.docker.com/engine/logging/drivers/json-file/) (or pass `--log-opt` on `docker run`). Crucially, editing `daemon.json` applies **only to newly created containers**—existing containers keep their old immutable `hostconfig.json` settings until recreated!

- **Technical Explanation:** With `max-size: "10m"` and `max-file: "3"`, each container consumes at most **30 MB** of logs on disk (`container-json.log`, `.1`, `.2`) instead of growing to 50+ GB over months of uptime.
- **Important Interview Points:** Knowing that `systemctl reload docker` does **not** retroactively add log rotation to existing containers is a classic production troubleshooting catch.

```bash
# Per-container log rotation cap (max 50MB total = 5 files x 10MB)
docker run -d --log-driver json-file --log-opt max-size=10m --log-opt max-file=5 nginx:1.27-alpine
```

### Q17. How do you audit and selectively prune BuildKit build cache (`docker builder du` / `docker builder prune`)?

**Difficulty:** Intermediate | **Answer:** Run [`docker builder du`](https://docs.docker.com/reference/cli/docker/builder/du/) to inspect total and reclaimable BuildKit cache items (including `exec.cachemount` from `RUN --mount=type=cache`), and run `docker builder prune --keep-storage 10GB` to evict oldest Least-Recently-Used (LRU) cache layers while retaining a fast hot working set.

- **Technical Explanation:** Unlike `docker builder prune -a` (which nukes 100% of build cache and makes the next build painfully slow), `--keep-storage 10GB` or `--filter "until=72h"` trims cache bloat smoothly while keeping recent dependency layers warm.
- **Important Interview Points:** `--keep-storage` is far superior to `-a` on dedicated build servers because it caps disk ceiling without sacrificing build speed.

```bash
# Audit BuildKit cache and trim oldest entries to stay under a 10GB ceiling
docker builder du
docker builder prune --keep-storage 10GB -f
```

### Q18. How do you detect which specific running container is bloating its writable `overlay2` `upperdir` (`docker ps -s`)?

**Difficulty:** Intermediate | **Answer:** Run [`docker ps -s`](https://docs.docker.com/reference/cli/docker/container/ls/#size) (`--size`) to add a `SIZE` column showing `<writable-upperdir-bytes> (virtual <image+upperdir-bytes>)`, pinpointing exactly which running container is writing gigabytes of temp files or internal logs inside its container rootfs.

- **Technical Explanation:** For example, `12.4GB (virtual 12.6GB)` immediately tells you the container wrote `12.4 GB` into its own `upperdir` (such as `/tmp/dumps` or `/var/log/nginx/access.log` when not symlinked to `/dev/stdout`), whereas `2B (virtual 200MB)` indicates a clean, stateless container.
- **Important Interview Points:** Note that `docker ps -s` traverses every container's `upperdir` on disk, so it may take a few seconds to return on hosts with huge container filesystems—avoid polling it every second.

```bash
# Identify containers with bloated writable upperdir layers
docker ps -s --format "table {{.Names}}\t{{.Size}}\t{{.Status}}"
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q19. Why can `/var/lib/docker` still be 95% full even after running `docker system prune -a --volumes`?

**Difficulty:** Advanced | **Answer:** `docker system prune` **never touches resources belonging to currently running (`Up`) containers**. If `/var/lib/docker` stays 95% full after pruning, the culprits are almost always: (1) massive unrotated `*-json.log` files in `/var/lib/docker/containers/`, (2) gigabytes written inside a running container's `upperdir`, (3) active named volumes mounted by running containers, or (4) deleted files still held open by a running container PID (`lsof +L1`).

- **Technical Explanation:** On Linux, if an app inside a container deletes a 20 GB log file without closing its file descriptor, the disk blocks in `/var/lib/docker/overlay2` are **not** freed by the kernel until the process closes the FD or restarts! Checking `sudo du -sh /var/lib/docker/*` instantly isolates whether `containers/`, `overlay2/`, `volumes/`, or `buildkit/` holds the bytes.
- **Important Interview Points:** Mentioning open deleted file descriptors (`lsof | grep deleted`) alongside `containers/*/*-json.log` separates strong Linux/Docker engineers from beginners.

```bash
# Pinpoint exact subdirectory holding space inside /var/lib/docker
sudo du -xh --max-depth=1 /var/lib/docker | sort -hr
```

### Q20. How do you configure automatic BuildKit Garbage Collection (GC) policies in `/etc/docker/daemon.json`?

**Difficulty:** Advanced | **Answer:** Configure `"builder": { "gc": { "enabled": true, "defaultKeepStorage": "20GB", "policy": [...] } }` inside [`/etc/docker/daemon.json`](https://docs.docker.com/build/cache/garbage-collection/) so `dockerd` automatically sweeps stale BuildKit cache tiers in the background before disk exhaustion occurs.

- **Technical Explanation:** BuildKit's built-in garbage collector runs periodically inside `dockerd`, evaluating ordered GC policies (for instance, keeping temporary source/mount caches for `48h` while retaining base layer caches up to `20GB`) without needing external `crontab` scripts.
- **Important Interview Points:** Built-in BuildKit GC manages **only** build cache (`buildkit/`), not old tagged images or container logs—so combine BuildKit GC with `json-file` `max-size` rotation.

```json
{
  "builder": {
    "gc": {
      "enabled": true,
      "defaultKeepStorage": "20GB"
    }
  }
}
```

### Q21. If a live production container has a 40 GB `*-json.log` file filling the root disk to 100%, how do you reclaim disk space immediately WITHOUT restarting the container or running `rm`?

**Difficulty:** Advanced | **Answer:** Truncate the log file in place using **`sudo truncate -s 0 /var/lib/docker/containers/<id>/<id>-json.log`** (or `: > file-json.log`). Never run `rm` on an active container log file!

- **Technical Explanation:** Because `dockerd` holds an open append file descriptor (`O_APPEND`) to `<id>-json.log`, running `rm` unlinks the directory entry **without** freeing a single byte of disk space (since the inode stays open in `dockerd`) AND breaks `docker logs` until the container restarts! In contrast, `truncate -s 0` zeroes the existing inode's data blocks immediately while keeping `dockerd`'s file descriptor valid.
- **Important Interview Points:** `truncate -s 0` for immediate emergency recovery + adding `max-size`/`max-file` on the next planned container recreate is textbook production incident handling.

```bash
# Safely zero out a bloated container JSON log in place without breaking open FDs
LOG_PATH=$(docker inspect --format='{{.LogPath}}' noisy-api)
sudo truncate -s 0 "$LOG_PATH"
```

### Q22. How do you safely relocate `/var/lib/docker` to a dedicated larger disk partition on Linux (`data-root`)?

**Difficulty:** Advanced | **Answer:** Stop `docker.service` and `docker.socket`, sync `/var/lib/docker/` to the new mounted XFS/ext4 disk using `rsync -aHAXx`, set `"data-root": "/mnt/docker-data"` inside `/etc/docker/daemon.json`, start `docker`, verify containers/volumes, and only then remove the old `/var/lib/docker` directory.

- **Technical Explanation:** Preserving hard links (`-H`), ACLs (`-A`), extended attributes (`-X`, critical for `overlay2` opaque directory xattrs and SELinux labels!), and numeric UIDs during `rsync` ensures image layers, whiteouts, and volume file ownership survive intact. Mounting Docker's `data-root` on its own partition also prevents runaway container disk usage from wedging the host OS `/` root filesystem.
- **Important Interview Points:** Never symlink `/var/lib/docker` if `"data-root"` in `daemon.json` is available—`data-root` is Docker's official, clean configuration key (replacing the deprecated `-g` / `--graph` flag).

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. Scenario: Disk monitoring alerts at 96% on `/var/lib/docker`. You run `docker system prune -f`, which reclaims `0B`. How do you diagnose and fix it?

**Difficulty:** Intermediate | **Answer:** Run `docker system df` and `sudo du -xh --max-depth=1 /var/lib/docker` to identify which active category owns the disk space, inspect container log sizes (`containers/*/*-json.log`) and running `upperdir` sizes (`docker ps -s`), and truncate runaway logs or clean old unused tagged images with `docker image prune -a --filter "until=72h"`.

- **Technical Explanation:** `docker system prune` returning `0B` proves there are no stopped containers or `<none>` dangling images—meaning space is locked in tagged unused images, BuildKit cache (`docker builder du`), active volumes, or running container logs/`upperdir`.
- **Important Interview Points:** Walk the interviewer methodically through **Measure (`system df` / `du`) -> Isolate (`LogPath` / `ps -s`) -> Targeted Reclaim (`truncate` / `builder prune`)** rather than guessing destructive flags.

```bash
# Step-by-step zero-guess diagnostic sequence
docker system df
sudo find /var/lib/docker/containers/ -name "*-json.log" -size +100M -exec ls -lh {} +
docker ps -s
```

### Q24. Scenario: A junior engineer stops a PostgreSQL container briefly to change port mappings, then runs `docker system prune -a --volumes -f` to free disk space. What just happened, and how do you prevent it?

**Difficulty:** Intermediate | **Answer:** Because the PostgreSQL container was stopped/removed during maintenance—leaving its data volume momentarily attached to zero containers—`--volumes` treated the database volume as "unused" and **permanently deleted all PostgreSQL database files** from `/var/lib/docker/volumes/`.

- **Technical Explanation:** Docker defines an "unused" volume strictly by whether at least one container (running or stopped) currently mounts it. If the engineer ran `docker rm pg-db` before running `docker run ... -v pgdata:/var/lib/postgresql/data`, `pgdata` had zero container references during that window and `--volumes` wiped it irrevocably.
- **Important Interview Points:** Prevent this via: (1) banning `--volumes` from routine cleanup scripts, (2) attaching `--label keep=true` to stateful volumes and filtering `--filter "label!=keep=true"`, and (3) maintaining regular `pg_dump` backups outside Docker volumes.

### Q25. Scenario: Design a safe, zero-downtime weekly cleanup routine for a live Linux Docker host running stateful and stateless containers.

**Difficulty:** Intermediate | **Answer:** Use targeted, filtered commands instead of blind `system prune -a --volumes`: prune stopped containers older than 24h, unused networks older than 24h, unused images older than 168h (excluding labeled base images), cap BuildKit storage with `--keep-storage`, and enforce `json-file` log rotation in `daemon.json`.

- **Technical Explanation:** Granular pruning with `until` buffers ensures containers that crashed 5 minutes ago are still inspectable (`docker logs` preserved for 24h), active build caches stay warm, and **zero volumes are ever touched automatically**.
- **Important Interview Points:** Combining proactive caps (`max-size` logs + BuildKit GC) with conservative `until`-filtered pruning eliminates 99% of production Docker disk alerts safely.

```bash
# Safe production weekly Docker maintenance commands (never touches volumes!)
docker container prune --filter "until=24h" -f
docker network prune --filter "until=24h" -f
docker image prune -a --filter "until=168h" --filter "label!=keep=true" -f
docker builder prune --keep-storage 10GB -f
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Why doesn't Docker automatically delete stopped containers, unused images, or unmounted volumes by default?

**Difficulty:** Beginner | **Answer:** Docker preserves stopped containers so engineers can inspect post-crash exit codes and `docker logs`, caches unused images to avoid slow network re-pulls and rate limits, and retains volumes to guarantee persistent database state survives container upgrades.

- **Technical Explanation:** If Docker auto-deleted every exited container (`--rm` everywhere by default), debugging a startup crash would be impossible because both the container's `ExitCode` and `*-json.log` disappear the instant the container exits.
- **Important Interview Points:** Use `--rm` intentionally for one-off CLI/batch containers (`docker run --rm alpine ...`), while relying on controlled lifecycle pruning for long-running services.

### Q27. What is the advantage of Docker's `local` logging driver compared to the default `json-file` driver for disk management?

**Difficulty:** Intermediate | **Answer:** Unlike [`json-file`](https://docs.docker.com/engine/logging/drivers/local/) (which keeps uncompressed JSON logs indefinitely by default unless `max-size` is manually configured), the **`local`** log driver stores logs in a compact binary format and **enables log rotation and compression by default** (`max-size=20m`, `max-file=5`, `total=100MB` per container).

- **Technical Explanation:** Switching `"log-driver": "local"` in `/etc/docker/daemon.json` still preserves full `docker logs <container>` CLI compatibility while eliminating plain-text JSON bloat and preventing accidental disk-full outages on new hosts.
- **Important Interview Points:** Both `json-file` and `local` support `docker logs` natively on Linux, making `local` (or `json-file` with explicit `max-size`) a top production best practice.

### Q28. Is it ever safe to manually run `rm -rf /var/lib/docker/overlay2/*` when disk reaches 100%?

**Difficulty:** Beginner | **Answer:** **Never.** Manually deleting directories inside `/var/lib/docker/overlay2/` or `/var/lib/docker/image/` corrupts `dockerd`'s content-addressable layer graph, breaking both running containers and future `docker pull`/`docker run` operations (`no such file or directory` layer errors).

- **Technical Explanation:** If disk hits 100% and `docker system prune` fails because `dockerd` cannot even write temporary state files, first free emergency breathing room safely by truncating a large container log (`sudo truncate -s 0 /var/lib/docker/containers/*/*-json.log`) or clearing `/var/log/journal` (`journalctl --vacuum-size=100M`), then run official `docker ... prune` commands.
- **Important Interview Points:** Emphasizing **truncate logs first to unstick a 100%-full disk, then run `docker prune`** shows calm, battle-tested Linux troubleshooting judgment.

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 14. Advanced Docker Internals](./14_Advanced_Docker_Internals.md) | [➡️ Next: 16. Troubleshooting Scenarios](./16_Docker_Troubleshooting_Scenarios.md)

</div>

</div>
