# 06 - Cloud Pub/Sub Messaging: Decoupling and Event Streams

> **Module**: Google Cloud Run & Cloud Functions  
> **Level**: Production & Deep-Dive  
> **Target Roles**: Distributed Systems Engineer, Data Engineer, Cloud Architect  

---

## 📌 Executive Summary

**Google Cloud Pub/Sub** is a globally distributed, horizontally scalable, fully managed **asynchronous messaging and event-streaming backbone** capable of ingesting hundreds of millions of messages per second with sub-100ms latency and zero partition/broker provisioning. Unlike traditional queue systems (RabbitMQ, SQS) or manually sharded brokers (self-managed Kafka), Cloud Pub/Sub provides **global topics with regional data residency controls**, **multi-subscriber fan-out** (Pull, Push, BigQuery, and Cloud Storage subscriptions), **message ordering keys**, **dead-letter topics**, **server-side subscription filtering**, **schema validation (Avro/Protobuf)**, and **exactly-once delivery**.

---

## 🏗️ 1. Cloud Pub/Sub Core Architecture & Fan-Out Data Flow

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                     GOOGLE CLOUD PUB/SUB GLOBAL MESSAGING ENGINE                         │
│                                                                                          │
│  [ Publishers: Microservices / IoT / Cloud Run / Dataflow / Audit Log Sinks ]            │
│      │  Publish Message: { data: bytes, attributes: {region:"eu", tier:"vip"},           │
│      │                     ordering_key: "customer-9842" }                               │
│      ▼                                                                                   │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │  SCHEMA REGISTRY (Optional: Apache Avro / Protocol Buffers Validation at Ingest)   │  │
│  └─────────────────────────────────────────┬──────────────────────────────────────────┘  │
│                                            ▼                                             │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │  PUB/SUB TOPIC: projects/prod/topics/order-events                                  │  │
│  │  • Replicates messages synchronously across ≥ 2 Zones in nearest allowed region    │  │
│  │  • Optional Message Storage Policy (Pin storage to eu-west1 for GDPR!)             │  │
│  │  • Optional Topic Retention (up to 31 days for replay / seek!)                     │  │
│  └────┬─────────────────────┬──────────────────────┬───────────────────────┬──────────┘  │
│       │ (Fan-out: Each Subscription gets its OWN independent copy!)        │             │
│       ▼                     ▼                      ▼                       ▼             │
│  ┌─────────────┐     ┌──────────────┐       ┌──────────────┐        ┌───────────────┐    │
│  │ PULL Sub    │     │ PUSH Sub     │       │ BIGQUERY Sub │        │ CLOUD STORAGE │    │
│  │ (Filter:    │     │ (OIDC Auth + │       │ (Zero-code   │        │ Sub (Zero-code│    │
│  │  tier="vip")│     │  Retry/Exp)  │       │  Direct Write│        │  Avro/Text    │    │
│  │ Exactly-Once│     │              │       │  to BQ Table)│        │  to GCS!)     │    │
│  └──────┬──────┘     └──────┬───────┘       └──────┬───────┘        └───────┬───────┘    │
│         ▼                   ▼                      ▼                        ▼            │
│   GKE / Dataflow       Cloud Run /          BigQuery Analytics       GCS Data Lake       │
│   Worker Pool         Cloud Function          (No Dataflow!)         (Long-term Archive) │
│                             │                                                            │
│                             ▼ (After max-delivery-attempts >= 5 failures)                │
│                   ┌───────────────────────────┐                                          │
│                   │ DEAD-LETTER TOPIC (DLT)   │ ──► Alerting + Replay Inspection         │
│                   └───────────────────────────┘                                          │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### Fan-Out vs. Competing Consumers (Key Mental Model)
- **Fan-Out (One-to-Many Broadcast):** Attach **multiple distinct subscriptions** (`sub-billing`, `sub-analytics`, `sub-email`) to one Topic. Every subscription receives a full copy of every published message independently.
- **Competing Consumers (Load-Balanced Queue):** Run **50 worker replicas** all pulling from the **same single subscription** (`sub-order-workers`). Pub/Sub distributes each message to **only one** worker at a time!

---

## 🔀 2. Subscription Delivery Types Compared

| Subscription Type | How Messages Move | Authentication & Network | Best Use Case |
| :--- | :--- | :--- | :--- |
| **Pull / StreamingPull** | Subscriber opens persistent bidirectional gRPC stream to pull batches & send `ack`/`nack` | Subscriber SA needs `roles/pubsub.subscriber`; outbound-only (works inside private VPCs!) | High-throughput GKE/GCE/Dataflow/Worker Pool consumers needing flow control & **Exactly-Once Delivery** |
| **Push** | Pub/Sub sends HTTPS `POST` requests to subscriber webhook URL; HTTP `2xx` = `ack`, non-`2xx` = `nack` + backoff | Pub/Sub signs OIDC JWT with Push SA (`roles/run.invoker`); requires public/Cloud Run endpoint | Serverless **Cloud Run Services**, **Cloud Run Functions**, and external SaaS webhooks (scales from 0!) |
| **BigQuery Subscription** | Pub/Sub streams messages **directly into a BigQuery table** using Storage Write API | Pub/Sub Service Agent needs `roles/bigquery.dataEditor` & `roles/bigquery.metadataViewer` | Real-time analytics ingestion **without paying for or maintaining a Dataflow streaming job!** |
| **Cloud Storage Subscription** | Pub/Sub batches messages into files (Text or Avro) directly inside a GCS bucket every `1–10 min` or `1–10 GiB` | Pub/Sub Service Agent needs `roles/storage.objectCreator` & `roles/storage.legacyBucketReader` | Cheap raw event archiving / data lake landing zone with zero compute overhead |

---

## 🧠 3. Enterprise Production Features Deep Dive

### 1. Ordering Keys (`ordering_key`)
By default, Pub/Sub prioritizes global throughput and does **not** guarantee FIFO ordering. To enforce strict FIFO ordering per entity (e.g., all state transitions for `order_id="ORD-551"`):
- Publishers set `ordering_key="ORD-551"` and publish to a **regional endpoint** (e.g., `us-central1-pubsub.googleapis.com`) so all messages for that key land in the same region.
- Subscribers enable `--enable-message-ordering` on the subscription.
- **Trade-off Warning:** If one message for key `ORD-551` fails processing (`nack`), Pub/Sub **blocks subsequent messages for `ORD-551`** until it succeeds or routes to a Dead-Letter Topic (head-of-line blocking for that key only; other keys proceed unaffected).

### 2. Exactly-Once Delivery (`--enable-exactly-once-delivery`)
- Standard Pub/Sub guarantees **at-least-once delivery** (occasional redeliveries occur if acks expire or servers fail over).
- Enabling **Exactly-Once Delivery** on a **Pull** subscription guarantees Pub/Sub will NOT redeliver a message once acknowledged, AND returns an explicit `ack` confirmation status to the client (within a single region).
- **Important Caveat:** Supported on **Pull subscriptions only** (NOT Push subscriptions), incurs slightly higher ack latency, and still requires downstream database idempotency if your worker crashes *after* writing to DB but *before* calling `ack()`!

### 3. Dead-Letter Topics (DLT)
Prevents "poison pill" malformed messages from looping infinitely and stalling worker pools:
- Configure `--dead-letter-topic=orders-dlt` and `--max-delivery-attempts=5` (range: `5` to `100`).
- **Critical IAM Requirement:** You MUST grant the Google-managed **Pub/Sub Service Agent** (`service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com`):
  1. `roles/pubsub.publisher` on the **Dead-Letter Topic**
  2. `roles/pubsub.subscriber` on the **Source Subscription**
  *(Forgetting these two bindings is the #1 reason DLTs silently fail to forward messages!)*

### 4. Server-Side Subscription Filtering
Filter messages on message `attributes` *before* delivery (saves egress & compute cost—filtered-out messages are automatically acknowledged by Pub/Sub, though you still pay for topic ingestion):
```text
attributes.region = "eu-west1" AND (attributes.event_type = "payment.failed" OR attributes.amount_tier = "high")
```

### 5. Schema Registry (Apache Avro & Protocol Buffers)
Enforces strict data contracts at **publish time**—messages violating the topic's Avro or Protobuf schema are rejected immediately with `INVALID_ARGUMENT` before polluting downstream consumers or BigQuery tables. Supports **Schema Revisions** for backward-compatible schema evolution!

### 6. Seek, Replay & Snapshots
- Enable **Message Retention** (`--message-retention-duration=7d`, up to 31 days) and `--retain-acked-messages` on a subscription (or set Topic retention).
- If a buggy deployment corrupts downstream state between 14:00 and 15:00, fix the bug and run `gcloud pubsub subscriptions seek sub-orders --time=2026-11-28T14:00:00Z` (or seek to a pre-deployment **Snapshot**) to replay every message cleanly!

---

## ⚖️ 4. Cloud Pub/Sub vs. Cloud Tasks vs. Managed Service for Apache Kafka

| Dimension | Cloud Pub/Sub | Cloud Tasks | Managed Service for Apache Kafka |
| :--- | :--- | :--- | :--- |
| **Pattern** | Many-to-many asynchronous event streaming & fan-out | Explicit 1-to-1 HTTP task execution with caller-controlled dispatch | Log-centric distributed streaming with Kafka API compatibility |
| **Scheduling & Rate Limiting** | No native per-task future delay or dispatch QPS throttling | ✅ Schedule tasks up to 30 days ahead; strict `maxDispatchesPerSecond` rate limits! | Consumer-side polling rate control |
| **Retention & Replay** | Up to 31 days (topic/sub retention + Seek) | Deleted immediately after execution | Configurable days/months/compacted log topics |
| **Operations** | 100% Serverless (zero clusters, zero partitions!) | 100% Serverless | Managed Kafka clusters, partitions, rebalancing |
| **Pricing** | Pay strictly per TiB of data volume ($40/TiB) | Pay per million operations | Cluster vCPU/RAM/Storage hourly billing |

---

## 🛠️ 5. Foundation Step-by-Step Setup

### A. Google Cloud Console UI — Topic, Push Subscription & Dead-Letter Topic
1. Open **Pub/Sub → Topics → Create Topic**:
   - Topic ID: `orders-events`
   - Uncheck *"Add a default subscription"* (always create explicit named subscriptions!).
   - Optional: Check **Use a schema** (select an Avro/Protobuf schema) and **Set message retention duration** (`7 days`).
   - Under **Message storage policy**, optionally restrict allowed regions (e.g., `us-central1`) for compliance.
2. Create a second Topic: `orders-events-dlt` (Dead-Letter Topic) + a Pull subscription `orders-events-dlt-sub` to inspect failed messages.
3. Open `orders-events` → **Create Subscription**:
   - Subscription ID: `orders-cloudrun-push-sub`
   - Delivery Type: **Push** → Endpoint URL: `https://order-worker-xyz-uc.a.run.app/pubsub`
   - Check **Enable authentication** → select dedicated SA `sa-pubsub-invoker@PROJECT_ID.iam.gserviceaccount.com` (must have `roles/run.invoker` on `order-worker`!).
   - Under **Dead lettering**, check **Enable dead lettering**, pick `orders-events-dlt`, max delivery attempts `5`, and click **Grant required roles** in the Console banner.
   - Under **Retry policy**, choose **Retry after exponential backoff delay** (`10s` min, `600s` max).

### B. `gcloud` CLI — Schema, Topic, DLT IAM, Filtered Push & BigQuery Subscription

```bash
PROJECT_ID=$(gcloud config get-value project)
PROJECT_NUMBER=$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")
PUBSUB_SA="service-${PROJECT_NUMBER}@gcp-sa-pubsub.iam.gserviceaccount.com"

# 1. Create Main Topic (with 7-day retention & US-only storage policy) and Dead-Letter Topic
gcloud pubsub topics create orders-events \
  --message-retention-duration=7d \
  --message-storage-policy-allowed-regions=us-central1

gcloud pubsub topics create orders-events-dlt
gcloud pubsub subscriptions create orders-events-dlt-sub --topic=orders-events-dlt

# 2. Create Authenticated Push Subscription to Cloud Run with Filter + DLT + Backoff
gcloud pubsub subscriptions create orders-worker-push \
  --topic=orders-events \
  --push-endpoint="https://order-worker-xyz-uc.a.run.app/pubsub" \
  --push-auth-service-account="sa-pubsub-invoker@${PROJECT_ID}.iam.gserviceaccount.com" \
  --message-filter='attributes.priority = "high"' \
  --ack-deadline=60 \
  --min-retry-delay=10s \
  --max-retry-delay=600s \
  --dead-letter-topic=orders-events-dlt \
  --max-delivery-attempts=5

# 3. CRITICAL: Grant Pub/Sub Service Agent DLT permissions!
gcloud pubsub topics add-iam-policy-binding orders-events-dlt \
  --member="serviceAccount:${PUBSUB_SA}" --role="roles/pubsub.publisher"
gcloud pubsub subscriptions add-iam-policy-binding orders-worker-push \
  --member="serviceAccount:${PUBSUB_SA}" --role="roles/pubsub.subscriber"

# 4. Create Zero-Code BigQuery Subscription (streams messages straight into BigQuery!)
gcloud pubsub subscriptions create orders-to-bigquery \
  --topic=orders-events \
  --bigquery-table="${PROJECT_ID}:analytics.raw_orders" \
  --write-metadata

# 5. Create Pull Subscription with Ordering Keys + Exactly-Once Delivery
gcloud pubsub subscriptions create orders-ledger-pull \
  --topic=orders-events \
  --enable-message-ordering \
  --enable-exactly-once-delivery \
  --ack-deadline=60

# 6. Publish a test message with attributes & ordering key
gcloud pubsub topics publish orders-events \
  --message='{"order_id":"ORD-1001","amount":149.99,"currency":"USD"}' \
  --attribute="priority=high,region=us-central1" \
  --ordering-key="ORD-1001"
```

### C. Terraform HCL — Topic, Schema, Push Sub with DLT & IAM

```hcl
resource "google_pubsub_topic" "orders" {
  name                       = "orders-events"
  message_retention_duration = "604800s" # 7 days

  message_storage_policy {
    allowed_persistence_regions = ["us-central1"]
  }
}

resource "google_pubsub_topic" "orders_dlt" {
  name = "orders-events-dlt"
}

resource "google_pubsub_subscription" "orders_push" {
  name                 = "orders-worker-push"
  topic                = google_pubsub_topic.orders.id
  ack_deadline_seconds = 60
  filter               = "attributes.priority = \"high\""

  push_config {
    push_endpoint = "${google_cloud_run_v2_service.order_worker.uri}/pubsub"
    oidc_token {
      service_account_email = google_service_account.pubsub_invoker.email
    }
  }

  dead_letter_policy {
    dead_letter_topic     = google_pubsub_topic.orders_dlt.id
    max_delivery_attempts = 5
  }

  retry_policy {
    minimum_backoff = "10s"
    maximum_backoff = "600s"
  }
}

resource "google_pubsub_topic_iam_member" "dlt_publisher" {
  topic  = google_pubsub_topic.orders_dlt.name
  role   = "roles/pubsub.publisher"
  member = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
}

resource "google_pubsub_subscription_iam_member" "dlt_subscriber" {
  subscription = google_pubsub_subscription.orders_push.name
  role         = "roles/pubsub.subscriber"
  member       = "serviceAccount:service-${data.google_project.current.number}@gcp-sa-pubsub.iam.gserviceaccount.com"
}
```

---

## ✅ 6. Production Best Practices & Anti-Patterns

- **Always Attach a Subscription to Every Dead-Letter Topic:** Messages forwarded to a DLT with *no attached subscription* are immediately dropped forever! Always create a retention-enabled Pull subscription (or Cloud Storage subscription) on every DLT and alert when `num_undelivered_messages > 0`.
- **Match Push Ack Deadline to Cloud Run Latency:** Default ack deadline is `10s`. If your Cloud Run handler takes `25s` to process a message, Pub/Sub assumes timeout at `10s` and immediately redelivers duplicates—set `--ack-deadline` above your p99 handler duration (up to `600s`).
- **Use Exponential Backoff on Push Subscriptions:** Immediate retries (`0s`) during a downstream Cloud SQL outage create a thundering herd that prevents recovery. Always configure `--min-retry-delay=10s --max-retry-delay=600s`.
- **Use BigQuery/GCS Subscriptions Before Building Dataflow Pipelines:** If you only need raw or schema-mapped ingestion into BigQuery/GCS without stateful window aggregations, native Pub/Sub BigQuery/GCS subscriptions eliminate 100% of Dataflow compute costs!

---

## 🔗 Related Resources
- [Cloud Pub/Sub Official Documentation](https://cloud.google.com/pubsub/docs/overview)
- [Pub/Sub Exactly-Once Delivery](https://cloud.google.com/pubsub/docs/exactly-once-delivery)
- [Pub/Sub BigQuery Subscriptions](https://cloud.google.com/pubsub/docs/bigquery)
- [Handling Message Failures with Dead-Letter Topics](https://cloud.google.com/pubsub/docs/handling-failures)

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Eventarc Event Driven Architecture Integration](./05-Eventarc-Event-Driven-Architecture-Integration.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
