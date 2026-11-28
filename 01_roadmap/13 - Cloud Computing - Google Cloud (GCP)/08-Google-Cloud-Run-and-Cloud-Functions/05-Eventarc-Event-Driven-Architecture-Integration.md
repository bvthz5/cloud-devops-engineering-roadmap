# 05 - Eventarc: Event-Driven Architecture Integration

> **Module**: Google Cloud Run & Cloud Functions  
> **Level**: Production & Deep-Dive  
> **Target Roles**: Solutions Architect, Event-Driven Systems Engineer, Platform Engineer  

---

## 📌 Executive Summary

**Google Cloud Eventarc** is GCP's managed, standardized **event routing and choreography fabric**. It decouples event producers (125+ Google Cloud services, Cloud Audit Logs, custom application buses, and SaaS partners like Datadog, Auth0, and Check Point) from event consumers (**Cloud Run Services**, **Cloud Run Functions**, **Cloud Workflows**, and **GKE services**) by delivering every event in the vendor-neutral **CNCF CloudEvents 1.0** format over authenticated HTTPS—eliminating brittle polling loops and custom glue code.

---

## 🏗️ 1. Eventarc Architecture: Providers, Transport & Targets

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                          GOOGLE CLOUD EVENTARC ARCHITECTURE                              │
│                                                                                          │
│  EVENT PRODUCERS (4 Categories)                                                          │
│  ┌────────────────────┐ ┌────────────────────┐ ┌──────────────────┐ ┌─────────────────┐ │
│  │ 1. Direct GCP      │ │ 2. Cloud Audit Logs│ │ 3. Cloud Pub/Sub │ │ 4. 3rd-Party &  │ │
│  │    Events          │ │ (125+ GCP APIs:    │ │    Topics        │ │    Custom Apps  │ │
│  │ • Cloud Storage    │ │  BigQuery, GCE,    │ │  (Existing app   │ │ • Eventarc      │ │
│  │ • Firestore        │ │  IAM, KMS, SQL,    │ │   event streams) │ │   Channels      │ │
│  │ • Firebase Auth    │ │  Artifact Registry)│ │                  │ │   (Datadog,     │ │
│  └─────────┬──────────┘ └─────────┬──────────┘ └────────┬─────────┘ │    Custom SaaS) │ │
│            │                      │                     │           └────────┬────────┘ │
│            └──────────────────────┴──────────┬──────────┴────────────────────┘          │
│                                              ▼                                          │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐ │
│  │                        EVENTARC TRIGGER & ROUTING ENGINE                           │ │
│  │  • Evaluates Event Filters (type, serviceName, methodName, resourceName, path)     │ │
│  │  • Wraps payload into standardized CNCF CloudEvents 1.0 HTTP headers + JSON body   │ │
│  │  • Transport Layer: Managed Regional Cloud Pub/Sub Topic + Push Subscription       │ │
│  │  • Signs OIDC Bearer JWT using Trigger Service Account                             │ │
│  └───────────────┬───────────────────────────────┬────────────────────────────┬───────┘ │
│                  │                               │                            │         │
│                  ▼                               ▼                            ▼         │
│  ┌─────────────────────────┐     ┌───────────────────────────┐     ┌─────────────────┐  │
│  │ Cloud Run Service /     │     │ Cloud Workflows           │     │ GKE Service     │  │
│  │ Cloud Run Function      │     │ (Multi-step serverless    │     │ (via Eventarc   │  │
│  │ (Needs roles/run.invoker│     │  orchestration / Saga)    │     │  event forwarder│  │
│  │  on Trigger SA!)        │     │ (Needs workflows.invoker) │     │  deployed in NS)│  │
│  └─────────────────────────┘     └───────────────────────────┘     └─────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🧩 2. The 4 Eventarc Event Provider Categories

Understanding which provider type to choose directly affects **latency**, **cost**, **audit log prerequisites**, and **filtering precision**:

| Provider Category | Underlying Mechanism | Typical Latency | Prerequisite | Best Use Cases |
| :--- | :--- | :--- | :--- | :--- |
| **1. Direct GCP Events** | Native push from service directly to Eventarc | **Lowest** (sub-second) | Service agent permission (e.g., GCS SA → `roles/pubsub.publisher`) | Cloud Storage uploads, Firestore document writes, Firebase Auth/Alerts |
| **2. Cloud Audit Logs** | Matches Cloud Audit Log entries (Admin Activity & Data Access) | **Moderate** (~1–5 seconds) | **Data Access Audit Logs MUST be explicitly enabled** for read/write API events (Admin Activity is always on!) | Triggering security remediation on IAM changes, BigQuery load job completion, GCE VM creation, KMS key events |
| **3. Cloud Pub/Sub** | Subscribes directly to an existing Pub/Sub topic | **Low** (sub-second) | Existing Pub/Sub topic | Decoupled microservices publishing domain events (`order.created`) into Cloud Run/Workflows |
| **4. Third-Party & Custom Channels** | Eventarc **Channel** receives external/custom CloudEvents via Publish API | **Low** | Create an Eventarc `Channel` (and optional Provider connection) | SaaS webhooks (Datadog alerts, Auth0 logins) or internal platform Event Bus (Eventarc Advanced) |

> **Critical Exam & Production Gotcha (Cloud Audit Logs):** Admin Activity audit logs (e.g., `storage.buckets.create`, `compute.instances.insert`) are ALWAYS enabled and free. However, **Data Access** audit logs (e.g., `bigquery.jobs.insert`, `storage.objects.get`) are **DISABLED by default**! If you create an Eventarc trigger matching a Data Access `methodName` without enabling Data Access logs in IAM → Audit Logs for that service, **the trigger will silently never fire!**

---

## 📨 3. Anatomy of a CNCF CloudEvents 1.0 HTTP Delivery

Eventarc delivers events in **Binary Content Mode**—metadata arrives as `ce-*` HTTP headers, and the event data arrives as the JSON HTTP request body:

```http
POST /events/bigquery-load HTTP/1.1
Host: analytics-runner-xyz-uc.a.run.app
Authorization: Bearer eyJhbGciOiJSUzI1NiIs...   <-- Google-signed OIDC token (Trigger SA)
Content-Type: application/json
ce-specversion: 1.0
ce-id: 94a71bc2-4e11-4f9b-8e23-1d82f01a8c90
ce-source: //bigquery.googleapis.com/projects/prod-data-123/datasets/sales
ce-type: google.cloud.audit.log.v1.written
ce-subject: bigquery.googleapis.com/projects/prod-data-123/jobs/bquxjob_1a2b3c4d
ce-time: 2026-11-28T07:45:12.441Z
ce-methodname: google.cloud.bigquery.v2.JobService.InsertJob
ce-servicename: bigquery.googleapis.com

{
  "protoPayload": {
    "@type": "type.googleapis.com/google.cloud.audit.AuditLog",
    "authenticationInfo": { "principalEmail": "etl-sa@prod-data-123.iam.gserviceaccount.com" },
    "methodName": "google.cloud.bigquery.v2.JobService.InsertJob",
    "resourceName": "projects/prod-data-123/datasets/sales/tables/daily_orders"
  }
}
```

### Advanced Event Filtering (`--event-filters` & Path Patterns)
Eventarc supports both **exact match** filters and **path pattern (`match-path-pattern`)** wildcards (`*` single segment, `**` multi-segment, `{var}` capture):
- Exact filter: `--event-filters="serviceName=bigquery.googleapis.com"`
- Path pattern filter: `--event-filters-path-pattern="resourceName=/projects/_/buckets/raw-data/objects/orders/*.csv"` (triggers ONLY on CSV files inside the `orders/` prefix, avoiding unnecessary invocations!).

---

## 🔄 4. Delivery Guarantees, Ordering, Retries & Eventarc Advanced

| Behavior | Eventarc Standard Behavior | Production Design Mitigation |
| :--- | :--- | :--- |
| **Delivery Guarantee** | **At-least-once** (duplicates CAN happen during network retries!) | Store `ce-id` in Firestore/Memorystore/SQL unique index to enforce **idempotency**. |
| **Failure Retry Policy** | Underlying Pub/Sub push subscription retries non-`2xx` responses with exponential backoff (10s to 600s) for up to 24h (configurable up to 7 days). | Return HTTP `200`/`204` for permanent bad payloads (poison pills) after logging/archiving them, and return `5xx` ONLY for transient failures. |
| **Dead-Lettering** | Attach a Dead-Letter Topic (DLT) directly to the underlying Eventarc-managed Pub/Sub subscription if strict poison-pill isolation is required. | Monitor `pubsub.googleapis.com/subscription/num_undelivered_messages` in Cloud Monitoring. |
| **Location Alignment** | Trigger location MUST match event resource location (e.g., multi-region `us` GCS bucket requires `us` trigger, or regional `us-central1` bucket requires `us-central1` trigger). | Keep GCS buckets, Eventarc triggers, and Cloud Run targets in the **same single region** to guarantee regional data residency and lowest latency. |
| **Eventarc Advanced (Buses & Enrollments)** | Supports org-wide **Message Buses**, **CEL filtering & transformation pipelines**, and cross-project event routing at enterprise scale. | Use Eventarc Advanced when routing custom enterprise domain events across dozens of GCP projects. |

---

## 🛠️ 5. Foundation Step-by-Step Setup

### A. Google Cloud Console UI — Creating an Audit-Log Eventarc Trigger
1. Navigate to **IAM & Admin → Audit Logs**, search for **BigQuery API** (or **Cloud Storage**), and enable **Data Read** / **Data Write** if triggering on Data Access events.
2. Navigate to **Eventarc → Triggers → Create Trigger**:
   - **Trigger name:** `trigger-bq-table-loaded`
   - **Trigger type:** `Google sources`
   - **Event provider:** `BigQuery`
   - **Event:** `google.cloud.audit.log.v1.written` → Method: `google.cloud.bigquery.v2.JobService.InsertJob`
   - **Region:** `us-central1`
   - **Service Account:** Select dedicated `sa-eventarc-trigger@PROJECT_ID.iam.gserviceaccount.com` (Console prompts to grant `roles/eventarc.eventReceiver` & `roles/run.invoker`).
   - **Event destination:** Select **Cloud Run** → choose service `downstream-aggregator` → path `/events/bq`.
3. Click **Create**.

### B. `gcloud` CLI — Audit Log Trigger, GCS Path-Pattern Trigger & Workflows Target

```bash
PROJECT_ID=$(gcloud config get-value project)
REGION="us-central1"
TRIGGER_SA="sa-eventarc-trigger@${PROJECT_ID}.iam.gserviceaccount.com"

# 1. Enable Eventarc API and grant required least-privilege roles to Trigger SA
gcloud services enable eventarc.googleapis.com pubsub.googleapis.com run.googleapis.com

gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${TRIGGER_SA}" \
  --role="roles/eventarc.eventReceiver"

gcloud run services add-iam-policy-binding downstream-aggregator \
  --region="${REGION}" \
  --member="serviceAccount:${TRIGGER_SA}" \
  --role="roles/run.invoker"

# 2. Trigger Cloud Run whenever a new IAM Policy is modified anywhere in the project (Security Auto-Remediation!)
gcloud eventarc triggers create trigger-iam-audit-alert \
  --location="global" \
  --destination-run-service="security-auditor-svc" \
  --destination-run-region="${REGION}" \
  --destination-run-path="/audit/iam-change" \
  --event-filters="type=google.cloud.audit.log.v1.written" \
  --event-filters="serviceName=cloudresourcemanager.googleapis.com" \
  --event-filters="methodName=SetIamPolicy" \
  --service-account="${TRIGGER_SA}"

# 3. Direct GCS Event Trigger with Path Pattern Filter (ONLY .csv files in incoming/)
gcloud eventarc triggers create trigger-csv-ingest \
  --location="${REGION}" \
  --destination-run-service="csv-loader-svc" \
  --destination-run-region="${REGION}" \
  --destination-run-path="/ingest" \
  --event-filters="type=google.cloud.storage.object.v1.finalized" \
  --event-filters="bucket=landing-zone-${PROJECT_ID}" \
  --service-account="${TRIGGER_SA}"

# 4. Trigger a Cloud Workflow when a Pub/Sub message is published
gcloud eventarc triggers create trigger-order-saga \
  --location="${REGION}" \
  --destination-workflow="order-fulfillment-workflow" \
  --destination-workflow-location="${REGION}" \
  --event-filters="type=google.cloud.pubsub.topic.v1.messagePublished" \
  --transport-topic="projects/${PROJECT_ID}/topics/orders-placed" \
  --service-account="${TRIGGER_SA}"
```

### C. Terraform HCL (`google_eventarc_trigger`)

```hcl
resource "google_eventarc_trigger" "gcs_csv_ingest" {
  name            = "trigger-csv-ingest"
  location        = "us-central1"
  service_account = google_service_account.eventarc_trigger_sa.email

  matching_criteria {
    attribute = "type"
    value     = "google.cloud.storage.object.v1.finalized"
  }

  matching_criteria {
    attribute = "bucket"
    value     = google_storage_bucket.landing_zone.name
  }

  destination {
    cloud_run_service {
      service = google_cloud_run_v2_service.csv_loader.name
      region  = "us-central1"
      path    = "/ingest"
    }
  }

  depends_on = [
    google_project_iam_member.gcs_pubsub_publisher,
    google_project_iam_member.eventarc_receiver,
    google_cloud_run_v2_service_iam_member.eventarc_run_invoker,
  ]
}
```

---

## ✅ 6. Production Best Practices & Anti-Patterns

- **Always Provision a Dedicated Trigger Service Account:** Never use the default Compute Engine SA for Eventarc triggers. Give the trigger SA strictly `roles/eventarc.eventReceiver` + `roles/run.invoker` (on ONLY the target Cloud Run service!).
- **Inspect Underlying Pub/Sub Transport Subscriptions:** Every Eventarc trigger auto-provisions a managed Pub/Sub topic and push subscription (viewable via `gcloud eventarc triggers describe`). You can monitor its delivery backlog and attach custom dead-letter rules when necessary.
- **Filter Early at the Trigger Level:** Narrow `serviceName`, `methodName`, and `resourceName` with `match-path-pattern` at the Eventarc trigger so irrelevant events are dropped *before* waking up Cloud Run containers.
- **Never Block Eventarc Handlers for Long Synchronous Loops:** Keep Eventarc HTTP responses fast (< 60s) and acknowledge promptly. For multi-step long-running business workflows, route the Eventarc trigger directly into **Cloud Workflows**!

---

## 🔗 Related Resources
- [Eventarc Official Documentation](https://cloud.google.com/eventarc/docs)
- [Supported Eventarc Event Providers & Types](https://cloud.google.com/eventarc/docs/reference/supported-events)
- [Eventarc Path Pattern Filtering](https://cloud.google.com/eventarc/docs/path-patterns)

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Cloud Functions Gen1 vs Gen2 Event Driven Serverless](./04-Cloud-Functions-Gen1-vs-Gen2-Event-Driven-Serverless.md) | [Index](../../../README.md) | [06 - Cloud Pub Sub Messaging Decoupling and Event Streams →](./06-Cloud-Pub-Sub-Messaging-Decoupling-and-Event-Streams.md) |
