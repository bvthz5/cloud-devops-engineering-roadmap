# 09 - Interview Q&A: Azure Virtual Networks, Peering, NSGs & Hybrid Networking

> **Focus:** Deep technical interview questions covering VNet/Subnet reserved IPs, NSG vs. ASG evaluation, VNet Peering non-transitivity & Gateway Transit, UDR route selection priority, Private Endpoints vs. Service Endpoints, Azure Bastion, and `168.63.129.16`.

---

### Q1. If you create an Azure Subnet with CIDR `10.0.1.0/24` (256 total IPs), how many IP addresses are actually usable for VMs/Pods? Which exact IPs does Azure reserve?
**Answer:**
Only **251 IPs** are usable! Azure reserves **5 IP addresses** in every subnet (compared to standard networking's 2):
- **`.0`** — Network address
- **`.1`** — Reserved by Azure for the **default gateway**
- **`.2` & `.3`** — Reserved by Azure to map **Azure DNS IPs** to the VNet space
- **`.255`** — Network broadcast address
*(Smallest valid Azure subnet is `/29` → 8 total IPs minus 5 reserved = **3 usable IPs**!)*

---

### Q2. Are Azure Network Security Groups (NSGs) stateful or stateless? How are rules evaluated if NSGs exist on BOTH the Subnet and the NIC?
**Answer:**
- **Stateful:** If you allow Inbound TCP `443`, Azure automatically tracks the connection flow and permits the corresponding Outbound return traffic without requiring a matching Outbound rule (and vice versa).
- **Rule Priority:** Rules are evaluated from **lowest priority number (`100`) to highest (`4096`)**. Evaluation stops at the **first match**! Default rules (`65000`, `65001`, `65500`) sit at the bottom and cannot be deleted, only overridden by lower-numbered rules.
- **Dual Evaluation (Subnet + NIC):** Traffic must be allowed by **BOTH** NSGs independently!
  - **Inbound:** Subnet NSG first → NIC NSG second.
  - **Outbound:** NIC NSG first → Subnet NSG second.

---

### Q3. Explain Application Security Groups (ASGs) and why enterprises use them with NSGs.
**Answer:**
An **ASG** is a logical grouping tag attached to VM Network Interfaces (e.g., `asg-web-tier`, `asg-app-tier`, `asg-db-tier`) inside the same VNet. Instead of writing brittle NSG rules referencing hardcoded IP addresses (`10.0.1.4, 10.0.1.5, 10.0.1.6`), you write clean intent-based rules:
- *Allow TCP `1433` from Source `asg-app-tier` → Destination `asg-db-tier`.*
When new VMs scale up and join `asg-app-tier`, they automatically inherit exact micro-segmentation rules with zero NSG edits!

---

### Q4. Is Azure VNet Peering transitive? How do you enable Spoke A ↔ Spoke B communication in a Hub-and-Spoke topology?
**Answer:**
**No — VNet Peering is strictly non-transitive!** If Spoke A is peered to Hub and Spoke B is peered to Hub, Spoke A **cannot** reach Spoke B natively.
To enable transitive routing through the Hub:
1. Deploy a central router/firewall in the Hub (e.g., **Azure Firewall**, **Azure Virtual WAN Secured Hub**, or an NVA with **NIC IP Forwarding enabled**).
2. Enable **`AllowForwardedTraffic`** on the VNet Peerings.
3. Attach a **Route Table (UDR)** to Spoke A's subnets sending `10.20.0.0/16` (or `0.0.0.0/0`) to `NextHopType: VirtualAppliance` (`<Hub Firewall Private IP>`), and symmetrically on Spoke B!

---

### Q5. Explain Azure's Route Selection Priority Algorithm when multiple routes match a destination IP.
**Answer:**
Azure selects the next hop using a strict 2-step tie-breaker:
1. **Longest Prefix Match (LPM) ALWAYS wins first!** For example, a route for `10.10.1.0/24` beats `10.10.0.0/16` and `0.0.0.0/0` regardless of whether it came from System, BGP, or UDR!
2. **Exact Prefix Tie-Breaker (when two routes have the exact same CIDR prefix):**
   1. **User-Defined Route (UDR)** *(Highest priority)*
   2. **BGP Route** (learned via ExpressRoute / VPN Gateway)
   3. **Azure System Default Route** *(Lowest priority)*

---

### Q6. Compare Service Endpoints vs. Private Endpoints. Why is Private Endpoint the modern Zero-Trust standard?
**Answer:**
- **Service Endpoints:** Keep traffic on the Microsoft backbone to the PaaS service's **Public IP** (no private IP in your VNet). Free of charge, **NOT reachable from on-premises over VPN/ExpressRoute**, and does not prevent data exfiltration to an attacker's storage account in the same region.
- **Private Endpoints (Azure Private Link):** Injects a dedicated **Private IP NIC** inside your subnet mapped to **one single PaaS resource** (e.g., `stprod01`). Works seamlessly over **VNet Peering, VPN, and ExpressRoute**, completely blocks public internet access, and prevents exfiltration to external accounts! Requires DNS mapping via **Azure Private DNS Zones** (`privatelink.*`).

---

### Q7. What is the special Azure IP address `168.63.129.16`? What breaks if you accidentally block it in a firewall/NSG?
**Answer:**
`168.63.129.16` is Microsoft's virtual public platform IP (Azure WireServer) present in every Azure VNet. It provides four mission-critical platform services:
1. **Azure Load Balancer Health Probes** (blocking it causes LB to mark all healthy VMs as `DOWN`!).
2. **Azure Default DNS & Private DNS Zone recursive resolution**.
3. **VM Guest Agent heartbeats & extensions** (blocking it causes VM provisioning/extension failures).
4. **DHCP lease renewals**.
*(Default NSG rule `AllowAzureLoadBalancerInBound` permits probes from `168.63.129.16` — never block it in guest OS firewalls like `iptables`/`ufw`!)*

---

### Q8. What are the mandatory subnet naming & sizing rules for Azure Bastion, Azure Firewall, and VPN/ExpressRoute Gateways?
**Answer:**
Azure mandates **exact case-sensitive subnet names** for managed network appliances:
- **VPN / ExpressRoute Gateway:** Must be named **`GatewaySubnet`** (minimum `/27`, recommended **`/26`** if coexisting VPN + ExpressRoute; never attach a restrictive NSG!).
- **Azure Firewall:** Must be named **`AzureFirewallSubnet`** (minimum **`/26`**; plus `AzureFirewallManagementSubnet` `/26` if forced tunneling is enabled).
- **Azure Bastion:** Must be named **`AzureBastionSubnet`** (minimum **`/26`**).

---

### Q9. How do ExpressRoute and Site-to-Site VPN differ in architecture, encryption, latency, and SLA?
**Answer:**
- **Site-to-Site VPN Gateway:** Traverses the **public internet** using **IPSec/IKEv2 encryption**; fast to deploy (~30 mins), cost-effective, max aggregate throughput up to **10 Gbps** (`VpnGw5`), SLA **99.95%**.
- **Azure ExpressRoute:** Dedicated **private Layer-2/Layer-3 telecom fiber** bypassing the public internet entirely; predictable ultra-low latency, bandwidth up to **100 Gbps** (ExpressRoute Direct), SLA **99.95%**. **Critical Security Gotcha:** ExpressRoute is private (off the internet) but **NOT encrypted by default** — regulated enterprises add **MACsec** (Layer 2 on ExpressRoute Direct) or run an **IPSec VPN tunnel over ExpressRoute Private Peering**!

---

### Q10. Why should production VNets attach an Azure NAT Gateway instead of relying on Azure's default outbound internet access?
**Answer:**
1. **Microsoft is deprecating default outbound access** for new subnets (new VNets/subnets should define explicit outbound connectivity).
2. **Eliminates SNAT Port Exhaustion:** Default/Load Balancer outbound gives limited pre-allocated SNAT ports; **Azure NAT Gateway** dynamically allocates **64,512 SNAT ports per Public IP** (up to 16 IPs = 1,032,192 ports) across the entire subnet.
3. **Predictable Static Egress IPs:** Third-party banking/SaaS APIs can safely allowlist your NAT Gateway's Public IP Prefix.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
