# 04 - Cloud Functions: Gen1 vs Gen2 Event-Driven Serverless (Cloud Run Functions)

> **Module**: Google Cloud Run & Cloud Functions  
> **Level**: Production & Deep-Dive  
> **Target Roles**: Cloud Developer, Serverless Architect, DevOps Engineer  

---

## 📌 Executive Summary

**Cloud Run functions** (formerly **Cloud Functions 2nd Gen**) represent Google Cloud's unified serverless Functions-as-a-Service (FaaS) evolution. While **1st Gen Cloud Functions** ran on an older proprietary single-concurrency runtime, **2nd Gen Cloud Functions** are built directly atop **Cloud Run**, **Cloud Buildpacks**, and **Eventarc**—unlocking up to **1,000 concurrent requests per instance**, **60-minute HTTP timeouts**, **32 GiB RAM / 8 vCPU**, **native traffic splitting & rollbacks**, and **125+ GCP & SaaS event triggers** formatted as standard **CloudEvents 1.0**.

---

## 🏗️ 1. Architectural Evolution: 1st Gen vs. 2nd Gen (Cloud Run Functions)

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                 CLOUD FUNCTIONS GEN 1 vs. GEN 2 (CLOUD RUN FUNCTIONS)                    │
│                                                                                          │
│  LEGACY 1ST GEN ARCHITECTURE                                                             │
│  [ Source Code (ZIP) ] ──► Cloud Build ──► Proprietary GCF Sandbox                       │
│                                            • Concurrency STRICTLY = 1 req/instance       │
│                                            • Max 9 min timeout | Max 8 GiB RAM           │
│                                            • Only ~7 native triggers (GCS/PubSub/FS)     │
│                                            • No traffic splitting or revisions           │
│                                                                                          │
│  MODERN 2ND GEN ARCHITECTURE (CLOUD RUN FUNCTIONS)                                       │
│  [ Source Code ] ──► Cloud Build + Google Cloud Buildpacks (Zero Dockerfile Needed!)     │
│                             │                                                            │
│                             ▼  Pushes OCI Container Image                                │
│                   [ Artifact Registry ]                                                  │
│                             │                                                            │
│                             ▼  Deploys Immutable Revision                                │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │  Google Cloud Run Service (Underlying Runtime Engine)                              │  │
│  │  • Up to 1,000 concurrent requests/instance  |  Up to 32 GiB RAM / 8 vCPU         │  │
│  │  • 60 min HTTP timeout / 10 min Event timeout |  Canary Traffic Split & Rollback  │  │
│  │  • Direct VPC Egress, Startup CPU Boost, Min/Max Instances, Secret Manager         │  │
│  └───────────────────────────────────▲────────────────────────────────────────────────┘  │
│                                      │  CloudEvents 1.0 over HTTP POST                   │
│  ┌───────────────────────────────────┴────────────────────────────────────────────────┐  │
│  │  Eventarc Trigger Layer (125+ Sources: GCS, Pub/Sub, Firestore, BigQuery,          │  │
│  │  Cloud Audit Logs, Workflows, Datadog, Auth0, Stripe, Custom Events)               │  │
│  └────────────────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

> **Naming Evolution (2024–Present):** Google rebranded *Cloud Functions (2nd gen)* as **Cloud Run functions** and unified the deployment experience directly into the Cloud Run console and `gcloud run deploy --source` / `gcloud functions deploy --gen2`. You can write a single function using the **Functions Framework** (`functions-framework`), and Cloud Buildpacks automatically containerizes and runs it on Cloud Run without writing a `Dockerfile`!

---

## ⚖️ 2. Deep Feature & Limit Comparison: Gen 1 vs. Gen 2

| Capability / Limit | Cloud Functions 1st Gen *(Legacy)* | Cloud Run Functions / 2nd Gen *(Recommended)* |
| :--- | :--- | :--- |
| **Underlying Runtime** | Proprietary Google FaaS engine | **Cloud Run** + **Eventarc** + **Cloud Buildpacks** |
| **Max Concurrency per Instance** | Strictly **`1`** (1 request = 1 instance!) | Up to **`1,000`** concurrent requests per instance |
| **Max HTTP Request Timeout** | **9 minutes** (`540s`) | **60 minutes** (`3,600s`) |
| **Max Event-Driven Timeout** | **9 minutes** (`540s`) | **9 minutes** (`540s`, up to 10 min for certain triggers) |
| **Max Instance Size** | `8 GiB RAM` / `4 vCPU` (approx. 4.8 GHz) | **`32 GiB RAM` / `8 vCPU`** |
| **Traffic Splitting & Rollbacks** | ❌ Not supported (100% instant replacement) | ✅ Native Cloud Run immutable Revisions & Canary % splits |
| **Event Triggers** | ~7 built-in triggers (HTTP, GCS, Pub/Sub, Firestore, RTDB, Analytics, Auth) | **125+ sources** via **Eventarc** (Direct + Cloud Audit Logs + 3rd-party) |
| **Event Format** | Legacy proprietary event JSON payload | CNCF **CloudEvents 1.0** standard (`ce-id`, `ce-source`, `ce-type`) |
| **Direct VPC Egress** | ❌ Serverless VPC Connector only | ✅ Direct VPC Egress & Serverless VPC Connector |
| **IAM Invocation Role** | `roles/cloudfunctions.invoker` | **`roles/run.invoker`** (critical exam & ops gotcha!) |
| **Supported Runtimes** | Node.js, Python, Go, Java, .NET, Ruby, PHP | Node.js, Python, Go, Java, .NET, Ruby, PHP (latest LTS) |

---

## ⚡ 3. Trigger Types: HTTP Functions vs. CloudEvent Functions

### A. HTTP Functions
Invoked synchronously via standard HTTPS (`GET`, `POST`, `PUT`, `DELETE`). Ideal for lightweight webhooks, Slack bots, REST endpoints, and OAuth callbacks.
- **Cold-Start Optimization:** Because Gen 2 supports concurrency > 1, set `--concurrency=80` and `--min-instances=1` for latency-sensitive HTTP functions.
- **Authentication:** Controlled by `roles/run.invoker` on the underlying Cloud Run service.

### B. Event-Driven (CloudEvent) Functions
Triggered asynchronously by **Eventarc** delivering a CNCF **CloudEvents 1.0** envelope over HTTP POST to your function:
- **Direct Events (Low Latency):** Cloud Storage (`google.cloud.storage.object.v1.finalized`), Pub/Sub (`google.cloud.pubsub.topic.v1.messagePublished`), Firestore (`google.cloud.firestore.document.v1.written`), Firebase Auth.
- **Cloud Audit Log Events (Any GCP Service!):** BigQuery table updates, Compute Engine VM creations, IAM policy changes, KMS key rotations (`google.cloud.audit.log.v1.written`).
- **Delivery Semantics:** **At-least-once delivery**! Your function code MUST be **idempotent** (deduplicate using `cloud_event["id"]` in Firestore/Spanner/Redis so retries never double-charge or corrupt state).
- **Retry Policy:** Off by default on event triggers; enable `--retry` only after guaranteeing idempotency and configuring a Dead-Letter Topic or max-age check to prevent infinite retry loops!

---

## 💻 4. Writing Production Functions with the Functions Framework

Using the open-source **Functions Framework**, you write portable, locally testable code that runs identically on your laptop and on Cloud Run functions.

### Python 3.12 CloudEvent Function (`main.py` — GCS Upload Processor)

```python
import functions_framework
import json
import logging
from cloudevents.http import CloudEvent
from google.cloud import storage

# Initialize clients globally so warm instances reuse TLS/connection pools!
storage_client = storage.Client()

@functions_framework.cloud_event
def process_invoice_upload(cloud_event: CloudEvent) -> None:
    """Triggered when a new PDF invoice is finalized in Cloud Storage."""
    event_id = cloud_event["id"]
    event_type = cloud_event["type"]
    data = cloud_event.data

    bucket_name = data["bucket"]
    file_name = data["name"]
    size_bytes = int(data.get("size", 0))

    # Structured JSON log -> automatically parsed by Cloud Logging
    print(json.dumps({
        "severity": "INFO",
        "message": "Processing uploaded invoice",
        "event_id": event_id,
        "event_type": event_type,
        "bucket": bucket_name,
        "object": file_name,
        "size_bytes": size_bytes,
    }))

    if not file_name.lower().endswith(".pdf"):
        print(json.dumps({"severity": "WARNING", "message": "Skipping non-PDF", "object": file_name}))
        return

    # Idempotency check & business processing here...
    blob = storage_client.bucket(bucket_name).blob(file_name)
    metadata = blob.metadata or {}
    if metadata.get("processed_event_id") == event_id:
        return  # Already processed this exact event

    blob.metadata = {**metadata, "processed_event_id": event_id, "status": "verified"}
    blob.patch()
```

`requirements.txt`:
```text
functions-framework==3.*
cloudevents==1.*
google-cloud-storage==2.*
```

Test locally without deploying:
```bash
functions-framework --target=process_invoice_upload --signature-type=cloudevent --port=8080
```

---

## 🛠️ 5. Foundation Step-by-Step Setup

### A. Google Cloud Console UI Setup
1. Open **Cloud Run** (or **Cloud Run functions**) in the Google Cloud Console → click **Write a function** (or **Deploy function**).
2. Configure **Basics**:
   - **Service name:** `invoice-processor-fn`
   - **Region:** `us-central1` (match your Cloud Storage bucket region for lowest latency & zero cross-region egress!).
   - **Runtime:** `Python 3.12`
3. Configure **Trigger**:
   - Click **Add trigger → Cloud Storage** → select Event Type `google.cloud.storage.object.v1.finalized` → pick your GCS bucket → assign Eventarc trigger Service Account (must hold `roles/run.invoker` + `roles/eventarc.eventReceiver`).
4. Configure **Runtime, Build & Connections**:
   - Set **Memory** (`512 MiB`), **CPU** (`1`), **Concurrency** (`40`), **Max instances** (`20`), **Timeout** (`120s`), and a dedicated **Runtime Service Account**.
5. Paste `main.py` and `requirements.txt` in the inline editor (or connect GitHub), set **Entry point** to `process_invoice_upload`, and click **Create**.

### B. `gcloud` CLI Deployment (Gen 2 HTTP & Event-Driven Functions)

```bash
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")
REGION="us-central1"
BUCKET="invoices-raw-${PROJECT_ID}"

# 1. Enable required APIs
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com \
  cloudbuild.googleapis.com artifactregistry.googleapis.com eventarc.googleapis.com

# 2. Grant the Cloud Storage Service Agent Pub/Sub Publisher role (required for GCS Eventarc!)
GCS_SA=$(gcloud storage service-agent --project="${PROJECT_ID}")
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${GCS_SA}" \
  --role="roles/pubsub.publisher"

# 3. Deploy a Gen 2 CloudEvent function triggered by GCS object finalization
gcloud functions deploy invoice-processor-fn \
  --gen2 \
  --region="${REGION}" \
  --runtime="python312" \
  --source="." \
  --entry-point="process_invoice_upload" \
  --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" \
  --trigger-event-filters="bucket=${BUCKET}" \
  --service-account="sa-invoice-fn@${PROJECT_ID}.iam.gserviceaccount.com" \
  --trigger-service-account="sa-eventarc-trigger@${PROJECT_ID}.iam.gserviceaccount.com" \
  --memory="512Mi" \
  --cpu="1" \
  --concurrency="40" \
  --max-instances="20" \
  --timeout="120s" \
  --retry

# 4. Deploy a Gen 2 HTTP function (authenticated)
gcloud functions deploy webhook-receiver-fn \
  --gen2 \
  --region="${REGION}" \
  --runtime="nodejs20" \
  --source="./webhook" \
  --entry-point="handleWebhook" \
  --trigger-http \
  --no-allow-unauthenticated \
  --min-instances="1" \
  --concurrency="100"
```

### C. Terraform HCL (`google_cloudfunctions2_function`)

```hcl
resource "google_cloudfunctions2_function" "invoice_processor" {
  name        = "invoice-processor-fn"
  location    = "us-central1"
  description = "Processes newly uploaded PDF invoices via Eventarc"

  build_config {
    runtime     = "python312"
    entry_point = "process_invoice_upload"
    source {
      storage_source {
        bucket = google_storage_bucket.fn_source.name
        object = google_storage_bucket_object.fn_zip.name
      }
    }
  }

  service_config {
    max_instance_count               = 20
    min_instance_count               = 0
    available_memory                 = "512Mi"
    available_cpu                    = "1"
    max_instance_request_concurrency = 40
    timeout_seconds                  = 120
    ingress_settings                 = "ALLOW_INTERNAL_ONLY"
    service_account_email            = google_service_account.fn_sa.email
    environment_variables = {
      ENVIRONMENT = "production"
    }
    secret_environment_variables {
      key        = "ERP_API_KEY"
      project_id = var.project_id
      secret     = google_secret_manager_secret.erp_key.secret_id
      version    = "latest"
    }
  }

  event_trigger {
    trigger_region        = "us-central1"
    event_type            = "google.cloud.storage.object.v1.finalized"
    retry_policy          = "RETRY_POLICY_RETRY"
    service_account_email = google_service_account.trigger_sa.email
    event_filters {
      attribute = "bucket"
      value     = google_storage_bucket.invoices_raw.name
    }
  }
}

# CRITICAL: Gen 2 functions use Cloud Run IAM (roles/run.invoker), NOT cloudfunctions.invoker!
resource "google_cloud_run_service_iam_member" "trigger_invoker" {
  location = google_cloudfunctions2_function.invoice_processor.location
  service  = google_cloudfunctions2_function.invoice_processor.service_config[0].service
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.trigger_sa.email}"
}
```

---

## 🎯 6. When to Choose Cloud Run Functions vs. Cloud Run Services

| Choose **Cloud Run Functions (Gen 2)** When... | Choose **Cloud Run Services (Container)** When... |
| :--- | :--- |
| You want pure **single-purpose event handlers** without writing or maintaining a `Dockerfile` | You need **custom OS binaries** (`ffmpeg`, `wkhtmltopdf`, custom C++ libs) or unsupported runtimes (Rust, Elixir, Zig) |
| You rely heavily on Eventarc boilerplate scaffolding (`--trigger-bucket`, `--trigger-topic`) | You are building a **multi-route microservice/API** with Express, FastAPI, Gin, or Spring Boot |
| Your team prefers pushing source snippets directly from Git/ZIP via Buildpacks | You need **sidecar containers** (OTel Collector, Envoy), **NVIDIA L4 GPUs**, or **Cloud Run Jobs** |

---

## ✅ 7. Production Best Practices & Anti-Patterns

- **Never Trigger GCS Functions to Write Back to the Same Bucket Without a Prefix Filter:** Writing processed files back into the same watched bucket triggers an **infinite recursive loop** (`finalized -> write -> finalized -> ...`), rapidly generating massive surprise bills! Always write outputs to a separate destination bucket (e.g., `invoices-processed`).
- **Always Use `roles/run.invoker` for Gen 2 Auth:** Granting `roles/cloudfunctions.invoker` on a Gen 2 function does NOT allow HTTP/Eventarc invocation—Gen 2 enforces `roles/run.invoker` on the underlying Cloud Run service.
- **Reuse Global Clients Outside the Handler:** Initialize Cloud SQL pools, Firestore, BigQuery, and HTTP session clients in global module scope so warm instances reuse TCP/TLS connections across hundreds of invocations.
- **Keep Concurrency=1 Only When Code Isn't Thread-Safe:** Gen 2 defaults to `concurrency=1` for functions unless you explicitly raise it (`--concurrency=80`) with `cpu >= 1`. Raising concurrency on I/O-bound functions slashes both latency and billing!

---

## 🔗 Related Resources
- [Cloud Run Functions Documentation](https://cloud.google.com/functions/docs)
- [Cloud Functions Version Comparison (1st Gen vs 2nd Gen)](https://cloud.google.com/functions/docs/concepts/version-comparison)
- [Google Cloud Functions Framework (GitHub)](https://github.com/GoogleCloudPlatform/functions-framework)

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Cloud Run Networking VPC Connector Custom Domains and IAM](./03-Cloud-Run-Networking-VPC-Connector-Custom-Domains-and-IAM.md) | [Index](../../../README.md) | [05 - Eventarc Event Driven Architecture Integration →](./05-Eventarc-Event-Driven-Architecture-Integration.md) |
