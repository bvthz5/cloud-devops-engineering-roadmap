# Chapter 24 — Linux Process and Service Management

---

## ⚡ Chapter 24: Core Questions & Answers

### Q1. What is a Linux process?

**Difficulty:** Beginner | **Answer:** A **Linux process** is a running instance of a program managed by the kernel, isolated in its own virtual address space and tracked by a unique **Process ID (PID)** alongside its Parent PID (**PPID**), UID/GID credentials, open file descriptors, environment variables, and CPU scheduling state.

- **How Processes Are Created (`fork` + `exec`):**
  1. A parent process calls **`fork()`** (or `clone()`) to create a child copy of itself using **Copy-on-Write (CoW)** memory pages.
  2. The child calls **`execve()`** to replace its memory image with the new program binary while keeping its PID.
  3. When the child finishes, it calls **`exit()`** and returns an exit code (`0` = success, non-zero = error) to its parent via **`wait()`**.
- **Special Processes:**
  - **PID 1 (`systemd` or `init`):** The ancestor of all user-space processes; adopts orphaned processes whose parents exited early.
  - **Threads (LWPs):** Lightweight execution units inside a single process that share the same memory space and file descriptors (each thread has a unique Kernel Thread ID / TID).
  - **Daemons:** Long-running background processes detached from any controlling terminal (e.g., `sshd`, `nginx`, `dockerd`).

---

### Q2. What are Linux process states?

**Difficulty:** Intermediate | **Answer:** Throughout its lifecycle, every Linux process transitions between distinct kernel scheduling states—primarily **Running/Runnable (`R`)**, **Interruptible Sleep (`S`)**, **Uninterruptible Sleep (`D`)**, **Stopped (`T`)**, and **Zombie (`Z`)**—which appear in the `STAT` column of `ps` and the `S` column of `top`.

```text
   fork() ──► [ R: Runnable / Running ] ◄──(CPU & Event Ready)──┐
                   │           │                                │
        (Waits for I/O /       │ (Waits for slow disk/NFS I/O)  │
         network / timer)      ▼                                │
                   │     [ D: Uninterruptible Sleep ] ──────────┤
                   ▼                                            │
             [ S: Interruptible Sleep ] ────────────────────────┘
                   │
        (exit() called; parent hasn't called wait() yet)
                   ▼
             [ Z: Zombie (Defunct) ] ──(Parent reaps or dies)──► Removed
```

| State Code | Name | Meaning & Operational Impact |
| :--- | :--- | :--- |
| **`R`** | Running / Runnable | Currently executing on a CPU core or waiting in the CPU run queue. |
| **`S`** | Interruptible Sleep | Waiting for an event (network packet, timer, user input); wakes immediately on signals. |
| **`D`** | Uninterruptible Sleep | Blocked inside a kernel syscall (usually disk or hung **NFS** I/O); **cannot be killed even with `SIGKILL` (`kill -9`)** until I/O finishes or times out, and contributes to **load average**. |
| **`T`** | Stopped / Traced | Paused by a job-control signal (`SIGSTOP`/`Ctrl+Z`) or a debugger (`strace`/`gdb`). |
| **`Z`** | Zombie (Defunct) | Process has terminated and freed its memory, but its PID entry remains in the process table waiting for its **parent** to read its exit code. *(Cannot be killed with `kill -9`; kill or fix the parent process to reap it.)* |

---

### Q3. How do `ps` and `top` work?

**Difficulty:** Beginner | **Answer:** **`ps`** captures a **static, one-time snapshot** of running processes from `/proc` ideal for scripting and grepping, whereas **`top`** provides an **interactive, continuously refreshing real-time monitor** showing system uptime, CPU/memory/swap totals, load average, and sorted resource-consuming processes.

- **Essential `ps` Commands:**
  ```bash
  # BSD-style: all processes with user, CPU%, MEM%, STAT, start time, and command
  ps aux

  # Sort top 10 CPU- or memory-consuming processes
  ps aux --sort=-%cpu | head -n 11
  ps aux --sort=-%mem | head -n 11

  # UNIX-style: inspect process tree hierarchy (PID, PPID, forest)
  ps -ef --forest
  ```
- **Using `top` Interactively:**
  - Press **`P`** to sort by CPU%, **`M`** to sort by Memory%, **`1`** to expand per-CPU-core usage, **`c`** to toggle full command-line arguments, **`H`** to toggle threads, and **`k`** to send a kill signal to a PID.
  - **Batch mode for logs/scripts:** `top -b -n 1` prints a clean non-interactive snapshot.

---

### Q4. How does `htop` work?

**Difficulty:** Beginner | **Answer:** **`htop`** is a modern, user-friendly alternative to `top` featuring color-coded per-core CPU/memory/swap meters, horizontal and vertical scrolling for long command lines, mouse support, interactive tree view, and single-key filtering/signaling without typing PIDs manually.

- **High-Productivity `htop` Shortcuts:**
  - **`F5` (`t`):** Toggle **Tree View** to visually trace parent-child process relationships (e.g., master `nginx` vs worker processes).
  - **`F4` (`\`):** Filter processes live by substring (e.g., `python` or `postgres`).
  - **`F3` (`/`):** Search for a specific process without hiding others.
  - **`F6`:** Choose sort column (`PERCENT_CPU`, `PERCENT_MEM`, `TIME+`).
  - **`F9` (`k`):** Open interactive signal menu (`SIGTERM`, `SIGKILL`, `SIGHUP`)—or press **`Space`** to tag multiple processes and kill them together.
  - **`u`:** Filter processes owned by a specific user.

---

### Q5. How do `kill` and Linux signals (`SIGTERM`, `SIGKILL`, `SIGHUP`) work?

**Difficulty:** Intermediate | **Answer:** **`kill`** sends an asynchronous **software interrupt (signal)** to a process by PID (`kill -SIGNAL PID`), telling the kernel either to deliver the signal to the process's signal handler (for graceful shutdown or config reload) or to terminate it immediately (`SIGKILL`).

- **Critical Signals Every DevOps Engineer Must Know:**

| Signal | Number | Catchable / Ignorable? | Behavior & Production Use Case |
| :--- | :--- | :--- | :--- |
| **`SIGHUP`** | `1` | Yes | Hangup / Reload: Traditionally sent when a terminal closes; modern daemons (`nginx`, `sshd`) catch it to **reload configuration files without dropping connections**. |
| **`SIGINT`** | `2` | Yes | Interrupt (`Ctrl+C`): Requests clean interactive cancellation. |
| **`SIGKILL`** | `9` | **No** | **Force kill immediately** by the kernel; process cannot flush buffers, close DB transactions, or clean temp/PID files. **Last resort only!** |
| **`SIGTERM`** | `15` | Yes (Default of `kill`) | **Graceful termination request**: allows apps/containers (`docker stop`, `k8s` Pod termination) to drain active HTTP requests and shut down cleanly. |
| **`SIGSTOP` / `SIGCONT`** | `19` / `18` | **No** (`SIGSTOP`) | Pause / Resume process execution. |

```bash
kill 4512               # Sends SIGTERM (15) — graceful shutdown (try first!)
kill -HUP 4512          # Reloads daemon config without restarting PID
kill -9 4512            # Sends SIGKILL (9) — immediate kernel termination
pkill -f "celery worker" # Signal processes matching command pattern
killall -SIGTERM nginx  # Signal all processes named 'nginx'
```

---

### Q6. How do background and foreground jobs work (`&`, `jobs`, `fg`, `bg`, `nohup`)?

**Difficulty:** Intermediate | **Answer:** Bash **job control** lets you run commands asynchronously in the **background (`&`)**, suspend a running foreground command (`Ctrl+Z`), list active shell jobs (**`jobs`**), resume them in the background (**`bg`**) or foreground (**`fg`**), and detach them from terminal hangup (`SIGHUP`) using **`nohup`** or **`tmux`/`screen`**.

- **Interactive Job-Control Workflow:**
  ```bash
  # 1. Start a long script directly in the background (&)
  ./backup.sh > backup.log 2>&1 &

  # 2. Or pause a running foreground command with Ctrl+Z, then resume in background
  # (Press Ctrl+Z) -> [1]+ Stopped   ./backup.sh
  bg %1                   # Resumes job #1 in background

  # 3. List jobs in current shell session
  jobs -l                 # Shows job ID [1], PID, state, command

  # 4. Bring job #1 back to foreground
  fg %1
  ```
- **Surviving SSH Disconnects (`nohup`, `disown`, `tmux`):**
  - If your SSH connection drops, the shell sends **`SIGHUP`** to all child jobs, killing them.
  - **`nohup ./sync.sh > sync.log 2>&1 &`**: Ignores `SIGHUP` and redirects output to a file (`nohup.out` by default).
  - **`disown -h %1`**: Detaches an already-started background job from the shell's job table so it won't receive `SIGHUP`.
  - **Best Practice (`tmux` / `screen`):** For interactive long tasks (DB migrations, OS upgrades), run inside `tmux` so you can detach and reattach from anywhere.

---

### Q7. What is `systemd` architecture?

**Difficulty:** Intermediate | **Answer:** **`systemd`** is the modern Linux initialization system (`PID 1`) and service manager that boots user space in parallel via dependency graphs and manages services, sockets, timers, mounts, and logs through declarative **unit files** and modular helper daemons.

- **Key Architectural Concepts:**
  - **Parallel Startup & Socket/D-Bus Activation:** Instead of serial SysVinit shell scripts, `systemd` creates listening sockets upfront and launches dependent services concurrently.
  - **Control Groups (`cgroups`):** Every service runs inside its own dedicated `cgroup`, guaranteeing clean resource accounting (CPU/RAM limits) and ensuring *all* child processes of a service can be reliably stopped.
  - **Targets (Replacing SysV Runlevels):** Logical synchronization points—`multi-user.target` (standard CLI server, replaces runlevel 3) and `graphical.target` (desktop, replaces runlevel 5).
  - **Core Components:**
    - `systemd` (`PID 1`): Service & unit supervisor.
    - `journald`: Structured binary logging daemon (`journalctl`).
    - `udevd`: Dynamic hardware device node manager.
    - `systemd-resolved` / `systemd-networkd` / `systemd-timesyncd`: DNS, networking, and NTP daemons.
- **Unit File Precedence (Highest to Lowest):**
  1. `/etc/systemd/system/` — Local administrator overrides and custom units (**always edit here**).
  2. `/run/systemd/system/` — Volatile runtime units.
  3. `/usr/lib/systemd/system/` (or `/lib/systemd/system/`) — Vendor/package defaults (never edit directly; updates overwrite them).

---

### Q8. How does `systemctl` work?

**Difficulty:** Beginner | **Answer:** **`systemctl`** is the primary CLI utility for controlling `systemd`—used to start, stop, restart, reload, enable/disable at boot, mask, and inspect the live state and dependencies of services and targets.

```bash
# Runtime lifecycle (immediate effect, does NOT change boot persistence)
sudo systemctl start nginx
sudo systemctl stop nginx
sudo systemctl restart nginx
sudo systemctl reload nginx         # Reloads config without dropping PID if supported
sudo systemctl reload-or-restart nginx

# Boot persistence (creates/removes symlinks under /etc/systemd/system/*.wants/)
sudo systemctl enable nginx         # Start automatically at boot
sudo systemctl enable --now nginx   # Enable at boot AND start immediately
sudo systemctl disable nginx
sudo systemctl mask nginx           # Symlinks unit to /dev/null (cannot be started even manually)

# Inspection & diagnostics
systemctl status nginx              # Active state, PID, cgroup tree, recent journal lines
systemctl list-units --type=service --state=running
systemctl --failed                  # Show all failed units across the host
sudo systemctl daemon-reload        # Required after editing or adding any .service file!
```

---

### Q9. How do you create a custom `systemd` service unit?

**Difficulty:** Intermediate | **Answer:** To run an application as a managed Linux service, create an INI-style unit file under **`/etc/systemd/system/<name>.service`** with `[Unit]`, `[Service]`, and `[Install]` sections, reload `systemd`, and enable/start the unit.

- **Production-Ready Example (`/etc/systemd/system/myapp.service`):**
  ```ini
  [Unit]
  Description=My Python API Service
  Documentation=https://internal.docs/myapp
  After=network-online.target postgresql.service
  Wants=network-online.target

  [Service]
  Type=simple
  User=appuser
  Group=appuser
  WorkingDirectory=/opt/myapp
  EnvironmentFile=/etc/myapp/env
  ExecStart=/opt/myapp/venv/bin/gunicorn -w 4 -b 127.0.0.1:8000 app:server
  ExecReload=/bin/kill -s HUP $MAINPID

  # Resilience & Resource Hardening
  Restart=on-failure
  RestartSec=5s
  LimitNOFILE=65536
  NoNewPrivileges=true
  PrivateTmp=true

  [Install]
  WantedBy=multi-user.target
  ```
- **Activation Workflow:**
  ```bash
  sudo systemctl daemon-reload          # 1. Tell systemd to read the new unit file
  sudo systemctl enable --now myapp     # 2. Enable on boot + start now
  sudo systemctl status myapp           # 3. Verify active (running) status
  ```
- **Tip for Overrides (`systemctl edit`):** To tweak an existing vendor service (like `docker` or `nginx`) safely without modifying `/usr/lib/systemd/system/`, run `sudo systemctl edit <service>` to create a drop-in `/etc/systemd/system/<service>.service.d/override.conf`.

---

### Q10. How do you troubleshoot failing `systemd` services?

**Difficulty:** Intermediate | **Answer:** Troubleshooting a failed `systemd` service centers on inspecting its **exit code and `ActiveState`** via `systemctl status`, reading full standard output/error logs in **`journalctl -u <service>`**, validating unit/application configuration syntax, and testing the exact `ExecStart` command manually as the service user.

- **Systematic 5-Step Debugging Workflow:**
  1. **Check Service Status & Exit Code:**
     ```bash
     systemctl status myapp --no-pager -l
     ```
     - Look for `Active: failed (Result: exit-code)` and status codes (`status=203/EXEC` = binary path missing or not executable; `status=217/USER` = configured `User=` doesn't exist; `status=1` = app error; `OOMKilled` = out of memory).
  2. **Inspect Full Logs with `journalctl`:**
     ```bash
     sudo journalctl -u myapp -n 100 --no-pager   # Last 100 log lines
     sudo journalctl -u myapp -f                  # Live tail while restarting
     sudo journalctl -u myapp --since "10 minutes ago" -p err
     ```
  3. **Verify Unit File Syntax & Rendered Config:**
     ```bash
     sudo systemd-analyze verify /etc/systemd/system/myapp.service
     systemctl cat myapp                          # Shows full unit + all drop-in overrides
     ```
  4. **Check Port Conflicts & File Permissions:**
     - Port already in use (`Address already in use`): `sudo ss -tulnp | grep :8000`.
     - Missing executable bit or wrong owner on `WorkingDirectory` / `EnvironmentFile`.
  5. **Reproduce as the Service User:**
     ```bash
     sudo -u appuser /opt/myapp/venv/bin/gunicorn -w 4 -b 127.0.0.1:8000 app:server
     ```
     Running the exact `ExecStart` command interactively exposes missing environment variables, Python path issues, or SELinux/AppArmor denials immediately.
