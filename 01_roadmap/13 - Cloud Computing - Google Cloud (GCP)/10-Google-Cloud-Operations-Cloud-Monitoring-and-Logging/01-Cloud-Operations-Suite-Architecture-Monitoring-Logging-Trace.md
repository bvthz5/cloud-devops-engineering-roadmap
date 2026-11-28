# Cloud Operations Suite Architecture: Monitoring, Logging & Trace

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production & Deep-Dive  
> **Rebrand Note**: Formerly *Stackdriver* and *Google Cloud Operations Suite*, now officially branded as **Google Cloud Observability**.

---

## Executive Summary

**Google Cloud Observability** is Google Cloud's integrated, multi-pillar telemetry platform built to ingest, store, correlate, analyze, and alert on operational data across Google Cloud, hybrid data centers, and multi-cloud estates. Rather than treating logs, metrics, traces, profiles, and errors as disconnected silos, Cloud Observability links all five telemetry signals through shared **monitored resource labels**, **W3C trace context (`traceparent`)**, and **Google Cloud IAM boundaries**.

Understanding how telemetry flows from Compute Engine, GKE, Cloud Run, and hybrid environments into Cloud Logging, Cloud Monitoring, Google Cloud Managed Service for Prometheus (GMP), Cloud Trace, Cloud Profiler, and Error Reporting is foundational for designing reliable, cost-efficient, and audit-compliant GCP production platforms.

---

## Unified Observability Architecture

```text
+======================================================================================+
|                           TELEMETRY PRODUCERS (WORKLOADS)                            |
+======================================================================================+
|  Compute Engine (GCE)    |  GKE (Autopilot / Std)     |  Cloud Run / Functions       |
|  - Ops Agent             |  - Managed System Collector|  - Structured JSON stdout    |
|    (Fluent Bit + OTel)   |  - Managed Prometheus (GMP)|  - Managed Request Metrics   |
|  - OTel App SDKs         |  - Workload Telemetry API  |  - Automatic Trace Sampling  |
+--------------------------+----------------------------+------------------------------+
|  Hybrid / On-Prem / Multi-Cloud (AWS, Azure, Bare Metal)                             |
|  - BindPlane OP (OTel) / Self-managed OpenTelemetry Collector (OTLP/gRPC -> 443)     |
+======================================================================================+
                     |                    |                        |
                     v                    v                        v
+======================================================================================+
|                        GOOGLE CLOUD OBSERVABILITY INGESTION                          |
+======================================================================================+
|  [Cloud Logging API]          [Cloud Monitoring & GMP]      [APM & Diagnostics]      |
|   Log Router Pipeline          Time-Series Ingestion         - Cloud Trace (Spans)   |
|    |-- Exclusions              - Metrics Scope (<=375 proj)  - Cloud Profiler        |
|    |-- Log Buckets             - PromQL / Filter Engine        (Continuous CPU/Heap) |
|    |    (_Required, _Default,  - Alerting Policies & SLOs    - Error Reporting       |
|    |     Custom, Analytics)    - Uptime Checks                 (Grouped Exceptions)  |
|    +-- Log Sinks (BQ/GCS/PS)   - Dashboards & Incidents                              |
+======================================================================================+
                     |                    |                        |
                     v                    v                        v
+======================================================================================+
|                    CONSUMPTION, CORRELATION & COMPLIANCE LAYER                       |
|  Log Explorer | Log Analytics (SQL/Dremel) | BigQuery | SIEM (Splunk/Chronicle)      |
|  PagerDuty / Slack / Opsgenie / Pub/Sub Incident Remediation                         |
+======================================================================================+
```

---

## The Seven Core Pillars of Google Cloud Observability

### 1. Cloud Logging
Fully managed, petabyte-scale log ingestion, routing, storage, and real-time search service. All ingested logs pass through the **Log Router**, which evaluates inclusion and exclusion filters before routing entries to **Log Buckets** (including Log Analytics-enabled SQL buckets) or external **Log Sinks** (BigQuery, Cloud Storage, Pub/Sub, or another GCP project).

### 2. Cloud Monitoring
Time-series database and alerting engine that collects infrastructure metrics, service-level indicators (SLIs), uptime probes, and custom application metrics. Enterprise environments unify monitoring across projects using a **Metrics Scope** (one scoping project observing up to **375 monitored projects**).

### 3. Google Cloud Managed Service for Prometheus (GMP)
Fully managed, globally scalable Prometheus backend built directly on top of Cloud Monitoring's Monarch time-series storage engine. GMP eliminates the operational toil of managing Thanos, Cortex, or self-hosted Prometheus shards while allowing teams to keep native **PromQL**, `PodMonitoring` / `ClusterPodMonitoring` CRDs, Prometheus alert rules, and Grafana dashboards.

### 4. Cloud Trace
Distributed tracing system that captures latency data (spans and trace trees) across microservices, Cloud Load Balancing, Cloud Run, App Engine, and GKE. Supports **OpenTelemetry (OTel)** SDKs and the W3C `traceparent` propagation standard to visualize p50/p95/p99 latency distributions and pinpoint downstream RPC or database bottlenecks.

### 5. Cloud Profiler
Low-overhead, statistical **continuous profiler** designed to run safely 24/7 in production (`<0.5%` CPU overhead, `~1%` heap overhead). Captures CPU time, wall-clock time, heap memory, allocated heap, threads, and mutex contention as interactive flame graphs for **Go, Java, Python, Node.js, and C++** workloads.

### 6. Error Reporting
Real-time exception aggregator that scans Cloud Logging entries (or accepts direct API payloads) for stack traces and `ReportedErrorEvent` records, deduplicates recurring failures into unique error groups, tracks regression across release versions, and triggers instant notifications on new error signatures.

### 7. Cloud Audit Logs
Immutable security and compliance audit trail answering *"Who did what, where, and when?"* across every GCP API call:

| Audit Log Type | Default State | Can Disable? | Storage Bucket | Retention | Cost | Typical Contents |
| :--- | :---: | :---: | :--- | :--- | :--- | :--- |
| **Admin Activity** | Always ON | No | `_Required` | 400 days | Free | IAM policy changes, VM create/delete, KMS key edits, bucket creation |
| **System Event** | Always ON | No | `_Required` | 400 days | Free | GCE live migration, automatic host maintenance, GKE master upgrades |
| **Data Access** (`ADMIN_READ`, `DATA_READ`, `DATA_WRITE`) | **OFF** (except BigQuery) | Yes | `_Default` | 30 days (configurable) | Billed | Reading GCS objects, querying Cloud SQL/Spanner rows, reading Secret Manager secrets |
| **Policy Denied** | ON | Excludable via filter | `_Default` | 30 days (configurable) | Billed | VPC Service Controls perimeter violations, IAM Deny Policy rejections |
| **Access Transparency** | Opt-in (Enterprise) | Yes | `_Required` | 400 days | Free ingestion | Actions taken by Google Support/Engineering personnel accessing customer content |

---

## How Telemetry Flows by Compute Platform

### Compute Engine (GCE)
- **Out of the box**: Hypervisor-level metrics only (`cpu/utilization`, disk I/O, network bytes) and Serial Console / Audit logs. **No RAM utilization, disk free space, or application logs** are collected by default.
- **With Ops Agent** (recommended): A single unified agent running **Fluent Bit** (for logs) + **OpenTelemetry Collector** (for host metrics, third-party receivers like Nginx/PostgreSQL/Redis, Prometheus scraping, and OTLP receivers). Sends telemetry via HTTPS over Google Private Access or Cloud NAT using the VM Service Account.

### Google Kubernetes Engine (GKE)
- **System & Workload Logging/Monitoring**: Enabled by default via managed DaemonSets (`fluentbit-gke`, `gke-metrics-agent`) controlled by `--logging=SYSTEM,WORKLOAD` and `--monitoring=SYSTEM,STORAGE,POD,DEPLOYMENT,STATEFULSET,DAEMONSET,HPA,CADVISOR,KUBELET`.
- **Managed Prometheus (GMP)**: Enabled by default on GKE Autopilot and via `--enable-managed-prometheus` on GKE Standard. Scrapes `PodMonitoring` resources and writes directly to Cloud Monitoring.
- **Control Plane Logs**: Enable `API_SERVER`, `SCHEDULER`, and `CONTROLLER_MANAGER` for production security and scheduling forensics.

### Cloud Run & Cloud Functions (2nd Gen)
- **Zero-agent telemetry**: Anything written to `stdout` or `stderr` is captured automatically by Cloud Logging.
- **Structured JSON Logging**: Emitting single-line JSON with `severity`, `message`, `httpRequest`, and `logging.googleapis.com/trace` enables automatic severity parsing, Error Reporting grouping, and Trace-to-Log correlation without installing any SDK.
- **Built-in Metrics**: Request count, container CPU/memory utilization, billable instance time, startup latency, and concurrency are emitted automatically under `run.googleapis.com/*`.

### Hybrid, On-Premises & Multi-Cloud (AWS/Azure)
- **OpenTelemetry Collector + OTLP**: Deploy standard OpenTelemetry Collectors with the `googlecloud` exporter (or direct OTLP endpoint `telemetry.googleapis.com`) authenticating via **Workload Identity Federation** (AWS IAM / Azure AD / OIDC) — eliminating static JSON service account keys.
- **BindPlane OP**: Google's recommended enterprise fleet manager for orchestrating OpenTelemetry Collector configurations across thousands of hybrid Linux/Windows hosts.

---

## Pricing, Retention, Free Tiers & SLA Comparison

| Service | Free Tier Allotment | Paid Pricing (Indicative) | Default Retention | Max Retention | SLA |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Cloud Logging** | **50 GiB / project / month**; `_Required` audit logs always free | `$0.50 / GiB` ingested; `$0.01 / GiB / mo` storage beyond 30 days | `_Required`: 400d<br>`_Default`: 30d | 3,650 days (10 yrs) | 99.9% |
| **Log Analytics (SQL)** | Included with Log Bucket ingestion | **$0 extra** for queries inside Log Analytics UI or upgraded bucket storage | Matches bucket | 3,650 days | 99.9% |
| **Cloud Monitoring (GCP Metrics)** | All GCP platform metrics (`compute.*`, `run.*`, `gke.*`) free | **$0** | 6 weeks – 24 months | 24 months | 99.9% |
| **Cloud Monitoring (Custom / Ops Agent)** | **150 MiB / billing account / month** | Tiered: `$0.2580 / MiB` (0–100k MiB) down to `$0.0610 / MiB` | 24 months | 24 months | 99.9% |
| **Managed Prometheus (GMP)** | Metric queries & dashboards free (ingestion billed per sample) | Tiered per million samples (e.g., `$0.06` / 1M samples at scale) | 24 months | 24 months | 99.9% |
| **Cloud Trace** | **2.5M spans / billing account / month** | `$0.20 / million spans` ingested | 30 days | 30 days | 99.9% |
| **Cloud Profiler** | **Completely Free** | `$0` (minimal workload CPU/RAM footprint) | 30 days | 30 days | Best effort / GA |
| **Error Reporting** | **Completely Free** | `$0` (underlying Cloud Logging ingestion applies) | 30 days | 30 days | 99.9% |

> **Cost Engineering Rule**: Logs excluded via **Exclusion Filters** at the Log Router before entering a bucket incur **$0 ingestion and $0 storage fees**. Always filter noisy health checks and debug logs at the router rather than letting them hit `_Default`.

---

## Console UI Walkthrough: First-Time Project Setup

1. Open **Google Cloud Console** -> navigate to **Observability** (left navigation menu under *Operations*).
2. **Monitoring -> Settings -> Metric Scope**: Verify the project is either standalone or added as a monitored project under your centralized *Monitoring Scoping Project*.
3. **Logging -> Log Storage**: Inspect `_Required` (400-day retention, locked) and `_Default` (30-day retention). Click **Upgrade** on `_Default` to enable **Log Analytics** (SQL querying at zero extra cost).
4. **IAM & Admin -> Audit Logs**: Search for sensitive services (e.g., *Cloud Storage*, *Cloud KMS*, *Secret Manager*, *Cloud SQL*) and selectively enable **Data Read** / **Data Write** audit logs where required by compliance (SOC 2, PCI-DSS, HIPAA).
5. **Monitoring -> Dashboards -> Sample Library**: Deploy pre-built dashboards for GKE, Cloud Run, Cloud SQL, and Load Balancing in one click.

---

## `gcloud` CLI Setup & API Enablement

```bash
export PROJECT_ID="prod-platform-obs-01"
gcloud config set project "${PROJECT_ID}"

# 1. Enable all core Google Cloud Observability APIs
gcloud services enable \
  logging.googleapis.com \
  monitoring.googleapis.com \
  cloudtrace.googleapis.com \
  cloudprofiler.googleapis.com \
  clouderrorreporting.googleapis.com \
  opsconfigmonitoring.googleapis.com \
  osconfig.googleapis.com

# 2. Verify existing Log Buckets and retention policies
gcloud logging buckets list --location=global

# 3. Inspect active Log Router Sinks
gcloud logging sinks list

# 4. Check current IAM Audit Log configuration for Data Access logs
gcloud projects get-iam-policy "${PROJECT_ID}" \
  --format="yaml(auditConfigs)"

# 5. Grant a workload Service Account least-privilege telemetry writer roles
SA_EMAIL="app-backend-sa@${PROJECT_ID}.iam.gserviceaccount.com"
for ROLE in \
  roles/logging.logWriter \
  roles/monitoring.metricWriter \
  roles/cloudtrace.agent \
  roles/cloudprofiler.agent; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="${ROLE}"
done
```

---

## Terraform: Observability Foundation & Audit Logging

```hcl
terraform {
  required_version = ">= 1.6"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 5.40"
    }
  }
}

variable "project_id" {
  type = string
}

locals {
  observability_apis = toset([
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "cloudtrace.googleapis.com",
    "cloudprofiler.googleapis.com",
    "clouderrorreporting.googleapis.com",
    "opsconfigmonitoring.googleapis.com",
    "osconfig.googleapis.com",
  ])
}

resource "google_project_service" "observability" {
  for_each           = local.observability_apis
  project            = var.project_id
  service            = each.value
  disable_on_destroy = false
}

# Enable Data Access Audit Logs for Secret Manager and Cloud KMS
resource "google_project_iam_audit_config" "sensitive_data_access" {
  for_each = toset([
    "secretmanager.googleapis.com",
    "cloudkms.googleapis.com",
  ])
  project = var.project_id
  service = each.value

  audit_log_config {
    log_type = "ADMIN_READ"
  }
  audit_log_config {
    log_type = "DATA_READ"
  }
  audit_log_config {
    log_type = "DATA_WRITE"
    # Optional: exclude high-volume trusted automation SA if approved by SecOps
    exempted_members = []
  }
}

# Workload Service Account with least-privilege Observability writer roles
resource "google_service_account" "workload_telemetry" {
  project      = var.project_id
  account_id   = "workload-telemetry-sa"
  display_name = "Workload Observability Writer SA"
}

resource "google_project_iam_member" "telemetry_writers" {
  for_each = toset([
    "roles/logging.logWriter",
    "roles/monitoring.metricWriter",
    "roles/cloudtrace.agent",
    "roles/cloudprofiler.agent",
  ])
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.workload_telemetry.email}"
}
```

---

## Key Architectural Takeaways

1. **Correlate, Don't Silo**: Always emit structured JSON logs containing `logging.googleapis.com/trace` so engineers can jump from a slow p99 Cloud Trace span directly to the exact error logs emitted during that request.
2. **Audit Logs Are Split Across Two Buckets**: Admin Activity and System Event logs are free and immutable for 400 days in `_Required`. Data Access logs are OFF by default (except BigQuery) and billed into `_Default` when enabled.
3. **Standardize on OpenTelemetry & PromQL**: Avoid legacy Stackdriver agents, proprietary telemetry SDKs, and deprecated MQL queries in greenfield designs. Use the **Ops Agent**, **OpenTelemetry SDKs**, **GMP**, and **PromQL**.
4. **Centralize Early**: Plan your **Monitoring Metrics Scope** (hub scoping project) and **Organization/Folder-level Aggregated Log Sinks** before scaling past 10 GCP projects.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (09-Google-Cloud-Build-and-Artifact-Registry)](../09-Google-Cloud-Build-and-Artifact-Registry/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Cloud Logging Log Router Log Sinks and BigQuery Storage Exports →](./02-Cloud-Logging-Log-Router-Log-Sinks-and-BigQuery-Storage-Exports.md) |
