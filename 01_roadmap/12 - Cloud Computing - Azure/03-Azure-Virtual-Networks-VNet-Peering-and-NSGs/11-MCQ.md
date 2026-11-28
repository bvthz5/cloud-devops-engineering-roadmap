# 11 - MCQ: Azure Virtual Networks, Peering, NSGs & Hybrid Connectivity

> **Focus:** AZ-104 & AZ-700 scenario-based questions testing VNet CIDR & reserved IPs, NSGs/ASGs, VNet Peering, UDRs, Azure Bastion, Private Endpoints, NAT Gateway, VPN Gateway, and ExpressRoute.

---

### Question 1
You create an Azure subnet with CIDR `10.10.1.0/26` (64 total IP addresses). How many IP addresses are available for deploying Virtual Machines in this subnet?
- A) 62
- B) 61
- C) 59
- D) 64

### Question 2
A Virtual Machine `vm-app` has NSG `nsg-subnet` attached to its Subnet AND `nsg-nic` attached to its Network Interface. `nsg-subnet` allows Inbound TCP `443`, while `nsg-nic` only has Azure default rules. What happens to incoming HTTPS traffic from the internet?
- A) Allowed, because the Subnet NSG takes precedence over the NIC NSG
- B) Blocked, because Inbound traffic must be allowed by BOTH the Subnet NSG AND the NIC NSG independently
- C) Allowed, because Azure default NIC rules permit internet TCP `443`
- D) Blocked only if the VM has a Public IP

### Question 3
VNet A is peered to VNet Hub, and VNet B is peered to VNet Hub. No Azure Firewall or NVA is deployed in VNet Hub. Can a VM in VNet A communicate directly with a VM in VNet B?
- A) Yes, VNet Peering is transitive by default
- B) Yes, as long as both VNets are in the same region
- C) No, Azure VNet Peering is non-transitive; you must peer A↔B directly or route through a Hub NVA/Firewall using UDRs
- D) Yes, if `AllowGatewayTransit` is checked on both spokes

### Question 4
A subnet's Route Table has a User-Defined Route `10.20.0.0/16 → VirtualAppliance (10.0.2.4)`. The subnet also receives a more specific BGP route `10.20.1.0/24 → VirtualNetworkGateway` from ExpressRoute. Which route will Azure choose for traffic destined to `10.20.1.50`?
- A) The UDR (`10.20.0.0/16`), because UDRs always override BGP routes
- B) The BGP route (`10.20.1.0/24`), because Longest Prefix Match (`/24` > `/16`) is evaluated BEFORE route source priority
- C) Azure load-balances packets equally across both paths (ECMP)
- D) Traffic is dropped due to route conflict

### Question 5
What is the **mandatory, exact** subnet name and minimum CIDR size required to deploy **Azure Bastion**?
- A) `BastionSubnet` with minimum `/28`
- B) `AzureBastionSubnet` with minimum `/26`
- C) `GatewaySubnet` with minimum `/27`
- D) Any custom name with minimum `/24`

### Question 6
You deployed a Private Endpoint for Azure SQL Database (`sql-prod.database.windows.net`) and disabled public network access. VMs in your VNet still resolve `sql-prod.database.windows.net` to a Public IP (`40.x.x.x`) and receive firewall errors. What is most likely missing?
- A) An outbound NSG rule permitting port 80
- B) A **Virtual Network Link** attaching the Private DNS Zone (`privatelink.database.windows.net`) to your VNet
- C) A Public IP attached to the Private Endpoint NIC
- D) VNet Service Endpoints enabled on the same subnet

### Question 7
You deploy a Linux Network Virtual Appliance (NVA) router in a Hub VNet and configure Spoke UDRs to point `0.0.0.0/0` to the NVA's private IP (`10.0.2.4`). Packets arrive at the NVA NIC but are silently dropped by Azure before being forwarded. Which Azure setting did you forget to enable?
- A) Accelerated Networking
- B) **IP Forwarding** on the NVA's Azure NIC (plus OS `net.ipv4.ip_forward = 1`)
- C) DDoS Protection Standard
- D) Gateway Transit on the NVA subnet

### Question 8
Which statement accurately compares **Azure VNet Service Endpoints** and **Azure Private Endpoints**?
- A) Service Endpoints assign a Private RFC 1918 IP inside your VNet; Private Endpoints use Public IPs
- B) Private Endpoints assign a Private IP inside your VNet, work across VPN/ExpressRoute from on-premises, and protect against data exfiltration to other accounts
- C) Service Endpoints cost more per hour than Private Endpoints
- D) Both Service Endpoints and Private Endpoints require Private DNS Zones

### Question 9
Your AKS nodes and VMs make tens of thousands of simultaneous outbound HTTPS calls to external APIs and suffer intermittent SNAT port exhaustion errors. Which Azure service is purpose-built to solve outbound SNAT exhaustion with 64,512 SNAT ports per Public IP?
- A) Azure Bastion
- B) Azure Application Gateway
- C) Azure NAT Gateway
- D) Azure Front Door

### Question 10
Which special Microsoft platform IP (`WireServer`) must **never** be blocked in guest firewalls because it provides Azure Load Balancer health probes, Azure DNS resolution, and VM Guest Agent heartbeats?
- A) `169.254.169.254`
- B) `168.63.129.16`
- C) `10.0.0.1`
- D) `127.0.0.53`

### Question 11
A bank deploys **Azure ExpressRoute** for private 10 Gbps connectivity from its datacenter to Azure and asks whether traffic traversing the ExpressRoute fiber is encrypted end-to-end by default. What is the accurate answer?
- A) Yes, ExpressRoute uses IPSec AES-256 by default
- B) No — ExpressRoute is private (off the public internet), NOT encrypted by default; add MACsec (ExpressRoute Direct) or IPSec VPN over ExpressRoute Private Peering for encryption
- C) Yes, TLS 1.3 is automatically applied at the BGP edge
- D) ExpressRoute only carries encrypted HTTP traffic

### Question 12
In a Hub-and-Spoke topology where a single **VPN Gateway** resides in the Hub VNet and must be shared by 5 Spoke VNets, which peering flags must be enabled?
- A) `UseRemoteGateways` on Hub; `AllowGatewayTransit` on Spokes
- B) `AllowGatewayTransit` on Hub; `UseRemoteGateways` on Spokes
- C) `AllowForwardedTraffic` only, on Hub
- D) Deploy a separate VPN Gateway inside every Spoke VNet

---

<details>
<summary><strong>✅ Click to Reveal Answer Key & Explanations</strong></summary>

1. **C) 59** — Azure reserves **5 IPs** per subnet (`.0`, `.1`, `.2`, `.3`, and broadcast). `64 - 5 = 59` usable IPs.
2. **B) Blocked, because Inbound traffic must be allowed by BOTH the Subnet NSG AND the NIC NSG independently** — Default NSG rule `DenyAllInBound` (`65500`) on `nsg-nic` drops external internet traffic on port 443.
3. **C) No, Azure VNet Peering is non-transitive** — You need direct peering or a Hub NVA/Azure Firewall with UDRs and `AllowForwardedTraffic`.
4. **B) The BGP route (`10.20.1.0/24`), because Longest Prefix Match (`/24` > `/16`) is evaluated BEFORE route source priority** — Source precedence (UDR > BGP > System) only breaks ties on **identical** prefixes!
5. **B) `AzureBastionSubnet` with minimum `/26`** — Exact case-sensitive name required; smaller subnets fail deployment.
6. **B) A Virtual Network Link attaching the Private DNS Zone (`privatelink.database.windows.net`) to your VNet** — Without the Private DNS Zone link, Azure DNS resolves the public CNAME instead of the Private Endpoint's private IP.
7. **B) IP Forwarding on the NVA's Azure NIC** — Without Azure NIC IP Forwarding, the Azure SDN fabric drops packets destined for IPs other than the NIC's own address.
8. **B) Private Endpoints assign a Private IP inside your VNet, work across VPN/ExpressRoute, and protect against data exfiltration** — Service Endpoints route to PaaS public IPs and are inaccessible from on-premises networks.
9. **C) Azure NAT Gateway** — Dynamically allocates up to 64,512 outbound SNAT ports per Public IP (up to 16 Public IPs = 1M+ ports) across attached subnets.
10. **B) `168.63.129.16`** — (`169.254.169.254` is IMDS for VM metadata & Managed Identity tokens; `168.63.129.16` is Azure WireServer for LB health probes, DNS, DHCP, and VM agent!).
11. **B) No — ExpressRoute is private, NOT encrypted by default** — Use MACsec (L2) or IPSec VPN over ExpressRoute (L3) when compliance requires wire-level encryption.
12. **B) `AllowGatewayTransit` on Hub; `UseRemoteGateways` on Spokes** — Remember: the Hub *allows* transit; the Spoke *uses* the remote gateway!

</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
