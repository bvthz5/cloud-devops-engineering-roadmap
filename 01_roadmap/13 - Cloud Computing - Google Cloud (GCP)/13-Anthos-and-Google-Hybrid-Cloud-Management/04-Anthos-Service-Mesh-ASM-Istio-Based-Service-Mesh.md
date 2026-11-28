# Anthos Service Mesh (ASM): Istio-Based Service Mesh

As microservices scale across dozens of namespaces and multiple Kubernetes clusters, securing east-west service-to-service communication, performing safe canary releases, and diagnosing cascading latency failures inside application code becomes unsustainable.

**Cloud Service Mesh** (formerly **Anthos Service Mesh / ASM**) is Google Cloud's enterprise, Google-supported distribution of **Istio**. It decouples zero-trust security, L7 traffic engineering, and deep golden-signal observability from application binaries—extending seamlessly across GKE, on-premises GDC clusters, and multi-cloud clusters inside a GKE Enterprise Fleet.

---

## 1. Cloud Service Mesh Architecture

```text
+======================================================================================+
|               GOOGLE-MANAGED CONTROL PLANE (MANAGEMENT_AUTOMATIC)                    |
|                                                                                      |
|  +------------------------+  +-------------------------+  +-----------------------+  |
|  |   Managed istiod xDS   |  |   MeshCA / Cloud CAS    |  |   Cloud Monitoring,   |  |
|  | (Traffic & Policy Sync)|  | (Short-Lived SPIFFE TLS)|  | Logging & Cloud Trace |  |
|  +-----------+------------+  +------------+------------+  +-----------+-----------+  |
+==============|============================|===========================|==============+
               | xDS Config Push            | X.509 Cert Rotation       ^ Telemetry
               v                            v                           | (RED Metrics)
+--------------------------------------------------------------------------------------+
|                       FLEET MEMBER CLUSTER (GKE / Hybrid)                            |
|                                                                                      |
|   +-----------------------------------+       +-----------------------------------+  |
|   | Namespace: frontend               |       | Namespace: payments               |  |
|   | +-------------------------------+ |       | +-------------------------------+ |  |
|   | | Pod: web-ui                   | |  mTLS | | Pod: checkout-api             | |  |
|   | | [App Container] <-> [Envoy    +-+=======+-+-> [Envoy    ] <-> [App        | |  |
|   | |                     Sidecar]  | | SPIFFE| |   Sidecar]         Container] | |  |
|   | +-------------------------------+ |  L7   | +-------------------------------+ |  |
|   +-----------------------------------+ AuthZ +-----------------------------------+  |
|                                                                                      |
|   SPIFFE ID: spiffe://FLEET_PROJ.svc.id.goog/ns/frontend/sa/web-ksa                  |
|           -> spiffe://FLEET_PROJ.svc.id.goog/ns/payments/sa/checkout-ksa             |
+--------------------------------------------------------------------------------------+
```

---

## 2. Control Plane Options: Managed vs In-Cluster

Cloud Service Mesh offers two control plane operational models. For all GKE clusters, **Managed Control Plane (`MANAGEMENT_AUTOMATIC`)** is the strongly recommended production standard.

| Dimension | **Managed Control Plane (`MANAGEMENT_AUTOMATIC`)** | **In-Cluster Control Plane (`MANAGEMENT_MANUAL`)** |
| :--- | :--- | :--- |
| **Where `istiod` Runs** | Off-cluster in Google-managed infrastructure (consumes **zero** customer cluster CPU/RAM). | Deployed as `istiod` Pods inside the customer's `istio-system` namespace. |
| **Upgrades & Patching** | Fully automated by Google aligned to GKE Release Channels (Rapid, Regular, Stable) + Managed Data Plane sidecar upgrades. | Customer manages revision-based upgrades (`asmcli` / Helm / GitOps) and sidecar restarts. |
| **Certificate Authority (CA)** | **MeshCA** (Google-managed multi-cluster CA) or **Google Cloud Certificate Authority Service (CAS)**. | MeshCA, CAS, or custom in-cluster **Citadel / Istiod CA** (including Vault/cert-manager external CAs). |
| **Supported Environments** | **GKE Standard & GKE Autopilot** (regional/zonal). | Required for **GDC Bare Metal**, **GDC VMware**, **GKE on AWS/Azure**, and custom Istio `IstioOperator` tuning. |
| **Operational Overhead** | Minimal—zero control-plane sizing, HA failover, or CVE patching toil. | High—requires monitoring `istiod` memory, webhook latency, and manual canary control-plane rollouts. |

---

## 3. Data Plane Architectures: Sidecar, Ambient Mesh & Proxyless gRPC

Cloud Service Mesh supports three distinct data plane models depending on latency, resource efficiency, and protocol constraints:

1. **Envoy Sidecar Proxy (Standard Production Model)**
   - Labeling a namespace with `istio.io/rev=asm-managed` triggers a mutating webhook that injects an `istio-proxy` (Envoy) container alongside every application container.
   - `istio-init` (or `istio-cni` for GKE Autopilot/restricted pods without `NET_ADMIN`) programs packet redirection so all inbound/outbound TCP/HTTP/gRPC traffic transparently traverses Envoy for mTLS, L7 retries, and telemetry.
2. **Ambient Mesh / `ztunnel` Evolution (Sidecarless Architecture)**
   - Addresses traditional sidecar pain points (per-Pod Envoy memory footprint, sidecar startup/shutdown race conditions with Jobs/CronJobs, and restarting application Pods solely to patch Envoy CVEs).
   - Splits the data plane cleanly into two layers:
     - **L4 Secure Overlay (`ztunnel`)**: A lightweight, Rust-based per-node DaemonSet handling automatic HBONE (HTTP-Based Overlay Network Encapsulation) mTLS encryption, SPIFFE identity verification, and L4 authorization for all Pods on the node with minimal overhead.
     - **L7 Waypoint Proxies**: Optional Envoy proxies deployed per-namespace or per-service *only* when L7 features (header routing, canary splits, L7 `AuthorizationPolicy`, retries) are needed.
3. **Proxyless gRPC (Ultra-Low-Latency Native xDS)**
   - gRPC applications (Go, Java, C++, Python) act as native xDS clients directly against the Cloud Service Mesh control plane—enforcing mTLS, traffic splits, and load balancing inside the gRPC library with **zero Envoy sidecar hop**!

---

## 4. Zero-Trust Security: SPIFFE Identity, Strict mTLS & L7 RBAC

Traditional perimeter firewalls fail inside Kubernetes because once an attacker compromises a single Pod, flat cluster networking enables lateral movement. Cloud Service Mesh enforces **Zero-Trust Architecture** inside the cluster and across clusters:

### Automatic SPIFFE Cryptographic Identity & mTLS
- Every Pod automatically receives a short-lived X.509 leaf certificate (rotated automatically before expiry—never stored on disk!) encoding its **Fleet-wide SPIFFE identity**:
  ```text
  spiffe://<FLEET_HOST_PROJECT_ID>.svc.id.goog/ns/<NAMESPACE>/sa/<KUBERNETES_SA>
  ```
- Because all clusters in a Fleet share the same trust domain (`<FLEET_HOST_PROJECT_ID>.svc.id.goog`), **cross-cluster mTLS works out of the box** without manual certificate exchanges between clusters!

### Safe mTLS Migration (`PeerAuthentication`)
- **`PERMISSIVE` (Default during onboarding)**: Accepts both encrypted mTLS traffic (from meshed workloads) and plaintext traffic (from legacy non-meshed workloads or health probes).
- **`STRICT` (Production Target)**: Immediately rejects any unencrypted plaintext TCP/HTTP connection to workloads in the namespace or entire mesh.

### L7 Service-to-Service RBAC (`AuthorizationPolicy`)
- Unlike Kubernetes `NetworkPolicy` (which only filters L3/L4 IPs and ports), Istio `AuthorizationPolicy` enforces **cryptographically verified L7 rules** based on SPIFFE principal, HTTP method (`GET`/`POST`), URL path, and validated JWT claims (`RequestAuthentication`).
- *Default-Deny Pattern*: Deploy an empty `AuthorizationPolicy` in a namespace to deny all traffic by default, then explicitly whitelist exact caller identities and HTTP routes.

---

## 5. L7 Traffic Management & Resilience Patterns

Cloud Service Mesh provides fine-grained runtime traffic control via Istio CRDs (and increasingly Kubernetes **Gateway API** `HTTPRoute`):

- **Weighted Canary & Dark Launches (`VirtualService` + `DestinationRule`)**: Shift 5% → 25% → 100% of live traffic from `v1` to `v2`, or route internal QA testers to `v2` via HTTP header `x-canary-user: true` without touching Deployments or DNS.
- **Traffic Mirroring (Shadowing)**: Fork a live copy of production read traffic asynchronously to `v2` (`mirrorPercentage: 100`) to benchmark performance and error rates with zero user impact.
- **Circuit Breaking & Outlier Detection (`DestinationRule`)**: Cap concurrent TCP connections/pending HTTP requests (`connectionPool`) and automatically eject unhealthy Pods returning consecutive `5xx` errors (`outlierDetection`) from the Envoy load-balancing pool before they trigger cascading retries.
- **Retries, Timeouts & Fault Injection**: Standardize per-route timeouts and idempotent retries in Envoy, and inject deterministic `503` errors or 2-second delays (`fault.delay` / `fault.abort`) to validate application resilience during chaos game days.

---

## 6. Multi-Cluster Service Mesh (GKE + Hybrid)

Cloud Service Mesh extends a single logical mesh across multiple GKE clusters and hybrid on-premises/multi-cloud clusters:

```text
  OPTION A: SAME NETWORK (Flat VPC / Routable Interconnect)
  [Cluster US: Pod 10.10.1.5] ================= Direct mTLS =================> [Cluster EU: Pod 10.20.2.8]
                                   (Managed Mesh Control Plane syncs endpoints)

  OPTION B: MULTI-NETWORK (Non-Routable / Overlapping Pod CIDRs — e.g., GCP <-> On-Prem / AWS)
  [Cluster GCP Pod] ==mTLS==> [On-Prem East-West Gateway (SNI Passthrough)] ==mTLS==> [On-Prem Pod]
                              (External/Internal L4 LB — zero decryption at gateway!)
```

- **Flat / Same-Network Mesh**: When GKE clusters share a VPC (or connect via VPC Peering / Cloud Interconnect with routable Pod CIDRs), Envoys connect **directly Pod-to-Pod** across regions with end-to-end mTLS and locality-weighted load balancing (preferring local-zone Pods and failing over seamlessly to remote regions when local Pods fail health checks!).
- **Multi-Network Mesh (East-West Gateways)**: When clusters sit in isolated VPCs, on-premises data centers, or AWS/Azure without direct Pod IP routability, each network exposes an **Istio East-West Gateway** (`topology.istio.io/network`). Traffic uses **AUTO_PASSTHROUGH TLS SNI routing**—meaning end-to-end mTLS remains unbroken between source Pod and destination Pod!

---

## 7. Observability: Topology Graph & Golden Signals (RED Metrics)

With zero code instrumentation, Envoy proxies emit rich L7 telemetry directly to **Cloud Monitoring**, **Cloud Logging**, and **Cloud Trace**:
- **Service Topology Graph**: Interactive live dependency map in Cloud Console showing real-time request edges, mTLS lock badges (verifying encrypted vs plaintext paths), and red error hotspots.
- **Automatic RED Golden Signals**: **R**ate (RPS), **E**rrors (HTTP 4xx/5xx & gRPC status codes), and **D**uration (p50, p95, p99 latency histograms) per source/destination workload.
- **Built-in SLOs & Burn-Rate Alerting**: Define Availability (e.g., 99.95% non-5xx) and Latency (e.g., 99% < 200 ms) Service Level Objectives directly on Cloud Service Mesh services inside Cloud Monitoring.

---

## 8. Console UI, Production YAML, CLI & Terraform

### Google Cloud Console Navigation
- **Mesh Health & Topology**: **Kubernetes Engine** → **Features** → **Service Mesh** (or **Cloud Service Mesh** → **Topology** / **Services**).
- Verify control plane status (`ACTIVE` / `MANAGEMENT_AUTOMATIC`), data plane sidecar versions, mTLS compliance percentage, and service SLO error budgets.

### Production Istio / Cloud Service Mesh YAML Manifests

#### 1. Enforce Strict mTLS + Zero-Trust L7 AuthorizationPolicy
```yaml
apiVersion: security.istio.io/v1beta1
kind: PeerAuthentication
metadata:
  name: default-strict-mtls
  namespace: payments
spec:
  mtls:
    mode: STRICT
---
apiVersion: security.istio.io/v1beta1
kind: AuthorizationPolicy
metadata:
  name: allow-checkout-from-frontend-only
  namespace: payments
spec:
  selector:
    matchLabels:
      app: payments-api
  action: ALLOW
  rules:
    - from:
        - source:
            principals:
              - "enterprise-fleet-host.svc.id.goog/ns/frontend/sa/web-ui-ksa"
      to:
        - operation:
            methods: ["POST", "GET"]
            paths: ["/v1/charges", "/v1/charges/*"]
```

#### 2. Canary Traffic Split (90/10) + Circuit Breaking (`VirtualService` & `DestinationRule`)
```yaml
apiVersion: networking.istio.io/v1beta1
kind: DestinationRule
metadata:
  name: payments-api-dr
  namespace: payments
spec:
  host: payments-api.payments.svc.cluster.local
  trafficPolicy:
    connectionPool:
      tcp:
        maxConnections: 200
      http:
        http1MaxPendingRequests: 100
        maxRequestsPerConnection: 10
    outlierDetection:
      consecutive5xxErrors: 3
      interval: 10s
      baseEjectionTime: 30s
      maxEjectionPercent: 50
  subsets:
    - name: v1
      labels:
        version: v1
    - name: v2
      labels:
        version: v2
---
apiVersion: networking.istio.io/v1beta1
kind: VirtualService
metadata:
  name: payments-api-vs
  namespace: payments
spec:
  hosts:
    - payments-api.payments.svc.cluster.local
  http:
    - match:
        - headers:
            x-qa-canary:
              exact: "true"
      route:
        - destination:
            host: payments-api.payments.svc.cluster.local
            subset: v2
    - route:
        - destination:
            host: payments-api.payments.svc.cluster.local
            subset: v1
          weight: 90
        - destination:
            host: payments-api.payments.svc.cluster.local
            subset: v2
          weight: 10
      retries:
        attempts: 3
        perTryTimeout: 2s
        retryOn: 5xx,reset,connect-failure
      timeout: 6s
```

### `gcloud` CLI Setup (Managed Cloud Service Mesh)

```bash
export FLEET_PROJECT="enterprise-fleet-host"

# 1. Enable Cloud Service Mesh API and Fleet Feature
gcloud services enable mesh.googleapis.com --project="${FLEET_PROJECT}"
gcloud container fleet mesh enable --project="${FLEET_PROJECT}"

# 2. Provision Managed Control Plane + Managed Data Plane on a registered GKE cluster
gcloud container fleet mesh update \
    --management=automatic \
    --memberships="gke-prod-us-central1,gke-prod-europe-west1" \
    --project="${FLEET_PROJECT}"

# 3. Verify Control Plane & Data Plane provisioning status across the Fleet
gcloud container fleet mesh describe --project="${FLEET_PROJECT}"

# 4. Enable automatic Envoy sidecar injection for an application namespace
kubectl label namespace payments istio.io/rev=asm-managed --overwrite
kubectl rollout restart deployment -n payments
```

### Production Terraform (`google_gke_hub_feature` + `servicemesh`)

```hcl
resource "google_gke_hub_feature" "service_mesh" {
  project  = var.fleet_host_project_id
  name     = "servicemesh"
  location = "global"

  fleet_default_member_config {
    mesh {
      management = "MANAGEMENT_AUTOMATIC"
    }
  }
}

resource "google_gke_hub_feature_membership" "gke_us_mesh" {
  project    = var.fleet_host_project_id
  location   = "global"
  feature    = google_gke_hub_feature.service_mesh.name
  membership = google_gke_hub_membership.gke_us_central1.membership_id

  mesh {
    management = "MANAGEMENT_AUTOMATIC"
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Anthos Config Management ACM GitOps for Multi Cluster](./03-Anthos-Config-Management-ACM-GitOps-for-Multi-Cluster.md) | [Index](../../../README.md) | [05 - Google Distributed Cloud Edge and Hosted Deployments →](./05-Google-Distributed-Cloud-Edge-and-Hosted-Deployments.md) |
