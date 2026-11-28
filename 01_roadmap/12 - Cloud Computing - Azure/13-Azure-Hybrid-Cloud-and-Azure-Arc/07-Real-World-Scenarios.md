# 07 - Real-World Scenarios: Multi-Cloud Hybrid Governance with Azure Arc

> **Focus:** Production hybrid and multi-cloud architectures using Azure Arc-enabled Servers, Arc-enabled Kubernetes with Flux v2 GitOps, Azure Local (formerly Azure Stack HCI), and Azure ExpressRoute.

---

## 🌐 Scenario 1: Unified Multi-Cloud Server Governance Across On-Prem VMware, AWS EC2 & GCP

### Business Context & Constraints
After two acquisitions, a global logistics enterprise operates **1,200 servers** fragmented across on-premises VMware vSphere (700 VMs), **AWS EC2** (350 VMs), **GCP Compute Engine** (150 VMs), and Azure (500 VMs). Security & Ops teams suffered from 4 separate patching tools, inconsistent tagging, blind spots in SIEM logging, and zero unified OS compliance visibility.

### Architecture Design (Azure Arc-Enabled Servers Single Control Plane)
```text
┌───────────────────┐   ┌───────────────────┐   ┌───────────────────┐
│ On-Prem VMware    │   │ AWS EC2 Instances │   │ GCP Compute VMs   │
│ (700 Linux/Win)   │   │ (350 Linux/Win)   │   │ (150 Linux)       │
│  [azcmagent]      │   │  [azcmagent]      │   │  [azcmagent]      │
└─────────┬─────────┘   └─────────┬─────────┘   └─────────┬─────────┘
          │ Outbound TLS 443      │ Outbound TLS 443      │ Outbound TLS 443
          └───────────────────────┼───────────────────────┘
                                  ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│            Azure Resource Manager (ARM) — Unified Control Plane              │
│   Every external machine projected as `Microsoft.HybridCompute/machines`     │
│                                                                              │
│  ├── Azure Policy Machine Configuration (CIS / NIST OS Baseline Auditing)    │
│  ├── Azure Update Manager (Unified Monthly Patch Schedules Across Clouds)    │
│  ├── Azure Monitor Agent (AMA) + DCR ──▶ Central Log Analytics & Sentinel    │
│  ├── Microsoft Defender for Servers (EDR + Vulnerability Scanning)           │
│  ├── Entra ID Managed Identity on On-Prem Servers ──▶ Passwordless Key Vault │
│  └── OpenSSH via Azure Arc (Zero Inbound Firewall / Zero Public IP SSH!)     │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Key Architectural Highlights
1. **Passwordless On-Premises Access to Azure Key Vault:** Every Arc-enabled server receives a native **System-Assigned Managed Identity** accessible via the local HIMDS endpoint (`http://localhost:40342`), allowing on-prem apps to pull secrets from Azure Key Vault without storing static Service Principal credentials!
2. **Zero Inbound Ports:** `azcmagent` communicates strictly via outbound HTTPS (TCP 443) or privately over **Azure Arc Private Link Scope + ExpressRoute**.
3. **Outcome:** Patch compliance jumped from **58% to 97%** across all clouds using **Azure Update Manager**, and unified KQL audit queries in **Azure Resource Graph** replaced 3 legacy CMDB spreadsheets.

---

## ☸️ Scenario 2: Retail Edge Fleet — GitOps Across 250 Store Kubernetes Clusters with Arc & Flux v2

### Business Context & Constraints
A retail supermarket chain runs lightweight edge Kubernetes clusters (**k3s / AKS on Azure Local**) inside **250 physical store locations** for local POS checkout, inventory scanning, and computer-vision loss prevention. Store WAN links occasionally drop for hours, and pushing `kubectl apply` from a central CI pipeline across 250 firewalls was unmaintainable and insecure.

### Pull-Based GitOps Architecture (Azure Arc-Enabled Kubernetes + Flux v2)
```text
Central Platform Repo (Azure Repos / GitHub)
 ├── /clusters/base/       (Ingress, Monitoring, OPA Gatekeeper Policies)
 └── /apps/pos-checkout/   (HelmRelease v3.4.2, Kustomizations)
              ▲
              │ Pulls signed Git commits every 60s (Self-Healing Reconciliation!)
 ┌────────────┴──────────────────────────────────────────────────────┐
 │ 250 Retail Store Edge Clusters (Arc-Enabled Kubernetes)           │
 │  ├── Flux v2 Extension (`microsoft.flux`)                         │
 │  ├── Azure Policy for Kubernetes (OPA Gatekeeper Pod Security)    │
 │  ├── Container Insights (AMA Metrics & Logs to Central LAW)       │
 │  └── Cluster Connect (Entra ID RBAC `kubectl` with Zero VPN/IP!)  │
 └───────────────────────────────────────────────────────────────────┘
```

### Why Arc + Flux v2 Wins at Edge Scale
- **Resilient to WAN Outages:** If a store loses internet, local POS pods keep running autonomously; once connectivity restores, Flux automatically converges to the latest Git commit.
- **Zero Drift:** If a local technician manually modifies a Kubernetes Deployment, Flux detects drift and reconciles it back to the Git source of truth within seconds.
- **Zero-Trust Access:** Platform SREs run `az connectedk8s proxy` (using Entra ID RBAC + Conditional Access) without opening inbound ports at 250 stores!

---

## 🏭 Scenario 3: Low-Latency Manufacturing Plant on Azure Local (Azure Stack HCI) + ExpressRoute

### Business Context & Constraints
A semiconductor fabrication plant requires **sub-2ms latency** between factory robotics PLCs and local SQL/AI inference workloads, strict data sovereignty (floor telemetry cannot leave the premises raw), yet wants cloud-native Azure Portal management and seamless disaster recovery to Azure.

### Hybrid Solution
1. **Compute at the Edge:** Deployed a 4-node **Azure Local (formerly Azure Stack HCI)** hyperconverged cluster on-site, natively connected to **Azure Arc**.
2. **Workloads:** Runs **AKS enabled by Azure Arc** for factory AI vision containers + **Arc-enabled SQL Managed Instance** (evergreen auto-patched SQL with Azure cloud billing and local high availability).
3. **Private Backbone:** Connected to the nearest Azure Region via redundant **Azure ExpressRoute (Standard, Dual Peering Circuits, Private Peering)** for deterministic low-latency replication of anonymized analytics to Azure Synapse/Fabric without traversing the public internet.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure ExpressRoute and Azure Stack Portfolio](./06-Azure-ExpressRoute-and-Azure-Stack-Portfolio.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
