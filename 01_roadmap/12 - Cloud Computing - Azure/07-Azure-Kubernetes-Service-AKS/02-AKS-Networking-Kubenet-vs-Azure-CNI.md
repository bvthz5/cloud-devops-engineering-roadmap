# 02 - AKS Networking: Kubenet vs. Azure CNI vs. Azure CNI Overlay & Cilium

> **Focus:** Container Network Interface (CNI) architecture models, VNet IP address exhaustion math, Azure CNI Overlay & Cilium eBPF data plane, Network Policies (Azure NPM / Calico / Cilium), Private AKS Clusters, and Egress Outbound Types (`loadBalancer`, `managedNATGateway`, `userDefinedRouting`).

---

## 🌐 1. Kubenet vs. Azure CNI vs. Azure CNI Overlay

```text
┌──────────────────────────────────────┐       ┌──────────────────────────────────────┐
│       Kubenet (Legacy / Retiring)    │       │   Azure CNI (Direct VNet Pod IPs)    │
│                                      │       │                                      │
│  • Pods get private internal IPs     │       │  • Every Pod gets a REAL VNet IP     │
│  • Node acts as a NAT gateway + UDR  │       │  • Direct routing to databases/VNet  │
│  • Conserves VNet IP addresses       │       │  • Fast, sub-ms network performance  │
│  • Max 400 routes in Azure UDR table │       │  • High risk of Subnet IP exhaustion │
│    (Caps cluster at 400 nodes!)      │       │    (Requires massive /20 subnets)    │
└──────────────────────────────────────┘       └──────────────────────────────────────┘
```

### 🚀 Azure CNI Overlay + Cilium (The Modern Production Standard):
**Azure CNI Overlay** combines the high performance of Azure CNI with the IP conservation of Kubenet. **Nodes** receive IP addresses from your VNet subnet, while **Pods** receive private non-overlapping overlay CIDRs (e.g., `10.244.0.0/16`) routed transparently by **Azure SDN** — **zero UDR hop limits** (scales up to **5,000 nodes / 250 pods per node**!) and zero VNet IP exhaustion!

Pairing **Azure CNI Overlay** with **Azure CNI Powered by Cilium (`--network-dataplane cilium`)** replaces legacy `iptables`/`kube-proxy` with kernel-level **eBPF** packet processing — drastically reducing latency at thousands of services AND providing native L3/L4/L7 Kubernetes Network Policy enforcement!

---

## 📊 2. Complete AKS Network Plugin Comparison Matrix

| Feature | Kubenet *(Legacy — Retiring 2028)* | Azure CNI (Static / Node Subnet) | Azure CNI (Dynamic IP Alloc.) | Azure CNI Overlay *(Recommended)* | Azure CNI Overlay + **Cilium eBPF** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Pod IP Source** | Internal NAT CIDR | Same VNet Subnet as Nodes | Dedicated Pod Subnet in VNet | Private Overlay CIDR | Private Overlay CIDR |
| **VNet IPs Consumed** | 1 per Node | `(Nodes + 1) × (MaxPods + 1)` | Only active Pods + Nodes | **1 per Node ONLY!** | **1 per Node ONLY!** |
| **Max Nodes / Cluster** | 400 (UDR route limit!) | 5,000 (subnet limited) | 5,000 | **5,000** | **5,000** |
| **Direct Pod IP from On-Prem** | ❌ No (SNAT to Node IP) | ✅ Yes | ✅ Yes | ❌ No (SNAT to Node IP) | ❌ No (use CNI Node Subnet + Cilium if needed) |
| **Network Policy Engine** | Calico | Azure NPM / Calico / Cilium | Azure NPM / Calico / Cilium | Cilium / Calico | **Cilium eBPF (L3/L4/L7 + Hubble)** |
| **Best Use Case** | Legacy clusters only | Compliance needing routable Pod IPs | Routable Pod IPs with tighter sizing | **Default for 90% of AKS clusters** | **High-scale, zero-trust, low-latency prod** |

---

## 🧮 3. Subnet IP Exhaustion Math (Classic AZ-104 / Architecture Trap!)

Suppose you deploy **Azure CNI (Static Node Subnet)** with `50 nodes`, `max-pods = 30`, and `max-surge = 10%` (5 upgrade buffer nodes):
$$\text{Required VNet IPs} = (\text{Nodes} + \text{Surge}) \times (\text{MaxPods} + 1) = (50 + 5) \times 31 = \mathbf{1,705\text{ IPs}}$$
- A `/22` subnet (`1,019` usable IPs) **FAILS** during cluster scale-up or Kubernetes version upgrade! You need at least a `/21` (`2,043` usable IPs).
- By contrast, with **Azure CNI Overlay**, those same `55 nodes` consume only **`55` VNet IPs** (fits comfortably inside a `/25` subnet with room to spare!).

---

## 🔒 4. Private AKS Clusters & Egress Outbound Types

### Private AKS Cluster (`--enable-private-cluster`)
- The Kubernetes API Server (`kube-apiserver`) receives **zero public IP** — it is exposed strictly via an **Azure Private Endpoint** inside your VNet (`*.privatelink.<region>.azmk8s.io`).
- Engineers and CI/CD runners connect only via **Azure Bastion / Jumpbox**, **VPN/ExpressRoute**, **Private Self-Hosted GitHub/ADO Agents**, or `az aks command invoke`!

### AKS Outbound (Egress) Types Compared
| Outbound Type | How Nodes Reach the Internet | Production Recommendation |
| :--- | :--- | :--- |
| **`loadBalancer`** *(Default)* | Standard Public LB outbound rules (limited SNAT ports per node) | Dev/test or moderate egress; risks SNAT exhaustion at scale |
| **`managedNATGateway`** | Azure-managed NAT Gateway (**64,512 SNAT ports/IP**) | ✅ **Best for high-egress public-outbound production AKS!** |
| **`userDefinedRouting` (UDR)** | Routes `0.0.0.0/0` through Hub **Azure Firewall / NVA** (requires zero Public LB!) | ✅ **Mandatory for strict enterprise Hub-Spoke forced tunneling!** |

```bash
# Create a modern AKS Cluster with Azure CNI Overlay + Cilium eBPF + Managed NAT Gateway!
az aks create \
  --resource-group rg-aks-prod \
  --name aks-prod-cilium \
  --network-plugin azure \
  --network-plugin-mode overlay \
  --network-dataplane cilium \
  --pod-cidr 10.244.0.0/16 \
  --service-cidr 10.245.0.0/16 \
  --dns-service-ip 10.245.0.10 \
  --vnet-subnet-id "$AKS_SUBNET_ID" \
  --outbound-type managedNATGateway \
  --nat-gateway-managed-outbound-ip-count 2 \
  --enable-managed-identity
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - AKS Architecture Managed Control Plane and Node Pools](./01-AKS-Architecture-Managed-Control-Plane-and-Node-Pools.md) | [Index](../../../README.md) | [03 - AKS Authentication Entra ID Integration and Workload Identity →](./03-AKS-Authentication-Entra-ID-Integration-and-Workload-Identity.md) |
