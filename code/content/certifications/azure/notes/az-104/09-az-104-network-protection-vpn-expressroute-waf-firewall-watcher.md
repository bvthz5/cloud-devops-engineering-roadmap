# AZ-104 Defense-in-Depth: Hybrid Crypto, Firewalls, WAF, DDoS & Network Watcher

> **Certification Classification:** **Exam AZ-104 / AZ-500: Protect Network Infrastructure in Azure (Part 2)** — *Securing hybrid VPN & ExpressRoute connectivity, PaaS Firewalls & Private Link, Azure Firewall Manager & Secured Virtual Hubs, Azure DDoS Protection & WAF, and Azure Network Watcher diagnostics + Flow Logs.*

![Azure Defense-in-Depth Network Protection and Monitoring](../../../../../../assets/certifications/azure/13-az104-network-defense-waf-firewall-watcher.jpg)

---

## 1. Secure Hybrid Connectivity: VPN & ExpressRoute Encryption

| Connectivity Path | Encryption & Auth Mechanisms | When to Choose |
|---|---|---|
| **Point-to-Site (`P2S`) VPN** | **OpenVPN** (`TLS/SSL TCP 443`), **IKEv2** (`IPsec`), or **SSTP**; auth via **Microsoft Entra ID**, **RADIUS**, or **Azure Certificates** | Individual remote engineers/developers securely dialing into an Azure VNet |
| **Site-to-Site (`S2S`) VPN** | **IPsec / IKEv2** tunnels over the public internet using Pre-Shared Key (`PSK`) or certificates (`GatewaySubnet`) | Connecting branch offices and datacenters to Azure cost-effectively |
| **ExpressRoute *(Standard)* |** | Dedicated private fiber circuit via connectivity provider (**NOT encrypted by default!** — private != encrypted) | Predictable low latency, high throughput (`up to 100 Gbps`) bypassing public internet |
| **ExpressRoute + `IPsec` over Microsoft Peering** | Runs an **IPsec/IKE S2S VPN tunnel inside ExpressRoute Microsoft peering** (or private peering overlay) | Adds Layer-3 end-to-end encryption over standard ExpressRoute circuits |
| **ExpressRoute Direct + `MACsec`** | **Layer 2 (`IEEE 802.1AE`) point-to-point encryption** between customer edge routers and Microsoft Edge (`MSEE`), keys stored in **Azure Key Vault** | Strict compliance requiring hardware wire-speed encryption across physical `10 Gbps` / `100 Gbps` ExpressRoute Direct links |
| **Virtual Network Encryption** | Hardware-accelerated **DTLS** data-plane encryption for VM-to-VM traffic inside supported VNets/peered VNets | Zero-trust internal east-west encryption between Azure VMs |

### Step-by-Step: Enable P2S & S2S Secure Tunnels (`Checklist`)
1. Create a **`GatewaySubnet`** inside your Hub VNet (`/27` or larger recommended).
2. Deploy an **Azure VPN Gateway** (`VpnGw1AZ` / `VpnGw2AZ` zone-redundant SKU recommended).
3. For **S2S**: Create a **Local Network Gateway** (`on-prem public IP` + `on-prem address prefixes`) -> add an **IPsec Connection** matching IKEv2 policies.
4. For **P2S**: Open **Point-to-site configuration** -> set a client address pool (`e.g., 172.16.201.0/24`) -> select **OpenVPN (SSL)** + **Microsoft Entra ID** auth -> download VPN client profile.

---

## 2. Securing PaaS Services: Built-In Firewalls & Azure Private Link

**In simple words:** By default, PaaS endpoints (`Azure Storage`, `Azure SQL`, `Key Vault`, `ACR`) listen on public endpoints. Locking them down prevents unauthorized public internet access and **data exfiltration**.

| Mechanism | How It Works | Key Security Advantage |
|---|---|---|
| **PaaS Firewall Rules** (`Storage` / `SQL`) | Restrict access to explicit **Allowed Public IP ranges** or **Selected VNets (`Service Endpoints`)** (`DefaultAction = Deny`) | Keeps Azure backbone routing while blocking outside IPs without changing DNS |
| **Azure Private Link / Private Endpoint** | Projects a **single PaaS resource instance** (`e.g., mystorage01`) onto a **private IP** inside your VNet subnet | **No public internet exposure**, **Zero data exfiltration** (even from compromised VMs to rogue external Storage Accounts!), supports on-prem access over VPN/ExpressRoute |

### Step-by-Step: Lock Down PaaS via Private Endpoint + Private DNS
1. Open the target resource (`Storage Account` / `Azure SQL`) -> **Security + networking -> Networking**.
2. Set **Public network access** to **Disabled** (or *Enabled from selected virtual networks and IP addresses*).
3. Switch to **Private endpoint connections -> + Private endpoint**:
   - Choose target sub-resource (`blob`, `sqlServer`, `vault`).
   - Select your VNet and target subnet.
   - Select **Integrate with private DNS zone** (`privatelink.blob.core.windows.net` or `privatelink.database.windows.net`) so internal workloads automatically resolve the FQDN to the `10.x.x.x` private IP!

---

## 3. Perimeter & Hub Defense: Azure Firewall, WAF & DDoS Protection

| Protection Layer | Service & Exact Capabilities |
|---|---|
| **Volumetric L3/L4 Defense** | **Azure DDoS Protection (`IP` / `Network` Protection):** Always-on traffic monitoring, automatic SYN-flood & UDP amplification mitigation, **DDoS Rapid Response (`DRR`)** team access, and cost protection guarantee |
| **HTTP L7 Inspection (`Edge/Regional`)** | **Web Application Firewall (`WAF`):** Runs on **Azure Front Door** (global edge) or **Azure Application Gateway** (regional VNet). Blocks **SQL injection, XSS, OWASP Core Rule Set (`CRS`)** & malicious bots in **Detection** or **Prevention** mode |
| **East-West & Egress Hub Firewall** | **Azure Firewall (`Standard` / `Premium`):** Stateful L3–L7 cloud-native firewall enforcing **Network rules** (IP/Port), **Application rules** (FQDN tags like `WindowsUpdate` / `AzureKubernetesService`), **DNAT**, Threat Intelligence, and **TLS Inspection + IDPS** (`Premium`) |
| **Central Multi-Hub Governance** | **Azure Firewall Manager:** Centrally governs firewall policies across both **Hub VNets** and **Virtual WAN Secured Virtual Hubs**, automating forced routing (`0.0.0.0/0` & private traffic -> Azure Firewall) |

### Step-by-Step: Secure a Virtual WAN Hub with Azure Firewall Manager
1. Open **Azure Firewall Manager** -> **Secured virtual hubs**.
2. Select your Virtual WAN hub -> click **Manage security -> Security providers**.
3. Deploy **Azure Firewall** (`Standard` or `Premium`) inside the hub and attach a **Firewall Policy** (inheriting org-wide base rules).
4. Under **Security configuration**, toggle **Private traffic** (`RFC1918`) and **Internet traffic** (`0.0.0.0/0`) to **Send via Azure Firewall**.

---

## 4. Network Visibility & Troubleshooting: Azure Network Watcher

**Network Watcher** provides regional diagnostics, connectivity validation, and flow telemetry without logging into every VM manually:

| Diagnostic Tool | Exact Question It Answers |
|---|---|
| **IP Flow Verify** | *"Why was packet X (`TCP/443` from `A -> B`) blocked?"* — Tests a specific 5-tuple against all applied NSGs and identifies the exact **winning NSG rule name** |
| **Effective Security Rules** | Shows the **combined effective inbound/outbound NSG rules** currently enforced on a VM's NIC (merging Subnet + NIC NSGs) |
| **Next Hop** | Shows **where a packet routes next** (`Internet`, `VNetPeering`, `VirtualAppliance`, `None`) for a destination IP — catches broken UDRs immediately |
| **Effective Routes** | Lists the complete merged route table on a NIC (`System` + `BGP` + `UDR` winners) |
| **Connection Troubleshoot & Monitor** | Runs live hop-by-hop **TCP/HTTP/ICMP checks**, checks open listening ports inside the VM, measures latency & packet loss continuously |
| **Packet Capture** | Remotely captures raw `.cap` packet traces directly from a VM NIC to Azure Storage or local file for **Wireshark** analysis |
| **NSG / Virtual Network Flow Logs + Traffic Analytics** | Logs all allowed & denied L3/L4 IP tuples to Azure Storage -> **Traffic Analytics** enriches them with geo-maps, top talkers & malicious IP alerts *(Note: legacy NSG Flow Logs are scheduled for retirement in favor of **VNet Flow Logs**!)* |
