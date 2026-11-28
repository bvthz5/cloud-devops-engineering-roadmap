# 09 - AWS IAM: Real-Time Interview Q&A

> **Level:** Beginner → Advanced | **Focus:** Policy Evaluation, IAM Roles vs. Users, Same-Account vs. Cross-Account Resource Policies, Permissions Boundaries vs. SCPs, Confused Deputy (`ExternalId`), `iam:PassRole`, OIDC Federation, and Compromise Response.

---

### 🟢 Q1. What happens if an IAM Identity Policy explicitly Allows an action, while an AWS Organizations SCP explicitly Denies it?
**Answer:** The request is **DENIED**. Under AWS's policy evaluation engine, **Explicit Deny at ANY layer** (SCP, Resource Policy, Permissions Boundary, Session Policy, VPC Endpoint Policy, or Identity Policy) immediately overrides every Explicit Allow. Furthermore, even without an Explicit Deny, an SCP that simply *omits* an Allow for that action results in an **Implicit Deny**.

---

### 🟢 Q2. Why should applications running on Amazon EC2, ECS, or Lambda NEVER use IAM User Access Keys?
**Answer:** IAM User Access Keys (`AKIA...`) are **static, long-lived secrets** that are frequently leaked into Git repos, container images, or logs. Instead, attach an **IAM Role** (Instance Profile for EC2, Task Role for ECS, Execution Role for Lambda, IRSA/Pod Identity for EKS). AWS automatically injects and rotates short-lived STS tokens (`ASIA...`) through **IMDSv2** or the container metadata endpoint—eliminating hardcoded secrets completely.

---

### 🟡 Q3. Explain the difference between an IAM Role's Trust Policy and Permissions Policy.
**Answer:**
- **Trust Policy (Resource-Based Policy on the Role):** Defines **WHO** is allowed to assume the role (`sts:AssumeRole`, `sts:AssumeRoleWithWebIdentity`, or `sts:AssumeRoleWithSAML`)—for example, `ec2.amazonaws.com`, another AWS Account, or a GitHub Actions OIDC provider.
- **Permissions Policy (Identity-Based Policy on the Role):** Defines **WHAT** AWS APIs the caller can invoke *after* successfully assuming the role (e.g., reading a DynamoDB table or writing to S3).

---

### 🟡 Q4. How does AWS evaluate Same-Account vs. Cross-Account access when a Resource-Based Policy is involved?
**Answer:**
- **Same-Account:** Access is granted if **EITHER** the caller's Identity Policy **OR** the target's Resource-Based Policy (e.g., S3 Bucket Policy, SQS Policy) has an Explicit Allow (and no Explicit Deny/SCP block). *(Note: AWS KMS is a strict exception where the KMS Key Policy must explicitly trust the Account Root before IAM Identity policies apply.)*
- **Cross-Account:** Direct resource access (without assuming a role) requires **BOTH** the caller's Identity Policy in Account A **AND** the target's Resource-Based Policy in Account B to explicitly Allow the action.

---

### 🟡 Q5. Compare AWS Organizations SCPs vs. IAM Permissions Boundaries.
**Answer:** Both act strictly as **maximum permission ceilings** (neither grants permissions by itself), but operate at different scopes:
- **Service Control Policy (SCP):** Applied at the **AWS Organizations Root, OU, or Member Account** level. Restricts ALL IAM users and roles in the account (even the Account Root user!), though it does NOT affect the Organizations Management Account or AWS Service-Linked Roles.
- **Permissions Boundary:** Applied directly to an **individual IAM User or IAM Role** inside an account. Used to safely delegate role creation to developers (preventing privilege escalation while allowing them to create app roles).

---

### 🔴 Q6. What is the "Confused Deputy" problem in AWS IAM, and how do you prevent it?
**Answer:** The Confused Deputy problem occurs when a cross-account third-party SaaS provider (or AWS service) with broader trust permissions is tricked by a malicious tenant into accessing **another customer's** AWS account or resources.
- **Cross-Account Third-Party SaaS Defense:** Require a unique, vendor-generated **`sts:ExternalId`** condition in your IAM Role Trust Policy.
- **Cross-Service AWS Defense (e.g., S3/CloudTrail/EventBridge):** Restrict the service principal's Resource/Trust policy using **`aws:SourceAccount`** and **`aws:SourceArn`** condition keys.

---

### 🔴 Q7. What is `iam:PassRole` and why does AWS require it separately from `ec2:RunInstances` or `lambda:CreateFunction`?
**Answer:** `iam:PassRole` controls which existing IAM Roles a user is permitted to attach ("pass") to an AWS service (EC2, Lambda, ECS, CloudFormation). Without `iam:PassRole` checks, a developer who only has `ec2:RunInstances` could launch an EC2 server attached to an `AdministratorAccess` instance profile, SSH in, query IMDSv2 for admin credentials, and take over the entire AWS account. Always scope `iam:PassRole` to specific role ARNs and constrain `iam:PassedToService`.

---

### 🟡 Q8. What happens if a role assumes Role B from Role A ("Role Chaining")? What is the session duration limit?
**Answer:** When an already-assumed IAM Role (Role A) calls `sts:AssumeRole` to assume another IAM Role (Role B), AWS classifies it as **Role Chaining**. Regardless of whether Role B is configured for a 12-hour maximum session duration, AWS strictly caps chained STS sessions to a **maximum of 1 hour (3,600 seconds)**.

---

### 🔴 Q9. Compare RBAC vs. ABAC in AWS IAM. When should an enterprise adopt ABAC?
**Answer:**
- **RBAC (Role-Based Access Control):** Permissions are tied to job-function groups/roles (`BillingTeam`, `ProjectAlphaDevs`). Simple for small organizations, but requires editing IAM policies every time a new project or team is added.
- **ABAC (Attribute-Based Access Control):** Permissions are dynamically granted by matching **Principal Tags** (`aws:PrincipalTag/Project`) against **Resource Tags** (`aws:ResourceTag/Project`). Ideal for fast-growing enterprises with dozens of microservice teams because a single policy scales automatically as teams and resources grow—provided strict controls prevent users from tampering with their own or resource tags!

---

### 🔴 Q10. An engineer accidentally pushes a production IAM Access Key (`AKIA...`) to a public GitHub repository. Walk through your exact 5-minute Incident Response playbook.
**Answer:**
1. **Immediate Containment (< 1 min):** Do NOT just delete the Git commit (bots scrape public commits in < 10 seconds). Immediately **deactivate** (then delete) the compromised `AKIA` key (`aws iam update-access-key --status Inactive`) AND attach an inline **RevokeOldSessions** explicit Deny policy (`aws:TokenIssueTime < now`) if any STS tokens were spawned.
2. **Scope Blast Radius (CloudTrail):** Query CloudTrail for every API call made by that `accessKeyId` (especially `iam:CreateUser`, `iam:CreateAccessKey`, `ec2:RunInstances` for crypto-mining, `s3:GetObject`, `secretsmanager:GetSecretValue`).
3. **Eradicate Persistence:** Delete any unauthorized IAM users, backdoor roles, rogue EC2 instances, or modified security groups created by the attacker.
4. **Rotate Downstream Secrets:** Rotate any database passwords or API tokens that the compromised identity had permission to read.
5. **Prevent Recurrence:** Migrate the workflow to **IAM Identity Center / GitHub OIDC**, enable GitHub Secret Scanning Push Protection, and configure AWS GuardDuty + IAM Access Analyzer.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
