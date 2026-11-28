# 02 - Cloud Run Revisions, Traffic Splitting and Concurrency

> **Module**: Google Cloud Run & Cloud Functions  
> **Level**: Production & Deep-Dive  
> **Target Roles**: SRE, DevOps Engineer, Cloud Architect  

---

## 📌 Executive Summary

Every configuration or container image change deployed to a Cloud Run Service creates an **immutable, point-in-time snapshot** called a **Revision**. Combined with **percentage-based traffic splitting**, **Revision Tags** for dark-launch testing, **per-instance multi-request concurrency (up to 1,000 requests/instance)**, and fine-grained **min/max instance autoscaling**, Cloud Run provides built-in progressive delivery (Canary & Blue-Green deployments) and instant zero-downtime rollbacks without needing an external service mesh or custom load balancer scripting.

---

## 🏗️ 1. Revision Immutability & Traffic Routing Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                 CLOUD RUN PROGRESSIVE DELIVERY & CONCURRENCY ENGINE                      │
│                                                                                          │
│  Production URL: https://checkout-api-xyz-uc.a.run.app                                   │
│  Tagged Dark URL: https://canary---checkout-api-xyz-uc.a.run.app  (0% prod traffic!)     │
│                                      │                                                   │
│                                      ▼                                                   │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │                       Cloud Run Traffic Router (GFE Layer)                         │  │
│  │   • 90% Production Traffic ──────────────────────► Revision: checkout-api-00042    │  │
│  │   • 10% Canary Traffic     ──────────┐             (v2.3.0 — Stable Baseline)      │  │
│  │   • Tag "canary---" URL    ──────────┼───────────► Revision: checkout-api-00043    │  │
│  │   • Tag "blue---"   URL    ──────────┘             (v2.4.0 — New Release)          │  │
│  └──────────────────────────────────────┬─────────────────────────────────────────────┘  │
│                                         │                                                │
│                                         ▼                                                │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │             Instance Autoscaler & Request Concurrency Multiplexer                  │  │
│  │                                                                                    │  │
│  │   Concurrency Limit = 80 req/instance   |   Target Utilization ≈ 60% (~48 reqs)    │  │
│  │   ┌───────────────────────────┐    ┌───────────────────────────┐                   │  │
│  │   │ Instance #1 (Warm / Min)  │    │ Instance #2 (Autoscale)   │                   │  │
│  │   │ [Req1][Req2]...[Req48]    │    │ [Req49]...[Req75]         │                   │  │
│  │   │ Shared DB Pool (20 conn)  │    │ Shared DB Pool (20 conn)  │                   │  │
│  │   └───────────────────────────┘    └───────────────────────────┘                   │  │
│  └────────────────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🔄 2. Immutable Revisions & Deployment Patterns

### What Triggers a New Revision?
A new immutable Revision is created whenever you modify any **Revision-level template setting**:
- Container image URI or digest
- Environment variables or Secret Manager version references
- CPU / Memory limits, Execution Environment (`gen1`/`gen2`), or Concurrency
- Timeout, Service Account, VPC egress configuration, or mounted Volumes

> **Key Rule:** Modifying **Service-level** settings (such as Traffic Split percentages, IAM policies, or Ingress restrictions) does **NOT** create a new Revision.

### Built-In Deployment Strategies

| Strategy | How It Works in Cloud Run | Command Pattern | Best Use Case |
| :--- | :--- | :--- | :--- |
| **Gradual Canary Rollout** | Deploy new Revision with `--no-traffic`, assign `--tag=canary`, run smoke tests against `https://canary---<service>`, then shift `10% -> 50% -> 100%`. | `gcloud run services update-traffic --to-revisions=rev-2=10,rev-1=90` | High-traffic APIs requiring SLO verification before full exposure |
| **Blue-Green Cutover** | Deploy `green` Revision with `--no-traffic --tag=green`. Run full integration suite against `green---` URL, then atomically shift `100%` traffic from `blue` to `green`. | `gcloud run services update-traffic --to-tags=green=100` | Breaking schema/UI transitions needing instant atomic switchover |
| **Instant Rollback** | Shift `100%` traffic back to a previously known-good immutable Revision in <2 seconds (no image rebuild required!). | `gcloud run services update-traffic --to-revisions=rev-1=100` | Emergency incident mitigation when p99 errors spike |
| **Tag-Based Preview Environments** | Each PR deploys a tagged Revision (`--tag=pr-142 --no-traffic`) receiving 0% prod traffic, automatically testable at `https://pr-142---...`. | `gcloud run deploy --tag=pr-142 --no-traffic` | QA validation of feature branches without spinning up separate services |

> **Important Traffic Split Detail:** Cloud Run splits traffic **probabilistically per request** (not sticky sessions). Two consecutive requests from the same client may hit different revisions during a 50/50 split. Always design APIs and frontend assets to be backward-compatible across adjacent revisions!

---

## ⚡ 3. Concurrency Mechanics (Up to 1,000 Requests/Instance)

Unlike traditional FaaS platforms (AWS Lambda or Cloud Functions Gen1) that strictly isolate **1 request per container instance**, Cloud Run defaults to **80 concurrent requests per container instance** (configurable from **1 to 1,000**).

### Why Concurrency Is a Massive Advantage
1. **Dramatically Fewer Cold Starts:** If 60 concurrent users hit your API simultaneously with `concurrency=80`, Cloud Run serves all 60 requests on **1 single container instance** instead of cold-starting 60 separate containers!
2. **Database Connection Pooling:** A single Go/Node.js/Java container shares one connection pool across 80 concurrent requests, protecting Cloud SQL/PostgreSQL from connection exhaustion (`max_connections`).
3. **Lower Cost:** I/O-bound workloads (waiting on DB queries, external REST APIs, Redis) multiplex dozens of requests onto the same billed vCPU-seconds.

### Tuning Concurrency by Runtime & Workload Profile

| Runtime / Workload | Recommended Concurrency | Reasoning |
| :--- | :--- | :--- |
| **Go / Rust / Node.js (Async I/O APIs)** | `80 – 250` (up to `1000` for ultra-lightweight proxies) | Event loops / goroutines multiplex hundreds of I/O-bound requests with tiny memory overhead per request. |
| **Java Spring Boot / .NET (Multi-Threaded)** | `40 – 100` | Match container thread pool (`server.tomcat.threads.max`) and JVM heap sizing to concurrency. |
| **Python (Gunicorn / Uvicorn)** | `10 – 80` (depends on workers) | With sync Flask/Gunicorn (`4 workers`), set concurrency `4–8`; with async FastAPI/Uvicorn, `40–80` works cleanly. |
| **CPU-Bound / ML Inference / FFmpeg / PDF** | `1 – 4` | High CPU contention causes tail-latency (p99) spikes if multiple heavy jobs share 1–2 vCPUs. |
| **Legacy Non-Thread-Safe Code (e.g., PHP CGI, global mutable state)** | `1` | Strictly isolates each request to prevent race conditions and cross-request data leaks. |

> **Autoscaling Target Math:** Cloud Run targets approximately **60% CPU utilization** and starts scaling out *before* an instance hits 100% of its `max-concurrency` threshold (scaling headroom) so sudden traffic surges don't wait on cold starts.

---

## 🚀 4. Min Instances, Max Instances & Cold Start Mitigation

### Scaling Bounds Comparison

| Setting | Default | Maximum | Purpose & Operational Impact |
| :--- | :--- | :--- | :--- |
| **`--min-instances`** | `0` (Scale to Zero) | `1,000` | Keeps `N` warm container instances continuously initialized to **eliminate cold starts**. Billed at a heavily discounted **idle instance rate** when `--cpu-throttling` is enabled (request-based billing)! |
| **`--max-instances`** | `100` | `1,000` (higher via quota) | **Hard blast-radius & cost cap!** Protects downstream databases (e.g., Cloud SQL with `max_connections=500`) from being overwhelmed during DDoS or traffic spikes. Requests beyond capacity receive HTTP `429 Too Many Requests` after queue timeout. |

### The 6-Point Cold Start Elimination Playbook
When scaling from `0 → 1` (or during sudden spikes beyond warm instances), a cold start includes: *container image pull/streaming + microVM boot + language runtime initialization + app startup probe*. Mitigate cold starts using:

1. **Enable Startup CPU Boost (`--cpu-boost`):** Automatically allocates up to **2× CPU (minimum 4 vCPU boost ceiling)** strictly during container startup (up to 10s after readiness) — cuts Java/Spring/Node.js cold starts by **30–50%** with negligible cost impact!
2. **Keep Baseline `--min-instances=1` (or `2` for multi-zone HA):** Eliminates 99%+ of steady-state cold starts while paying only the discounted idle memory/CPU rate.
3. **Slim Down Container Images:** Use multi-stage Docker builds with **Distroless** (`gcr.io/distroless/static-debian12`) or Alpine base images. Note: Cloud Run uses **image streaming** from Artifact Registry (same region!), so co-locating Artifact Registry in the same region as Cloud Run dramatically accelerates image pulls.
4. **Lazy-Load Heavy Dependencies:** Initialize non-critical SDK clients lazily instead of synchronously at process boot; keep global read-only connection pools initialized outside request handlers.
5. **Optimize Runtime Boot:** For Java, use **GraalVM Native Image**, **CRaC**, or **AppCDS** (`-XX:TieredStopAtLevel=1` for short-lived scale-to-zero APIs); for Python, avoid importing `pandas`/`scipy` at module top-level if only one route needs them.
6. **Tune Concurrency Higher:** Higher safe concurrency reduces how often Cloud Run must spin up additional instances under load.

---

## 🛠️ 5. Foundation Step-by-Step Setup

### A. Google Cloud Console UI — Canary Traffic Split & Revision Tagging
1. Open **Cloud Run → Select Service (`orders-api`) → Revisions** tab.
2. Click **Edit & Deploy New Revision**:
   - Update the container image to `:v2.0.0`.
   - Scroll to **Autoscaling** → set `Minimum number of instances: 1`, `Maximum number of instances: 50`, `Maximum concurrent requests per instance: 80`.
   - **Uncheck** *"Serve this revision immediately"* (deploys with 0% traffic!).
   - Click **Deploy**.
3. On the **Revisions** tab, click **Manage Traffic**:
   - Assign Revision Tag `canary` to `orders-api-00002` at `0%` traffic first. Click **Save**.
   - Test `https://canary---orders-api-<hash>-uc.a.run.app/healthz`.
   - Return to **Manage Traffic**, shift `10%` to `orders-api-00002` and `90%` to `orders-api-00001`. Click **Save**.
   - Monitor Cloud Monitoring error rates and p99 latency per revision (`revision_name` label!). Once verified, promote `orders-api-00002` to `100%`.

### B. `gcloud` CLI — End-to-End Blue-Green & Canary Workflow

```bash
REGION="us-central1"
SERVICE="checkout-api"

# 1. Deploy new revision v2 with ZERO live traffic and a dedicated "canary" tag
gcloud run deploy "${SERVICE}" \
  --region="${REGION}" \
  --image="us-central1-docker.pkg.dev/${PROJECT_ID}/apps/${SERVICE}:v2.0.0" \
  --revision-suffix="v2-0-0" \
  --tag="canary" \
  --no-traffic \
  --min-instances="1" \
  --max-instances="40" \
  --concurrency="80" \
  --cpu-boost

# 2. Fetch the isolated canary URL and run smoke tests before any user sees it
CANARY_URL=$(gcloud run services describe "${SERVICE}" \
  --region="${REGION}" \
  --format="value(status.traffic.filter(tag:canary).url)")
echo "Testing dark canary endpoint: ${CANARY_URL}"
curl -fsS -H "Authorization: Bearer $(gcloud auth print-identity-token)" "${CANARY_URL}/healthz"

# 3. Begin progressive canary rollout: 10% to canary, 90% to previous stable revision
gcloud run services update-traffic "${SERVICE}" \
  --region="${REGION}" \
  --to-tags="canary=10"

# 4. Inspect live traffic split
gcloud run services describe "${SERVICE}" \
  --region="${REGION}" \
  --format="table(status.traffic[].revisionName, status.traffic[].tag, status.traffic[].percent, status.traffic[].url)"

# 5a. If healthy -> Promote canary to 100%
gcloud run services update-traffic "${SERVICE}" \
  --region="${REGION}" \
  --to-latest

# 5b. OR if p99 latency/5xx spikes -> Instant Rollback to stable revision
gcloud run services update-traffic "${SERVICE}" \
  --region="${REGION}" \
  --to-revisions="${SERVICE}-v1-9-0=100"
```

### C. Terraform HCL — Traffic Splitting & Scaling Bounds

```hcl
resource "google_cloud_run_v2_service" "checkout_api" {
  name     = "checkout-api"
  location = "us-central1"

  template {
    revision                         = "checkout-api-v2-0-0"
    max_instance_request_concurrency = 80

    scaling {
      min_instance_count = 2
      max_instance_count = 40
    }

    containers {
      image = "us-central1-docker.pkg.dev/${var.project_id}/apps/checkout-api@sha256:9b1c2d..."
      resources {
        limits            = { cpu = "2", memory = "1Gi" }
        startup_cpu_boost = true
      }
    }
  }

  # Explicit Canary Split: 90% stable revision + 10% new tagged revision
  traffic {
    type     = "TRAFFIC_TARGET_ALLOCATION_TYPE_REVISION"
    revision = "checkout-api-v1-9-0"
    percent  = 90
    tag      = "stable"
  }

  traffic {
    type     = "TRAFFIC_TARGET_ALLOCATION_TYPE_REVISION"
    revision = "checkout-api-v2-0-0"
    percent  = 10
    tag      = "canary"
  }
}
```

---

## ✅ 6. Production Best Practices & Anti-Patterns

- **Calculate `max-instances × DB_pool_size < DB_max_connections`:** If each Cloud Run instance opens a pool of 10 Postgres connections and your Cloud SQL instance allows 500 connections, cap `--max-instances=40` (400 connections max, leaving 100 for admin/migrations/failover).
- **Avoid `--min-instances` on Unused Tagged Revisions:** If you set `min-instances=2` on Revision A and later shift 100% traffic to Revision B while keeping a traffic tag on Revision A, Revision A's `min-instances` can still incur idle costs until you clear its tag or set its min-instances to `0`!
- **Combine with Cloud Deploy for Automated Canary Verification:** Rather than running manual `update-traffic` scripts, use **Google Cloud Deploy** to orchestrate automated `10% -> verify -> 50% -> verify -> 100%` Cloud Run rollouts with automatic rollback.
- **Avoid `--revision-suffix` Collisions:** Always include a git short SHA or build ID in `--revision-suffix` (e.g., `v2-4-${SHORT_SHA}`) because deploying with an already-existing revision name fails if the spec differs.

---

## 🔗 Related Resources
- [Managing Cloud Run Revisions](https://cloud.google.com/run/docs/managing/revisions)
- [Rollouts, Rollbacks, and Traffic Migration](https://cloud.google.com/run/docs/rollouts-rollbacks-traffic-migration)
- [Setting Maximum Concurrency per Instance](https://cloud.google.com/run/docs/configuring/concurrency)
- [General Development Tips & Cold Start Optimization](https://cloud.google.com/run/docs/tips/general)

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Cloud Run Architecture Fully Managed Serverless Containers](./01-Cloud-Run-Architecture-Fully-Managed-Serverless-Containers.md) | [Index](../../../README.md) | [03 - Cloud Run Networking VPC Connector Custom Domains and IAM →](./03-Cloud-Run-Networking-VPC-Connector-Custom-Domains-and-IAM.md) |
