# Telemetry Ops Agent Installation and Custom Metrics

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

By default, Compute Engine (GCE) only reports hypervisor-level telemetry (CPU utilization, network throughput, and disk IOPS). It has **zero visibility into guest OS RAM utilization, disk free space, swap usage, process-level metrics, systemd journal logs, or application log files**. The **Google Cloud Ops Agent** bridges this gap by combining high-throughput log shipping (**Fluent Bit**) and modern metric/OTLP collection (**OpenTelemetry Collector**) inside a single unified daemon—completely replacing the deprecated legacy Monitoring (`stackdriver-agent`) and Logging (`google-fluentd`) agents.

Alongside Ops Agent telemetry, production workloads emit domain-specific **Custom Metrics** (`custom.googleapis.com/*` and `workload.googleapis.com/*`) and **Log-Based Metrics** to quantify business KPIs (checkout latency, queue depth, payment declines) without requiring dedicated Prometheus infrastructure on VMs.

---

## Ops Agent Unified Architecture

```text
+======================================================================================+
|                           COMPUTE ENGINE VM (Linux / Windows)                        |
|                                                                                      |
|  Config File: /etc/google-cloud-ops-agent/config.yaml                                |
|               (Windows: C:\Program Files\Google\Cloud Operations\Ops Agent\...)      |
|                                                                                      |
|  +--------------------------------------+  +--------------------------------------+  |
|  |         LOGGING SUB-AGENT            |  |         METRICS SUB-AGENT            |  |
|  |            (Fluent Bit)              |  |      (OpenTelemetry Collector)       |  |
|  |                                      |  |                                      |  |
|  |  Receivers:                          |  |  Receivers:                          |  |
|  |   - files (/var/log/app/*.log)       |  |   - hostmetrics (CPU/RAM/Disk/Swap)  |  |
|  |   - systemd_journald / syslog        |  |   - nginx, postgresql, redis, kafka  |  |
|  |   - nginx_access, postgresql, iis    |  |   - prometheus (scrape localhost)    |  |
|  |                                      |  |   - otlp (gRPC :4317 / HTTP :4318)   |  |
|  |  Processors:                         |  |                                      |  |
|  |   - parse_json / parse_regex         |  |  Processors:                         |  |
|  |   - parse_multiline (stack traces)   |  |   - metrics_filter (exclude noisy)   |  |
|  |   - modify_fields (extract severity) |  |                                      |  |
|  +------------------+-------------------+  +------------------+-------------------+  |
+---------------------|-----------------------------------------|----------------------+
                      | HTTPS (TLS 1.3) via VM SA               | HTTPS (TLS 1.3) via VM SA
                      | Role: roles/logging.logWriter           | Role: roles/monitoring.metricWriter
                      v                                         v
             [Cloud Logging API]                     [Cloud Monitoring API]
       (jsonPayload / httpRequest logs)      (agent.googleapis.com/* & workload.*)
```

### Ops Agent vs Legacy Agents

| Feature | Google Cloud Ops Agent (Current) | Legacy Agents (`stackdriver-agent` + `google-fluentd`) |
| :--- | :--- | :--- |
| **Support Status** | **Actively Supported (Recommended)** | **Deprecated / End-of-Life** |
| **Underlying Engines** | Fluent Bit (C, ultra-low RAM) + OpenTelemetry Collector (Go) | `collectd` + Fluentd (Ruby, higher memory overhead) |
| **Configuration** | Single unified YAML (`/etc/google-cloud-ops-agent/config.yaml`) | Fragmented `.conf` files across two separate daemons |
| **Prometheus & OTLP** | Native `prometheus` scrape & `otlp` receiver built-in | Not supported |
| **Third-Party Apps** | 30+ built-in receivers (Nginx, Apache, PostgreSQL, MySQL, Redis, JVM, Kafka, MongoDB, IIS) | Minimal plugin support |
| **Fleet Rollout** | Native GCE VM Manager OS Policies (`gcloud compute instances ops-agent policies`) | Manual scripts / configuration management only |

---

## Prerequisites: IAM Roles, OAuth Scopes & Networking

Before installing the Ops Agent, ensure the GCE VM meets **all three prerequisites** (the #1 cause of silent telemetry failure):

1. **IAM Roles on the VM's Service Account**:
   - `roles/logging.logWriter` (required to push logs)
   - `roles/monitoring.metricWriter` (required to push metrics)
   - Optional: `roles/cloudtrace.agent` (if forwarding OTLP traces through the Ops Agent)
2. **VM OAuth Access Scopes**:
   - Best practice: Use a custom Service Account with the `cloud-platform` scope (`https://www.googleapis.com/auth/cloud-platform`) so IAM strictly governs permissions.
   - If using legacy granular scopes, ensure BOTH `logging.write` and `monitoring.write` are enabled (note: `monitoring.write` is sometimes omitted on older VM templates!).
3. **Network Egress**:
   - Outbound TCP `443` to `logging.googleapis.com` and `monitoring.googleapis.com`.
   - For VMs **without external IPs**, enable **Private Google Access (PGA)** on the VPC subnet (or route via Cloud NAT).

---

## Installation Methods (Single VM, Fleet Policies & IaC)

### Method 1: Fleet-Wide Automated Rollout via GCE Ops Agent Policies (Enterprise Recommended)
VM Manager automatically installs, upgrades, and enforces Ops Agent presence on all current and future VMs matching specific labels or OS families:

```bash
export PROJECT_ID="prod-compute-01"
export ZONE="us-central1-a"

# Enable OS Config API and project-wide VM Manager metadata
gcloud services enable osconfig.googleapis.com --project="${PROJECT_ID}"
gcloud compute project-info add-metadata \
  --project="${PROJECT_ID}" \
  --metadata=enable-osconfig=TRUE

# Create a zonal Ops Agent policy targeting VMs labeled env=prod
cat << 'EOF' > ops-agent-policy.yaml
agentsRule:
  packageState: installed
  version: latest
instanceFilter:
  inclusionLabels:
    - labels:
        env: prod
EOF

gcloud compute instances ops-agent policies create prod-ops-agent-policy \
  --project="${PROJECT_ID}" \
  --zone="${ZONE}" \
  --file=ops-agent-policy.yaml
```

### Method 2: Startup Script / Golden Packer Image Installation
```bash
# Linux (Debian, Ubuntu, RHEL, Rocky, SUSE)
curl -sSO https://dl.google.com/cloudagents/add-google-cloud-ops-agent-repo.sh
sudo bash add-google-cloud-ops-agent-repo.sh --also-install

# Verify running services (main service + fluent-bit + otel collector)
sudo systemctl status google-cloud-ops-agent*
```

---

## Deep Anatomy of `/etc/google-cloud-ops-agent/config.yaml`

The Ops Agent configuration is organized into `logging` and `metrics` sections, each containing `receivers`, `processors`, and `service.pipelines`:

```yaml
# /etc/google-cloud-ops-agent/config.yaml
logging:
  receivers:
    # 1. Tail structured JSON application logs
    checkout_app_logs:
      type: files
      include_paths:
        - /var/log/checkout/app.json.log
      exclude_paths:
        - /var/log/checkout/*.gz
      record_log_file_path: true

    # 2. Built-in Nginx access and error log receivers
    nginx_access:
      type: nginx_access
      include_paths:
        - /var/log/nginx/access.log
    nginx_error:
      type: nginx_error
      include_paths:
        - /var/log/nginx/error.log

    # 3. Built-in PostgreSQL logs
    postgresql_logs:
      type: postgresql
      include_paths:
        - /var/log/postgresql/postgresql-*.log

  processors:
    # Parse JSON payload and map app fields to native Cloud Logging severity & timestamp
    parse_app_json:
      type: parse_json
      time_key: timestamp
      time_format: "%Y-%m-%dT%H:%M:%S.%L%z"

    map_app_severity:
      type: modify_fields
      fields:
        severity:
          move_from: jsonPayload.level
          map_values:
            "debug": "DEBUG"
            "info": "INFO"
            "warn": "WARNING"
            "error": "ERROR"
            "fatal": "CRITICAL"
        # Scrub PII (e.g., authorization tokens) before logs ever leave the VM!
        jsonPayload.auth_token:
          omit_if: "true"

    # Parse custom regex log lines if legacy app doesn't emit JSON
    parse_legacy_regex:
      type: parse_regex
      regex: '^(?<time>\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}) \[(?<level>\w+)\] (?<msg>.*)$'
      time_key: time
      time_format: "%Y-%m-%d %H:%M:%S"

  service:
    pipelines:
      checkout_pipeline:
        receivers: [checkout_app_logs]
        processors: [parse_app_json, map_app_severity]
      infra_pipeline:
        receivers: [nginx_access, nginx_error, postgresql_logs]

metrics:
  receivers:
    # 1. Host OS metrics (RAM, disk space, CPU, swap, network, processes)
    hostmetrics:
      type: hostmetrics
      collection_interval: 60s

    # 2. Nginx stub_status receiver
    nginx_metrics:
      type: nginx
      stub_status_url: http://127.0.0.1:8080/nginx_status
      collection_interval: 60s

    # 3. PostgreSQL performance metrics
    postgresql_metrics:
      type: postgresql
      endpoint: 127.0.0.1:5432
      username: monitoring_readonly
      password: ${POSTGRES_MONITOR_PW}
      databases: [orders_db]
      collection_interval: 60s

    # 4. Local Prometheus /metrics scraper (sends to workload.googleapis.com/*)
    app_prometheus:
      type: prometheus
      config:
        scrape_configs:
          - job_name: "checkout-service"
            scrape_interval: 60s
            static_configs:
              - targets: ["127.0.0.1:9090"]

    # 5. OpenTelemetry OTLP receiver for custom app metrics pushed from SDKs
    app_otlp:
      type: otlp
      grpc_endpoint: 127.0.0.1:4317
      metrics_mode: googlecloudmonitoring

  processors:
    # Exclude noisy high-cardinality host metrics to cut Cloud Monitoring costs
    drop_noisy_metrics:
      type: exclude_metrics
      metrics_pattern:
        - agent.googleapis.com/processes/*

  service:
    pipelines:
      host_pipeline:
        receivers: [hostmetrics, nginx_metrics, postgresql_metrics]
        processors: [drop_noisy_metrics]
      custom_app_pipeline:
        receivers: [app_prometheus, app_otlp]
```

After updating `config.yaml`, always validate and reload:

```bash
sudo systemctl restart google-cloud-ops-agent
# Inspect agent self-diagnostics for YAML syntax or IAM permission errors
sudo journalctl -u google-cloud-ops-agent* -n 50 --no-pager
```

---

## Custom Metrics: `custom.googleapis.com/*` vs `workload.googleapis.com/*`

| Namespace | Ingestion Path | Pricing & Ecosystem | When to Use |
| :--- | :--- | :--- | :--- |
| **`workload.googleapis.com/*`** | **Ops Agent (`prometheus` / `otlp` receivers)** or **Managed Service for Prometheus (GMP)** | Billed per sample (modern, Prometheus-native, full PromQL support) | **Recommended** for all new apps using OpenTelemetry SDKs or `/metrics` Prometheus endpoints |
| **`custom.googleapis.com/*`** | **Cloud Monitoring API (`projects.timeSeries.create`)** directly via Google Cloud SDKs | Billed per MiB ingested (150 MiB/mo free per billing account) | Legacy integrations, lightweight Cloud Functions/scripts pushing occasional business gauges |
| **`logging.googleapis.com/user/*`** | **Log-Based Metrics** extracted inside Cloud Logging | Billed as chargeable custom metrics | Turning existing structured log events into counters or latency histograms without modifying app code! |

### Emitting Custom Metrics via OpenTelemetry (Python -> Local Ops Agent OTLP)

```python
import time
from opentelemetry import metrics
from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.metrics.export import PeriodicExportingMetricReader
from opentelemetry.sdk.resources import Resource

resource = Resource.create({"service.name": "checkout-api", "deployment.environment": "prod"})
reader = PeriodicExportingMetricReader(
    OTLPMetricExporter(endpoint="127.0.0.1:4317", insecure=True),
    export_interval_millis=60_000,
)
metrics.set_meter_provider(MeterProvider(resource=resource, metric_readers=[reader]))
meter = metrics.get_meter("checkout.business.metrics")

orders_counter = meter.create_counter(
    name="orders_processed_total",
    description="Total completed orders by payment provider",
    unit="1",
)
payment_latency = meter.create_histogram(
    name="payment_gateway_latency_ms",
    description="External payment gateway latency in milliseconds",
    unit="ms",
)

# Record low-cardinality labels ONLY (never user_id or order_id!)
orders_counter.add(1, {"provider": "stripe", "currency": "USD", "status": "approved"})
payment_latency.record(142.5, {"provider": "stripe"})
```

---

## Log-Based Metrics (Counter & Distribution)

**Log-Based Metrics** compute real-time time series directly from incoming Cloud Logging entries without deploying instrumentation code:

1. **Counter Metric**: Counts the number of log entries matching an LQL filter (e.g., every time `jsonPayload.event="PAYMENT_DECLINED"` or `protoPayload.methodName="SetIamPolicy"` occurs).
2. **Distribution (Histogram) Metric**: Extracts a numeric field (such as `jsonPayload.db_query_ms` or `httpRequest.latency`) using a `valueExtractor` and buckets it into an exponential histogram so you can chart **p50, p95, and p99 latency** in Cloud Monitoring and alert via PromQL.

---

## Console UI Walkthrough

1. **Verify Ops Agent Fleet Status**: Go to **Compute Engine -> VM Instances** -> enable the **Observability** column (or go to **Monitoring -> Dashboards -> VM Instances**) to see which VMs show a green checkmark for Ops Agent installation and version.
2. **Create a Log-Based Metric**: Open **Logging -> Log-based Metrics -> Create Metric** -> choose **Distribution**, name it `checkout_db_latency_ms`, paste filter `resource.type="gce_instance" AND jsonPayload.component="db_pool"`, set field name `jsonPayload.duration_ms`, and extract labels like `db_shard` (low cardinality!).
3. **Inspect Custom Metrics**: Navigate to **Monitoring -> Metrics Explorer**, search for `agent.googleapis.com/memory/percent_used` or `logging.googleapis.com/user/checkout_db_latency_ms`, and switch to **PromQL** view to build charts and alerts.

---

## Terraform: VM with Ops Agent, IAM & Log-Based Distribution Metric

```hcl
# 1. Dedicated GCE VM Service Account with exact Ops Agent permissions
resource "google_service_account" "app_vm_sa" {
  project      = var.project_id
  account_id   = "checkout-vm-sa"
  display_name = "Checkout GCE VM SA"
}

resource "google_project_iam_member" "ops_agent_roles" {
  for_each = toset([
    "roles/logging.logWriter",
    "roles/monitoring.metricWriter",
  ])
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.app_vm_sa.email}"
}

# 2. GCE Instance installing Ops Agent and writing custom config via startup-script
resource "google_compute_instance" "checkout_vm" {
  project      = var.project_id
  name         = "checkout-worker-01"
  machine_type = "e2-medium"
  zone         = "us-central1-a"

  labels = {
    env  = "prod"
    role = "checkout"
  }

  boot_disk {
    initialize_params {
      image = "debian-cloud/debian-12"
    }
  }

  network_interface {
    subnetwork = var.app_subnetwork_self_link
  }

  service_account {
    email  = google_service_account.app_vm_sa.email
    scopes = ["cloud-platform"]
  }

  metadata = {
    enable-osconfig = "TRUE"
    startup-script  = <<-EOT
      #!/bin/bash
      set -euo pipefail
      if ! systemctl is-active --quiet google-cloud-ops-agent; then
        curl -sSO https://dl.google.com/cloudagents/add-google-cloud-ops-agent-repo.sh
        bash add-google-cloud-ops-agent-repo.sh --also-install
      fi
    EOT
  }
}

# 3. Log-Based Distribution Metric extracting DB query latency from structured JSON logs
resource "google_logging_metric" "db_query_latency_dist" {
  project     = var.project_id
  name        = "checkout_db_query_latency_ms"
  description = "Distribution of PostgreSQL query durations extracted from Ops Agent logs"
  filter      = "resource.type=\"gce_instance\" AND jsonPayload.component=\"postgres_pool\" AND jsonPayload.duration_ms:*"

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "DISTRIBUTION"
    unit        = "ms"

    labels {
      key         = "query_type"
      value_type  = "STRING"
      description = "SQL operation class (SELECT, INSERT, UPDATE)"
    }
  }

  value_extractor = "EXTRACT(jsonPayload.duration_ms)"

  label_extractors = {
    "query_type" = "EXTRACT(jsonPayload.query_type)"
  }

  bucket_options {
    exponential_buckets {
      num_finite_buckets = 64
      growth_factor      = 1.4
      scale              = 1.0
    }
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Cloud Monitoring Metrics Alerting Policies and Notification Channels](./03-Cloud-Monitoring-Metrics-Alerting-Policies-and-Notification-Channels.md) | [Index](../../../README.md) | [05 - Cloud Trace Cloud Profiler and Error Reporting →](./05-Cloud-Trace-Cloud-Profiler-and-Error-Reporting.md) |
