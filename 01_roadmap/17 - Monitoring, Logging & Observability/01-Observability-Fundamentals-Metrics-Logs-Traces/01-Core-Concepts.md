# 01 — Core Concepts: Observability Fundamentals (Metrics, Logs, Traces & Linux Host Monitoring)

Modern distributed cloud systems cannot be operated by guessing when something breaks. **Observability** gives engineering teams the ability to understand the internal state of any server, container, or microservice strictly from its external telemetry outputs—even when facing failures never seen before.

---

## 1. Monitoring vs Observability

| Dimension | Traditional Monitoring | Modern Observability |
| :--- | :--- | :--- |
| **Core Question** | *"Is my server/app healthy or broken right now?"* (**Known-Unknowns**) | *"WHY is p99 checkout latency spiking only for EU mobile users?"* (**Unknown-Unknowns**) |
| **Signals** | Static threshold checks (CPU > 80%, disk > 90%, HTTP 200 ping) | High-cardinality **Metrics + Structured Logs + Distributed Traces** (plus Profiles) |
| **Outcome** | Alerts you *that* a symptom occurred | Lets you slice, pivot, and pinpoint *root cause* without deploying new debug code |

---

## 2. The Three Pillars of Observability

```
                         ┌─────────────────────────────────────┐
                         │      PRODUCTION APPLICATION /       │
                         │      LINUX HOST / KUBERNETES        │
                         └──────────────────┬──────────────────┘
                                            │
            ┌───────────────────────────────┼───────────────────────────────┐
            ▼                               ▼                               ▼
┌───────────────────────┐       ┌───────────────────────┐       ┌───────────────────────┐
│      1. METRICS       │       │        2. LOGS        │       │       3. TRACES       │
│ Numeric Time-Series   │       │ Timestamped Discrete  │       │ End-to-End Request    │
│ (timestamp + value +  │       │ Structured Events     │       │ Span Trees across     │
│  key=value labels)    │       │ (JSON / journald)     │       │ Microservices         │
├───────────────────────┤       ├───────────────────────┤       ├───────────────────────┤
│ Tools: Prometheus,    │       │ Tools: Loki, ELK/     │       │ Tools: OpenTelemetry, │
│ VictoriaMetrics,      │       │ OpenSearch, Vector,   │       │ Jaeger, Tempo,        │
│ Netdata, CloudWatch   │       │ journalctl, FluentBit │       │ Honeycomb             │
├───────────────────────┤       ├───────────────────────┤       ├───────────────────────┤
│ Best for: Alerting,   │       │ Best for: Exact error │       │ Best for: Pinpointing │
│ Dashboards, Trends,   │       │ stack traces, audit   │       │ slow hops & cascades  │
│ Low storage cost      │       │ trails, forensics     │       │ across 20+ services   │
└───────────────────────┘       └───────────────────────┘       └───────────────────────┘
```

### Correlation Pattern (Connecting All Three Pillars)
Isolated silos waste critical minutes during outages. Production stacks tie all three pillars together using shared context:
1. **Metric Alert Fires:** Prometheus fires an alert: *"p99 latency on `checkout-api` > 800ms"*.
2. **Jump to Trace via Exemplar:** Click a Prometheus Histogram **Exemplar** carrying `trace_id="4bf92f3577b34da6a3ce929d0e0e4736"` → opens Grafana Tempo / Jaeger showing a 720ms database span inside `inventory-svc`.
3. **Jump to Structured Logs:** Filter Loki/OpenSearch by the exact same `trace_id` → reveals the exact PostgreSQL deadlock error log and SQL query parameters!

---

## 3. Core SRE Frameworks: Golden Signals, RED, USE & SLOs

| Methodology | Target | Signals Measured |
| :--- | :--- | :--- |
| **Google Four Golden Signals** | User-facing services | **Latency**, **Traffic**, **Errors**, **Saturation** |
| **RED Method** (Tom Wilkie) | Microservices / APIs | **Rate** (req/s), **Errors** (failed req/s), **Duration** (latency distribution) |
| **USE Method** (Brendan Gregg) | Linux hardware & OS resources | **Utilization** (% busy), **Saturation** (queue length), **Errors** (HW/driver errors) |

- **SLI (Service Level Indicator):** Quantitative measurement of reliability (e.g., `% of HTTP requests returning < 500ms and non-5xx`).
- **SLO (Service Level Objective):** Internal reliability target (e.g., `99.9%` over a rolling 30-day window → **43.2 minutes** of allowed **Error Budget**).
- **SLA (Service Level Agreement):** Legal/commercial contract with customers carrying financial penalties if breached (always looser than internal SLO).

---

## 4. Linux Host Resource Monitoring Fundamentals

Before deploying complex distributed tracing, every Cloud/DevOps engineer must understand what to measure across the **five foundational Linux subsystems**:

| Linux Subsystem | Critical Metrics to Watch | Red Flag / Saturation Sign | Essential CLI & Exporters |
| :--- | :--- | :--- | :--- |
| **1. CPU** | `%usr`, `%sys`, `%iowait`, `%steal`, Load Average (1/5/15m), context switches | Load > vCPU count with high `%usr`/`%sys`, or `%steal > 5%` on cloud VMs | `uptime`, `mpstat -P ALL 1`, `pidstat -u 1`, `node_exporter` (`node_cpu_seconds_total`) |
| **2. Memory** | `MemAvailable` (NOT `free`!), PageCache, Swap in/out (`si`/`so`), OOM kills | `MemAvailable < 10%`, active swap thrashing (`vmstat 1` `si`/`so > 0`), `dmesg` OOM kills | `free -h`, `vmstat 1`, `smem`, `slabtop`, `node_exporter` (`node_memory_MemAvailable_bytes`) |
| **3. Disk I/O & Capacity** | IOPS (`r/s`, `w/s`), throughput (`MB/s`), **`await` latency (ms)**, `aqu-sz`, disk `%` & **inode `%`** | `await > 20 ms`, `%util ~ 100%`, filesystem > 85% full or `df -i` = 100% inodes | `iostat -xz 1`, `iotop -oPa`, `df -hT`, `df -i`, `node_exporter` (`node_disk_*`) |
| **4. Network** | RX/TX throughput (Mbps), packet drops/errors, TCP retransmissions, socket states | Rising RX/TX drops, `TIME_WAIT`/backlog exhaustion, TCP retransmits > 1% | `ip -s link`, `ss -s`, `nstat -az`, `sar -n DEV,ETCP 1`, `node_exporter` (`node_network_*`) |
| **5. Processes & Services** | Runnable (`R`), Uninterruptible I/O (`D`), Zombie (`Z`), open File Descriptors, failed units | Growing `D`-state tasks, FD count near `ulimit -n`, failed `systemd` services | `ps auxf`, `htop`, `lsof`, `systemctl --failed`, `journalctl -p err` |

---

## 5. Long-Term Metrics (Prometheus) vs Real-Time Diagnostics (Netdata)

Production Linux environments frequently pair two complementary monitoring paradigms:
- **Centralized Multi-Host Time-Series (Prometheus + Grafana):** Scrapes metrics every **15–60 seconds** across hundreds of nodes, stores weeks/months of history in a compressed TSDB, evaluates fleet-wide PromQL alerting rules, and powers unified Grafana dashboards.
- **Per-Second Real-Time Host Telemetry (Netdata):** Runs directly on Linux nodes with **1-second granularity** out of the box (port `19999`), automatically discovering thousands of kernel, CPU, disk, Docker/Kubernetes cgroup, PostgreSQL, and Nginx metrics using minimal CPU—catching **micro-bursts** (2-second CPU/disk spikes that a 30-second Prometheus scrape interval completely misses!) and exporting directly to Prometheus.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Section (16 - GitOps & Progressive Delivery)](../../16%20-%20GitOps%20%26%20Progressive%20Delivery/10-GitOps-Observability-Notifications-and-Auditability/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Architecture and Design →](./02-Architecture-and-Design.md) |
