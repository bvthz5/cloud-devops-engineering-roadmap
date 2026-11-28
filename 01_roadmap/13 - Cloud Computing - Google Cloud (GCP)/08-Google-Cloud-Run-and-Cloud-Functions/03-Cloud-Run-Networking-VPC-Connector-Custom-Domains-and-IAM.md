# 03 - Cloud Run Networking: VPC Connector, Custom Domains and IAM

> **Module**: Google Cloud Run & Cloud Functions  
> **Level**: Production & Deep-Dive  
> **Target Roles**: Cloud Network Engineer, Security Architect, DevOps Engineer  

---

## 📌 Executive Summary

By default, every Cloud Run service gets a publicly reachable HTTPS endpoint (`*.run.app`) and routes outbound traffic over Google's public internet pool. In enterprise production environments, however, services must **restrict ingress** strictly to private VPC networks or a Global External Application Load Balancer (with Cloud Armor WAF), **route egress privately** to internal Cloud SQL, Memorystore Redis, GKE pods, or on-premises mainframes over Cloud Interconnect, bind **enterprise custom domains**, and enforce **zero-trust service-to-service IAM authentication (`roles/run.invoker`)** via Google-signed OIDC identity tokens.

---

## 🏗️ 1. Complete Cloud Run Ingress & Egress Network Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                     ENTERPRISE CLOUD RUN NETWORK & IAM ARCHITECTURE                      │
│                                                                                          │
│   INGRESS PATHS                                                                          │
│   ─────────────                                                                          │
│   [ Public Internet ]                                                                    │
│          │                                                                               │
│          ▼                                                                               │
│   ┌──────────────────────────────────────────┐                                           │
│   │ Global External Application LB +         │   Custom Domain: api.corp.example.com     │
│   │ Cloud Armor WAF + Cloud CDN + Managed SSL│   (Serverless NEG -> Cloud Run)           │
│   └────────────────────┬─────────────────────┘                                           │
│                        │  Ingress Setting: internal-and-cloud-load-balancing             │
│                        ▼                                                                 │
│   ┌───────────────────────────────────────────────────────────────────────────────────┐  │
│   │  Cloud Run Service (orders-api)                                                   │  │
│   │  IAM Gate: GFE validates OIDC Bearer Token -> requires roles/run.invoker          │  │
│   │  (Or Public API: allUsers -> roles/run.invoker + App JWT / IAP / API Gateway)     │  │
│   └────────────────────────────────────────┬──────────────────────────────────────────┘  │
│                                            │                                             │
│   EGRESS PATHS                             ▼                                             │
│   ────────────              ┌─────────────────────────────────────────┐                  │
│                             │ Direct VPC Egress (Recommended!)        │                  │
│                             │  (OR Legacy Serverless VPC Connector)   │                  │
│                             │  Subnet: 10.20.0.0/22 (RFC 1918)        │                  │
│                             └───────┬───────────────────────┬─────────┘                  │
│                                     │                       │                            │
│                 private-ranges-only │                       │ all-traffic                │
│                                     ▼                       ▼                            │
│   ┌───────────────────────────────────────────┐   ┌───────────────────────────────────┐  │
│   │ Private VPC Destinations (Zero Public IP) │   │ Cloud Router + Cloud NAT          │  │
│   │ • Memorystore Redis (10.30.0.5)           │   │ (Static External Egress IP for    │  │
│   │ • Cloud SQL Private IP (10.40.0.3)        │   │  3rd-party IP allowlisting!)      │  │
│   │ • Internal GKE ILB / On-Prem Interconnect │   └───────────────────────────────────┘  │
│   └───────────────────────────────────────────┘                                          │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🚪 2. Ingress Control Settings (Network Layer Perimeter)

Cloud Run evaluates **Ingress controls** *before* IAM authentication, blocking unauthorized network origins at the GFE edge:

| Ingress Setting (`--ingress`) | Public Internet `*.run.app` | External Cloud Load Balancer | Same-Project / VPC-SC VPC & Shared VPC | Cloud Pub/Sub, Workflows, Eventarc |
| :--- | :---: | :---: | :---: | :---: |
| **`all`** *(Default)* | ✅ Allowed | ✅ Allowed | ✅ Allowed | ✅ Allowed |
| **`internal-and-cloud-load-balancing`** | ❌ Blocked (`404`) | ✅ Allowed (via Serverless NEG) | ✅ Allowed | ✅ Allowed |
| **`internal`** | ❌ Blocked (`404`) | ❌ Blocked | ✅ Allowed (via Private Google Access / Internal LB) | ✅ Allowed (same project / VPC-SC) |

> **Production Security Rule:** Never leave public-facing Cloud Run services behind Cloud Armor set to `--ingress=all`! An attacker can discover and hit the raw `*.run.app` URL directly, **completely bypassing Cloud Armor WAF**. Always set `--ingress=internal-and-cloud-load-balancing` (and optionally disable the default `*.run.app` URL via `--no-default-url`).

---

## 🌐 3. Outbound VPC Connectivity: Direct VPC Egress vs. Serverless VPC Access Connector

To reach private RFC 1918 resources (Memorystore Redis, Private Cloud SQL, Private GKE services, Shared VPC hosts, or on-premises networks via Cloud VPN/Interconnect), Cloud Run offers two egress architectures:

| Feature / Dimension | Direct VPC Egress *(Modern Default)* | Serverless VPC Access Connector *(Legacy)* |
| :--- | :--- | :--- |
| **How It Works** | Attaches Cloud Run instances **directly to a VPC subnet** (no intermediary proxy VMs!) | Spins up a managed fleet of `e2-micro`/`e2-standard-4` proxy GCE VMs in a dedicated `/28` subnet |
| **Idle Cost** | **$0 extra infrastructure cost** (no proxy VMs running 24/7!) | Always billed for at least **2× GCE VMs** (`min_instances=2`) 24/7 even at zero traffic |
| **Throughput & Latency** | Higher bandwidth, **lower latency** (eliminates extra network hop) | Bottlenecked by connector VM size & max instances (200–1000 Mbps/instance) |
| **VPC Firewall Tags** | ✅ Supports **Network Tags** directly on Cloud Run revisions for granular firewall rules! | ❌ Firewall rules must match the entire `/28` connector subnet CIDR |
| **Subnet Sizing** | Requires a dedicated or shared subnet sized for peak instances (**`/26` minimum**, `/22` recommended; 1 IP per instance × 2 during rollout) | Dedicated unused **`/28` subnet** per connector |
| **Shared VPC Support** | ✅ Native (Host Project subnet with `roles/compute.networkUser` for Cloud Run Service Agent) | ✅ Supported (requires connector in Host or Service project) |
| **When to Use** | **All new production Cloud Run workloads** | Legacy environments with strict `/28` IP scarcity or older Terraform modules |

### Egress Routing Modes (`--vpc-egress`)
- **`private-ranges-only` (Default):** Routes only RFC 1918 (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`) and RFC 6598 traffic through your VPC; internet traffic exits directly via Google's network (avoids Cloud NAT charges!).
- **`all-traffic`:** Forces **100% of outbound traffic** through your VPC. Required when:
  1. Calling third-party banking/partner APIs that require a **static allowlisted outbound IP** (via **Cloud NAT**).
  2. Routing all outbound traffic through a **Cloud Next Generation Firewall / NVA inspection appliance** or VPC Service Controls perimeter.

> **Special Note on Cloud SQL:** Cloud Run has a built-in **Cloud SQL Auth Proxy** (`--add-cloudsql-instances=PROJECT:REGION:INSTANCE`) that connects via Unix domain socket (`/cloudsql/...`) over IAM-authenticated TLS. For **Private IP-only Cloud SQL**, you MUST combine `--add-cloudsql-instances` (or direct private IP connection) with **Direct VPC Egress** into the VPC peered with Cloud SQL!

---

## 🌍 4. Custom Domains: Global Application Load Balancer vs. Domain Mapping

| Dimension | Global External Application LB + Serverless NEG *(Enterprise Standard)* | Cloud Run Built-In Domain Mapping *(Legacy / Simple)* |
| :--- | :--- | :--- |
| **Global Anycast IP & Multi-Region Failover** | ✅ Single Global IP routes to nearest healthy regional Cloud Run backend | ❌ Single region only; no automatic cross-region failover |
| **Cloud Armor WAF & DDoS Protection** | ✅ Full OWASP WAF, rate limiting, geo-blocking, Adaptive Protection | ❌ Not supported |
| **Cloud CDN & URL Path Routing** | ✅ Route `/api/*` → Service A, `/static/*` → GCS Bucket, `/auth/*` → Service B | ❌ 1:1 domain-to-service only |
| **Identity-Aware Proxy (IAP)** | ✅ Zero-trust SSO enforcement at LB layer | ❌ Not supported |
| **Regional Availability** | All GCP regions | Limited subset of regions; slower TLS cert provisioning |
| **Cost** | Load Balancer forwarding rule (~$18/mo base + data processing) | Free |

---

## 🔐 5. Cloud Run IAM & Zero-Trust Service-to-Service Authentication

Cloud Run separates **Control Plane IAM** (deploying/managing services) from **Data Plane IAM** (invoking HTTP endpoints):

| IAM Role | Scope | Capabilities |
| :--- | :--- | :--- |
| **`roles/run.invoker`** | Data Plane | Grants permission to send HTTPS requests to a private Cloud Run service (`run.routes.invoke`). Granting to `allUsers` makes the service public. |
| **`roles/run.developer`** | Control Plane | Deploy, update, and delete Cloud Run services and jobs (requires `roles/iam.serviceAccountUser` on the runtime SA!). |
| **`roles/run.admin`** | Control Plane | Full administrative control including IAM policy changes (`setIamPolicy`) on Cloud Run services. |
| **`roles/run.viewer`** | Read-Only | View service configurations, revisions, and status (cannot invoke endpoints unless `roles/run.invoker` is also granted). |

### How Service-to-Service Zero-Trust Auth Works (Zero Static Secrets!)
When **Service A** (Cloud Run, GKE Workload Identity, or GCE) calls private **Service B** (`--no-allow-unauthenticated`):
1. **Service A** requests a Google-signed **OIDC Identity Token** from the local GCE Metadata Server (`http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=https://service-b-xyz.a.run.app`).
2. **Service A** sends the HTTPS request to **Service B** with header `Authorization: Bearer <OIDC_JWT>`.
3. **Google Front End (GFE)** intercepts the request *before it ever reaches Service B's container*, cryptographically verifies the JWT signature and `aud` claim, and checks whether Service A's Service Account holds `roles/run.invoker` on Service B.
4. Unauthorized requests are dropped at the edge with `HTTP 403 Forbidden` (or `401`) — **zero compute cost incurred by Service B!**

---

## 🛠️ 6. Foundation Step-by-Step Setup

### A. Google Cloud Console UI — Direct VPC Egress + Internal LB Ingress
1. Navigate to **VPC Network → Subnets** and ensure a subnet exists in `us-central1` (e.g., `subnet-cloudrun-egress`, CIDR `10.20.0.0/22`, **Private Google Access: On**).
2. Navigate to **Cloud Run → `orders-api` → Networking** tab:
   - Under **Ingress Control**, choose **Internal** → check **Allow traffic from external Application Load Balancers**.
   - Click **Edit & Deploy New Revision → Networking**:
     - Select **Connect to a VPC for outbound traffic** → choose **Send traffic directly to a VPC (Direct VPC egress)**.
     - Select Network `prod-vpc`, Subnet `subnet-cloudrun-egress`, Network Tag `cloudrun-orders`, and Routing: `Route only requests to private IPs to the VPC` (or `Route all traffic to the VPC` if using Cloud NAT).
3. Navigate to **Network Services → Load Balancing → Create Load Balancer → Application Load Balancer (HTTP/S)** → External Global → Backend Service → Backend Type: **Serverless network endpoint group** → select `orders-api` → attach Google-managed SSL certificate for `api.example.com` and a Cloud Armor policy.

### B. `gcloud` CLI — Direct VPC Egress, Private Ingress & IAM Service-to-Service Auth

```bash
PROJECT_ID=$(gcloud config get-value project)
REGION="us-central1"

# 1. Deploy private backend service with Direct VPC Egress & Internal-only ingress
gcloud run deploy billing-internal \
  --region="${REGION}" \
  --image="us-central1-docker.pkg.dev/${PROJECT_ID}/apps/billing:v1" \
  --service-account="sa-billing@${PROJECT_ID}.iam.gserviceaccount.com" \
  --ingress="internal" \
  --no-allow-unauthenticated \
  --network="prod-vpc" \
  --subnet="subnet-cloudrun-egress" \
  --vpc-egress="private-ranges-only" \
  --network-tags="cloudrun-billing"

# 2. Grant ONLY the orders-api Service Account permission to invoke billing-internal
gcloud run services add-iam-policy-binding billing-internal \
  --region="${REGION}" \
  --member="serviceAccount:sa-orders-api@${PROJECT_ID}.iam.gserviceaccount.com" \
  --role="roles/run.invoker"

# 3. Create a Serverless NEG to attach a public-facing service behind Global External ALB
gcloud compute network-endpoint-groups create neg-orders-api \
  --region="${REGION}" \
  --network-endpoint-type="serverless" \
  --cloud-run-service="orders-api"

# 4. Test an authenticated Cloud Run call locally using your own Google Identity Token
SERVICE_URL=$(gcloud run services describe billing-internal --region="${REGION}" --format="value(status.url)")
curl -H "Authorization: Bearer $(gcloud auth print-identity-token)" "${SERVICE_URL}/api/v1/status"
```

### C. Terraform HCL — Direct VPC Egress, Serverless NEG & IAM Invoker Binding

```hcl
resource "google_cloud_run_v2_service" "orders_api" {
  name     = "orders-api"
  location = "us-central1"
  ingress  = "INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER"

  template {
    service_account = google_service_account.orders_sa.email

    vpc_access {
      egress = "ALL_TRAFFIC" # Force through Cloud NAT for static outbound IP
      network_interfaces {
        network    = google_compute_network.prod_vpc.name
        subnetwork = google_compute_subnetwork.cloudrun_subnet.name
        tags       = ["cloudrun-orders"]
      }
    }

    containers {
      image = "us-central1-docker.pkg.dev/${var.project_id}/apps/orders-api@sha256:abc123..."
    }
  }
}

# Restrict invocation strictly to the frontend service account (Zero-Trust)
resource "google_cloud_run_v2_service_iam_member" "frontend_invoker" {
  project  = var.project_id
  location = google_cloud_run_v2_service.orders_api.location
  name     = google_cloud_run_v2_service.orders_api.name
  role     = "roles/run.invoker"
  member   = "serviceAccount:${google_service_account.frontend_sa.email}"
}

# Serverless NEG linking Cloud Run to Global External Application Load Balancer
resource "google_compute_region_network_endpoint_group" "orders_neg" {
  name                  = "neg-orders-api"
  network_endpoint_type = "SERVERLESS"
  region                = "us-central1"
  cloud_run {
    service = google_cloud_run_v2_service.orders_api.name
  }
}
```

---

## ✅ 7. Production Best Practices & Security Checklist

- **Enforce Org Policy Against Public Cloud Run Services:** Set `constraints/iam.allowedPolicyMemberDomains` at the Organization/Folder level so developers cannot accidentally grant `allUsers` `roles/run.invoker` on internal microservices.
- **Disable Default `*.run.app` URL When Behind Load Balancer:** Use `--no-default-url` (or `default_uri_disabled = true` in Terraform) alongside `INGRESS_TRAFFIC_INTERNAL_LOAD_BALANCER` to eliminate shadow endpoints.
- **Size Direct VPC Egress Subnets Generously:** Cloud Run reserves up to **2× peak instance count** IPs during blue-green/rolling updates plus buffer IPs. Use at least a `/24` or `/22` subnet for high-scale production workloads so deployments never fail with `IP_SPACE_EXHAUSTED`.
- **Keep `Authorization` Header Clean When Passing App JWTs:** Because GFE consumes the `Authorization: Bearer` header for IAM OIDC validation, if your app *also* needs an end-user JWT alongside IAM auth, pass the end-user JWT in `X-Serverless-Authorization` (GFE validates `X-Serverless-Authorization` for IAM and forwards `Authorization` untouched to your container!).

---

## 🔗 Related Resources
- [Direct VPC Egress in Cloud Run](https://cloud.google.com/run/docs/configuring/vpc-direct-vpc)
- [Restricting Ingress for Cloud Run](https://cloud.google.com/run/docs/securing/ingress)
- [Service-to-Service Authentication on Cloud Run](https://cloud.google.com/run/docs/authenticating/service-to-service)
- [Setting Up a Global External ALB with Cloud Run](https://cloud.google.com/load-balancing/docs/https/setting-up-https-serverless)

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Cloud Run Revisions Traffic Splitting and Concurrency](./02-Cloud-Run-Revisions-Traffic-Splitting-and-Concurrency.md) | [Index](../../../README.md) | [04 - Cloud Functions Gen1 vs Gen2 Event Driven Serverless →](./04-Cloud-Functions-Gen1-vs-Gen2-Event-Driven-Serverless.md) |
