# 07 - Real-World Scenarios: Enterprise Hub-and-Spoke Networking

> **Focus:** Designing production Azure Hub-and-Spoke topologies with VNet Peering, User-Defined Routes (UDRs), Azure Firewall central inspection, Azure Bastion zero-public-IP management, Private Endpoints + Private DNS Zones, and ExpressRoute + VPN failover.

---

## 🌐 Scenario 1: Centralized Hub-and-Spoke Topology with Forced Tunneling (Zero Direct Internet Egress)

### Problem Statement
A regulated financial institution operates 12 application workloads (Payment APIs, Analytics, Core Ledger) in separate Spoke VNets. Security compliance mandates:
- **Zero direct outbound internet access** from any workload subnet.
- All East-West traffic (Spoke A ↔ Spoke B) and North-South traffic (Spoke ↔ Internet / On-Prem) **must pass through a central L4/L7 inspection firewall** with FQDN filtering and IDPS logging.
- Remember: **Azure VNet Peering is NON-TRANSITIVE!** Spoke A peered to Hub and Spoke B peered to Hub **cannot** talk to each other directly without a router/firewall in the Hub!

### Production Architecture Solution

```text
                       [ On-Premises Datacenter ]
                                   │
                        ExpressRoute + VPN Backup
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                    HUB VNET (10.0.0.0/16 - Connectivity Sub)            │
│  ┌──────────────────┐  ┌───────────────────────┐  ┌──────────────────┐  │
│  │ GatewaySubnet    │  │ AzureFirewallSubnet   │  │ AzureBastionSub. │  │
│  │ (10.0.1.0/26)    │  │ (10.0.2.0/26)         │  │ (10.0.3.0/26)    │  │
│  │ ER + VPN GW      │  │ Azure Firewall Prem.  │  │ Bastion Standard │  │
│  │                  │  │ (10.0.2.4)            │  │ (No Public VM IP)│  │
│  └──────────────────┘  └──────────┬────────────┘  └──────────────────┘  │
└───────────────────────────────────┼─────────────────────────────────────┘
        VNet Peering                │                 VNet Peering
    (AllowGatewayTransit)           │             (AllowGatewayTransit)
         ┌──────────────────────────┴──────────────────────────┐
         ▼                                                     ▼
┌──────────────────────────────┐                 ┌──────────────────────────────┐
│ SPOKE A: App Prod            │                 │ SPOKE B: Data Prod           │
│ (10.10.0.0/16)               │                 │ (10.20.0.0/16)               │
│ • UseRemoteGateways = true   │                 │ • UseRemoteGateways = true   │
│ • UDR on App Subnet:         │                 │ • UDR on Data Subnet:        │
│   0.0.0.0/0  → 10.0.2.4 (FW) │                 │   0.0.0.0/0  → 10.0.2.4 (FW) │
│   10.20.0.0/16 → 10.0.2.4    │                 │   10.10.0.0/16 → 10.0.2.4    │
└──────────────────────────────┘                 └──────────────────────────────┘
```

### Why Every Piece Matters
1. **Non-Transitive Peering Solved via UDR + Azure Firewall:** Spoke A attaches a Route Table (`rt-spoke-a`) sending `0.0.0.0/0` AND `10.20.0.0/16` to **`NextHopType = VirtualAppliance` (`10.0.2.4`)**. Now Azure Firewall inspects both internet egress and Spoke-to-Spoke traffic!
2. **Gateway Transit Flag Alignment:** Hub peering sets `--allow-gateway-transit true` (and `--allow-forwarded-traffic true`); Spoke peering sets `--use-remote-gateways true` — letting all 12 spokes share **one** expensive ExpressRoute/VPN Gateway in the Hub!
3. **BGP Propagation Guardrail:** Disable BGP route propagation on Spoke route tables (`--disable-bgp-route-propagation true`) if on-prem advertises a `0.0.0.0/0` default route that would bypass Azure Firewall.

---

## 🔒 Scenario 2: Private Endpoints vs. Service Endpoints for PaaS Data Protection

### Problem Statement
An AKS cluster and several backend VMs access **Azure SQL Database** and **Azure Blob Storage**. Security rejects exposing PaaS public endpoints even when locked down by IP firewall rules, AND requires on-premises servers connected via ExpressRoute to resolve and reach Azure SQL purely over private RFC 1918 IP addresses.

### Architectural Decision: **Azure Private Endpoints + Private DNS Zones**

| Requirement | VNet Service Endpoints | Azure Private Endpoints (Private Link) |
| :--- | :--- | :--- |
| **IP Address of PaaS** | Still resolves to **Public IP** (routed over Azure backbone) | Assigned a **Private IP** inside your VNet subnet (e.g., `10.10.4.5`) |
| **On-Premises Access (VPN/ER)** | ❌ **NOT reachable** from on-prem directly | ✅ **Fully reachable** over VPN / ExpressRoute |
| **Data Exfiltration Protection** | ❌ Vulnerable (allows access to *any* Storage Account in region unless policies added) | ✅ **Locked to 1 specific resource** (eliminates exfiltration to rogue accounts!) |
| **DNS Requirement** | None (public DNS) | Requires **Private DNS Zone** (`privatelink.blob.core.windows.net`, `privatelink.database.windows.net`) linked to Hub VNet + **Azure DNS Private Resolver** for on-prem queries |

**Implementation Pattern:** Disable public network access (`publicNetworkAccess: Disabled`) on SQL & Storage, deploy Private Endpoints into `snet-private-endpoints`, centralize all `privatelink.*` Private DNS Zones in the Hub Connectivity subscription, and link them to every Spoke VNet.

---

## 🛡️ Scenario 3: Zero-Public-IP VM Administration Using Azure Bastion

### Problem Statement
Penetration testers discovered 40 VMs across Dev and Prod with Public IPs and NSG rules allowing SSH (`22`) and RDP (`3389`) from corporate NAT IPs — leaving them exposed to brute-force scans and credential stuffing.

### Production Solution
1. **Remove ALL Public IPs from VMs** and enforce an Azure Policy (`Deny-PublicIP-On-NIC`) across Workload subscriptions.
2. Deploy **one centralized Azure Bastion (Standard SKU)** inside the Hub VNet's dedicated **`AzureBastionSubnet`** (minimum `/26` CIDR!).
3. Enable **VNet Peering support** (Standard SKU feature) + **Native Client Support (`az network bastion ssh` / `rdp`)** + **IP-Based Connection**.
4. Engineers connect via TLS `443` through the Azure Portal or native terminal without ever exposing ports `22`/`3389` to the public internet, and Azure Bastion seamlessly reaches VMs in all peered Spoke VNets!

---

## 🔀 Scenario 4: High-Availability Hybrid Connectivity (ExpressRoute + Site-to-Site VPN Failover)

### Problem Statement
A manufacturing enterprise migrates SAP ERP to Azure and needs deterministic sub-10ms latency with 10 Gbps throughput from its primary datacenter, **plus** automatic encrypted failover if the telecom carrier cuts the fiber circuit.

### Architecture Design
- **Primary Path:** **Azure ExpressRoute (Standard/Premium)** via two diverse peering locations (active-active BGP sessions across primary & secondary Microsoft Enterprise Edge routers — 99.95% SLA).
- **Secondary Failover Path:** **Active-Active Route-Based Azure VPN Gateway (`VpnGw2AZ`)** over the public internet using IPSec/IKEv2, coexisting in the exact same `GatewaySubnet` (`/27` or `/26`).
- **Automatic Route Preference:** Azure's Longest Prefix Match & route source priority automatically prefers **ExpressRoute BGP routes over VPN Gateway BGP routes** for identical prefixes. If the ExpressRoute circuit drops, BGP withdraws the ER routes and traffic fails over seamlessly to the IPSec VPN tunnel!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Hybrid Connectivity Azure VPN Gateway and ExpressRoute](./06-Hybrid-Connectivity-Azure-VPN-Gateway-and-ExpressRoute.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
