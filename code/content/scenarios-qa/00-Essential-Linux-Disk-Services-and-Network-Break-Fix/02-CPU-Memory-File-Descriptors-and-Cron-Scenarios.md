# Essential Linux Break-Fix: CPU, Memory, File Descriptors & Cron Scenarios

> **Interview Focus:** Kernel scheduler and I/O wait mechanics, resource limit enforcement (`ulimit` vs `systemd`), `tuned` performance profiles, and scheduled automation debugging.

---

## 📌 Scenario 9: Load Average Is 30 on an 8-Core Server, but CPU Usage Is Low

### 🚨 The Production Scenario
Monitoring triggers a critical high-load alert: an 8-vCPU production server has a 1-minute load average of `30.45`, and API responses are sluggish. Yet when you check CPU utilization, user + system CPU is under `12%` and idle CPU is `88%` (or high `%iowait`).

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
On Linux, **load average** is *not* purely CPU utilization—it is the exponentially damped moving average of the number of tasks in either the **runnable (`R`)** state *or* the **uninterruptible sleep (`D`)** state.
When CPU usage is low despite a load average of `30` on an 8-core machine (`30 >> 8`), processes are piling up in **`D` state (uninterruptible sleep)**—blocked inside kernel-space waiting on slow or stalled disk I/O (saturated NVMe/EBS IOPS, failing RAID controller, thrashing swap) or hung hard-mounted NFS I/O. Because `D`-state tasks cannot be interrupted by signals (not even `kill -9` until I/O completes or times out), they sit in the kernel wait queue and drive up load average while burning zero CPU cycles.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Compare load averages against core count (`uptime` and `nproc`) to confirm load > core capacity.
- Step 2: Check `vmstat` / `mpstat` / `top` to separate `%us`/`%sy` CPU time from `%wa` (`iowait`) and runnable (`r`) vs blocked (`b`) processes.
- Step 3: List all processes stuck in `D` (uninterruptible sleep) state via `ps` to identify whether a database, backup job, or NFS client is blocked.
- Step 4: Inspect per-device disk latency (`await`), queue depth (`aqu-sz`), and saturation (`%util`) with `iostat -xz 1 3` (and check `dmesg -T` / `nfsstat` if NFS is involved).
- Step 5: Throttle or stop the runaway I/O consumer (`ionice`, pausing backup/sync), resolve the storage bottleneck/stalled NFS server, or add IOPS capacity.

### 💻 Exact Diagnostic & Remediation Commands
```bash
uptime
nproc
ps -eo state,pid,ppid,cmd | awk '$1=="D"'
iostat -xz 1 3
vmstat 1 5
```

### 🔍 Command & Flag Breakdown
- `uptime`: prints current time, system uptime, logged-in users, and 1-, 5-, and 15-minute load averages.
- `nproc`: prints the number of available processing units (vCPUs/cores) so load average can be normalized against core count.
- `ps -eo state,pid,ppid,cmd | awk '$1=="D"'`: `-e` selects all processes, `-o` specifies custom output columns (`state,pid,ppid,cmd`); `awk '$1=="D"'` filters strictly for tasks in `D` (uninterruptible sleep) state.
- `iostat -xz 1 3`: `-x` displays extended disk statistics (`await`, `r/s`, `w/s`, `aqu-sz`, `%util`), `-z` omits idle devices with zero activity, `1 3` samples every 1 second for 3 iterations.
- `vmstat 1 5`: prints virtual memory, runnable (`r`) vs uninterruptible blocked (`b`) processes, swap (`si`/`so`), and CPU `%wa` every 1 second for 5 samples.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A load average of 30 on an 8-core box with low CPU usage is the textbook signature of I/O-bound saturation rather than CPU exhaustion. On Linux, load average counts both runnable (`R`) tasks and uninterruptible sleep (`D`) tasks. I verify core count with `uptime` and `nproc`, then immediately filter for blocked tasks using `ps -eo state,pid,cmd | awk '$1=="D"'` and inspect `vmstat 1 5` for high `b` (blocked) and `%wa` (iowait) counts. Next, I run `iostat -xz 1 3` to check disk `await` latency and `%util`—or check for hung NFS mounts if local disks are idle—so I can throttle the offending I/O job or fix the underlying storage bottleneck."

---

## 📌 Scenario 10: One Process Is Consuming 100% CPU

### 🚨 The Production Scenario
A single worker process on a multi-core server suddenly pins an entire CPU core at `100%` (or `400%` across 4 threads), causing thread-pool starvation and timeouts on neighboring services sharing the host.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
A runaway process pinning 100% CPU typically stems from an infinite loop in application code (e.g., broken retry without backoff, regex catastrophic backtracking), excessive garbage collection thrashing under heap pressure, or a tight busy-wait polling loop. On Linux, a single-threaded process caps at `100%` (1 core), whereas multi-threaded processes can hit `N * 100%`. Killing blindly with `kill -9` (`SIGKILL`) terminates the process instantly without allowing graceful shutdown hooks, socket draining, or temp-file/lock cleanup—whereas `kill -15` (`SIGTERM`) lets the process shut down cleanly.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Identify the exact offending PID, user, and command via `top` (or `ps aux --sort=-%cpu | head`).
- Step 2: Check which threads inside that PID are burning CPU (`top -H -p <PID>`) and inspect application logs or attach `strace`/`pstack`/`jstack` (if safe) before terminating so root cause evidence isn't lost.
- Step 3: If the job is legitimate (e.g., compression or batch analytics) and just starving higher-priority services, lower its CPU scheduling priority with `renice` rather than killing it.
- Step 4: If it is a runaway/buggy process, attempt graceful termination first using `kill -15 <PID>` (`SIGTERM`) and wait several seconds.
- Step 5: Only if the process ignores `SIGTERM` (stuck in an unmasked loop or unresponsive handler), escalate to `kill -9 <PID>` (`SIGKILL`), then verify its parent/systemd unit state.

### 💻 Exact Diagnostic & Remediation Commands
```bash
ps aux --sort=-%cpu | head -n 10
top -b -n 1 -H -p 2841 | head -n 20
sudo journalctl -u worker.service -n 50 --no-pager
sudo renice -n 15 -p 2841
kill -15 2841
kill -9 2841
```

### 🔍 Command & Flag Breakdown
- `ps aux --sort=-%cpu | head -n 10`: `a` shows all users' processes, `u` shows user-oriented format (`%CPU`, `%MEM`), `x` includes processes without a controlling TTY, `--sort=-%cpu` sorts descending by CPU usage; `head -n 10` prints the header plus top 9 consumers.
- `top -b -n 1 -H -p 2841 | head -n 20`: `-b` runs `top` in batch (non-interactive) mode, `-n 1` captures 1 iteration, `-H` shows individual threads instead of process aggregates, `-p 2841` filters to PID `2841`.
- `sudo journalctl -u worker.service -n 50 --no-pager`: `-u worker.service` filters logs to the unit, `-n 50` shows the last 50 lines, `--no-pager` prints directly to stdout.
- `sudo renice -n 15 -p 2841`: `-n 15` lowers scheduling priority (`nice` value `+15`, range `-20` highest to `+19` lowest) for `-p 2841` so other workloads get CPU time without killing the task.
- `kill -15 2841`: sends `SIGTERM` (`15`), requesting the process to catch the signal, flush buffers/locks, and exit gracefully.
- `kill -9 2841`: sends `SIGKILL` (`9`), which cannot be caught or ignored, forcing the kernel to terminate the process immediately (last resort).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a single process pins 100% CPU, I start with `ps aux --sort=-%cpu` and `top -H -p <PID>` to see whether it's a single hot thread or multi-threaded saturation, and I quickly capture logs or a thread dump before taking action so we don't destroy forensic evidence. If it's a legitimate heavy job starving latency-sensitive services, I deprioritize it with `renice -n 15 -p <PID>`. If it's truly runaway, I always try `kill -15` (`SIGTERM`) first so the process can close sockets and release lockfiles cleanly, reserving `kill -9` (`SIGKILL`) strictly for unresponsive processes that ignore `SIGTERM`."

---

## 📌 Scenario 11: Service Logs "Too many open files"

### 🚨 The Production Scenario
A high-concurrency API gateway or database stops accepting client connections and logs `Too many open files` (`EMFILE` or `ENFILE`). Attempts to open new sockets or log files fail immediately.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Linux enforces file descriptor (FD) limits at two distinct scopes:
1. **Per-process soft/hard limit (`RLIMIT_NOFILE` / `EMFILE`):** Defaults on many distros to `1024` (soft) / `4096` (hard), which includes *every* open regular file, pipe, epoll instance, and TCP socket. Crucially, `systemd` services do **not** inherit `/etc/security/limits.conf` (which is enforced by `pam_limits` on interactive logins); `systemd` reads `LimitNOFILE=` directly from the unit file (or `/etc/systemd/system.conf`).
2. **System-wide kernel limit (`fs.file-max` / `ENFILE`):** Caps total open file handles across the entire host.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Identify the failing service's PID and count its live open file descriptors (`lsof -p <PID> | wc -l`) alongside its active kernel limit (`cat /proc/<PID>/limits`).
- Step 2: Check whether the limit is exhausted by real concurrency (high active socket count) or an FD leak (thousands of unclosed sockets/files in `lsof -p <PID>`).
- Step 3: Check system-wide FD allocation (`cat /proc/sys/fs/file-nr`) against `sysctl fs.file-max` to confirm whether this is per-process (`EMFILE`) or host-wide (`ENFILE`).
- Step 4: For `systemd`-managed services, create a drop-in override (`systemctl edit <service>`) setting `LimitNOFILE=65536`, reload `systemd`, and restart the service. For interactive shell/PAM users, update `/etc/security/limits.conf`; for host-wide limits, raise `fs.file-max` via `/etc/sysctl.d/`.
- Step 5: Verify the new runtime limit directly in `/proc/<NEW_PID>/limits`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
ulimit -n
sudo lsof -p 3190 | wc -l
cat /proc/3190/limits | grep "Max open files"
sysctl fs.file-max
cat /proc/sys/fs/file-nr
sudo systemctl edit myapp.service
# Inside drop-in override:
# [Service]
# LimitNOFILE=65536
sudo systemctl daemon-reload
sudo systemctl restart myapp.service
grep -E "soft nofile|hard nofile" /etc/security/limits.conf
```

### 🔍 Command & Flag Breakdown
- `ulimit -n`: `-n` displays the current shell's per-process open file descriptor limit (note: only reflects your shell, not a running `systemd` daemon).
- `sudo lsof -p 3190 | wc -l`: `-p 3190` lists all open FDs (files, sockets, pipes) held by PID `3190`; `wc -l` counts total lines.
- `cat /proc/3190/limits | grep "Max open files"`: inspects the exact kernel-enforced soft and hard `RLIMIT_NOFILE` limits active for PID `3190`.
- `sysctl fs.file-max`: queries the kernel's system-wide maximum number of open file handles across all processes.
- `cat /proc/sys/fs/file-nr`: prints three numbers: allocated file handles, unused allocated handles, and the system-wide maximum (`fs.file-max`).
- `sudo systemctl edit myapp.service`: creates a persistent drop-in snippet (`/etc/systemd/system/myapp.service.d/override.conf`) to set `LimitNOFILE=65536` without modifying vendor unit files.
- `sudo systemctl daemon-reload`: reloads `systemd` unit definitions after editing the override file.
- `sudo systemctl restart myapp.service`: restarts the service so the daemon forks with the raised `RLIMIT_NOFILE`.
- `grep -E "soft nofile|hard nofile" /etc/security/limits.conf`: checks PAM-enforced interactive login limits (`nofile`) used for SSH/shell sessions (ignored by `systemd` daemons).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a service logs `Too many open files`, I first distinguish between a per-process limit (`EMFILE`) and a host-wide kernel limit (`ENFILE`). Running `ulimit -n` in my SSH session only shows my shell's limit—so I inspect `/proc/<PID>/limits` and count open descriptors with `lsof -p <PID> | wc -l` to check both the true daemon limit and whether there's an FD leak. I also check `sysctl fs.file-max` and `/proc/sys/fs/file-nr`. A common trap is editing `/etc/security/limits.conf`, which only applies to PAM logins and has zero effect on `systemd` services. For a `systemd` unit, I add `LimitNOFILE=65536` via `systemctl edit`, run `daemon-reload`, restart the service, and verify the new value in `/proc/<PID>/limits`."

---

## 📌 Scenario 12: System Feels Slow Under General Load — Using `tuned` Profiles

### 🚨 The Production Scenario
A newly provisioned RHEL/Rocky/Alma Linux server hosting a high-throughput database or virtualized workload feels sluggish under load—exposing suboptimal CPU frequency scaling (`powersave` governor), aggressive swapiness, or unoptimized I/O scheduling compared to baseline hosts.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Linux servers ship with generic default kernel tunables (`sysctl` parameters, CPU `cpufreq` governors, energy performance bias, transparent huge pages, and disk I/O schedulers). When a host runs an inappropriate `tuned` profile—for example `balanced` or `powersave` on a bare-metal database or latency-sensitive application—the kernel throttles CPU C-states/P-states or uses conservative dirty-page writeback ratios, degrading throughput and tail latency. `tuned` dynamically applies validated kernel, scheduler, and power profiles without manually maintaining dozens of brittle `sysctl` tweaks.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Verify `tuned` is running (`systemctl status tuned`) and inspect the currently active profile (`tuned-adm active`) plus available profiles (`tuned-adm list`).
- Step 2: Query `tuned`'s hardware/virtualization-aware recommendation (`tuned-adm recommend`).
- Step 3: Select the workload-appropriate profile (e.g., `throughput-performance`, `latency-performance`, `virtual-guest`, or `mssql`/`oracle` depending on role).
- Step 4: Apply the new profile dynamically (`tuned-adm profile <name>`) and verify it is active and error-free (`tuned-adm verify`).
- Step 5: Confirm expected kernel tunables (such as CPU governor or `vm.swappiness`) took effect and benchmark latency/throughput.

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo systemctl status tuned
tuned-adm active
tuned-adm list
tuned-adm recommend
sudo tuned-adm profile throughput-performance
tuned-adm verify
```

### 🔍 Command & Flag Breakdown
- `sudo systemctl status tuned`: confirms the `tuned` tuning daemon is running and enabled across reboots.
- `tuned-adm active`: displays the single currently applied `tuned` profile on the system.
- `tuned-adm list`: lists all available built-in and custom `tuned` profiles installed on the host.
- `tuned-adm recommend`: evaluates hardware topology (bare metal vs VM, chassis type) and prints the optimal baseline profile name.
- `sudo tuned-adm profile throughput-performance`: switches the active profile immediately (and persistently across reboots) to `throughput-performance`, tuning CPU governors, disk read-ahead, and VM dirty ratios for maximum throughput.
- `tuned-adm verify`: audits live kernel settings against the active profile's expected values to confirm no manual override or drift broke the tuning.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a Linux host feels generally sluggish under load, power-saving CPU governors or generic kernel defaults are often holding back I/O and scheduler performance. Instead of guessing isolated `sysctl` knobs, I check `tuned-adm active` and `tuned-adm recommend` to see what profile the host is running versus what fits its hardware and workload. I switch to the appropriate profile—like `throughput-performance` or `latency-performance`—using `sudo tuned-adm profile`, and run `tuned-adm verify` to confirm all sysctl, CPU governor, and I/O scheduler settings applied cleanly."

---

## 📌 Scenario 13: A Script Works From the Shell but Does Nothing When Run From `cron`

### 🚨 The Production Scenario
A backup/cleanup script runs flawlessly when executed interactively in your bash shell (`./cleanup.sh`). You add it to `crontab`, wait for the scheduled minute, and nothing happens—no output files are created and no errors appear in your terminal.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
`cron` executes commands in a stripped-down, non-interactive, non-login `/bin/sh` environment—not your interactive `bash` session:
1. **Minimal `PATH`:** Cron typically sets `PATH=/usr/bin:/bin`, omitting `/usr/local/bin`, `/sbin`, `/usr/sbin`, virtualenv/conda paths, or custom tool directories—causing `command not found` silently.
2. **Unescaped `%` character:** In a `crontab` entry, an unescaped `%` is interpreted by `cron` as a **newline**, truncating the command and feeding everything after `%` to stdin (commonly breaking `date +%Y-%m-%d`).
3. **Daemon/Permission/Environment issues:** `crond` (or `cron`) may be stopped, user access may be denied via `/etc/cron.allow` or `/etc/cron.deny`, relative paths (`./script.sh`) may resolve against `$HOME` instead of the script directory, or output/stderr isn't redirected to a log file.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Verify the cron daemon is actually running (`systemctl status crond` on RHEL or `cron` on Debian/Ubuntu).
- Step 2: Inspect the exact crontab entry (`crontab -l`) and check `cron` execution logs (`journalctl -u crond` or `/var/log/cron`).
- Step 3: Check for unescaped `%` characters (e.g., `date +\%F` must escape `%` as `\%`), relative paths, or reliance on shell aliases/variables from `~/.bashrc`.
- Step 4: Set an explicit `PATH=` at the top of the crontab or use absolute binary paths inside the script (`/usr/bin/aws`, `/usr/sbin/logrotate`), and redirect stdout/stderr (`>> /var/log/myjob.log 2>&1`) so failures are visible.
- Step 5: Test the script under a clean minimal environment (`env -i PATH=/usr/bin:/bin /bin/sh -c ...`) and verify the next scheduled run in `journalctl`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo systemctl status crond
crontab -l
sudo journalctl -u crond --since "1 hour ago"
# Inside crontab -e:
# PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
# 0 2 * * * /usr/local/bin/backup.sh --date=$(/usr/bin/date +\%Y-\%m-\%d) >> /var/log/backup.log 2>&1
env -i HOME="$HOME" PATH=/usr/bin:/bin /bin/sh -c '/usr/local/bin/backup.sh'
```

### 🔍 Command & Flag Breakdown
- `sudo systemctl status crond`: checks whether the `crond` daemon is active and running (use `cron` on Debian/Ubuntu).
- `crontab -l`: `-l` lists the current user's installed crontab entries for inspection.
- `sudo journalctl -u crond --since "1 hour ago"`: `-u crond` filters logs to the cron daemon, `--since "1 hour ago"` isolates recent scheduled triggers and `CMD` execution records.
- `env -i HOME="$HOME" PATH=/usr/bin:/bin /bin/sh -c '/usr/local/bin/backup.sh'`: `-i` clears all inherited interactive environment variables to reproduce `cron`'s minimal environment; `/bin/sh -c` executes the script using POSIX `sh` just like `cron` does.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a script works interactively in my shell but fails silently in `cron`, it's almost always the stripped-down `cron` environment. First, I check `systemctl status crond`, `crontab -l`, and `journalctl -u crond` to confirm `cron` actually fired the job. Then I look for the three classic culprits: a minimal `PATH` missing `/usr/local/bin` or `/sbin` tools, unescaped `%` signs like `date +%F` (which `cron` treats as a newline unless escaped as `\%`), or relative paths assuming my interactive working directory. I fix it by declaring an explicit `PATH` or absolute binary paths, escaping `%`, redirecting `>> logfile 2>&1`, and validating the command locally with `env -i PATH=/usr/bin:/bin /bin/sh -c`."

---

## 📌 Scenario 14: A `systemd` Timer Does Not Trigger Its Scheduled Job

### 🚨 The Production Scenario
You deployed `backup.timer` and `backup.service` to replace a legacy `cron` job. Hours later, you discover the backup never ran and isn't scheduled in the timer queue.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
A `systemd` timer relies on two distinct units working together:
1. **Enabling vs Starting the `.timer`:** Running `systemctl enable foo.timer` only creates the boot-time symlink—it does **not** activate the timer in the running session unless `--now` (or `systemctl start foo.timer`) is also run.
2. **Unit name mismatch (`Unit=`):** By default, `foo.timer` triggers `foo.service` with the exact same prefix. If the timer is named `db-backup.timer` but the service is `backup.service` without `Unit=backup.service` in `[Timer]`, `systemd` tries triggering a nonexistent `db-backup.service` (or silently fails).
3. **`Persistent=true` / `AccuracySec` / Service failure:** Without `[Install] WantedBy=timers.target`, the timer won't enable cleanly; if the `.service` itself has a broken `ExecStart`, the timer fires on schedule but the service fails immediately.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: List all active and inactive timers (`systemctl list-timers --all`) to verify whether `foo.timer` is loaded, when it `NEXT` fires, and when it `LAST` passed.
- Step 2: Check unit status and configuration (`systemctl status foo.timer` and `systemctl cat foo.timer foo.service`) to verify `OnCalendar=`, `[Install] WantedBy=timers.target`, and whether `Unit=` matches the service filename.
- Step 3: Enable and start the `.timer` unit immediately (`systemctl enable --now foo.timer`)—note: you enable the `.timer`, not the `.service` (which is triggered by the timer).
- Step 4: Reload `systemd` if unit files were edited (`systemctl daemon-reload`) and validate calendar expressions (`systemd-analyze calendar "..."`).
- Step 5: Inspect execution logs of the triggered service (`journalctl -u foo.service`) and test manual execution (`systemctl start foo.service`).

### 💻 Exact Diagnostic & Remediation Commands
```bash
systemctl list-timers --all
systemctl status foo.timer foo.service
systemctl cat foo.timer
systemd-analyze calendar "daily"
sudo systemctl daemon-reload
sudo systemctl enable --now foo.timer
sudo journalctl -u foo.timer -u foo.service -n 50 --no-pager
```

### 🔍 Command & Flag Breakdown
- `systemctl list-timers --all`: lists all loaded timers with `NEXT`, `LEFT`, `LAST`, `PASSED`, `UNIT`, and `ACTIVATES`; `--all` includes inactive/stopped timers that would otherwise be hidden.
- `systemctl status foo.timer foo.service`: shows active/enabled state, last trigger timestamp, and recent log lines for both the timer and its target service.
- `systemctl cat foo.timer`: prints the full unit file and any drop-ins to verify `[Timer]` (`OnCalendar=`, `Unit=`) and `[Install]` (`WantedBy=timers.target`).
- `systemd-analyze calendar "daily"`: validates `OnCalendar=` syntax and prints the exact normalized schedule and next elapse time.
- `sudo systemctl daemon-reload`: reloads modified `.timer` or `.service` definitions into `systemd`.
- `sudo systemctl enable --now foo.timer`: `enable` registers the timer for boot (`timers.target`), and `--now` starts it immediately in the current runtime.
- `sudo journalctl -u foo.timer -u foo.service -n 50 --no-pager`: filters logs for both `-u foo.timer` and `-u foo.service`, printing the last 50 entries (`-n 50`) without paging (`--no-pager`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a `systemd` timer doesn't trigger, I first run `systemctl list-timers --all` to see if the timer is even active and check its `NEXT` and `ACTIVATES` columns. Most failures come down to three things: someone ran `systemctl enable foo.timer` without `--now` (so it isn't started yet), the `.timer` and `.service` filenames don't match and `Unit=` wasn't explicitly set inside `[Timer]`, or `[Install] WantedBy=timers.target` is missing. Once I inspect `systemctl cat foo.timer`, validate the schedule with `systemd-analyze calendar`, and run `systemctl enable --now foo.timer`, I check `journalctl -u foo.service` to verify the triggered job actually succeeds."
