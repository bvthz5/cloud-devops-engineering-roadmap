# 11 - Multiple Choice Practice Questions: AWS VPC Networking

> **Exam Alignment:** AWS Certified Solutions Architect – Associate (SAA-C03) & AWS Certified Advanced Networking – Specialty (ANS-C01).

---

### Q1. How many IP addresses does AWS reserve in EVERY VPC subnet (such as a `/24` subnet)?
- [ ] A) 2
- [x] B) 5
- [ ] C) 0
- [ ] D) 8
> **Explanation:** AWS reserves 5 IP addresses in every subnet: `.0` (network), `.1` (VPC router), `.2` (Amazon DNS), `.3` (future use), and `.255` (broadcast). A `/24` has 256 − 5 = 251 usable IPs.

---

### Q2. A company wants to explicitly block a specific abusive public IP address (`203.0.113.55/32`) from reaching its public Application Load Balancer subnet. Which VPC control supports explicit DENY rules?
- [ ] A) Security Group attached to the ALB
- [x] B) Network ACL (NACL) attached to the public subnets (or AWS WAF)
- [ ] C) Internet Gateway Route Table
- [ ] D) VPC Flow Logs
> **Explanation:** Security Groups support **Allow rules ONLY**. Network ACLs (NACLs) are stateless subnet-level firewalls that support both explicit **Allow** and **Deny** rules evaluated in ascending rule-number order.

---

### Q3. An application in a private subnet transfers 100 TB/month to Amazon S3, incurring `$4,500/month` in NAT Gateway data processing charges. What is the MOST cost-effective architectural fix?
- [ ] A) Upgrade to a larger NAT Gateway instance size
- [ ] B) Create an S3 Interface VPC Endpoint
- [x] C) Create an S3 Gateway VPC Endpoint and associate it with the private subnet route tables
- [ ] D) Move the EC2 instances into a public subnet
> **Explanation:** **S3 Gateway VPC Endpoints** are **100% FREE** (zero hourly cost, zero per-GB data processing cost) and route S3 traffic privately over the AWS backbone directly from the route table, completely bypassing the NAT Gateway.

---

### Q4. An on-premises datacenter connected via AWS Direct Connect needs to access Amazon S3 privately using a VPC Endpoint inside an AWS VPC. Which VPC Endpoint type MUST be deployed?
- [ ] A) S3 Gateway VPC Endpoint
- [x] B) S3 Interface VPC Endpoint (AWS PrivateLink)
- [ ] C) Egress-Only Internet Gateway
- [ ] D) VPC Peering Connection
> **Explanation:** Gateway Endpoints are strictly local to their VPC and **cannot** be accessed from on-premises networks over VPN or Direct Connect. An **S3 Interface Endpoint (PrivateLink)** provides private ENI IPs reachable over Direct Connect and VPN.

---

### Q5. VPC A is peered with VPC B, and VPC B is peered with VPC C. An engineer adds routes in VPC A pointing to VPC C through VPC B's peering connection, but packets drop. Why?
- [ ] A) Security Groups block cross-VPC traffic by default
- [x] B) VPC Peering does NOT support transitive routing
- [ ] C) VPC Peering only supports IPv6 traffic
- [ ] D) Internet Gateways are required for VPC Peering
> **Explanation:** VPC Peering is strictly **non-transitive**. To route traffic between A and C, you must either create a direct peering connection between A and C, or connect all VPCs through an **AWS Transit Gateway**.

---

### Q6. A healthcare enterprise connects its datacenter to AWS using a 10 Gbps AWS Direct Connect connection and must ensure all data traversing the fiber link is strictly encrypted in transit for HIPAA compliance. Which solution meets this requirement?
- [ ] A) Rely on Direct Connect because all Direct Connect connections are IPsec-encrypted automatically
- [x] B) Enable **MACsec (Layer 2 encryption)** on the 10 Gbps Dedicated Connection OR run an **AWS Site-to-Site IPsec VPN over a Direct Connect Public VIF**
- [ ] C) Attach a Security Group to the Direct Connect location
- [ ] D) Enable VPC Flow Logs on the Virtual Private Gateway
> **Explanation:** Direct Connect is private, **NOT encrypted by default**. Encryption is added via IPsec VPN over a Public VIF (Layer 3) or MACsec on 10G/100G/400G Dedicated Connections (Layer 2).

---

### Q7. A DevOps engineer configures a custom Network ACL allowing Inbound TCP `443` and Outbound TCP `443` on a public web subnet. Immediately, all users report timeouts connecting to the HTTPS web server. What is missing?
- [ ] A) Inbound TCP port `80`
- [x] B) Outbound TCP ephemeral ports (`1024–65535`) to allow stateless return packets back to client browsers
- [ ] C) An Egress-Only Internet Gateway
- [ ] D) Disabling Source/Destination checks on the ALB
> **Explanation:** NACLs are **stateless**. Return traffic from port `443` goes back to the client's random high **ephemeral port (`1024–65535`)**, which must be explicitly permitted in the NACL outbound rules.

---

### Q8. Which AWS networking service allows a SaaS provider in VPC A (`10.0.0.0/16`) to privately expose an internal API to 200 customer VPCs that ALSO use the exact same overlapping CIDR block (`10.0.0.0/16`)?
- [ ] A) VPC Peering
- [ ] B) Standard AWS Transit Gateway routing
- [x] C) AWS PrivateLink (VPC Endpoint Service backed by an Internal NLB)
- [ ] D) Virtual Private Gateway
> **Explanation:** AWS PrivateLink exposes services privately across accounts and **overlapping CIDRs** using an NLB-backed VPC Endpoint Service and consumer Interface Endpoints without requiring IP renumbering.

---

### Q9. Which Direct Connect Virtual Interface (VIF) type is required to connect an on-premises datacenter to an **AWS Transit Gateway** via a Direct Connect Gateway?
- [ ] A) Private VIF
- [ ] B) Public VIF
- [x] C) Transit VIF
- [ ] D) Hosted VIF
> **Explanation:** **Private VIF** connects to a single VPC/VGW (via DXGW), **Public VIF** connects to AWS public endpoints (S3/DynamoDB), and **Transit VIF** connects to a **Direct Connect Gateway → Transit Gateway**.

---

### Q10. Which of the following network traffic types is **NOT** captured by AWS VPC Flow Logs?
- [ ] A) Rejected SSH attempts from the internet to a public EC2 ENI
- [ ] B) Accepted HTTPS traffic between an ALB and private EC2 instances
- [x] C) DNS queries sent to the Amazon VPC DNS Server (`10.0.0.2`) and requests to EC2 Instance Metadata (`169.254.169.254`)
- [ ] D) Traffic traversing a NAT Gateway ENI
> **Explanation:** VPC Flow Logs intentionally omit traffic to the Amazon DNS Server (`.2`), EC2 Instance Metadata (`169.254.169.254`), DHCP, ARP, Amazon Time Sync (`169.254.169.123`), and Windows activation traffic.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
