# 05 - Data Sovereignty, Regulatory Compliance & Latency Optimization

> **Focus:** Data residency legislation (GDPR, DPDP, HIPAA, PCI-DSS, FedRAMP/ITAR), AWS Region-restriction SCP guardrails, AWS Artifact, AWS Local Zones, AWS Wavelength, and end-to-end global latency optimization architecture.

---

## 🏛️ 1. Global Data Sovereignty & Compliance Architecture

**Data Sovereignty** dictates that digital data is legally governed by the laws and regulatory authorities of the country or jurisdiction in which it physically resides. AWS **never** moves customer data out of the AWS Region(s) you explicitly select—giving you deterministic control over data residency.

| Compliance Framework | Jurisdiction / Sector | Strict Cloud Requirement | AWS Architectural Solution |
| :--- | :--- | :--- | :--- |
| **GDPR** | European Union | EU citizen personal data must remain within EEA or transfer under approved safeguards; right to erasure & breach reporting (<72h). | Deploy exclusively in Frankfurt (`eu-central-1`), Ireland (`eu-west-1`), Paris (`eu-west-3`), Stockholm (`eu-north-1`), or **AWS European Sovereign Cloud**. Enforce region-lock via AWS Organizations SCP. |
| **DPDP Act / RBI** | India | Sensitive personal data and payment system data must be stored locally inside India. | Deploy exclusively in Mumbai (`ap-south-1`) and Hyderabad (`ap-south-2`) with cross-region DR staying within India. |
| **HIPAA / HITECH** | US Healthcare | Protected Health Information (PHI) requires encryption in transit/at rest, audit logs, and a signed Business Associate Agreement (BAA). | Sign BAA via **AWS Artifact**, use only **HIPAA-eligible services**, enforce KMS encryption & CloudTrail audit logging. |
| **PCI-DSS v4.0** | Global Payments | Strict network segmentation of Cardholder Data Environment (CDE), WAF, key rotation, and vulnerability scans. | Isolated Production AWS Account + Private VPC Subnets + AWS KMS CMKs + AWS WAF + AWS Security Hub PCI standard. |
| **FedRAMP High / ITAR** | US Federal & Defense | Classified / export-controlled workloads require vetted US-citizen operators on physically isolated infrastructure. | Deploy to **AWS GovCloud (US-East / US-West)**—physically and logically isolated from commercial AWS partitions (`aws-us-gov`). |

### Enforcing Data Residency Technically (AWS Organizations SCP)
Compliance teams never rely on human trust alone. Attach a **Region Deny Service Control Policy (SCP)** at the Organizational Unit (OU) level so no IAM user—not even Account Admins—can launch resources outside approved regions (while exempting AWS global control-plane services):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyAllOutsideApprovedEURegions",
      "Effect": "Deny",
      "NotAction": [
        "iam:*",
        "organizations:*",
        "route53:*",
        "cloudfront:*",
        "support:*",
        "sts:*",
        "budgets:*"
      ],
      "Resource": "*",
      "Condition": {
        "StringNotEquals": {
          "aws:RequestedRegion": ["eu-central-1", "eu-west-1"]
        }
      }
    }
  ]
}
```

### Downloading Compliance Certifications via AWS Artifact (Console Steps)
1. Sign in to the AWS Console → search **AWS Artifact** (Global service, free to use).
2. Click **Reports** to download audited third-party compliance reports (**SOC 1/2/3**, **ISO 27001**, **PCI-DSS Attestation of Compliance**, **HIPAA whitepapers**) for your auditors.
3. Click **Agreements** to accept legal frameworks such as the **AWS HIPAA Business Associate Addendum (BAA)** across your entire AWS Organization.

---

## 📍 2. Metro Edge & Telecom Compute: Local Zones vs. Wavelength vs. Outposts

When a standard AWS Region is 30–60 ms away from end users, AWS extends compute directly to metro areas, 5G carrier networks, and customer premises:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       AWS LATENCY CONTINUUM (HIGH → ULTRA-LOW)                         │
│                                                                                        │
│  [AWS Region]          ──► 15–50 ms   │ Full AWS catalog (3+ AZs, highest resilience)  │
│        │                                                                               │
│        ▼ Parent-Child Subnet Extension                                                 │
│  [AWS Local Zones]     ──► 1–10 ms    │ Metro datacenters (LA, Delhi, Chicago, Perth)  │
│        │                                                                               │
│        ▼ Embedded inside 5G Carrier Towers                                             │
│  [AWS Wavelength]      ──► < 10 ms 5G │ Mobile edge (Verizon, Vodafone, KDDI, SKT)     │
│        │                                                                               │
│        ▼ Physical 42U Rack / 1U-2U Server in YOUR Building                             │
│  [AWS Outposts]        ──► < 1 ms LAN │ Factory floors, hospitals, local data residency│
└────────────────────────────────────────────────────────────────────────────────────────┘
```

| Infrastructure Tier | Latency Target | Managed By | Typical Workloads | How You Deploy |
| :--- | :--- | :--- | :--- | :--- |
| **AWS Region** | 10–60 ms | AWS | Core SaaS apps, data lakes, Multi-AZ RDS | Create VPC + Standard Subnets |
| **AWS Local Zones** | Single-digit ms (metro) | AWS | Live video rendering, 3D VFX/CAD, real-time trading, metro gaming | Opt-in to Local Zone group → create subnet in parent VPC |
| **AWS Wavelength** | Ultra-low 5G mobile | AWS + Telco Carrier | Connected vehicles, AR/VR, live stadium analytics | Opt-in to Wavelength Zone → Carrier Gateway (`cagw`) |
| **AWS Outposts** | Sub-millisecond LAN | AWS hardware + Customer facility | Manufacturing robotics, strict on-prem sovereignty | Order Outpost rack → extend parent VPC subnet on-prem |

### Enabling a Local Zone via AWS CLI v2 & Terraform
```bash
# 1. List available Local Zones for parent region us-east-1
aws ec2 describe-availability-zones \
  --region us-east-1 \
  --all-availability-zones \
  --filters "Name=zone-type,Values=local-zone" \
  --query "AvailabilityZones[].[ZoneName,GroupName,OptInStatus,NetworkBorderGroup]" \
  --output table

# 2. Opt-in to a specific Local Zone (e.g., Miami)
aws ec2 modify-availability-zone-group \
  --region us-east-1 \
  --group-name us-east-1-mia-1 \
  --opt-in-status opted-in
```

```hcl
# Extend an existing Parent VPC into an opted-in AWS Local Zone
resource "aws_subnet" "miami_local_zone" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.0.100.0/24"
  availability_zone = "us-east-1-mia-1a"

  tags = {
    Name = "miami-edge-subnet"
    Tier = "LocalZone"
  }
}
```

---

## ⚡ 3. Global Latency Optimization Playbook

Reducing latency requires optimizing every hop from DNS lookup to database read:

| Optimization Layer | AWS Service / Pattern | Latency Reduction Impact |
| :--- | :--- | :--- |
| **1. DNS Routing** | **Route 53 Latency-Based** or **Geoproximity Routing** | Directs each user to the lowest-RTT AWS Region automatically. |
| **2. Static & API Caching** | **Amazon CloudFront** (600+ Edge Locations + Regional Edge Caches) | Serves cached HTML/JS/images/API responses within 5–20 ms globally; terminates TLS at the edge. |
| **3. Non-HTTP / Static IP Backbone** | **AWS Global Accelerator** (Anycast IPs) | Onboards user packets at the nearest AWS Edge onto AWS's private fiber backbone, avoiding public internet BGP congestion (up to 60% jitter reduction). |
| **4. Database Read Locality** | **Aurora Global Database** / **DynamoDB Global Tables** | Replicates data cross-region in `< 1 second` so EU and APAC users execute local reads instead of trans-oceanic queries. |
| **5. Inter-Instance Placement** | **EC2 Cluster Placement Groups** | Packs instances onto adjacent racks inside a single AZ for 100+ Gbps ENA / sub-millisecond HPC networking. |

> **Important Nuance on Geolocation vs. Latency Routing in Route 53:**
> - Use **Geolocation Routing** when you MUST restrict content by legal jurisdiction/licensing (e.g., German users MUST hit `eu-central-1` even if `eu-west-1` has lower latency).
> - Use **Latency-Based Routing** purely for performance optimization regardless of country borders.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Resiliency High Availability and Disaster Recovery](./04-Resiliency-High-Availability-and-Disaster-Recovery.md) | [Index](../../../README.md) | [06 - AWS Outposts and Hybrid Cloud Infrastructure →](./06-AWS-Outposts-and-Hybrid-Cloud-Infrastructure.md) |
