# Interview Q&A - Google Cloud Operations (Cloud Monitoring & Logging)

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Target Audience**: Senior / Staff SRE, Cloud Architect & GCP DevOps Engineer Interviews  

---

### Q1: Explain the exact difference between the Log Router, Log Buckets, Log Views, and Log Sinks in Cloud Logging.
**Answer:**
- **Log Router**: The central ingestion pipeline that evaluates **every** incoming log entry in parallel against all configured sinks (evaluating each sink's inclusion filter and exclusion filters) before storage or export.
- **Log Buckets**: Regional or global storage containers inside Cloud Logging (`_Required`, `_Default`, or Custom Buckets) that hold logs for 1 to 3,650 days, optionally supporting CMEK encryption, WORM locks, and Log Analytics SQL.
- **Log Views**: Fine-grained read filters created *inside* a Log Bucket (`_AllLogs`, `_Default`, or custom views). By granting `roles/logging.viewAccessor` with an IAM condition to a specific view, you give teams access only to their namespace/application logs without duplicating log storage.
- **Log Sinks**: Routing rules that forward matching logs from the Log Router to a destination—either a Cloud Logging Bucket (in the same or a central project), **BigQuery**, **Cloud Storage**, or **Pub/Sub** (for external SIEMs like Splunk or Datadog).

---

### Q2: How do `_Required` and `_Default` Log Buckets differ, and what happens to Cloud Audit Logs in each?
**Answer:**
- **`_Required`**: Automatically exists in every project, retains logs for **400 days** at **zero cost**, and **cannot be modified, disabled, or have exclusion filters applied**. It stores **Admin Activity** audit logs, **System Event** audit logs, and **Access Transparency** logs.
- **`_Default`**: Automatically exists in every project with a **30-day default retention** (configurable 1–3,650 days), billed at `$0.50/GiB` after the 50 GiB/project/month free tier, and **can be disabled or filtered via Exclusion Filters**. It receives application logs, GCE/GKE/Cloud Run logs, **Policy Denied** audit logs, and **Data Access** audit logs (if explicitly enabled—note that Data Access logs are OFF by default for all services except BigQuery, and viewing them requires `roles/logging.privateLogViewer`).

---

### Q3: How would you design centralized monitoring for 150 GCP projects across Production and Staging?
**Answer:**
Use Cloud Monitoring's **Metrics Scope** hub-and-spoke pattern:
1. Create two dedicated, workload-free **Scoping Projects**: `prod-monitoring-hub` and `nonprod-monitoring-hub`. Never host application workloads inside a Scoping Project.
2. Add all production projects as **Monitored Projects** under `prod-monitoring-hub` (each Scoping Project supports up to **375 monitored projects**). Add dev/staging projects under `nonprod-monitoring-hub`.
3. Define unified cross-project PromQL dashboards, SLOs, Uptime Checks, and PagerDuty/Slack notification channels exclusively in the hub projects via Terraform (`google_monitoring_monitored_project`).
4. This separation enforces strict IAM blast-radius isolation (developers have viewer access in prod hub, editor in non-prod hub) and prevents staging experiments from paging production on-call engineers.

---

### Q4: Why is Google Cloud pushing PromQL over MQL (Monitoring Query Language)?
**Answer:**
- **MQL is deprecated** (in maintenance mode) because it was a proprietary GCP-only query language with a steep learning curve and poor ecosystem portability.
- **PromQL** is the CNCF industry standard, deeply integrated with **Google Cloud Managed Service for Prometheus (GMP)** and native Cloud Monitoring metrics (via Monarch's PromQL engine).
- Using PromQL lets SREs query GCP platform metrics (`run_googleapis_com:request_count`), Ops Agent host metrics, and Kubernetes Prometheus metrics in the **same query**, port existing Grafana dashboards and Prometheus alert rules directly into GCP, and compute complex multi-metric ratios (`5xx / total`) and histogram quantiles (`histogram_quantile(0.99, ...)`).

---

### Q5: Walk through Multi-Window, Multi-Burn-Rate (MWMBR) SLO alerting. Why use both a long window and a short window?
**Answer:**
For a `99.9%` 30-day SLO, the monthly Error Budget is `0.1%` (`43.2` minutes of total outage). A burn rate of `1x` consumes 100% of the budget in 30 days; `14.4x` consumes `2%` of the monthly budget in just **1 hour**.
- **Fast-Burn (Page)**: Burn rate `>= 14.4x` across **1h (long window) AND 5m (short window)**. Fires within minutes of a major outage.
- **Slow-Burn (Ticket/Slack)**: Burn rate `>= 1x–3x` across **24h (long window) AND 2h (short window)**. Catches subtle, persistent degradations without waking anyone up at night.
- **Why both windows?** If you used *only* a 1-hour window, an alert would stay stuck firing for 55 minutes *after* you fixed the outage because the 1h rolling average is still polluted. Requiring the **5-minute short window** to also exceed the threshold ensures the incident is **actively happening right now** and auto-resolves within 5 minutes of recovery.

---

### Q6: What runs inside the Google Cloud Ops Agent, and why should teams migrate off Legacy Stackdriver Agents?
**Answer:**
The Ops Agent unifies two industry-standard open-source engines under one YAML configuration (`/etc/google-cloud-ops-agent/config.yaml`):
1. **Fluent Bit** (C-based, low memory footprint) for high-throughput log tailing, JSON/regex/multiline parsing, and PII field redaction (`modify_fields`).
2. **OpenTelemetry Collector** (Go-based) for OS host metrics (`hostmetrics` — RAM, disk space, swap), 30+ built-in third-party integrations (Nginx, PostgreSQL, Redis, Kafka, JVM), local Prometheus endpoint scraping, and OTLP (`:4317`) ingestion.
Legacy agents (`google-fluentd` in Ruby + `stackdriver-agent` / `collectd`) are deprecated/EOL, consume substantially more RAM, require maintaining two separate agent lifecycles, and lack native OTLP/Prometheus support and VM Manager Ops Agent OS Policies.

---

### Q7: A GCE VM has the Ops Agent running, and its Service Account has `roles/monitoring.metricWriter`, yet no metrics reach Cloud Monitoring. What do you check next?
**Answer:**
1. **VM OAuth Access Scopes**: Legacy VM templates often default to read-only scopes or omit `monitoring.write`. Even if the Service Account has full IAM roles, missing OAuth scopes block the API call. Fix by setting `--scopes=cloud-platform`.
2. **Network Path (Private VM)**: If the VM has no External IP, verify **Private Google Access (PGA)** is enabled on the subnet (or Cloud NAT exists) and egress firewall rules allow TCP `443` to `monitoring.googleapis.com` / `restricted.googleapis.com`.
3. **Agent Sub-Service Diagnostics**: Run `journalctl -u google-cloud-ops-agent-opentelemetry-collector` to inspect YAML syntax failures, local clock skew, or VPC Service Controls perimeter denials.

---

### Q8: How do you achieve end-to-end Trace-to-Log correlation across Cloud Run and GKE microservices?
**Answer:**
Two mechanisms must work together:
1. **Header Propagation**: Instrument every service with OpenTelemetry SDKs using the **W3C `traceparent`** propagator (and `ParentBased` sampler) so every outbound HTTP/gRPC call carries the same 128-bit `trace_id` and active `span_id`.
2. **Structured JSON Log Injection**: Print single-line JSON logs to `stdout` containing Cloud Logging's reserved correlation keys:
   - `"logging.googleapis.com/trace": "projects/<PROJECT_ID>/traces/<32-hex-trace-id>"`
   - `"logging.googleapis.com/spanId": "<16-hex-span-id>"`
   - `"logging.googleapis.com/trace_sampled": true`
Cloud Logging and Cloud Trace automatically link those records, allowing engineers to inspect correlated logs inside a Trace waterfall span or jump from an ERROR log straight to the distributed latency tree.

---

### Q9: Is Cloud Profiler safe to run 24/7 in production? How does it avoid impacting latency-sensitive services?
**Answer:**
Yes—Cloud Profiler is explicitly engineered for continuous production use and is **free** on GCP:
- It uses **statistical sampling** (not heavy bytecode instrumentation on every function call), incurring **`< 0.5%` CPU overhead** and **`~1%` heap overhead**.
- Rather than profiling every container simultaneously, the Cloud Profiler backend coordinates fleet-wide agents so only **one random replica per service/zone** captures a 10-second profile roughly once per minute—distributing the tiny overhead across the entire fleet while continuously aggregating statistically accurate CPU, wall-time, heap, goroutine, and mutex contention flame graphs.

---

### Q10: Compare Log Analytics (with a Linked BigQuery Dataset) vs a Classic BigQuery Log Sink. When would you choose each?
**Answer:**
- **Choose Log Analytics (Upgraded Log Bucket)** as your default for operational SQL analytics (`GROUP BY`, p99 latency, top error endpoints) because it stores logs once in Cloud Logging with **zero extra storage cost and $0 query fees** in the Log Analytics UI, handles dynamic `json_payload` schemas natively without BigQuery schema-drift crashes, and pins SQL charts straight onto Cloud Monitoring dashboards.
- **Add a Linked BigQuery Dataset** (`gcloud logging links create`) when you need to `JOIN` live Cloud Logs with BigQuery business/billing/inventory tables or feed Looker Studio dashboards—still without duplicating storage (standard BigQuery compute charges apply when querying through BigQuery).
- **Choose a Classic BigQuery Log Sink (paired with a `_Default` Exclusion Filter)** when you have **massive bulk log streams** (e.g., tens of TiB of VPC Flow Logs or 2xx LB access logs) that you **never** need in Cloud Logging Explorer and want to **bypass Cloud Logging's `$0.50/GiB` ingestion fee** completely, paying only BigQuery storage/query fees (or GCS Archive fees if using a GCS Sink).

---

### Q11: How do Log-Based Metrics differ from Custom Metrics written via OpenTelemetry, and when is each preferable?
**Answer:**
- **Log-Based Metrics** (`logging.googleapis.com/user/*`) are defined declaratively inside Cloud Logging using LQL filters (supporting **Counter** and **Distribution** histograms extracted via `valueExtractor`). They require **zero application code changes**, making them ideal for alerting on rare audit events (`SetIamPolicy`), third-party COTS software, or quickly adding latency tracking from existing structured logs. Caveat: If a log is dropped by an Exclusion Filter on `_Default`, a project-level Log-Based Metric won't count it (unless scoped to a specific bucket where the log lands).
- **OpenTelemetry / GMP Custom Metrics** (`workload.googleapis.com/*`) are pushed or scraped directly from the application without writing a log line per event. They are far more **cost-efficient and scalable** for high-QPS telemetry (e.g., 50,000 requests/sec) where logging every event would explode your Cloud Logging bill.

---

### Q12: How does an Organization-level Aggregated Log Sink work with `--intercept-children`, and what common mistake breaks newly created sinks?
**Answer:**
- An Org/Folder Sink with **`--include-children`** collects matching logs from all descendant folders and projects and exports them to a central destination (central Log Bucket, BigQuery, GCS, or Pub/Sub).
- Adding **`--intercept-children`** prevents matching logs from flowing down to child project sinks—useful when central SecOps mandates strict isolation so project owners cannot tamper with or copy specific security streams.
- **Most Common Failure**: Forgetting to grant IAM permissions to the sink's auto-generated **`writerIdentity`** service account on the destination resource (`roles/bigquery.dataEditor`, `roles/storage.objectCreator`, `roles/pubsub.publisher`, or `roles/logging.bucketWriter`). Without that binding, the sink silently drops exports and emits a `sink_error` metric (`logging.googleapis.com/exports/error_count`).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
