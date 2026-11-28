# 11 - Multiple Choice Practice Questions: AWS IAM

> **Exam Alignment:** AWS Certified Solutions Architect – Associate (SAA-C03) & AWS Certified Security – Specialty (SCS-C02).

---

### Q1. Which rule in AWS IAM policy evaluation ALWAYS takes precedence over all other rules?
- [ ] A) Explicit Allow in an Identity-Based Policy
- [x] B) Explicit Deny in any applicable policy
- [ ] C) Implicit Allow from an IAM Group
- [ ] D) Resource-Based Policy Allow
> **Explanation:** An **Explicit Deny** anywhere in the evaluation chain (SCP, Permissions Boundary, Session Policy, Resource Policy, or Identity Policy) immediately overrides every Explicit Allow.

---

### Q2. A developer's IAM Role in Account A needs to read objects directly from an S3 bucket in Account B (without assuming a role in Account B). Which policies MUST explicitly allow `s3:GetObject`?
- [ ] A) Only the S3 Bucket Policy in Account B
- [ ] B) Only the IAM Role Identity Policy in Account A
- [x] C) BOTH the IAM Role Identity Policy in Account A AND the S3 Bucket Policy in Account B
- [ ] D) An AWS Organizations Service Control Policy only
> **Explanation:** For **cross-account** direct resource access, BOTH the caller's Identity-Based Policy (Account A) AND the target's Resource-Based Policy (Account B) must explicitly Allow the request.

---

### Q3. An enterprise wants to delegate IAM Role creation to product developers for their Lambda functions, while guaranteeing developers can NEVER create a role with `iam:*` or `AdministratorAccess` privileges. What is the AWS-recommended mechanism?
- [ ] A) Create a separate AWS Region for developers
- [x] B) Require a mandatory **IAM Permissions Boundary** on all roles created by developers via `iam:PermissionsBoundary` condition
- [ ] C) Attach an Inline Policy to the AWS Root User
- [ ] D) Use IAM Groups nested inside an Admin Group
> **Explanation:** Permissions Boundaries define the maximum permission ceiling for an IAM role or user. Requiring developers to attach a pre-approved boundary whenever calling `iam:CreateRole` prevents privilege escalation.

---

### Q4. Which condition key MUST be added to an IAM Role Trust Policy when granting a third-party SaaS vendor cross-account access to prevent the "Confused Deputy" attack?
- [ ] A) `aws:SourceIp`
- [ ] B) `aws:MultiFactorAuthPresent`
- [x] C) `sts:ExternalId`
- [ ] D) `aws:PrincipalOrgID`
> **Explanation:** Requiring a unique vendor-supplied `sts:ExternalId` prevents another malicious customer of the same SaaS vendor from tricking the vendor into assuming your IAM Role.

---

### Q5. An EC2 application requires read-only access to an Amazon DynamoDB table. What is the MOST secure way to provide AWS credentials to the application?
- [ ] A) Embed an IAM User's `AKIA` Access Key inside an environment variable in `/etc/profile`
- [ ] B) Store credentials in a plaintext `.env` file on the EBS volume
- [x] C) Attach an IAM Role (Instance Profile) with least-privilege DynamoDB permissions to the EC2 instance and enforce IMDSv2
- [ ] D) Use AWS Root User credentials rotated every 90 days
> **Explanation:** Attaching an IAM Role via an Instance Profile automatically supplies and rotates temporary `ASIA` STS credentials via IMDSv2 with zero hardcoded secrets.

---

### Q6. Which credential prefix indicates a **temporary AWS STS session credential** rather than a long-term IAM User Access Key?
- [ ] A) `AKIA`
- [x] B) `ASIA`
- [ ] C) `AIDA`
- [ ] D) `AROA`
> **Explanation:** `ASIA` denotes temporary STS credentials (from Roles, SSO, OIDC), always accompanied by a session token. `AKIA` denotes long-term static IAM User Access Keys.

---

### Q7. A security architect wants to grant human engineers centralized Single Sign-On (SSO) browser and CLI v2 access across 80 AWS accounts integrated with Okta, with automatic user de-provisioning when employees leave. Which AWS service should they deploy?
- [ ] A) Amazon Cognito User Pools
- [ ] B) Individual IAM Users synced by a custom Lambda script
- [x] C) AWS IAM Identity Center with SAML 2.0 + SCIM automatic provisioning
- [ ] D) AWS Directory Service Simple AD
> **Explanation:** AWS IAM Identity Center integrates natively with Okta/Entra ID via SAML 2.0 for authentication and SCIM for automated user/group lifecycle de-provisioning across AWS Organizations.

---

### Q8. Which statement about AWS IAM Groups is TRUE?
- [ ] A) IAM Groups can be nested up to 5 levels deep
- [ ] B) IAM Groups can be referenced directly in the `Principal` element of an S3 Bucket Policy
- [x] C) An IAM User can belong to up to 10 IAM Groups, and IAM Groups cannot contain other IAM Groups
- [ ] D) IAM Groups generate their own temporary STS credentials
> **Explanation:** IAM Groups cannot be nested, cannot be specified as a `Principal` in a Resource Policy, and a single IAM User can belong to up to 10 groups.

---

### Q9. A DevOps engineer configures a GitHub Actions CI/CD workflow to deploy Terraform infrastructure into AWS without storing ANY long-lived AWS keys in GitHub Secrets. Which AWS IAM feature enables this?
- [ ] A) IAM Access Advisor
- [x] B) IAM OpenID Connect (OIDC) Identity Provider with `sts:AssumeRoleWithWebIdentity`
- [ ] C) IAM Credential Reports
- [ ] D) AWS Organizations Resource Control Policies
> **Explanation:** Configuring GitHub's OIDC issuer (`token.actions.githubusercontent.com`) as an IAM OIDC Provider allows runners to exchange short-lived signed JWTs for temporary AWS STS credentials scoped to specific repos/branches.

---

### Q10. An IAM Role has `s3:ListBucket` and `s3:GetObject` allowed on `"Resource": "arn:aws:s3:::finance-reports/*"`. Why does `aws s3 ls s3://finance-reports/` still return `AccessDenied`?
- [ ] A) `s3:ListBucket` requires KMS permissions
- [ ] B) Wildcards are forbidden in S3 policies
- [x] C) `s3:ListBucket` is a bucket-level action and requires `"Resource": "arn:aws:s3:::finance-reports"` (without `/*`)
- [ ] D) The bucket has versioning enabled
> **Explanation:** S3 separates bucket-level actions (`s3:ListBucket`, targeting `arn:aws:s3:::bucket-name`) from object-level actions (`s3:GetObject`, `s3:PutObject`, targeting `arn:aws:s3:::bucket-name/*`).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
