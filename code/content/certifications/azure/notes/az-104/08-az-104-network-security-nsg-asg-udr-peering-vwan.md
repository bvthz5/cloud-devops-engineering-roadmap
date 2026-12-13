# AZ-104 Network Security: VNets, VNM, NSGs, ASGs, UDRs, Peering & Virtual WAN

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Protect network infrastructure in Azure (Part 1)* (Microsoft Cloud Security Benchmark network controls, Azure Virtual Network Manager, NSG 5-tuple & double evaluation, ASGs, User-Defined Routes & Longest Prefix Match, VNet Peering vs. Gateway Transit, Azure Virtual WAN).

![Azure Network Control: NSGs, ASGs, UDRs, Peering and Virtual WAN](../../../../../../assets/certifications/azure/12-az104-vnet-nsg-asg-udr-peering-vwan.jpg)

---

## 1. Microsoft Cloud Security Benchmark (`MCSB`) Network Controls

Before configuring VNets, align architecture with Azure's core **Network Security (`NS-*`)** and governance controls:

| Control ID | Focus Area | Required Best Practice |
|---|---|---|
| **`NS-1`** | Network segmentation boundaries | Deploy **VNets & Subnets**, isolate workloads into tiers, apply **NSGs/ASGs**, lock PaaS with Private Link |
| **`NS-2`** | Secure cloud-native services | Restrict internet access to Azure PaaS using **Private Endpoints** and built-in PaaS firewalls |
| **`NS-3`** | Edge firewalls | Deploy **Azure Firewall** at egress/hub boundaries and **WAF** (`Front Door` / `App Gateway`) at HTTP ingress |
| **`NS-5`** | DDoS mitigation | Protect Public IPs with **Azure DDoS Protection** |
| **`NS-6`** | Web application defense | Enforce OWASP rules via **Azure Web Application Firewall (`WAF`)** |
| **`NS-8` / `NS-9`** | Insecure protocols & VPN/ExpressRoute | Disable plain/legacy protocols, encrypt hybrid tunnels (**IPsec**, **MACsec**), and monitor via **Network Watcher** |
| **`DP-3` / `LT-4`** | Encryption & centralized logging | Encrypt sensitive data in transit (`TLS 1.2+`) and send **VNet/NSG Flow Logs** + **Firewall logs** to Log Analytics |

---

## 2. Azure Virtual Network Manager (`AVNM`)

**In simple words:** Instead of manually configuring peering meshes and dozens of NSGs subscription by subscription, **Azure Virtual Network Manager** centrally manages **topology** (`Mesh` or `Hub-and-Spoke`) and **Security Admin rules** across subscriptions and regions from a single control plane.

- **Connectivity Configurations:**
  - **Hub-and-spoke:** Connects spoke VNets directly to a hub *(and optionally enables **Direct Connectivity** between spokes without hopping through the hub!)*.
  - **Mesh:** Connects all chosen VNets together directly for low-latency any-to-any routing.
- **Security Admin Rules vs. NSGs (`Critical Priority Rule!`):**
  - Security Admin rules are **evaluated BEFORE standard NSGs**!
  - Actions include **Allow**, **Deny**, and **Always Allow**:
    - `Deny` immediately drops traffic *(cannot be overridden by a lower-level team's NSG)*.
    - `Always Allow` permits traffic immediately and **bypasses NSG evaluation completely**.
    - `Allow` permits it past the admin layer, then passes evaluation down to the subnet/NIC NSG.

---

## 3. Network Security Groups (`NSGs`) & Application Security Groups (`ASGs`)

### How NSG Rules Evaluate Traffic (`AZ-104 Exam Essentials`)
- **Stateful Inspection:** If an inbound connection is **allowed**, the return outbound response is **automatically allowed** (and vice versa).
- **5-Tuple Match:** Source IP, Source Port, Destination IP, Destination Port, Protocol (`TCP`/`UDP`/`ICMP`/`Any`).
- **Priority Range:** Custom rules **`100` to `4096`** — **lower number wins** (`100` evaluated before `200`). Three **Default Rules** sit at `65000`, `65001`, and `65500` (`DenyAllInbound` / `DenyAllOutbound`).
- **Double Evaluation (`Inbound & Outbound Flow`):**
  1. **Inbound traffic to a VM:** Evaluated by **Subnet NSG first** -> then **NIC NSG second** *(traffic must pass BOTH!)*.
  2. **Outbound traffic from a VM:** Evaluated by **NIC NSG first** -> then **Subnet NSG second** *(traffic must pass BOTH!)*.
- **Intra-Subnet Traffic:** NSGs apply **even between two VMs in the exact same subnet** because Azure enforces rules at the vSwitch port (`AllowVnetInBound` default rule allows intra-VNet unless you add a higher-priority Deny rule).

### Application Security Groups (`ASGs`)
Instead of hardcoding IP addresses into NSG rules, **group NICs logically by workload role** (e.g., `ASG-WebServers`, `ASG-AppTier`, `ASG-SQL`).
- **Hard Limitation:** **All NICs assigned to an ASG must reside inside the SAME Virtual Network!** You cannot span one ASG across two peered VNets.

### Step-by-Step: Apply Subnet NSG + ASG Micro-Segmentation (`CLI`)
```bash
# 1. Create ASGs for Web and Database tiers inside the same VNet
az network asg create -g rg-net -n ASG-Web --location eastus
az network asg create -g rg-net -n ASG-DB --location eastus

# 2. Create NSG & allow SQL (1433) ONLY from ASG-Web -> ASG-DB
az network nsg create -g rg-net -n nsg-db-subnet --location eastus
az network nsg rule create -g rg-net --nsg-name nsg-db-subnet -n Allow-Web-to-SQL \
  --priority 110 --direction Inbound --access Allow --protocol Tcp \
  --source-asgs ASG-Web --destination-asgs ASG-DB --destination-port-ranges 1433
```

---

## 4. User-Defined Routes (`UDRs`) & Route Selection Order

By default, Azure builds **System Routes** so every subnet in a VNet can reach every other subnet, VNet peerings, and the Internet automatically. A **Route Table (`UDR`)** overrides system routing (for example, forcing traffic through an **NVA** or **Azure Firewall**).

### Exact Azure Route Precedence (`Tie-Breaker Rules`)
1. **Longest Prefix Match (`LPM`) ALWAYS wins first!** (e.g., a `/26` route always beats a `/24` or `0.0.0.0/0` route regardless of type).
2. **If two routes have the exact same IP prefix:**
   - **Priority 1:** **User-Defined Route (`UDR`)**
   - **Priority 2:** **BGP Route** *(learned from ExpressRoute or VPN Gateway)*
   - **Priority 3:** **System Default Route**
3. **Service Tags in UDRs:** You can use Service Tags (e.g., `Storage.EastUS`) as destination prefixes. If multiple Service Tag routes overlap (`Regional tag` vs `Top-level tag` vs `AzureCloud.region` vs `AzureCloud`), **most specific region-scoped tag wins**.
4. **Service Endpoints Exception:** Enabling a **VNet Service Endpoint** (e.g., `Microsoft.Storage`) injects a `/32` or optimized BGP-like system prefix that takes precedence over `0.0.0.0/0` UDRs so PaaS traffic stays on the Microsoft backbone instead of looping through your NVA.

### Critical NVA & Forced-Tunneling (`0.0.0.0/0`) Rules
- **Enable IP Forwarding in TWO places:** Both on the **Azure VM NIC** (`--ip-forwarding true`) **AND inside the guest OS** (`net.ipv4.ip_forward = 1` on Linux / RRAS on Windows), otherwise the NVA drops packets not addressed to its own IP!
- **GatewaySubnet Warning:** **NEVER associate a Route Table containing a `0.0.0.0/0` default route with `GatewaySubnet`!** Doing so breaks Azure's management and VPN/ExpressRoute control-plane connectivity.

---

## 5. VNet Peering vs. VPN Gateway & Azure Virtual WAN

| Connectivity Pattern | Limits, Transitivity & Gateway Transit |
|---|---|
| **VNet Peering (`Local & Global`)** | Low-latency private Microsoft backbone; max **`500` peerings per VNet**; **NON-TRANSITIVE** by default (`Hub <-> Spoke1` + `Hub <-> Spoke2` does NOT connect `Spoke1 <-> Spoke2` without an NVA/Azure Firewall UDR or AVNM mesh) |
| **Gateway Transit** | On the Hub peering, enable **`Allow Gateway Transit`**; on the Spoke peering, enable **`Use Remote Gateways`** — lets Spokes share one central Hub VPN/ExpressRoute Gateway |
| **Azure Virtual WAN (`vWAN`)** | Microsoft-managed global hub-and-spoke transit network. Supports **up to `1,000` branch S2S VPN / ExpressRoute connections per Virtual Hub**, automated any-to-any routing, and **Secured Virtual Hubs** managed by **Azure Firewall Manager** |

### Step-by-Step: Deploy Virtual WAN, Virtual Hub & VPN Gateway (`PowerShell`)
1. Create Virtual WAN (`Standard` SKU for full any-to-any/ExpressRoute/Firewall support):
```powershell
New-AzVirtualWan -ResourceGroupName "rg-vwan" -Name "corp-vwan" -Location "East US" -VirtualWanType "Standard"
```
2. Create the **Virtual Hub** (`10.1.0.0/24` minimum `/24` space):
```powershell
New-AzVirtualHub -ResourceGroupName "rg-vwan" -Name "hub-eastus" -VirtualWan $vwan -AddressPrefix "10.1.0.0/24" -Location "East US"
```
3. Deploy a **Hub VPN Gateway** (`New-AzVpnGateway`) and connect branch sites (`New-AzVpnSite` -> `New-AzVpnSiteLink` -> connect to hub).
4. Link spoke VNets with `New-AzVirtualHubVnetConnection` *(Note: **1 VNet can connect to only 1 Virtual Hub at a time**; **Hub-to-Hub traffic stays private across the Microsoft backbone**).*
