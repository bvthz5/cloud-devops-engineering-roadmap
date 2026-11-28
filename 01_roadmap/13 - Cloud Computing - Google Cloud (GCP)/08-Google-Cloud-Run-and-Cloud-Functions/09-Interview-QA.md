# 09 - Interview Q&A: Google Cloud Run, Cloud Functions, Eventarc & Pub/Sub

> **Module**: Google Cloud Run & Cloud Functions  
> **Level**: Mid-Level to Principal / Staff GCP Cloud & DevOps Engineer  

---

### Q1. How does Cloud Run differ architecturally from GKE Autopilot, and when would you choose one over the other?
**Answer:**
- **Cloud Run** runs stateless containers directly on Google's managed Borg/Knative layer with **sub-second scale-to-zero**, per-100ms request billing, automatic HTTPS ingress, built-in traffic splitting, and zero Kubernetes API management.
- **GKE Autopilot** provides a **full Kubernetes API** (`StatefulSets`, `DaemonSets`, custom CRDs, Operators, Istio/Cloud Service Mesh, arbitrary TCP/UDP listeners, GPU node pools with custom topologies, persistent block disks, and complex multi-pod networking).
- **Decision Rule:** Choose **Cloud Run** first for HTTP/gRPC microservices, event-driven APIs, batch jobs (Cloud Run Jobs), and bursty workloads that benefit from scale-to-zero and zero K8s operational overhead. Choose **GKE Autopilot/Standard** when you require StatefulSets, raw non-HTTP TCP/UDP protocols, Kubernetes Operators (Kafka, Spark, ArgoCD), strict custom pod scheduling/affinity, or portability across clouds via pure K8s manifests.

---

### Q2. Explain the difference between Cloud Run Request-Based CPU Allocation (`--cpu-throttling`) and Instance-Based CPU Allocation (`--no-cpu-throttling`). When can request-based billing break an application?
**Answer:**
- With **Request-Based Billing (default)**, CPU is allocated ONLY during container startup, active request processing, and shutdown; you pay per 100ms of active request handling + per-request fees. Between requests, CPU is throttled to nearly zero.
- With **Instance-Based Billing (`--no-cpu-throttling`)**, CPU remains allocated 100% of the instance's lifetime at a lower per-vCPU-second unit price.
- **How Request-Based Breaks Apps:** Any asynchronous background work spawned after sending the HTTP response (async telemetry exporters, `asyncio.create_task` webhooks, local in-memory cache refreshers, gRPC bidirectional background heartbeats, or Pub/Sub Pull clients) **freezes mid-execution** as soon as the last HTTP request finishes! Always use `--no-cpu-throttling` (or Cloud Run Worker Pools) for continuous background work, or switch to `--no-cpu-throttling` when steady utilization exceeds ~60% because its unit vCPU rate is actually cheaper.

---

### Q3. Why is Cloud Run's Concurrency model (up to 1,000 reqs/instance) superior to traditional single-concurrency FaaS (Cloud Functions Gen 1 / AWS Lambda), and when should you intentionally lower concurrency to `1`?
**Answer:**
- Allowing `80–250` concurrent I/O-bound requests per container instance **dramatically reduces cold starts** (80 simultaneous users wake only 1 container instead of 80), **conserves database connections** via shared in-process connection pools, and **lowers cost** by overlapping network I/O wait time across requests.
- **When to lower concurrency to `1` (or `2–4`):**
  1. **CPU/GPU-intensive workloads** (video transcoding, ML inference, heavy PDF rendering) where sharing vCPU degrades tail latency (p99).
  2. **Non-thread-safe legacy libraries** or code storing per-request state in global/module-level variables (prevents cross-user data leaks!).
  3. **Memory-heavy per-request buffers** where concurrent requests would exceed the container memory limit (`OOMKilled`).

---

### Q4. Compare Direct VPC Egress vs. Serverless VPC Access Connectors in Cloud Run. What subnet sizing gotcha must you plan for with Direct VPC Egress?
**Answer:**
- **Serverless VPC Access Connector (legacy)** deploys a managed pool of `e2-*` GCE proxy VMs in a dedicated `/28` subnet; you pay 24/7 for at least 2 idle VMs, incur an extra network hop, and cannot apply per-service network tags.
- **Direct VPC Egress (recommended)** attaches Cloud Run instances directly onto a VPC subnet with **$0 idle VM cost**, higher throughput, lower latency, and support for **VPC Firewall Network Tags** per Cloud Run revision.
- **Subnet Sizing Gotcha:** Each Cloud Run instance consumes an IP address from the subnet, and during rolling deployments or rapid scaling bursts Cloud Run temporarily reserves **up to 2× peak instances** (plus IP cool-down buffer). Sizing a subnet as `/28` causes `IP_SPACE_EXHAUSTED` scaling failures—always allocate at least a `/26` for small services and `/22`–`/24` for high-scale production workloads.

---

### Q5. Your Cloud Run service sits behind a Global External Application Load Balancer with Cloud Armor WAF. A penetration tester bypassed your WAF completely. How did they do it, and how do you lock it down?
**Answer:**
- By default, Cloud Run sets `--ingress=all` and exposes a public `https://<service>-<hash>-<region>.a.run.app` URL directly on GFE. The pentester discovered the `*.run.app` hostname and sent attacks straight to it, bypassing the Load Balancer and Cloud Armor!
- **Fix (Two-Layer Lockdown):**
  1. Restrict Cloud Run ingress to **`--ingress=internal-and-cloud-load-balancing`** (`INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER`), which causes GFE to reject direct public requests to `*.run.app` with `404` while still allowing traffic routed via the Serverless NEG from your External ALB.
  2. Disable the default URL entirely using **`--no-default-url`** (`default_uri_disabled = true`).

---

### Q6. What are the architectural differences between Cloud Functions 1st Gen and 2nd Gen (Cloud Run Functions)? Name one IAM trap when migrating from Gen 1 to Gen 2.
**Answer:**
- **Gen 2 (Cloud Run Functions)** runs directly on **Cloud Run** + **Eventarc** + **Cloud Buildpacks**, giving it up to **1,000 concurrency** (vs 1 in Gen 1), **60-minute HTTP timeouts** (vs 9 min), **32 GiB RAM / 8 vCPU** (vs 8 GiB), native **immutable revisions & traffic splitting**, **Direct VPC Egress**, and **125+ Eventarc CloudEvents 1.0 triggers**.
- **Critical IAM Trap:** In Gen 1, HTTP/trigger invocation is authorized by `roles/cloudfunctions.invoker`. In **Gen 2**, because the underlying execution engine is Cloud Run, invocation is authorized by **`roles/run.invoker`** on the backing Cloud Run service! Granting only `roles/cloudfunctions.invoker` results in persistent `403 Forbidden` errors.

---

### Q7. How do you authenticate a Cloud Run Service A calling private Cloud Run Service B while ALSO forwarding an end-user's Firebase/Auth0 JWT to Service B?
**Answer:**
- Normally, Service A attaches a Google OIDC Identity Token in `Authorization: Bearer <OIDC_JWT>` so GFE verifies `roles/run.invoker`. If Service A also needs to send an end-user JWT, putting the end-user JWT in `Authorization` breaks IAM auth!
- **GCP Solution:** Put the Google-signed IAM OIDC token in the special header **`X-Serverless-Authorization: Bearer <OIDC_JWT>`** and keep the end-user's app JWT in **`Authorization: Bearer <END_USER_JWT>`**. GFE validates `X-Serverless-Authorization` for Cloud Run IAM, strips it before forwarding, and passes `Authorization` untouched to Service B's container!

---

### Q8. Explain why an Eventarc trigger watching BigQuery query events (`bigquery.jobs.insert`) might silently fail to invoke Cloud Run, and how Eventarc handles delivery failures.
**Answer:**
- BigQuery job execution logs are **Data Access Audit Logs**, which are **disabled by default** in GCP (only Admin Activity logs are enabled automatically). Unless Data Access logs (`DATA_READ` / `DATA_WRITE`) are explicitly enabled for `bigquery.googleapis.com` in IAM → Audit Logs, no Audit Log entries are written and Eventarc never fires.
- **Delivery Failures:** Eventarc transports events via a managed Cloud Pub/Sub push subscription with **at-least-once delivery**. Any non-`2xx` HTTP response from Cloud Run triggers exponential backoff retries. Your handler must be **idempotent** (using the CloudEvent `ce-id` header) and return `2xx` (after dead-lettering/logging) for unrecoverable bad payloads.

---

### Q9. How does Cloud Pub/Sub support both Fan-Out Broadcast and Competing Consumer Load Balancing simultaneously?
**Answer:**
- **Fan-Out:** Create **multiple subscriptions** on the same Topic (`sub-billing`, `sub-fraud`, `sub-analytics`). Pub/Sub delivers an independent copy of every message to each subscription.
- **Competing Consumers:** Connect **multiple worker instances** to the **same subscription** (`sub-billing`). Pub/Sub load-balances messages across those workers so each message is delivered to only one worker at a time (at-least-once). Combining both gives you horizontally scalable microservice fan-out with zero broker partitioning.

---

### Q10. When should you use Pub/Sub Exactly-Once Delivery, and what are its strict limitations?
**Answer:**
- Use **Exactly-Once Delivery** when redelivered messages cause costly side effects or when you want explicit server-side confirmation that an `ack` succeeded (e.g., financial event counters, quota decrements).
- **Strict Limitations:**
  1. Works ONLY on **Pull subscriptions** (NOT Push, BigQuery, or GCS subscriptions).
  2. Scoped to a **single region** (if a subscriber moves regions mid-ack, redelivery can still occur).
  3. Does NOT eliminate the need for **application/database idempotency**! If your worker writes `$100` to Cloud SQL and crashes 1ms *before* calling `ack()`, Pub/Sub's lease expires and legitimately redelivers the message to another worker.

---

### Q11. What happens when a message with an `ordering_key` fails processing in Pub/Sub, and what two IAM bindings are mandatory for Dead-Letter Topics to work?
**Answer:**
- When `--enable-message-ordering` is active and a message for `ordering_key="cust-42"` fails (`nack` or ack deadline expires), Pub/Sub **redelivers that message and pauses delivery of all subsequent messages for `"cust-42"`** to preserve strict FIFO order (other ordering keys proceed unaffected). Without a Dead-Letter Topic, a poison-pill message will permanently head-of-line block `"cust-42"`!
- **Two Mandatory DLT IAM Bindings** (granted to Google's managed Pub/Sub Service Agent `service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com`):
  1. `roles/pubsub.publisher` on the **Dead-Letter Topic**
  2. `roles/pubsub.subscriber` on the **Source Subscription**
  *(Plus attach at least one subscription to the DLT itself so dead-lettered messages aren't discarded!)*

---

### Q12. When should you pick Cloud Tasks instead of Cloud Pub/Sub?
**Answer:**
- Choose **Cloud Pub/Sub** for **decoupled event streaming**, many-to-many fan-out (publisher doesn't know or care who subscribes), high-volume telemetry ingestion, BigQuery/GCS direct streaming, and message replay (Seek/Retention).
- Choose **Cloud Tasks** for **explicit 1-to-1 invocation** where the caller controls **exact dispatch rate limits** (`maxDispatchesPerSecond` / `maxConcurrentDispatches` to protect a fragile third-party API or legacy DB), **scheduled future execution** (delay a task by 48 hours, up to 30 days), and **task name deduplication**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
