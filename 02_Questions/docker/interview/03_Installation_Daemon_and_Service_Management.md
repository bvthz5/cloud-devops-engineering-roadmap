<div align="center">

# 03. Installation, Daemon, and Service Management — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Systemd, Daemon Config & Contexts**

[⬅️ Prev: 02. Architecture & Runtime](./02_Docker_Architecture_and_Runtime.md) | [🏠 Master Index](./README.md) | [➡️ Next: 04. Images & Layers](./04_Docker_Images_and_Layers.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Packages & Editions** | Official `download.docker.com` repository vs distro packages, `docker-ce`, `docker-ce-cli`, `containerd.io`, `buildx` & `compose` plugins |
| **Systemd Service Control** | `docker.service`, `docker.socket` (on-demand activation), `containerd.service`, `systemctl` & `journalctl` diagnostics |
| **Daemon Configuration** | `/etc/docker/daemon.json` (`log-driver`, `data-root`, `registry-mirrors`, `live-restore`), JSON validation, `reload` vs `restart` |
| **Socket Security & Rootless** | `/var/run/docker.sock` (`root:docker` `0660`), `docker` group host-root equivalence, Rootless Docker (`dockerd-rootless.sh`) |
| **Diagnostics & Contexts** | `docker version` (API negotiation & mismatch), `docker system info`, `docker context` over SSH vs `DOCKER_HOST` |

---

## 📊 Quick Comparison: Rootful Docker vs Rootless Docker

| Dimension | Standard (Rootful) Docker | Rootless Docker |
|:---|:---|:---|
| **Daemon User** | Runs `dockerd` and `containerd` as host **`root` (UID 0)** | Runs `dockerd-rootless.sh` as an **unprivileged host UID** (e.g., `1000`) |
| **Kernel Isolation** | Standard namespaces (`userns-remap` optional) | Mandatory **Linux User Namespace (`CLONE_NEWUSER`)** mapping |
| **Unix Socket Path** | `/var/run/docker.sock` (`root:docker`, `0660`) | `$XDG_RUNTIME_DIR/docker.sock` (e.g., `/run/user/1000/docker.sock`) |
| **Data & Config Paths** | `/var/lib/docker` & `/etc/docker/daemon.json` | `~/.local/share/docker` & `~/.config/docker/daemon.json` |
| **Container Escape Impact** | Compromises full **host `root`** | Confined strictly to that unprivileged Linux user's permissions |
| **Limitations** | None (full port binding, `iptables`, Overlay2) | Cannot bind `< 1024` privileged ports by default; user-space network overhead (`rootlesskit`/`slirp4netns`) |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. Which five official packages make up a modern Docker Engine installation on Linux?

**Difficulty:** Beginner | Installing **[Docker Engine](https://docs.docker.com/engine/install/ubuntu/)** from Docker's official repository deploys **`docker-ce`** (daemon), **`docker-ce-cli`** (CLI client), **`containerd.io`** (runtime), **`docker-buildx-plugin`** (BuildKit builder), and **`docker-compose-plugin`** (`docker compose` v2).

### Q2. Where is the Docker Daemon configuration file located on Linux?

**Difficulty:** Beginner | On standard rootful Linux installations, **[`dockerd`](https://docs.docker.com/engine/daemon/)** reads its persistent JSON configuration from **`/etc/docker/daemon.json`** (which does not exist until created by an administrator).

### Q3. What is the difference between `docker version` and `docker info`?

**Difficulty:** Beginner | **[`docker version`](https://docs.docker.com/reference/cli/docker/version/)** prints software and API versions for both the Client and Server (`dockerd`, `containerd`, `runc`), whereas **[`docker system info`](https://docs.docker.com/reference/cli/docker/system/info/)** (`docker info`) displays host-wide runtime state such as container/image counts, storage driver, cgroup version, RAM/CPU, and logging driver.

### Q4. What are the default permissions of `/var/run/docker.sock` on Linux?

**Difficulty:** Beginner | On Linux, **`/var/run/docker.sock`** is owned by user **`root`** and group **`docker`** with socket permissions **`srw-rw----` (`0660`)**, restricting local API access to `root` and members of the `docker` group.

### Q5. Which three `systemd` units manage the Docker stack on Linux?

**Difficulty:** Beginner | Modern Linux distributions manage Docker through **`containerd.service`** (high-level runtime), **`docker.socket`** (IPC socket listener for on-demand activation), and **`docker.service`** (the `dockerd` daemon itself).

### Q6. What is Rootless Docker?

**Difficulty:** Beginner | **[Rootless Docker](https://docs.docker.com/engine/security/rootless/)** runs the entire `dockerd` daemon and all containers inside a Linux **user namespace** under an ordinary non-root user account, mitigating host-root privilege escalation risks if the daemon or runtime is compromised.

### Q7. What is a Docker Context?

**Difficulty:** Beginner | A **[Docker Context](https://docs.docker.com/engine/manage-resources/contexts/)** is a named client-side connection profile stored under `~/.docker/contexts/` that bundles an endpoint URL (such as a local socket or remote `ssh://` host) and TLS credentials so a single CLI can switch cleanly across multiple daemons.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. Why should production Linux servers use Docker's official `download.docker.com` repository instead of default OS packages (`docker.io`)?

**Difficulty:** Beginner | **Answer:** Default OS distribution repositories (`apt install docker.io` on Ubuntu or `podman-docker` on RHEL) often ship older, distribution-repackaged snapshots or Podman compatibility wrappers, whereas **`download.docker.com`** delivers upstream-tested **[Docker CE](https://docs.docker.com/engine/install/)** releases, timely CVE security patches, and bundled `buildx`/`compose` v2 plugins.

- **Technical Explanation:** Relying on distro-maintained `docker.io` frequently leaves servers without modern `docker compose` plugin support or recent BuildKit features, and mixing distro packages (`docker.io`) with official `docker-ce` packages causes binary/socket package conflicts.
- **Important Interview Points:** Mention removing conflicting legacy packages (`docker.io`, `docker-doc`, `podman-docker`) before configuring the GPG-signed `download.docker.com` repository.

```bash
# Verify installed Docker CE and CLI plugin package versions on Debian/Ubuntu
dpkg -l | grep -E "docker-ce|containerd.io"
```

### Q9. Explain the specific responsibility of each package in the Docker CE suite.

**Difficulty:** Beginner | **Answer:** Docker splits its Linux distribution into modular packages: **`docker-ce`** (`dockerd` server), **`docker-ce-cli`** (`docker` binary), **`containerd.io`** (`containerd` + `runc` runtime), **`docker-buildx-plugin`** (multi-platform BuildKit builds), and **`docker-compose-plugin`** (multi-container `docker compose`).

- **Technical Explanation:** Modular packaging allows installing *only* `docker-ce-cli` + `docker-buildx-plugin` on an administrative bastion machine that connects remotely to a daemon without running `dockerd` locally, and lets `containerd.io` receive independent security updates.
- **Important Interview Points:** Note that `docker compose` (with a space) comes from `docker-compose-plugin` (installed under `/usr/libexec/docker/cli-plugins/`), replacing the deprecated standalone `docker-compose` v1 script.

```bash
# Inspect installed Docker CLI plugins (buildx, compose, scout)
docker info --format '{{range .ClientInfo.Plugins}}{{.Name}}: {{.Version}}{{"\n"}}{{end}}'
```

### Q10. How does daemon lifecycle management differ between native Linux Docker Engine and Docker Desktop?

**Difficulty:** Beginner | **Answer:** On native Linux, **`dockerd`** is a first-class OS background daemon managed directly by **`systemd`** (`systemctl start/stop/enable docker`) running at boot without any user login. **[Docker Desktop](https://docs.docker.com/desktop/)** manages `dockerd` inside a user-session Linux VM controlled via a desktop GUI application.

- **Technical Explanation:** On a headless Linux production host, `systemd` supervises `dockerd`, captures daemon logs into `journald`, enforces restart policies (`Restart=always`), and configures `/etc/docker/daemon.json` directly on the host filesystem.
- **Important Interview Points:** If an interviewer asks how you restart Docker on a Linux server, always answer with `sudo systemctl restart docker`—never GUI menus.

### Q11. Which `systemd` and `journalctl` commands are essential for managing `dockerd` on Linux?

**Difficulty:** Beginner | **Answer:** Administrators use **`systemctl`** (`start`, `stop`, `restart`, `reload`, `enable --now`, `status`) to control **[`docker.service`](https://docs.docker.com/engine/daemon/start/)**, and **`journalctl -u docker.service`** to inspect daemon startup logs, stack traces, and runtime warnings.

- **Technical Explanation:** Running `sudo systemctl enable --now docker` both creates the boot-time symlink under `multi-user.target.wants` and starts the daemon immediately. When troubleshooting crashes or slow startups, `journalctl -u docker.service --no-pager -n 50` exposes exact Go error messages emitted by `dockerd`.
- **Important Interview Points:** Always check `systemctl status docker` AND `journalctl -u docker -xe` together, because `status` truncates to the last ~10 log lines.

```bash
# Enable Docker at boot, verify status, and tail recent daemon logs
sudo systemctl enable --now docker.service
sudo systemctl status docker.service --no-pager
sudo journalctl -u docker.service -n 30 --no-pager
```

### Q12. When should you use `docker version` versus `docker system info` during troubleshooting?

**Difficulty:** Beginner | **Answer:** Run **[`docker version`](https://docs.docker.com/reference/cli/docker/version/)** first to verify whether the CLI can reach `dockerd` and check Client/Server API compatibility. Run **[`docker system info`](https://docs.docker.com/reference/cli/docker/system/info/)** (`docker info`) to audit host-level daemon settings like storage driver (`overlay2`), `cgroup` driver (`systemd`), `data-root`, and active container states.

- **Technical Explanation:** If `dockerd` is stopped or unreachable, `docker version` immediately prints the **Client** block cleanly and errors out on the **Server** block (`Cannot connect to the Docker daemon`), instantly isolating daemon connectivity or socket permission problems.
- **Important Interview Points:** Mention using `--format` Go templates with both commands in automation scripts rather than fragile `grep`/`awk` text parsing.

```bash
# Extract key daemon health settings cleanly using Go templates
docker system info --format 'Driver={{.Driver}} | CgroupVersion={{.CgroupVersion}} | DataRoot={{.DockerRootDir}}'
```

### Q13. Why does a non-root user see `permission denied while trying to connect to the Docker daemon socket`?

**Difficulty:** Beginner | **Answer:** By default, the Docker CLI connects to **`/var/run/docker.sock`**, which has `srw-rw----` (`0660`) permissions owned by `root:docker`. An ordinary Linux user who is neither `root` nor in the `docker` group lacks read/write access to that Unix socket.

- **Technical Explanation:** After adding a trusted administrator via `sudo usermod -aG docker $USER`, Linux group membership is only evaluated at login—so the user must log out and back in (or run `newgrp docker` in the current shell) before `id -nG` reflects the `docker` group.
- **Important Interview Points:** Never fix socket permission errors with `chmod 666 /var/run/docker.sock`—that grants every unprivileged process on the host instant root equivalence!

```bash
# Check socket permissions and add a trusted admin user to the docker group
ls -l /var/run/docker.sock
sudo usermod -aG docker "$USER"
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. Why does adding a Linux user to the `docker` group grant passwordless host-root equivalence?

**Difficulty:** Intermediate | **Answer:** Anyone with write access to `/var/run/docker.sock` can instruct **[`dockerd`](https://docs.docker.com/engine/install/linux-postinstall/#manage-docker-as-a-non-root-user)** (which runs as UID 0 `root`) to mount the entire host `/` filesystem into a container and modify `/etc/shadow` or `/etc/sudoers` as `root` **without typing a `sudo` password**.

- **Technical Explanation:** For example, a `docker`-group user can run `docker container run --rm -v /:/host alpine sh -c "chroot /host useradd ..."`. Because the container process defaults to UID 0 and shares UID mapping with the host in rootful mode, changes made inside `/host` execute with unrestricted host `root` authority.
- **Important Interview Points:** Treat `docker` group membership as stricter than `sudo` (since `sudo` at least logs commands and can prompt for a password/MFA); recommend **Rootless Docker** for untrusted or shared multi-user hosts.

### Q15. How does `docker.socket` (systemd socket activation) work alongside `docker.service`?

**Difficulty:** Intermediate | **Answer:** **`docker.socket`** tells `systemd` to create and listen on `/var/run/docker.sock` at boot even before `dockerd` is running. The moment a client sends the first Docker command to `/var/run/docker.sock`, `systemd` automatically starts **`docker.service`** on demand and hands the open file descriptor (`fd://`) to `dockerd`.

- **Technical Explanation:** This also explains a classic Linux gotcha: if you run `sudo systemctl stop docker.service` *without* stopping `docker.socket`, `systemd` warns `Stopping 'docker.service', but its triggering units are still active: docker.socket`—and the very next `docker ps` command will silently wake `dockerd` back up!
- **Important Interview Points:** To keep `dockerd` completely stopped during maintenance, stop **both** units: `sudo systemctl stop docker.socket docker.service`.

```bash
# Stop both socket activation and the daemon so CLI polls do not auto-restart dockerd
sudo systemctl stop docker.socket docker.service
```

### Q16. Which production settings belong in `/etc/docker/daemon.json`, and why is log rotation critical?

**Difficulty:** Intermediate | **Answer:** Production Linux hosts always configure **[`/etc/docker/daemon.json`](https://docs.docker.com/reference/cli/dockerd/#daemon-configuration-file)** to enforce **container log rotation** (`log-driver` + `max-size`/`max-file`), **`live-restore: true`**, explicit **`exec-opts` (`native.cgroupdriver=systemd`)**, and optional **`data-root`** or **`registry-mirrors`**.

- **Technical Explanation:** Out of the box, Docker's `json-file` logging driver has **no maximum file size limit**, meaning a chatty container writing to `stdout` can fill `/var/lib/docker/containers/<id>/<id>-json.log` until the host root disk hits 100% full and crashes the node. Setting `"log-driver": "local"` or capping `json-file` with `"max-size": "50m"` prevents disk exhaustion.
- **Important Interview Points:** Mentioning **unbounded default `json-file` logs** in `daemon.json` immediately signals real production operational experience!

```bash
# Example production-hardened /etc/docker/daemon.json
cat <<'EOF' | sudo tee /etc/docker/daemon.json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "50m", "max-file": "3" },
  "live-restore": true,
  "exec-opts": ["native.cgroupdriver=systemd"]
}
EOF
```

### Q17. What is the difference between `systemctl reload docker` and `systemctl restart docker`?

**Difficulty:** Intermediate | **Answer:** **`systemctl reload docker`** sends **`SIGHUP`** to the running `dockerd` PID so it re-reads dynamic settings in `/etc/docker/daemon.json` seamlessly with zero daemon downtime. **`systemctl restart docker`** terminates `dockerd` completely and starts a new process (which stops all running containers unless `live-restore` is active).

- **Technical Explanation:** Dynamic options like `debug`, `log-level`, `live-restore`, `max-concurrent-downloads`, and `registry-mirrors` reload cleanly on `SIGHUP`. Structural startup options like changing `data-root`, `storage-driver`, or `bip` bridge IP subnets require a full `systemctl restart docker`.
- **Important Interview Points:** Always validate `/etc/docker/daemon.json` syntax (`sudo dockerd --validate`) before reloading or restarting.

```bash
# Validate daemon.json syntax safely before sending SIGHUP reload
sudo dockerd --validate --config-file /etc/docker/daemon.json
sudo systemctl reload docker.service
```

### Q18. How do you create and use Docker Contexts to manage remote Linux hosts over SSH?

**Difficulty:** Intermediate | **Answer:** **[`docker context`](https://docs.docker.com/engine/manage-resources/contexts/)** lets you register named remote endpoints (such as `ssh://deploy@prod-host-01`) once and switch active targets via `docker context use <name>` or per-command via `docker --context <name>` without exposing TCP ports.

- **Technical Explanation:** Under the hood, an SSH context opens a standard SSH connection using your `~/.ssh/config` keys and SSH agent, proxying Docker API calls directly into the remote host's Unix socket. Switching back to your local machine is a single `docker context use default`.
- **Important Interview Points:** Use `docker --context prod container ls` for single dangerous commands so you don't accidentally stay pointed at production in your interactive shell!

```bash
# Create an SSH context, list contexts, and query remote containers safely
docker context create prod-node --docker "host=ssh://devops@10.20.1.15"
docker context ls
docker --context prod-node container ls
```

### Q19. Why are Docker Contexts safer than `DOCKER_HOST`, and what is their precedence order?

**Difficulty:** Intermediate | **Answer:** Exporting `DOCKER_HOST=ssh://prod` in a terminal is invisible in a default prompt and easy to forget, leading engineers to accidentally run `docker system prune -af` against production thinking they are on `localhost`. **Docker Contexts** persist visibly in `docker context ls` and support TLS metadata cleanly.

- **Technical Explanation:** Precedence from highest to lowest is: (1) CLI `--host` (`-H`) flag, (2) **`DOCKER_HOST` environment variable**, (3) CLI `--context` (`-c`) flag, (4) active context set via `docker context use`, and (5) `default` local socket. Notice **`DOCKER_HOST` silently overrides `docker context use`**!
- **Important Interview Points:** Knowing that a lingering `DOCKER_HOST` env var overrides `docker context use` is a classic CLI troubleshooting question.

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. How does Rootless Docker (`dockerd-rootless.sh`) work internally, and what are its trade-offs?

**Difficulty:** Advanced | **Answer:** **[Rootless Docker](https://docs.docker.com/engine/security/rootless/)** uses `RootlessKit` and `newuidmap`/`newgidmap` (`/etc/subuid` and `/etc/subgid`) to launch `dockerd`, `containerd`, and `runc` inside an unprivileged **Linux User Namespace**, mapping `root` (UID 0) inside the container to a high unprivileged UID (such as `100000`) on the host.

- **Technical Explanation:** Because unprivileged users cannot create host `veth` bridge interfaces or bind privileged ports `< 1024`, Rootless Docker uses user-space networking (`slirp4netns` or `pasta`) and stores images under `~/.local/share/docker`. To delegate `cgroup` CPU/RAM limits to non-root users, the host must run **`cgroup` v2** with `systemd` user sessions (`loginctl enable-linger`).
- **Important Interview Points:** Highlight both the huge security win (container escape lands as unprivileged UID) and real trade-offs (user-space network throughput overhead, ports `< 1024` require `sysctl` or `CAP_NET_BIND_SERVICE`, no AppArmor).

```bash
# Install and check user-scoped systemd unit for Rootless Docker (run as non-root user!)
dockerd-rootless-setuptool.sh check
systemctl --user status docker.service --no-pager
```

### Q21. Why does `dockerd` fail to start with `unable to configure the Docker daemon with file /etc/docker/daemon.json: the following directives are specified both as a flag and in the configuration file`?

**Difficulty:** Advanced | **Answer:** `dockerd` strictly forbids defining the **exact same option** in both its command-line startup flags (`ExecStart` in `docker.service`) and `/etc/docker/daemon.json`. On `systemd` Linux hosts, `"hosts": [...]` is the #1 culprit!

- **Technical Explanation:** The default `/lib/systemd/system/docker.service` specifies `ExecStart=/usr/bin/dockerd -H fd:// --containerd=...`. If you also add `"hosts": ["unix:///var/run/docker.sock", "tcp://127.0.0.1:2376"]` inside `/etc/docker/daemon.json`, `-H` conflicts with `"hosts"` and `dockerd` aborts immediately. You must override `ExecStart=` using a `systemd` drop-in (`sudo systemctl edit docker.service`) to clear `-H fd://`.
- **Important Interview Points:** Mentioning the **`-H fd://` vs `"hosts"` conflict** and fixing it via **`systemctl edit docker`** (never editing `/lib/systemd/system/docker.service` directly, which `apt`/`dnf` upgrades overwrite!) is a senior-caliber answer.

```bash
# Inspect active systemd unit ExecStart line and any drop-in overrides
systemctl cat docker.service | grep -E "^#|ExecStart"
```

### Q22. How do the Docker CLI and Daemon handle API version mismatches, and how do you troubleshoot them?

**Difficulty:** Advanced | **Answer:** Each Docker Engine release supports a range of REST API versions (e.g., `1.24` minimum up to `1.47` current) and automatically **negotiates compatibility** down if a newer CLI talks to an older daemon. If a CLI is newer than an ancient daemon lacking negotiation, or a daemon drops deprecated old API versions (`client version X is too old`), requests fail with an API mismatch error.

- **Technical Explanation:** Run `docker version` to inspect `API version` and `Minimum API version` on both Client and Server. As an immediate temporary workaround when connecting a newer CLI to an older remote daemon, set `export DOCKER_API_VERSION=<server-api-version>` before upgrading the outdated component.
- **Important Interview Points:** `DOCKER_API_VERSION` is an emergency compatibility bridge, whereas aligning `docker-ce-cli` and `docker-ce` versions is the permanent fix.

```bash
# Compare Client API version against Server API & Minimum API versions
docker version --format 'Client API: {{.Client.APIVersion}} | Server API: {{.Server.APIVersion}} (Min: {{.Server.MinAPIVersion}})'
```

### Q23. How do you safely migrate Docker's storage root (`/var/lib/docker`) to a dedicated disk volume on Linux?

**Difficulty:** Advanced | **Answer:** Stop both `docker.socket` and `docker.service`, sync `/var/lib/docker/` to the new mountpoint preserving all Linux permissions/xattrs/hardlinks (`rsync -aHAX`), set **`"data-root": "/mnt/docker-data"`** in `/etc/docker/daemon.json`, start Docker, and verify `DockerRootDir` before deleting the old directory.

- **Technical Explanation:** Using plain `cp -r` corrupts Overlay2 hardlinks, special whiteout character devices, and extended attributes (`xattrs`), breaking existing image layers. Keeping the old `/var/lib/docker` temporarily renamed (`/var/lib/docker.bak`) provides an instant rollback path until containers are verified healthy.
- **Important Interview Points:** Emphasize stopping `docker.socket` + `rsync -aHAX` + `"data-root"` (note legacy `"graph"` key was deprecated and removed).

---

## 🛠️ Part 5: Scenario-Based Questions

### Q24. Scenario: A junior admin edits `/etc/docker/daemon.json` and runs `systemctl restart docker`, which fails immediately with `exit-code`. Walk through your exact troubleshooting sequence.

**Difficulty:** Intermediate | **Answer:** First inspect `sudo journalctl -u docker.service -n 40 --no-pager` to read the exact failure reason, validate JSON syntax with `jq . /etc/docker/daemon.json`, and run **`sudo dockerd --validate`** to catch unrecognized keys or CLI flag conflicts before restarting `docker.service`.

- **Technical Explanation:** Over 90% of `daemon.json` startup failures stem from three mistakes: (1) invalid JSON syntax such as a **trailing comma** after the last key, (2) a typo in a key name (e.g., `log-options` instead of `log-opts`), or (3) specifying `"hosts"` in `daemon.json` alongside `-H fd://` in `docker.service`.
- **Important Interview Points:** Never run `dockerd` manually in the foreground on production without `--validate` while `systemd` might still retry starting it; `dockerd --validate` tests configuration offline cleanly and exits `0`.

```bash
# Validate JSON formatting and test daemon configuration without starting dockerd
jq empty /etc/docker/daemon.json && sudo dockerd --validate
```

### Q25. Scenario: You run `docker context use staging`, which outputs `Current context is now "staging"`, yet `docker container ls` still displays containers from `dev`. Why?

**Difficulty:** Intermediate | **Answer:** The shell environment has **`DOCKER_HOST`** (or `DOCKER_CONTEXT`) exported, which takes higher precedence than the active context stored in `~/.docker/config.json`. Even `docker context ls` will print a warning banner indicating `DOCKER_HOST` is overriding the selected context.

- **Technical Explanation:** Running `env | grep DOCKER_` exposes lingering shell variables like `DOCKER_HOST=ssh://dev-host` set in `~/.bashrc` or earlier in the session. Running `unset DOCKER_HOST DOCKER_CONTEXT` immediately restores control to `docker context use staging`.
- **Important Interview Points:** Always run `env | grep DOCKER` whenever the Docker CLI talks to an unexpected endpoint or ignores context switches.

```bash
# Detect and clear environment variables overriding active Docker Context
env | grep ^DOCKER_
unset DOCKER_HOST DOCKER_CONTEXT
```

### Q26. Scenario: On a shared Linux build/dev server used by 12 developers, security compliance prohibits granting `root` or `docker`-group privileges to developer accounts. How do you still provide each developer a working Docker environment?

**Difficulty:** Advanced | **Answer:** Deploy **[Rootless Docker](https://docs.docker.com/engine/security/rootless/)** per developer account using `dockerd-rootless-setuptool.sh install` (with `uidmap` installed and `/etc/subuid` + `/etc/subgid` ranges configured). Each developer gets their own isolated `systemd --user` `docker.service` and private socket `/run/user/<UID>/docker.sock`.

- **Technical Explanation:** Developer A cannot see, stop, or inspect Developer B's images or containers, and neither developer belongs to the privileged `docker` group or can mount host root filesystems (`/`). Point each user's CLI via `docker context use rootless` or `DOCKER_HOST=unix://$XDG_RUNTIME_DIR/docker.sock`.
- **Important Interview Points:** Multi-user isolation without host-root exposure is the textbook enterprise use case for Rootless Docker.

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q27. What happens if `containerd.service` stops or is disabled on a Linux Docker host?

**Difficulty:** Beginner | **Answer:** Because `docker.service` declares `Requires=containerd.service` and `After=containerd.service` in its `systemd` unit file, `dockerd` **cannot start without `containerd`**, and stopping `containerd.service` forces `systemd` to stop `docker.service` as well.

- **Technical Explanation:** Conversely, restarting `docker.service` does *not* stop `containerd.service`, which is why `"live-restore": true` allows `containerd` and `containerd-shim` processes to keep containers alive across a `dockerd` restart.
- **Important Interview Points:** Know the `systemd` dependency direction: **`docker.service` depends on `containerd.service`, not vice versa**.

### Q28. Can every setting in `/etc/docker/daemon.json` be applied with `systemctl reload docker`?

**Difficulty:** Intermediate | **Answer:** **No.** `systemctl reload docker` (`SIGHUP`) only applies runtime-tunable parameters (`live-restore`, `debug`, `log-level`, `registry-mirrors`, `insecure-registries`, `labels`). Core initialization settings—such as `data-root`, `storage-driver`, `bip` (bridge IP), `userns-remap`, and `exec-opts`—require a full **`systemctl restart docker`**.

- **Technical Explanation:** If you modify a non-reloadable setting and run `systemctl reload docker`, `dockerd` logs a warning in `journalctl -u docker` and ignores or rejects that change while keeping existing settings active.
- **Important Interview Points:** Always verify your change actually took effect in `docker system info` after running `systemctl reload docker`.

### Q29. Where does Docker store all images, layers, containers, volumes, and network state on Linux?

**Difficulty:** Beginner | **Answer:** On standard rootful Linux systems, Docker stores everything under **`/var/lib/docker/`** (organized into subdirectories like `overlay2/`, `image/`, `containers/`, `volumes/`, and `network/`). In Rootless Docker, this moves to **`~/.local/share/docker/`**.

- **Technical Explanation:** You should treat `/var/lib/docker/` as an internal database owned strictly by `dockerd`—never manually edit or delete files inside `/var/lib/docker/overlay2/` with `rm`, as doing so corrupts image metadata references; always clean disk space via `docker system prune` / `docker image prune`.
- **Important Interview Points:** Pair `/var/lib/docker` knowledge with `docker system df` for safe disk-usage inspection!

```bash
# Safely audit disk space consumed by images, containers, volumes, and build cache
docker system df -v
```

---

<div align="center">

[⬅️ Prev: 02. Architecture & Runtime](./02_Docker_Architecture_and_Runtime.md) | [🏠 Master Index](./README.md) | [➡️ Next: 04. Images & Layers](./04_Docker_Images_and_Layers.md)

</div>

</div>
