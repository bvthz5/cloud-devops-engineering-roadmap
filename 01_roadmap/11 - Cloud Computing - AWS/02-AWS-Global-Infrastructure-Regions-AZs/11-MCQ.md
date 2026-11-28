# 11 - Multiple Choice Practice Questions: Global Infrastructure

> **Exam Alignment:** AWS Certified Cloud Practitioner (CLF-C02) & AWS Certified Solutions Architect – Associate (SAA-C03).

---

### 1. Which AWS global infrastructure component provides two static Anycast IP addresses to route non-HTTP TCP/UDP traffic across the AWS global backbone without caching?
- [ ] A) Amazon CloudFront
- [x] B) AWS Global Accelerator
- [ ] C) Amazon Route 53
- [ ] D) AWS Direct Connect
> **Explanation:** AWS Global Accelerator assigns two static Anycast IPv4 addresses and onboards TCP/UDP packets at the nearest AWS Edge onto AWS's private global fiber backbone without caching.

---

### 2. A solutions architect needs to ensure that two separate AWS accounts deploy EC2 instances inside the exact same physical datacenter facility in `us-east-1`. What identifier MUST they match?
- [ ] A) Availability Zone Name (`us-east-1a`)
- [x] B) Availability Zone ID (`use1-az1`)
- [ ] C) VPC ID
- [ ] D) Subnet CIDR Block
> **Explanation:** AWS randomizes AZ names independently per account. The immutable **AZ ID** (`use1-az1`) uniquely identifies the exact physical datacenter across all AWS accounts.

---

### 3. What is the minimum number of Availability Zones contained inside every standard newly launched AWS Region?
- [ ] A) 1
- [ ] B) 2
- [x] C) 3
- [ ] D) 6
> **Explanation:** Every standard AWS Region contains at least 3 isolated Availability Zones to support high availability and quorum-based distributed systems.

---

### 4. A visual effects (VFX) studio in Los Angeles requires single-digit millisecond latency to GPU workstations running on AWS, without buying on-premises hardware racks. Which AWS infrastructure option fits best?
- [ ] A) AWS Outposts
- [x] B) AWS Local Zones
- [ ] C) Amazon CloudFront Regional Edge Cache
- [ ] D) AWS Direct Connect Gateway
> **Explanation:** AWS Local Zones place AWS-managed compute and storage inside major metropolitan areas (such as Los Angeles) to deliver single-digit millisecond latency without requiring customers to host physical hardware.

---

### 5. An enterprise must guarantee that NO engineer in its European AWS accounts can ever launch EC2 or RDS instances outside `eu-central-1` or `eu-west-1` to comply with GDPR data sovereignty. What is the strongest preventative control?
- [ ] A) Create an AWS Config rule to send email alerts
- [ ] B) Instruct developers via a Confluence wiki page
- [x] C) Attach an AWS Organizations Service Control Policy (SCP) with an explicit `Deny` using `Condition: StringNotEquals aws:RequestedRegion`
- [ ] D) Configure Route 53 Latency-Based Routing
> **Explanation:** An AWS Organizations SCP acts as a hard preventative guardrail that overrides even AdministratorAccess IAM policies inside member accounts, preventing out-of-region resource creation.

---

### 6. Which Disaster Recovery (DR) strategy keeps a continuously replicated database running in the DR region while keeping application EC2 servers turned off until failover is triggered?
- [ ] A) Backup and Restore
- [x] B) Pilot Light
- [ ] C) Warm Standby
- [ ] D) Multi-Site Active-Active
> **Explanation:** **Pilot Light** continuously replicates core data (like a live RDS/Aurora replica) so the data is fresh, while compute layers remain powered off and are provisioned rapidly during a disaster.

---

### 7. A hospital requires native AWS EC2 and EBS APIs to run physically inside its on-premises building to process MRI imaging with sub-millisecond LAN latency and strict on-site data residency. Which AWS service meets this requirement?
- [ ] A) AWS Local Zones
- [ ] B) AWS Wavelength
- [x] C) AWS Outposts
- [ ] D) AWS Storage Gateway
> **Explanation:** AWS Outposts delivers AWS-engineered physical racks/servers directly into the customer's on-premises facility while running native AWS APIs and connecting back to a parent AWS Region.

---

### 8. A telecom gaming startup wants ultra-low-latency compute embedded directly inside 5G mobile carrier networks so mobile gamers bypass the public internet completely. Which service should they use?
- [ ] A) AWS Global Accelerator
- [ ] B) AWS Local Zones
- [x] C) AWS Wavelength
- [ ] D) Amazon CloudFront
> **Explanation:** AWS Wavelength embeds AWS compute and storage services directly inside 5G telecom carrier datacenters at the edge of mobile networks.

---

### 9. Which AWS service allows compliance auditors to download AWS's third-party SOC 2, ISO 27001, and PCI-DSS reports on demand and electronically accept a HIPAA BAA?
- [ ] A) AWS Audit Manager
- [x] B) AWS Artifact
- [ ] C) AWS Inspector
- [ ] D) AWS Trusted Advisor
> **Explanation:** **AWS Artifact** is the free self-service portal for downloading AWS compliance reports and managing legal agreements (such as the HIPAA BAA).

---

### 10. A company must ensure that users located inside Germany are ALWAYS routed to `eu-central-1` (Frankfurt) for regulatory compliance, even if `eu-west-1` (Ireland) temporarily has lower network latency. Which Route 53 routing policy should they configure?
- [ ] A) Latency-Based Routing
- [x] B) Geolocation Routing
- [ ] C) Weighted Routing
- [ ] D) Multivalue Answer Routing
> **Explanation:** **Geolocation Routing** maps traffic deterministically based on the user's geographic country/continent regardless of latency fluctuations, making it essential for regulatory compliance and geo-licensing.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
