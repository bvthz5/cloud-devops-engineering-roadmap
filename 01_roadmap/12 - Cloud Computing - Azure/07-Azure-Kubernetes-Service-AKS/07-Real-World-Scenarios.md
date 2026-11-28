# 07 - Real-World Scenarios: Production AKS Microservices Architectures

> **Focus:** Designing enterprise-ready Azure Kubernetes Service (AKS) clusters covering Private Zero-Trust Banking Clusters, Multi-Pool System/User/Spot Node Isolation, Dual-Layer Autoscaling (HPA/KEDA + Cluster Autoscaler), Stateful Storage (Azure Disk vs. Azure Files CSI), and Zero-Downtime Upgrades.

---

## 🏦 Scenario 1: Enterprise Zero-Trust Private AKS Cluster for Regulated Microservices

### Problem Statement
A healthcare SaaS enterprise runs 45 patient-data microservices on AKS. Compliance mandates:
- **Zero public Kubernetes API Server exposure** (`kube-apiserver` must be unreachable from the internet).
- **Zero static secrets** anywhere in Kubernetes `Secrets` or `imagePullSecrets`.
- Strict Layer-7 ingress WAF protection + strict outbound FQDN inspection through a Hub Azure Firewall.
- Sub-millisecond service networking without exhausting the corporate `10.10.0.0/22` VNet CIDR.

### Production Architecture Solution

```text
  [ Internet HTTPS ] ──► Azure Application Gateway WAF_v2 (or App Gateway for Containers)
                                       │ Private Subnet Routing
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────────┐
│                  AKS PRIVATE CLUSTER (Standard Tier — 99.95% Uptime SLA)         │
│  • Control Plane: Private Endpoint ONLY (*.privatelink.eastus.azmk8s.io)         │
│  • Networking: Azure CNI Overlay + Cilium eBPF (Zero VNet IP Exhaustion!)        │
│  • Outbound Type: userDefinedRouting → Hub Azure Firewall (FQDN Allowlist)       │
│  • Auth: Entra ID + Azure RBAC (--disable-local-accounts)                        │
│  • Pod Auth: Workload Identity (OIDC) → Azure Key Vault & PostgreSQL             │
│  • Registry: Premium ACR (Private Link + --attach-acr AcrPull MI + Ratify)       │
│                                                                                  │
│  ┌─────────────────────────┐  ┌─────────────────────────┐  ┌──────────────────┐  │
│  │ System Node Pool (AZ1-3)│  │ User App Pool (AZ 1-3)  │  │ Spot Batch Pool  │  │
│  │ Taint: CriticalAddons   │  │ D4ds_v5 + Ephemeral OS  │  │ Spot VMs (-80%)  │  │
│  │ (CoreDNS, Metrics, CSI) │  │ (HPA + Cluster Autosc.) │  │ (KEDA Queue Job) │  │
│  └─────────────────────────┘  └─────────────────────────┘  └──────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

### Key Architectural Takeaways
1. **Standard Tier Control Plane (`--tier standard`):** Free tier AKS has **no financially backed API Server SLA**! Production clusters ALWAYS use **Standard Tier (`99.95%` AZ-backed API Server SLA)** so autoscalers, deployments, and `kubectl` never stall during control-plane failovers.
2. **Tainted System Node Pool (`CriticalAddonsOnly=true:NoSchedule`):** Isolates critical Kubernetes system pods (`coredns`, `metrics-server`, `konnectivity-agent`) onto dedicated System nodes (`min 3` across AZs 1, 2, 3) so a memory-leaking user app can NEVER OOM-kill CoreDNS and take down the whole cluster!
3. **Ephemeral OS Disks on Node Pools:** Stateless AKS worker nodes use free local Ephemeral OS disks for 2x faster node autoscaling and lower container image pull latency!

---

## ⚡ Scenario 2: Event-Driven Autoscaling with KEDA + Node Autoprovisioning (Karpenter)

### Problem Statement
An analytics platform receives 500,000 invoice messages in **Azure Service Bus** every Friday at 17:00 UTC and stays completely idle all weekend. CPU-based HPA alone reacts too slowly, and keeping 20 worker nodes idle over the weekend wastes **\$3,500/month**.

### Dual-Layer Scaling Solution
1. **Pod Layer — KEDA (`--enable-keda` AKS Add-on):**
   - Connects directly to Azure Service Bus via **Workload Identity** and scales worker pods from **`0 → 100` pods** based on exact **Queue Depth** (e.g., 1 pod per 200 queued messages) — scaling all the way down to **0 pods** on weekends!
2. **Node Layer — Spot User Node Pool + Cluster Autoscaler / Node Autoprovisioning (NAP / Karpenter):**
   - When KEDA schedules 80 `Pending` pods, **Cluster Autoscaler** (or **AKS Node Autoprovisioning powered by Karpenter**) provisions optimal **Azure Spot VMs** (`min=0, max=25`) in ~60–90 seconds!
   - When the queue drains, KEDA scales pods to `0`, and Cluster Autoscaler scales the Spot node pool cleanly back down to **`0` nodes** (`\$0` weekend compute!).

---

## 💾 Scenario 3: Choosing the Right Stateful CSI Storage on AKS (RWO vs. RWX)

### Problem Statement
Two teams deploy stateful apps onto AKS:
- **Team A (PostgreSQL / Kafka StatefulSet):** Needs dedicated, low-latency, high-IOPS block storage per replica (`pod-0` → `disk-0`, `pod-1` → `disk-1`).
- **Team B (Shared CMS / ML Model Artifacts):** Needs 12 web pods running across **multiple different worker nodes** to simultaneously read and write to the **exact same shared folder**.

### Storage Class Decision
| Requirement | CSI Driver & StorageClass | Access Mode | Critical Gotcha |
| :--- | :--- | :---: | :--- |
| **Team A (DB / Kafka)** | **Azure Disk CSI (`managed-csi-premium` / `PremiumV2_LRS`)** | **`ReadWriteOnce` (RWO)** | Can ONLY mount to **1 node at a time**! Use `ZRS` disks (`Premium_ZRS`) so pods can reschedule cleanly across Availability Zones! |
| **Team B (Shared Web / ML)** | **Azure Files CSI (`azurefile-csi-premium` SMB / NFS v4.1)** | **`ReadWriteMany` (RWX)** | Mounts simultaneously across **dozens of nodes**; use **Premium NFS v4.1** for POSIX Linux performance! |

---

## 🔄 Scenario 4: Zero-Downtime Kubernetes Upgrades (`PodDisruptionBudget` + `MaxSurge`)

### Problem Statement
During an upgrade from Kubernetes `1.30 → 1.31`, AKS cordoned and drained nodes one by one — inadvertently taking down a 2-replica payment service completely because both pods happened to land on the same drained node!

### Production Upgrade Safeguards
1. **Pod Topology Spread Constraints (`topologySpreadConstraints`):** Force replicas across **both different Nodes AND different Availability Zones** (`topology.kubernetes.io/zone` & `kubernetes.io/hostname`).
2. **PodDisruptionBudget (PDB):** Define `minAvailable: 1` (or `maxUnavailable: 25%`) on every critical deployment so `kubectl drain` waits until replacement pods pass Readiness Probes before evicting the next replica! *(Warning: Never set `minAvailable: 100%` or `maxUnavailable: 0` on a PDB — it will permanently deadlock AKS node upgrades!)*
3. **Node Pool Upgrade Surge (`--max-surge 33%`):** AKS spins up brand-new upgraded VM nodes **first**, schedules pods onto them, and only then drains and deletes the old nodes — ensuring zero capacity drop during upgrades!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - AKS Observability Container Insights and Prometheus Grafana](./06-AKS-Observability-Container-Insights-and-Prometheus-Grafana.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
