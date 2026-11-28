# 12 - Quick Revision Cheat Sheet: AWS VPC Networking

> **Purpose:** Rapid exam & architecture summary covering VPC CIDRs, Reserved IPs, Gateways, Security Groups vs. NACLs, VPC Endpoints, Flow Logs, Peering vs. Transit Gateway, and Hybrid VPN/Direct Connect.

---

## 🌐 1. VPC & Subnet Core Numbers

| Parameter | Limit / Rule |
| :--- | :--- |
| **VPC CIDR Size (IPv4)** | Minimum **`/28`** (16 IPs) · Maximum **`/16`** (65,536 IPs). Up to 5 CIDR blocks per VPC. |
| **Subnet Scope** | Strictly **1 Availability Zone** (VPC spans ALL AZs in 1 Region). |
| **5 Reserved Subnet IPs** | `.0` Network · `.1` VPC Router · `.2` Amazon DNS · `.3` Future AWS use · `.255` Broadcast. |
| **Route Table Rule Selection** | **Longest Prefix Match** (most specific CIDR wins: `/32` > `/24` > `/16` > `0.0.0.0/0`). |
| **Public vs. Private Subnet** | Public = Route Table has `0.0.0.0/0 → IGW` · Private = No IGW route (`0.0.0.0/0 → NAT GW` or `local` only). |

---

## 🚪 2. Gateways & Firewalls Matrix

| Component | Key Architecture & Exam Facts |
| :--- | :--- |
| **Internet Gateway (IGW)** | Regional, HA, `$0/hr`, 1 per VPC, bidirectional IPv4/IPv6 internet access. |
| **NAT Gateway** | **Zonal** (deploy 1 per Public Subnet/AZ for HA!), requires Elastic IP, one-way IPv4 outbound (`~$0.045/hr + $0.045/GB`), auto-scales 5 → 100 Gbps. |
| **Egress-Only IGW (`eigw`)** | Regional, **FREE**, **IPv6 ONLY** outbound-only gateway (no NAT needed). |
| **Security Groups (SG)** | **Stateful**, ENI/instance-level, **Allow rules ONLY**, evaluates ALL rules together, can reference other **SG IDs** as source! |
| **Network ACLs (NACL)** | **Stateless** (must allow return ephemeral ports **`1024–65535`**!), Subnet-level, **Allow & Deny rules**, evaluated in ascending numerical order (first match wins). |
| **NAT / Firewall EC2 Appliance** | MUST disable **`Source/Destination Check`** on ENI so hypervisor allows packet forwarding! |

---

## 🔌 3. Private Connectivity, Endpoints & Hybrid Networking

| Service | Quick-Fire Rules & Exam Triggers |
| :--- | :--- |
| **Gateway VPC Endpoint** | **FREE (`$0`)**, Route Table Prefix List, **S3 & DynamoDB ONLY**, NOT reachable from on-prem/peered VPCs. |
| **Interface VPC Endpoint (PrivateLink)** | Private ENI + SG + Private DNS, **`~$0.01/hr/AZ + $0.01/GB`**, 150+ AWS services + custom NLB SaaS, **WORKS over overlapping CIDRs & VPN/DX!** |
| **VPC Peering** | Low-cost 1:1 private link (same/cross-region/cross-account), **NO transitive routing**, NO overlapping CIDRs. |
| **AWS Transit Gateway (TGW)** | Regional hub-and-spoke transitive router (up to 5,000 VPCs/VPN/DX), supports **ECMP** & **Appliance Mode** for inspection VPCs. |
| **Site-to-Site VPN** | Fast setup (mins), **encrypted IPsec** over public internet, 2 tunnels (1.25 Gbps each), BGP dynamic routing; **Accelerated VPN** uses Global Accelerator. |
| **AWS Direct Connect (DX)** | Dedicated fiber (1–400 Gbps) or Hosted (50M–25G), weeks to provision, **NOT encrypted by default** (add **MACsec** or **VPN over Public VIF**!). |
| **DX 3 VIF Types** | **Private VIF** → VPC/VGW · **Public VIF** → S3/Public AWS endpoints · **Transit VIF** → DX Gateway → Transit Gateway. |
| **VPC Flow Logs** | Header metadata (`ACCEPT`/`REJECT`) to CloudWatch/S3/Firehose; **DOES NOT capture** Amazon DNS (`.2`), IMDS (`169.254.169.254`), DHCP, ARP. |
| **VPC Reachability Analyzer** | Static hop-by-hop virtual network path debugger (pinpoints exact blocking SG, NACL, or Route Table!). |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (05-AWS-EC2-Compute-and-Auto-Scaling) →](../05-AWS-EC2-Compute-and-Auto-Scaling/01-EC2-Instance-Types-Families-and-Generations.md) |
