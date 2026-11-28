# 01 — Core Concepts: Prometheus Architecture, Node Exporter, Grafana & Netdata

**Prometheus** (a graduated CNCF project) is the de facto open-source standard for cloud-native and Linux infrastructure monitoring. Understanding its **Pull-based scraping model**, **TSDB internals**, **`node_exporter` Linux metrics**, **Grafana visualization**, and **Netdata real-time companion architecture** equips you to monitor everything from a single bare-metal server to global Kubernetes clusters.

---

## 1. Prometheus Pull-Based Architecture

Unlike push-based systems where agents flood a central server, Prometheus **actively pulls (scrapes)** HTTP `/metrics` endpoints at a configured interval (`scrape_interval`, typically `15s`).

```text
  ┌─────────────────────────┐       ┌──────────────────────────────────────────────────┐
  │   Service Discovery     │       │                PROMETHEUS SERVER                 │
  │ (Kubernetes, EC2, DNS,  │──────►│  ┌────────────┐   ┌───────────────────────────┐  │
  │  Consul, Static Files)  │       │  │ Retrieval  │──►│   TSDB Storage Engine     │  │
  └─────────────────────────┘       │  │ (HTTP Pull │   │   • In-Memory Head Block  │  │
                                    │  │  Scraper)  │   │   • WAL (Crash Recovery)  │  │
  ┌─────────────────────────┐       │  └─────▲──────┘   │   • 2h Immutable Chunks   │  │
  │  Monitored Targets      │       │        │          └─────────────┬─────────────┘  │
  │  • Linux node_exporter  │───────┼────────┘                        │                │
  │    (:9100/metrics)      │       │  ┌──────────────────────────────▼─────────────┐  │
  │  • Netdata Exporter     │       │  │     PromQL Query Engine & HTTP API (:9090) │  │
  │    (:19999/api/v1/...)  │       │  └──────────────┬───────────────┬─────────────┘  │
  │  • App /metrics (Go/Py) │       └─────────────────┼───────────────┼────────────────┘
  │  • Pushgateway (Batch)  │                         │               │
  └─────────────────────────┘                         ▼               ▼
                                             ┌────────────────┐ ┌──────────────────────┐
                                             │  Alertmanager  │ │   Grafana (:3000)    │
                                             │ (Dedup, Route, │ │  (Dashboards, Panels,│
                                             │  Silence)      │ │   Unified Alerting)  │
                                             └───────┬────────┘ └──────────────────────┘
                                                     ▼
                                           PagerDuty / Slack / Email
```

### Why the Pull Model Wins in Production
1. **Instant Health Detection (`up` metric):** If a target dies or hangs, the scrape fails and Prometheus automatically records `up{instance="..."} == 0`—no complex dead-man's-switch heartbeat timers required.
2. **Centralized Rate Control:** Prometheus controls scrape frequency and backpressure; misbehaving apps cannot DDoS the monitoring server.
3. **Zero Agent Configuration Sprawl:** Application pods just expose `/metrics` on localhost/cluster IP without needing credentials or endpoint URLs for every Prometheus instance.
4. **Exception (Pushgateway):** Use the **Prometheus Pushgateway** *only* for ephemeral, short-lived batch jobs (e.g., a 3-second database backup CronJob) that finish before Prometheus scrapes them.

---

## 2. Prometheus Data Model & Four Metric Types

Every time series in Prometheus is uniquely identified by a **metric name** plus a set of **key-value labels**, storing a stream of `(timestamp, float64)` samples:
```text
node_cpu_seconds_total{instance="web-01:9100", cpu="0", mode="idle"} 482910.42
```

| Metric Type | Behavior | Typical Examples | Key PromQL Function |
| :--- | :--- | :--- | :--- |
| **Counter** | Monotonically increasing value (only resets to `0` on process restart) | `http_requests_total`, `node_cpu_seconds_total`, `node_network_receive_bytes_total` | `rate(metric[5m])` or `increase()` |
| **Gauge** | Snapshot value that goes **up or down** arbitrarily | `node_memory_MemAvailable_bytes`, `node_load1`, `temperature_celsius` | Direct value, `avg_over_time()` |
| **Histogram** | Buckets observations into cumulative `le` thresholds + `_sum` + `_count` | `http_request_duration_seconds_bucket{le="0.25"}` | `histogram_quantile(0.99, sum by (le) (rate(...[5m])))` |
| **Summary** | Computes client-side quantiles (`0.5`, `0.9`, `0.99`) | Legacy RPC latency metrics | Cannot be aggregated across pods (prefer **Histogram**!) |

> **Cardinality Warning:** Never place unbounded values (`user_id`, `email`, `request_uuid`, raw IP) into metric labels! Each unique label combination creates a brand-new time series in RAM and can OOM-crash Prometheus.

---

## 3. TSDB Internals (How Prometheus Stores Millions of Samples)

- **Head Block & WAL:** Incoming samples append to an in-memory **Head Block** and an on-disk **Write-Ahead Log (`wal/`)** so data survives crashes.
- **2-Hour Immutable Blocks:** Every 2 hours, the Head Block flushes into immutable disk directories compressed with **Gorilla XOR / delta-of-delta encoding** (~1.3–2 bytes per sample!).
- **Compaction & Retention:** Background compaction merges blocks and enforces `--storage.tsdb.retention.time=15d` (or `--storage.tsdb.retention.size=50GB`). For multi-year multi-cluster retention, pair Prometheus with **Thanos**, **Grafana Mimir**, or **VictoriaMetrics**.

---

## 4. Linux Infrastructure Metrics via `node_exporter`

**`node_exporter`** runs as a tiny single-binary daemon on Linux hosts (port **`9100`**), reading kernel metrics straight from `/proc` and `/sys`:

| Linux Resource | Key `node_exporter` Metrics | Production PromQL Formula |
| :--- | :--- | :--- |
| **CPU Utilization (%)** | `node_cpu_seconds_total` | `100 - (avg by (instance) (rate(node_cpu_seconds_total{mode="idle"}[5m])) * 100)` |
| **Memory Used (%)** | `node_memory_MemTotal_bytes`, `node_memory_MemAvailable_bytes` | `(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100` |
| **Disk Space Used (%)** | `node_filesystem_avail_bytes`, `node_filesystem_size_bytes` | `(1 - (node_filesystem_avail_bytes{mountpoint="/"} / node_filesystem_size_bytes{mountpoint="/"})) * 100` |
| **Disk I/O Saturation (%)** | `node_disk_io_time_seconds_total` | `rate(node_disk_io_time_seconds_total[5m]) * 100` |
| **Network RX Throughput** | `node_network_receive_bytes_total` | `rate(node_network_receive_bytes_total{device!="lo"}[5m]) * 8` (bits/sec) |
| **Host Reachability** | `up` | `up{job="node_exporter"} == 0` |

---

## 5. Grafana Visualization & Netdata Real-Time Monitoring

### Grafana Integration
**Grafana** connects directly to Prometheus's HTTP PromQL API (`http://<prometheus>:9090`), rendering rich time-series dashboards (such as the community standard **Node Exporter Full — Dashboard ID `1860`**), multi-source log/trace panels, and unified alerting.

### Netdata Real-Time Monitoring Architecture
While Prometheus excels at fleet-wide 15-second metrics and long-term SLO alerting, **Netdata** fills the **real-time, per-second troubleshooting gap**:
- **1-Second Granularity:** Collects thousands of Linux kernel, CPU frequency/interrupts, disk latency, network socket, systemd, Docker, PostgreSQL, and eBPF metrics **every single second** with ~1–2% CPU overhead.
- **Zero-Configuration Auto-Discovery:** Immediately renders an interactive web dashboard on **port `19999`** with hundreds of pre-built charts and automatic ML anomaly detection—no manual dashboard JSON imports needed.
- **Built-In `health.d` Alerting:** Ships hundreds of battle-tested threshold alerts (`/etc/netdata/health.d/*.conf`) for disk fill prediction, OOM events, SYN floods, and CPU spikes, routing alerts to Slack, PagerDuty, Discord, or Email.
- **Seamless Prometheus Integration:** Netdata exposes a native Prometheus scrape endpoint at `http://<host>:19999/api/v1/allmetrics?format=prometheus` and supports **Prometheus Remote Write**, letting you use Netdata for live 1-second war-room debugging AND feed Prometheus/Grafana for long-term retention!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (01-Observability-Fundamentals-Metrics-Logs-Traces)](../01-Observability-Fundamentals-Metrics-Logs-Traces/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Architecture and Design →](./02-Architecture-and-Design.md) |
