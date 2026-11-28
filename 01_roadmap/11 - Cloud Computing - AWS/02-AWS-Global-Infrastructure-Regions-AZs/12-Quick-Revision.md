# 12 - Quick Revision Cheat Sheet: AWS Global Infrastructure & Resiliency

> **Purpose:** High-density exam and architecture quick reference for AWS Regions, Availability Zones, Edge Network, Hybrid Extensions, Data Sovereignty, and Disaster Recovery.

---

## 🌍 1. Global Infrastructure Components at a Glance

| Component | Scale & Architecture | Primary Purpose & Exam Trigger |
| :--- | :--- | :--- |
| **AWS Regions** | 34+ geographic regions worldwide; **minimum 3 AZs** per region | Geographic isolation, data sovereignty, regional service scope; **AWS never moves your data across regions automatically**. |
| **Availability Zones (AZs)** | 108+ isolated datacenter clusters; separated by up to ~100 km; `< 1–2 ms` dark fiber | Independent power, cooling, and network fault domains enabling **Multi-AZ High Availability** and synchronous replication. |
| **Immutable AZ ID** | Consistent physical ID (e.g., `use1-az1`) across all AWS accounts | Bypasses per-account randomization of AZ names (`us-east-1a`) in multi-account shared VPCs. |
| **Edge Locations (PoPs)** | 600+ global Points of Presence + Regional Edge Caches | Powers **Amazon CloudFront** (HTTP/HTTPS caching, WAF, TLS termination) and **Route 53** global DNS. |
| **AWS Global Accelerator** | **2 Static Anycast IPv4 addresses** routed via Edge Locations | Accelerates **non-HTTP TCP/UDP** workloads over AWS private fiber backbone; instant failover with zero DNS caching delay. |
| **AWS Local Zones** | Metro-area AWS datacenters extending a parent Region VPC | Single-digit ms latency for metro users (LA, Chicago, Delhi) without owning on-prem racks. |
| **AWS Wavelength** | AWS compute embedded inside **5G telco carrier towers** | Ultra-low-latency mobile edge workloads (connected cars, AR/VR, live sports) bypassing public internet. |
| **AWS Outposts** | Physical AWS 42U rack / 1U–2U servers installed **on-premises** | Sub-millisecond LAN latency & strict physical on-site data residency with native AWS APIs. |
| **AWS GovCloud (US)** | Physically isolated partition (`aws-us-gov`), US-citizen operators | FedRAMP High, ITAR, and DoD classified government compliance. |

---

## 🔄 2. Disaster Recovery (DR) Continuum: RPO vs. RTO

```text
Lowest Cost / Higher Downtime ◄────────────────────────────────────► Highest Cost / Near-Zero Downtime

 [1. Backup & Restore] ──► [2. Pilot Light] ──► [3. Warm Standby] ──► [4. Multi-Site Active-Active]
  RPO: Hours                RPO: Minutes         RPO: Seconds-Mins     RPO: Zero / Sub-second
  RTO: Hours                RTO: Tens of mins    RTO: Minutes          RTO: Real-time (Near-Zero)
  Cost: $                   Cost: $$             Cost: $$$             Cost: $$$$$
```

- **RPO (Recovery Point Objective):** Max tolerable **data loss** (time since last backup/replication).
- **RTO (Recovery Time Objective):** Max tolerable **downtime** until service restoration.

---

## 🛡️ 3. Compliance, Sovereignty & Operational Rapid Triggers

| Scenario / Requirement | Correct AWS Answer |
| :--- | :--- |
| Prevent engineers from creating resources outside EU Regions | **AWS Organizations SCP** (`Deny` where `aws:RequestedRegion` ≠ `eu-central-1`) |
| Download SOC 2 / ISO 27001 / PCI-DSS reports or sign HIPAA BAA | **AWS Artifact** (free self-service portal) |
| Route users strictly by legal country/border (GDPR/DRM) | **Route 53 Geolocation Routing** (NOT Latency-Based) |
| Route users to fastest healthy region regardless of country | **Route 53 Latency-Based Routing** |
| Evacuate an impaired AZ during a single-AZ gray failure | **Route 53 ARC Zonal Shift** (or detach AZ subnet from ALB) |
| Avoid `InsufficientInstanceCapacity` during scaling | Spread ASG across **3+ AZs** with mixed instance types (or reserve via **ODCR**) |
| Avoid cross-region internet jitter between two VPCs | **Inter-Region VPC Peering** or **Transit Gateway Inter-Region Peering** (AWS fiber backbone) |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (03-AWS-IAM-Users-Roles-Policies) →](../03-AWS-IAM-Users-Roles-Policies/01-AWS-IAM-Architecture-and-Identity-Management.md) |
