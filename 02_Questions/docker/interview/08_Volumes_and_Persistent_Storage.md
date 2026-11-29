<div align="center">

# 08. Volumes and Persistent Storage — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 07. Dockerfile & BuildKit](./07_Dockerfile_and_BuildKit_Optimization.md) | [➡️ Next: 09. Docker Networking](./09_Docker_Networking.md)

</div>

---

<div align="justify">

## 📊 Topic Classification

| Category | Subtopics Covered |
|:---|:---|
| **Storage Fundamentals** | Ephemeral container `upperdir` lifecycle, Copy-on-Write (`overlay2`) I/O overhead, bypassing CoW with mounts |
| **Mount Types** | Named Volumes, Anonymous Volumes, Host Bind Mounts, in-memory `tmpfs` Mounts |
| **Mount Syntax & Mechanics** | `-v` (`--volume`) vs `--mount`, missing host path behavior, volume pre-population vs bind shadowing, `:ro` |
| **Volume Operations & Backup** | `docker volume create\|ls\|inspect\|rm\|prune`, `alpine` tar backup/restore pattern, `local` & NFS volume drivers |
| **Linux Permissions & Gotchas** | Non-root UID/GID mismatches, SELinux `:z` vs `:Z` relabeling, single-file inode swap (`vim`), bind propagation |

---

## 💾 Docker Storage Comparison: Volumes vs Bind Mounts vs `tmpfs`

| Feature | Named Volumes *(Recommended)* | Bind Mounts | `tmpfs` Mounts |
|:---|:---|:---|:---|
| **Host Storage Location** | Managed by Docker under `/var/lib/docker/volumes/<name>/_data` | Any arbitrary path chosen on the host filesystem (e.g., `/etc/app`, `$(pwd)/src`) | Stored strictly in **Linux host RAM** (never written to physical disk) |
| **Managed via Docker CLI?** | **Yes** (`docker volume create`, `ls`, `inspect`, `rm`, `prune`) | **No** (managed directly via Linux OS filesystem tools) | **No** (ephemeral kernel memory mount) |
| **Survives `docker rm`?** | **Yes** — persists independently until explicitly deleted | **Yes** — host directory remains untouched | **No** — erased immediately when container stops |
| **Non-Empty Target Init** | **Copies** existing image directory files into an **empty** named volume on first mount | **Shadows / hides** existing image directory contents completely | **Shadows / hides** existing image directory contents with empty RAM dir |
| **Storage Driver Support** | Supports pluggable drivers (`local`, NFS, block storage plugins) | Bound strictly to the local Linux host kernel filesystem | Linux `tmpfs` kernel memory only |
| **Performance** | Native host disk speed (bypasses `overlay2` Copy-on-Write) | Native host disk speed on Linux | Ultra-fast RAM speed (bounded by memory) |
| **Best Use Cases** | Databases, stateful app uploads, shared container persistence | Local dev source-code live reload, injecting host config/certs | Sensitive runtime secrets, session caches, `/tmp` on `--read-only` containers |

---

## 🔧 Docker Volume CLI & Mount Syntax Quick Reference

| Operation | Command / Flag Syntax | Behavior Summary |
|:---|:---|:---|
| **Create Volume** | `docker volume create app-data` | Pre-allocates a managed volume under `/var/lib/docker/volumes/` |
| **List Volumes** | `docker volume ls [-f dangling=true]` | Lists all volumes (or filters orphaned volumes unattached to any container) |
| **Inspect Volume** | `docker volume inspect app-data` | Displays JSON metadata including driver, labels, and host `Mountpoint` |
| **Remove Volume** | `docker volume rm app-data` | Permanently deletes an unused volume (fails safely if referenced by any container) |
| **Prune Volumes** | `docker volume prune [-a]` | Deletes dangling anonymous volumes (`-a` removes unused named volumes too in modern Docker!) |
| **Mount Volume** | `--mount type=volume,src=app-data,dst=/data` | Recommended explicit mount syntax (equivalent to `-v app-data:/data`) |
| **Mount Bind** | `--mount type=bind,src=/host/cfg,dst=/cfg,ro` | Explicit read-only bind mount (fails safely if `/host/cfg` is missing) |
| **Mount `tmpfs`** | `--mount type=tmpfs,dst=/tmp,tmpfs-size=64m` | Bounded 64 MiB RAM scratch mount with customizable octal permissions (`tmpfs-mode`) |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. Why is data written inside a container considered ephemeral by default?

**Difficulty:** Beginner | **Answer:** Files created inside a container without a mount live in its thin writable **[container layer (`upperdir`)](https://docs.docker.com/engine/storage/drivers/)**, which is tightly bound to that specific container ID and permanently destroyed the moment `docker rm` runs.

### Q2. What is a Docker Volume?

**Difficulty:** Beginner | **Answer:** A **[Docker Volume](https://docs.docker.com/engine/storage/volumes/)** is Docker's preferred persistent storage mechanism: a directory stored on the host filesystem outside `overlay2` and completely managed by the Docker daemon independently of any container's lifecycle.

### Q3. Where does Docker store Named Volumes on a Linux host by default?

**Difficulty:** Beginner | **Answer:** On standard Linux installations using the default `local` driver, Docker stores each volume's data inside **`/var/lib/docker/volumes/<volume_name>/_data`** (owned by `root` on the host).

### Q4. What is a Bind Mount in Docker?

**Difficulty:** Beginner | **Answer:** A **[Bind Mount](https://docs.docker.com/engine/storage/bind-mounts/)** maps a specific file or directory path from the host OS directly into a container path, allowing both host processes and container processes to view and modify the exact same files in real time.

### Q5. What is a `tmpfs` mount in Docker?

**Difficulty:** Beginner | **Answer:** A **[`tmpfs` mount](https://docs.docker.com/engine/storage/tmpfs/)** is a Linux-only non-persistent mount backed exclusively by **host memory (RAM)** rather than disk; all files written to it vanish permanently the instant the container stops.

### Q6. How do you mount a volume or bind directory as read-only inside a container?

**Difficulty:** Beginner | **Answer:** Append `:ro` in `-v` syntax (`-v ./nginx.conf:/etc/nginx/nginx.conf:ro`) or add `,readonly` (or `,ro`) in [`--mount`](https://docs.docker.com/engine/storage/volumes/#use-a-read-only-volume) syntax so container processes can read the files but receive `Read-only file system` errors on any write attempt.

### Q7. What are the five standard subcommands under `docker volume`?

**Difficulty:** Beginner | **Answer:** The five core [`docker volume`](https://docs.docker.com/reference/cli/docker/volume/) management commands are `docker volume create`, `docker volume ls`, `docker volume inspect`, `docker volume rm`, and `docker volume prune`.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. Why shouldn't stateful workloads rely on the container's writable layer (`overlay2`), even if you never run `docker rm`?

**Difficulty:** Beginner | **Answer:** Two major reasons: (1) upgrading a container to a patched image **always requires deleting and recreating** the container (`docker rm` + `docker run`), which wipes the writable layer, and (2) `overlay2`'s **Copy-on-Write (`copy_up`)** mechanism degrades write-heavy database I/O performance.

- **Technical Explanation:** The first time a container modifies an existing file from an image layer, `overlay2` must copy the **entire** file up from `lowerdir` to `upperdir` before writing a single byte. Mounting a Docker Volume bypasses the `overlay2` union filesystem completely, delivering native Linux `ext4`/`xfs` block I/O directly to disk.
- **Important Interview Points:** Mention **both** lifecycle decoupling (safe upgrades) and **I/O performance** (bypassing Copy-on-Write overhead) when asked why volumes exist.

```bash
# Bypass overlay2 Copy-on-Write completely for write-intensive database files
docker run -d --name mysql-db \
  --mount type=volume,src=mysql-data,dst=/var/lib/mysql \
  -e MYSQL_ROOT_PASSWORD=devpass mysql:8.4
```

### Q9. When should you choose Named Volumes vs Bind Mounts vs `tmpfs` Mounts?

**Difficulty:** Beginner | **Answer:** Choose **[Named Volumes](https://docs.docker.com/engine/storage/)** for production persistent state (databases, message queues, user uploads), **Bind Mounts** when the host OS and container deliberately share files (local dev source code or host `/etc` config files), and **`tmpfs` Mounts** for sensitive temporary state or `/tmp` scratch space that must never touch physical disks.

- **Technical Explanation:** Named volumes abstract away host directory paths so containers remain portable across environments without coupling to host directory layouts. Bind mounts expose host filesystem structure directly to the container, increasing security risk if mounted writable without non-root restrictions.
- **Important Interview Points:** Give clear concrete examples for each of the three types—interviewers want to verify you wouldn't store production PostgreSQL tables on a `tmpfs` or fragile relative bind mount.

```bash
# Combine all three mount types cleanly according to their exact roles
docker run -d --name app \
  --mount type=volume,src=app-uploads,dst=/var/lib/app/uploads \
  --mount type=bind,src=/etc/app/config.yaml,dst=/app/config.yaml,ro \
  --mount type=tmpfs,dst=/tmp,tmpfs-size=64m \
  my-app:1.0
```

### Q10. What is the difference between Named Volumes and Anonymous Volumes, and why do Anonymous Volumes cause disk leaks?

**Difficulty:** Beginner | **Answer:** A **Named Volume** has an explicit human-readable name (`-v pgdata:/var/lib/postgresql/data`) so you can easily reattach it to future containers. An **Anonymous Volume** omits the source name (`-v /var/lib/postgresql/data` or triggered automatically by `VOLUME` in a `Dockerfile`), causing Docker to generate a cryptic 64-character hex ID.

- **Technical Explanation:** When you delete a container via plain `docker rm my-db` (without `-v`), any anonymous volumes remain orphaned (`dangling`) in `/var/lib/docker/volumes/<64-hex>/_data`, silently accumulating gigabytes of forgotten disk usage because operators can't tell which random hash belonged to which deleted container!
- **Important Interview Points:** Note how Docker `23.0+` changed `docker volume prune`: by default, `docker volume prune` removes **only unused anonymous** volumes (protecting unused named volumes unless you explicitly pass `docker volume prune -a`!).

```bash
# List orphaned anonymous/dangling volumes and remove unused anonymous volumes safely
docker volume ls --filter "dangling=true"
docker volume prune
```

### Q11. Do you have to run `docker volume create` before using a Named Volume in `docker run`?

**Difficulty:** Beginner | **Answer:** **No**—if you reference a non-existent volume name in `docker run -v mydata:/data` or `--mount type=volume,src=mydata,dst=/data`, Docker automatically creates the named volume on the fly with default `local` driver settings. You run [`docker volume create`](https://docs.docker.com/reference/cli/docker/volume/create/) upfront only when passing custom `--driver`, `--opt`, or `--label` metadata.

- **Technical Explanation:** Pre-creating volumes with labels (`--label env=prod --label backup=daily`) makes automated storage inventory and lifecycle policies much cleaner on shared hosts. Inspecting the created volume with `docker volume inspect` confirms its driver options and host `Mountpoint`.
- **Important Interview Points:** Knowing both automatic creation during `docker run` and explicit pre-creation for custom driver options/labels covers all follow-up angles.

```bash
# Explicitly create a labeled volume and inspect its host mountpoint
docker volume create --label env=prod --label service=postgres pg-prod-data
docker volume inspect pg-prod-data
```

### Q12. How do you persist database files across a container version upgrade without losing data?

**Difficulty:** Beginner | **Answer:** Mount a **Named Volume** to the database engine's exact internal data directory (for example, `/var/lib/postgresql/data` for Postgres, `/var/lib/mysql` for MySQL, or `/data/db` for MongoDB). To upgrade patch versions, gracefully `docker stop` and `docker rm` the old container, then launch a new container pointing to the **exact same named volume**.

- **Technical Explanation:** When the replacement container boots and mounts `pg-prod-data` at `/var/lib/postgresql/data`, the official entrypoint script detects an already initialized `PG_VERSION` file inside the volume, skips initial `initdb`, and immediately serves your existing tables and indexes intact.
- **Important Interview Points:** Warn that while minor/patch upgrades (`postgres:16.2` → `16.4`) reuse data directories seamlessly, **major** database upgrades (`postgres:15` → `16`) usually require `pg_dump`/`pg_upgrade` because binary page formats change!

```bash
# Safely replace a Postgres patch container while keeping 100% of persisted tables intact
docker container stop pg-db && docker container rm pg-db
docker run -d --name pg-db \
  --mount type=volume,src=pg-prod-data,dst=/var/lib/postgresql/data \
  postgres:16.4-alpine
```

### Q13. Why does `docker volume rm` fail with `volume is in use`, even after you stopped the container?

**Difficulty:** Beginner | **Answer:** Docker protects volumes against accidental data loss as long as **any container—running OR stopped (`exited` / `created`)—still references the volume** in its mount configuration! You must completely remove the referencing container (`docker rm`) before `docker volume rm` succeeds.

- **Technical Explanation:** Because a stopped container can be restarted at any moment via `docker start`, deleting its underlying volume while `exited` would break its mount contract. The error message explicitly prints the container ID(s) holding the lock in square brackets `[container_id]` so you can inspect and remove them first.
- **Important Interview Points:** Never tell an interviewer to use `docker volume rm -f` expecting it to rip a volume away from an existing container—even `-f` will **not** delete a volume still referenced by a stopped container!

```bash
# Find every running or stopped container referencing a specific volume name
docker container ls -a --filter "volume=pg-prod-data"
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. What is the behavioral difference between `-v` and `--mount` when bind-mounting a host path that does NOT exist yet?

**Difficulty:** Intermediate | **Answer:** If `/opt/app/settings.json` does not exist on the Linux host, [`-v /opt/app/settings.json:/app/settings.json`](https://docs.docker.com/engine/storage/bind-mounts/#differences-between--v-and---mount-behavior) **silently creates an empty `root`-owned directory** named `settings.json` on the host! By contrast, [`--mount type=bind,src=/opt/app/settings.json,dst=/app/settings.json`](https://docs.docker.com/reference/cli/docker/container/run/#mount) **fails immediately with a clear error** refusing to start the container.

- **Technical Explanation:** Auto-creating a directory where the application expected a JSON or `.conf` file causes bizarre application stack traces (`EISDIR: illegal operation on a directory, read`) AND leaves behind `root:root` directories polluting your project workspace. Explicit `--mount type=bind` prevents typos in host paths from ever creating phantom directories.
- **Important Interview Points:** This exact `-v` vs `--mount` missing-path behavior is one of the highest-signal Docker storage questions in technical interviews.

```bash
# Safe explicit --mount bind: aborts cleanly if /etc/nginx/custom.conf is missing on host
docker run -d --name web \
  --mount type=bind,src=/etc/nginx/custom.conf,dst=/etc/nginx/conf.d/default.conf,ro \
  nginx:alpine
```

### Q15. What happens when you mount an EMPTY Named Volume vs a Bind Mount onto a non-empty directory inside an image (like `/etc/nginx`)?

**Difficulty:** Intermediate | **Answer:** Docker handles them in **complete opposite ways**: mounting a brand-new **empty Named Volume** over `/etc/nginx` causes Docker to **automatically copy** the image's existing `/etc/nginx/*` files into the volume before starting PID 1! Mounting a **Bind Mount** (even an empty host directory!) **never copies anything**—it completely **shadows/hides** the image's files!

- **Technical Explanation:** Pre-populating empty named volumes lets containers boot cleanly with default configs stored persistently in the volume (you can disable this behavior with `--mount ...,volume-nocopy`). Conversely, bind-mounting an empty host folder `./nginx-conf` over `/etc/nginx` makes `nginx.conf` vanish inside the container, crashing Nginx immediately on boot!
- **Important Interview Points:** Contrast **empty Named Volume = pre-populates from image** vs **Bind Mount / non-empty Volume = masks/obscures underlying image layer** (the original image files aren't deleted, just hidden underneath the Linux VFS mount point).

```bash
# Empty named volume copies default /usr/share/nginx/html/index.html automatically!
docker run -d --name web --mount type=volume,src=html-vol,dst=/usr/share/nginx/html nginx:alpine
```

### Q16. Can multiple containers mount the same Named Volume simultaneously, and is it safe?

**Difficulty:** Intermediate | **Answer:** Yes—Docker allows multiple running containers to mount the exact same Named Volume or Bind Mount concurrently. However, **safety depends entirely on the application layer**: sharing read-only configs or static assets (`Nginx` reading files written by a `CMS` container) works cleanly, whereas pointing **two database containers** at the same volume corrupts data immediately!

- **Technical Explanation:** Docker volumes are plain Linux filesystem directories without distributed cluster locking. If one container writes assets (e.g., PHP/Node saving static builds or logs) while a sidecar container mounts the same volume with `:ro` (e.g., Nginx serving static assets or a log shipper reading logs), there is zero write contention. Two SQLite/Postgres/MySQL writers on one volume will corrupt WAL/page files within seconds.
- **Important Interview Points:** Recommend mounting the volume **read-write (`rw`) on the single writer** and **read-only (`:ro`) on reader containers** to enforce clear single-writer ownership.

```bash
# Writer container updates static assets (rw); Nginx serves them strictly read-only (ro)
docker run -d --name builder --mount type=volume,src=site-dist,dst=/out static-gen:1.0
docker run -d --name web -p 8080:80 --mount type=volume,src=site-dist,dst=/usr/share/nginx/html,ro nginx:alpine
```

### Q17. How do you back up and restore a Named Volume cleanly without accessing `/var/lib/docker/volumes` as `root`?

**Difficulty:** Intermediate | **Answer:** Run a short-lived, disposable **`alpine` utility container** (`docker run --rm`) that mounts both the target **Named Volume** (read-only at `/source`) and your **current host backup directory** (bind-mounted at `/backup`), executing `tar -czf` to stream a compressed archive cleanly onto your host!

- **Technical Explanation:** This official Docker pattern works uniformly across Linux, macOS/Windows Docker Desktop VMs, and remote Docker contexts without needing `sudo` on `/var/lib/docker`, while preserving exact internal container file UIDs, GIDs, and permissions inside the `.tar.gz` archive. Remember to briefly pause/stop write-heavy apps (or use native `pg_dump`/`mysqldump` for live relational databases) so files aren't mid-write during `tar`.
- **Important Interview Points:** Walking through both the **backup** command (`tar -czf` with `:ro` on source) and **restore** command (`tar -xzf -C /target`) is a classic practical DevOps interview test.

```bash
# Backup named volume 'app-data' into ./app-data-backup.tar.gz cleanly
docker run --rm \
  --mount type=volume,src=app-data,dst=/source,ro \
  --mount type=bind,src="$(pwd)",dst=/backup \
  alpine:3.20 tar -czf /backup/app-data-backup.tar.gz -C /source .

# Restore archive into a fresh named volume 'app-data-restored'
docker run --rm \
  --mount type=volume,src=app-data-restored,dst=/target \
  --mount type=bind,src="$(pwd)",dst=/backup,ro \
  alpine:3.20 sh -c "cd /target && tar -xzf /backup/app-data-backup.tar.gz"
```

### Q18. What are Docker Volume Drivers, and how can the built-in `local` driver mount remote NFS storage?

**Difficulty:** Intermediate | **Answer:** **[Volume drivers](https://docs.docker.com/engine/storage/volumes/#use-a-volume-driver)** allow Docker containers to persist state on external storage backends (NFS, CIFS/SMB, Ceph, or SAN block storage) without changing container configuration. Remarkably, Docker's built-in `local` driver accepts standard Linux `mount(8)` `--opt` flags to mount remote **NFSv4** shares natively without installing third-party plugins!

- **Technical Explanation:** When you create a `local` volume with `--opt type=nfs --opt o=addr=10.0.1.50,rw,nfsvers=4 --opt device=:/exports/media`, `dockerd` mounts the NFS share on demand only when a container using that volume starts, and unmounts it cleanly when the last referencing container stops.
- **Important Interview Points:** Knowing that the `local` driver supports `mount` options like `type=nfs` and `type=tmpfs` shows deeper familiarity beyond basic local directories.

```bash
# Create an NFSv4-backed named volume using Docker's native built-in 'local' driver
docker volume create --driver local \
  --opt type=nfs \
  --opt o=addr=10.0.1.50,rw,nfsvers=4.1 \
  --opt device=:/exports/shared-assets \
  nfs-assets
```

### Q19. Why does `docker system prune -a` NOT delete volumes by default, and how do you audit volume disk usage?

**Difficulty:** Intermediate | **Answer:** Stopped containers, build cache, and unused images can always be rebuilt or re-pulled from a registry, whereas **volumes hold irreplaceable stateful user data**. Therefore, `docker system prune` (even with `-a`) intentionally **never** touches volumes unless you explicitly pass `--volumes`!

- **Technical Explanation:** To audit storage before cleaning up, run [`docker system df -v`](https://docs.docker.com/reference/cli/docker/system/df/), which lists every volume's exact disk footprint alongside its `LINKS` count (`0` links = currently unattached to any container). Always inspect zero-link volumes before running `docker volume prune`.
- **Important Interview Points:** Highlight this safety distinction: `docker system prune -a` deletes unused **images**, NOT volumes; adding `--volumes` is destructive and requires explicit verification first.

```bash
# Inspect exact per-volume disk usage and active container link counts before pruning
docker system df -v
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. Why do Bind Mounts frequently fail with `EACCES: permission denied` on non-root Linux containers, and how do you resolve it?

**Difficulty:** Advanced | **Answer:** The Linux kernel enforces file permissions strictly by **numeric `UID` and `GID`** stored on the filesystem inode—ignoring container `/etc/passwd` usernames completely! If a host directory `./uploads` is owned by developer `UID 1000` (`0755`), a hardened container running as `UID 10001` (or Postgres `UID 999` / `70`) has only `other` (`r-x`) access and cannot write to it.

- **Technical Explanation:** Unlike empty Named Volumes (which inherit ownership/permissions from the target directory baked into the image!), Bind Mounts retain the exact numeric `UID:GID` of the host folder. Fix this cleanly either by running the container with matching host credentials (`docker run --user "$(id -u):$(id -g)"` for dev tools) or setting matching numeric ownership/POSIX ACLs (`chown 10001:10001 ./uploads`) on the host directory.
- **Important Interview Points:** Never recommend `chmod -R 777` in interviews! Explain numeric kernel UID matching across namespaces and propose `--user $(id -u):$(id -g)` (dev) or matching numeric `chown` (prod).

```bash
# Match container process UID:GID to the host developer's UID:GID for clean bind-mount writes
docker run --rm -u "$(id -u):$(id -g)" \
  --mount type=bind,src="$(pwd)",dst=/workspace -w /workspace \
  node:20-alpine npm run build
```

### Q21. On RHEL, Rocky Linux, or Fedora hosts, why does a Bind Mount fail with `Permission denied` even when UID/GID match, and what do `:z` vs `:Z` do?

**Difficulty:** Advanced | **Answer:** Systems enforcing **SELinux** block confined container processes (`container_t`) from reading or writing host files unless those files carry the `container_file_t` SELinux label! Appending **`:z`** (lowercase) applies a **shared** SELinux label accessible by multiple containers, while **`:Z`** (uppercase) applies a **private** Multi-Category Security (MCS) label restricted exclusively to that single container.

- **Technical Explanation:** Running `ls -laZ` on the host reveals the SELinux context. Crucial safety warning: **never** run `-v /etc:/host-etc:Z` or `-v /home/user:/data:Z` on system directories—relabeling `/etc` or `$HOME` to a private container SELinux context locks `sshd` and host services out of their own files and can render the Linux server unbootable!
- **Important Interview Points:** Distinguishing lowercase `:z` (shared across containers) from uppercase `:Z` (private to one container) AND warning against relabeling host system paths (`/`, `/etc`, `/home`, `/usr`) is a top-tier Linux + Docker answer.

```bash
# Apply private SELinux container context (:Z) on a dedicated app directory on RHEL/Rocky
docker run -d --name api -v /srv/api-data:/var/lib/api:Z my-api:1.0
```

### Q22. What is Bind Propagation (`rprivate`, `rshared`, `rslave`) in `--mount type=bind`?

**Difficulty:** Advanced | **Answer:** **[Bind propagation](https://docs.docker.com/engine/storage/bind-mounts/#configure-bind-propagation)** controls whether new sub-mounts (such as mounting a USB drive, loopback image, or dynamic NFS share) mounted **inside** an already bind-mounted directory become visible across the host-to-container mount namespace boundary.

- **Technical Explanation:** Docker defaults bind mounts to **`rprivate`** (neither host sub-mounts nor container sub-mounts propagate in either direction, maximizing isolation). **`rslave`** propagates new mounts one-way from the **host into the container** (ideal when host storage daemons mount new volumes dynamically under `/mnt/disks`), while **`rshared`** propagates sub-mounts bi-directionally in both directions.
- **Important Interview Points:** Know that `rprivate` is the safe default, `rslave` enables one-way host → container sub-mount visibility, and `bind-propagation` can **only** be configured on Linux bind mounts (not named volumes).

```bash
# Allow dynamic sub-mounts appearing under /mnt/disks on the host to appear inside the container
docker run -d --name storage-reader \
  --mount type=bind,src=/mnt/disks,dst=/disks,readonly,bind-propagation=rslave \
  alpine:3.20 sleep infinity
```

### Q23. Why do edits made with `vim` or `sed -i` on the host fail to update a single-file Bind Mount inside a running container?

**Difficulty:** Advanced | **Answer:** When you bind-mount an **individual file** (`-v ./config.yaml:/app/config.yaml`), the Linux kernel binds to that file's specific **inode number**, not its filename path! Editors like `vim`, `nano`, and `sed -i` save atomically by writing a new temporary file (new inode) and renaming it over the old filename—leaving the container mounted to the **old, unlinked inode**!

- **Technical Explanation:** Running `ls -i config.yaml` on the host before and after `:wq` in `vim` proves the inode number changed, while `docker exec app ls -i /app/config.yaml` still points to the old inode (and trying to overwrite that single bind-mounted file from inside the container throws `Device or resource busy`!). Fix this permanently by **bind-mounting the parent directory** (`/etc/app/conf/`) instead of the individual file.
- **Important Interview Points:** Explaining the **Linux inode atomic-rename (`rename(2)`) trap** on single-file bind mounts is one of the sharpest real-world production debugging insights you can share in an interview.

```bash
# Best Practice: mount the parent config directory instead of a single file so atomic edits propagate!
docker run -d --name api \
  --mount type=bind,src="$(pwd)/conf",dst=/etc/app/conf,readonly \
  my-api:1.0
```

### Q24. How can an unbounded `tmpfs` mount crash a Linux Docker host, and how do you lock it down?

**Difficulty:** Advanced | **Answer:** By default on Linux, an unbounded [`tmpfs`](https://docs.docker.com/engine/storage/tmpfs/) mount defaults its maximum capacity to **50% of total host physical RAM** and mounts with `01777` executable permissions! If an application or attacker writes gigabytes of temp files into `/tmp`, it directly consumes non-swappable kernel page cache RAM and can trigger host-wide OOM kills.

- **Technical Explanation:** Always bound `tmpfs` mounts explicitly using `--mount type=tmpfs,dst=/tmp,tmpfs-size=67108864,tmpfs-mode=1770` (64 MiB in bytes for `--mount`, or `--tmpfs /tmp:rw,noexec,nosuid,nodev,size=64m`). Note also that memory consumed by files inside `tmpfs` counts against the container's `--memory` `cgroup` limit!
- **Important Interview Points:** Mentioning both **50%-RAM default cap** (`tmpfs-size` mitigation) and counting toward container **`cgroup` `--memory`** limits shows deep Linux container internals mastery.

```bash
# Lock down tmpfs size (64 MiB) and permissions (1770) explicitly via --mount
docker run -d --name app --memory 512m \
  --mount type=tmpfs,dst=/tmp,tmpfs-size=67108864,tmpfs-mode=1770 \
  my-app:1.0
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q25. A developer builds a Node.js image (`WORKDIR /app`, `RUN npm ci`), then runs `docker run -v $(pwd):/app my-app` on a clean git clone so live code edits reflect inside the container—and it immediately crashes with `Cannot find module 'express'`. Why?

**Difficulty:** Intermediate | **Answer:** On the host machine's clean git clone, `./node_modules` does not exist (or contains macOS/host binaries). Bind-mounting `$(pwd)` onto `/app` **completely shadows/masks** the entire `/app` directory baked into the image—hiding `/app/node_modules` that `RUN npm ci` installed during `docker build`!

- **Technical Explanation:** You have two clean ways to fix this: (1) bind-mount **only the source subdirectory** (`-v $(pwd)/src:/app/src`) so `/app/node_modules` from the image stays untouched, or (2) overlay a higher-specificity volume mount onto `/app/node_modules` (`-v $(pwd):/app -v /app/node_modules`) so Linux VFS mounts the container's `node_modules` back on top of the bind mount!
- **Important Interview Points:** Suggesting `-v $(pwd)/src:/app/src` as the cleanest fix (and explaining the `-v /app/node_modules` sub-mount trick users see in `compose.yaml` files) shows complete command of mount layering.

```bash
# Cleanest solution: bind-mount only ./src so /app/node_modules inside the image stays intact!
docker run -d --name dev-api -p 3000:3000 \
  --mount type=bind,src="$(pwd)/src",dst=/app/src \
  my-node-app:dev
```

### Q26. Your team needs to migrate Named Volume `prod-uploads` from `server-a` to a brand-new Linux host `server-b` using only standard Docker CLI and `scp`. Walk through the exact steps.

**Difficulty:** Intermediate | **Answer:** (1) Stop or pause the writer container on `server-a` for consistency, (2) archive `prod-uploads` to `uploads.tar.gz` via a read-only `alpine` helper container, (3) `scp` the tarball to `server-b`, and (4) create `prod-uploads` on `server-b` and unpack the tarball into it via an `alpine` helper container before starting the app.

- **Technical Explanation:** Using `tar --numeric-owner -czpf` inside the helper container guarantees that numeric file UIDs/GIDs, symlinks, and timestamps transfer identically from `server-a` to `server-b` even if host user accounts differ between the two servers.
- **Important Interview Points:** Highlighting `--numeric-owner` and `-p` (preserve permissions) plus pausing writes during backup separates production-safe engineers from casual users.

```bash
# On server-a: create permission-preserving archive from read-only volume mount
docker run --rm -v prod-uploads:/data:ro -v "$(pwd)":/out alpine:3.20 \
  tar --numeric-owner -czpf /out/uploads.tar.gz -C /data .

# On server-b (after scp): create named volume and extract archive preserving numeric UIDs
docker volume create prod-uploads
docker run --rm -v prod-uploads:/data -v "$(pwd)":/in:ro alpine:3.20 \
  tar --numeric-owner -xzpf /in/uploads.tar.gz -C /data
```

### Q27. `/var/lib/docker` on a build/batch server hit 99% full (`48 GB` consumed). `docker ps -a` shows zero stopped containers and `docker images` only shows `2 GB`. Where did the `46 GB` go, and how do you verify and reclaim it?

**Difficulty:** Intermediate | **Answer:** Run `docker system df`—almost certainly **`Local Volumes`** (or BuildKit **Build Cache**) holds the `46 GB`! Specifically, if batch scripts ran `docker run my-db-img` thousands of times where the image declared `VOLUME` in its `Dockerfile`, and cleaned up containers with plain `docker rm` instead of `docker run --rm` or `docker rm -v`, thousands of **orphaned anonymous volumes** accumulated on disk.

- **Technical Explanation:** Verify with `docker volume ls -f dangling=true | wc -l`. Reclaim orphaned anonymous volumes safely via `docker volume prune -f` (which leaves unused **named** volumes untouched in modern Docker), and clear stale BuildKit cache via `docker builder prune -f`. Finally, fix the batch script to pass `--rm` on `docker run`.
- **Important Interview Points:** Always diagnose with `docker system df` first before running any prune command—don't guess blindly between container logs, build cache, and dangling anonymous volumes!

```bash
# 1. Diagnose exact storage breakdown (Images vs Containers vs Volumes vs Build Cache)
docker system df

# 2. Reclaim orphaned anonymous volumes and stale BuildKit cache safely
docker volume prune -f
docker builder prune -f
```

### Q28. An Nginx container mounts `/opt/proxy/nginx.conf` directly via `--mount type=bind,src=/opt/proxy/nginx.conf,dst=/etc/nginx/nginx.conf,ro`. After an engineer updates `/opt/proxy/nginx.conf` with `vim` and runs `docker kill -s HUP proxy`, Nginx still serves the old routing rules! Why?

**Difficulty:** Advanced | **Answer:** Even though `SIGHUP` gracefully reloaded Nginx worker processes, `vim`'s atomic save replaced `/opt/proxy/nginx.conf` on the host with a **brand-new inode**, while the container's single-file bind mount remained pinned to the **old unlinked inode**! Consequently, Nginx re-read the exact same old file contents on `SIGHUP`.

- **Technical Explanation:** You can temporarily recover by restarting the container (`docker restart proxy`, which re-evaluates the host path's new inode upon mount setup), and permanently prevent future recurrence by mounting the **directory** `/opt/proxy/conf.d:/etc/nginx/conf.d:ro` instead of the individual file (or setting `set backupcopy=yes` in `vim` / overwriting in-place via `cp new.conf /opt/proxy/nginx.conf`).
- **Important Interview Points:** Note the crisp distinction between `cp` / `cat > file` (truncates **existing inode** in-place → container sees change immediately!) vs `vim` / `mv` / `sed -i` (creates **new inode** → single-file bind mount breaks until container restart!).

```bash
# Verify inode mismatch between host file and bind-mounted file inside container
ls -i /opt/proxy/nginx.conf
docker exec proxy ls -i /etc/nginx/nginx.conf
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q29. Is it safe to `cd /var/lib/docker/volumes/myvol/_data` as `root` on the Linux host and edit files directly?

**Difficulty:** Beginner | **Answer:** While technically visible on Linux, official Docker documentation **strongly warns against modifying files inside `/var/lib/docker/` directly from the host**—doing so bypasses `dockerd`, risks breaking container UID/GID ownership or SELinux contexts, and can corrupt data if containers hold active locks. Use `docker cp` or a temporary helper container instead.

- **Technical Explanation:** Additionally, scripts hardcoded to `/var/lib/docker/volumes/...` break immediately on rootless Docker (`~/.local/share/docker`), custom `data-root` daemon configs, or non-local volume drivers. Treating Named Volumes as opaque Docker-managed objects accessed via `docker cp` or `--mount` keeps automation portable and safe.
- **Important Interview Points:** Know the path (`/var/lib/docker/volumes/<name>/_data`) when asked where Linux stores volumes, AND immediately add the best-practice caveat not to mutate `/var/lib/docker` directly!

```bash
# Copy a seed file cleanly into a volume via a container without touching /var/lib/docker
docker container cp ./seed.sql pg-db:/tmp/seed.sql
```

### Q30. What does `--volumes-from` do, and why is mounting Named Volumes explicitly preferred today?

**Difficulty:** Intermediate | **Answer:** [`--volumes-from <container>`](https://docs.docker.com/reference/cli/docker/container/run/#volumes-from) mounts every volume defined on `<container>` at the exact same paths inside a new container (even if `<container>` is stopped). Today, explicit `--mount type=volume,src=<name>,dst=<path>` is preferred for services because `--volumes-from` hides which paths are mounted and couples deployment order to another container's existence.

- **Technical Explanation:** In early Docker versions (before `docker volume create` existed in Docker 1.9), teams created dummy stopped "data-only containers" and attached apps via `--volumes-from`. Named Volumes completely replaced data-only containers, leaving `--volumes-from` mainly as a handy shortcut for ad-hoc `alpine` backup/inspection one-liners.
- **Important Interview Points:** Mentioning that Named Volumes obsoleted the legacy "data-only container" pattern while keeping `--volumes-from` useful for quick `tar` backups shows great historical + modern CLI awareness.

```bash
# Ad-hoc inspection of all volumes attached to 'api-server' using --volumes-from
docker run --rm -it --volumes-from api-server:ro alpine:3.20 /bin/sh
```

### Q31. Does `docker rm -f <container>` delete Named Volumes attached to that container?

**Difficulty:** Beginner | **Answer:** **Never!** Neither `docker rm`, `docker rm -f`, nor `docker rm -v` will ever delete a **Named Volume**. Even `docker rm -v` (`--volumes`) only cleans up unnamed **Anonymous Volumes** attached to that container—Named Volumes always survive until you explicitly run `docker volume rm <name>` or `docker volume prune -a`.

- **Technical Explanation:** This intentional asymmetry makes Named Volumes safe against operator mistakes during routine container replacements (`docker rm -f app && docker run ... -v app-data:/data`). Always verify volume names carefully so a critical database isn't accidentally started with an anonymous `-v /var/lib/mysql` mount!
- **Important Interview Points:** This crisp rule (`docker rm -v` removes **anonymous** volumes only; **named** volumes require explicit `docker volume rm`) is a classic closing verification question in interviews.

```bash
# Even with -f and -v, Named Volume 'pg-prod-data' remains 100% intact!
docker container rm -fv temp-pg-reader
docker volume inspect pg-prod-data
```

</div>

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 07. Dockerfile & BuildKit](./07_Dockerfile_and_BuildKit_Optimization.md) | [➡️ Next: 09. Docker Networking](./09_Docker_Networking.md)

</div>
