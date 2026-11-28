# 09 - AWS Global Infrastructure: Real-Time Interview Q&A

> **Level:** Beginner → Advanced | **Focus:** Regions, Availability Zones, AZ ID mapping, Edge Locations vs. Global Accelerator, Local Zones vs. Outposts, and High Availability vs. Disaster Recovery (RPO/RTO).

---

### 🟢 Q1. What is the difference between an AWS Region and an Availability Zone?
**Answer:** An **AWS Region** is a distinct physical geographical area (e.g., `us-east-1`, `ap-south-1`) containing **at least 3 isolated Availability Zones**. An **Availability Zone (AZ)** consists of one or more discrete physical datacenters separated by meaningful distance (typically up to 100 km / 60 miles) on independent flood plains, utility power grids, and cooling plants, yet interconnected via redundant ultra-low-latency (`< 1–2 ms`) encrypted private dark fiber. Regions provide geographic/regulatory dispersion; AZs provide fault-tolerant High Availability within a Region.

---

### 🟡 Q2. What is an AZ ID and why is it critical in multi-account organizations?
**Answer:** To balance customer capacity across facilities, AWS randomly maps human-readable **AZ Names** (`us-east-1a`, `us-east-1b`) to physical datacenters independently for every AWS Account. An **AZ ID** (e.g., `use1-az1`) is globally consistent and immutable across all AWS accounts. When sharing VPC subnets via AWS RAM or deploying low-latency cross-account services, engineers must align on **AZ IDs** to avoid unintended cross-AZ latency and `$0.02/GB` cross-AZ data transfer costs.

---

### 🔴 Q3. When would you choose AWS Global Accelerator over Amazon CloudFront?
**Answer:** Both leverage AWS's 600+ global Edge Locations, but solve different problems:
- Choose **Amazon CloudFront** for **HTTP/HTTPS cacheable content** (static web assets, images, HLS video, dynamic API responses with edge caching, WAF, and Lambda@Edge).
- Choose **AWS Global Accelerator** for **non-HTTP protocols (TCP/UDP, gaming, VoIP, IoT/MQTT)** or workloads requiring **2 static Anycast IPv4 addresses** (ideal for enterprise firewall whitelisting) that route users directly onto AWS's private fiber backbone with instant `< 30 second` multi-region endpoint failover without DNS TTL caching delays.

---

### 🟡 Q4. Explain the difference between RPO and RTO, and map them to the 4 AWS Disaster Recovery strategies.
**Answer:**
- **RPO (Recovery Point Objective):** Maximum acceptable **data loss** measured in time (e.g., "we can afford to lose at most 5 minutes of transactions").
- **RTO (Recovery Time Objective):** Maximum acceptable **downtime** to restore operations after a disaster.

| DR Strategy | RPO / RTO | Architecture | Cost |
| :--- | :--- | :--- | :--- |
| **1. Backup & Restore** | Hours / Hours | Periodic S3 snapshots & AWS Backup; recreate compute via Terraform during disaster. | `$` |
| **2. Pilot Light** | Minutes / Tens of mins | Core database actively replicated (e.g., Aurora Read Replica); app servers stay powered off until failover. | `$$` |
| **3. Warm Standby** | Seconds–Mins / Minutes | Scaled-down live copy of full stack running in DR region; scales up on failover. | `$$$` |
| **4. Multi-Site Active-Active** | Zero–Seconds / Near-Zero | Full production capacity simultaneously serving live traffic in 2+ regions (Route 53 + Aurora Global DB / DynamoDB Global Tables). | `$$$$$` |

---

### 🟡 Q5. How do you choose the right AWS Region for a new production workload?
**Answer:** Evaluate four criteria in strict order:
1. **Compliance & Data Sovereignty:** Legal requirements (GDPR, DPDP, HIPAA, FedRAMP) immediately eliminate non-compliant regions.
2. **Proximity to End Users:** Minimize network round-trip latency (RTT) for your primary user base.
3. **Service & Feature Availability:** Newer regions may not yet support every specialized service (e.g., newest GPU instances or Bedrock models); `us-east-1`, `us-west-2`, and `eu-west-1` typically receive launches first.
4. **Pricing:** Identical EC2/S3 services vary by **10%–35%** across regions (e.g., `us-east-1` and `us-east-2` are typically cheapest; `sa-east-1` São Paulo is notably higher due to local energy/tax structures).

---

### 🟡 Q6. Compare AWS Local Zones, AWS Wavelength, and AWS Outposts.
**Answer:**
- **AWS Local Zones:** AWS-managed datacenters in major metro areas lacking a full Region (e.g., Los Angeles, Delhi, Dallas) delivering single-digit millisecond latency over metro fiber.
- **AWS Wavelength:** AWS compute/storage embedded directly inside **5G telecom carrier networks** (Verizon, Vodafone) so mobile devices never traverse the public internet.
- **AWS Outposts:** Physical AWS-designed hardware (42U rack or 1U/2U server) installed **inside your own on-premises datacenter** for sub-millisecond LAN access or strict local physical data residency.

---

### 🔴 Q7. Why are Availability Zones designed to be independent failure domains, yet synchronous replication still works between them?
**Answer:** Physical separation (several kilometers apart on distinct power/water/network feeds) protects against localized disasters like substation failures, fiber cuts, or flooding. At the same time, keeping AZs within ~100 km connected by dedicated high-bandwidth dark fiber maintains **single-digit (< 1–2 ms) round-trip latency**, which is fast enough to support **synchronous replication** (such as RDS Multi-AZ standby commits) without noticeably degrading application write throughput—something physically impossible across continents due to the speed of light.

---

### 🔴 Q8. How does Route 53 Geolocation routing differ from Latency-Based routing, and when could choosing the wrong one violate the law?
**Answer:**
- **Latency-Based Routing** measures real-time RTT from the user's resolver to AWS Regions and routes purely to the fastest one—which might cross national borders (e.g., a user in southern Switzerland might have lower latency to Milan `eu-south-1` or Paris than Frankfurt).
- **Geolocation Routing** enforces strict geographic mapping based on user IP country/continent (e.g., all EU traffic → `eu-central-1`), making it mandatory for **GDPR compliance, regional DRM licensing, and localization** even if another country's region is slightly faster.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
