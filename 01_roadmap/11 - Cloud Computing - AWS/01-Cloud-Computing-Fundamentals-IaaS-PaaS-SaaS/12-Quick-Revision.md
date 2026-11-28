# 12 - Quick Revision Cheat Sheet: Cloud Fundamentals, Account Setup & Economics

> **Purpose:** High-density last-minute exam & interview revision sheet covering NIST fundamentals, Service/Deployment Models, Shared Responsibility, FinOps, Day-0 Account Hardening, and AWS CLI/SDK interfaces.

---

## ⚡ 1. Core Cloud Computing & Economics Summary

| Concept | High-Speed Exam & Interview Summary |
| :--- | :--- |
| **Cloud Computing** | On-demand delivery of IT resources over the internet with metered, pay-as-you-go pricing. |
| **5 NIST Characteristics** | **1.** On-Demand Self-Service · **2.** Broad Network Access · **3.** Resource Pooling · **4.** Rapid Elasticity · **5.** Measured Service. |
| **IaaS vs PaaS vs SaaS** | **IaaS:** Raw virtual infra (EC2, EBS, VPC) · **PaaS:** Managed runtime/DB (RDS, Elastic Beanstalk) · **SaaS:** Finished app (M365, QuickSight). |
| **Deployment Models** | **Public:** Shared hyperscale cloud · **Private:** Single-tenant datacenter · **Hybrid:** On-prem + Cloud connected (VPN/DX/Outposts) · **Multi-Cloud:** AWS + Azure/GCP. |
| **Shared Responsibility** | **AWS = Security OF the Cloud** (physical, network, hypervisor) · **Customer = Security IN the Cloud** (data, IAM, guest OS, firewall, encryption). |
| **CapEx vs OpEx** | **CapEx:** Upfront physical asset purchase (depreciated) · **OpEx:** Variable monthly pay-as-you-go operational expense. |
| **6 Well-Architected Pillars** | Operational Excellence · Security · Reliability · Performance Efficiency · Cost Optimization · Sustainability. |
| **FinOps Lifecycle** | **Inform** (Tagging, CUR, Budgets) → **Optimize** (Right-sizing, Savings Plans, Spot) → **Operate** (Automation & Governance). |
| **AWS Graviton (ARM64)** | Custom AWS silicon delivering up to **40% better price-performance** & lower power draw vs x86 Intel/AMD. |

---

## 🔐 2. Day-0 AWS Account Foundation Checklist

```text
[✓] Enable MFA (Hardware FIDO2 or Authenticator App) on the Root User
[✓] Verify ZERO Access Keys exist on the Root User & stop using Root daily
[✓] Activate "IAM User and Role Access to Billing Information"
[✓] Enable Free Tier Alerts + CloudWatch Billing Alerts (in us-east-1!)
[✓] Create a Zero-Spend Budget ($0.01) + Monthly Cap AWS Budget
[✓] Configure IAM Identity Center (AWS SSO) or MFA-enforced Admin Identity
[✓] Set Account Alias + Alternate Contacts (Billing / Security / Operations)
```

---

## 💻 3. AWS Interfaces & Credential Precedence

| Topic | Key Facts to Remember |
| :--- | :--- |
| **AWS CloudShell** | Browser Linux terminal in Console, pre-authenticated with active session, **1 GB persistent `$HOME` per region**, free to use. |
| **AWS CLI v2 Best Practice** | Prefer `aws configure sso` + `aws sso login` (short-lived tokens) over static `AKIA` keys in `~/.aws/credentials`. |
| **Credential Precedence** | CLI Flags → Env Vars (`AWS_ACCESS_KEY_ID`) → `~/.aws/credentials` → SSO Cache → `~/.aws/config` → ECS/EKS Role → EC2 IMDSv2. |
| **Billing Alarms Region** | Always created in **`us-east-1`** — never available in other regions. |
| **Clock Drift Error** | `RequestTimeTooSkewed` = local clock drifted **> 5 minutes** from NTP (SigV4 signature rejected). |
| **IaC Tool Selection** | **Terraform:** Multi-cloud standard · **CloudFormation:** Native AWS Stacks (no state file) · **AWS CDK:** Infra in TypeScript/Python. |

---

## 🚦 4. Instant Pricing & Cost Optimization Triggers

- **Steady-state 1–3 year workloads (flexible across EC2/Fargate/Lambda):** **Compute Savings Plans** (up to 66% off).
- **Predictable DB/Cache/specific EC2 family:** **Reserved Instances** or **EC2 Instance Savings Plans** (up to 72% off).
- **Stateless, fault-tolerant batch/CI/rendering workloads:** **Spot Instances** (up to 90% off, 2-min interruption warning).
- **Avoid #1 Hidden VPC Bill:** Deploy **free S3 & DynamoDB Gateway Endpoints** so private subnets don't route traffic through paid NAT Gateways (`$0.045/GB`).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (02-AWS-Global-Infrastructure-Regions-AZs) →](../02-AWS-Global-Infrastructure-Regions-AZs/01-AWS-Global-Infrastructure-Overview.md) |
