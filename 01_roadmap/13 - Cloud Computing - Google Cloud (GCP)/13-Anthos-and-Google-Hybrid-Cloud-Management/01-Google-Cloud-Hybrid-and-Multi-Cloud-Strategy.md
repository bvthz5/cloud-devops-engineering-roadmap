# Google Cloud Hybrid and Multi-Cloud Strategy

Modern enterprises rarely operate exclusively inside a single public cloud provider or a single on-premises data center. Regulatory sovereignty mandates, decades of legacy infrastructure investments, latency-bound physical edge environments, and corporate mergers & acquisitions (M&A) make **hybrid cloud** (on-premises + public cloud) and **multi-cloud** (multiple public clouds such as GCP + AWS + Azure) the default enterprise operating reality.

Google Cloud approaches hybrid and multi-cloud through an **open-standards, Kubernetes-native control plane** rather than proprietary virtualization lock-in. What began in 2019 as **Anthos** has evolved into **GKE Enterprise** (the unified multi-cluster platform layer) and **Google Distributed Cloud (GDC)** (the edge, sovereign air-gapped, and on-premises infrastructure portfolio).

---

## 1. Enterprise Drivers for Hybrid & Multi-Cloud

Organizations adopt Google Cloud hybrid and multi-cloud architectures to solve five concrete business and engineering constraints:

| Enterprise Driver | Concrete Technical & Business Challenge | Google Cloud Architectural Response |
| :--- | :--- | :--- |
| **Data Residency & Digital Sovereignty** | Financial (BaFin, MAS, RBI), healthcare (HIPAA), and public-sector regulators mandate that PII, encryption keys, or transaction ledgers never leave national borders or customer-controlled premises. | **GDC Air-Gapped** (sovereign disconnected cloud), **GDC Software-Only** (on-prem VMware/Bare Metal), **CMEK / Cloud EKM**, and **Assured Workloads** for sovereign controls. |
| **Ultra-Low-Latency Edge Workloads** | Factory computer vision, retail point-of-sale (POS) analytics, hospital imaging, and 5G Radio Access Networks (RAN) require < 5 ms local inference and must survive WAN outages. | **GDC Connected** racks/appliances deployed on-site with local GPU/compute, managed centrally by the GCP control plane when connected and resilient during disconnects. |
| **Phased Modernization (No Forklift Migration)** | Rewriting legacy Java/mainframe/VMware estates in a single "big-bang" migration carries unacceptable outage risk. Databases like Oracle Exadata or IBM zSeries often stay on-prem for years. | **Tiered Hybrid** over **Dedicated Interconnect** + **GKE Enterprise** on VMware/Bare Metal + **Migrate to Containers** + **Apigee** API façade to strangle monoliths incrementally. |
| **Avoiding Single-Cloud Lock-In & Best-of-Breed** | Enterprises want negotiating leverage, reduced concentration risk (e.g., EU DORA compliance for banks), and freedom to pair GCP's **BigQuery / Vertex AI** with workloads already running on AWS or Azure. | **GKE Enterprise Fleets** (attaching EKS/AKS clusters), **BigQuery Omni** (querying S3/ADLS data in place), and **Cross-Cloud Interconnect** for high-speed private inter-cloud links. |
| **M&A Multi-Cloud Unification** | An enterprise standardized on GCP acquires a SaaS company running on Amazon EKS or Azure AKS. Replatforming takes 18+ months, but security/compliance governance is required on Day 1. | Register acquired EKS/AKS clusters as **GKE Attached Clusters** in a GCP Fleet to enforce **Config Sync**, **Policy Controller (OPA)**, **Connect Gateway**, and **Cloud Monitoring** immediately. |

---

## 2. Core Hybrid & Multi-Cloud Architectural Patterns

Choosing the right pattern depends on where **state (data gravity)** lives, where **compute** scales, and what **failure domains** must be isolated.

```text
+======================================================================================+
|                    GOOGLE CLOUD HYBRID & MULTI-CLOUD PATTERNS                        |
+======================================================================================+

1) TIERED HYBRID (Phased Modernization)        2) REDUNDANT MULTI-CLOUD (Active-Active)
+------------------+     Cloud Interconnect    +---------------------------------------+
|   On-Premises    | <=======================> |     Global External ALB / DNS         |
|  [Oracle / DB2]  |   (10G/100G Private RFC)  +-----------+---------------+-----------+
|  [System of Rec] |                                       |               |
+------------------+        +---------------+              v               v
                            |  GCP (GKE)    |      +--------------+ +--------------+
                            | Stateless API |      |  GCP (GKE)   | |  AWS (EKS)   |
                            | & Web Tier    |      |  us-central1 | |  us-east-1   |
                            +---------------+      +------+-------+ +------+-------+
                                                          |  Cross-Cloud   |
                                                          |  Interconnect  |
3) EDGE HYBRID (Disconnected Resilience)                  +-------+--------+
+-----------------------+    Async Sync                           v
| Factory / Retail Edge | -------------------> +---------------------------------------+
| [GDC Connected Node]  |    (Cloud Storage /  | GCP Control Plane: BigQuery / Vertex  |
| Local GPU Inference   |     Pub/Sub / Fleet) | AI Model Training & Fleet Governance  |
+-----------------------+                      +---------------------------------------+
```

### Pattern Breakdown

1. **Tiered Hybrid Pattern**
   - **Topology**: Stateless presentation, API gateway, and auto-scaling microservices run in **GKE** on GCP, while tightly coupled stateful systems of record (mainframe, ERP, regulated databases) remain in the on-premises data center.
   - **Critical Dependency**: Low-latency, deterministic private connectivity (**Dedicated Interconnect** or **Partner Interconnect** with sub-10 ms RTT) and non-overlapping RFC 1918 IP addressing.
   - **Use Case**: Strangler Fig modernization—fronting legacy on-prem SOAP/mainframe services with **Apigee** and new GKE microservices.

2. **Distributed (Edge + Cloud) & Edge Hybrid Pattern**
   - **Topology**: Compute is split cleanly by latency and bandwidth economics. **GDC Connected** or **GDC Software-Only (Bare Metal)** processes high-bandwidth local telemetry (e.g., 4K factory cameras, IoT sensors, retail checkout scanners) locally, sending only curated events or anonymized training datasets upstream to **Cloud Storage / Pub/Sub / BigQuery / Vertex AI**.
   - **Differentiator**: In **Edge Hybrid**, the edge site continues executing inference and serving local POS/manufacturing traffic even if the WAN link to GCP goes completely offline.

3. **Redundant (Active-Active / Active-Passive) Multi-Cloud Pattern**
   - **Topology**: Identical containerized microservices run simultaneously across **GCP (GKE)** and **AWS (EKS)** or **Azure (AKS)** (or an on-prem GDC cluster).
   - **Traffic & State**: External traffic is steered via Global DNS / **Cloud DNS** routing policies or **Multi-Cluster Gateway** (for GKE/hybrid) while asynchronous or active-active database replication (e.g., CockroachDB, Cassandra, Spanner + Kafka/MirrorMaker) synchronizes state over **Cross-Cloud Interconnect**.
   - **Use Case**: Financial institutions subject to **EU DORA** (Digital Operational Resilience Act) exit-strategy testing and zero-downtime cloud-provider failover.

4. **Partitioned Multi-Cloud (Best-of-Breed / Analytics Burst)**
   - **Topology**: Operational applications stay in AWS/Azure or on-prem, while data analytics, AI/ML training, and security operations run on GCP (**BigQuery Omni**, **Vertex AI**, **Google SecOps**).
   - **Key Advantage**: **BigQuery Omni** runs Google-managed BigQuery compute directly inside AWS and Azure regions via Anthos/GKE infrastructure, allowing SQL analytics over S3 and ADLS Gen2 without paying cross-cloud data egress fees.

---

## 3. Evolution: From Anthos to GKE Enterprise

In Google Cloud documentation, job descriptions, and certification exams, you will encounter both **Anthos** and **GKE Enterprise**. Understanding the exact architectural evolution eliminates confusion:

```text
  2019 - 2023 (Legacy Naming)                  2023 - Present (Modern Naming)
  ==========================================   ==========================================
  Anthos (Platform Brand)                 ---> GKE Enterprise (Unified Multi-Cluster Tier)
  Anthos Clusters on VMware / Bare Metal  ---> Google Distributed Cloud (GDC) Software-Only
  Anthos Clusters on AWS / Azure          ---> GKE on AWS / GKE on Azure (GKE Multi-Cloud)
  Anthos Attached Clusters                ---> GKE Attached Clusters (EKS, AKS, OpenShift)
  Anthos Config Management (ACM)          ---> Config Sync + Policy Controller
  Anthos Service Mesh (ASM)               ---> Cloud Service Mesh (Managed Istio)
  Anthos Hub / Environ                    ---> GKE Fleets (gkehub.googleapis.com)
  Anthos Multi-Cluster Ingress (MCI)      ---> Multi-Cluster Gateway (MCG / Gateway API)
```

### Why Google Unified Under GKE Enterprise
Previously, customers using GKE strictly inside GCP saw "Anthos" as an on-premises-only product, even though multi-cluster enterprises inside GCP desperately needed **Fleets**, **Config Sync**, **Policy Controller**, **Cloud Service Mesh**, and **Fleet Teams/Scopes**. Rebranding Anthos to **GKE Enterprise** unified the experience:
- **One Kubernetes Platform Everywhere**: Consistent GitOps, OPA policy enforcement, zero-trust mTLS, and observability whether a cluster runs in `us-central1` on GKE Autopilot, on AWS EC2, on Azure VMs, on VMware vSphere, or on Bare Metal Linux in a factory.
- **Fleet-First Operations**: Operations shift from managing individual "pet" clusters to managing declarative **Fleets** and **Fleet Scopes** (team boundaries) with automated staged rollouts (Dev → Staging → Prod).

---

## 4. Hybrid & Multi-Cloud Connectivity Foundations

A hybrid or multi-cloud strategy fails without deterministic, secure, and cost-efficient network transport. Google Cloud provides four primary connectivity tiers orchestrated by **Network Connectivity Center (NCC)**:

| Connectivity Option | Bandwidth | SLA | Encryption | Primary Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **HA VPN** | Up to 3 Gbps per tunnel (scales via ECMP across multiple tunnels) | **99.99%** (2 interfaces, 2 tunnels) | IPsec (IKEv2) over public internet | Rapid hybrid onboarding, branch offices, dev/test, or encrypted backup for Interconnect. |
| **Partner Interconnect** | 50 Mbps – 50 Gbps per VLAN attachment | 99.9% (2 attachments) or **99.99%** (4 attachments across 2 metros) | Private L2/L3 circuit (+ optional HA VPN over Interconnect / MACsec) | Enterprises not physically present in a Google colocation facility needing sub-50G private WAN. |
| **Dedicated Interconnect** | **10 Gbps** or **100 Gbps** per physical circuit (up to 8x10G or 2x100G per trunk) | 99.9% or **99.99%** (4 circuits across 2 Edge Availability Domains in 2 metros) | Dedicated dark/lit fiber + **MACsec (802.1AE)** line-rate encryption | High-throughput Tiered Hybrid, VMware Engine, mainframe/DB replication, production on-prem GDC. |
| **Cross-Cloud Interconnect** | **10 Gbps** or **100 Gbps** dedicated physical links managed by Google | **99.99%** (redundant pair configuration) | Dedicated private link + MACsec / IPsec over Interconnect | Direct private GCP ↔ **AWS**, **Azure**, **OCI**, or **Alibaba Cloud** connectivity without third-party colocation hardware. |

### Network Connectivity Center (NCC) & Hybrid DNS
- **NCC Hub-and-Spoke**: Centralizes routing across **Hybrid Spokes** (Dedicated/Partner Interconnect VLAN attachments, HA VPN tunnels, Third-Party SD-WAN Router Appliances) and **VPC Spokes** (up to hundreds of GCP VPCs), enabling **Site-to-Site Data Transfer** over Google's global private fiber backbone.
- **Cloud DNS Hybrid Resolution**: Use **Cloud DNS Forwarding Zones** (GCP → on-prem DNS) paired with **Inbound Server Policies** (on-prem → GCP private DNS) so workloads resolve both `*.corp.internal` and `*.svc.clusterset.local` seamlessly.

---

## 5. Architectural Decision Matrix

Use this matrix during enterprise architecture reviews to select the right hybrid/multi-cloud blueprint:

| Scenario / Requirement | Recommended Pattern | Connectivity Layer | Compute / Control Plane | Data & Identity Strategy |
| :--- | :--- | :--- | :--- | :--- |
| **Legacy VMware apps migrating to GCP as-is** | Lift-and-Shift Hybrid | Dedicated Interconnect (99.99%) | **Google Cloud VMware Engine (GCVE)** | HCX live vMotion; Active Directory trust via Cloud DNS |
| **Containerized apps staying on-prem (VMware / Linux) for data residency** | Sovereign / Local Hybrid | Partner/Dedicated Interconnect or Outbound HTTPS (Connect Agent) | **GDC Software-Only** (VMware or Bare Metal) in GKE Enterprise Fleet | Local CSI storage; **Fleet Workload Identity Federation** |
| **Retail stores / Factories needing < 5 ms GPU inference during WAN outage** | Edge Hybrid | WAN + LTE/5G failover | **GDC Connected** (Server / Rack) | Local ephemeral/persistent storage; async sync to GCS/Pub/Sub |
| **Defense / Sovereign Government requiring 0 internet connectivity** | Sovereign Disconnected | Completely Air-Gapped | **GDC Air-Gapped** (Hosted local control plane) | Local KMS, local Sovereign Partner operations |
| **Unifying acquired AWS EKS + Azure AKS teams under GCP governance** | Multi-Cloud Unified Control Plane | Cross-Cloud Interconnect (for data) + Outbound 443 (Connect Agent) | **GKE Attached Clusters** + Config Sync + Policy Controller | **BigQuery Omni** for zero-egress analytics; **Workforce/Workload Identity Federation** |

---

## 6. Console UI & CLI Overview

### Google Cloud Console Navigation
1. **Enable GKE Enterprise**: Navigate to **Kubernetes Engine** → **Overview** (or **GKE Enterprise** → **Enable GKE Enterprise**) to activate the Fleet control plane, Config Sync, Policy Controller, and Cloud Service Mesh APIs at the Fleet Host Project level.
2. **Fleet Dashboard**: Navigate to **Kubernetes Engine** → **Fleets** to inspect all registered clusters across GCP, AWS, Azure, VMware, and Bare Metal in a single pane of glass.
3. **Hybrid Connectivity**: Navigate to **Network Connectivity** → **Interconnect** (to order Dedicated, Partner, or Cross-Cloud Interconnects) and **Network Connectivity Center** (to attach Hybrid Spokes and VPC Spokes).

### Essential `gcloud` Discovery & Foundation Commands

```bash
# 1. Set Fleet Host Project and verify core hybrid/multi-cloud APIs
export FLEET_PROJECT_ID="enterprise-fleet-host-prod"
gcloud config set project "${FLEET_PROJECT_ID}"

gcloud services enable \
    anthos.googleapis.com \
    gkehub.googleapis.com \
    connectgateway.googleapis.com \
    gkemulticloud.googleapis.com \
    networkconnectivity.googleapis.com

# 2. Discover Cross-Cloud Interconnect locations linking GCP directly to AWS/Azure
gcloud compute interconnects locations list \
    --filter="name~'aws|azure'" \
    --format="table(name, city, facilityProvider, availableLinkTypes)"

# 3. Inspect existing Fleet clusters across all environments (GCP, AWS, Azure, On-Prem)
gcloud container fleet memberships list \
    --project="${FLEET_PROJECT_ID}" \
    --format="table(name, endpoint.gkeCluster.resourceLink, state.code)"

# 4. Inspect Network Connectivity Center hubs and attached hybrid spokes
gcloud network-connectivity hubs list
gcloud network-connectivity spokes list --hub="global-enterprise-hub"
```

---

## 7. Enterprise Governance & FinOps Considerations

- **Eliminate Egress Shock**: Internet egress from AWS/Azure into GCP costs ~$0.09/GB. Routing high-volume inter-cloud traffic over **Cross-Cloud Interconnect** (paired with AWS Direct Connect / Azure ExpressRoute reduced egress tiers) cuts inter-cloud transfer costs by 60–80% while delivering predictable latency.
- **Avoid Overlapping RFC 1918 CIDRs Early**: Before connecting on-prem data centers, AWS VPCs, and GCP VPCs, establish a global IPAM registry. Remember that GKE VPC-native clusters consume three CIDR ranges per cluster (Nodes, Pods, Services) — plan Pod secondary ranges (e.g., `/17` or `/18`) carefully or use **RFC 6598 (`100.64.0.0/10`)** / **Non-RFC 1918 Privately Used Public IPs (PUPI)** for GKE Pod ranges to avoid exhausting corporate `10.0.0.0/8` space.
- **Identity First, Network Second**: Never export long-lived GCP Service Account JSON keys onto AWS EC2, Azure VMs, or on-prem VMware clusters. Use **Workload Identity Federation** (OIDC/AWS IAM/Azure Entra ID token exchange) and **Fleet Workload Identity** for keyless, short-lived authentication.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (12-GCP-Infrastructure-as-Code-Deployment-Manager-and-Config-Connector)](../12-GCP-Infrastructure-as-Code-Deployment-Manager-and-Config-Connector/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Anthos Architecture GKE Enterprise Overview →](./02-Anthos-Architecture-GKE-Enterprise-Overview.md) |
