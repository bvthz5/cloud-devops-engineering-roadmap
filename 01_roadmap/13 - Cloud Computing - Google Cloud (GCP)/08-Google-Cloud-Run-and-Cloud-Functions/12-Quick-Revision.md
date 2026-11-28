# 12 - Quick Revision Cheat Sheet: Google Cloud Run, Cloud Functions, Eventarc & Pub/Sub

> **Module**: Google Cloud Run & Cloud Functions  
> **Use For**: Rapid interview prep, GCP Professional Cloud Architect/DevOps exam review, and day-to-day CLI reference.

---

## ⚡ 1. Core Serverless Services At-a-Glance

| Service | Workload Model | Max Timeout | Max Concurrency | Scale to Zero | Primary Invocation IAM Role |
| :--- | :--- | :--- | :--- | :---: | :--- |
| **Cloud Run Services** | Stateless HTTP/2, gRPC, WebSocket containers + up to 9 sidecars + L4 GPU | **60 min** | **1,000** reqs/inst | ✅ Yes | `roles/run.invoker` |
| **Cloud Run Jobs** | Parallel batch tasks (`--tasks N --parallelism M`), no HTTP port | **24 hrs** (up to 7d) | N/A (task exit 0) | ✅ Yes | `roles/run.invoker` (`jobs.run`) |
| **Cloud Run Functions (Gen 2)** | Source-deployed FaaS powered by Cloud Run + Buildpacks + Eventarc | **60 min** (HTTP) / **9–10 min** (Event) | **1,000** reqs/inst | ✅ Yes | **`roles/run.invoker`** *(NOT cloudfunctions.invoker!)* |
| **Cloud Functions (Gen 1)** | Legacy single-concurrency FaaS | **9 min** | **1** req/inst | ✅ Yes | `roles/cloudfunctions.invoker` |
| **Eventarc** | Standardized CNCF CloudEvents 1.0 routing (125+ GCP, Audit Log, 3rd-party sources) | Async (Pub/Sub transport) | Driven by target | ✅ Serverless | `roles/eventarc.eventReceiver` + target invoker |
| **Cloud Pub/Sub** | Global decoupled messaging & streaming (Pull, Push, BigQuery, GCS subs) | Ack deadline up to **600s** | Millions msg/sec | ✅ Serverless | `roles/pubsub.publisher` / `roles/pubsub.subscriber` |

---

## 🔧 2. Cloud Run Configuration & Quotas Matrix

| Parameter | Values / Limits | Exam & Production Key Fact |
| :--- | :--- | :--- |
| **Execution Environment** | `gen1` (gVisor) vs **`gen2`** (Full Linux microVM) | Use `gen2` for GCS FUSE/NFS mounts, full Linux syscalls, faster CPU/network. |
| **CPU Allocation** | `--cpu-throttling` (Request) vs `--no-cpu-throttling` (Instance) | Request-based throttles CPU to ~0 between requests (breaks background threads!). |
| **Startup CPU Boost** | `--cpu-boost` | Temporarily doubles CPU during container boot to slash cold starts 30–50%. |
| **Compute Ceiling** | Up to **8 vCPU**, **32 GiB RAM**, optional **NVIDIA L4 GPU** | Writable filesystem (`/tmp`) uses **container RAM**! |
| **Ingress Settings** | `all`, `internal-and-cloud-load-balancing`, `internal` | Behind Cloud Armor ALB, ALWAYS use `internal-and-cloud-load-balancing` + `--no-default-url`. |
| **VPC Egress** | **Direct VPC Egress** (preferred, $0 idle) vs VPC Connector | Size Direct VPC Egress subnet generously (2× peak instances; `/26` min, `/22` prod). |
| **Egress Routing** | `private-ranges-only` vs `all-traffic` | Use `all-traffic` + Cloud NAT when 3rd-party APIs require a **static egress IP**. |
| **Dual JWT Header** | `X-Serverless-Authorization` | Put IAM OIDC token here so GFE leaves app's `Authorization` JWT header intact! |

---

## 📨 3. Eventarc & Cloud Pub/Sub Rapid Matrix

| Feature | Exact Rule / Configuration |
| :--- | :--- |
| **Eventarc Audit Log Trap** | Admin Activity logs are always ON; **Data Access logs are OFF by default** and must be enabled in IAM → Audit Logs! |
| **Pub/Sub Fan-Out vs Queue** | Multiple Subscriptions on 1 Topic = **Fan-Out**; Multiple Workers on 1 Subscription = **Competing Consumers (Queue)**. |
| **Zero-Code Sinks** | Use **Pub/Sub BigQuery Subscription** or **Cloud Storage Subscription** instead of Dataflow when no transformation/windowing is required. |
| **Exactly-Once Delivery** | Supported on **Pull subscriptions ONLY** (single region); still implement downstream DB idempotency! |
| **Ordering Keys** | Publish to a **regional endpoint** with `ordering_key` + enable `--enable-message-ordering` on sub; pair with DLT to avoid head-of-line poison-pill stalls. |
| **Mandatory DLT IAM** | Grant `service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com`: 1) `roles/pubsub.publisher` on DLT, 2) `roles/pubsub.subscriber` on source sub, AND attach a sub to the DLT! |
| **Pub/Sub vs Cloud Tasks** | Pub/Sub = decoupled many-to-many streaming + replay (up to 31d). Cloud Tasks = explicit 1-to-1 dispatch with future scheduling (30d) + strict QPS rate limiting! |

---

## 💻 4. Essential `gcloud` CLI Cheat Sheet

```bash
# Deploy hardened Gen 2 Cloud Run service with Direct VPC Egress & Dark Canary Tag
gcloud run deploy my-api --region=us-central1 --image=IMAGE@sha256:DIGEST \
  --execution-environment=gen2 --cpu=2 --memory=1Gi --cpu-boost --concurrency=80 \
  --min-instances=1 --max-instances=50 --ingress=internal-and-cloud-load-balancing \
  --network=prod-vpc --subnet=run-subnet --vpc-egress=private-ranges-only \
  --tag=canary --no-traffic --no-allow-unauthenticated

# Canary Traffic Split & Instant Rollback
gcloud run services update-traffic my-api --region=us-central1 --to-tags=canary=10
gcloud run services update-traffic my-api --region=us-central1 --to-revisions=my-api-v1=100

# Deploy Gen 2 Cloud Run Function with GCS Eventarc Trigger
gcloud functions deploy fn-proc --gen2 --region=us-central1 --runtime=python312 \
  --entry-point=handler --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" \
  --trigger-event-filters="bucket=my-bucket"

# Create Authenticated Pub/Sub Push Subscription with Filter + DLT + Backoff
gcloud pubsub subscriptions create sub-push --topic=my-topic \
  --push-endpoint="https://svc.a.run.app/push" \
  --push-auth-service-account="sa-push@PROJ.iam.gserviceaccount.com" \
  --message-filter='attributes.env="prod"' --ack-deadline=60 \
  --dead-letter-topic=my-topic-dlt --max-delivery-attempts=5 \
  --min-retry-delay=10s --max-retry-delay=600s

# Replay Historical Pub/Sub Messages (Point-in-Time Recovery)
gcloud pubsub subscriptions seek sub-pull --time="2026-11-28T14:00:00Z"
```

---

## 📝 5. Top 10 Production & Exam Rules to Remember

1. **Never rely on the default Compute Engine SA** for Cloud Run/Functions—always attach a dedicated least-privilege user-managed Service Account.
2. **Gen 2 Cloud Functions enforce `roles/run.invoker`**, never `roles/cloudfunctions.invoker`.
3. **Never write outputs back into the same GCS bucket watched by an Eventarc/Function trigger** without strict prefix separation—it causes infinite billing loops!
4. **Always pin Cloud Run container images by `@sha256:` digest** in production for deterministic rollbacks and Binary Authorization compliance.
5. **Cloud Run returns `404` (not `403`)** when a request is rejected by `--ingress=internal` / `internal-and-cloud-load-balancing`.
6. **Cap `--max-instances`** mathematically (`max_instances × DB_pool_size < DB_max_connections`) so autoscaling never crashes Cloud SQL.
7. **Cloud Run containers MUST listen on `0.0.0.0:$PORT`** and be built for **`linux/amd64`** (avoid accidental Apple Silicon `arm64` pushes).
8. **All Eventarc and standard Pub/Sub consumers MUST be idempotent** (deduplicate via `ce-id` / `message_id`) because delivery is **at-least-once**.
9. **Enable `--min-instances=1` + `--cpu-boost`** to eliminate p99 cold-start spikes on customer-facing APIs while paying only discounted idle rates.
10. **Match Push `--ack-deadline` > p99 Cloud Run handler duration** to prevent duplicate parallel redeliveries while slow requests are still running.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (09-Google-Cloud-Build-and-Artifact-Registry) →](../09-Google-Cloud-Build-and-Artifact-Registry/01-Cloud-Build-Architecture-Build-Steps-and-cloudbuild-yaml.md) |
