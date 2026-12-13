# Chapter 27 — Linux Monitoring, Logs and Performance

---

## ⚡ Chapter 27: Core Questions & Answers

### Q1. Where are Linux system logs stored and what do they contain?

**Difficulty:** Beginner | **Answer:** Traditional plain-text Linux logs live under **`/var/log/`** (managed by `rsyslog`/`syslog-ng`), while modern `systemd` distributions also capture structured binary logs in **`/var/log/journal/`** (or `/run/log/journal/` if volatile)—capturing kernel ring-buffer messages, authentication attempts, package installs, cron jobs, and application errors.

| Log File / Source | Distro / Subsystem | What It Contains |
| :--- | :--- | :--- |
| **`/var/log/syslog`** / **`/var/log/messages`** | Debian/Ubuntu (`syslog`) · RHEL/Rocky (`messages`) | General system, daemon, and service events |
| **`/var/log/auth.log`** / **`/var/log/secure`** | Debian/Ubuntu (`auth.log`) · RHEL/Rocky (`secure`) | SSH logins, failed passwords, `sudo` privilege escalations, PAM events |
| **`/var/log/kern.log`** & **`dmesg`** | All Linux kernels | Kernel hardware detection, driver errors, filesystem warnings, OOM killer events |
| **`/var/log/boot.log`** | `systemd` / init | Boot-time service startup success/failure messages |
| **`/var/log/apt/`** or **`/var/log/dnf.log`** | Package Managers | Installed, upgraded, and removed software packages |
| **`/var/log/nginx/`**, **`/var/log/postgresql/`** | App-specific | Web access/error logs, database query/checkpoint logs |

```bash
# Inspect kernel ring buffer with human-readable timestamps for hardware/OOM errors
sudo dmesg -T -l err,crit,alert,emerg
```

---

### Q2. How do `journald` and `journalctl` work?

**Difficulty:** Intermediate | **Answer:** **`systemd-journald`** is the centralized logging daemon built into `systemd` that collects kernel messages, `syslog`, and every `systemd` service's `stdout`/`stderr` into indexed, structured binary logs (tagged with unit name, PID, UID, and priority), which you query, filter, and tail using **`journalctl`**.

- **Essential `journalctl` Production Queries:**
  ```bash
  # Filter by specific service unit and follow live logs
  sudo journalctl -u nginx.service -f

  # View logs from current boot (-b) or previous boot (-b -1 after a crash!)
  sudo journalctl -b -1 -p err

  # Filter by time window and syslog priority (emerg..err..warning..info)
  sudo journalctl --since "2026-04-01 09:00:00" --until "10 minutes ago" -p warning

  # Kernel messages only (equivalent to dmesg)
  sudo journalctl -k

  # Check journal disk usage and shrink logs safely
  journalctl --disk-usage
  sudo journalctl --vacuum-size=500M
  ```
- **Persistence Tip:** Ensure `/etc/systemd/journald.conf` has `Storage=persistent` (or directory `/var/log/journal` exists) so logs survive reboots for post-mortem crash analysis.

---

### Q3. How does log rotation (`logrotate`) work?

**Difficulty:** Intermediate | **Answer:** **`logrotate`** runs automatically via a daily `systemd` timer or cron job to prevent growing log files from filling up `/var/log` and crashing the server—renaming active logs, optionally compressing old archives (`gzip`/`zstd`), deleting logs past a retention count, and signaling daemons to open fresh log files.

- **Anatomy of a `/etc/logrotate.d/nginx` Policy:**
  ```text
  /var/log/nginx/*.log {
      daily                  # Rotate every day (or use 'size 100M')
      rotate 14              # Keep 14 archived log files
      compress               # Gzip old rotated logs
      delaycompress          # Compress on next cycle so active writers finish cleanly
      missingok              # Don't error if log file is absent
      notifempty             # Skip rotation if file is 0 bytes
      create 0640 www-data adm
      sharedscripts
      postrotate
          [ -f /run/nginx.pid ] && kill -USR1 $(cat /run/nginx.pid)
      endscript
  }
  ```
- **Testing & Debugging `logrotate`:**
  ```bash
  sudo logrotate -d /etc/logrotate.d/nginx    # Dry-run debug mode (makes no changes)
  sudo logrotate -f /etc/logrotate.d/nginx    # Force immediate rotation
  ```
  *(Note: Avoid `copytruncate` on high-throughput logs unless a daemon cannot reopen file descriptors, because lines written between copying and truncating can be lost.)*

---

### Q4. How do you monitor Linux CPU usage and load average?

**Difficulty:** Intermediate | **Answer:** Monitoring Linux CPU health requires looking at **both** percentage CPU breakdown (`%us` user, `%sy` kernel, `%wa` I/O wait, `%st` cloud hypervisor steal) and **load average**—the 1-, 5-, and 15-minute exponentially damped moving averages of processes either **running/waiting for CPU (`R`)** or **blocked in uninterruptible disk/NFS sleep (`D`)**.

- **Interpreting Load Average Correctly:**
  - Load average must always be divided by **CPU core count (`nproc`)**:
    - On a **4-vCPU** server, a load average of `4.00` means 100% CPU saturation (0 queued), whereas `12.00` means 3× oversubscribed!
    - **High Load + Low `%us/%sy` + High `%wa`:** Not a CPU bottleneck—processes are stuck in `D` state waiting on slow disk or hung NFS!
    - **High `%st` (Steal Time) in VMs:** The cloud hypervisor is throttling your VM because noisy neighbors or CPU burst credits (`t3`/`t2`) are exhausted.
- **Key CLI Commands:**
  ```bash
  uptime                                 # 1m, 5m, 15m load averages
  nproc                                  # Number of logical CPU cores
  mpstat -P ALL 1                        # Per-core %usr, %sys, %iowait, %steal, %idle
  pidstat -u 1 5                         # Per-process CPU breakdown every 1s
  ```

---

### Q5. How do you monitor Linux memory usage (`free`, buffers/cache, OOM)?

**Difficulty:** Intermediate | **Answer:** Linux deliberately uses "free" physical RAM for **page cache and filesystem buffers** to speed up disk reads, and immediately reclaims that cache when applications need memory—so true memory pressure is measured by **`available`** memory in `free -h` (not `free`), alongside swap activity and **OOM Killer** events.

```bash
$ free -h
               total        used        free      shared  buff/cache   available
Mem:            15Gi       4.2Gi       1.1Gi       128Mi       9.7Gi        10.5Gi
Swap:          4.0Gi          0B       4.0Gi
```

- **How to Read `free -h` Properly:**
  - **`free` (`1.1 Gi`):** Completely untouched RAM (often small on healthy servers—this is normal!).
  - **`buff/cache` (`9.7 Gi`):** Kernel disk cache & slab buffers; **reclaimable** on demand without swapping.
  - **`available` (`10.5 Gi`):** **The true number to monitor**—RAM actually available to start/grow applications without swapping.
- **Detecting the OOM (Out-of-Memory) Killer:**
  - When RAM + swap are exhausted, the kernel's **OOM Killer** terminates the process with the highest `oom_score` to save the OS.
  ```bash
  sudo dmesg -T | grep -iE "oom|killed process"
  sudo journalctl -k | grep -i "Out of memory"
  ```

---

### Q6. How do you monitor disk I/O performance?

**Difficulty:** Intermediate | **Answer:** Disk I/O bottlenecks manifest as elevated **CPU `%iowait`**, growing request queues, high read/write latency (**`await` > 10–20 ms** on SSDs), and saturation (`%util` approaching 100%)—diagnosed per-device with **`iostat`** and per-process with **`iotop`** or **`pidstat -d`**.

- **Key Diagnostic Commands:**
  ```bash
  # Device-level throughput (MB/s), IOPS (r/s, w/s), queue depth, latency (r_await/w_await), %util
  iostat -xz 1

  # Identify WHICH process is hammering disk read/write in real time (-o = active I/O only)
  sudo iotop -oPa

  # Per-process disk I/O stats (from sysstat)
  pidstat -d 1
  ```
- **Watch Out for `%util` on NVMe/RAID:** On modern parallel NVMe SSDs or multi-disk RAID arrays, `%util` hitting 100% does not always mean saturation because the drive serves dozens of parallel queues; always evaluate **`r_await` / `w_await` latency** and **`aqu-sz` (queue size)** together.

---

### Q7. How do you monitor network performance on Linux?

**Difficulty:** Intermediate | **Answer:** Linux network monitoring checks four signals across interfaces and sockets: **socket states & queues** (`ss`), **live interface bandwidth** (`sar -n DEV`, `iftop`, `nload`), **packet drops/errors/retransmits** (`ip -s link`, `netstat -s`), and **latency/path loss** (`mtr`, `tcpdump`).

```bash
# 1. Inspect listening ports and active TCP states/queues (replaces netstat)
sudo ss -tulnp               # Listening TCP/UDP sockets + owning process
ss -s                        # Summary of total TCP sockets (established, TIME-WAIT, etc.)

# 2. Check NIC hardware RX/TX packet drops, errors, or ring-buffer overruns
ip -s link show dev eth0

# 3. Live per-second interface throughput (KB/s, packets/s)
sar -n DEV 1 5

# 4. Live per-connection bandwidth hog identification
sudo iftop -nNP -i eth0

# 5. Check TCP retransmissions (indicator of congestion or packet loss)
nstat -az TcpRetransSegs TcpInErrs
```

---

### Q8. How do `vmstat` and `iostat` work?

**Difficulty:** Intermediate | **Answer:** **`vmstat`** (Virtual Memory Statistics) gives a compact one-line-per-interval dashboard of **process queues, memory, swap I/O, block I/O, interrupts, context switches, and CPU time**, whereas **`iostat`** (from `sysstat`) focuses specifically on **per-CPU utilization** and **per-block-device IOPS, throughput, queue depth, and latency**.

- **Reading `vmstat 1` (Always Ignore Line 1 — It Is Averages Since Boot!):**
  ```bash
  vmstat 1 5
  ```
  - `procs`: `r` (runnable threads waiting for CPU—bad if consistently > `nproc`), `b` (threads in uninterruptible sleep `D` waiting on disk/NFS).
  - `swap`: **`si`** (swap-in from disk/s) & **`so`** (swap-out to disk/s) — **any sustained non-zero `si`/`so` signals active memory thrashing!**
  - `io`: `bi` / `bo` (blocks read/written per second).
  - `system`: `in` (interrupts/s), `cs` (context switches/s).
  - `cpu`: `us` (user), `sy` (kernel), `id` (idle), **`wa`** (I/O wait), **`st`** (hypervisor steal).
- **Reading `iostat -xz 1`:**
  - `r/s`, `w/s`: Read/write IOPS.
  - `rkB/s`, `wkB/s`: Read/write throughput.
  - **`r_await` / `w_await`**: Average millisecond latency per read/write (includes queue wait + device service time).
  - **`aqu-sz`**: Average queue depth; `%util`: device busy percentage.

---

### Q9. What is a systematic Linux performance troubleshooting methodology?

**Difficulty:** Advanced | **Answer:** Instead of guessing blindly, senior Linux/SRE engineers follow **Brendan Gregg's USE Method** (**Utilization, Saturation, Errors**) across every core hardware/OS resource (**CPU, Memory, Disk I/O, Network**) combined with the **60-Second Linux Performance Checklist** to rapidly isolate whether a bottleneck is application code, OS resource exhaustion, or external dependencies.

- **The USE Method Matrix:**
  1. **Utilization:** % time the resource was busy (CPU `%usr+%sys`, disk `%util`, NIC bandwidth %).
  2. **Saturation:** Queue length of work waiting because the resource is full (`vmstat` `r` > `nproc`, swap `si`/`so`, disk `aqu-sz`, TCP `SYN`/`listen` drops).
  3. **Errors:** Hardware or OS failures (`dmesg` OOM/disk errors, `ip -s link` RX/TX drops, TCP retransmits).
- **The 60-Second Triage Sequence (Run in Order):**
  1. `uptime` → Check 1/5/15-min load averages vs `nproc`.
  2. `dmesg -T | tail` → Check immediate kernel panics, OOM kills, or hardware/disk errors.
  3. `vmstat 1` → Scan CPU (`us`/`sy`/`wa`/`st`), runnable queue (`r`), and swap thrashing (`si`/`so`).
  4. `mpstat -P ALL 1` → Spot single-core CPU bottlenecks (e.g., single-threaded Node/Python/Redis pinned at 100% of 1 core).
  5. `pidstat 1` / `top` → Pinpoint exact offending process.
  6. `iostat -xz 1` & `sar -n DEV 1` → Check storage latency (`await`) and network drops/saturation.
  7. `free -h` & `df -hT` → Confirm available RAM and free disk/inode space.

---

### Q10. What should a Linux server health check verify?

**Difficulty:** Intermediate | **Answer:** A complete **Linux server health check** verifies **system identity & uptime**, **CPU/load & memory headroom**, **disk space & inode capacity**, **critical `systemd` services & timers**, **network sockets & firewall/DNS**, **recent kernel/auth/service errors**, and **security posture** (pending patches, SSH logins, disk/RAID status).

- **Production Health-Check Runbook Commands:**
  1. **OS, Uptime & Load:** `hostnamectl; uptime; nproc` (check for unexpected recent reboots or runaway load).
  2. **Memory & Swap:** `free -h` (ensure healthy `available` RAM and minimal swap usage).
  3. **Disk Space & Inodes:** `df -hT; df -i` (alert if any mount exceeds 80–85% space or inodes).
  4. **Failed Services & Timers:** `systemctl --failed; systemctl list-timers --all`.
  5. **Critical Logs & OOM / Disk Errors:** `sudo journalctl -p err..emerg --since "24 hours ago"`; `sudo dmesg -T -l err,crit`.
  6. **Listening Ports & Firewall:** `sudo ss -tulnp`; `sudo ufw status` / `sudo nft list ruleset`.
  7. **Time Synchronization (Critical for TLS, Auth & Distributed DBs):** `timedatectl status` (verify `System clock synchronized: yes`).
  8. **Security & Updates:** `last -n 10` (recent logins), `sudo grep "Failed password" /var/log/auth.log | tail`, and pending security updates (`apt list --upgradable` / `dnf check-update --security`).
