# Web Servers, Messaging & Build Tools Scenarios: Rapid-Fire Drills & Master Cheat Sheet

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 10: Grafana Dashboard Query Timeout & Prometheus/Loki Overload During Executive Incident Review

### 🚨 The Production Scenario
During a high-severity incident, 30 engineers open the main Service Overview Grafana dashboard simultaneously with a 7-day time window. Panels fail with `504 Gateway Timeout` and `query processing would load too many samples into memory in query execution`, while Prometheus CPU hits 100% and OOM-restarts, blinding on-call responders.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Three observability antipatterns trigger a query-amplification collapse under concurrent incident load:
1. **High-Cardinality Labels & Unbounded Regex Queries:** PromQL/LogQL queries using wide regex matches (`{path=~".*"}` or `http_requests_total` with unbounded labels like `user_id` or `request_id`) across 7-day ranges force Prometheus to decompress millions of TSDB chunks into memory, hitting `--query.max-samples` (default 50M) or exhausting RAM.
2. **Dashboard Fan-Out & Missing Recording Rules:** A dashboard with 25 panels refreshing every `5s` multiplied by 30 viewers fires 150 heavy `rate()` / `histogram_quantile()` queries per second directly against raw high-resolution time series instead of precomputed Prometheus **Recording Rules**.
3. **Loki Log-Scan Amplification:** Loki panels running unindexed LogQL filter queries (`{namespace="prod"} |= "ERROR"`) over 7 days force queriers to download and scan gigabytes of compressed log chunks synchronously when query splitting/caching (`frontend_worker` / `results_cache`) is absent or bypassed.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Identify the exact slow/expensive PromQL and LogQL queries using Prometheus `/api/v1/status/tsdb` (cardinality report) and Grafana/Prometheus slow-query logs (`--query.lookback-delta`, `queries.active`).
- Step 2: Immediately stabilize Prometheus/Loki by lowering the dashboard refresh rate (`5s` → `1m` or `Off`), narrowing the default time range (`7d` → `1h`), and enforcing `--query.max-concurrency` and `--query.timeout`.
- Step 3: Drop toxic high-cardinality metrics/labels at scrape time via `metric_relabel_configs` (`action: labeldrop` or `drop`).
- Step 4: Replace expensive raw `rate()` / `histogram_quantile()` panel expressions with pre-aggregated Prometheus **Recording Rules** evaluated every 30s–60s.
- Step 5: Enable Grafana/Cortex/Loki **Query Frontend** caching (`results_cache`) and query splitting by time interval so repeated dashboard refreshes across 30 engineers hit cache instead of TSDB storage.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Query Prometheus TSDB status API to pinpoint highest-cardinality metrics and label names
curl -s "http://prometheus:9090/api/v1/status/tsdb" | jq '.data.seriesCountByMetricName[:10], .data.labelValueCountByLabelName[:10]'

# 2. Check active/hung queries currently executing in Prometheus
cat /prometheus/queries.active 2>/dev/null || curl -s "http://prometheus:9090/metrics" | grep prometheus_engine_queries

# 3. Inspect Grafana server logs for exact datasource timeout & 504 panel queries
sudo grep -iE "timeout|too many samples|504|context deadline exceeded" /var/log/grafana/grafana.log | tail -n 30
```

```yaml
# prometheus-rules.yml — Pre-aggregate expensive p99 latency queries via Recording Rules
groups:
  - name: api_slo_recording_rules
    interval: 30s
    rules:
      - record: job:http_request_duration_seconds:p99_5m
        expr: |
          histogram_quantile(0.99,
            sum by (job, le) (rate(http_request_duration_seconds_bucket[5m]))
          )

# prometheus.yml — Drop unbounded high-cardinality labels at ingestion
scrape_configs:
  - job_name: 'api-service'
    metric_relabel_configs:
      - regex: '(user_id|trace_id|request_id)'
        action: labeldrop
```

### 🔍 Command & Flag Breakdown
- `curl -s .../api/v1/status/tsdb | jq ...`: Queries Prometheus's TSDB cardinality stats API (`-s` silent) and extracts the top 10 highest-series metrics and label-value counts.
- `cat /prometheus/queries.active` / `grep prometheus_engine_queries`: Inspects in-flight PromQL queries persisted on disk or exposed via internal engine metrics to catch runaway dashboards.
- `grep -iE "timeout|too many samples|504|..." /var/log/grafana/grafana.log`: Filters Grafana logs (`-i` case-insensitive, `-E` extended regex) for datasource execution timeouts and sample-cap rejections.
- `record: job:http_request_duration_seconds:p99_5m`: Precomputes the `histogram_quantile(0.99, ...)` every `30s` as a Recording Rule so 30 concurrent Grafana viewers query one lightweight series instead of raw buckets.
- `metric_relabel_configs` (`action: labeldrop`): Strips high-cardinality labels (`user_id`, `trace_id`, `request_id`) post-scrape before ingestion into TSDB.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When Grafana times out and crashes Prometheus during an incident, it is usually a thundering herd of uncached, high-cardinality queries over wide time windows. I first check Prometheus's `/api/v1/status/tsdb` endpoint to find cardinality-exploding metrics or labels, and check Grafana logs for the exact failing PromQL/LogQL queries. For immediate triage, I tighten the dashboard's default range to 1 hour, disable 5-second auto-refresh, and cap `--query.max-concurrency` and `--query.max-samples` to stop OOMs. Permanently, I drop unbounded labels like `request_id` using `metric_relabel_configs`, convert heavy `histogram_quantile` panels to Prometheus Recording Rules, and place a caching Query Frontend in front of Prometheus and Loki."

---

## ⚡ Rapid-Fire Diagnostic Cheat Sheet

| Symptom / Scenario | First Command / Tool to Run | Root Cause Hypothesis |
| :--- | :--- | :--- |
| **Scenario 1: NGINX `413 Request Entity Too Large` & `502 Bad Gateway`** | `sudo tail -n 100 /var/log/nginx/error.log \| grep -E "too large\|prematurely closed"` | Default `client_max_body_size 1m` rejects large uploads; missing `proxy_http_version 1.1` + `Connection ""` or mismatched keepalive timeouts breaks upstream sockets. |
| **Scenario 2: Apache `prefork` Exhausting `MaxRequestWorkers` & OOM** | `ps -ylC apache2 --sort:rss` & `grep MaxRequestWorkers /var/log/apache2/error.log` | Heavy single-process `prefork` + `mod_php` workers pinned by long `KeepAliveTimeout` or sized beyond host RAM trigger worker starvation or OOM kill. |
| **Scenario 3: HAProxy Health-Check Flapping & WebSocket Drops** | `echo "show stat" \| sudo socat stdio /run/haproxy/admin.sock` | Heavy DB-coupled `/health` checks fail `timeout check`, missing `timeout tunnel` drops idle WebSockets, and `balance source` creates NAT hotspots. |
| **Scenario 4: Kafka Consumer Rebalance Storm & Partition Skew** | `kafka-consumer-groups.sh --bootstrap-server ... --group <cg> --describe` | Slow batch processing exceeds `max.poll.interval.ms` triggering infinite eager rebalances, while hot producer keys concentrate lag on one partition. |
| **Scenario 5: RabbitMQ `Unacked` Pile-Up & Memory Watermark Alarm** | `sudo rabbitmq-diagnostics status` & `sudo rabbitmqctl list_queues name messages_unacknowledged memory` | Consumers with unlimited `basic.qos` (`prefetch_count=0`) stall on acks, bloating Erlang RAM past `vm_memory_high_watermark` and blocking all publishers. |
| **Scenario 6: Helm Upgrade Deadlock (`another operation is in progress`)** | `helm history <release> -n <ns>` & `kubectl get secrets -n <ns> -l owner=helm` | Interrupted Helm CLI leaves the `sh.helm.release.v1` Secret stuck in `pending-upgrade` / `pending-install`, locking out subsequent upgrades and rollbacks. |
| **Scenario 7: ELK Stack JVM Heap OOM & `RED` Cluster Unassigned Shards** | `curl -s .../\_cluster/allocation/explain?pretty` & `_cat/shards?v` | Dynamic mapping/shard explosion exhausts JVM heap (or heap > 31 GB breaks Compressed OOPs) while >85%/95% disk watermarks block shard allocation. |
| **Scenario 8: Azure DevOps `AADSTS7000222` & Agent Pool Starvation** | `az ad app credential list --id <app-id>` & `df -h /azp/_work` | Expired Entra ID App client secret breaks Service Connection auth; hung jobs without `timeoutInMinutes` or full `_work` disks starve self-hosted agents. |
| **Scenario 9: Packer Build `apt` Lock Contention & `cloud-init` Race** | `PACKER_LOG=1 packer build ...` & `sudo fuser -v /var/lib/dpkg/lock-frontend` | SSH provisions before `cloud-init` finishes and collides with `unattended-upgrades`; missing `cloud-init clean` causes clones to skip first-boot `user-data`. |
| **Scenario 10: Grafana Query Timeout & Prometheus/Loki Overload** | `curl -s "http://prometheus:9090/api/v1/status/tsdb"` | High-cardinality labels (`user_id`, `request_id`) + concurrent 7-day uncached `rate()`/`histogram_quantile()` panels overwhelm TSDB memory and queriers. |
