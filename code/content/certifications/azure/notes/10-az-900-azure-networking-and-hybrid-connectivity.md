# AZ-900 Domain 2: Azure Networking, VPN Gateway, ExpressRoute & DNS

> **Certification Classification:** **Exam AZ-900: Microsoft Azure Fundamentals** — **Domain 2: Describe Azure architecture and services (35–40%)**, *Describe Azure compute and networking services*.

---

## 1. Azure Virtual Network (VNet) Basics

**In simple words:** An **Azure Virtual Network (VNet)** is your private network cloud space inside Azure — divided into smaller **Subnets** so VMs, Web Apps, AKS, and Databases talk securely.

| Capability | Plain-English Meaning |
|---|---|
| **Isolation & Subnets** | Define private IP ranges inside isolated VNets and split them into logical **subnets** |
| **Public vs Private Endpoints** | **Public Endpoint** = reachable via Public IP from the internet.<br>**Private Endpoint** = gets a **private IP right inside your VNet** (never touches internet!) |
| **Service Endpoints** | Extends your VNet identity securely over Azure's backbone to PaaS services like **Azure SQL & Storage** |
| **Traffic Filtering (`NSG` & `NVA`)** | **Network Security Groups (NSGs)** = allow/deny rules by IP, port, and protocol.<br>**Network Virtual Appliances (NVAs)** = hardened firewall/router VMs inspecting packets |
| **Traffic Routing (`UDR` & `BGP`)** | **Route Tables / User-Defined Routes (UDRs)** override default paths between subnets; **BGP** shares dynamic on-prem routes |
| **VNet Peering** | Links two VNets (same or cross-region) directly across **Microsoft's private fiber backbone** — traffic never enters the public internet! |

---

## 2. Azure VPN Gateway *(Encrypted Tunnel Over the Internet)*

**In simple words:** **VPN Gateway** creates encrypted tunnels over the public internet connecting offices, laptops, or other VNets safely *(max **1 VPN Gateway per VNet**, though it can serve multiple connections)*.

### 3 VPN Connection Patterns
- **Point-to-Site (P2S):** **1 individual laptop/client** connecting securely into an Azure VNet (great for remote employees).
- **Site-to-Site (S2S):** Connects your **entire on-premises office VPN firewall** to Azure over IPSec/IKE (preshared key authentication).
- **Network-to-Network:** Connects VNet to VNet through gateways.

### Policy-Based vs Route-Based (`Exam Distinction!`)
- **Policy-Based:** Uses static IP lists to pick traffic for encryption.
- **Route-Based (Recommended):** Uses routing interfaces; **required** for **VNet-to-VNet, Point-to-Site, Multi-site, and ExpressRoute coexistence!**

### VPN High Availability Options
- **Active/Standby (Default):** Two hidden instances — if active fails, standby takes over (~90s unplanned).
- **Active/Active (with BGP):** Both instances hold separate public IPs + dual tunnels to redundant on-prem VPN routers.
- **Zone-Redundant Gateways:** Spread across Availability Zones using special SKUs + Standard Public IPs.
- **ExpressRoute Failover Backup:** Acts as an internet-based fallback if a physical ExpressRoute cable gets cut.

---

## 3. Azure ExpressRoute *(Private Fiber Connection — No Public Internet)*

**In simple words:** **ExpressRoute** gives your company a **dedicated private connection** into Azure via a telecom/connectivity partner — **your data NEVER touches the public internet**!

| Why Choose ExpressRoute? | Key Details |
|---|---|
| **Private & Predictable** | Faster speeds, consistent low latency, high security for strict compliance/large migrations |
| **Broad Access** | Reaches Azure VMs, Azure Storage/Cosmos DB, Microsoft 365, and Dynamics 365 using **BGP dynamic routing** |
| **ExpressRoute Global Reach** | Connects **two distant on-prem offices** (e.g., Europe <-> Asia) directly over Microsoft's private backbone! |
| **Important Security Note** | Even with ExpressRoute enabled, **DNS queries, Certificate Revocation List (CRL) checks, and Azure CDN traffic still travel via public internet**! |

---

## 4. Azure DNS *(Hosting Your Domain Records Globally)*

**In simple words:** **Azure DNS** hosts your DNS domains (`example.com`) on Microsoft's **global Anycast DNS network** (closest server responds fast!) managed using Azure **RBAC, CLI, PowerShell, REST API, and Resource Locks**.

- **Private DNS:** Resolves custom internal domain names privately inside your VNets.
- **Alias Records:** Point dynamically to an Azure resource (like a Public IP, Traffic Manager, or CDN) — if Azure changes the underlying IP, **the DNS record updates automatically!**
- **IMPORTANT LIMITATION:** You **CANNOT buy/register a domain name directly through Azure DNS** — purchase the domain via **App Service Domains** or a 3rd-party registrar first, then host DNS zones in Azure DNS!
