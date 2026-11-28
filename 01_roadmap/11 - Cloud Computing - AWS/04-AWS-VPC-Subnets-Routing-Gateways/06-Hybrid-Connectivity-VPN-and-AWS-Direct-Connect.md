# 06 - Hybrid Connectivity: AWS Site-to-Site VPN & AWS Direct Connect (DX)

> **Focus:** Connecting on-premises datacenters and remote employees to AWS: AWS Site-to-Site VPN (VGW, CGW, BGP, Accelerated VPN), AWS Client VPN, AWS Direct Connect (Dedicated vs. Hosted Connections, Private/Public/Transit VIFs, Direct Connect Gateway, MACsec & VPN-over-DX encryption), and Resiliency architectures.

---

## 🌐 1. Hybrid Connectivity Architecture Overview

```text
┌──────────────────────────┐                                         ┌──────────────────────────┐
│  ON-PREMISES DATACENTER  │                                         │        AWS CLOUD         │
│                          │   Option 1: AWS Site-to-Site VPN        │                          │
│  [Customer Gateway CGW]  ├══════════ 2x IPsec Tunnels ════════════►│ [VGW / Transit Gateway]  │
│  (Cisco / Palo Alto /    │      (Encrypted over Public Internet)   │         │                │
│   Juniper BGP Router)    │      Setup: Minutes | Max 1.25 Gbps/tun │         ▼                │
│                          │                                         │  ┌────────────────────┐  │
│  [On-Prem Fiber Router]  │   Option 2: AWS Direct Connect (DX)     │  │   Production VPC   │  │
│                          ├──────── Dedicated Fiber (1–400 Gbps) ──►│  │   (10.0.0.0/16)    │  │
└──────────────────────────┘   [DX Partner Location] → [DX Gateway]  │  └────────────────────┘  │
                                  Setup: Weeks | Private, Low-Jitter └──────────────────────────┘
```

---

## 🔐 2. AWS Site-to-Site VPN & AWS Client VPN

### Site-to-Site VPN Components
1. **Virtual Private Gateway (VGW)** or **AWS Transit Gateway (TGW):** The AWS-side VPN concentrator. Attach to a VGW for a single VPC, or attach to a **Transit Gateway** to connect on-premises to dozens of VPCs + enable **ECMP (Equal-Cost Multi-Path)** bandwidth aggregation across multiple tunnels!
2. **Customer Gateway (CGW):** Logical AWS object representing your physical on-premises router's public IP address and BGP ASN.
3. **2 Redundant IPsec Tunnels per Connection:** Every Site-to-Site VPN automatically provisions **two endpoints across two separate Availability Zones** for HA. Each tunnel supports up to **1.25 Gbps** throughput.
4. **Routing Types:**
   - **Dynamic Routing (BGP — Recommended):** Automatic route failover and route propagation across tunnels.
   - **Static Routing:** Manual CIDR prefix entries when on-premises appliances don't support BGP.
5. **Accelerated Site-to-Site VPN:** Routes encrypted VPN packets through **AWS Global Accelerator** onto the AWS private backbone at the nearest Edge PoP, eliminating long-haul public internet jitter.

### AWS Client VPN (For Remote Engineers)
- Managed **OpenVPN-based** serverless remote-access VPN allowing laptops/mobile users to securely access private VPC resources and on-premises networks using Mutual TLS (certificates), Active Directory, or SAML 2.0 (Okta/Entra ID) SSO.

---

## ⚡ 3. AWS Direct Connect (DX): Dedicated Private Fiber

**AWS Direct Connect** establishes a dedicated physical fiber-optic network connection between your corporate datacenter/colocation facility and an AWS Direct Connect Location, bypassing the public internet completely.

### Dedicated vs. Hosted Direct Connect Connections
| Connection Type | Speeds Available | Provisioning | Multiple VIFs? | Best For |
| :--- | :--- | :--- | :---: | :--- |
| **Dedicated Connection** | **1 Gbps, 10 Gbps, 100 Gbps, 400 Gbps** | Physical Ethernet port dedicated to ONE customer via LOA-CFA | Yes (up to 50 Private/Public VIFs + 1 Transit VIF) | Large enterprises with heavy bandwidth or strict compliance |
| **Hosted Connection** | **50 Mbps → 25 Gbps** (via AWS DX Delivery Partner) | Pre-provisioned virtual circuit from Equinix, Megaport, PacketFabric | Limited (1 VIF per hosted connection) | Fast turn-up (days instead of weeks) or sub-1 Gbps needs |

### The 3 Direct Connect Virtual Interfaces (VIFs) — Must Know for Exams!
Over a single physical Direct Connect fiber link, you create logical 802.1Q VLANs called **Virtual Interfaces (VIFs)**:

| VIF Type | Target AWS Resource | Use Case |
| :--- | :--- | :--- |
| **1. Private VIF** | **Virtual Private Gateway (VGW)** or **Direct Connect Gateway** | Private RFC 1918 IP access to your VPCs (EC2, RDS, PrivateLink). |
| **2. Public VIF** | **AWS Public Endpoints** (S3, DynamoDB, CloudFront, public EC2 IPs) | High-throughput private fiber access to S3/Glacier without traversing public ISPs. |
| **3. Transit VIF** | **Direct Connect Gateway → AWS Transit Gateway (TGW)** | Enterprise hub-and-spoke connecting on-premises to **hundreds of VPCs across multiple AWS Regions**! |

### Direct Connect Gateway (DXGW)
A **Direct Connect Gateway** is a **global** AWS networking construct enabling a single Direct Connect link in London or New York to reach VPCs across **any commercial AWS Region worldwide** (up to 20 VGWs or 6 Transit Gateways per DXGW).

---

## 🔒 4. Encryption & High Availability on Direct Connect (Classic Exam Trap!)

> ⚠️ **CRITICAL EXAM FACT:** **AWS Direct Connect is PRIVATE, NOT ENCRYPTED by default!**
> If your compliance standard (HIPAA, PCI-DSS, Banking) mandates **end-to-end encryption in transit** over Direct Connect, you have two AWS patterns:
> 1. **IPsec VPN over Direct Connect Public VIF:** Establish an AWS Site-to-Site IPsec VPN tunnel directly inside a Direct Connect Public VIF (combines private fiber consistency + Layer 3 IPsec encryption).
> 2. **IEEE 802.1AE MACsec (Layer 2 Encryption):** Available natively on **10 Gbps, 100 Gbps, and 400 Gbps Dedicated Connections** providing line-rate hop-by-hop link encryption between your router and the AWS DX cage.

### High Availability & Failover Patterns
- **Cost-Effective HA (Dev/Mid-Market):** 1 Direct Connect link + **AWS Site-to-Site VPN backup** over public internet (BGP Local Preference prefers DX; fails over automatically to VPN if fiber is cut).
- **Enterprise Maximum Resiliency (99.99% SLA):** **4 Direct Connect links** across **2 separate DX Locations** terminating on **2 separate on-premises routers** with **BFD (Bidirectional Forwarding Detection)** enabled for sub-second BGP failover.

---

## ⚖️ 5. Site-to-Site VPN vs. AWS Direct Connect Comparison

| Dimension | AWS Site-to-Site VPN | AWS Direct Connect (DX) |
| :--- | :--- | :--- |
| **Setup Time** | **Minutes** (API / Terraform) | **Weeks to Months** (Dedicated) / Days (Hosted Partner) |
| **Encryption** | **Encrypted by default** (IPsec AES-256) | **Unencrypted by default** (Add MACsec or VPN-over-DX) |
| **Throughput** | Up to **1.25 Gbps per tunnel** (scale via TGW ECMP) | **50 Mbps up to 400 Gbps** (LAG up to 1.6 Tbps) |
| **Latency & Jitter** | Variable (public internet routing) | **Consistent, deterministic, low latency** |
| **Data Transfer Out Pricing** | Standard Internet Egress (`~$0.09/GB`) | **Significantly cheaper DX Egress (`~$0.02/GB`)** + Port hour fee |

---

## 💻 6. Provisioning Site-to-Site VPN via Console, CLI v2 & Terraform

### AWS Management Console Steps
1. Open **VPC** → **Customer gateways** → **Create customer gateway** → enter BGP ASN (`65000`) & On-Prem Router Public IP.
2. Go to **Virtual private gateways** → **Create** → attach to VPC → enable **Route Propagation** on your Private Route Tables!
3. Go to **Site-to-Site VPN connections** → **Create VPN connection** → link VGW + CGW → **Download Configuration** (select vendor: Cisco, Palo Alto, Fortinet, pfSense) and hand the exact router config to your Network Engineer.

### AWS CLI v2 & Terraform HCL
```bash
# Create Customer Gateway, VGW, and Site-to-Site VPN via CLI
CGW_ID=$(aws ec2 create-customer-gateway --type ipsec.1 --public-ip 198.51.100.10 --bgp-asn 65000 --query 'CustomerGateway.CustomerGatewayId' --output text)
VGW_ID=$(aws ec2 create-vpn-gateway --type ipsec.1 --query 'VpnGateway.VpnGatewayId' --output text)
aws ec2 attach-vpn-gateway --vpn-gateway-id "$VGW_ID" --vpc-id "$VPC_ID"

aws ec2 create-vpn-connection \
  --type ipsec.1 \
  --customer-gateway-id "$CGW_ID" \
  --vpn-gateway-id "$VGW_ID" \
  --options '{"StaticRoutesOnly":false}'
```

```hcl
resource "aws_customer_gateway" "onprem_hq" {
  bgp_asn    = 65000
  ip_address = "198.51.100.10"
  type       = "ipsec.1"
  tags       = { Name = "hq-firewall-cgw" }
}

resource "aws_vpn_gateway" "vpc_vgw" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "prod-vpc-vgw" }
}

resource "aws_vpn_connection" "hq_to_aws" {
  vpn_gateway_id      = aws_vpn_gateway.vpc_vgw.id
  customer_gateway_id = aws_customer_gateway.onprem_hq.id
  type                = "ipsec.1"
  static_routes_only  = false
}

resource "aws_vpn_gateway_route_propagation" "private_az1" {
  vpn_gateway_id = aws_vpn_gateway.vpc_vgw.id
  route_table_id = aws_route_table.private_az1.id
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - VPC Endpoints PrivateLink and VPC Flow Logs](./05-VPC-Endpoints-PrivateLink-and-VPC-Flow-Logs.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
