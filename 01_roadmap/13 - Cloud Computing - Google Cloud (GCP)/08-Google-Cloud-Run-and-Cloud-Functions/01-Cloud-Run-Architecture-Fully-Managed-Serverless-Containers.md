# 01 - Cloud Run Architecture: Fully Managed Serverless Containers

> **Module**: Google Cloud Run & Cloud Functions  
> **Level**: Production & Deep-Dive  
> **Target Roles**: Cloud Architect, DevOps / Platform Engineer, Backend & SRE  

---

## 📌 Executive Summary

**Google Cloud Run** is a fully managed, serverless compute platform that executes stateless containers (and stateful-connected workloads via volumes/sidecars) directly on Google's **Borg** infrastructure with automatic horizontal scaling down to **zero instances** and up to **thousands of concurrent container instances** in seconds. Built on the open-source **Knative Serving** specification, Cloud Run eliminates cluster provisioning, node upgrades, and idle compute spend while allowing teams to package any language, runtime, system binary, or GPU-accelerated inference model inside an OCI/Docker container image.

---

## 🏗️ 1. Internal Architecture & Control Plane Mechanics

Cloud Run separates request ingress, autoscaling decisions, container sandboxing, and billing telemetry into a tightly integrated multi-layer architecture running atop Google Front End (GFE) and Borg:

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                         GOOGLE CLOUD RUN INTERNAL ARCHITECTURE                           │
│                                                                                          │
│  [ External / Internal Client ]                                                          │
│               │  HTTPS (HTTP/1.1, HTTP/2, gRPC, WebSockets)                              │
│               ▼                                                                          │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │  Google Front End (GFE) — Anycast Edge TLS Termination, DDoS Mitigation & IAM Auth │  │
│  └─────────────────────────────────────────┬──────────────────────────────────────────┘  │
│                                            │  Verify OIDC JWT / roles/run.invoker        │
│                                            ▼                                             │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │  Cloud Run Regional Control Plane & Request Queue / Autoscaler (Knative-based)     │  │
│  │  • Tracks in-flight request concurrency & CPU utilization per Revision             │  │
│  │  • Holds requests in buffer during cold start (scales 0 -> N instances)            │  │
│  │  • Enforces Traffic Split routing rules & Revision Tags                            │  │
│  └──────────────────┬──────────────────────────────────────┬──────────────────────────┘  │
│                     │                                      │                             │
│                     ▼ (Zone A)                             ▼ (Zone B / C)                │
│  ┌────────────────────────────────────────┐  ┌────────────────────────────────────────┐  │
│  │  Container Instance (gVisor / MicroVM) │  │  Container Instance (gVisor / MicroVM) │  │
│  │  ┌──────────────────────────────────┐  │  │  ┌──────────────────────────────────┐  │  │
│  │  │ Ingress Container (:8080 $PORT)  │  │  │  │ Ingress Container (:8080 $PORT)  │  │  │
│  │  │ (App: Go/Python/Node/Java/Rust)  │  │  │  │ (App: Go/Python/Node/Java/Rust)  │  │  │
│  │  └───────────────┬──────────────────┘  │  │  └───────────────┬──────────────────┘  │  │
│  │                  │ localhost           │  │                  │ localhost           │  │
│  │  ┌───────────────▼──────────────────┐  │  │  ┌───────────────▼──────────────────┐  │  │
│  │  │ Sidecar Container(s) (up to 9)   │  │  │  │ Sidecar Container(s) (up to 9)   │  │  │
│  │  │ (OTel Collector / Envoy / Proxy) │  │  │  │ (OTel Collector / Envoy / Proxy) │  │  │
│  │  └──────────────────────────────────┘  │  │  └──────────────────────────────────┘  │  │
│  │  [ In-Memory tmpfs | GCS FUSE | NFS ]  │  │  [ In-Memory tmpfs | GCS FUSE | NFS ]  │  │
│  └────────────────────────────────────────┘  └────────────────────────────────────────┘  │
│                                            │                                             │
│                     Direct VPC Egress / Cloud SQL Auth Proxy / Secret Manager            │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

### How Cloud Run Executes Containers Under the Hood
1. **Execution Environments (1st Gen vs. 2nd Gen):**
   - **First Generation (`gen1`):** Runs inside a lightweight **gVisor** user-space kernel sandbox. Provides ultra-fast cold starts, strict syscall isolation, and low overhead, but does not support full Linux syscall compatibility (no NFS mounts, limited `io_uring`/eBPF).
   - **Second Generation (`gen2` — Recommended Default):** Runs inside a **full Linux microVM sandbox** with complete Linux kernel compatibility, faster CPU & network throughput, native **Cloud Storage FUSE** and **Filestore NFS** volume mounts, and better performance for JVM, C++, and ML workloads.
2. **Container Contract:**
   - Every Cloud Run **Service** ingress container MUST listen for HTTP/1.1, HTTP/2, or gRPC traffic on `0.0.0.0:$PORT` (default `8080`, configurable).
   - Containers MUST be stateless across restarts — the writable filesystem is an **in-memory overlay** backed by RAM (writing large temp files consumes container memory quota and can trigger `OOMKilled`!).
   - On scale-down, Cloud Run sends `SIGTERM` and grants a **10-second grace period** to flush logs, close DB connections, and drain in-flight requests before `SIGKILL`.
3. **Regional Multi-Zone Redundancy:**
   - Every Cloud Run deployment is **regional** and automatically spreads container instances across **all Availability Zones** within that region at no extra charge, backed by a **99.95% monthly uptime SLA**.

---

## ⚙️ 2. Cloud Run Resource Models: Services vs. Jobs vs. Worker Pools

Modern Google Cloud Run supports three distinct workload models tailored to request-driven, batch, and continuous background processing:

| Dimension | Cloud Run Services | Cloud Run Jobs | Cloud Run Worker Pools |
| :--- | :--- | :--- | :--- |
| **Primary Workload** | Synchronous HTTP/gRPC APIs, Web apps, Webhooks, Eventarc targets | Batch processing, DB migrations, ETL, PDF/video rendering, Cron tasks | Continuous pull-based background consumers (Pub/Sub Pull, Kafka, RabbitMQ) |
| **Network Endpoint** | Assigned `*.run.app` HTTPS URL; listens on `$PORT` | **No HTTP endpoint**; executes entrypoint to exit code `0` | **No public HTTP endpoint**; outbound pull connections only |
| **Execution Lifetime** | Up to **60 minutes** per HTTP request | Up to **24 hours** (configurable up to 7 days in Preview/GA updates) per task | Long-lived continuous instances |
| **Scaling Trigger** | Incoming request concurrency & CPU utilization | Parallel array of `N` tasks (`--tasks 100 --parallelism 10`) | Manual instance count or queue-depth autoscaling |
| **Scale to Zero** | ✅ Yes (default `min-instances=0`) | ✅ Yes (billed strictly while tasks execute) | Optional (`0` or fixed steady-state fleet) |
| **Triggering Mechanism** | HTTPS, Cloud Load Balancer, Pub/Sub Push, Eventarc, Cloud Tasks | Cloud Scheduler, Cloud Workflows, Eventarc, `gcloud run jobs execute` | Pull client inside container consuming broker/queue |

---

## 💰 3. CPU Allocation Modes, Compute Limits & Pricing Architecture

One of the most critical architectural and FinOps decisions in Cloud Run is **Request-Based Billing (CPU allocated only during requests)** vs. **Instance-Based Billing (CPU always allocated)**.

### CPU Allocation Comparison

| Characteristic | Request-Based (`--cpu-throttling`, Default) | Instance-Based (`--no-cpu-throttling`) |
| :--- | :--- | :--- |
| **When CPU Is Allocated** | Only during startup, active request processing, and shutdown | 100% of container instance lifecycle (even between requests) |
| **Between Requests** | CPU is severely throttled (near 0%) — background threads stall! | Full CPU available for async queues, cache warming, OTel batch export |
| **Billing Model** | Billed per **100ms** of active request handling + per-request fee | Billed for entire lifetime of the instance (cheaper per vCPU-sec rate) |
| **Ideal For** | Bursty APIs, webhooks, microservices with intermittent traffic | High-throughput steady APIs (>60% utilization), background workers, sidecar telemetry |
| **Startup CPU Boost** | ✅ Supported (`--cpu-boost` temporarily doubles CPU during cold start) | ✅ Supported |

### Compute Quotas, Sidecars & GPU Acceleration (Production Reference)

| Specification | Cloud Run Standard Limit | Notes |
| :--- | :--- | :--- |
| **vCPU per Instance** | `0.08` to `8 vCPU` | Fractional CPU (`<1`) allowed only with concurrency=1 or request-based billing |
| **Memory per Instance** | `128 MiB` to `32 GiB` | Includes in-memory `/tmp` writable filesystem + shared `emptyDir` volumes |
| **GPU Attachment** | NVIDIA L4 (`24 GB VRAM`) | Available in supported regions; requires `min 4 vCPU` + `16 GiB RAM` + `no-cpu-throttling`; scales to zero in ~5s! |
| **Sidecar Containers** | Up to **10 containers** total (1 ingress + 9 sidecars) | Share `localhost` network namespace & in-memory volumes; define startup order via `depends_on` + health probes |
| **Request Timeout** | Default `300s`, Max **`3600s` (60 min)** | Supports HTTP/2 streaming, Server-Sent Events (SSE), and WebSockets |
| **Request / Response Size** | `32 MiB` (HTTP/1.1) / **Unlimited** (HTTP/2 streaming) | Use signed GCS URLs for large file uploads instead of buffering in memory |
| **Monthly Free Tier** | 2M requests, 180,000 vCPU-sec, 360,000 GiB-sec | Applied at Cloud Billing Account level in Tier 1 regions |

### Multi-Container Sidecar Architecture
Cloud Run natively supports the **Kubernetes multi-container pod pattern** via YAML (`service.yaml`) or Terraform:
- **Ingress Container:** The single container exposing `containerPort` (e.g., `8080`). Receives all external traffic.
- **Sidecar Containers:** Cannot expose external ports, but communicate with the ingress container over `127.0.0.1` and share `emptyDir` volumes. Common production sidecars include **OpenTelemetry Collector**, **Cloud SQL Auth Proxy**, **Nginx/Envoy reverse proxy**, and **Redis local cache**.
- **Startup Ordering:** Configure `startupProbe` on sidecars and `dependsOn` on the ingress container so the app never starts before its proxy/agent is healthy.

---

## 🛠️ 4. Foundation Step-by-Step Setup

### A. Google Cloud Console UI Setup
1. Open the [Google Cloud Console](https://console.cloud.google.com/) and navigate to **Cloud Run** (under *Serverless*).
2. Ensure the **Cloud Run Admin API** (`run.googleapis.com`) and **Artifact Registry API** (`artifactregistry.googleapis.com`) are enabled.
3. Click **Create Service** (or **Deploy Container → Service**):
   - **Container Image URL:** Select an image from Artifact Registry (e.g., `us-central1-docker.pkg.dev/PROJECT_ID/apps/orders-api:v1`) or connect a GitHub repository for continuous Cloud Build deployments.
   - **Service Name & Region:** e.g., `orders-api` in `us-central1`.
   - **Authentication:** Select **Require authentication** (IAM-protected) for internal APIs or **Allow unauthenticated invocations** for public APIs.
   - **CPU Allocation & Pricing:** Choose *CPU is only allocated during request processing* (Request-based) or *CPU is always allocated* (Instance-based), and check **Startup CPU boost**.
   - **Container(s), Volumes, Networking, Security:** Expand to configure `Execution environment: Second generation`, `Service Account` (use a dedicated least-privilege user-managed SA!), Memory/CPU limits, Secrets from Secret Manager, and Startup/Liveness probes.
4. Click **Create** and note the auto-provisioned TLS-secured `https://orders-api-<hash>-uc.a.run.app` URL.

### B. `gcloud` CLI Deployment (Service, Sidecar YAML & Batch Job)

```bash
# 1. Enable required APIs
gcloud services enable run.googleapis.com artifactregistry.googleapis.com

# 2. Deploy a hardened Gen2 Cloud Run Service with Startup CPU Boost & Dedicated SA
gcloud run deploy orders-api \
  --image="us-central1-docker.pkg.dev/${PROJECT_ID}/apps/orders-api:1.4.2" \
  --region="us-central1" \
  --execution-environment="gen2" \
  --cpu="2" \
  --memory="1Gi" \
  --cpu-boost \
  --cpu-throttling \
  --concurrency="80" \
  --timeout="300s" \
  --service-account="sa-orders-api@${PROJECT_ID}.iam.gserviceaccount.com" \
  --no-allow-unauthenticated \
  --set-env-vars="APP_ENV=production,LOG_LEVEL=INFO" \
  --set-secrets="DB_PASSWORD=orders-db-password:latest"

# 3. Deploy a Cloud Run Batch Job (e.g., nightly DB archival) and execute it
gcloud run jobs create nightly-archive-job \
  --image="us-central1-docker.pkg.dev/${PROJECT_ID}/jobs/archiver:1.0.0" \
  --region="us-central1" \
  --tasks="10" \
  --parallelism="5" \
  --max-retries="3" \
  --task-timeout="30m" \
  --cpu="2" \
  --memory="2Gi" \
  --service-account="sa-archiver@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud run jobs execute nightly-archive-job --region="us-central1" --wait
```

### C. Declarative Multi-Container Sidecar YAML (`service.yaml`)

```yaml
apiVersion: serving.knative.dev/v1
kind: Service
metadata:
  name: orders-api
  annotations:
    run.googleapis.com/launch-stage: GA
spec:
  template:
    metadata:
      annotations:
        run.googleapis.com/execution-environment: gen2
        run.googleapis.com/startup-cpu-boost: "true"
        run.googleapis.com/container-dependencies: '{"app":["otel-collector"]}'
    spec:
      serviceAccountName: sa-orders-api@PROJECT_ID.iam.gserviceaccount.com
      containers:
        - name: app
          image: us-central1-docker.pkg.dev/PROJECT_ID/apps/orders-api:1.4.2
          ports:
            - containerPort: 8080
          resources:
            limits:
              cpu: "1000m"
              memory: "1Gi"
          startupProbe:
            httpGet:
              path: /healthz
              port: 8080
            initialDelaySeconds: 2
            periodSeconds: 3
            failureThreshold: 5
          livenessProbe:
            httpGet:
              path: /livez
              port: 8080
            periodSeconds: 15
        - name: otel-collector
          image: us-docker.pkg.dev/cloud-ops-agents-artifacts/google-cloud-opentelemetry-collector/otelcol-google:latest
          resources:
            limits:
              cpu: "500m"
              memory: "256Mi"
          startupProbe:
            httpGet:
              path: /
              port: 13133
```

Deploy via: `gcloud run services replace service.yaml --region=us-central1`

### D. Production Terraform HCL (`google_cloud_run_v2_service`)

```hcl
resource "google_cloud_run_v2_service" "orders_api" {
  name                = "orders-api"
  location            = "us-central1"
  deletion_protection = true
  ingress             = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {
    execution_environment = "EXECUTION_ENVIRONMENT_GEN2"
    service_account       = google_service_account.orders_sa.email
    timeout               = "300s"
    max_instance_request_concurrency = 80

    scaling {
      min_instance_count = 1
      max_instance_count = 50
    }

    containers {
      name  = "app"
      image = "us-central1-docker.pkg.dev/${var.project_id}/apps/orders-api@sha256:3f8a9c..."

      ports {
        container_port = 8080
      }

      resources {
        limits = {
          cpu    = "2"
          memory = "1Gi"
        }
        cpu_idle          = true # Request-based billing
        startup_cpu_boost = true
      }

      env {
        name = "DB_PASSWORD"
        value_source {
          secret_key_ref {
            secret  = google_secret_manager_secret.db_pass.secret_id
            version = "latest"
          }
        }
      }

      startup_probe {
        http_get {
          path = "/healthz"
        }
        initial_delay_seconds = 2
        period_seconds        = 3
        failure_threshold     = 5
      }

      liveness_probe {
        http_get {
          path = "/livez"
        }
        period_seconds = 20
      }
    }
  }
}
```

---

## ✅ 5. Production Best Practices & Anti-Patterns

| Best Practice | Why It Matters in Production |
| :--- | :--- |
| **Pin Images by Immutable SHA256 Digest** | Deploying `:latest` prevents deterministic rollbacks and breaks Binary Authorization enforcement. Always deploy `@sha256:...`. |
| **Dedicated User-Managed Service Account** | Never run production services on the default Compute Engine SA (`PROJECT_NUMBER-compute@developer.gserviceaccount.com`), which carries overly broad `roles/editor` permissions. |
| **Use `google_cloud_run_v2_service` in Terraform** | The v2 API natively supports sidecars, Direct VPC Egress, GCS volume mounts, startup CPU boost, and cleaner HCL syntax compared to the legacy v1 Knative schema. |
| **Emit Structured JSON Logs to `stdout`/`stderr`** | Cloud Run automatically ingests JSON objects from `stdout` into Cloud Logging with parsed `severity`, `logging.googleapis.com/trace`, and custom fields—zero logging SDK required. |
| **Configure Startup + Liveness Probes** | Prevents cold-starting containers from receiving requests before DB pools initialize, and automatically replaces deadlocked containers. |
| **Avoid Writing Large Files to Disk** | The container root filesystem is stored in RAM! Stream large payloads directly to Cloud Storage or mount a **GCS FUSE** / **Filestore** volume in `gen2`. |

---

## 🔗 Related Resources
- [Cloud Run Official Documentation](https://cloud.google.com/run/docs)
- [Cloud Run Container Runtime Contract](https://cloud.google.com/run/docs/container-contract)
- [Cloud Run Execution Environments (Gen1 vs Gen2)](https://cloud.google.com/run/docs/about-execution-environments)
- [Cloud Run Multi-Container Sidecars](https://cloud.google.com/run/docs/deploying#sidecars)

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (07-Google-Kubernetes-Engine-GKE-Standard-and-Autopilot)](../07-Google-Kubernetes-Engine-GKE-Standard-and-Autopilot/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Cloud Run Revisions Traffic Splitting and Concurrency →](./02-Cloud-Run-Revisions-Traffic-Splitting-and-Concurrency.md) |
