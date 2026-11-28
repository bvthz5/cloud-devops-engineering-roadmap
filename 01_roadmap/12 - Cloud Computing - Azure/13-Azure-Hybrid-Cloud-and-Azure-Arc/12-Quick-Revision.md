# 12 - Quick Revision: Azure Hybrid Cloud & Azure Arc Cheat Sheet

> **Rapid Review:** Azure Arc Servers, Arc Kubernetes & Flux v2 GitOps, Arc Data Services, ExpressRoute vs. VPN, and Azure Hybrid hardware portfolio.

---

## 🌐 1. Azure Arc Capabilities Matrix

| Arc Pillar | ARM Resource Type | Core Agent / Component | Key Enterprise Capabilities |
| :--- | :--- | :--- | :--- |
| **Arc-Enabled Servers** | `Microsoft.HybridCompute/machines` | `azcmagent` (`himdsd`, `gcad`, `extd`) | Entra Managed Identity (`localhost:40342`), Azure Policy Machine Config, AMA, Defender, Update Manager, OpenSSH |
| **Arc-Enabled Kubernetes** | `Microsoft.Kubernetes/connectedClusters` | `azure-arc` namespace pods | **Flux v2 GitOps** (`microsoft.flux`), **Cluster Connect** (`kubectl` zero-VPN), OPA Gatekeeper Policy, Container Insights |
| **Arc-Enabled Data Services** | `Microsoft.AzureArcData/...` | Arc Data Controller on K8s | Evergreen **SQL Managed Instance** on-prem/multi-cloud; Direct vs. Indirect connected billing modes |
| **Arc-Enabled VMware / SCVMM** | Resource Bridge Appliance | Arc Resource Bridge VM | Self-service VM create/resize/delete on on-prem vCenter directly from Azure Portal/ARM! |

> **Pricing Rule:** Core Azure Arc ARM onboarding, tags, RBAC, and Resource Graph inventory are **FREE ($0)**; you only pay for attached add-on services (Update Manager, Machine Config, Defender, Log Analytics, SQL MI vCores).

---

## 🔧 2. `azcmagent` 3 Core Daemons & Connectivity Rules
- **`himdsd`:** Hybrid Instance Metadata Service — heartbeats + **Managed Identity tokens (`127.0.0.1:40342`)**.
- **`gcad`:** Guest Configuration — OS-level **Azure Policy Machine Configuration** auditing/remediation.
- **`extd`:** Extension Manager — remote install/upgrade of **AMA**, **Defender**, Custom Script, OpenSSH.
- **Firewall Rules:** Strictly **Outbound HTTPS (`TCP 443`)** only; **MUST bypass proxy TLS/SSL inspection** (or use **Azure Arc Private Link Scope** over ExpressRoute/VPN).
- **Onboarding RBAC:** Always use least-privilege **`Azure Connected Machine Onboarding`** role on the Service Principal.

---

## 🔌 3. Hybrid Connectivity: ExpressRoute vs. Site-to-Site VPN

| Feature | Site-to-Site VPN | Azure ExpressRoute |
| :--- | :--- | :--- |
| **Path & Speed** | Public Internet (IPsec) — up to 10 Gbps | Dedicated Private Fiber — **50 Mbps to 100 Gbps** |
| **Peering Types** | VNet Private Routing | **Private Peering** (VNets/Private Endpoints) + **Microsoft Peering** (M365/Public PaaS) |
| **Encryption** | Built-in IPsec/IKEv2 | Private Layer 2/3 (Add **MACsec** on ER Direct or **IPsec over ER** for encrypted payload) |
| **Site-to-Site WAN** | Virtual WAN / Hub-Spoke | **ExpressRoute Global Reach** (connect on-prem sites over Microsoft's global fiber!) |

---

## 🖥️ 4. Azure Hybrid Hardware Portfolio (Decision Tree)

| Product | Connectivity Requirement | Best Use Case |
| :--- | :--- | :--- |
| **Azure Local** *(formerly Azure Stack HCI)* | Periodic sync (connected via Arc) | Modernizing branch/factory datacenters running hyperconverged VMs + **AKS Arc** |
| **Azure Stack Hub** | **Fully Disconnected / Air-Gapped** capable | Defense, maritime, sovereign isolated environments needing a full local ARM cloud |
| **Azure Stack Edge** | Edge cloud-managed (GPU/FPGA HaaS) | Real-time IoT AI/ML inference & local pre-processing before Blob upload |

---

## 💻 5. Essential Azure Arc CLI Commands

```bash
# Onboard & Verify External Linux Server
sudo azcmagent connect --resource-group rg-arc --tenant-id <TID> --location eastus --subscription-id <SUB>
sudo azcmagent show
sudo azcmagent check --location eastus

# Onboard External K8s Cluster & Connect via Zero-VPN Cluster Connect
az connectedk8s connect --name arc-edge-01 --resource-group rg-arc --location eastus
az connectedk8s proxy   --name arc-edge-01 --resource-group rg-arc

# Deploy Self-Healing Flux v2 GitOps Configuration
az k8s-configuration flux create -g rg-arc -c arc-edge-01 -t connectedClusters \
  -n gitops-prod --namespace flux-prod --scope cluster \
  --url https://github.com/org/k8s-gitops --branch main \
  --kustomization name=apps path=./apps/prod prune=true
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (14-Azure-Cost-Management-FinOps-and-Well-Architected) →](../14-Azure-Cost-Management-FinOps-and-Well-Architected/01-Azure-Cost-Management-and-Billing-Architecture.md) |
