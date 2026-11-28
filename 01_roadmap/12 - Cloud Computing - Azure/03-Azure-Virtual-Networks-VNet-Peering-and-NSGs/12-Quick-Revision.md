# 12 - Quick Revision: Azure Networking Cheat Sheet

> **Focus:** Rapid exam & interview reference covering VNet CIDR math, NSGs & ASGs, VNet Peering, UDR route selection, Private Endpoints vs. Service Endpoints, Bastion, NAT Gateway, and Hybrid Connectivity.

---

## 🔢 1. Must-Know Azure Networking Numbers & Special Subnets

| Concept / Resource | Exact Rule / Value |
| :--- | :--- |
| **Reserved IPs per Azure Subnet** | **5 IPs** (`.0` network, `.1` gateway, `.2`/`.3` Azure DNS, last = broadcast). Smallest subnet = `/29` (3 usable IPs). |
| **Azure WireServer Virtual IP** | **`168.63.129.16`** (LB Health Probes, Azure DNS, DHCP, VM Agent — NEVER block!) |
| **Azure IMDS Virtual IP** | **`169.254.169.254`** (VM Metadata & Managed Identity tokens — link-local only) |
| **Mandatory Gateway Subnet** | **`GatewaySubnet`** (min `/27`, recommended **`/26`** for VPN + ExpressRoute coexistence) |
| **Mandatory Firewall Subnet** | **`AzureFirewallSubnet`** (min **`/26`**) |
| **Mandatory Bastion Subnet** | **`AzureBastionSubnet`** (min **`/26`**) |
| **NAT Gateway SNAT Capacity** | **64,512 SNAT ports per Public IP** (up to 16 Public IPs = 1,032,192 ports) |

---

## 🛡️ 2. NSGs, ASGs & Route Selection Priority

- **NSG Properties:** **Stateful** L4 filter; rules evaluated lowest priority **`100` → `4096`** (first match wins); defaults (`65000`, `65001`, `65500`) cannot be deleted.
- **Subnet + NIC NSG Order:**
  - **Inbound:** Subnet NSG **first** → NIC NSG **second** (BOTH must allow!).
  - **Outbound:** NIC NSG **first** → Subnet NSG **second** (BOTH must allow!).
- **ASG (Application Security Group):** Logical VM NIC tags (`asg-web`, `asg-db`) replacing hardcoded IPs in NSG rules (all NICs must be in the same VNet).
- **Route Selection Order:**
  1. **Longest Prefix Match (LPM)** ALWAYS wins first (`/24` beats `/16` beats `0.0.0.0/0`).
  2. **Tie-breaker (exact same prefix):** **UDR** > **BGP** > **Azure System Default Route**.
- **NVA Checklist:** Custom router/firewall VM MUST have **Azure NIC IP Forwarding enabled** (`--ip-forwarding true`) + OS IP forwarding enabled!

---

## 🔗 3. VNet Peering, Private Endpoints & Hybrid Matrix

| Feature | Key Behavior & Gotchas |
| :--- | :--- |
| **VNet Peering** | Local (same region) or Global (cross-region); **NON-TRANSITIVE**; **no overlapping CIDRs**; requires peering on BOTH VNets (`Connected`). |
| **Gateway Transit** | Hub peering: `AllowGatewayTransit = true` \| Spoke peering: `UseRemoteGateways = true` (shares 1 Hub VPN/ER Gateway). |
| **Service Endpoints** | Free; Azure backbone to PaaS **Public IP**; ❌ NO on-prem access; ❌ weaker exfiltration protection. |
| **Private Endpoints** | Private RFC 1918 NIC in your subnet for **1 specific resource**; ✅ works over VPN/ER; requires **Private DNS Zone** (`privatelink.*`) linked to VNet! |
| **Azure Bastion** | Browser/CLI TLS `443` SSH/RDP to private VMs (zero Public IPs on VMs!); **Standard SKU** required for VNet Peering & Native CLI (`az network bastion ssh`). |
| **VPN Gateway vs. ExpressRoute** | **VPN:** Public internet + IPSec encrypted (up to 10 Gbps). **ExpressRoute:** Private telecom fiber (up to 100 Gbps), **NOT encrypted by default** (add MACsec or IPSec over ER). |

---

## 💻 4. Essential Diagnostic & Networking CLI One-Liners

```bash
# View effective merged NSG rules & route table actually applied to a VM NIC
az network nic list-effective-nsg -g <RG> -n <NIC_NAME> -o json
az network nic show-effective-route-table -g <RG> -n <NIC_NAME> -o table

# Network Watcher: Pinpoint exact blocking NSG rule & Next Hop
az network watcher test-ip-flow --direction Inbound --protocol TCP --local 10.1.1.4:443 --remote 1.2.3.4:50000 --vm <VM> -g <RG>
az network watcher show-next-hop -g <RG> --vm <VM> --source-ip 10.1.1.4 --dest-ip 10.2.1.4

# Connect via Azure Bastion Native SSH without a Public IP on the VM
az network bastion ssh -n bastion-hub -g <RG> --target-resource-id <VM_ID> --auth-type ssh-key --username azureuser --ssh-key ~/.ssh/id_rsa
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (04-Azure-Virtual-Machines-and-VM-Scale-Sets) →](../04-Azure-Virtual-Machines-and-VM-Scale-Sets/01-Azure-Virtual-Machine-Series-and-Sizing.md) |
