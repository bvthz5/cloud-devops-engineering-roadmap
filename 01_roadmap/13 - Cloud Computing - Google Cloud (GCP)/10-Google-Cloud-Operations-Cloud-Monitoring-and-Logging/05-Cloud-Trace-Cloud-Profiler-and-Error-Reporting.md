# Cloud Trace, Cloud Profiler and Error Reporting

> **Module**: Google Cloud Operations (Cloud Monitoring & Logging)  
> **Level**: Production & Deep-Dive  

---

## Executive Summary

Metrics tell you **that** checkout p99 latency just jumped from 180ms to 2.4s. Logs tell you **what** individual services printed. To answer **where** across 12 microservices the 2.2 seconds were spent, **which exact function and line of code** burned CPU or allocated 4 GB of heap, and **which exception signature** broke after the latest release, Google Cloud Observability provides three specialized Application Performance Management (APM) tools: **Cloud Trace**, **Cloud Profiler**, and **Error Reporting**.

---

## APM Correlation Architecture

```text
  [Client] ---> (W3C Header: traceparent: 00-<trace_id>-<span_id>-01)
                     |
                     v
       +---------------------------+
       | Cloud Load Balancer (L7)  |---> Emits root span (sampled)
       +-------------+-------------+
                     | propagates traceparent
                     v
       +---------------------------+     Trace Spans (OTel)    +------------------+
       | Cloud Run: api-gateway    |-------------------------->|   Cloud Trace    |
       |  - OTel Tracing SDK       |                           | (Waterfall/p99)  |
       |  - Structured JSON Logs   |---+                       +--------+---------+
       +-------------+-------------+   |                                |
                     | gRPC +          | logging.googleapis.com/trace   | 1-click jump
                     | traceparent     v                                v
                     v         +------------------+            +------------------+
       +--------------------+  |  Cloud Logging   |----------->| Error Reporting  |
       | GKE: payment-svc   |  | (Correlated Logs)| stacktrace | (Grouped Issues) |
       |  - OTel SDK        |  +------------------+            +------------------+
       |  - Cloud Profiler  |
       |    Agent (<0.5%CPU)|--------------------------------->+------------------+
       +--------------------+      10s profiles every 60s      |  Cloud Profiler  |
                                                               |  (Flame Graphs)  |
                                                               +------------------+
```

---

## 1. Distributed Tracing with Cloud Trace

### Core Concepts
- **Trace**: The complete end-to-end execution tree of a single user request across all microservices, identified by a 128-bit **Trace ID** (32 hex chars).
- **Span**: A single timed operation inside a trace (e.g., an HTTP handler, an outgoing gRPC call, or a PostgreSQL query), carrying a 64-bit **Span ID**, `parent_span_id`, start/end timestamps, status code, and key-value **attributes** (`http.status_code`, `db.system`).
- **Context Propagation**: Always standardize on the **W3C Trace Context** header (`traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01`). Cloud Load Balancing and Cloud Run also interoperate with Google's legacy `X-Cloud-Trace-Context` header (`TRACE_ID/SPAN_ID;o=1`).
- **Sampling**: Tracing 100% of high-QPS traffic creates cost and overhead. Production fleets typically apply **ParentBased + TraceIdRatioBased** head sampling (e.g., `1%`–`5%` of normal requests) or **tail-based sampling** in an OpenTelemetry Collector (keeping 100% of `ERROR` traces and traces exceeding `1000ms` while sampling `1%` of fast `200 OK` requests).
- **Analysis Reports**: Cloud Trace automatically generates **latency scatter plots**, **cumulative p50/p95/p99 latency distributions**, and **before-vs-after deployment regression reports** comparing latency shifts across releases.

### Trace-to-Log Correlation (Mandatory SRE Pattern)
When your application writes structured JSON logs to `stdout` (on Cloud Run/GKE) or via Ops Agent (on GCE), inject three special Cloud Logging fields extracted from the active OpenTelemetry span:

```json
{
  "severity": "ERROR",
  "message": "Stripe authorization timed out after 1500ms",
  "order_id": "ord_987234",
  "logging.googleapis.com/trace": "projects/prod-checkout-01/traces/4bf92f3577b34da6a3ce929d0e0e4736",
  "logging.googleapis.com/spanId": "00f067aa0ba902b7",
  "logging.googleapis.com/trace_sampled": true
}
```

With these three keys present:
- Clicking any slow span in **Cloud Trace** displays the exact logs emitted during that span inline.
- Clicking the **Trace icon** on an error line in **Logs Explorer** opens the entire distributed waterfall across every upstream and downstream service!

### OpenTelemetry Python Instrumentation (FastAPI + Cloud Trace + Correlated Logging)

```python
import json
import logging
import os
from fastapi import FastAPI
from opentelemetry import trace
from opentelemetry.exporter.cloud_trace import CloudTraceSpanExporter
from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
from opentelemetry.instrumentation.requests import RequestsInstrumentor
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.sdk.trace.sampling import ParentBased, TraceIdRatioBased

PROJECT_ID = os.environ["GOOGLE_CLOUD_PROJECT"]

# 1. Configure ParentBased 10% sampling and Cloud Trace exporter
provider = TracerProvider(sampler=ParentBased(TraceIdRatioBased(0.10)))
provider.add_span_processor(BatchSpanProcessor(CloudTraceSpanExporter(project_id=PROJECT_ID)))
trace.set_tracer_provider(provider)

app = FastAPI()
FastAPIInstrumentor.instrument_app(app)
RequestsInstrumentor().instrument()  # Automatically injects W3C traceparent on outbound HTTP!

def log_json(severity: str, message: str, **extra):
    span_ctx = trace.get_current_span().get_span_context()
    record = {"severity": severity, "message": message, **extra}
    if span_ctx.is_valid:
        record["logging.googleapis.com/trace"] = (
            f"projects/{PROJECT_ID}/traces/{span_ctx.trace_id:032x}"
        )
        record["logging.googleapis.com/spanId"] = f"{span_ctx.span_id:016x}"
        record["logging.googleapis.com/trace_sampled"] = bool(span_ctx.trace_flags.sampled)
    print(json.dumps(record), flush=True)

@app.get("/checkout/{order_id}")
def checkout(order_id: str):
    tracer = trace.get_tracer(__name__)
    with tracer.start_as_current_span("validate_inventory") as span:
        span.set_attribute("order.id", order_id)
        log_json("INFO", "Inventory check completed", order_id=order_id)
    return {"status": "ok", "order_id": order_id}
```

---

## 2. Continuous Profiling with Cloud Profiler

Unlike invasive stop-the-world debuggers that you can never run in production, **Cloud Profiler** uses lightweight statistical sampling designed to run **continuously in production** across every replica:
- **Overhead**: **`< 0.5%` CPU** and **`~1%` heap** (sampling a 10-second profile window roughly once per minute per service/zone across the fleet).
- **Cost**: **$0** (completely free in Google Cloud).
- **Supported Runtimes & Profile Types**:

| Language | CPU Time | Wall Time | Heap (In-Use) | Allocated Heap | Threads | Mutex Contention |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Go** | Yes | — | Yes | Yes | Yes (Goroutines) | Yes |
| **Java (JVM)** | Yes | Yes | Yes | Yes | — | — |
| **Python** | Yes | Yes | — | — | — | — |
| **Node.js** | Yes | — | Yes | — | — | — |
| **C / C++** (via `gperftools` / agent) | Yes | — | Yes | — | — | — |

### Reading Cloud Profiler Flame Graphs
- **Width of a frame** = percentage of total CPU time or heap allocated by that function **and its callees** (wider bar = hotter bottleneck).
- **Self time** = exposed top portion of a bar not covered by child frames.
- **Compare Mode**: Overlay `v2.4.0` vs `v2.5.0` (color-coded red for regressions, blue for improvements) to spot accidental O(N²) loops, unbuffered JSON parsing, or memory leaks immediately after a canary deploy.

### Enabling Cloud Profiler in Go & Node.js

```go
// Go: Add 6 lines at startup in main()
import "cloud.google.com/go/profiler"

func main() {
    cfg := profiler.Config{
        Service:        "payment-service",
        ServiceVersion: "2.5.0",
        MutexProfiling: true,
    }
    if err := profiler.Start(cfg); err != nil {
        log.Printf("Cloud Profiler failed to start: %v", err)
    }
}
```

```javascript
// Node.js: Require at the VERY TOP of index.js (before any other imports)
require('@google-cloud/profiler').start({
  serviceContext: { service: 'catalog-api', version: '1.8.2' },
});
```

---

## 3. Error Reporting

**Error Reporting** automatically aggregates exceptions and crashes from **Cloud Run, GKE, Compute Engine, App Engine, and Cloud Functions** without requiring a separate crash-reporting agent.

### How Error Reporting Captures Exceptions
1. **Automatic Log Scanning (Zero-Code)**: Any Cloud Logging entry with `severity >= ERROR` containing a recognized language stack trace (Python traceback, Java/Kotlin stack trace, Go panic, Node.js error stack, .NET exception) is automatically parsed, fingerprinted, and grouped.
2. **Structured `ReportedErrorEvent` Format (Recommended)**: When catching and logging handled errors in structured JSON, include `@type` so Error Reporting always captures them cleanly along with service version and HTTP context:

```json
{
  "@type": "type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent",
  "severity": "ERROR",
  "message": "NullPointerException: Cart subtotal missing\n    at com.example.Cart.total(Cart.java:84)",
  "serviceContext": {
    "service": "checkout-api",
    "version": "v2.5.0"
  },
  "context": {
    "httpRequest": { "method": "POST", "url": "/v1/checkout", "responseStatusCode": 500 },
    "user": "customer_hash_91a"
  }
}
```

### Incident Workflow in Error Reporting
- **Resolution Status**: Mark error groups as `Open`, `Acknowledged`, `Resolved`, or `Muted`.
- **Regression Detection**: If an error marked **Resolved** reappears in a newer `serviceContext.version`, Error Reporting automatically reopens it and triggers an alert notification (Slack/Email/PagerDuty).
- **Issue Tracker Linking**: Link error groups directly to GitHub Issues or Jira tickets for engineering ownership.

---

## Console UI Walkthrough

1. **Inspect a Slow Request in Cloud Trace**: Open **Trace -> Trace Explorer** -> drag a selection box over outliers above `1000ms` in the scatter plot -> click a trace dot -> inspect the waterfall spans -> click **Logs** on the slowest span to view correlated structured logs inline.
2. **Hunt a CPU Regression in Cloud Profiler**: Open **Profiler** -> select `Service: payment-service` -> `Profile type: CPU time` -> toggle **Compare to** -> select previous `Version: 2.4.0` -> inspect red flame-graph blocks indicating increased CPU consumption.
3. **Configure Error Reporting Alerts**: Open **Error Reporting -> Notifications** -> enable notifications for *New Errors* and *Reopened (Regressed) Errors* -> attach your Slack/Email channel.

---

## `gcloud` CLI & Terraform IAM Setup

```bash
export PROJECT_ID="prod-checkout-01"
export SA_EMAIL="checkout-svc-sa@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. Enable APM APIs
gcloud services enable \
  cloudtrace.googleapis.com \
  cloudprofiler.googleapis.com \
  clouderrorreporting.googleapis.com \
  --project="${PROJECT_ID}"

# 2. Grant workload SA least-privilege APM writer roles
for ROLE in roles/cloudtrace.agent roles/cloudprofiler.agent roles/errorreporting.writer; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="${ROLE}"
done

# 3. Verify Error Reporting by emitting a test structured error via gcloud logging
gcloud logging write checkout-test-log \
  '{"@type":"type.googleapis.com/google.devtools.clouderrorreporting.v1beta1.ReportedErrorEvent","message":"RuntimeError: Synthetic verification test\n  File \"app.py\", line 42, in checkout","serviceContext":{"service":"checkout-api","version":"v1.0.0"}}' \
  --payload-type=json \
  --severity=ERROR \
  --project="${PROJECT_ID}"
```

```hcl
# Terraform: Least-Privilege APM Roles for Cloud Run / GKE Workload Identity
resource "google_project_iam_member" "apm_agent_roles" {
  for_each = toset([
    "roles/logging.logWriter",
    "roles/cloudtrace.agent",
    "roles/cloudprofiler.agent",
    "roles/errorreporting.writer",
  ])
  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${var.workload_sa_email}"
}

# Read-only APM roles for Developer / SRE Troubleshooting Group
resource "google_project_iam_member" "sre_apm_viewers" {
  for_each = toset([
    "roles/cloudtrace.user",
    "roles/cloudprofiler.user",
    "roles/errorreporting.user",
  ])
  project = var.project_id
  role    = each.value
  member  = "group:sre-engineering@example.com"
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Telemetry Ops Agent Installation and Custom Metrics](./04-Telemetry-Ops-Agent-Installation-and-Custom-Metrics.md) | [Index](../../../README.md) | [06 - Log Analytics with SQL in Cloud Logging →](./06-Log-Analytics-with-SQL-in-Cloud-Logging.md) |
