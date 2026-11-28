# Anthos Architecture & GKE Enterprise Overview

**GKE Enterprise** (formerly **Anthos**) is Google Cloud's unified multi-cluster Kubernetes platform. Rather than treating each Kubernetes cluster as an isolated island with bespoke CI/CD credentials, separate OPA policies, and disconnected monitoring stacks, GKE Enterprise introduces a **Fleet-centric control plane** that delivers consistent security, networking, GitOps configuration, and observability across **GKE (Standard & Autopilot)**, **AWS (GKE on AWS & Attached EKS)**, **Azure (GKE on Azure & Attached AKS)**, **VMware vSphere**, and **Bare Metal Linux**.

---

## 1. High-Level GKE Enterprise Architecture

```text
+========================================================================================+
|                     GOOGLE CLOUD — FLEET HOST PROJECT (Control Plane)                  |
|                                                                                        |
|  +-----------------------+   +-----------------------+   +--------------------------+  |
|  |   GKE Fleet Control   |   |    Connect Gateway    |   | Fleet Workload Identity  |  |
|  |  (gkehub.googleapis)  |   | (IAM-Auth kubectl/UI) |   |   Pool: PROJ.svc.id.goog |  |
|  +-----------+-----------+   +-----------+-----------+   +------------+-------------+  |
|              |                           |                            |                |
|  +-----------+---------------------------+----------------------------+-------------+  |
|  |         Fleet Features: Config Sync | Policy Controller | Cloud Service Mesh      |  |
|  |         Multi-Cluster Gateway (MCG) | Multi-Cluster Services (MCS) | Observability|  |
|  +-----------+---------------------------+----------------------------+-------------+  |
+==============|===========================|============================|================+
               |                           | Outbound-Only TLS gRPC     |
         Native GKE                  (TCP 443 -> gkeconnect.googleapis.com)
        Registration                ZERO Inbound Firewall Holes On-Prem!
               |                           |                            |
     +---------v----------+      +---------v----------+       +---------v----------+
     |   GCP GKE Cluster  |      |  On-Prem (VMware / |       |  AWS EKS / Azure   |
     |  (us-central1)     |      |   Bare Metal GDC)  |       |  AKS (Attached)    |
     |                    |      | +----------------+ |       | +----------------+ |
     | [Config Sync]      |      | | Connect Agent  | |       | | Connect Agent  | |
     | [Policy Ctrl]      |      | | (Deployment)   | |       | | (Deployment)   | |
     | [Service Mesh]     |      | +-------+--------+ |       | +-------+--------+ |
     +--------------------+      |         v          |       |         v          |
                                 |   Local K8s API    |       |  EKS/AKS K8s API   |
                                 +--------------------+       +--------------------+
```

---

## 2. Fleets & The Principle of Sameness

A **Fleet** is the foundational logical grouping of Kubernetes clusters in GKE Enterprise. Every cluster registered to a Fleet becomes a **Fleet Member** represented by a `Membership` resource inside a single **Fleet Host Project**.

### The Fleet Host Project
- A dedicated GCP project that hosts the Fleet API (`gkehub.googleapis.com`), Fleet-level IAM policies, Fleet Scopes, and Fleet-wide feature configurations (Config Sync defaults, Cloud Service Mesh, Multi-Cluster Ingress/Gateway).
- **Important Constraint**: Each GCP project can host **at most one Fleet**, and each Kubernetes cluster can belong to **at most one Fleet** at a time. Member clusters can live in the Fleet Host Project, in other GCP projects (e.g., Shared VPC service projects), or outside GCP entirely (AWS, Azure, on-prem).

### The Core Architectural Principle: Sameness
Fleets are not merely inventory folders—they establish a **trust boundary** grounded in **Sameness** across three Kubernetes dimensions:

1. **Namespace Sameness**
   - A namespace with the same name (e.g., `checkout`) across Cluster A (GCP `us-central1`), Cluster B (GCP `europe-west1`), and Cluster C (On-Prem VMware) is treated by Fleet services as belonging to the **same logical application/team**.
   - *Implication*: Never allow Team A to own namespace `app` in Cluster 1 while Team B owns namespace `app` in Cluster 2 within the same Fleet! Separate distinct trust boundaries (e.g., `Non-Prod Fleet` vs `Prod Fleet`, or separate tenant Fleets).
2. **Service Sameness**
   - A Kubernetes `Service` named `payments-api` in namespace `checkout` across multiple Fleet clusters is treated as instances of the **same logical service**. This enables **Multi-Cluster Services (MCS)** and **Cloud Service Mesh** to load-balance and failover seamlessly across clusters.
3. **Identity Sameness**
   - Every cluster in the Fleet shares a **single Fleet Workload Identity Pool**: `<FLEET_HOST_PROJECT_ID>.svc.id.goog`.
   - A Kubernetes ServiceAccount (`checkout/payments-ksa`) running in GKE, GDC Bare Metal, or Attached EKS receives the **exact same cryptographic SPIFFE identity**:
     ```text
     spiffe://<FLEET_HOST_PROJECT_ID>.svc.id.goog/ns/checkout/sa/payments-ksa
     ```
   - This allows IAM bindings and Istio `AuthorizationPolicy` rules to remain 100% portable across clouds without per-cluster credential rewrites.

---

## 3. Connect Agent & Connect Gateway Security Model

Historically, managing Kubernetes clusters across private data centers, AWS, and Azure required punching inbound firewall holes to Kubernetes API servers (port 6443), deploying jump/bastion hosts, or distributing static admin `kubeconfig` certificates. GKE Enterprise eliminates this attack surface using two tightly coupled components:

### Connect Agent (`gke-connect-agent`)
- Deployed as a lightweight Kubernetes `Deployment` in the `gke-connect` namespace inside non-GKE clusters (on-premises VMware/Bare Metal, GKE on AWS/Azure, Attached EKS/AKS).
- Initiates an **outbound-only, TLS 1.3 encrypted, persistent gRPC tunnel** over standard **TCP port 443** to `gkeconnect.googleapis.com`.
- **Security Guarantee**: **Zero inbound firewall ports** need to be opened on on-premises firewalls or AWS/Azure security groups. All traffic originates from inside the customer environment outbound to Google's edge.

### Connect Gateway (`connectgateway.googleapis.com`)
- Sits on top of the Connect Agent tunnel to expose a unified, **Google Cloud IAM-authenticated HTTPS Kubernetes API proxy** for every cluster in the Fleet.
- **How a `kubectl` Request Flows**:
  1. Engineer or CI/CD pipeline (e.g., Cloud Build) authenticates to Google Cloud via IAM (`gcloud auth login` or Service Account) and fetches a Connect Gateway `kubeconfig`.
  2. `kubectl get pods` sends a Google OAuth2 bearer token to `https://connectgateway.googleapis.com/v1/projects/.../memberships/onprem-prod/...`.
  3. Connect Gateway verifies the caller holds `roles/gkehub.gatewayReader` / `roles/gkehub.gatewayEditor` / `roles/gkehub.gatewayAdmin` in Cloud IAM and verifies **VPC Service Controls** / **BeyondCorp Enterprise** context if configured.
  4. Connect Gateway routes the request down the existing outbound Connect Agent tunnel to the cluster.
  5. Inside the cluster, Connect Agent **impersonates** the caller's Google identity (`user@corp.com`) and optional **Google Groups** (via **GKE Identity Service / RBAC Group Impersonation**) against the local Kubernetes API server, which evaluates standard Kubernetes `RoleBinding` / `ClusterRoleBinding` permissions!
  6. Every action is logged in **Cloud Audit Logs** (Data Access logs) for unified compliance auditing.

---

## 4. Fleet Workload Identity Federation

Non-GKE clusters (on-prem, AWS EKS, Azure AKS) frequently need to access GCP services like Secret Manager, Cloud Storage, Artifact Registry, Pub/Sub, or BigQuery.

- **Anti-Pattern**: Exporting static GCP Service Account JSON key files and mounting them as Kubernetes `Secret`s on-prem or in AWS (massive credential leakage & key-rotation risk).
- **GKE Enterprise Pattern (Fleet Workload Identity Federation)**:
  1. When a cluster joins a Fleet with `--enable-workload-identity`, its Kubernetes API server's OIDC issuer (discovery document + JWKS public keys) is trusted by the Fleet Workload Identity Pool (`FLEET_PROJECT.svc.id.goog`).
  2. A pod receives a short-lived, projected Kubernetes ServiceAccount JWT token (typically 1-hour expiry).
  3. Google Cloud client libraries automatically exchange that K8s JWT via **Google Security Token Service (`sts.googleapis.com`)** for a short-lived Google OAuth2 access token scoped directly to the KSA principal (`principal://iam.googleapis.com/projects/PROJ_NUM/locations/global/workloadIdentityPools/FLEET_PROJ.svc.id.goog/subject/ns/NS/sa/KSA`).
  4. **Zero static secrets**, zero key rotation overhead, and works identically on GKE, Bare Metal, VMware, EKS, and AKS!

---

## 5. GKE Multi-Cloud API & Attached Clusters

GKE Enterprise supports two distinct integration models for non-GCP public clouds via `gkemulticloud.googleapis.com`:

| Capability | **GKE on AWS / GKE on Azure** | **GKE Attached Clusters** |
| :--- | :--- | :--- |
| **Underlying Cluster Provisioning** | Google Cloud API provisions & manages the entire K8s control plane + node pools on AWS EC2/EBS or Azure VMs. | Customer keeps their existing CNCF-conformant cluster (**Amazon EKS**, **Azure AKS**, **Red Hat OpenShift**, **Rancher RKE2**). |
| **Lifecycle & Upgrades** | Managed via `gcloud container aws` / `gcloud container azure` or Terraform. | Managed natively by AWS EKS, Azure AKS, or vendor tooling. |
| **GCP Fleet Integrations** | Full GKE Enterprise stack: Connect Gateway, Config Sync, Policy Controller, Cloud Service Mesh, Cloud Logging/Monitoring. | Connect Gateway, Config Sync, Policy Controller, Cloud Service Mesh (supported distros), and Fleet Observability. |
| **Best Fit** | Organizations wanting identical Google-hardened Kubernetes clusters running natively in AWS/Azure accounts. | M&A unification or teams deeply invested in EKS/AKS who want centralized GCP GitOps, OPA policies, and governance without migration. |

---

## 6. Fleet Observability & Unified Telemetry

Without a unified control plane, multi-cloud operators struggle with fragmented metrics (CloudWatch + Azure Monitor + local Prometheus + Cloud Monitoring). GKE Enterprise standardizes observability via:
- **System & Workload Logs**: Structured logs routed directly into **Cloud Logging** tagged with Fleet membership, cluster location, namespace, and **Fleet Scope** (allowing teams to view *only* their application logs across all clusters).
- **Metrics & Managed Service for Prometheus (GMP)**: Automatic scraping of Kubernetes control plane, node, kube-state, and Cloud Service Mesh RED metrics into **Cloud Monitoring**, viewable centrally on the **Fleet Overview** and **Topology** dashboards.
- **Security Posture Dashboard**: Fleet-wide continuous scanning of workload security configurations (privileged pods, root containers, hostPath mounts) and OS/language package CVEs across registered clusters.

---

## 7. GKE Enterprise Pricing Model vs Standard & Autopilot

Understanding the licensing and cost structure is crucial for FinOps and GCP Professional Cloud Architect exams:

| Feature / Dimension | **GKE Standard** | **GKE Autopilot** | **GKE Enterprise (Tier)** |
| :--- | :--- | :--- | :--- |
| **Cluster Management Fee** | $0.10 / cluster / hour (1 free zonal/Autopilot cluster per billing account) | $0.10 / cluster / hour (1 free cluster) | Included for GKE clusters when enabled; **per-vCPU flat tier fee** applies across Fleet clusters |
| **Compute Billing** | Underlying Compute Engine VMs (even if idle) | Requested Pod vCPU, RAM, and ephemeral storage | Underlying infra (GCE VMs, Autopilot Pods, AWS EC2, Azure VMs, or on-prem hardware) **plus** GKE Enterprise per-vCPU fee |
| **Included Multi-Cluster Capabilities** | Basic Fleet registration only | Basic Fleet registration only | **Bundled**: Config Sync, Policy Controller, Cloud Service Mesh (Managed), Multi-Cluster Gateway & MCS, Fleet Teams/Scopes, Fleet Rollout Sequencing, Security Posture Enterprise, Multi-Cloud/GDC Software licensing |
| **Committed Use Discounts (CUDs)** | Compute CUDs | Compute CUDs | Dedicated **GKE Enterprise Subscription Commitments** (1-year / 3-year) significantly lower the per-vCPU rate for large fleets |

> **Cost Optimization Tip**: You can enable GKE Enterprise at the **Fleet Host Project** level and selectively choose which clusters incur GKE Enterprise metering (or isolate dev/sandbox clusters in a non-Enterprise Fleet) so you only pay the per-vCPU platform fee where multi-cluster enterprise governance is required.

---

## 8. Console UI, `gcloud` CLI, & Terraform Implementation

### Google Cloud Console Walkthrough
1. Go to **Kubernetes Engine** → **Fleets** → **Enable GKE Enterprise**.
2. Click **Add Clusters to Fleet** to register existing GKE clusters or generate onboarding instructions for Attached EKS/AKS/On-Prem clusters.
3. Under **Kubernetes Engine** → **Clusters**, click any external cluster and select **Log in** — Google Cloud Console authenticates seamlessly through **Connect Gateway** using your Google Workspace IAM identity.

### Production `gcloud` CLI Operations

```bash
export FLEET_PROJECT="enterprise-fleet-host"
export WORKLOAD_PROJECT="payments-prod-gcp"

# 1. Enable GKE Enterprise APIs in the Fleet Host Project
gcloud services enable \
    anthos.googleapis.com \
    gkehub.googleapis.com \
    connectgateway.googleapis.com \
    gkemulticloud.googleapis.com \
    --project="${FLEET_PROJECT}"

# 2. Register a GKE cluster into the Fleet with Fleet Workload Identity enabled
gcloud container fleet memberships register gke-prod-us-central1 \
    --gke-cluster="us-central1/gke-prod-us-central1" \
    --enable-workload-identity \
    --project="${FLEET_PROJECT}"

# 3. Attach an existing Amazon EKS cluster to the GCP Fleet (GKE Attached Clusters)
gcloud container attached clusters register eks-acquired-us-east1 \
    --location="us-west1" \
    --fleet-project="projects/${FLEET_PROJECT}" \
    --platform-version="1.30.0-gke.1" \
    --distribution="eks" \
    --issuer-url="https://oidc.eks.us-east-1.amazonaws.com/id/EXAMPLED539D4633E53DE1B716D3041E" \
    --context="arn:aws:eks:us-east-1:123456789012:cluster/eks-acquired-us-east1" \
    --kubeconfig="${HOME}/.kube/eks-config" \
    --admin-users="platform-admin@example.com"

# 4. Access ANY registered cluster (GKE, EKS, AKS, On-Prem) via Connect Gateway!
gcloud container fleet memberships get-credentials eks-acquired-us-east1 \
    --project="${FLEET_PROJECT}"

kubectl get nodes   # Routed securely over IAM-authenticated Connect Gateway!
```

### Production Terraform Configuration

```hcl
# Enable GKE Enterprise / Fleet APIs
resource "google_project_service" "fleet_apis" {
  for_each = toset([
    "anthos.googleapis.com",
    "gkehub.googleapis.com",
    "connectgateway.googleapis.com",
    "anthosconfigmanagement.googleapis.com",
    "mesh.googleapis.com",
  ])
  project            = var.fleet_host_project_id
  service            = each.value
  disable_on_destroy = false
}

# Configure the Fleet with Fleet-level Default Cluster Observability & Posture
resource "google_gke_hub_fleet" "enterprise_fleet" {
  project      = var.fleet_host_project_id
  display_name = "Global Production Enterprise Fleet"

  default_cluster_config {
    security_posture_config {
      mode               = "ENTERPRISE"
      vulnerability_mode = "VULNERABILITY_ENTERPRISE"
    }
  }

  depends_on = [google_project_service.fleet_apis]
}

# Register a GKE Cluster as a Fleet Member with Workload Identity
resource "google_gke_hub_membership" "gke_us_central1" {
  project       = var.fleet_host_project_id
  membership_id = "gke-prod-us-central1"

  endpoint {
    gke_cluster {
      resource_link = "//container.googleapis.com/${google_container_cluster.prod_us.id}"
    }
  }

  authority {
    issuer = "https://container.googleapis.com/v1/${google_container_cluster.prod_us.id}"
  }

  depends_on = [google_gke_hub_fleet.enterprise_fleet]
}

# Enable a Fleet-wide Feature (e.g., Config Management)
resource "google_gke_hub_feature" "config_management" {
  project  = var.fleet_host_project_id
  name     = "configmanagement"
  location = "global"

  depends_on = [google_gke_hub_fleet.enterprise_fleet]
}

# Grant Platform Engineers IAM access to Connect Gateway
resource "google_project_iam_member" "connect_gateway_admin" {
  project = var.fleet_host_project_id
  role    = "roles/gkehub.gatewayAdmin"
  member  = "group:platform-sre@example.com"
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Google Cloud Hybrid and Multi Cloud Strategy](./01-Google-Cloud-Hybrid-and-Multi-Cloud-Strategy.md) | [Index](../../../README.md) | [03 - Anthos Config Management ACM GitOps for Multi Cluster →](./03-Anthos-Config-Management-ACM-GitOps-for-Multi-Cluster.md) |
