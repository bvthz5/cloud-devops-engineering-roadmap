# Cloud Logging Log Router, Log Sinks and BigQuery/Storage Exports

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

Every single log entry generated across Google Cloud—whether from Cloud Audit Logs, VPC Flow Logs, GKE containers, Cloud Run, or GCE Ops Agents—passes through the **Cloud Logging Log Router**. Mastering the Log Router is the single highest-leverage skill for both **enterprise compliance** (WORM retention, regional data residency, CMEK encryption, centralized SIEM streaming) and **FinOps cost control** (dropping noisy logs via Exclusion Filters *before* they are billed).

---

## Log Router Ingestion & Routing Architecture

```text
  [All Log Sources: Audit, GKE, GCE Ops Agent, Cloud Run, Load Balancer, VPC Flow]
                                         |
                                         v
+===================================================================================+
|                              CLOUD LOGGING API                                    |
+===================================================================================+
                                         |
                                         v
+===================================================================================+
|                                 LOG ROUTER                                        |
|  Evaluates EVERY log entry independently against ALL Sinks in parallel:           |
|   1. Does log match Sink Inclusion Filter?                                        |
|   2. Does log match any Sink Exclusion Filter? (If YES -> DROP for this sink!)    |
+===================================================================================+
       |                     |                     |                       |
       v                     v                     v                       v
+--------------+     +---------------+     +----------------+     +-----------------+
| _Required    |     | _Default      |     | Custom Bucket  |     | External Sinks  |
| Log Bucket   |     | Log Bucket    |     | (Regional/CMEK |     | - BigQuery      |
| - 400d FREE  |     | - 30d default |     |  WORM Locked)  |     | - Cloud Storage |
| - Immutable  |     | - Configurable|     | - Log Views    |     | - Pub/Sub       |
| - Admin/Sys  |     | - Exclusions  |     |   (Fine RBAC)  |     |   (Splunk/SIEM) |
+--------------+     +---------------+     +----------------+     | - Other Project |
                                                                  +-----------------+
```

> **Critical Mental Model**: Sinks are evaluated **in parallel**, not sequentially like firewall rules. A single log entry can simultaneously match `_Default`, an Org-level BigQuery security sink, and a Pub/Sub real-time SIEM sink. If you route a log to a Custom Bucket and do **not** add an Exclusion Filter to `_Default`, you will **store and pay for that log twice**.

---

## Log Buckets: `_Required` vs `_Default` vs Custom Buckets

| Capability | `_Required` Bucket | `_Default` Bucket | Custom Log Bucket |
| :--- | :--- | :--- | :--- |
| **Auto-created?** | Yes (every project) | Yes (every project) | No (user-created) |
| **Default Retention** | **400 days** | **30 days** | Configurable: **1 to 3,650 days** (10 yrs) |
| **Retention Editable?** | No (fixed at 400 days) | Yes (1 to 3,650 days) | Yes (unless locked) |
| **Can Be Disabled / Excluded?** | **No** (cannot modify sink) | **Yes** (add exclusions or disable sink) | **Yes** (modify/delete sink) |
| **Ingestion Cost** | **Free** | `$0.50 / GiB` after 50 GiB free | `$0.50 / GiB` after 50 GiB free |
| **Storage Cost (>30 days)** | **Free** | `$0.01 / GiB / month` | `$0.01 / GiB / month` |
| **Regional Data Residency** | Global | Global (or Org Default Settings) | **Regional** (e.g., `europe-west3`, `us-central1`) or `global` |
| **CMEK (Cloud KMS) Encryption** | Supported via Org/Folder Settings | Supported via Org/Folder Settings | Supported per bucket |
| **WORM Retention Lock (`locked`)** | Built-in immutability | Supported | Supported (**Irreversible** once locked!) |
| **Log Analytics (SQL)** | Upgradable | Upgradable | Upgradable (`--enable-analytics`) |
| **Log Views (Fine-grained RBAC)** | `_AllLogs` | `_AllLogs` + Custom Views | `_AllLogs` + Custom Views |

### Log Views & Fine-Grained Access Control
By default, granting `roles/logging.viewer` gives access to **all** logs in `_Default` (which may include sensitive PII, Data Access logs, or another team's application logs). **Log Views** solve multi-tenant access without duplicating log storage:
- Create a Log View inside a bucket with a filter such as `resource.type="k8s_container" AND resource.labels.namespace_name="payments"`.
- Grant the Payments team `roles/logging.viewAccessor` with an IAM Condition scoped strictly to that Log View resource name.
- Note: `_AllLogs` is the built-in view on every bucket; `_Default` view on `_Default` bucket excludes Data Access logs unless the user holds `roles/logging.privateLogViewer`.

### Exclusion Filters: Cutting Ingestion Cost Before Billing
Exclusion filters attached to `_Default` (or any sink) discard matching logs at the Log Router **before** storage and **before** ingestion billing:
- **Drop 100%** of noisy Google Cloud Load Balancer health checks (`httpRequest.userAgent:"GoogleHC"`).
- **Sample 90%** of verbose `DEBUG` logs (`severity="DEBUG" AND sample(insertId, 0.1)` keeps 10% and excludes 90%!).
- **Deduplicate**: When routing VPC Flow Logs directly to a GCS archive sink or Custom Bucket, exclude `resource.type="gce_subnetwork"` from `_Default` so you aren't billed for ingesting Flow Logs into `_Default`.

---

## Log Sinks: Project-Level vs Aggregated (Org / Folder) Sinks

### Supported Sink Destinations

| Destination | Delivery Latency | Primary Use Case | Pricing / Billing Note |
| :--- | :--- | :--- | :--- |
| **Cloud Logging Bucket** (same or central project) | Near real-time (~seconds) | Centralized Log Explorer & Log Analytics SQL | Standard Cloud Logging ingestion (`$0.50/GiB`) |
| **BigQuery Dataset** | Streaming (seconds) or Partitioned tables | Ad-hoc SQL analytics, joining with billing/business data | **No Cloud Logging ingestion fee** if excluded from `_Default`! Only BigQuery storage + streaming/query fees apply |
| **Cloud Storage (GCS) Bucket** | Hourly JSON batches | 7–10 year cold compliance archive (Nearline/Coldline/Archive) | **No Cloud Logging ingestion fee** if excluded from `_Default`! Only GCS storage cost (`~$0.0012/GiB/mo` Archive) |
| **Pub/Sub Topic** | Real-time (sub-second) | Streaming to Splunk, Datadog, Elastic, Chronicle SIEM, or Cloud Functions | **No Cloud Logging ingestion fee** if excluded from `_Default`! Only Pub/Sub throughput cost |
| **Splunk / Third-Party** | Via Pub/Sub + Dataflow Splunk template | Enterprise SOC / SIEM correlation | Pub/Sub + Dataflow worker cost |

### Aggregated Sinks (`--include-children`) & Intercepting Sinks
For enterprise Governance, configure sinks at the **Organization** or **Folder** level with `--include-children`:
- **Non-intercepting (default)**: Copies logs from all descendant folders/projects to a central security destination (e.g., SecOps BigQuery or Central Log Bucket) while still allowing child projects to route their own logs locally.
- **Intercepting (`--intercept-children`)**: Stops matching logs from reaching child project sinks entirely—used when central SecOps mandates strict isolation so workload project owners cannot redirect or drop audit streams.

> **Mandatory Step After Creating Any Sink**: Every sink automatically creates a **Writer Identity** (a Google-managed service account like `service-org-123456@gcp-sa-logging.iam.gserviceaccount.com` or unique `p12345-67890@gcp-sa-logging.iam.gserviceaccount.com`). **Logs will silently fail to export until you grant that Writer Identity IAM write permission on the destination** (`roles/bigquery.dataEditor`, `roles/storage.objectCreator`, `roles/pubsub.publisher`, or `roles/logging.bucketWriter`).

---

## Logging Query Language (LQL) Quick Reference

LQL is used in **Logs Explorer**, **Sink Inclusion Filters**, **Exclusion Filters**, and **Log-Based Metrics**:

```text
# 1. All HTTP 5xx errors from Cloud Run in production over the last hour
resource.type="cloud_run_revision"
resource.labels.service_name="checkout-api"
httpRequest.status>=500
severity>=ERROR

# 2. Detect IAM policy modifications across the project (Admin Activity Audit Log)
logName:"cloudaudit.googleapis.com%2Factivity"
protoPayload.methodName=("SetIamPolicy" OR "google.iam.admin.v1.CreateServiceAccountKey")

# 3. Regex match on structured JSON payload with case-insensitive substring search
resource.type="k8s_container"
resource.labels.namespace_name="payments"
jsonPayload.error_code=~"^ERR_STRIPE_5[0-9]{2}$"
jsonPayload.message:"timeout"

# 4. Exclusion filter example: drop Load Balancer health checks & 90% of DEBUG logs
(httpRequest.userAgent:"GoogleHC" OR httpRequest.userAgent:"kube-probe")
OR (severity="DEBUG" AND NOT sample(insertId, 0.1))
```

**LQL Performance Best Practices**:
- Always lead with indexed fields: `resource.type`, `logName`, `severity`, `timestamp`.
- Use exact match (`=`) over substring (`:`) and avoid leading wildcards in regex (`=~`) wherever possible.

---

## Console UI Walkthrough

1. **Create a Regional Custom Bucket with WORM Lock**:
   - Go to **Logging -> Log Storage -> Create Log Bucket**.
   - Name: `pci-audit-worm-eu`, Region: `europe-west3`, Retention: `2555` days (7 years).
   - Check **Upgrade to use Log Analytics** and select your **Cloud KMS CMEK key**.
   - After validating sink delivery, click the bucket's **More Actions (⋮) -> Lock Bucket** (permanent!).
2. **Add an Exclusion Filter to `_Default`**:
   - Go to **Logging -> Log Router** -> locate `_Default` -> click **⋮ -> Edit sink**.
   - Under **Choose logs to filter out of sink**, click **Add Exclusion**, name it `drop-healthchecks`, and paste `httpRequest.userAgent:"GoogleHC"`.
3. **Create a Log Sink to BigQuery**:
   - Go to **Logging -> Log Router -> Create Sink**.
   - Select **BigQuery dataset** -> check **Use partitioned tables** (critical for BigQuery query cost control!).
   - Copy the generated **Writer Identity** from the Sink Details panel and grant it `BigQuery Data Editor` on the target dataset.

---

## `gcloud` CLI Management

```bash
export PROJECT_ID="prod-app-01"
export CENTRAL_SEC_PROJECT="central-secops-logging"
export ORG_ID="123456789012"

# 1. Create a regional Custom Log Bucket with 365-day retention + Log Analytics enabled
gcloud logging buckets create security-eu-bucket \
  --project="${CENTRAL_SEC_PROJECT}" \
  --location=europe-west3 \
  --retention-days=365 \
  --enable-analytics \
  --description="EU regional security logs with SQL analytics"

# 2. Lock the bucket for WORM compliance (IRREVERSIBLE - verify retention first!)
gcloud logging buckets update security-eu-bucket \
  --project="${CENTRAL_SEC_PROJECT}" \
  --location=europe-west3 \
  --locked

# 3. Add a Log View for fine-grained team RBAC
gcloud logging views create payments-view \
  --project="${CENTRAL_SEC_PROJECT}" \
  --bucket=security-eu-bucket \
  --location=europe-west3 \
  --log-filter='resource.labels.namespace_name="payments"'

# 4. Update _Default sink to exclude noisy Load Balancer health checks (saves $$!)
gcloud logging sinks update _Default \
  --project="${PROJECT_ID}" \
  --add-exclusion="name=drop-lb-healthchecks,description=Exclude GCP LB health checks,filter=httpRequest.userAgent:\"GoogleHC\""

# 5. Create a Project-level Sink to BigQuery with date-partitioned tables
gcloud logging sinks create bq-http-errors-sink \
  "bigquery.googleapis.com/projects/${PROJECT_ID}/datasets/ops_logs" \
  --project="${PROJECT_ID}" \
  --use-partitioned-tables \
  --log-filter='httpRequest.status>=400'

# 6. Retrieve the Sink Writer Identity and grant BigQuery Data Editor
WRITER_ID=$(gcloud logging sinks describe bq-http-errors-sink \
  --project="${PROJECT_ID}" --format="value(writerIdentity)")

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="${WRITER_ID}" \
  --role="roles/bigquery.dataEditor"

# 7. Create an Organization-level Aggregated Sink routing all Audit Logs to Central GCS Archive
gcloud logging sinks create org-audit-gcs-archive \
  "storage.googleapis.com/org-immutable-audit-archive-bucket" \
  --organization="${ORG_ID}" \
  --include-children \
  --log-filter='logName:"cloudaudit.googleapis.com"'
```

---

## Terraform: Custom Bucket, Exclusions, Project & Org Sinks

```hcl
# 1. Regional Custom Log Bucket with Log Analytics & Retention Policy
resource "google_logging_project_bucket_config" "eu_security_bucket" {
  project          = var.central_logging_project
  location         = "europe-west3"
  bucket_id        = "eu-security-audit"
  retention_days   = 365
  enable_analytics = true
  locked           = false # Set to true ONLY after confirming retention_days (irreversible!)
  description      = "EU data-residency security & application error logs"

  cmek_settings {
    kms_key_name = var.eu_kms_crypto_key_id
  }
}

# 2. Fine-Grained Log View inside the Custom Bucket
resource "google_logging_log_view" "payments_team_view" {
  name        = "payments-only-view"
  bucket      = google_logging_project_bucket_config.eu_security_bucket.id
  description = "Restricts Payments engineers to payments namespace logs only"
  filter      = "resource.type=\"k8s_container\" AND resource.labels.namespace_name=\"payments\""
}

# 3. Project Sink: Export HTTP 5xx & Audit Logs to Partitioned BigQuery Dataset
resource "google_bigquery_dataset" "ops_logs" {
  project                    = var.project_id
  dataset_id                 = "cloud_logging_exports"
  location                   = "US"
  default_table_expiration_ms = 7776000000 # 90 days
}

resource "google_logging_project_sink" "bq_sink" {
  project                = var.project_id
  name                   = "export-errors-to-bigquery"
  destination            = "bigquery.googleapis.com/projects/${var.project_id}/datasets/${google_bigquery_dataset.ops_logs.dataset_id}"
  filter                 = "severity >= ERROR OR logName:\"cloudaudit.googleapis.com\""
  unique_writer_identity = true

  bigquery_options {
    use_partitioned_tables = true
  }

  exclusions {
    name        = "ignore-synthetic-probes"
    description = "Do not export synthetic health probe noise"
    filter      = "httpRequest.userAgent:\"GoogleHC\""
  }
}

# Grant the Sink's unique writer identity permission on the BigQuery dataset
resource "google_bigquery_dataset_iam_member" "sink_bq_writer" {
  project    = var.project_id
  dataset_id = google_bigquery_dataset.ops_logs.dataset_id
  role       = "roles/bigquery.dataEditor"
  member     = google_logging_project_sink.bq_sink.writer_identity
}

# 4. Cost Control: Project-level Exclusion on _Default bucket
resource "google_logging_project_exclusion" "drop_noisy_debug" {
  project     = var.project_id
  name        = "drop-90pct-debug-and-healthchecks"
  description = "Drop health checks and sample 90% of DEBUG logs before billing"
  filter      = "httpRequest.userAgent:\"GoogleHC\" OR (severity=\"DEBUG\" AND NOT sample(insertId, 0.1))"
}

# 5. Organization-Level Aggregated Sink to Centralized Cloud Storage Archive
resource "google_logging_organization_sink" "org_audit_gcs" {
  name             = "org-audit-cold-archive"
  org_id           = var.organization_id
  destination      = "storage.googleapis.com/${var.audit_gcs_bucket_name}"
  filter           = "logName:\"cloudaudit.googleapis.com\""
  include_children = true
}

resource "google_storage_bucket_iam_member" "org_sink_gcs_writer" {
  bucket = var.audit_gcs_bucket_name
  role   = "roles/storage.objectCreator"
  member = google_logging_organization_sink.org_audit_gcs.writer_identity
}
```

---

## Key Operational Best Practices

- **Always set `unique_writer_identity = true`** on project sinks so each sink gets an isolated least-privilege service account instead of the legacy shared `cloud-logs@system.gserviceaccount.com`.
- **Always enable `use_partitioned_tables = true`** on BigQuery sinks; otherwise Cloud Logging generates daily sharded tables (`table_YYYYMMDD`) that are slower to query and harder to govern with TTLs.
- **Verify Retention Before Locking**: Locking a Log Bucket (`locked = true`) prevents anyone—even Organization Admins—from shortening retention or deleting the bucket until the retention period expires.
- **Avoid Double Billing**: When exporting VPC Flow Logs or verbose load balancer logs straight to GCS or BigQuery via a Sink, add a matching Exclusion Filter on `_Default` so you bypass Cloud Logging's `$0.50/GiB` ingestion charge.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Cloud Operations Suite Architecture Monitoring Logging Trace](./01-Cloud-Operations-Suite-Architecture-Monitoring-Logging-Trace.md) | [Index](../../../README.md) | [03 - Cloud Monitoring Metrics Alerting Policies and Notification Channels →](./03-Cloud-Monitoring-Metrics-Alerting-Policies-and-Notification-Channels.md) |
