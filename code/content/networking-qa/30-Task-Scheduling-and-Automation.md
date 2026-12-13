# Chapter 30 — Task Scheduling and Automation

---

## ⚡ Chapter 30: Core Questions & Answers

### Q1. How do cron jobs work on Linux?

**Difficulty:** Beginner | **Answer:** **`cron`** is a long-running background daemon (`crond` or `cron`) that wakes up **once per minute**, inspects system and per-user **crontab** tables, and executes any command whose schedule expression matches the current system time.

- **Where Cron Reads Schedules From:**
  1. **User Crontabs (`/var/spool/cron/crontabs/` or `/var/spool/cron/`):** Managed via `crontab -e` (edit), `crontab -l` (list), and `crontab -r` (remove). Runs as that user.
  2. **System Crontab (`/etc/crontab`) & `/etc/cron.d/*`:** Includes an extra **username** field so root can schedule jobs as specific service accounts (e.g., `www-data`, `postgres`).
  3. **Periodic Drop-In Directories:** `/etc/cron.hourly`, `/etc/cron.daily`, `/etc/cron.weekly`, `/etc/cron.monthly` (executed via `run-parts` or `anacron`).
- **Important Behavior:**
  - `cron` does **not** run missed jobs if the machine was powered off at the scheduled minute (use **`anacron`** or `systemd` timers with `Persistent=true` for catch-up).
  - Restrict who can create cron jobs using `/etc/cron.allow` and `/etc/cron.deny`.

---

### Q2. How does `crontab` syntax and environment handling work?

**Difficulty:** Beginner | **Answer:** A user `crontab` entry consists of **five time-and-date fields** followed by the command to run. Because `cron` runs non-interactively with a **minimal environment** (does *not* load `.bashrc` or `/etc/profile`), scripts often fail in cron even when they work in a terminal unless paths and environment variables are set explicitly.

- **5-Field Crontab Syntax:**
  ```text
  ┌───────────── minute (0 - 59)
  │ ┌───────────── hour (0 - 23)
  │ │ ┌───────────── day of month (1 - 31)
  │ │ │ ┌───────────── month (1 - 12 or jan-dec)
  │ │ │ │ ┌───────────── day of week (0 - 7, Sun=0 or 7)
  │ │ │ │ │
  * * * * *  /path/to/command
  ```
- **Common Schedule Expressions & Shortcuts:**
  - `*/5 * * * *` — Every 5 minutes.
  - `30 2 * * 1-5` — 02:30 AM Monday–Friday.
  - `0 0 1 * *` — Midnight on the 1st of every month.
  - `@reboot` — Once at system startup (`@daily`, `@hourly`, `@weekly` also supported).
- **Environment & Gotchas:**
  - Default `PATH` in cron is often just `/usr/bin:/bin` (missing `/usr/local/bin` or virtualenvs). Set `PATH=...` and `SHELL=/bin/bash` at the top of the crontab, and use **absolute paths** everywhere.
  - `%` is treated as a newline in crontab unless escaped as `\%` (e.g., `date +\%F`).
  - Always redirect output (`>> /var/log/job.log 2>&1`) so output isn't lost or queued into local mail.

```cron
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

0 3 * * * /opt/scripts/backup.sh >> /var/log/backup.log 2>&1
```

---

### Q3. How does the `at` command schedule one-time jobs?

**Difficulty:** Beginner | **Answer:** The **`at`** utility (backed by the `atd` daemon) schedules a command or script to run **exactly once** at a specified future date or time—ideal for one-off maintenance tasks like delayed reboots, certificate reloads, or temporary firewall rule removals.

- **Common `at` Usage & Management:**
  - **Schedule interactively or via pipe:**
    ```bash
    echo "/usr/local/bin/cleanup-temp.sh" | at now + 30 minutes
    echo "systemctl reload nginx" | at 02:00 AM tomorrow
    at 23:30 2026-12-31 < maintenance.sh
    ```
  - **Inspect queued jobs:** `atq` (lists job ID, execution time, queue, and user).
  - **Inspect job script/env:** `at -c <job_id>` (unlike cron, `at` captures your current working directory and environment variables at submission time).
  - **Cancel a pending job:** `atrm <job_id>`.
- **Tip:** When making risky remote firewall or SSH changes, scheduling an `at now + 5 minutes` rollback job (`iptables -F` or restoring backup config) acts as a safety net in case you lock yourself out—then run `atrm` once verified.

---

### Q4. How do `systemd` timers compare to cron jobs?

**Difficulty:** Intermediate | **Answer:** **`systemd` timers** are native Linux service scheduler units (`.timer` paired with a `.service` unit) that offer richer reliability, logging, resource limits, and catch-up behavior than legacy `cron`. Most modern Linux distributions use `systemd` timers for core OS maintenance (`logrotate`, `certbot`, `apt-daily`).

| Feature | `cron` (`crontab`) | `systemd` Timers (`.timer` + `.service`) |
| :--- | :--- | :--- |
| **Logging & Observability** | Emails stdout or needs manual file redirection | Automatic structured logs in `journald` (`journalctl -u job.service`) |
| **Missed Runs (Downtime)** | Skipped unless `anacron` is used | `Persistent=true` runs missed jobs automatically on boot |
| **Jitter / Thundering Herd** | Fixed minute triggers (all servers fire together) | `RandomizedDelaySec=5m` spreads load across fleets |
| **Dependencies & Ordering** | None (can run before network/DB is ready) | `After=network-online.target`, `Requires=...` |
| **Resource Isolation** | Minimal | Full `cgroups` limits (`MemoryMax=`, `CPUQuota=`, `User=`) |
| **Simplicity** | One-line edit (`crontab -e`) | Requires two unit files (`.service` + `.timer`) |

```ini
# /etc/systemd/system/db-backup.timer
[Unit]
Description=Daily Database Backup Timer

[Timer]
OnCalendar=*-*-* 02:00:00
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
```

---

### Q5. How do you automate scheduled backups safely (locking, retention, verification)?

**Difficulty:** Intermediate | **Answer:** Reliable backup automation requires more than running `tar` or `pg_dump` on a timer—it must prevent overlapping runs (**locking**), write **atomically**, enforce **retention/rotation**, ship copies **off-site**, and **verify** integrity automatically.

- **5 Pillars of Safe Scheduled Backups:**
  1. **Concurrency Locking (`flock`):** If a large backup runs longer than the schedule interval, `flock -n` aborts the second run instead of saturating disk I/O or corrupting files.
  2. **Consistent Snapshots & Atomic Writes:** Dump databases with transactional consistency (`pg_dump`, `mysqldump --single-transaction`) into a `.tmp` file and rename only on success (`mv file.tmp file.tar.gz`).
  3. **Off-Site & Encrypted Storage:** Sync backups to object storage (S3/GCS) with server-side or GPG/age encryption and versioning/Object Lock against ransomware.
  4. **Retention Policy (GFS — Grandfather-Father-Son):** Automatically prune old local snapshots (e.g., keep 7 daily, 4 weekly, 12 monthly) using `restic forget --prune` or `find ... -mtime +7 -delete`.
  5. **Automated Restore Verification:** Periodically test restoring the latest backup into an isolated staging container/DB—an untested backup is not a backup.

---

### Q6. How do you automate log cleanup safely?

**Difficulty:** Intermediate | **Answer:** Logs should be managed with **`logrotate`** rather than raw `rm` scripts. Deleting an open log file with `rm` unlinks the directory entry, but **does not free disk space** while the daemon still holds the file descriptor open—whereas `logrotate` rotates, compresses, and signals the process (or uses `copytruncate`) safely.

- **Best Practices for Automated Log Cleanup:**
  - **Use `logrotate` (`/etc/logrotate.d/<app>`):**
    - `daily` / `size 100M` — Rotate on schedule or size threshold.
    - `rotate 14` — Keep 14 historical archives and delete older ones.
    - `compress` + `delaycompress` — Gzip older logs (`-1` day delayed so active writers finish).
    - `notifempty` + `missingok` — Skip empty or absent files cleanly.
    - `postrotate` — Send `USR1` / `reload` (e.g., `nginx -s reopen`) so the app opens the fresh log file, or use `copytruncate` for apps that cannot reopen file descriptors.
  - **Systemd Journal Cleanup:** Cap `journald` disk usage via `/etc/systemd/journald.conf` (`SystemMaxUse=1G`) or prune with `journalctl --vacuum-time=14d`.
  - **Test safely before enabling:** Run `logrotate -d /etc/logrotate.d/myapp` (dry-run debug mode).

---

### Q7. How do you design automated health-check scripts?

**Difficulty:** Intermediate | **Answer:** An automated **health-check script** verifies that an application or host is both **alive** and **functionally ready** (process/port, HTTP `200`, dependency connectivity, disk/memory thresholds) using strict timeouts, hysteresis (retries before alerting), and meaningful exit codes.

- **Health-Check Design Principles:**
  1. **Check Real Functionality, Not Just PID:** Verify HTTP `/healthz` response body and downstream DB/cache readiness, not merely `pgrep` or TCP port open.
  2. **Strict Timeouts:** Every probe (`curl --max-time 5`, `timeout 5 ...`) must have a short timeout so a hung service triggers failure quickly.
  3. **Avoid Alert Flapping:** Require $N$ consecutive failures (or a retry loop) before paging, and track state so you send **one alert** on failure and a **recovery notice** when healthy again.
  4. **Self-Healing Carefully:** Restarting a crashed `systemd` service is fine (`Restart=on-failure`), but cap restart attempts so a broken config doesn't thrash infinitely.

```bash
#!/usr/bin/env bash
set -euo pipefail

URL="http://127.0.0.1:8080/healthz"
for attempt in 1 2 3; do
  if curl -fsS --max-time 3 "$URL" >/dev/null; then
    exit 0
  fi
  sleep 2
done

echo "CRITICAL: $URL failed 3 consecutive checks" >&2
exit 2
```

---

### Q8. How do you send automated failure notifications (Slack, email, webhook)?

**Difficulty:** Intermediate | **Answer:** Scheduled automation must never fail silently; scripts should trap errors or wrap job execution to send structured alerts—containing **host, job name, exit code, and trailing log lines**—to **Slack/Teams webhooks**, **PagerDuty/Opsgenie**, or **SMTP/mail**.

- **Notification Channels & Patterns:**
  1. **Slack / Discord / MS Teams Incoming Webhooks:** Post JSON payloads via `curl -fsS -X POST -H 'Content-type: application/json' -d ... "$WEBHOOK_URL"`. Store webhook URLs in protected environment files (`chmod 600`), never hardcoded in Git.
  2. **`systemd` `OnFailure=` Units:** Attach `OnFailure=notify-slack@%n.service` in any `.service` `[Unit]` section so `systemd` triggers an alert automatically whenever a timer job fails.
  3. **Dead-Man's Switch (Heartbeat Monitoring):** Services like Healthchecks.io or Cronitor expect a ping *on success* (`curl -fsS https://hc-ping.com/<uuid>`). If the server crashes, cron dies, or network drops, the external monitor alerts because the expected ping never arrived.

```bash
#!/usr/bin/env bash
set -euo pipefail

notify_failure() {
  local exit_code=$?
  local msg="Job failed on $(hostname) with exit code ${exit_code}"
  curl -fsS -X POST -H 'Content-type: application/json' \
    --data "{\"text\":\"🚨 ${msg}\"}" \
    "$SLACK_WEBHOOK_URL" >/dev/null || true
}
trap notify_failure ERR

/opt/scripts/nightly-sync.sh
```