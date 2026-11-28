# 07 - Real-World Scenarios: Enterprise VPC Networking Architectures

> **Focus:** Four production VPC designs: Enterprise 3-Tier Multi-AZ CIDR Blueprint, Slashing `$18,000/month` NAT Gateway Bills, Hub-and-Spoke Centralized Egress with AWS Transit Gateway, and Overlapping-CIDR SaaS Integration via AWS PrivateLink.

---

## 🏗️ Scenario 1: Production 3-Tier Multi-AZ VPC CIDR Blueprint

### The Requirement
Design a fault-tolerant, defense-in-depth VPC (`10.0.0.0/16` = 65,536 IPs) across **3 Availability Zones** for an e-commerce platform with strict tier isolation:
- **Public Tier (DMZ):** Application Load Balancers & NAT Gateways only (NO application servers or databases!).
- **Private App Tier:** EC2 / ECS / EKS microservices (outbound internet via local-AZ NAT Gateway).
- **Isolated Database Tier:** Multi-AZ RDS PostgreSQL & ElastiCache Redis (**ZERO** internet route—not even NAT Gateway!).

```text
┌───────────────────────────── VPC: 10.0.0.0/16 (3 AZs) ─────────────────────────────┐
│                                                                                    │
│  TIER 1: PUBLIC SUBNETS (Route: 0.0.0.0/0 ──► IGW)                                │
│   • 10.0.0.0/24  (AZ-a)   • 10.0.1.0/24  (AZ-b)   • 10.0.2.0/24  (AZ-c)           │
│     [ALB Nodes + 3x Zonal NAT Gateways]                                            │
│                 │ SG Rule: Allow HTTPS/8080 ONLY from ALB-SG                       │
│                 ▼                                                                  │
│  TIER 2: PRIVATE APP SUBNETS (Route: 0.0.0.0/0 ──► Same-AZ NAT, S3 ──► Gateway VPCE)
│   • 10.0.16.0/20 (AZ-a, 4,091 IPs)  • 10.0.32.0/20 (AZ-b)  • 10.0.48.0/20 (AZ-c)  │
│     [EKS Pods / EC2 Auto Scaling Group — Generous /20 CIDRs for Container ENIs!]   │
│                 │ SG Rule: Allow TCP 5432 ONLY from App-SG                         │
│                 ▼                                                                  │
│  TIER 3: ISOLATED DATA SUBNETS (Route: Local 10.0.0.0/16 ONLY — NO Internet Route!)│
│   • 10.0.100.0/24 (AZ-a)  • 10.0.101.0/24 (AZ-b)  • 10.0.102.0/24 (AZ-c)          │
│     [Multi-AZ RDS PostgreSQL + ElastiCache Redis]                                  │
└────────────────────────────────────────────────────────────────────────────────────┘
```

> **Pro Engineering Tip:** Always allocate **large subnets (`/20` or `/19`)** for Private App/EKS subnets because Kubernetes **AWS VPC CNI** assigns a dedicated VPC IP to every single Pod! Meanwhile, Public and DB tiers need far fewer IPs (`/24`), and leaving unused CIDR space (`10.0.128.0/17`) preserves room for future tiers.

---

## 💸 Scenario 2: Eliminating an `$18,000/Month` NAT Gateway Data-Processing Bill

### The Problem
A Data Engineering platform runs Apache Spark / EMR and EKS jobs inside private subnets pulling 400 TB/month of Parquet data from S3 and Docker images from ECR. Their monthly AWS bill explodes with **`$18,000/month`** in `NatGateway-Bytes` (`400,000 GB × $0.045/GB`)!

### The Architectural Fix
1. Deploy a **FREE S3 Gateway VPC Endpoint** (`com.amazonaws.<region>.s3`) attached to all Private Route Tables → S3 traffic bypasses NAT Gateway completely (`$18,000 → $0` for S3 transfer!).
2. Deploy a **FREE DynamoDB Gateway Endpoint** for metadata stores.
3. Deploy **Interface VPC Endpoints** for `ecr.api`, `ecr.dkr`, and `logs` (`$0.01/GB` instead of `$0.045/GB` NAT processing — **78% cheaper** + private backbone security).
4. **Result:** Monthly networking bill drops from `$18,000` to `< $500` in under 30 minutes with zero application code changes!

---

## 🕸️ Scenario 3: Enterprise Hub-and-Spoke Centralized Egress (50+ VPCs)

### The Problem
An enterprise grows from 3 VPCs to **60 VPCs** across multiple AWS accounts. Full-mesh VPC Peering would require `60 × 59 / 2 = 1,770` peering connections (exceeding the hard 125-peering limit per VPC!), and deploying 3 NAT Gateways in all 60 VPCs would cost `180 × $32/mo = $5,760/month` in idle hourly NAT fees alone—plus Security demands deep packet inspection (IDS/IPS) on all outbound internet traffic.

### The Production Solution: AWS Transit Gateway + Inspection Egress VPC
1. Connect all 60 Spoke VPCs to a central **AWS Transit Gateway (TGW)** shared via AWS RAM.
2. Create **ONE Centralized Egress & Inspection VPC** containing **AWS Network Firewall** (Suricata IDS/IPS rules) and 3 Multi-AZ NAT Gateways.
3. Configure Spoke VPC Route Tables with `0.0.0.0/0 → tgw-xxxx`, and TGW Route Table with `0.0.0.0/0 → Inspection-VPC-Attachment` (**Appliance Mode enabled** on the TGW attachment to prevent asymmetric cross-AZ firewall drops!).
4. **Result:** Centralized IDS/IPS compliance, transitive routing across all 60 VPCs + Direct Connect, and 95% fewer NAT Gateways to operate.

---

## 🔗 Scenario 4: Connecting Two Merging Companies with Overlapping CIDRs (`10.0.0.0/16`)

### The Problem
Company A acquires Company B. Both companies built their production AWS VPCs using the exact same CIDR block: **`10.0.0.0/16`**. Standard VPC Peering and Transit Gateway routing **cannot connect overlapping CIDRs** directly. Company A's billing microservice urgently needs to call Company B's REST API (`port 443`).

### The Solution: AWS PrivateLink (Zero Re-IPing Required!)
1. Company B puts their REST API behind an **Internal Network Load Balancer (NLB)** and creates a **VPC Endpoint Service**.
2. Company A creates an **Interface VPC Endpoint** inside their `10.0.0.0/16` VPC pointing to Company B's Endpoint Service.
3. AWS PrivateLink performs transparent address translation at the Hyperplane fabric—Company A calls a local IP inside its own VPC and reaches Company B's API privately over AWS's backbone with **zero CIDR conflict** and zero months-long VPC re-IP migration!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Hybrid Connectivity VPN and AWS Direct Connect](./06-Hybrid-Connectivity-VPN-and-AWS-Direct-Connect.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
