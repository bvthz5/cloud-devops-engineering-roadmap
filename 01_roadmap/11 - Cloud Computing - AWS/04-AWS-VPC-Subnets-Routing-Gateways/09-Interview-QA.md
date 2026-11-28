# 09 - AWS VPC Networking: Real-Time Interview Q&A

> **Level:** Beginner → Advanced | **Focus:** CIDR & Reserved IPs, Public vs. Private Subnets, Security Groups vs. NACLs, NAT Gateways, Gateway vs. Interface Endpoints, VPC Peering vs. Transit Gateway, Direct Connect Encryption, and Overlapping CIDRs.

---

### 🟢 Q1. What is the key difference between Security Groups (SGs) and Network ACLs (NACLs)?
**Answer:**
- **Security Groups:** Applied at the **ENI / instance level**, **stateful** (return traffic is automatically allowed regardless of outbound rules), support **Allow rules ONLY** (cannot explicitly block a specific abusive IP), and evaluate **ALL rules together** before deciding.
- **Network ACLs (NACLs):** Applied at the **Subnet level**, **stateless** (must explicitly allow return traffic on ephemeral ports `1024–65535`), support **both Allow and Deny rules**, and evaluate rules in **strict ascending numerical order** (first match wins, stopping immediately).

---

### 🟢 Q2. Which 5 IP addresses does AWS reserve in every VPC subnet?
**Answer:** For an example subnet `10.0.1.0/24` (256 total IPs → **251 usable IPs**), AWS reserves:
1. `10.0.1.0` — Network address
2. `10.0.1.1` — VPC Router
3. `10.0.1.2` — Amazon Route 53 Resolver (DNS server)
4. `10.0.1.3` — Reserved by AWS for future use
5. `10.0.1.255` — Network broadcast address (note: AWS VPC does not support Layer 2 broadcast)

---

### 🟢 Q3. What technically makes a VPC subnet "Public" vs. "Private"?
**Answer:** There is no "Public/Private" checkbox inside AWS! A subnet is **Public** strictly because its associated **Route Table** contains a default route (`0.0.0.0/0` or `::/0`) pointing directly to an **Internet Gateway (IGW)**. A subnet is **Private** when it has **no** route to an IGW (it either routes `0.0.0.0/0` to a **NAT Gateway** for one-way outbound internet, or has only the `local` VPC route for an **Isolated** database subnet).

---

### 🟡 Q4. Compare Gateway VPC Endpoints vs. Interface VPC Endpoints (AWS PrivateLink).
**Answer:**
- **Gateway Endpoints:** **100% FREE**, implemented as a Route Table Prefix List entry, and support **ONLY Amazon S3 and DynamoDB**. Crucially, they **cannot** be accessed from on-premises networks over VPN/Direct Connect or from peered VPCs.
- **Interface Endpoints (PrivateLink):** Deployed as **ENIs with private IPs** inside your subnets (`~$0.01/hr/AZ + $0.01/GB`), support **150+ AWS services** (ECR, Secrets Manager, SSM, SQS, STS, S3) plus custom SaaS services, use Security Groups + Private DNS, and **ARE reachable** from on-premises over VPN/Direct Connect and peered/TGW VPCs!

---

### 🟡 Q5. Why does VPC Peering fail at enterprise scale, and how does AWS Transit Gateway solve it?
**Answer:** VPC Peering is **point-to-point and strictly non-transitive** (if A peers with B, and B peers with C, A still cannot talk to C). Connecting `N` VPCs in a full mesh requires `N(N-1)/2` peering connections (for 50 VPCs, that's 1,225 peering links—far exceeding the 125-per-VPC limit!). **AWS Transit Gateway (TGW)** is a regional hub-and-spoke virtual router supporting up to 5,000 VPC/VPN/Direct Connect attachments with centralized transitive routing, route-table isolation domains, and ECMP bandwidth scaling.

---

### 🟡 Q6. How do you connect two VPCs that accidentally use the exact same overlapping CIDR block (`10.0.0.0/16`)?
**Answer:** Both VPC Peering and standard Transit Gateway routing reject overlapping CIDRs. You have two clean AWS patterns:
1. **AWS PrivateLink (Best for Service-to-Service APIs):** Provider exposes its service behind an Internal NLB + VPC Endpoint Service; Consumer connects via an Interface Endpoint with zero CIDR conflict.
2. **Private NAT Gateway + Secondary Non-Overlapping CIDR (For Bi-directional / Arbitrary IP Routing):** Attach a secondary non-overlapping CIDR (e.g., `100.64.0.0/24`) and perform source NAT via a **Private NAT Gateway** through Transit Gateway.

---

### 🔴 Q7. Is AWS Direct Connect encrypted in transit? How do you satisfy HIPAA/PCI encryption mandates over Direct Connect?
**Answer:** **No!** Direct Connect provides a *physically private* fiber link bypassing the public internet, but packets traverse Layer 2/3 unencrypted by default. To achieve full encryption in transit:
- **Layer 3 End-to-End Encryption:** Establish an **AWS Site-to-Site IPsec VPN** over a **Direct Connect Public VIF** (combines predictable private fiber latency with IPsec AES-256 encryption).
- **Layer 2 Line-Rate Encryption:** Enable **IEEE 802.1AE MACsec** on 10 Gbps, 100 Gbps, or 400 Gbps Dedicated Connections (plus TLS 1.3 at the application layer).

---

### 🟡 Q8. What happens to packets if you deploy a single NAT Gateway in `us-east-1a` serving private subnets across 3 AZs?
**Answer:** Two production hazards occur immediately:
1. **Availability Risk:** A single-AZ outage in `us-east-1a` severs outbound internet connectivity for healthy private servers running in `us-east-1b` and `us-east-1c`.
2. **Cost Penalty:** Traffic from `us-east-1b` and `us-east-1c` pays **`$0.02/GB` cross-AZ data transfer** in addition to `$0.045/GB` NAT processing. Production best practice is **1 NAT Gateway per AZ** with AZ-local Private Route Tables.

---

### 🔴 Q9. When debugging a sudden timeout, what is the difference between VPC Flow Logs and VPC Traffic Mirroring? And what traffic is invisible to VPC Flow Logs?
**Answer:**
- **VPC Flow Logs** capture lightweight **L3/L4 header metadata only** (`srcIP`, `dstIP`, `port`, `protocol`, `ACCEPT`/`REJECT`) for low-cost auditing and firewall troubleshooting.
- **VPC Traffic Mirroring** copies full **raw Layer 3–7 packet payloads** via VXLAN to an NLB/security appliance (Suricata/Zeek) for Deep Packet Inspection (IDS/IPS).
- **Invisible to Flow Logs:** Traffic to the Amazon DNS Resolver (`.2`), EC2 Instance Metadata (`169.254.169.254`), Amazon Time Sync (`169.254.169.123`), DHCP, ARP, and Windows license activation traffic.

---

### 🔴 Q10. Why does AWS offer an Egress-Only Internet Gateway (`eigw`) exclusively for IPv6 and not IPv4?
**Answer:** In IPv4, private subnets use non-routable RFC 1918 private addresses (`10.x.x.x`), requiring a **NAT Gateway** to perform address translation to a public IPv4 address. In IPv6, **every address assigned by AWS is globally unique and publicly routable**—there is no NAT needed! An **Egress-Only Internet Gateway** acts as a free, horizontally scaled stateful one-way firewall allowing private IPv6 instances to initiate outbound internet calls while blocking all unsolicited inbound connections.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
