# 11 - Multiple Choice Practice Questions (Certification Exam Level)

> **Exam Alignment:** AWS Certified Cloud Practitioner (CLF-C02) & AWS Certified Solutions Architect – Associate (SAA-C03).

---

### 1. Under the AWS Shared Responsibility Model, which task is the sole responsibility of the customer when running an Amazon EC2 instance?
- [ ] A) Physical security of the datacenter hosting the server
- [ ] B) Patching the underlying hypervisor operating system
- [x] C) Installing security patches on the guest operating system
- [ ] D) Replacing defective hard drives in the host server rack
> **Explanation:** For EC2 (IaaS), AWS manages physical infrastructure and the Nitro hypervisor ("Security OF the Cloud"). The customer is 100% responsible for guest OS patching, application code, firewall rules, and data ("Security IN the Cloud").

---

### 2. Which cloud computing benefit allows an organization to automatically match resource supply with fluctuating demand in real time?
- [ ] A) High Availability
- [x] B) Rapid Elasticity
- [ ] C) Fault Tolerance
- [ ] D) Data Durability
> **Explanation:** Rapid Elasticity (NIST SP 800-145) allows compute and storage resources to dynamically scale outward during traffic spikes and contract back during quiet periods.

---

### 3. Which AWS pricing model provides the highest percentage discount (up to 90%) for stateless, fault-tolerant batch workloads?
- [ ] A) On-Demand Instances
- [ ] B) Standard Reserved Instances
- [x] C) Spot Instances
- [ ] D) Dedicated Hosts
> **Explanation:** Spot Instances use spare AWS EC2 capacity at up to 90% off On-Demand pricing, with the trade-off that AWS can reclaim capacity with a 2-minute interruption notice.

---

### 4. A developer configures `aws configure --profile staging`, but also has `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` exported in their shell environment pointing to Production. Which credentials will AWS CLI v2 use when running `aws s3 ls`?
- [ ] A) The `staging` profile from `~/.aws/credentials`
- [ ] B) The EC2 Instance Metadata IAM Role
- [x] C) The Production credentials exported in the shell environment variables
- [ ] D) AWS CLI will refuse to run and throw a duplicate credential error
> **Explanation:** In the AWS CLI/SDK credential precedence order, Environment Variables take strictly higher precedence than `~/.aws/credentials`, `~/.aws/config`, and Instance Metadata roles.

---

### 5. A newly hired engineer wants to create a CloudWatch Billing Alarm to alert when total monthly AWS charges exceed `$20`. Which AWS Region MUST they select in the CloudWatch console?
- [ ] A) The region where most of their EC2 instances are running
- [ ] B) Any region, because CloudWatch Billing metrics replicate globally
- [x] C) `us-east-1` (US East – N. Virginia)
- [ ] D) `eu-central-1` (Europe – Frankfurt)
> **Explanation:** AWS publishes global billing metric data exclusively to `us-east-1`. Billing alarms cannot see `TotalEstimatedCharge` metrics from any other region.

---

### 6. Which AWS tool provides a pre-authenticated, browser-based Linux shell with 1 GB of persistent storage per region and pre-installed AWS CLI v2?
- [ ] A) AWS Systems Manager Run Command
- [x] B) AWS CloudShell
- [ ] C) Amazon WorkSpaces
- [ ] D) AWS Elastic Beanstalk CLI
> **Explanation:** AWS CloudShell runs directly in the AWS Management Console, automatically inherits your logged-in IAM permissions, and includes 1 GB of free persistent `$HOME` storage per region.

---

### 7. A company is migrating from a legacy datacenter to AWS and wants to avoid heavy upfront server purchases while converting IT spending to variable monthly operating costs. Which cloud economic shift does this represent?
- [ ] A) OpEx to CapEx conversion
- [x] B) CapEx to OpEx conversion
- [ ] C) Dedicated Host consolidation
- [ ] D) Multi-cloud arbitrage
> **Explanation:** Cloud computing trades heavy upfront Capital Expenditure (CapEx) for pay-as-you-go Operating Expenditure (OpEx) tied to actual consumption.

---

### 8. Which AWS service model best describes Amazon RDS (Relational Database Service)?
- [ ] A) Infrastructure as a Service (IaaS)
- [x] B) Platform as a Service (PaaS)
- [ ] C) Software as a Service (SaaS)
- [ ] D) Function as a Service (FaaS)
> **Explanation:** Amazon RDS is a managed database platform (PaaS) where AWS handles hardware, OS patching, database engine installation, automated backups, and Multi-AZ failover, while customers manage schemas, queries, and database tuning.

---

### 9. Which pillar of the AWS Well-Architected Framework focuses on adopting ARM64 Graviton processors, maximizing compute utilization, and minimizing the environmental impact of cloud workloads?
- [ ] A) Operational Excellence
- [ ] B) Cost Optimization
- [x] C) Sustainability
- [ ] D) Reliability
> **Explanation:** The Sustainability Pillar (added as the 6th pillar) focuses on reducing energy consumption and carbon footprint through right-sizing, serverless architectures, and energy-efficient silicon such as AWS Graviton.

---

### 10. What is the AWS security best practice for the Root User immediately after creating a new AWS account?
- [ ] A) Create two Root Access Keys and store them in an encrypted S3 bucket for CI/CD pipelines
- [ ] B) Share the Root password only among Senior DevOps Engineers
- [x] C) Enable MFA on the Root user, ensure zero Root access keys exist, and use IAM Identity Center / IAM Admin roles for daily tasks
- [ ] D) Delete the Root user after creating an IAM Administrator user
> **Explanation:** You cannot delete the AWS Root user. Best practice is to secure Root with strong MFA, delete/never create Root access keys, lock away the Root credentials, and perform all routine administration through IAM Identity Center (SSO) or scoped IAM roles.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
