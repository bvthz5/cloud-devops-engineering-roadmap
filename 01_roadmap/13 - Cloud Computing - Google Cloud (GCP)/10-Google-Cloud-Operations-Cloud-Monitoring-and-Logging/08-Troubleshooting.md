# Troubleshooting Guide - Google Cloud Operations (Cloud Monitoring & Logging)

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production On-Call Runbooks  

---

## Runbook 1: Ops Agent Installed on GCE VM, But No Metrics or Logs Appear

### Symptoms
- `systemctl status google-cloud-ops-agent` shows `active (running)`, yet **Cloud Monitoring** displays no `agent.googleapis.com/memory/percent_used` metrics and **Logs Explorer** shows no syslog/app logs from the VM.

### Root Causes
1. **Missing IAM Roles**: VM Service Account lacks `roles/logging.logWriter` and/or `roles/monitoring.metricWriter`.
2. **Restrictive Legacy OAuth Scopes**: VM was created with default scopes missing `monitoring.write` or `logging.write` (even if IAM roles are granted, OAuth scopes cap token capabilities!).
3. **No Outbound Path to Google APIs**: Private VM (no External IP) sits in a subnet with **Private Google Access (PGA) disabled** and no Cloud NAT, or egress firewall blocks TCP `443`.
4. **Invalid `config.yaml` Syntax**: A broken YAML indentation or invalid receiver prevents sub-agents (`fluent-bit` / `otelopscol`) from starting.

### Diagnostic Commands
```bash
# 1. Inspect Ops Agent sub-agent status and recent error logs (look for 403 PERMISSION_DENIED or dial timeout)
sudo systemctl status google-cloud-ops-agent*
sudo journalctl -u google-cloud-ops-agent-fluent-bit -u google-cloud-ops-agent-opentelemetry-collector -n 60 --no-pager

# 2. Verify VM Metadata Server access, attached Service Account, and OAuth scopes
curl -s -H "Metadata-Flavor: Google" \
  http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/email
curl -s -H "Metadata-Flavor: Google" \
  http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/scopes

# 3. Verify HTTPS connectivity to Cloud Logging & Monitoring endpoints
curl -Iv --max-time 5 https://monitoring.googleapis.com 2>&1 | head -n 15
```

### Resolution
1. Grant `roles/logging.logWriter` and `roles/monitoring.metricWriter` to the VM's Service Account.
2. If scopes lack `cloud-platform` (or `monitoring.write` + `logging.write`), stop the VM and update scopes via `gcloud compute instances set-service-account VM_NAME --zone=ZONE --service-account=SA_EMAIL --scopes=cloud-platform`.
3. Enable **Private Google Access** on the subnet (`gcloud compute networks subnets update SUBNET --region=REGION --enable-private-ip-google-access`).
4. Fix any YAML errors in `/etc/google-cloud-ops-agent/config.yaml` and run `sudo systemctl restart google-cloud-ops-agent`.

---

## Runbook 2: Sudden Cloud Logging Ingestion Cost Spike from Noisy GKE Workloads

### Symptoms
- Billing dashboard or `logging.googleapis.com/billing/bytes_ingested` alert shows a sudden 5x–10x spike in log ingestion (`$0.50/GiB`), typically triggered by a GKE deployment stuck in `CrashLoopBackOff`, verbose `DEBUG` logging accidentally merged to prod, or unthrottled ingress health checks.

### Diagnostic Commands
```bash
# 1. Check current month ingestion bytes by resource/log via Cloud Monitoring or Log Analytics SQL
# Run in Log Analytics UI (free!) against _Default._AllLogs:
```
```sql
SELECT
  JSON_VALUE(resource.labels.cluster_name) AS cluster,
  JSON_VALUE(resource.labels.namespace_name) AS ns,
  JSON_VALUE(resource.labels.container_name) AS container,
  severity,
  COUNT(*) AS entries,
  ROUND(SUM(COALESCE(BYTE_LENGTH(text_payload), 0) + BYTE_LENGTH(TO_JSON_STRING(json_payload))) / 1048576, 2) AS approx_mb
FROM `PROJECT_ID.global._Default._AllLogs`
WHERE timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 2 HOUR)
  AND resource.type = 'k8s_container'
GROUP BY cluster, ns, container, severity
ORDER BY approx_mb DESC
LIMIT 10;
```

### Resolution
1. **Immediate Bleeding Control (Emergency Exclusion Filter)**: Add a temporary Exclusion Filter on `_Default` at the Log Router to stop billing immediately while developers fix the offending app:
   ```bash
   gcloud logging sinks update _Default \
     --add-exclusion="name=emergency-mute-noisy-pod,filter=resource.type=\"k8s_container\" AND resource.labels.container_name=\"leaky-worker\" AND severity=\"DEBUG\""
   ```
2. **Permanent Fix**: Revert the container's `LOG_LEVEL` from `DEBUG` to `INFO`, exclude `GoogleHC` / `kube-probe` user-agents permanently on `_Default`, and add a daily ingestion anomaly alert on `logging.googleapis.com/billing/bytes_ingested`.

---

## Runbook 3: Missing Data Access Audit Logs During a Security Investigation

### Symptoms
- Security incident responders query Cloud Logging for who downloaded sensitive objects from a Cloud Storage bucket (`storage.objects.get`) or read a Secret Manager secret (`AccessSecretVersion`), and **zero log entries appear**, even though Admin Activity logs (`storage.buckets.create`) are visible.

### Root Cause
- **Data Access Audit Logs (`ADMIN_READ`, `DATA_READ`, `DATA_WRITE`) are DISABLED by default** across Google Cloud services (with **BigQuery** being the sole notable exception where Data Access logs are enabled by default) due to high volume and billing costs.
- Additionally, if Data Access logs *were* enabled, users with standard `roles/logging.viewer` **cannot view them**—they require **`roles/logging.privateLogViewer`**.

### Diagnostic Commands
```bash
# 1. Check whether auditConfigs are enabled on the project (or inherited from Folder/Org)
gcloud projects get-iam-policy PROJECT_ID --format="yaml(auditConfigs)"

# 2. Verify whether the investigating user has Private Logs Viewer permissions
gcloud projects get-iam-policy PROJECT_ID \
  --flatten="bindings[].members" \
  --filter="bindings.role:roles/logging.privateLogViewer" \
  --format="table(bindings.role, bindings.members)"
```

### Resolution
1. Note that missing Data Access logs **cannot be retroactively recovered** if logging wasn't enabled at the time of the event.
2. Enable `DATA_READ` and `DATA_WRITE` audit logs proactively via Terraform (`google_project_iam_audit_config` or `google_organization_iam_audit_config`) for high-sensitivity services (`storage.googleapis.com`, `secretmanager.googleapis.com`, `cloudkms.googleapis.com`, `sqladmin.googleapis.com`), optionally setting `exempted_members` for noisy trusted batch service accounts.
3. Grant SecOps investigators `roles/logging.privateLogViewer` (or scoped `roles/logging.viewAccessor` on the `_AllLogs` view).

---

## Runbook 4: Flapping Alerts & False-Positive `metric_absence` Pages on Low-Traffic Services

### Symptoms
- On-call engineers get woken up at 3:00 AM by a `Metric Absence` alert on a Cloud Run service or a `5xx error rate > 5%` alert firing when a single bot request hit an internal endpoint (1 error out of 1 request = 100% error rate!). Alternatively, an alert stays stuck `OPEN` for hours after an autoscaled GKE pod terminated.

### Root Causes
1. **`metric_absence` on Event-Driven Metrics**: Request-count metrics only emit data points when traffic arrives. During quiet overnight windows, zero traffic = missing time series = false-positive absence page.
2. **Low-Volume Denominator Bias**: Computing `5xx / total > 0.05` without a minimum request threshold fires on a single transient error when QPS is near zero.
3. **Missing `autoClose` Duration**: Default `autoClose` is 7 days—when an ephemeral pod dies while alerting, its time series stops reporting, leaving a zombie incident open.

### Resolution
1. **Replace `metric_absence` with Synthetic Uptime Checks**: To detect whether a low-traffic API is alive, configure a **Cloud Monitoring Uptime Check** probing `/healthz` every 60s instead of alerting on missing request metrics.
2. **Guard PromQL Ratios with Minimum Volume**:
   ```promql
   (
     sum by (service_name) (rate(run_googleapis_com:request_count{response_code_class="5xx"}[5m]))
     /
     sum by (service_name) (rate(run_googleapis_com:request_count[5m]))
   ) > 0.05
   and
   sum by (service_name) (rate(run_googleapis_com:request_count[5m])) > 1
   ```
3. **Configure `autoClose` and Duration**: Set `duration = "300s"` (5m) and `alert_strategy.auto_close = "1800s"` (30m) on all dynamic GCE/GKE/Cloud Run alert policies.

---

## Runbook 5: Distributed Trace Spans Broken Across Microservice Hops

### Symptoms
- In **Cloud Trace Explorer**, Service A (`api-gateway`) and Service B (`payments-svc`) appear as **two separate disconnected root traces** instead of a parent-child waterfall, OR traces appear intermittently with missing downstream spans.

### Root Causes
1. **Missing Context Propagation**: Service A's HTTP/gRPC client did not forward the W3C `traceparent` (or `X-Cloud-Trace-Context`) header to Service B.
2. **Header Stripping by Proxy/Mesh**: An intermediate Nginx reverse proxy, Istio sidecar, or API Gateway stripped or rewrote trace headers.
3. **Inconsistent Sampler Decisions**: Service B initialized `TraceIdRatioBased(0.05)` instead of **`ParentBased(TraceIdRatioBased(0.05))`**, causing Service B to randomly drop spans even when the upstream Cloud Load Balancer marked the trace as sampled (`flags=01`).
4. **Missing IAM Permission on Downstream Service**: Service B's Workload Identity Service Account lacks `roles/cloudtrace.agent`.

### Diagnostic Commands
```bash
# Test header propagation end-to-end by injecting a forced-sampled W3C traceparent header
curl -i -H "traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" \
  https://api.example.com/v1/checkout/health

# Check Cloud Trace IAM role on Service B's Service Account
gcloud projects get-iam-policy PROJECT_ID \
  --flatten="bindings[].members" \
  --filter="bindings.members:serviceAccount:payments-svc-sa@*" \
  --format="table(bindings.role)"
```

### Resolution
1. Ensure every service uses `ParentBased(...)` as its OpenTelemetry root sampler so downstream services always honor upstream sampling decisions.
2. Enable auto-instrumentation on outbound HTTP/gRPC libraries (`RequestsInstrumentor`, `otelhttp`, `otelgrpc`) and verify proxies forward `traceparent` untouched.
3. Ensure Cloud Run / GKE services emit `logging.googleapis.com/trace` in the exact format `projects/PROJECT_ID/traces/<32-lower-hex-chars>` (without `0x` prefix).

---

## Runbook 6: Log Analytics SQL Queries Fail on Type Casting or Show Empty Results

### Symptoms
- Querying `` `PROJECT.global._Default._AllLogs` `` fails with `Table not found` / `Not upgraded to Log Analytics`, returns zero rows for yesterday's incident, or crashes with `Bad double value: "N/A"` when casting `json_payload` fields.

### Root Causes
1. **Bucket Not Upgraded (or Upgraded Recently)**: Log Analytics is **not retroactive**. Upgrading `_Default` today only makes logs ingested *from today onward* SQL-queryable.
2. **Unsafe Casting on Dynamic JSON**: Using `CAST(JSON_VALUE(json_payload.latency_ms) AS FLOAT64)` aborts the entire SQL query if even a single log entry contains a string like `"timeout"` or `""` in that field.
3. **Wrong Operator on `JSON` Type**: Accessing `json_payload.latency_ms = 200` fails because `json_payload.latency_ms` returns a BigQuery `JSON` scalar, not a native `INT64` or `STRING`.

### Diagnostic & Resolution
```bash
# Verify analyticsEnabled: true on the target bucket
gcloud logging buckets describe _Default --location=global --format="yaml(analyticsEnabled, updateTime)"

# Upgrade if false
gcloud logging buckets update _Default --location=global --enable-analytics
```
Always use `JSON_VALUE(...)` (to extract strings) paired with **`SAFE_CAST(... AS FLOAT64)`** or `FLOAT64(json_payload.latency_ms)` (strict JSON conversion with `LAX_FLOAT64` in BigQuery Standard SQL) so malformed entries return `NULL` instead of crashing the query:
```sql
SELECT
  LAX_FLOAT64(json_payload.latency_ms) AS latency_ms,
  SAFE_CAST(JSON_VALUE(json_payload.status_code) AS INT64) AS status_code
FROM `PROJECT_ID.global._Default._AllLogs`
WHERE timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 HOUR);
```

---

## Runbook 7: Managed Service for Prometheus (GMP) High-Cardinality Metric Explosion

### Symptoms
- GMP ingestion latency climbs, Cloud Monitoring billing surges dramatically, and collector logs show `RESOURCE_EXHAUSTED: Time series per project limit exceeded` or `too many labels / samples dropped`.

### Root Cause
- A microservice exposed an unbounded label (such as `user_id`, `order_uuid`, `client_ip`, or raw unparameterized URL path `/users/982341/profile`) in its Prometheus `/metrics` endpoint, multiplying active time series from 5,000 to >2,000,000.

### Diagnostic Commands
```promql
# 1. Run in Cloud Monitoring Metrics Explorer (PromQL) to find top cardinality metrics
topk(10, count by (__name__) ({__name__=~"prometheus_googleapis_com:.*"}))

# 2. Inspect collector drop/rejection metrics on GKE GMP
sum by (reason) (rate(prometheus_target_scrapes_sample_out_of_bounds_total[5m]))
```

### Resolution
1. **Immediate Mitigation in GKE `PodMonitoring` CRD**: Use `metricRelabeling` to drop the offending high-cardinality label or metric at scrape time before it ever hits Cloud Monitoring:
   ```yaml
   apiVersion: monitoring.googleapis.com/v1
   kind: PodMonitoring
   metadata:
     name: checkout-app-metrics
   spec:
     selector:
       matchLabels:
         app: checkout
     endpoints:
       - port: metrics
         interval: 30s
         metricRelabeling:
           - action: labeldrop
             regex: "(user_id|request_id|raw_path)"
           - action: drop
             sourceLabels: [__name__]
             regex: "http_server_unbounded_debug_.*"
   ```
2. **Root Fix in Application Code**: Normalize HTTP routes to templates (`/users/{id}/profile`) in Prometheus instrumentation middleware, and emit high-cardinality identifiers (`user_id`, `order_uuid`) exclusively in **Cloud Logging** and **Cloud Trace**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
