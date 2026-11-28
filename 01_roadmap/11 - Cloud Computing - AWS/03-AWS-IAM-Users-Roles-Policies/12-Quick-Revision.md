# 12 - Quick Revision Cheat Sheet: AWS IAM & Identity Security

> **Purpose:** High-density exam & interview summary covering IAM Entities, Policy Evaluation, Guardrails, STS Prefixes, Condition Keys, and Identity Center (SSO).

---

## ⚡ 1. Core IAM Entities & Limits

| Entity / Concept | Key Rules & Exam Facts |
| :--- | :--- |
| **IAM Scope** | **Global service** (no region selection); eventually consistent (~5–15 sec propagation). Free to use. |
| **IAM Root User** | Full unrestricted access; **never use daily**, **enable MFA**, **zero Access Keys**, cannot be deleted, unaffected by IAM policies (only SCPs if member account). |
| **IAM Users** | Persistent identities with password / max **2 active Access Keys** (`AKIA...`); max 5,000/account. Prefer **IAM Identity Center** for humans instead! |
| **IAM Groups** | Collections of IAM Users ONLY (**cannot nest groups**; **cannot be a `Principal`** in resource policies; max 10 groups per user). |
| **IAM Roles** | Temporary STS credentials (`ASIA...`, 15 min – 12 hrs; **1 hr max when role-chaining**). Requires **Trust Policy** (who) + **Permissions Policy** (what). |
| **IAM Identity Center** | Modern multi-account SSO; integrates Okta/Entra ID (**SAML 2.0 + SCIM**); uses **Permission Sets** + **Account Assignments** + `aws configure sso`. |

---

## 🚦 2. Evaluation Order & Guardrail Intersection

```text
Rule #1: Explicit DENY (anywhere)  >  Explicit ALLOW  >  Implicit DENY (Default)

Effective Permissions = Identity Policy ∩ Permissions Boundary ∩ SCP ∩ Session Policy − Explicit Deny
```

| Scenario | Required Allow(s) |
| :--- | :--- |
| **Same-Account S3 / SQS / SNS** | Identity Policy **OR** Resource Policy (no Explicit Deny) |
| **Same-Account KMS Key** | KMS Key Policy MUST trust Account Root **AND** IAM Policy (or direct Key Policy grant) |
| **Cross-Account Direct Access** | Caller Identity Policy **AND** Target Resource Policy |
| **Cross-Account via `AssumeRole`** | Caller Identity (`sts:AssumeRole`) **AND** Target Role Trust Policy |
| **SCP / Permissions Boundary** | **Ceiling ONLY** — never grants permissions on its own! |

---

## 🔑 3. Must-Know Condition Keys, Prefixes & API Calls

| Item | Meaning / Exam Trigger |
| :--- | :--- |
| **`AKIA...` vs `ASIA...`** | `AKIA` = permanent static User Access Key · `ASIA` = temporary STS Role/SSO credential. |
| **`sts:AssumeRole`** | Assume an IAM Role for temporary credentials. |
| **`sts:AssumeRoleWithWebIdentity`** | OIDC Federation (GitHub Actions, Google, Cognito, EKS IRSA). |
| **`sts:DecodeAuthorizationMessage`** | Decrypts encoded EC2/IAM authorization error blobs. |
| **`iam:PassRole`** | Required to attach an IAM Role to EC2, Lambda, ECS, or CloudFormation (constrain with `iam:PassedToService`). |
| **`sts:ExternalId`** | Prevents **Confused Deputy** attack in cross-account third-party SaaS role trust policies. |
| **`aws:SourceAccount` / `aws:SourceArn`** | Prevents cross-service Confused Deputy attacks from AWS services (S3, CloudTrail, EventBridge). |
| **`aws:SecureTransport`** | Enforce HTTPS/TLS only (`Deny` when `"false"`). |
| **`aws:PrincipalOrgID`** | Share resources cleanly with every account in your AWS Organization (`o-xxxx`). |
| **`aws:PrincipalTag` = `aws:ResourceTag`** | **ABAC** — dynamic zero-maintenance tag-based authorization. |
| **IAM Access Analyzer** | Detects unintended external/public access on S3/KMS/Roles/SQS AND generates least-privilege policies from CloudTrail logs. |
| **IAM Credential Report / Access Advisor** | Audit unused passwords/keys (CSV) & last-accessed services (400-day window). |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (04-AWS-VPC-Subnets-Routing-Gateways) →](../04-AWS-VPC-Subnets-Routing-Gateways/01-VPC-Architecture-CIDR-Blocks-and-Subnetting.md) |
