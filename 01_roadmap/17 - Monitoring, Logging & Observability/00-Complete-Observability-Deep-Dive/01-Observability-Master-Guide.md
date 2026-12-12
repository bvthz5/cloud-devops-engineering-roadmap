# 01 — Complete Observability Mastery: Prometheus, Grafana, Loki, ELK & OpenTelemetry

Observability turns black-box production systems into queryable engineering telemetry across **Metrics, Logs, Traces, and Continuous Profiles**.

---

## 1. Prometheus Architecture & PromQL Essentials
- **Pull-Based Model:** Prometheus scrapes HTTP `/metrics` endpoints every `scrape_interval` (e.g., `15s`) and writes compressed chunks into its local TSDB (`WAL` + 2-hour memory blocks compacted to disk).
- **4 Metric Types:**
  1. **`Counter`**: Monotonically increasing (`http_requests_total`) — always wrap with `rate()` or `increase()`.
  2. **`Gauge`**: Up/down snapshot (`node_memory_MemAvailable_bytes`, active connections).
  3. **`Histogram`**: Bucketed observations (`http_request_duration_seconds_bucket`) — compute cluster-wide quantiles with `histogram_quantile(0.99, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))`.
  4. **`Summary`**: Client-side quantiles (cannot be aggregated across pods!).
- **High-Cardinality Warning:** Never put unbounded values (`user_id`, `request_id`, `email`, raw URL with IDs) in metric labels—each unique label combination creates a brand-new TSDB time series and causes Prometheus OOM!

---

## 2. Alertmanager, Loki & ELK/OpenSearch
- **Alertmanager (`9093`):** Deduplicates, groups (`group_by: [alertname, cluster]`), silences, and inhibits noisy cascading alerts before routing to PagerDuty/Slack.
- **Grafana Loki (`3100`):** Unlike Elasticsearch (which full-text indexes every word in every log line), Loki **only indexes stream labels** (`app`, `namespace`, `pod`) and compresses raw log chunks in S3/object storage—cutting log storage costs by ~5–10x (`LogQL`: `{app="api"} |= "error" | json`).
- **ELK / OpenSearch (`9200` / `5601`):** Full inverted-index search across structured/unstructured logs (`Filebeat`/`Fluent Bit` → `Logstash` → `Elasticsearch` → `Kibana`).

---

## 3. OpenTelemetry (OTel) & Distributed Tracing
- **W3C TraceContext (`traceparent` HTTP header):** Propagates `trace_id` and `parent_span_id` across HTTP/gRPC/Kafka hops.
- **OTel Collector (`4317` gRPC / `4318` HTTP):** Vendor-neutral pipeline (`Receivers` → `Processors` [batch, PII scrub, tail sampling] → `Exporters` [Tempo, Jaeger, Prometheus, Datadog]).

```yaml
# Production OTel Collector pipeline snippet
receivers:
  otlp:
    protocols:
      grpc: { endpoint: 0.0.0.0:4317 }
      http: { endpoint: 0.0.0.0:4318 }
processors:
  batch: { timeout: 5s, send_batch_size: 1024 }
exporters:
  otlp/tempo: { endpoint: tempo:4317, tls: { insecure: true } }
```
