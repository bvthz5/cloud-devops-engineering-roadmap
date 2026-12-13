# AZ-104 Networking (`Domain 4`): Subnets, Bastion, NAT Gateway, DNS, Load Balancer & App Gateway

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Domain 4: Implement and manage virtual networking (15–20%)* — *VNets & Reserved Subnets, Standard vs. Basic Public IPs, Azure Bastion, NAT Gateway, Public & Private Azure DNS Zones, Azure Load Balancer (`L4`) & Azure Application Gateway (`L7`).*

![AZ-104 Virtual Networking: DNS, Bastion, NAT Gateway, Load Balancer and Application Gateway](../../../../../../assets/certifications/azure/17-az104-dns-bastion-nat-lb-appgw.svg)

---

## 1. VNet Subnets, IP Math & Public IP SKUs

- **CRITICAL AZURE SUBNET RULE — `5` Reserved IPs per Subnet!**
  For every subnet (example `10.0.1.0/24`), Azure ALWAYS reserves **`5` IP addresses**:
  1. `.0` — **Network address**
  2. `.1` — **Default gateway**
  3. `.2`, `.3` — Mapped by Azure to **Azure DNS IPs**
  4. `.255` — **Network broadcast address**
  - **Minimum usable subnet size:** **`/29`** (`8` total IPs - `5` reserved = **`3` usable IPs**!). (`/30` leaves `4 - 5` = invalid!)

| Public IP SKU | Allocation & Zone Rules (`AZ-104 Exam!`) |
|---|---|
| **`Standard` *(Default & Required)* |** | **Static ONLY**, **Closed by default** (explicit NSG allow rule REQUIRED for inbound access!), supports **Zone-Redundant (`1,2,3`)** or Zonal (`Basic` SKU retired Sep 2025!) |
| **`Basic` *(Legacy)* |** | Dynamic or Static, Open by default unless NSG attached, **CANNOT pair a Basic PIP with a Standard Load Balancer!** |

---

## 2. Secure Access & Egress: Azure Bastion & Azure NAT Gateway

### Azure Bastion (`Zero Public IP RDP/SSH`)
Provides browser-based & native CLI **TLS (`HTTPS :443`)** RDP/SSH into private VMs **without assigning Public IPs to VMs** or opening `:22`/`:3389` on the internet!
- **Required Subnet:** Must be named **`AzureBastionSubnet`** with minimum size **`/26`**!
- **SKUs:** `Developer` (free shared infrastructure for single VNet), `Basic`, **`Standard`** (adds **native RDP/SSH CLI client tunneling**, **Shareable Links**, custom inbound port, file transfer & **IP-based connection** across VNets), `Premium` (session recording).

### Azure NAT Gateway (`Outbound SNAT Exhaustion Fix`)
When thousands of outbound connections share a Load Balancer SNAT pool, **SNAT port exhaustion** drops outbound calls. **NAT Gateway** attaches directly to **Subnets** to provide predictable outbound-only static Public IP egress (`up to 16 Public IPs` / **64,512 SNAT ports per IP**!).
- **Precedence Rule:** When a subnet uses **NAT Gateway**, **it AUTOMATICALLY overrides Load Balancer default outbound rules** for internet egress — **zero UDR changes needed!**

---

## 3. Azure DNS (`Public DNS` & `Private DNS Zones`)

| DNS Type | Key Features & Limits |
|---|---|
| **Azure Public DNS Zones** | Hosts authoritative public DNS domains (`contoso.com`). Must copy Azure's `4` **NS records** to your domain registrar. Supports **Alias Records** on apex `@` pointing directly to an Azure Public IP, Traffic Manager, or Front Door |
| **Azure Private DNS Zones** | Hosts internal resolution (`internal.contoso.com`, `privatelink.blob.core.windows.net`) without running custom DNS servers! |
| **Virtual Network Links** | Attach a Private DNS Zone to VNets with: <br>- **Resolution link:** VMs in that VNet can query the zone<br>- **Auto-registration (`Enable auto registration`):** Azure automatically adds/removes `A` records whenever VMs spin up/down in that VNet (**Rule:** A VNet can have auto-registration enabled for **only `1` Private DNS Zone**, though each Private DNS Zone can auto-register from up to `100` VNets!) |

---

## 4. Load Balancing & Traffic Delivery: `L4` Load Balancer vs. `L7` Application Gateway

| Feature | Azure Load Balancer (`L4`) | Azure Application Gateway (`L7`) | Azure Traffic Manager (`DNS`) |
|---|---|---|---|
| **OSI Layer** | **Layer 4** (`TCP` / `UDP`) | **Layer 7** (`HTTP` / `HTTPS` / `HTTP2` / `WebSockets`) | **DNS-level** global traffic steering |
| **Traffic Path** | Inspects IP + Port only (ultra-low latency) | **Terminates TLS/HTTP**, inspects **URL path, Host header, Cookies** | Returns optimal IP via DNS (`6` routing methods: `Priority`, `Weighted`, `Performance`, `Geographic`, `Multivalue`, `Subnet`) |
| **Key Features** | **Frontend IP**, **Backend Pool**, **Health Probes** (`TCP`/`HTTP`), **LB Rules** (`Session persistence: None / Client IP / Client IP+Protocol`), **Inbound NAT Rules** (direct port forward to 1 VM), **HA Ports** (all ports `0` for NVAs!) | **Path-based routing** (`/images/*`), **Multi-site hosting**, **SSL Termination & End-to-End TLS**, **Cookie-based session affinity**, **URL Rewrite / HTTP->HTTPS Redirect**, **Integrated `WAF v2`** & Autoscaling | Cross-region HA failover; non-proxy (client talks direct to endpoint after DNS resolve) |
| **Standard SKU Matching Rule** | **Standard Load Balancer MUST use Standard Public IPs** and requires an **explicit NSG Allow rule** on backend VMs (`Basic` backend pool NICs cannot mix with `Standard`) | Deploy into its **own dedicated subnet** (`v2` supports Static PIP + Zone Redundancy + Autoscaling) | Endpoints can be Azure services OR external non-Azure endpoints |

### Step-by-Step: Deploy Standard Load Balancer + Health Probe + Rule (`CLI`)
```bash
# 1. Create Standard Public IP & Standard Load Balancer
az network public-ip create -g rg-net -n pip-lb-prod --sku Standard --allocation-method Static
az network lb create -g rg-net -n lb-web-prod --sku Standard --public-ip-address pip-lb-prod \
  --frontend-ip-name fe-web --backend-pool-name be-web

# 2. Create HTTP Health Probe & Load Balancing Rule (Port 80 -> 80)
az network lb probe create -g rg-net --lb-name lb-web-prod -n probe-http --protocol Http --port 80 --path /health
az network lb rule create -g rg-net --lb-name lb-web-prod -n rule-http \
  --protocol Tcp --frontend-port 80 --backend-port 80 \
  --frontend-ip-name fe-web --backend-pool-name be-web --probe-name probe-http
```
