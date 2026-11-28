# Real-World Scenarios - Anthos & Google Hybrid Cloud Management

This guide walks through five production-grade hybrid and multi-cloud enterprise architectures built with **GKE Enterprise**, **Google Distributed Cloud (GDC)**, **Config Sync**, **Policy Controller**, **Cloud Service Mesh**, and **Multi-Cluster Gateway**.

---

## Scenario 1: Global Active-Active Multi-Region Retail Platform Using Multi-Cluster Gateway + MCS

### Problem Statement
A global e-commerce retailer handles 120,000 peak checkout requests/sec during Black Friday across North America, Europe, and Asia-Pacific. Previously, they relied on DNS-based failover across three standalone regional Kubernetes clusters. During a regional cloud outage, cached ISP DNS TTLs caused 15–20 minutes of blackholed traffic, costing millions in abandoned carts. Furthermore, platform admins and product teams constantly conflicted when editing monolithic Ingress YAML manifests.

### Architecture Diagram
```text
                        Global Shoppers (NA / EU / APAC)
                                       |
                                       v (Single Anycast IP + Cloud Armor WAF)
            +=====================================================+
            |  Google Cloud Global External Application LB (MCG)  |
            |  GatewayClass: gke-l7-global-external-managed-mc    |
            +========+======================+=====================+
                     | Proximity + Capacity | Auto Sub-Second Failover
        +------------+                      +------------+
        v                                                v
+-------------------------------+       +-------------------------------+
| GKE Prod (us-central1)        |       | GKE Prod (europe-west1)       |
| [Config Cluster]              |       |                               |
|  - Gateway (Platform Ops)     |       |  - checkout-api Pods          |
|  - HTTPRoute -> ServiceImport |       |  - ServiceExport              |
|  - checkout-api Pods          |       |  - MCS DNS:                   |
|  - ServiceExport              |<=====>|    checkout-api.checkout      |
+---------------+---------------+  MCS  +---------------+---------------+
                |                                       |
                +-------------------+-------------------+
                                    v
              +-------------------------------------------+
              | Cloud Spanner (Multi-Region Global ACID)  |
              +-------------------------------------------+
```

### Solution
1. **Fleet & MCS Enablement**: Registered regional VPC-native GKE clusters in `us-central1`, `europe-west1`, and `asia-southeast1` into a single Production Fleet and enabled **Multi-Cluster Services (MCS)**.
2. **ServiceExport Everywhere**: Used **Config Sync** to deploy the `checkout-api` Deployment, Service, and `ServiceExport` across all three clusters, exposing a unified `ServiceImport` and `checkout-api.checkout.svc.clusterset.local` internal DNS endpoint.
3. **Role-Separated Multi-Cluster Gateway (MCG)**: Designated `us-central1` as the **Config Cluster**. The Platform team owns the `Gateway` (managing the global Anycast IP, managed TLS certificates, and **Cloud Armor** DDoS/WAF policies via `GCPBackendPolicy`), while the Checkout team owns `HTTPRoute` pointing directly to `kind: ServiceImport`.
4. **Result**: User traffic terminates at the nearest Google Edge PoP and routes to the closest healthy regional NEG. When an entire region degrades or hits `maxRatePerEndpoint`, the Global External ALB overflows traffic to healthy regions in **under 5 seconds**—even if the Config Cluster itself is the region experiencing the outage!

---

## Scenario 2: Regulated European Bank Enforcing Sovereign Policy Compliance Across On-Prem VMware, GKE & EKS

### Problem Statement
A Tier-1 European bank operates a hybrid estate due to BaFin/GDPR sovereignty mandates and a recent fintech acquisition: core settlement services run on **on-premises VMware vSphere**, digital banking APIs run on **GKE (`europe-west3` Frankfurt)**, and an acquired mobile wallet runs on **Amazon EKS (`eu-central-1`)**. Auditors flagged severe governance drift: each cluster used different admission controllers, static CI/CD kubeconfig admin credentials, and inconsistent Pod security policies.

### Architecture Diagram
```text
+-------------------------------------------------------------------+
|  Central Compliance Git Repo (GitLab Enterprise — Signed Commits) |
|   - RootSync (Namespaces, RBAC, NetworkPolicies)                  |
|   - Policy Controller Bundles (cis-k8s, pci-dss, pss-restricted)  |
+--------------------+----------------------------------------------+
                     | Pull-Based Continuous GitOps (Config Sync)
                     v
+===================================================================+
|             GCP Fleet Host Project (europe-west3)                 |
|  [Connect Gateway + Cloud Audit Logs]  [Policy Controller Dash]   |
+=======+========================+========================+=========+
        | Native Fleet           | Outbound TCP 443       | Outbound TCP 443
        v                        v (Zero Inbound Holes!)  v (Attached Cluster)
+----------------+     +-------------------+     +-------------------+
| GKE Frankfurt  |     | On-Prem VMware    |     | AWS EKS Acquired  |
| (europe-west3) |     | GDC Software-Only |     | (eu-central-1)    |
| [Config Sync]  |     | [Connect Agent]   |     | [Connect Agent]   |
| [Policy Ctrl]  |     | [Config Sync]     |     | [Config Sync]     |
+----------------+     +-------------------+     +-------------------+
```

### Solution
1. **Zero-Inbound Fleet Unification**: Installed **GDC Software-Only on VMware** on-premises and registered both the VMware user clusters and the acquired **Amazon EKS** cluster (as a **GKE Attached Cluster**) into the GCP Fleet. Both external environments connect via **outbound-only TLS gRPC (`Connect Agent`, TCP 443)**—zero inbound firewall ports opened!
2. **Eliminated Static Admin Credentials**: Replaced bastion servers and static kubeconfigs with **Connect Gateway** backed by Google Workspace Group RBAC and **Cloud Audit Logs**.
3. **Config Sync with Active Drift Prevention**: Deployed `RootSync` across all three environments with `preventDrift: true`, blocking manual `kubectl edit` changes in real time while delegating application deployments to namespace-scoped `RepoSync` objects.
4. **Policy Controller Phased Enforcement**: Enabled built-in `pss-restricted-v2022` and `pci-dss-v3.2.1` bundles plus custom Rego rules forbidding non-EU container registries. Rolled out in `dryrun` mode for 14 days to remediate legacy workloads, then flipped to `deny`, producing a single executive compliance dashboard across GCP, AWS, and VMware for BaFin auditors.

---

## Scenario 3: Zero-Trust PCI-DSS Microservices With Cloud Service Mesh Strict mTLS + L7 RBAC

### Problem Statement
A payments processor preparing for PCI-DSS v4.0 certification runs cardholder-data microservices (`tokenizer`, `ledger`, `fraud-scoring`) across three GKE clusters (two in GCP `us-east4` / `us-central1` and one on-premises GDC Bare Metal cluster hosting HSM interfaces). PCI auditors require cryptographic proof that **100% of east-west traffic is mutually authenticated and encrypted in transit**, and that only explicitly authorized callers can invoke specific HTTP endpoints on the `tokenizer` service.

### Architecture Diagram
```text
+================================================================================+
|          Cloud Service Mesh (Managed Control Plane + MeshCA / CAS)             |
|          Shared Fleet Trust Domain: spiffe://pci-fleet.svc.id.goog             |
+================================================================================+

[GCP Cluster: us-east4]                         [On-Prem Bare Metal Cluster]
+------------------------------+                +-------------------------------+
| Pod: checkout-web            |  STRICT mTLS   | East-West       Pod: hsm-sign |
| SA: checkout-ksa             |  (SPIFFE X.509)| Gateway (SNI)   SA: hsm-ksa   |
|  [App] <-> [Envoy Sidecar] ==+================+===[Passthrough]==>[Envoy]<->[H]|
+------------------------------+                +-------------------------------+
                                                  ^
                                                  | AuthorizationPolicy (L7):
                                                  | ALLOW ONLY:
                                                  | principal: .../sa/checkout-ksa
                                                  | method: POST /v1/tokenize
```

### Solution
1. **Managed Mesh + Shared SPIFFE Identity**: Enabled **Cloud Service Mesh (`MANAGEMENT_AUTOMATIC`)** on the GKE clusters and in-cluster ASM on the Bare Metal cluster under the same Fleet Host Project, issuing short-lived X.509 SPIFFE certificates from **MeshCA** backed by the shared trust domain `pci-fleet.svc.id.goog`.
2. **Multi-Network East-West Gateway**: Because on-premises Pod CIDRs were not directly routable from GCP VPCs, deployed an Istio **East-West Gateway** using `AUTO_PASSTHROUGH` SNI routing—maintaining unbroken end-to-end mTLS from GCP Pod to On-Prem Pod without terminating TLS at intermediate gateways.
3. **Zero-Trust Policies**: Applied mesh-wide `PeerAuthentication` (`mode: STRICT`) after a `PERMISSIVE` migration window, paired with a default-deny `AuthorizationPolicy` and explicit L7 allowlists restricting `hsm-sign` strictly to `POST /v1/tokenize` from `spiffe://pci-fleet.svc.id.goog/ns/payments/sa/checkout-ksa`.
4. **Audit Evidence**: Cloud Monitoring's Service Mesh Topology Graph and mTLS telemetry continuously proved 100% encrypted east-west traffic for PCI-DSS auditors.

---

## Scenario 4: Manufacturing Edge Real-Time Computer Vision Using GDC Connected + Local GPU Inference

### Problem Statement
An automotive manufacturer operates 18 assembly plants globally. High-speed 4K overhead cameras inspect weld seams on moving chassis, requiring **< 15 ms inference latency** to halt robotic arms immediately upon detecting a defect. Streaming 4K raw video from 60 cameras per plant to GCP regions saturates WAN links, incurs massive bandwidth costs, and halts the entire factory line whenever the ISP fiber drops.

### Architecture Diagram
```text
+--------------------------------------------------+
|          FACTORY FLOOR (18 Global Plants)        |
|  [60x 4K Weld Cameras] ---> Local 10GbE Switch   |
|                                   |              |
|  +--------------------------------v-----------+  |
|  | GDC Connected Server / Rack (NVIDIA GPUs)  |  |
|  |  - Local K8s Inference Pods (< 8ms RTT)    |  |
|  |  - PLC Robotic Arm Emergency Stop Signal   |  |
|  |  - Local Storage Buffer (WAN Survivable!)  |  |
|  +-----------------------+--------------------+  |
+--------------------------|-----------------------+
                           | Async Curated Defect Images + Model Pulls
                           | (Config Sync + Artifact Registry)
                           v
+--------------------------------------------------+
|         GOOGLE CLOUD (Central AI Hub)            |
|  [Cloud Storage] -> [Vertex AI Retraining]       |
|  [Fleet Dashboard] -> Pushes new model v4.2      |
|  across all 18 plants via OCI Config Sync!       |
+--------------------------------------------------+
```

### Solution
1. **Google-Managed Edge Hardware**: Deployed **GDC Connected** racks equipped with NVIDIA L4/A100 GPUs directly inside each assembly plant—monitored and hardware-supported 24/7 by Google without requiring Kubernetes/hardware SREs at every factory.
2. **Local Inference & Survivability**: Containerized TensorRT/Triton computer vision models process camera feeds over local 10GbE in **~7 ms**. If a plant's WAN fiber is cut, GDC Connected's **survivability mode** keeps inference Pods running uninterrupted and buffers anomaly snapshots locally.
3. **Centralized MLOps via Fleet & Config Sync**: Only confirmed defect frames (~0.2% of raw video) upload asynchronously to Cloud Storage to retrain improved models in **Vertex AI**. Platform engineers push updated model deployment manifests once to a central OCI registry, and **Config Sync** rolls the new inference containers progressively across all 18 plants.

---

## Scenario 5: Platform Engineering Multi-Tenant Isolation Across 40 GKE Clusters Using Fleet Scopes + Rollout Sequencing

### Problem Statement
A SaaS enterprise's central Platform Engineering team manages 40 GKE clusters (Dev, Staging, Regional Prod) shared across 25 autonomous product squads. Engineers complained of three severe bottlenecks: (1) granting a squad RBAC permissions across 12 clusters required manual YAML PRs per cluster, (2) developers opening Cloud Logging drowned in noise from 24 other teams, and (3) uncoordinated GKE auto-upgrades occasionally hit production clusters before Staging clusters had validated workload compatibility.

### Architecture Diagram
```text
+==============================================================================+
|                  GKE ENTERPRISE FLEET GOVERNANCE & ROLLOUTS                  |
+==============================================================================+

  ROLLOUT SEQUENCING CHAIN (Automated Safe GKE Control Plane & Feature Waves)
  +------------------+   48h Soak   +--------------------+   7d Soak   +--------------------+
  | Dev Fleet (10)   | -----------> | Staging Fleet (8)  | ----------> | Prod Fleet (22)    |
  | (Rapid Channel)  |  Auto-Gate   | (Regular Channel)  |  Auto-Gate  | (Regular Channel)  |
  +------------------+              +--------------------+             +--------------------+

  FLEET SCOPES (Multi-Tenant Isolation Inside Shared Prod Clusters)
  +----------------------------------------------------------------------------+
  | Scope: "billing-squad"     | Memberships: Prod-US, Prod-EU, Prod-APAC      |
  |  - Namespaces: billing-*   | RBAC: group:billing-eng@corp.com -> EDIT      |
  |  - RepoSync: billing-git   | Console View: Teams Dashboard (Filtered Logs) |
  +----------------------------------------------------------------------------+
```

### Solution
1. **Fleet Scopes & Unified Scope RBAC**: Created one **Fleet Scope** per product squad (25 Scopes), bound relevant clusters and Fleet Namespaces to each Scope, and attached each squad's Google Group via **Scope RBAC**—eliminating hundreds of hand-maintained `RoleBinding` manifests.
2. **Delegated `RepoSync` Self-Service**: Platform admins provisioned a `RepoSync` per squad namespace via `RootSync` so squads deploy freely via GitOps without any ability to modify cluster-scoped resources or sibling namespaces.
3. **Team-Scoped Console & Observability**: Squads use the **GKE Teams Dashboard**, automatically filtering Kubernetes workloads, Golden Signals, and Cloud Logging streams strictly to their Fleet Scope.
4. **Fleet Rollout Sequencing**: Chained `Dev Fleet` → `Staging Fleet` (48-hour soak) → `Prod Fleet` (7-day soak). When a minor Kubernetes API removal broke an internal webhook in Staging, SREs paused the Fleet Rollout Sequence with one command, preventing any impact across all 22 production clusters!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Multi Cluster Ingress and Fleet Management](./06-Multi-Cluster-Ingress-and-Fleet-Management.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
