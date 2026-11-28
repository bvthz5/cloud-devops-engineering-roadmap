# 09 - Cloud Fundamentals & AWS Architecture: Real-Time Interview Q&A

> **Level:** Beginner → Advanced | **Focus:** Shared Responsibility Model, Cloud Economics, IaaS vs. PaaS vs. SaaS trade-offs, AWS Account Foundation, Well-Architected Framework, and FinOps cost governance.

---

### 🟢 Q1. What is the AWS Shared Responsibility Model, and how does it shift across EC2, RDS, and S3?
**Answer:** The Shared Responsibility Model defines clear security boundaries: **AWS is responsible for "Security OF the Cloud"** (physical datacenters, hardware racks, hypervisor, and global network backbone), while **the customer is responsible for "Security IN the Cloud"** (customer data, IAM policies, encryption configuration, and network firewall rules).
- **Amazon EC2 (Infrastructure / IaaS):** Customer patches the guest OS (Linux/Windows), configures Security Groups, manages SSH keys/SSM, and encrypts EBS volumes.
- **Amazon RDS (Container / PaaS):** AWS patches the underlying OS and database engine minor versions; customer still manages DB users, SSL enforcement, Security Groups, backup retention, and schema security.
- **Amazon S3 (Abstracted / Managed Service):** AWS manages all OS, storage servers, and redundancy; customer manages Bucket Policies, Block Public Access, KMS encryption keys, and object classification.

---

### 🟡 Q2. When is on-premises infrastructure cheaper than cloud computing?
**Answer:** On-premises can yield a lower Total Cost of Ownership (TCO) when workloads are **steady-state, predictable, running 24/7 at high utilization (>75%) for 3–5+ years**, have massive continuous **data egress bandwidth**, and the organization already owns depreciated datacenter space and skilled hardware teams. Cloud becomes disproportionately expensive if teams do a "lift-and-shift" without right-sizing, leave dev/test instances running overnight, or ignore Savings Plans and data transfer charges.

---

### 🟡 Q3. What is the difference between IaaS, PaaS, and SaaS? Give concrete AWS examples.
**Answer:**
- **IaaS (Infrastructure as a Service):** Renting raw virtualized compute, block storage, and virtual networking (**Amazon EC2, EBS, VPC**). Maximum OS/kernel control, highest operational overhead.
- **PaaS (Platform as a Service):** Managed runtime and database platforms (**AWS Elastic Beanstalk, Amazon RDS, AWS App Runner**). AWS handles OS patching, provisioning, and HA failover; you focus on application code and schema.
- **SaaS (Software as a Service):** Complete end-user software delivered over HTTPS (**Amazon WorkMail, Amazon QuickSight, Salesforce, Microsoft 365**). Zero infrastructure or code management.

---

### 🔴 Q4. How does AWS Graviton reduce compute costs, and what are the migration caveats?
**Answer:** AWS Graviton processors (Graviton3 / Graviton4) are custom 64-bit ARM64 CPUs engineered by AWS (Annapurna Labs). Because ARM architectures omit legacy x86 instruction bloat, they deliver significantly higher performance-per-watt, enabling AWS to offer up to **40% better price-performance** across EC2 (`m7g`, `c7g`, `r8g`), RDS, ElastiCache, Lambda, and Fargate.
- **Caveats:** Interpreted/managed languages (Python, Node.js, Java, Go, .NET) migrate seamlessly, whereas C/C++ native binaries, x86-only Docker images (must rebuild multi-arch images with `docker buildx`), and proprietary x86 vendor software require recompilation or cannot run on ARM64.

---

### 🟢 Q5. What are the mandatory Day-0 security and cost controls you apply immediately after creating a new AWS account?
**Answer:**
1. **Lock down the Root User:** Enable MFA (FIDO2 hardware key or TOTP), verify **zero** root access keys exist, and stop using Root for daily work.
2. **Cost Guardrails:** Activate IAM Billing Access, enable Free Tier alerts, configure a Zero-Spend + Monthly **AWS Budget**, and enable **AWS Cost Anomaly Detection**.
3. **Human Identity:** Enable **AWS IAM Identity Center (SSO)** with Permission Sets instead of creating IAM Users with static long-lived `AKIA` keys.
4. **Audit & Governance:** Enable a multi-region **AWS CloudTrail** trail logging to a protected S3 bucket and configure Security/Billing/Operations alternate contacts.

---

### 🟡 Q6. Explain the AWS CLI / SDK credential precedence chain. How can it cause a production incident?
**Answer:** AWS SDKs and CLI v2 check credentials in order: (1) CLI flags, (2) Environment variables (`AWS_ACCESS_KEY_ID`, etc.), (3) `~/.aws/credentials`, (4) IAM Identity Center SSO cache, (5) `~/.aws/config`, (6) Container Role (ECS/EKS IRSA), (7) EC2 Instance Metadata (IMDSv2).
- **Production Incident Scenario:** A developer tests locally using `export AWS_ACCESS_KEY_ID=...` (pointing to Production) or hardcodes env vars inside a container image. Even when running `terraform apply` with `--profile staging` or deploying to a staging EC2 instance with a restricted IAM Role, the higher-priority environment variables silently hijack authentication and execute destructive changes against Production.

---

### 🟡 Q7. What are the 6 Pillars of the AWS Well-Architected Framework?
**Answer:**
1. **Operational Excellence:** Run and monitor systems via IaC, small reversible changes, game days, and runbooks.
2. **Security:** Least privilege, traceability (CloudTrail), defense-in-depth, encryption in transit & at rest.
3. **Reliability:** Automatic recovery from failure, Multi-AZ design, horizontal scaling, tested DR backups.
4. **Performance Efficiency:** Right-sizing compute (Graviton, serverless), caching, selecting purpose-built databases.
5. **Cost Optimization:** Cloud Financial Management (FinOps), Savings Plans/Spot, lifecycle policies, shutting down idle environments.
6. **Sustainability:** Minimizing energy/carbon footprint via high server utilization, managed serverless services, and ARM64 Graviton chips.

---

### 🔴 Q8. Why does AWS recommend Multi-Account architecture (AWS Organizations) instead of putting Dev, Staging, and Prod in one AWS Account using VPCs?
**Answer:** An AWS Account is the **strongest blast-radius, security, billing, and API-quota isolation boundary** in AWS:
- **Blast Radius:** A misconfigured IAM wildcard policy or runaway script in Dev cannot delete Production databases if they live in separate accounts.
- **API Rate Limits & Service Quotas:** Quotas (like Lambda concurrency, VPC limits, and API throttling) are enforced per-account; a load test in Staging can throttle Production if they share an account.
- **Billing & Compliance:** Consolidated Billing provides clean per-account chargebacks, and PCI-DSS/HIPAA audits only need to inspect the isolated Production account.

---

### 🔴 Q9. Compare Terraform, AWS CloudFormation, and AWS CDK. When would you choose each?
**Answer:**
- **Terraform (OpenTofu):** Best for **multi-cloud or hybrid organizations** (AWS + Kubernetes + Cloudflare + Datadog) needing a single unified state workflow, mature module ecosystem, and fast preview diffs (`terraform plan`).
- **AWS CloudFormation:** Best for **100% AWS-native shops** wanting zero external state management, native drift detection, StackSets across AWS Organizations, and zero third-party vendor dependencies.
- **AWS CDK:** Best for **application engineering teams** who prefer writing infrastructure in TypeScript/Python with full IDE autocomplete, loops, unit tests, and high-level L2/L3 constructs that synthesize into CloudFormation templates.

---

### 🔴 Q10. What is FinOps, and how do you eliminate the top 3 hidden AWS bill shocks?
**Answer:** **FinOps** (Cloud Financial Management) is an operational framework uniting Engineering, Finance, and Product across three continuous phases: **Inform** (cost allocation tags, CUR, Budgets) → **Optimize** (right-sizing, Compute Savings Plans, Spot, S3 Intelligent-Tiering) → **Operate** (automated idle shutdown, governance policies).
- **Top 3 Hidden AWS Cost Traps:**
  1. **NAT Gateway Data Processing (`$0.045/GB`) + Cross-AZ Data Transfer (`$0.02/GB` round-trip):** Fixed by adding **S3/DynamoDB Gateway Endpoints (free)** and keeping noisy traffic AZ-local.
  2. **Unattached EBS Volumes & Forgotten Snapshots:** Deleting an EC2 instance leaves non-root EBS volumes and AMIs/snapshots billing monthly forever.
  3. **CloudWatch Logs Ingestion (`$0.50/GB`) & Never-Expiring Retention:** Setting explicit retention policies (e.g., 14 or 30 days) and archiving long-term logs to S3 Glacier saves 70–90%.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
