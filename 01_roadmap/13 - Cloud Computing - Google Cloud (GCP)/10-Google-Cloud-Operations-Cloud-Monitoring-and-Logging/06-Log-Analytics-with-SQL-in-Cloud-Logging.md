# Log Analytics with SQL in Cloud Logging

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

**Logs Explorer** (powered by LQL) excels at needle-in-a-haystack debugging—finding the exact stack trace for `order_id="ord_912"`. However, LQL cannot run `GROUP BY`, `AVG()`, `PERCENTILE_CONT`, `COUNT(DISTINCT ...)`, or cross-table `JOIN`s. Historically, answering questions like *"Which 10 client IP addresses caused the most HTTP 502s over the last 7 days?"* required maintaining an external **BigQuery Log Sink** and paying for duplicate BigQuery storage and streaming inserts.

**Log Analytics** transforms Cloud Logging buckets directly into a **BigQuery Dremel-powered SQL analytics engine**—with **zero extra storage cost and zero query cost** inside the Log Analytics interface—and optionally exposes those live logs to BigQuery and Looker Studio via **Linked Datasets**.

---

## Log Analytics & Linked BigQuery Dataset Architecture

```text
  [Logs: Cloud Run, GKE, Load Balancer, Cloud Audit Logs, VPC Flow Logs]
                                   |
                                   v
                            [ Log Router ]
                                   |
                                   v
+================================================================================+
|          CLOUD LOGGING BUCKET (_Default, _Required, or Custom Bucket)          |
|                    Upgraded with: --enable-analytics                           |
|                                                                                |
|  Storage Format: Optimized Columnar Storage (No duplicate BigQuery copy!)      |
|  Exposed View:   `PROJECT.LOCATION.BUCKET._AllLogs` (or custom Log View)       |
+=======================================+========================================+
                                        |
              +-------------------------+-------------------------+
              |                                                   |
              v                                                   v
+-----------------------------+                   +-------------------------------+
|    LOG ANALYTICS UI (SQL)   |                   |    LINKED BIGQUERY DATASET    |
|  - Powered by Dremel engine |                   |  (gcloud logging links create)|
|  - $0 extra query cost!     |                   |  - Read-only BQ dataset view  |
|  - Charts -> Pin directly   |                   |  - JOIN logs with Billing,    |
|    to Cloud Monitoring      |                   |    CRM, or Asset Inventory!   |
|    Dashboards!              |                   |  - Native Looker Studio BI    |
+-----------------------------+                   |  - Standard BQ compute billed |
                                                  +-------------------------------+
```

---

## Log Analytics vs Classic BigQuery Log Sink

Understanding when to use **Log Analytics (with or without a Linked Dataset)** versus a **Classic BigQuery Log Sink** is a classic GCP architecture decision and certification exam topic:

| Dimension | Log Analytics (Upgraded Log Bucket) | Log Analytics + Linked BigQuery Dataset | Classic BigQuery Log Sink |
| :--- | :--- | :--- | :--- |
| **Underlying Storage** | Cloud Logging Bucket (`$0.01/GiB/mo` >30d) | Same Cloud Logging Bucket (**no copy!**) | Separate BigQuery table storage (`$0.02/GiB/mo` active, `$0.01` long-term) |
| **Cloud Logging Ingestion Fee** | Standard (`$0.50/GiB` after 50 GiB free) | Standard (`$0.50/GiB` after 50 GiB free) | **$0 Cloud Logging ingestion** if excluded from `_Default` (only BQ storage + streaming/load applies) |
| **SQL Query Cost** | **$0 (Free inside Log Analytics UI)** | Standard BigQuery On-Demand (`$6.25/TiB`) or Editions slots | Standard BigQuery On-Demand or Editions slots |
| **Schema Handling** | Unified schema (`json_payload` stored as native `JSON` type — no schema drift errors!) | Unified schema (`_AllLogs` view) | Strict BigQuery columns per log name (can split across dozens of tables & hit column limits) |
| **JOIN with Business/Billing Tables** | No (logs only) | **Yes** (run inside BigQuery Studio) | **Yes** (native BigQuery tables) |
| **Looker Studio / BigQuery ML** | No (Cloud Monitoring Charts only) | **Yes** | **Yes** |
| **Retroactive Availability?** | **Only logs ingested AFTER enabling analytics** (not retroactive!) | Same as upgraded bucket | Only logs ingested after sink creation |
| **Can Downgrade / Revert?** | **No** (upgrading a bucket to Log Analytics is irreversible; no downside since cost is identical) | Link can be deleted anytime | Sink can be deleted anytime |

> **Critical Gotcha**: Upgrading an existing `_Default` bucket with `--enable-analytics` is **NOT retroactive**. Only logs ingested *after* the upgrade are queryable via SQL. Always enable Log Analytics on `_Default` and custom buckets on Day 1 during project provisioning!

---

## Understanding the `_AllLogs` Table Schema

Every Log Analytics bucket exposes a canonical view: `` `PROJECT_ID.LOCATION.BUCKET_ID._AllLogs` `` (for example, `` `prod-01.global._Default._AllLogs` ``). Key columns include:

| Column | BigQuery Type | Usage & Tips |
| :--- | :--- | :--- |
| `timestamp` | `TIMESTAMP` | Partitioning key—**always filter by `timestamp`** (`WHERE timestamp > TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR)`) |
| `severity` | `STRING` | `'DEBUG'`, `'INFO'`, `'WARNING'`, `'ERROR'`, `'CRITICAL'` |
| `log_id` | `STRING` | Short log identifier (e.g., `'requests'`, `'cloudaudit.googleapis.com/activity'`) |
| `resource.type` | `STRING` | `'cloud_run_revision'`, `'k8s_container'`, `'http_load_balancer'`, `'gce_instance'` |
| `resource.labels` | `JSON` | Access via `JSON_VALUE(resource.labels.service_name)` |
| `http_request` | `STRUCT` | Direct dot access: `http_request.status`, `http_request.latency`, `http_request.remote_ip`, `http_request.request_url` |
| `json_payload` | `JSON` | Access strings with `JSON_VALUE(json_payload.error_code)`; cast numbers safely with `SAFE_CAST(JSON_VALUE(json_payload.latency_ms) AS FLOAT64)` |
| `proto_payload` | `JSON` | Audit Log details: `JSON_VALUE(proto_payload.methodName)`, `JSON_VALUE(proto_payload.authenticationInfo.principalEmail)` |
| `text_payload` | `STRING` | Unstructured plain-text logs (use `REGEXP_EXTRACT`) |
| `trace` / `span_id` | `STRING` | Correlate latency outliers directly back to Cloud Trace |

---

## Production Log Analytics SQL Queries

### 1. API Latency Percentiles (p50, p95, p99) & Error Rate by Cloud Run Service
```sql
SELECT
  TIMESTAMP_TRUNC(timestamp, MINUTE) AS minute_bucket,
  JSON_VALUE(resource.labels.service_name) AS service_name,
  COUNT(*) AS total_requests,
  COUNTIF(http_request.status >= 500) AS error_5xx_count,
  ROUND(SAFE_DIVIDE(COUNTIF(http_request.status >= 500), COUNT(*)) * 100, 2) AS error_rate_pct,
  APPROX_QUANTILES(http_request.latency, 100)[OFFSET(50)] AS p50_latency_sec,
  APPROX_QUANTILES(http_request.latency, 100)[OFFSET(95)] AS p95_latency_sec,
  APPROX_QUANTILES(http_request.latency, 100)[OFFSET(99)] AS p99_latency_sec
FROM
  `prod-app-01.global._Default._AllLogs`
WHERE
  timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 6 HOUR)
  AND resource.type = 'cloud_run_revision'
  AND http_request.status IS NOT NULL
GROUP BY
  minute_bucket, service_name
ORDER BY
  minute_bucket DESC, error_5xx_count DESC;
```

### 2. Cloud Logging Cost Audit: Top 10 Noisiest Workloads by Estimated Volume
```sql
SELECT
  resource.type AS resource_type,
  COALESCE(
    JSON_VALUE(resource.labels.container_name),
    JSON_VALUE(resource.labels.service_name),
    JSON_VALUE(resource.labels.instance_id),
    'other'
  ) AS workload,
  log_id,
  severity,
  COUNT(*) AS log_entries,
  ROUND(SUM(BYTE_LENGTH(TO_JSON_STRING(json_payload)) + COALESCE(BYTE_LENGTH(text_payload), 0)) / (1024 * 1024), 2) AS approx_payload_mb
FROM
  `prod-app-01.global._Default._AllLogs`
WHERE
  timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR)
GROUP BY
  resource_type, workload, log_id, severity
ORDER BY
  approx_payload_mb DESC
LIMIT 15;
```

### 3. Security Forensics: IAM Policy Changes & Service Account Key Creations (Audit Logs)
```sql
SELECT
  timestamp,
  JSON_VALUE(proto_payload.authenticationInfo.principalEmail) AS actor_email,
  JSON_VALUE(proto_payload.requestMetadata.callerIp) AS caller_ip,
  JSON_VALUE(proto_payload.methodName) AS api_method,
  JSON_VALUE(proto_payload.resourceName) AS target_resource,
  JSON_VALUE(proto_payload.status.message) AS error_message
FROM
  `prod-app-01.global._Required._AllLogs`
WHERE
  timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 30 DAY)
  AND log_id = 'cloudaudit.googleapis.com/activity'
  AND JSON_VALUE(proto_payload.methodName) IN (
    'SetIamPolicy',
    'google.iam.admin.v1.CreateServiceAccountKey',
    'google.iam.admin.v1.DeleteServiceAccount'
  )
ORDER BY
  timestamp DESC
LIMIT 100;
```

### 4. Extracting Numeric Fields Safely from `json_payload` (Avoid Type Crashes!)
```sql
SELECT
  JSON_VALUE(json_payload.payment_provider) AS provider,
  COUNT(*) AS tx_count,
  ROUND(AVG(SAFE_CAST(JSON_VALUE(json_payload.duration_ms) AS FLOAT64)), 2) AS avg_ms,
  MAX(SAFE_CAST(JSON_VALUE(json_payload.duration_ms) AS FLOAT64)) AS max_ms
FROM
  `prod-app-01.global._Default._AllLogs`
WHERE
  timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 12 HOUR)
  AND JSON_VALUE(json_payload.component) = 'payment_gateway'
  AND SAFE_CAST(JSON_VALUE(json_payload.duration_ms) AS FLOAT64) IS NOT NULL
GROUP BY
  provider
ORDER BY
  avg_ms DESC;
```

### 5. Cross-Table JOIN via Linked BigQuery Dataset (Logs + Service Ownership Catalog)
Run this query inside **BigQuery Studio** once the bucket is linked to dataset `prod_logs_link`:

```sql
SELECT
  catalog.owning_team,
  catalog.slack_channel,
  COUNT(*) AS prod_5xx_errors
FROM
  `prod-app-01.prod_logs_link._AllLogs` AS logs
JOIN
  `platform-metadata.ops.service_catalog` AS catalog
  ON JSON_VALUE(logs.resource.labels.service_name) = catalog.service_name
WHERE
  logs.timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 24 HOUR)
  AND logs.http_request.status >= 500
GROUP BY
  catalog.owning_team, catalog.slack_channel
ORDER BY
  prod_5xx_errors DESC;
```

---

## Console UI Walkthrough: Charting & Saving to Cloud Monitoring Dashboards

1. Open **Google Cloud Console -> Logging -> Log Analytics**.
2. If `_Default` is not upgraded yet, click **Logging -> Log Storage**, click **⋮ -> Upgrade** on `_Default` (and optionally `_Required`), and confirm.
3. Return to **Log Analytics**, select the `_Default._AllLogs` view from the left schema pane, and paste one of the SQL queries above.
4. Click **Run Query**, then switch the results pane from **Results (Table)** to **Chart**.
5. Choose a visualization (Line chart for time-series `TIMESTAMP_TRUNC`, Bar chart for Top-N offending endpoints), configure X-axis / Y-axis / Breakdown dimensions, and click **Save Chart -> Save to Dashboard** to pin live SQL-backed log analytics widgets right beside your PromQL charts in **Cloud Monitoring Dashboards**.

---

## `gcloud` CLI Management

```bash
export PROJECT_ID="prod-app-01"

# 1. Upgrade the _Default Log Bucket to enable Log Analytics (free, irreversible)
gcloud logging buckets update _Default \
  --project="${PROJECT_ID}" \
  --location=global \
  --enable-analytics

# 2. Upgrade _Required Log Bucket for SQL security forensics across 400 days of Admin Activity logs
gcloud logging buckets update _Required \
  --project="${PROJECT_ID}" \
  --location=global \
  --enable-analytics

# 3. Create a Linked BigQuery Dataset for _Default (enables JOINs & Looker Studio)
gcloud logging links create prod_default_logs_bq_link \
  --project="${PROJECT_ID}" \
  --bucket=_Default \
  --location=global \
  --description="Read-only BigQuery linked dataset for _Default Log Analytics bucket"

# 4. Verify the linked dataset exists in BigQuery
gcloud logging links list \
  --project="${PROJECT_ID}" \
  --bucket=_Default \
  --location=global

# 5. Query the linked dataset directly from the bq CLI
bq query --use_legacy_sql=false \
  "SELECT severity, COUNT(*) AS cnt
   FROM \`${PROJECT_ID}.prod_default_logs_bq_link._AllLogs\`
   WHERE timestamp >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 1 HOUR)
   GROUP BY severity
   ORDER BY cnt DESC"
```

---

## Terraform: Analytics-Enabled Bucket & Linked BigQuery Dataset

```hcl
# 1. Upgrade _Default bucket with Log Analytics enabled and 60-day retention
resource "google_logging_project_bucket_config" "default_analytics" {
  project          = var.project_id
  location         = "global"
  bucket_id        = "_Default"
  retention_days   = 60
  enable_analytics = true
}

# 2. Custom Regional Analytics Bucket for Security & Access Logs
resource "google_logging_project_bucket_config" "api_gateway_analytics" {
  project          = var.project_id
  location         = "us-central1"
  bucket_id        = "api-gateway-analytics"
  retention_days   = 180
  enable_analytics = true
  description      = "Regional Log Analytics bucket for Load Balancer & API Gateway logs"
}

# 3. Link the Custom Log Bucket to a Read-Only BigQuery Dataset
resource "google_logging_linked_dataset" "api_gateway_bq_link" {
  link_id     = "api_gateway_logs_link"
  bucket      = google_logging_project_bucket_config.api_gateway_analytics.id
  description = "Exposes api-gateway-analytics logs to BigQuery Studio and Looker Studio"
}

# 4. Grant Security Analysts access to query the Log Analytics view
resource "google_project_iam_member" "log_analytics_viewers" {
  project = var.project_id
  role    = "roles/logging.viewAccessor"
  member  = "group:secops-analysts@example.com"

  condition {
    title       = "API Gateway Bucket Access Only"
    description = "Restrict SQL Log Analytics access strictly to api-gateway-analytics bucket"
    expression  = "resource.name.startsWith(\"projects/${var.project_id}/locations/us-central1/buckets/api-gateway-analytics/views/\")"
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Cloud Trace Cloud Profiler and Error Reporting](./05-Cloud-Trace-Cloud-Profiler-and-Error-Reporting.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
