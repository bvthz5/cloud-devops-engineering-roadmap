# Cloud Monitoring Metrics, Alerting Policies and Notification Channels

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

**Cloud Monitoring** is Google Cloud's globally distributed time-series telemetry and alerting platform, backed internally by Google's **Monarch** planetary-scale time-series engine. Effective SRE operations on GCP depend on understanding four pillars: the **Monitored Resource / Metric / Time-Series data model**, enterprise **Metrics Scopes** for multi-project hub-and-spoke observability, modern **PromQL-based Alerting Policies**, and **Multi-Window Multi-Burn-Rate (MWMBR) SLOs** that alert on user-facing pain rather than noisy CPU spikes.

---

## Cloud Monitoring Data Model

Every metric point stored in Cloud Monitoring is uniquely identified by combining three components into a **Time Series**:

```text
+======================================================================================+
|                                 TIME SERIES ANATOMY                                  |
+======================================================================================+
| 1. MONITORED RESOURCE (Where did the telemetry come from?)                           |
|    resource.type   = "gce_instance"                                                  |
|    resource.labels = { project_id: "prod-01", zone: "us-central1-a",                 |
|                        instance_id: "8941203948123" }                                |
+--------------------------------------------------------------------------------------+
| 2. METRIC DESCRIPTOR (What is being measured?)                                       |
|    metric.type     = "agent.googleapis.com/memory/percent_used"                      |
|    metric.labels   = { state: "used" }                                               |
|    metricKind      = GAUGE | DELTA | CUMULATIVE                                      |
|    valueType       = INT64 | DOUBLE | BOOL | DISTRIBUTION (histograms for p95/p99)   |
+--------------------------------------------------------------------------------------+
| 3. DATA POINTS (Timestamped measurements at sampling intervals)                      |
|    [(12:00:00Z, 71.4), (12:01:00Z, 73.2), (12:02:00Z, 78.9), ...]                    |
+======================================================================================+
```

### Cardinality Warning
Each unique combination of `(resource.labels × metric.labels)` creates a distinct **active time series**. Never place unbounded values like `user_id`, `request_id`, `email`, or raw URL paths with UUIDs inside a metric label—doing so triggers **cardinality explosion**, degrades query latency, inflates billing, and hits Cloud Monitoring's active time-series quota. Keep high-cardinality attributes in **Cloud Logging** and **Cloud Trace**, not in metric labels!

---

## Metrics Scopes: Enterprise Multi-Project Observability

In production, organizations run dozens or hundreds of GCP projects (prod, staging, payments, shared VPC, data). Instead of building separate dashboards and alert policies in every project, Cloud Monitoring uses a **Metrics Scope** hub-and-spoke topology:

```text
                 +------------------------------------------+
                 |     CENTRAL MONITORING SCOPING PROJECT   |
                 |     (prod-observability-hub)             |
                 |  - Unified PromQL Dashboards             |
                 |  - Cross-Project Alerting Policies       |
                 |  - Global Uptime Checks & SLOs           |
                 |  - PagerDuty / Slack Notification Chans  |
                 +---------------------+--------------------+
                                       |
          +----------------------------+----------------------------+
          |                            |                            |
          v                            v                            v
+-------------------+        +-------------------+        +-------------------+
| prod-payments-01  |        | prod-checkout-02  |        | prod-shared-vpc   |
| (Monitored Proj)  |        | (Monitored Proj)  |        | (Monitored Proj)  |
+-------------------+        +-------------------+        +-------------------+
             (1 Scoping Project monitors up to 375 Monitored Projects)
```

- **Best Practice**: Create a dedicated, empty **Scoping Project** (`prod-monitoring-hub`) with **no workloads** deployed inside it. Add workload projects as *Monitored Projects*.
- **Why Separate by Environment?** Keep one Scoping Project for `prod` and a separate Scoping Project for `non-prod` (`dev`/`staging`) so engineers have strict IAM boundaries and non-prod experiments never page the production on-call rotation.
- **Note**: A single Monitored Project can belong to multiple Scoping Projects simultaneously (e.g., an App Team Scoping Project and a Central Platform SRE Scoping Project).

---

## Query Languages: PromQL vs MQL vs Filter API

| Query Language | Status | Best Use Case | Example Query |
| :--- | :---: | :--- | :--- |
| **PromQL** | **Recommended Standard** | Dashboards, Alerting Policies, GMP metrics, Cross-metric ratios & percentiles | `sum by (service_name) (rate(run_googleapis_com:request_count{response_code_class="5xx"}[5m])) / sum by (service_name) (rate(run_googleapis_com:request_count[5m]))` |
| **Monitoring Filter API** | Supported (Basic) | Simple single-metric threshold alerts & Terraform threshold conditions | `metric.type="compute.googleapis.com/instance/cpu/utilization" AND resource.type="gce_instance"` |
| **MQL (Monitoring Query Language)** | **Deprecated (Legacy)** | Existing legacy dashboards/alerts only — migrate to PromQL | `fetch gce_instance :: compute.googleapis.com/instance/cpu/utilization \| align mean(1m)` |

> **PromQL Mapping Tip**: Standard GCP metric names like `run.googleapis.com/request_count` translate to PromQL by replacing dots and the first slash with underscores and a colon: `run_googleapis_com:request_count` (or using quoted UTF-8 metric syntax `{"run.googleapis.com/request_count"}`).

---

## Alerting Policies Deep Dive

An Alerting Policy combines **Conditions**, **Evaluation Windows**, **Alert Strategy**, **Documentation (Runbooks)**, and **Notification Channels**.

### Condition Types
1. **Metric Threshold**: Fires when an aligned time series violates a threshold (`> 0.85`, `< 1`) for a sustained `duration` (e.g., `300s`). Prevents paging on transient 10-second spikes.
2. **Metric Absence**: Fires when a critical heartbeat metric stops reporting for a specified duration (e.g., Ops Agent dead, CronJob failed to run). *Caution*: Avoid using Metric Absence on low-traffic microservices that naturally emit zero points during quiet hours.
3. **PromQL Condition**: Supports full PromQL expressions—essential for **ratio alerts** (5xx error rate = `5xx / total`), **quantile calculations** (`histogram_quantile(0.99, ...)`), and **multi-metric joins**.
4. **Log-Based Alerting**: Fires directly when a Cloud Logging LQL filter matches an entry (ideal for rare security events like `protoPayload.methodName="SetIamPolicy"` or Cloud KMS key destruction). Requires setting `notificationRateLimit` (e.g., max 1 alert per 5 minutes) to prevent alert storms.
5. **Forecast Condition**: Predicts when a monotonically trending metric (like persistent disk usage) will exhaust capacity within a forecast horizon (e.g., disk projected to hit 95% within 24 hours).

### Critical Alerting Controls
- **`autoClose`**: Automatically closes stale incidents if metric data stops arriving (e.g., an ephemeral GKE pod or autoscaled GCE VM terminates while firing an alert). Set `autoClose: 1800s` (30m) for ephemeral compute!
- **`notificationPrompts`**: Control whether alerts notify on `OPENED` only or both `OPENED` and `CLOSED`.
- **Snoozes**: Programmatically mute specific alert policies during planned maintenance windows without disabling the policy permanently.

---

## Service Level Objectives (SLOs) & Error Budget Burn-Rate Alerting

Google SRE methodology shifts alerting from symptomless infrastructure metrics (*"CPU > 80%"*) to **user-impacting SLIs and SLOs**.

### Request-Based vs Windows-Based SLIs
- **Request-Based SLI**: $\text{Good Requests} / \text{Total Valid Requests}$ (e.g., 99.9% of HTTP requests return non-5xx status over a rolling 28-day window). Best for high-volume APIs and Load Balancers.
- **Windows-Based SLI**: $\text{Good Time Windows} / \text{Total Time Windows}$ (e.g., 99.5% of 5-minute windows have p95 latency `< 300ms`). Best for batch pipelines, streaming jobs, or low-QPS services.

### Multi-Window, Multi-Burn-Rate (MWMBR) Alerting
For a **99.9% SLO over 30 days**, your total **Error Budget** is `0.1%` (43.2 minutes of 100% outage). A **Burn Rate of 1x** means you will exhaust 100% of your monthly error budget in exactly 30 days.

| Alert Severity | Long Window | Short Window | Burn Rate | Error Budget Consumed | Action |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Page (Critical — Fast Burn)** | 1 hour | 5 minutes | **14.4x** | 2% of 30d budget in 1h | Immediate PagerDuty page |
| **Page (High — Medium Burn)** | 6 hours | 30 minutes | **6x** | 5% of 30d budget in 6h | High-priority PagerDuty page |
| **Ticket (Low — Slow Burn)** | 24 hours | 2 hours | **1x – 3x** | 3–10% of 30d budget in 24h | Slack / Jira ticket (business hours) |

Why require **both** a Long Window AND a Short Window? The long window ensures the outage is significant enough to burn meaningful budget; the short window guarantees the issue is **still actively occurring** right now (so alerts auto-resolve within 5 minutes once a rollback succeeds instead of staying stuck open for an hour).

---

## Uptime Checks & Notification Channels

### Public vs Private Uptime Checks
- **Public Uptime Checks**: Probe public HTTPS/TCP endpoints from multiple global Google Cloud regions (USA, Europe, Asia-Pacific, South America) every 1, 5, 10, or 15 minutes. Supports TLS certificate expiry checks, custom headers, bearer tokens, and regex response body assertions.
- **Private Uptime Checks**: Probe **internal RFC 1918 endpoints** (Internal Load Balancers, GKE Internal Services, GCE VMs) inside your VPC using **Service Directory** and **Private Service Connect / Serverless VPC Access** without exposing the service to the public internet.

### Notification Channels
- **PagerDuty / Opsgenie**: Native integration for SEV-1/SEV-2 on-call paging.
- **Slack / Microsoft Teams**: Channel alerts for SEV-3 warnings and deployment notifications.
- **Pub/Sub**: Event-driven automated remediation (e.g., Cloud Function automatically scales a pool, captures a heap dump, or files a Jira incident ticket).
- **Webhook / Email / SMS**: Custom HTTP callbacks (with Basic Auth), team mailing lists, and emergency SMS backup.

---

## Console UI Walkthrough

1. **Configure a Metrics Scope**: Go to **Monitoring -> Settings -> Metric Scope -> Add Projects** -> select your workload projects to aggregate them into your central hub project.
2. **Create a PromQL Alert Policy**: Go to **Monitoring -> Alerting -> Create Policy** -> toggle **PromQL** mode -> paste your ratio query -> set **Rolling Duration** to `5m` -> attach **Notification Channels** -> add Markdown **Documentation** with links to runbooks and Logs Explorer.
3. **Define an SLO**: Go to **Monitoring -> Services** -> select your Cloud Run / GKE / App Engine / Custom Service -> click **Create SLO** -> choose **Availability (Request-Based)** -> set `99.9%` over a `28-day rolling` period -> click **Create Alert Policy** directly from the SLO card to auto-generate Fast-Burn and Slow-Burn alerts.

---

## `gcloud` CLI Management

```bash
export HUB_PROJECT="prod-observability-hub"
gcloud config set project "${HUB_PROJECT}"

# 1. List Notification Channels
gcloud beta monitoring channels list --format="table(name, displayName, type, enabled)"

# 2. List Active Alerting Policies
gcloud monitoring policies list --format="table(name, displayName, enabled, combiner)"

# 3. Create a Planned Maintenance Snooze for an Alert Policy (2-hour window)
gcloud monitoring snoozes create \
  --display-name="DB-Maintenance-Window" \
  --criteria-policies="projects/${HUB_PROJECT}/alertPolicies/1234567890" \
  --start-time="2026-12-01T02:00:00Z" \
  --end-time="2026-12-01T04:00:00Z"

# 4. List Uptime Checks
gcloud monitoring uptime list-configs --format="table(name, displayName, period)"

# 5. Query a live PromQL expression via Cloud Monitoring Prometheus HTTP API
TOKEN=$(gcloud auth print-access-token)
curl -sG -H "Authorization: Bearer ${TOKEN}" \
  "https://monitoring.googleapis.com/v1/projects/${HUB_PROJECT}/location/global/prometheus/api/v1/query" \
  --data-urlencode 'query=up' | head -c 500
```

---

## Terraform: Notification Channel, PromQL Alert, SLO & Uptime Check

```hcl
# 1. Notification Channel (Slack / Email / Pub/Sub)
resource "google_monitoring_notification_channel" "sre_email" {
  project      = var.hub_project_id
  display_name = "SRE On-Call Distribution List"
  type         = "email"
  labels = {
    email_address = "sre-oncall@example.com"
  }
}

resource "google_monitoring_notification_channel" "auto_remediation_pubsub" {
  project      = var.hub_project_id
  display_name = "Incident Auto-Remediation Pub/Sub"
  type         = "pubsub"
  labels = {
    topic = "projects/${var.hub_project_id}/topics/monitoring-alerts"
  }
}

# 2. PromQL Alerting Policy: Cloud Run 5xx Error Ratio > 2% for 5 minutes
resource "google_monitoring_alert_policy" "cloud_run_5xx_ratio" {
  project      = var.hub_project_id
  display_name = "[SEV-1] Cloud Run 5xx Error Rate > 2%"
  combiner     = "OR"
  severity     = "CRITICAL"

  conditions {
    display_name = "5xx error ratio exceeds 2% over 5m"
    condition_prometheus_query_language {
      query = <<-EOT
        (
          sum by (project_id, service_name) (
            rate(run_googleapis_com:request_count{response_code_class="5xx"}[5m])
          )
          /
          sum by (project_id, service_name) (
            rate(run_googleapis_com:request_count[5m])
          )
        ) > 0.02
      EOT
      duration            = "300s"
      evaluation_interval = "60s"
    }
  }

  alert_strategy {
    auto_close = "1800s"
  }

  documentation {
    mime_type = "text/markdown"
    content   = "## Runbook\n1. Open **Logs Explorer** filtered by `resource.type=\"cloud_run_revision\" AND httpRequest.status>=500`.\n2. Check recent Cloud Run revision rollouts and roll back traffic if correlated."
  }

  notification_channels = [
    google_monitoring_notification_channel.sre_email.id,
    google_monitoring_notification_channel.auto_remediation_pubsub.id,
  ]
}

# 3. Custom Service + 99.9% Request-Based Availability SLO
resource "google_monitoring_custom_service" "checkout_service" {
  project      = var.hub_project_id
  service_id   = "checkout-api-prod"
  display_name = "Checkout API (Production)"
}

resource "google_monitoring_slo" "checkout_availability_slo" {
  project             = var.hub_project_id
  service             = google_monitoring_custom_service.checkout_service.service_id
  slo_id              = "checkout-99-9-availability"
  display_name        = "99.9% Availability (28-day rolling)"
  goal                = 0.999
  rolling_period_days = 28

  request_based_sli {
    good_total_ratio {
      good_service_filter  = "metric.type=\"run.googleapis.com/request_count\" resource.type=\"cloud_run_revision\" resource.label.\"service_name\"=\"checkout-api\" metric.label.\"response_code_class\"!=\"5xx\""
      total_service_filter = "metric.type=\"run.googleapis.com/request_count\" resource.type=\"cloud_run_revision\" resource.label.\"service_name\"=\"checkout-api\""
    }
  }
}

# 4. HTTPS Public Uptime Check with Content Assertion
resource "google_monitoring_uptime_check_config" "checkout_https_probe" {
  project      = var.hub_project_id
  display_name = "Checkout API Global HTTPS Health"
  timeout      = "10s"
  period       = "60s"

  http_check {
    path         = "/healthz"
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.hub_project_id
      host       = "api.checkout.example.com"
    }
  }

  content_matchers {
    content = "\"status\":\"ok\""
    matcher = "CONTAINS_STRING"
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Cloud Logging Log Router Log Sinks and BigQuery Storage Exports](./02-Cloud-Logging-Log-Router-Log-Sinks-and-BigQuery-Storage-Exports.md) | [Index](../../../README.md) | [04 - Telemetry Ops Agent Installation and Custom Metrics →](./04-Telemetry-Ops-Agent-Installation-and-Custom-Metrics.md) |
