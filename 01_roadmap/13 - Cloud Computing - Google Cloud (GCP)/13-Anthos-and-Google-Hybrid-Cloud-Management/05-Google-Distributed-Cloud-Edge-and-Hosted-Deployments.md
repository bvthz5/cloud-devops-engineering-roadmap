# Google Distributed Cloud: Edge and Hosted Deployments

While public Google Cloud regions cover the globe, many mission-critical workloads **physically cannot run in a public cloud region**—whether due to millisecond latency on an automated factory floor, bandwidth economics of 4K video feeds in thousands of retail stores, multi-year on-premises VMware/bare-metal investments, or strict national defense air-gapped sovereignty requirements.

**Google Distributed Cloud (GDC)** unifies Google's hardware and software portfolio for extending Google Cloud infrastructure and Kubernetes services to the edge and on-premises data centers, consolidating former **Anthos on Bare Metal**, **Anthos on VMware**, **GDC Edge**, and **GDC Hosted** into three clearly defined offerings.

---

## 1. The Three Pillars of Google Distributed Cloud (GDC)

```text
+========================================================================================+
|                     GOOGLE DISTRIBUTED CLOUD (GDC) PORTFOLIO                           |
+========================================================================================+

  1) GDC CONNECTED                  2) GDC AIR-GAPPED                 3) GDC SOFTWARE-ONLY
  (Edge Hardware Managed by GCP)    (Sovereign Disconnected Cloud)    (Customer Hardware)
  +----------------------------+    +----------------------------+    +-------------------+
  | Google-Owned Hardware      |    | Sovereign / Partner        |    | Customer-Owned    |
  | (Server / Rack + GPUs)     |    | Dedicated Hardware Rack    |    | VMware vSphere OR |
  |                            |    |                            |    | Bare Metal Linux  |
  | [Edge K8s + Local GPUs]    |    | [100% Local Control Plane] |    |                   |
  | [Survivable WAN Mode]      |    | [Local IAM, KMS, Storage]  |    | [Admin + User     |
  +-------------+--------------+    | [Local Vertex AI / DBs]    |    |  GKE Clusters]    |
                |                   |                            |    | [MetalLB / CSI]   |
        Connected to GCP            |     ZERO INTERNET /        |    +---------+---------+
       (edgecontainer API           |     ZERO GCP CONNECTION    |              |
        + Fleet / Config Sync)      +----------------------------+      Outbound Connect
                |                                                        Agent (TCP 443)
                v                                                               |
  +=============================================================================v=======+
  |                       GOOGLE CLOUD FLEET CONTROL PLANE                              |
  |            (Centralized Lifecycle, Connect Gateway, Config Sync, Monitoring)        |
  +=====================================================================================+
```

---

## 2. Deep Dive into Each GDC Deployment Model

### Pillar 1: GDC Connected (formerly GDC Edge)
**GDC Connected** delivers **dedicated, Google-owned, Google-installed, and Google-maintained hardware** directly into customer edge locations (retail stores, factories, hospitals, telco central offices, warehouses) while keeping the management control plane connected to Google Cloud.

- **Hardware Form Factors**:
  - **GDC Connected Server**: Compact, ruggedized 1-node or 3-node edge servers equipped with Intel CPUs and optional NVIDIA L4/T4/A100 GPUs—designed for retail back-offices, clinics, and factory cells.
  - **GDC Connected Rack**: Full multi-server rack clusters with redundant Top-of-Rack (ToR) switches, enterprise block/object storage, and high-density GPUs for telco 5G cores, regional hospitals, and large manufacturing plants.
- **Operational Model**: Google ships pre-staged hardware, monitors hardware health 24/7, dispatches break-fix replacement hardware, and automates Kubernetes/firmware patching via `edgecontainer.googleapis.com`.
- **Disconnected Survivability**: If the site's WAN/fiber uplink to Google Cloud is severed, local workloads, local container images, local inference GPUs, and local storage **continue running uninterrupted** until connectivity returns and telemetry resyncs!
- **Prime Use Cases**: Real-time manufacturing visual quality inspection (AI/CV), autonomous retail checkout, 5G Open RAN / User Plane Function (UPF), and real-time medical imaging diagnostics.

### Pillar 2: GDC Air-Gapped (formerly GDC Hosted)
**GDC Air-Gapped** is a **100% physically disconnected, sovereign cloud** deployed inside a customer's secure facility or an in-country **Sovereign Partner** data center. It has **zero logical or physical connectivity to public Google Cloud or the public internet**.

- **Fully Self-Contained Local Control Plane**:
  - Runs local APIs, local Identity/IAM/OIDC, local Hardware Security Module (HSM) & KMS encryption, local Cloud Logging/Monitoring/Alerting, local Artifact Registry, and local air-gapped upgrade bundles delivered via verified physical/secure transfer media.
- **Rich Local Services (Not Just Kubernetes)**:
  - Beyond Kubernetes clusters, GDC Air-Gapped runs **Virtual Machines** (via KubeVirt), **Block & S3-compatible Object Storage**, **Managed Databases** (PostgreSQL/Oracle-compatible services), and **Local Sovereign AI** (Vertex AI Translation, OCR, Speech-to-Text, and LLM/Gemini air-gapped inference on local NVIDIA GPUs!).
- **Sovereign Operators**: Operated either completely by cleared customer personnel or by accredited national sovereign partners (e.g., government/defense contractors, EU sovereign cloud operators) ensuring strict compliance with ITAR, FedRAMP High, IL5/IL6, or national sovereignty statutes.

### Pillar 3: GDC Software-Only (VMware & Bare Metal)
**GDC Software-Only** runs Google-engineered, CNCF-conformant Kubernetes clusters directly on **customer-owned data center hardware**—either on existing VMware vSphere virtualization or directly on bare-metal Linux servers—while integrating seamlessly into a **GKE Enterprise Fleet**.

#### A. GDC Software-Only on VMware vSphere (formerly Anthos on VMware)
- Integrates directly with **vCenter Server, ESXi, vSAN, and NSX-T / vSphere Distributed Switch**.
- **Cluster Topology**:
  - **Admin Workstation**: Temporary bootstrap VM used to initialize the Admin Cluster.
  - **Admin Cluster**: Dedicated management cluster that orchestrates creation, upgrades, and backups of multiple **User Clusters** (using Cluster API under the hood).
  - **User Clusters**: Run production application workloads and register directly to the GCP Fleet.
- **Storage & Load Balancing**: Uses the native **vSphere CSI Driver** for persistent volumes and supports bundled **MetalLB** (L2/BGP), **F5 BIG-IP**, or **SeeSaw/Manual LB** for Kubernetes `LoadBalancer` VIPs.

#### B. GDC Software-Only on Bare Metal (formerly Anthos on Bare Metal)
- Runs directly on customer-managed **Ubuntu, RHEL, or CentOS physical servers** with **zero hypervisor layer**—eliminating VMware licensing costs and virtualization performance tax!
- **Three Supported Topologies**:
  1. **Standalone**: Single self-managed cluster running both control plane and workloads (ideal for small edge sites / PoCs).
  2. **Hybrid**: Admin cluster that also runs application workloads (small footprints).
  3. **Admin + User Clusters**: Production enterprise standard isolating control plane management from multi-tenant application clusters.
- **Networking & Storage Architecture**:
  - **CNI**: Built-in **Cilium / Calico** with eBPF dataplane and multi-NIC (**Multus / SR-IOV / DPDK**) support for telco network functions.
  - **Load Balancing**: **Bundled MetalLB** supporting Layer 2 (ARP/NDP) or **Layer 3 BGP peering** directly with customer Top-of-Rack (ToR) switches for ECMP high-throughput VIP routing.
  - **Storage**: Bundled **Local Volume Provisioner (LVP)** for local NVMe/SSD + full support for enterprise **CSI drivers** (NetApp Trident, Dell PowerFlex/PowerStore, Pure Storage Portworx, Ceph/Rook).
  - **VM Runtime on GDC (KubeVirt)**: Allows running legacy Linux/Windows **Virtual Machines** side-by-side with containers inside Kubernetes—enabling unified GitOps, NetworkPolicies, and gradual migration off legacy hypervisors!

---

## 3. Comprehensive GDC Comparison Matrix

| Dimension | **GDC Connected** | **GDC Air-Gapped** | **GDC Software-Only (VMware / Bare Metal)** |
| :--- | :--- | :--- | :--- |
| **Hardware Ownership** | **Google-owned** (dedicated rack/server leased to customer) | Dedicated sovereign hardware (customer or partner facility) | **Customer-owned** existing servers or VMware estate |
| **Hardware Operations** | Managed, monitored & replaced 24/7 by Google | Operated by Customer or Sovereign Operating Partner | Managed by Customer IT / Data Center Operations |
| **GCP Connectivity** | **Required** (with temporary local survivability during WAN outage) | **Zero Connectivity** (100% air-gapped local control plane) | **Connected** via outbound HTTPS/gRPC (`Connect Agent`, TCP 443) |
| **Control Plane Location** | Cloud-managed via GCP (`edgecontainer.googleapis.com`) | 100% Local Sovereign Control Plane | Local Admin Cluster + GCP **GKE On-Prem API** (`gkeonprem.googleapis.com`) |
| **Data & Operational Sovereignty** | Data residency on-prem; metadata/control plane in GCP | **Maximum Sovereignty** (data, operational & software sovereignty) | Data stays strictly on-prem; Fleet metadata/management in GCP |
| **Primary Workload Fit** | Retail edge AI, factory CV, 5G telco, hospital edge | Defense, classified gov, national sovereign financial clouds | Data center modernization, VMware exit, GPU bare-metal K8s |

---

## 4. Production Deployment: Bare Metal (`bmctl` & GKE On-Prem API)

Modern GDC Software-Only deployments can be managed either via the local **`bmctl`** CLI or declaratively from Google Cloud Console, `gcloud container bare-metal`, and Terraform using the **GKE On-Prem API (`gkeonprem.googleapis.com`)**!

### Example Bare Metal Cluster Configuration (`prod-user-cluster.yaml`)

```yaml
gcrKeyPath: /root/bmctl-workspace/.sa-keys/gcr-pull-sa.json
sshPrivateKeyPath: /root/.ssh/id_rsa_bmctl
gkeConnectAgentServiceAccountKeyPath: /root/bmctl-workspace/.sa-keys/connect-agent.json
gkeConnectRegisterServiceAccountKeyPath: /root/bmctl-workspace/.sa-keys/connect-register.json
cloudOperationsServiceAccountKeyPath: /root/bmctl-workspace/.sa-keys/cloud-ops.json
---
apiVersion: v1
kind: Namespace
metadata:
  name: cluster-prod-dc1-user01
---
apiVersion: baremetal.cluster.gke.io/v1
kind: Cluster
metadata:
  name: prod-dc1-user01
  namespace: cluster-prod-dc1-user01
spec:
  type: user                      # Production 'user' cluster managed by an 'admin' cluster
  profile: default                # Use 'edge' profile for constrained footprint sites
  anthosBareMetalVersion: 1.30.100-gke.45
  gkeConnect:
    projectID: enterprise-fleet-host
  controlPlane:
    nodePoolSpec:
      nodes:
        - address: 10.200.10.11   # HA 3-node etcd + API server control plane
        - address: 10.200.10.12
        - address: 10.200.10.13
  clusterNetwork:
    pods:
      cidrBlocks:
        - 192.168.0.0/16
    services:
      cidrBlocks:
        - 10.96.0.0/20
  loadBalancer:
    mode: bundled                 # Bundled MetalLB with BGP ECMP peering
    ports:
      controlPlaneLBPort: 443
    vips:
      controlPlaneVIP: 10.200.10.50
      ingressVIP: 10.200.20.10
    bgp:
      bgpAddressPools:
        - name: prod-ingress-pool
          addresses:
            - 10.200.20.10-10.200.20.100
      peers:
        - name: tor-switch-a
          ipAddress: 10.200.10.1
          asn: 65001
        - name: tor-switch-b
          ipAddress: 10.200.10.2
          asn: 65001
      asn: 65100
  storage:
    lvpNodeMounts:
      path: /mnt/localpv-disk
      storageClassName: local-disks
    lvpShare:
      path: /mnt/localpv-share
      storageClassName: local-shared
      numPVUnderSharedPath: 5
  clusterOperations:
    location: us-central1
    projectID: enterprise-fleet-host
---
apiVersion: baremetal.cluster.gke.io/v1
kind: NodePool
metadata:
  name: worker-pool-gpu
  namespace: cluster-prod-dc1-user01
spec:
  clusterName: prod-dc1-user01
  nodes:
    - address: 10.200.10.21
    - address: 10.200.10.22
    - address: 10.200.10.23
```

### Operational CLI Commands (`bmctl`, `gcloud container bare-metal`, `gcloud edge-container`)

```bash
# --- 1. GDC Software-Only on Bare Metal (bmctl workflow) ---
# Generate starter cluster config and run mandatory preflight checks (OS, kernel, ports, NTP, BGP)
bmctl create config -c prod-dc1-user01
bmctl check config -c prod-dc1-user01

# Create the cluster and automatically register it into the GCP Fleet
bmctl create cluster -c prod-dc1-user01 --kubeconfig=admin-cluster-kubeconfig

# Perform an in-place zero-downtime Kubernetes minor version upgrade
bmctl upgrade cluster -c prod-dc1-user01 --kubeconfig=admin-cluster-kubeconfig

# --- 2. Declarative Lifecycle via GKE On-Prem API (from GCP Cloud Shell / CI) ---
gcloud container bare-metal clusters list \
    --location="us-central1" \
    --project="enterprise-fleet-host"

gcloud container bare-metal clusters enroll prod-dc1-user01 \
    --admin-cluster-membership="projects/enterprise-fleet-host/locations/global/memberships/dc1-admin" \
    --location="us-central1" \
    --local-name="prod-dc1-user01"

# --- 3. GDC Connected (Edge Hardware Clusters) ---
gcloud edge-container machines list --location="us-central1"
gcloud edge-container clusters create factory-floor-edge-01 \
    --location="us-central1" \
    --fleet-project="enterprise-fleet-host" \
    --cluster-ipv4-cidr="10.100.0.0/16" \
    --services-ipv4-cidr="10.101.0.0/20" \
    --control-plane-node-location="us-central1-edge-factory01" \
    --control-plane-node-count=3
```

### Google Cloud Console Navigation
- **GDC Software-Only Clusters**: **Kubernetes Engine** → **Clusters** (filter by Environment: *VMware* or *Bare Metal*) — shows node pool status, upgrade availability via the GKE On-Prem API, and one-click Connect Gateway login.
- **GDC Connected Hardware**: **Google Distributed Cloud** → **Edge** → **Zones / Machines / Clusters** — displays physical rack/server health, firmware status, and local edge cluster status.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Anthos Service Mesh ASM Istio Based Service Mesh](./04-Anthos-Service-Mesh-ASM-Istio-Based-Service-Mesh.md) | [Index](../../../README.md) | [06 - Multi Cluster Ingress and Fleet Management →](./06-Multi-Cluster-Ingress-and-Fleet-Management.md) |
