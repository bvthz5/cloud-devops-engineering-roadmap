# Multi-Cluster Ingress and Fleet Management

Running resilient, globally distributed workloads on Kubernetes requires more than simply deploying identical manifests into three regional GKE clusters. Enterprises must solve **North-South global traffic routing with sub-second regional failover**, **East-West cross-cluster service discovery**, **multi-tenant team isolation across shared clusters**, and **safe fleet-wide upgrade sequencing**.

GKE Enterprise addresses these four challenges with **Multi-Cluster Services (MCS)**, **Multi-Cluster Gateway (MCG)** (the Kubernetes Gateway API successor to legacy Multi-Cluster Ingress), **Fleet Teams & Scopes**, and **Fleet Rollout Sequencing**.

---

## 1. Multi-Cluster Networking & Fleet Governance Architecture

```text
                       Global Users (Americas / Europe / APAC)
                                         |
                                         v (Single Global Anycast IP + Cloud Armor WAF)
           +===========================================================+
           |     Google Cloud Global External Application Load Balancer |
           |      (Provisioned by Multi-Cluster Gateway Controller)     |
           +=============================+=============================+
                                         |
            (Routes to nearest healthy regional cluster via Container-Native NEGs;
             fails over automatically across regions if a cluster degrades!)
                        +----------------+----------------+
                        |                                 |
                        v                                 v
+====================================+   +====================================+
| Cluster A: gke-prod-us-central1    |   | Cluster B: gke-prod-europe-west1   |
| (Designated Fleet Config Cluster)  |   |                                    |
|                                    |   |                                    |
| [Gateway] (Platform Admin)         |   |                                    |
| [HTTPRoute] -> ServiceImport       |   |                                    |
|                                    |   |                                    |
| Namespace: checkout (Scope: pay)   |   | Namespace: checkout (Scope: pay)   |
| [ServiceExport: checkout-api] <----+---+---> [ServiceExport: checkout-api]  |
| [ServiceImport]                    |   |     [ServiceImport]                |
|   DNS: checkout-api.checkout       |   |       DNS: checkout-api.checkout   |
|        .svc.clusterset.local       |   |            .svc.clusterset.local   |
+====================================+   +====================================+
              \                                             /
               \      Fleet Scope: "payments-team"         /
                +---> Unified Scope RBAC, Team Logs,  <---+
                      and Staged Rollout Waves (Dev -> Staging -> Prod)
```

---

## 2. Multi-Cluster Services (MCS): East-West Cross-Cluster Discovery

**Multi-Cluster Services (MCS)** implements the Kubernetes SIG-Multicluster specification (`multiclusterservicediscovery.googleapis.com`) to enable transparent, DNS-based service discovery and load balancing across every cluster in a Fleet.

### How MCS Works
1. **Export (`ServiceExport`)**: A team deploys a standard Kubernetes `Service` (e.g., `checkout-api`) inside namespace `checkout` on two or more Fleet clusters, then creates a `ServiceExport` CRD with the exact same name and namespace on each cluster.
2. **Import (`ServiceImport`)**: GKE's managed MCS controller detects matching `ServiceExport` objects across the Fleet (relying on **Namespace & Service Sameness**) and automatically creates a `ServiceImport` object in every Fleet cluster, populating **Cloud DNS** with a Fleet-wide DNS name:
   ```text
   <service-name>.<namespace>.svc.clusterset.local
   ```
   Example: `checkout-api.checkout.svc.clusterset.local`
3. **Locality-Aware Traffic Routing**: By default, `kube-dns` / Cloud DNS + Traffic Director data plane (`gke-mcs-importer`) resolves the VIP and steers East-West requests to **healthy endpoints in the local cluster first**, automatically spilling traffic over the private VPC to healthy endpoints in remote regions if local Pods are scaled down or unhealthy!

### MCS Networking Prerequisites
- Clusters must be **VPC-native** (Alias IPs enabled) inside the same VPC or Shared VPC (or peered/interconnected VPCs with routable Pod CIDRs).
- Firewall rules must permit traffic between Pod CIDR ranges across clusters.
- The `roles/compute.networkViewer` IAM binding must be granted to the Fleet's `gke-mcs-importer` Kubernetes ServiceAccount (`FLEET_PROJECT.svc.id.goog[gke-mcs/gke-mcs-importer]`).

---

## 3. Multi-Cluster Gateway (MCG) vs Legacy Multi-Cluster Ingress (MCI)

To expose multi-cluster workloads to external or internal users behind a single Google Cloud Load Balancer, GKE Enterprise evolved from proprietary CRDs (**MCI**) to the open-standard **Kubernetes Gateway API (MCG)**.

### The Config Cluster Pattern
Both MCI and MCG require electing one cluster in the Fleet as the **Config Cluster**—the single source of truth where platform admins and app teams apply multi-cluster routing manifests (`Gateway` / `HTTPRoute` or legacy `MultiClusterIngress`).
- **Critical High-Availability Detail**: The Config Cluster is purely a **control-plane reconciliation anchor**. If the Config Cluster goes completely offline, **the Google Cloud Global External Load Balancer data plane continues serving and failing over live traffic across all remaining healthy clusters without interruption!** (Only new routing *changes* pause until you recover or switch the Config Cluster pointer).

### Side-by-Side Comparison: Single Ingress vs Legacy MCI vs Modern MCG

| Capability | **Standard GKE Ingress** | **Legacy Multi-Cluster Ingress (MCI)** | **Multi-Cluster Gateway (MCG — Recommended)** |
| :--- | :--- | :--- | :--- |
| **API Standard** | `networking.k8s.io/v1` `Ingress` | Proprietary `MultiClusterIngress` + `MultiClusterService` CRDs | Open **Kubernetes Gateway API** (`GatewayClass`, `Gateway`, `HTTPRoute`) |
| **Multi-Cluster Scope** | Single cluster only | Fleet-wide across multiple regions | Fleet-wide across multiple regions (External & Internal L7 LBs) |
| **Role Separation (RBAC)** | Monolithic single resource (Ops + Devs collide) | Monolithic single resource | **Clean Separation**: Platform Ops owns `Gateway` (IPs, TLS, WAF); App Teams own `HTTPRoute` (paths, canary weights) |
| **Backend Integration** | Local `Service` | Proprietary `MultiClusterService` | Native **MCS `ServiceImport`** across all Fleet clusters |
| **Advanced L7 Traffic** | Basic host/path routing only | Basic host/path routing only | Native **weighted canary splits**, HTTP header/query matching, URL rewrites, traffic mirroring, `GCPBackendPolicy` (Cloud Armor, IAP, CDN) |
| **GatewayClasses** | N/A | External / Internal HTTP(S) LB | `gke-l7-global-external-managed-mc` (Global Ext ALB), `gke-l7-rilb-mc` (Regional Int ALB) |

### How Global Failover & Proximity Routing Work in MCG
Because `gke-l7-global-external-managed-mc` programs **Container-Native Load Balancing (Standalone NEGs)** directly to Pod IPs across regional clusters:
1. **Proximity Routing**: Google's Global Front End (GFE) terminates TLS at the edge PoP nearest the user and routes packets over Google's private fiber backbone to the closest healthy GKE cluster (e.g., Paris users → `europe-west1`; New York users → `us-east4`).
2. **Capacity-Based Overflow & Sub-Second Failover**: If `us-east4` exceeds its `maxRatePerEndpoint` (RPS capacity) or fails Envoy/Google health checks during a regional outage, the Global Load Balancer **automatically drains and overflows traffic to `us-central1` or `europe-west1`** within seconds—no slow DNS TTL propagation!

---

## 4. Fleet Teams, Fleet Scopes & Rollout Sequencing

As organizations grow from 3 clusters to 50+ shared clusters, managing per-cluster IAM, per-cluster log filters, and manual Kubernetes version upgrades becomes unmanageable. GKE Enterprise solves Fleet-scale operations with two native abstractions:

### Fleet Scopes (Multi-Tenant Team Governance)
A **Fleet Scope** is a logical grouping of **Cluster Memberships** + **Fleet Namespaces** + **Team Access Policies** representing an application team or business unit (e.g., `scope-payments`, `scope-catalog`):
- **Unified Scope RBAC**: Bind a Google Group (`team-payments@example.com`) with `admin`, `edit`, or `view` to a Scope once—GKE Enterprise automatically reconciles Kubernetes `RoleBinding`s across every cluster and namespace mapped to that Scope!
- **Team-Scoped Observability**: Engineers open **Kubernetes Engine → Teams** in Cloud Console, select `scope-payments`, and immediately see *only* their Pods, error rates, Deployment status, and filtered Cloud Logging streams across all production clusters—without ever needing cluster-wide read permissions!

### Fleet Rollout Sequencing (Safe Progressive Cluster Upgrades)
Upgrading 40 production clusters simultaneously risks a global outage if a Kubernetes API deprecation breaks an ingress controller or third-party operator. **Fleet Rollout Sequencing** automates staged cluster upgrades across Fleets:
1. Link Fleets in a **Qualification Chain**: `Dev Fleet` (Rapid Channel) → `Staging Fleet` (Regular Channel) → `Prod Fleet` (Regular/Stable Channel).
2. Configure mandatory **Soak Durations** (e.g., `7d` soak in Staging before Prod begins upgrading).
3. If an SRE spots an anomaly in Staging, a single command **pauses the rollout** before a single production cluster is touched!

---

## 5. Console UI, Production YAML, CLI & Terraform

### Google Cloud Console Navigation
- **Multi-Cluster Services & Gateways**: **Kubernetes Engine** → **Gateways, Services & Ingress** → inspect `Gateway` Anycast VIPs, backend NEG health across regions, and exported `ServiceImport` endpoints.
- **Fleet Teams & Scopes**: **Kubernetes Engine** → **Teams** → create Team Scopes, bind namespaces/clusters, and grant Google Group RBAC.
- **Fleet Rollout Sequencing**: **Kubernetes Engine** → **Fleets** → **Rollout Sequencing** → visualize current upgrade waves and pause/resume soak timers.

### Production Multi-Cluster Services & Gateway API YAML

#### 1. Export Service Across All Fleet Clusters (`ServiceExport`)
```yaml
# Apply to BOTH gke-prod-us-central1 AND gke-prod-europe-west1 (via Config Sync!)
apiVersion: net.gke.io/v1
kind: ServiceExport
metadata:
  name: checkout-api
  namespace: checkout
```

#### 2. Platform Team `Gateway` (Applied on Config Cluster)
```yaml
apiVersion: gateway.networking.k8s.io/v1beta1
kind: Gateway
metadata:
  name: global-external-gw
  namespace: gateway-infra
spec:
  gatewayClassName: gke-l7-global-external-managed-mc
  listeners:
    - name: https
      protocol: HTTPS
      port: 443
      tls:
        mode: Terminate
        options:
          networking.gke.io/pre-shared-certs: "global-retail-tls-cert"
      allowedRoutes:
        namespaces:
          from: Selector
          selector:
            matchLabels:
              gateway-access: "allowed"
  addresses:
    - type: NamedAddress
      value: global-retail-anycast-ip
```

#### 3. App Team `HTTPRoute` Routing to Multi-Cluster `ServiceImport` + Health Check Policy
```yaml
apiVersion: gateway.networking.k8s.io/v1beta1
kind: HTTPRoute
metadata:
  name: checkout-global-route
  namespace: checkout
spec:
  parentRefs:
    - kind: Gateway
      name: global-external-gw
      namespace: gateway-infra
  hostnames:
    - "api.retail.example.com"
  rules:
    - matches:
        - path:
            type: PathPrefix
            value: /v1/checkout
      backendRefs:
        - group: net.gke.io
          kind: ServiceImport
          name: checkout-api          # Routes across ALL clusters exporting checkout-api!
          port: 8080
          weight: 95
        - group: net.gke.io
          kind: ServiceImport
          name: checkout-api-canary   # Global 5% canary traffic split!
          port: 8080
          weight: 5
---
apiVersion: networking.gke.io/v1
kind: HealthCheckPolicy
metadata:
  name: checkout-hc-policy
  namespace: checkout
spec:
  default:
    checkIntervalSec: 5
    timeoutSec: 3
    healthyThreshold: 2
    unhealthyThreshold: 2
    config:
      type: HTTP
      httpHealthCheck:
        port: 8080
        requestPath: /healthz
  targetRef:
    group: net.gke.io
    kind: ServiceImport
    name: checkout-api
```

### `gcloud` Operational CLI

```bash
export FLEET_PROJECT="enterprise-fleet-host"

# 1. Enable Multi-Cluster Services (MCS) & Multi-Cluster Ingress/Gateway APIs
gcloud services enable \
    multiclusterservicediscovery.googleapis.com \
    multiclusteringress.googleapis.com \
    trafficdirector.googleapis.com \
    --project="${FLEET_PROJECT}"

gcloud container fleet multi-cluster-services enable --project="${FLEET_PROJECT}"

# Grant MCS Importer permission to inspect Compute Engine VPC / NEG backends
gcloud projects add-iam-policy-binding "${FLEET_PROJECT}" \
    --member="serviceAccount:${FLEET_PROJECT}.svc.id.goog[gke-mcs/gke-mcs-importer]" \
    --role="roles/compute.networkViewer"

# 2. Designate the Fleet Config Cluster for Multi-Cluster Gateway / MCI
gcloud container fleet ingress enable \
    --config-membership="projects/${FLEET_PROJECT}/locations/global/memberships/gke-prod-us-central1" \
    --project="${FLEET_PROJECT}"

# 3. Create a Fleet Team Scope, bind clusters & namespaces, and configure unified RBAC
gcloud container fleet scopes create payments-team --project="${FLEET_PROJECT}"

gcloud container fleet memberships bindings create bind-us-payments \
    --membership="gke-prod-us-central1" \
    --scope="payments-team" \
    --project="${FLEET_PROJECT}"

gcloud container fleet scopes namespaces create checkout \
    --scope="payments-team" \
    --project="${FLEET_PROJECT}"

gcloud container fleet scopes rbacrolebindings create payments-devs-edit \
    --scope="payments-team" \
    --group="team-payments@example.com" \
    --role="edit" \
    --project="${FLEET_PROJECT}"
```

### Production Terraform (`MCS`, `MCI/MCG`, and `Fleet Scope`)

```hcl
resource "google_gke_hub_feature" "mcs" {
  project  = var.fleet_host_project_id
  name     = "multiclusterservicediscovery"
  location = "global"
}

resource "google_gke_hub_feature" "mci_mcg" {
  project  = var.fleet_host_project_id
  name     = "multiclusteringress"
  location = "global"

  spec {
    multiclusteringress {
      config_membership = google_gke_hub_membership.gke_us_central1.id
    }
  }
  depends_on = [google_gke_hub_feature.mcs]
}

resource "google_gke_hub_scope" "payments_team" {
  project  = var.fleet_host_project_id
  scope_id = "payments-team"
}

resource "google_gke_hub_membership_binding" "payments_us_bind" {
  project               = var.fleet_host_project_id
  membership_binding_id = "bind-us-payments"
  membership_id         = google_gke_hub_membership.gke_us_central1.membership_id
  location              = "global"
  scope                 = google_gke_hub_scope.payments_team.name
}

resource "google_gke_hub_scope_rbac_role_binding" "payments_devs" {
  project                     = var.fleet_host_project_id
  scope_rbac_role_binding_id  = "payments-devs-edit"
  scope_id                    = google_gke_hub_scope.payments_team.scope_id
  group                       = "team-payments@example.com"

  role {
    predefined_role = "EDIT"
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Google Distributed Cloud Edge and Hosted Deployments](./05-Google-Distributed-Cloud-Edge-and-Hosted-Deployments.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
