# Chapter 45 — Amazon Web Services

---

## ⚡ Chapter 45: Core Questions & Answers

### Q1. How is AWS global infrastructure structured (Regions, AZs, Edge Locations)?

**Difficulty:** Beginner | **Answer:** AWS divides its global network into isolated **Regions** (30+ geographic areas), each containing three or more physically separate **Availability Zones (AZs)** interconnected by low-latency private fiber, complemented by hundreds of **Edge Locations** (Points of Presence) for CDN, DNS, and DDoS protection.

- **Core Infrastructure Tiers:**
  1. **AWS Region:** A geographic area (e.g., `us-east-1`, `eu-west-1`, `ap-south-1`). Regions are completely independent—resources and IAM/billing data planes aside, you must explicitly replicate data between Regions.
  2. **Availability Zone (AZ):** One or more discrete data centers with independent power, cooling, and physical security (e.g., `us-east-1a`, `us-east-1b`, `us-east-1c`). Connected via redundant <1–2 ms metro fiber, enabling synchronous database replication and Multi-AZ HA. *(Note: AZ names like `us-east-1a` are mapped randomly per AWS account; use AZ IDs like `use1-az1` when aligning across accounts.)*
  3. **Edge Locations & Regional Edge Caches:** Over 600 global PoPs running **Amazon CloudFront**, **Amazon Route 53**, and **AWS Shield / WAF** to serve cached content and filter attacks close to users.
  4. **Local Zones & Wavelength:** Bring AWS compute closer to specific metro cities or 5G telecom networks for single-digit millisecond workloads.

---

### Q2. How does AWS IAM (Users, Roles, Policies, STS) work?

**Difficulty:** Intermediate | **Answer:** **AWS Identity and Access Management (IAM)** controls authentication and fine-grained authorization across AWS APIs using **Principals** (Users, Roles), JSON **Policies** (Allow/Deny rules), and **AWS STS (Security Token Service)** to issue short-lived temporary credentials.

- **Key IAM Building Blocks:**
  - **IAM Users & Groups:** Long-term human identities (avoid static access keys; prefer **AWS IAM Identity Center / SSO** with MFA for humans).
  - **IAM Roles:** Temporary, assumable identities with **no permanent password or static keys**. Assumed by EC2 instances (Instance Profiles), Lambda functions, EKS Pods (IRSA / EKS Pod Identity), GitHub Actions (OIDC), or cross-account users.
  - **IAM Policies:** JSON documents specifying `Effect` (`Allow`/`Deny`), `Action` (`s3:GetObject`), `Resource` (`arn:aws:s3:::my-bucket/*`), and optional `Condition`. **Evaluation rule:** Implicit Deny by default → Explicit Deny always overrides any Allow.
  - **AWS STS:** Issues temporary `AccessKeyId`, `SecretAccessKey`, and `SessionToken` (valid 15 min–12 hours) via `sts:AssumeRole` or `sts:AssumeRoleWithWebIdentity`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject"],
      "Resource": "arn:aws:s3:::prod-app-artifacts/*"
    }
  ]
}
```

---

### Q3. How does Amazon EC2 work (instance types, AMIs, EBS, key pairs)?

**Difficulty:** Beginner | **Answer:** **Amazon EC2 (Elastic Compute Cloud)** provides resizable virtual servers in the cloud, launched from an **AMI (Amazon Machine Image)** onto a chosen **Instance Type**, backed by persistent **EBS** block volumes and secured via **Key Pairs** or SSM Session Manager.

- **Core EC2 Components:**
  - **Instance Types:** Defined by family + generation + size (e.g., `m6i.large`, `c7g.xlarge` AWS Graviton ARM): `T` (burstable), `M` (general purpose), `C` (compute-optimized), `R` (memory-optimized), `G/P` (GPU).
  - **AMI (Amazon Machine Image):** A read-only template containing the OS, kernel, and pre-installed software used to boot EC2 instances (e.g., Amazon Linux 2023, Ubuntu 24.04, custom Packer golden AMIs).
  - **EBS (Elastic Block Store):** Persistent, AZ-scoped network block storage (`gp3` general-purpose SSD, `io2` high-IOPS SSD, `st1` HDD) that survives instance stop/start and supports snapshots to S3.
  - **Key Pairs & IMDSv2:** SSH public/private keys injected at boot (though **SSM Session Manager** removes the need to manage SSH keys or open port 22). Always enforce **IMDSv2** (session-oriented instance metadata) to prevent SSRF credential theft.

---

### Q4. How does Amazon S3 work (storage classes, versioning, encryption, lifecycle)?

**Difficulty:** Intermediate | **Answer:** **Amazon S3 (Simple Storage Service)** is an infinitely scalable object store designed for **11 nines (`99.999999999%`) durability** across multiple AZs in a Region, supporting tiered **Storage Classes**, **Versioning**, **Encryption**, and automated **Lifecycle Policies**.

- **Core S3 Features:**
  - **Storage Classes:**
    - `S3 Standard`: Frequent access, low latency, multi-AZ.
    - `S3 Intelligent-Tiering`: Automatically moves objects between access tiers based on usage without retrieval fees.
    - `S3 Standard-IA` / `One Zone-IA`: Infrequent access with per-GB retrieval fees.
    - `S3 Glacier Instant / Flexible / Deep Archive`: Low-cost archival (milliseconds to 12–48h restore).
  - **Versioning & Object Lock:** Preserves every overwrite and delete as a version ID; combines with **S3 Object Lock (WORM)** for immutable ransomware and compliance protection.
  - **Encryption:** Enabled by default on all new objects (**SSE-S3** AES-256) or configurable with **SSE-KMS** (Customer-Managed Keys for audit trail and key rotation). Enforce `Block Public Access` at the account and bucket level.
  - **Lifecycle Rules:** Automatically transition objects to cheaper tiers (e.g., Standard → Glacier after 90 days) and expire non-current versions or incomplete multipart uploads.

---

### Q5. What is Amazon VPC?

**Difficulty:** Intermediate | **Answer:** **Amazon VPC (Virtual Private Cloud)** is a logically isolated, software-defined private network dedicated to your AWS account inside a single **Region**, giving you full control over IP ranges (CIDR), subnets, route tables, gateways, and firewalls.

- **Core VPC Properties:**
  - **Regional Scope:** A VPC spans **all Availability Zones** in a Region, allowing multi-AZ architectures inside one private IP space (e.g., `10.20.0.0/16`).
  - **IPv4 / IPv6 Addressing:** Supports up to 5 IPv4 CIDR blocks per VPC (recommended `/16` to `/24`) and optional dual-stack IPv6 (`/56`).
  - **Inter-VPC & Hybrid Connectivity:**
    - **VPC Peering:** 1-to-1 private connection between two VPCs (non-transitive).
    - **AWS Transit Gateway (TGW):** Regional cloud router connecting dozens/thousands of VPCs and on-prem VPN/Direct Connect links in a hub-and-spoke topology.
    - **VPC Endpoints (Gateway & Interface / PrivateLink):** Access S3, DynamoDB, ECR, or Secrets Manager privately without traversing the public Internet or NAT Gateway.

---

### Q6. How do public vs private subnets and route tables work in a VPC?

**Difficulty:** Intermediate | **Answer:** In AWS, a **subnet** is bound to a **single Availability Zone** and inherits routing from an attached **Route Table**. A **Public Subnet** has a route (`0.0.0.0/0`) pointing to an **Internet Gateway (IGW)**, whereas a **Private Subnet** has no direct route to an IGW (routing `0.0.0.0/0` to a **NAT Gateway** or staying isolated).

- **How Routing Works:**
  - Every VPC starts with a `local` route (e.g., `10.20.0.0/16 -> local`) allowing all subnets in the VPC to communicate privately.
  - AWS uses **Longest Prefix Match** when evaluating route tables.
  - AWS reserves **5 IP addresses** in each subnet (`x.x.x.0` network, `.1` VPC router, `.2` AWS DNS, `.3` future use, `.255` broadcast).

| Subnet Type | Route Table (`0.0.0.0/0`) | Public IP Needed? | Typical Workloads |
| :--- | :--- | :--- | :--- |
| **Public Subnet** | `igw-xxxx` (Internet Gateway) | Yes (Public IP / EIP) | ALB, Bastion, NAT Gateway |
| **Private (App) Subnet** | `nat-xxxx` (NAT Gateway in public subnet) | No | EC2 app servers, EKS worker nodes, ECS tasks |
| **Isolated (DB) Subnet** | None (only `local` VPC + VPC Endpoints) | No | Amazon RDS, ElastiCache, internal data stores |

---

### Q7. How do Internet Gateways (IGW) and NAT Gateways compare?

**Difficulty:** Intermediate | **Answer:** An **Internet Gateway (IGW)** provides **bidirectional** public internet access for instances with Public IPs in public subnets, whereas a **NAT Gateway** enables **outbound-only** internet access (e.g., OS updates, pulling Docker images) for instances in private subnets while blocking unsolicited inbound connections.

- **Key Operational Differences:**
  - **Internet Gateway (IGW):** Horizontally scaled, redundant, highly available by default, and **free** to attach (you pay only standard data transfer). Performs 1:1 NAT between an instance's private IP and its assigned public/Elastic IP.
  - **NAT Gateway:** Deployed *inside a Public Subnet* with an Elastic IP. For high availability, deploy **one NAT Gateway per AZ** so an AZ outage does not sever private subnet egress in surviving AZs. Charges an hourly fee + per-GB data processing fee (use S3/DynamoDB **Gateway Endpoints** to bypass NAT Gateway data charges!).

```text
Private Subnet (10.20.2.0/24)         Public Subnet (10.20.1.0/24)
┌──────────────┐                      ┌──────────────┐      ┌───────────┐
│ Private EC2  │ ──(Outbound Only)──► │ NAT Gateway  │ ───► │    IGW    │ ──► Internet
│ (No Pub IP)  │                      │ (Elastic IP) │      └─────▲─────┘
└──────────────┘                      └──────────────┘            │ (Bidirectional)
                                      ┌──────────────┐            │
                                      │ Public ALB   │ ◄──────────┘
                                      └──────────────┘
```

---

### Q8. How do AWS Security Groups and Network ACLs (NACLs) compare?

**Difficulty:** Intermediate | **Answer:** **Security Groups (SGs)** are **stateful** instance/ENI-level firewalls that support only `Allow` rules, whereas **Network ACLs (NACLs)** are **stateless** subnet-level firewalls that evaluate numbered `Allow` and `Deny` rules on every inbound and outbound packet.

- **Comparison & When to Use Each:**
  - **Security Groups (Primary Defense):** Attached to ENIs (EC2, ALB, RDS, Lambda). **Stateful** means allowing inbound `443` automatically allows the outbound response. Can reference **another Security Group ID** (e.g., RDS SG allows port `5432` *only* from `sg-app-tier`).
  - **Network ACLs (Subnet Guardrail):** Attached to subnets (one NACL per subnet). **Stateless** means you must explicitly allow both inbound ports *and* outbound **ephemeral return ports (`1024–65535`)**. Rules evaluate in ascending numerical order (`100`, `200`...); useful for explicitly blocking a malicious CIDR range (`Deny`).

| Dimension | Security Group (SG) | Network ACL (NACL) |
| :--- | :--- | :--- |
| **Scope** | Instance / ENI level | Subnet level |
| **State** | **Stateful** (return traffic auto-allowed) | **Stateless** (explicit return rules required) |
| **Rule Types** | **Allow only** (implicit deny at end) | **Allow and Deny** |
| **Evaluation** | All rules evaluated together | Lowest rule number first (first match wins) |
| **Source Targets** | CIDRs or **other Security Group IDs** | CIDRs only |

---

### Q9. How does Elastic Load Balancing (ALB, NLB, GWLB) work?

**Difficulty:** Intermediate | **Answer:** **Elastic Load Balancing (ELB)** automatically distributes incoming traffic across healthy targets (EC2, IP addresses, ECS/EKS containers, Lambda) across multiple AZs using three specialized types: **ALB** (Layer 7), **NLB** (Layer 4), and **GWLB** (Layer 3/4 inline appliances).

- **Three Load Balancer Types:**
  1. **Application Load Balancer (ALB — Layer 7):** Inspects HTTP/HTTPS/gRPC traffic; supports host/path-based routing (`/api/*`), TLS termination via **ACM**, OIDC/Cognito auth, **AWS WAF** integration, and Lambda targets.
  2. **Network Load Balancer (NLB — Layer 4):** Handles TCP, UDP, and TLS pass-through at extreme scale (millions of RPS, ultra-low latency), provides **static Elastic IPs** per AZ, preserves client source IP, and exposes **PrivateLink** endpoints.
  3. **Gateway Load Balancer (GWLB — Layer 3/4):** Routes raw IP packets transparently via **GENEVE** encapsulation through a fleet of third-party security appliances (IDS/IPS, Palo Alto/Fortinet firewalls).

| Load Balancer | OSI Layer | Protocols | Static IP / Preserve Client IP | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **ALB** | Layer 7 | HTTP, HTTPS, gRPC, WebSocket | No (DNS CNAME); uses `X-Forwarded-For` | Microservices, web apps, WAF, K8s Ingress |
| **NLB** | Layer 4 | TCP, UDP, TLS | **Yes** (EIP per AZ + native client IP) | Non-HTTP TCP/UDP, PrivateLink, extreme throughput |
| **GWLB** | Layer 3/4 | IP (GENEVE tunnel) | Transparent bump-in-the-wire | Centralized firewall/IDS inspection appliances |

---

### Q10. How does EC2 Auto Scaling work?

**Difficulty:** Intermediate | **Answer:** **EC2 Auto Scaling** automatically maintains application availability and optimizes cost by launching or terminating EC2 instances according to a **Launch Template** and **Scaling Policies** across multiple Availability Zones.

- **Key Components:**
  - **Launch Template:** Versioned blueprint specifying AMI, instance type, security groups, IAM instance profile, EBS volumes, and `UserData` bootstrap script.
  - **Auto Scaling Group (ASG):** Defines `Min`, `Desired`, and `Max` capacity, target VPC subnets across ≥2–3 AZs, and ELB/EC2 health check grace periods.
  - **Scaling Policies:**
    - **Target Tracking:** Keep a metric at a target value (e.g., maintain average CPU at `50%` or ALB `RequestCountPerTarget` at `1000`).
    - **Step / Scheduled / Predictive Scaling:** Scale proactively before known morning traffic spikes using ML forecasts or cron schedules.
  - **Mixed Instances Policy:** Combine On-Demand baseline capacity with **Spot instances** across diverse instance families inside one ASG.

---

### Q11. How does Amazon RDS (Multi-AZ vs Read Replicas) work?

**Difficulty:** Intermediate | **Answer:** **Amazon RDS** is a managed relational database service (PostgreSQL, MySQL, MariaDB, Oracle, SQL Server) that automates patching, backups, and scaling—using **Multi-AZ** for synchronous high availability and **Read Replicas** for asynchronous read scaling.

- **Multi-AZ vs. Read Replicas:**

| Feature | RDS Multi-AZ (Deployment) | RDS Read Replicas |
| :--- | :--- | :--- |
| **Primary Purpose** | **High Availability & Automatic Failover** | **Read Scalability** & Cross-Region DR |
| **Replication Type** | **Synchronous** (primary + standby in another AZ) | **Asynchronous** (eventual consistency lag) |
| **Standby Readable?** | No (1-standby); Yes (Multi-AZ DB Cluster w/ 2 readers) | **Yes** (has its own read-only DNS endpoint) |
| **Failover Behavior** | Automatic DNS switch in ~60s (no app config change) | Manual promotion to standalone writable primary |
| **Cross-Region?** | No (same Region across AZs) | **Yes** (same Region or Cross-Region) |

- **Amazon Aurora (Cloud-Native Upgrade):** AWS's MySQL/PostgreSQL-compatible engine storing 6 copies of data across 3 AZs in a distributed storage layer, delivering <30s failover and up to 15 low-latency read replicas.

---

### Q12. How does Amazon Route 53 (routing policies & health checks) work?

**Difficulty:** Intermediate | **Answer:** **Amazon Route 53** is a globally distributed, 100% SLA authoritative DNS service and domain registrar that maps domain names to AWS or external endpoints using programmable **Routing Policies** and automated **Health Checks**.

- **Route 53 Routing Policies:**
  1. **Simple:** Returns one or multiple IPs for a single resource.
  2. **Weighted:** Splits traffic by percentage (e.g., `90%` v1 / `10%` v2 canary releases).
  3. **Latency-Based:** Routes users to the AWS Region offering the lowest network latency.
  4. **Failover (Active-Passive):** Sends traffic to the primary endpoint until its **Health Check** fails, then automatically switches to the secondary/DR endpoint.
  5. **Geolocation / Geoproximity:** Routes based on user country/continent (compliance/localization) or geographic distance with bias.
  6. **Multivalue Answer:** Returns up to 8 healthy IPs randomly (basic client-side DNS load balancing).
- **Alias Records vs. CNAME:** Always use **Alias records** for AWS resources (ALB, CloudFront, S3)—they work at the **zone apex** (`example.com`), update automatically when ALB IPs change, and are free of Route 53 query charges.

---

### Q13. How does Amazon CloudWatch work (metrics, logs, alarms)?

**Difficulty:** Intermediate | **Answer:** **Amazon CloudWatch** is AWS's native monitoring and observability service that collects infrastructure and custom **Metrics**, centralizes application/system **Logs**, triggers **Alarms** for alerting or Auto Scaling, and correlates traces/synthetic checks.

- **Core CloudWatch Pillars:**
  - **Metrics:** Time-series measurements emitted automatically by AWS services (EC2 CPU, RDS IOPS, ALB 5XXs) at 1–5 min intervals, plus custom app metrics or RAM/disk metrics via the **CloudWatch Agent**.
  - **CloudWatch Logs:** Aggregates logs from ECS/EKS, Lambda, VPC Flow Logs, and EC2 into **Log Groups** and **Log Streams**, searchable at scale with **CloudWatch Logs Insights**.
  - **CloudWatch Alarms:** Evaluate metric thresholds or anomaly bands over a specified period (`OK` → `ALARM`) to notify **SNS** (email/Slack/PagerDuty) or trigger ASG scaling / EC2 recovery actions.
  - **Container Insights & Application Signals:** Pre-built observability for EKS/ECS clusters and OpenTelemetry distributed tracing (**AWS X-Ray**).

---

### Q14. How does AWS CloudTrail work for auditing and security?

**Difficulty:** Intermediate | **Answer:** **AWS CloudTrail** records every API call and management event across your AWS account—capturing **who** made the call, **what** action was taken, **when**, from **which source IP**, and **what changed**—serving as the authoritative audit log for security, compliance, and incident response.

- **Key CloudTrail Concepts:**
  - **Event Types:**
    - **Management Events:** Control-plane actions (`CreateBucket`, `RunInstances`, `AttachRolePolicy`)—last 90 days visible in Event History by default.
    - **Data Events:** High-volume data-plane actions (`s3:GetObject`, `lambda:InvokeFunction`, DynamoDB item calls)—opt-in per resource.
    - **Insights Events:** Automatically detects unusual bursts of API write volume or error rates.
  - **Production Best Practices:**
    - Create an **Organization Trail** covering all Regions and all member accounts.
    - Deliver logs to a locked-down central **Security Archive S3 Bucket** with **Log File Validation** (SHA-256 integrity hashes) and **S3 Object Lock** enabled.
    - Forward CloudTrail logs to CloudWatch Logs or Security Lake/SIEM for real-time alerts on root logins, IAM policy changes, or security group openings (`0.0.0.0/0`).

---

### Q15. How does AWS Systems Manager (SSM Session Manager & Parameter Store) work?

**Difficulty:** Intermediate | **Answer:** **AWS Systems Manager (SSM)** is a unified operations hub that lets teams securely shell into EC2 instances without SSH/bastion hosts (**Session Manager**), store hierarchical configs/secrets (**Parameter Store**), and automate OS patching (**Patch Manager**).

- **Two Most-Used SSM Capabilities:**
  1. **SSM Session Manager:**
     - Uses the lightweight **SSM Agent** (pre-installed on Amazon Linux/Ubuntu AMIs) to open an **outbound TLS (`443`)** connection to the SSM service.
     - Eliminates inbound port `22`, SSH key distribution, and bastion hosts—even for instances in completely isolated private subnets (via SSM VPC Endpoints).
     - Enforces access through **IAM** and logs every shell session or command directly to CloudTrail and S3/CloudWatch.
  2. **SSM Parameter Store:**
     - Stores plain strings or KMS-encrypted `SecureString` parameters in hierarchical paths (e.g., `/prod/checkout/db_url`). Free for standard tier parameters (use **AWS Secrets Manager** when you need automated RDS credential rotation).

```bash
# Start a zero-SSH interactive shell session using IAM credentials
aws ssm start-session --target i-0abc12345def67890
```

---

### Q16. How do AWS Backup and disaster recovery strategies work?

**Difficulty:** Intermediate | **Answer:** **AWS Backup** provides a centralized, policy-driven backup vault across EBS, RDS, DynamoDB, EFS, and EC2 with cross-region/cross-account immutable copies, supporting four classic AWS Disaster Recovery (DR) architectures ordered by **RTO/RPO vs. cost**.

- **Four AWS Disaster Recovery Strategies:**

| Strategy | Description | Typical RPO / RTO | Relative Cost |
| :--- | :--- | :--- | :--- |
| **1. Backup & Restore** | Periodic backups/snapshots via AWS Backup to another Region | Hours | Lowest (`$`) |
| **2. Pilot Light** | Core database replicated live (RDS Cross-Region Replica); compute stays off until DR | 10s of minutes | Low (`$$`) |
| **3. Warm Standby** | Scaled-down copy of full stack runs continuously in DR Region; scales up on failover | Minutes | Moderate (`$$$`) |
| **4. Multi-Site Active-Active** | Full production traffic served simultaneously from 2+ Regions via Route 53 | Near-Zero / Seconds | Highest (`$$$$`) |

- **AWS Elastic Disaster Recovery (AWS DRS):** Continuously replicates block-level changes from on-premises or cross-region EC2 servers into low-cost staging EBS volumes for rapid sub-minute DR cutover.

---

### Q17. Describe real-world AWS production architecture projects (3-tier VPC, ALB + ASG + RDS, ECS/EKS).

**Difficulty:** Advanced | **Answer:** Real-world AWS production workloads follow the **AWS Well-Architected Framework**: a **multi-AZ 3-tier VPC** isolating public ingress, private application compute (**ALB + ASG** or **ECS/EKS**), and isolated **Multi-AZ RDS** databases, secured with zero-SSH access, KMS encryption, and automated IaC pipelines.

- **Project Pattern 1 — Classic 3-Tier Web Stack (ALB + ASG + Multi-AZ RDS):**
  1. **Edge & DNS:** **Route 53** → **CloudFront** (CDN + **AWS WAF**) → **ALB** in Public Subnets across 3 AZs (ACM TLS termination).
  2. **Application Tier (Private Subnets):** EC2 **Auto Scaling Group** running behind the ALB with an **IAM Instance Profile**, pulling secrets from **Secrets Manager**, accessed only via **SSM Session Manager**, and reaching S3 via a **Gateway VPC Endpoint**.
  3. **Data Tier (Isolated Subnets):** **Amazon RDS (Multi-AZ)** + **ElastiCache for Redis** accepting connections *only* from the App Tier Security Group.
- **Project Pattern 2 — Cloud-Native Container Platform (EKS / ECS Fargate):**
  1. **Compute:** **Amazon EKS** (Managed Node Groups / **Karpenter**) or **ECS Fargate** running stateless microservices across 3 AZs in private subnets.
  2. **Ingress & Identity:** **AWS Load Balancer Controller** provisions ALBs automatically from Kubernetes Ingress/Gateway resources; Pods use **EKS Pod Identity / IRSA** for least-privilege AWS API access without static keys.
  3. **Observability & GitOps:** Prometheus/CloudWatch Container Insights + Fluent Bit logs + ArgoCD/Terraform CI/CD.

```text
Users ──► Route 53 ──► CloudFront + AWS WAF ──► S3 (Static Assets)
                              │
                              ▼
┌─────────────────── Production VPC (10.0.0.0/16, 3 AZs) ───────────────────┐
│ [ Public Subnets   ]   ALB (ACM TLS)  |  NAT Gateways (1 per AZ)          │
│                              │                                            │
│ [ Private Subnets  ]   ASG / EKS Pods (Karpenter / Fargate)               │
│                              │        └─► Gateway Endpoint ──► S3 / ECR   │
│ [ Isolated Subnets ]   RDS Multi-AZ (Primary + Sync Standby) + Redis      │
└───────────────────────────────────────────────────────────────────────────┘
```
