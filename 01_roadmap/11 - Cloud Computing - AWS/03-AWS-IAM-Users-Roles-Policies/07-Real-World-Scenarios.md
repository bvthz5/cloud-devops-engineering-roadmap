# 07 - Real-World Scenarios: Production AWS IAM Architectures

> **Focus:** Four battle-tested enterprise IAM patterns: Passwordless GitHub Actions OIDC CI/CD, Confused Deputy Prevention (`sts:ExternalId`), Delegated Admin with Permissions Boundaries, and Zero-Maintenance Multi-Tenant ABAC Isolation.

---

## 🚀 Scenario 1: Passwordless CI/CD Deployment via GitHub Actions OIDC (Zero Static Keys!)

### The Problem
A FinTech startup stores long-lived IAM User keys (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) inside GitHub Repository Secrets across 40 microservices. Security auditors flag this as a **Critical finding** because static keys never expire automatically and can be exfiltrated by any rogue pull request workflow.

### The Production Architecture (OpenID Connect Federation)
```text
┌───────────────────────────┐    1. Mint Signed OIDC JWT      ┌──────────────────────────┐
│  GitHub Actions Runner    │   (sub: repo:acme/api:ref:main) │  AWS IAM OIDC Provider   │
│  (Main Branch Pipeline)   ├────────────────────────────────►│  token.actions.github    │
└─────────────┬─────────────┘                                 └────────────┬─────────────┘
              │ 2. sts:AssumeRoleWithWebIdentity                           │ 3. Verify JWT
              │    (Returns 15-min ASIA temp creds)                        ▼   Signature & `sub`
              ▼                                               ┌──────────────────────────┐
┌───────────────────────────┐                                 │ AWS Target Prod Account  │
│ Deploy ECS / S3 / Lambda  │◄────────────────────────────────┤ IAM Role: GitHubProdRole │
└───────────────────────────┘                                 └──────────────────────────┘
```

### Exact IAM Role Trust Policy (Restricts Strictly to `main` Branch!)
> ⚠️ **Critical Security Rule:** Always scope `token.actions.githubusercontent.com:sub` to your exact org, repo, and branch/environment—never use `"*"` or ANY GitHub user on earth can assume your AWS role!

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::222222222222:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:acme-corp/payments-api:ref:refs/heads/main"
        }
      }
    }
  ]
}
```

### GitHub Actions Workflow Snippet (`.github/workflows/deploy.yml`)
```yaml
permissions:
  id-token: write   # Required to request GitHub's OIDC JWT
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Authenticate to AWS via OIDC (No Secrets!)
        uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::222222222222:role/GitHubProdDeployRole
          aws-region: us-east-1
          role-session-duration: 900
      - run: aws sts get-caller-identity
```

---

## 🛡️ Scenario 2: Third-Party SaaS Integration & Preventing the "Confused Deputy" Attack

### The Problem
You hire a third-party Cloud Cost & Security SaaS vendor (e.g., Datadog, Wiz, Lacework) operating in AWS Account `999999999999` to scan your Production Account `111111111111`. If your IAM Role Trust Policy only trusts `arn:aws:iam::999999999999:root`, a **malicious customer** of that same SaaS vendor can guess your Role ARN, register it in their SaaS dashboard, and trick the SaaS vendor ("the confused deputy") into scanning **your** account and displaying your sensitive data to the attacker!

### The Solution: Mandatory `sts:ExternalId` Condition
The SaaS vendor generates a cryptographically unique tenant ID (e.g., `ext-uuid-8f92a1b4`) and passes it in every `sts:AssumeRole` call. Your Role Trust Policy enforces it:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::999999999999:root"
      },
      "Action": "sts:AssumeRole",
      "Condition": {
        "StringEquals": {
          "sts:ExternalId": "ext-uuid-8f92a1b4-unique-per-customer"
        }
      }
    }
  ]
}
```
Because the attacker does not know your unique `ExternalId`, even if they guess your Account ID and Role Name, AWS STS rejects the cross-account `AssumeRole` call.

---

## 🔒 Scenario 3: Delegating IAM Role Creation Safely via Permissions Boundaries

### The Problem
Product engineering teams deploy 30 new Lambda functions and ECS tasks weekly and need to create their own IAM Execution Roles via Terraform without waiting 5 days for the Security team. However, granting raw `iam:CreateRole` and `iam:AttachRolePolicy` allows any developer to create an `AdministratorAccess` role and escalate privileges!

### The Solution: Enforce a Mandatory Permissions Boundary
1. Security creates a boundary policy `arn:aws:iam::111111111111:policy/DeveloperWorkloadBoundary` that permits `s3:*`, `dynamodb:*`, `sqs:*`, `logs:*`, and explicitly denies `iam:*`, `organizations:*`, and `cloudtrail:*`.
2. Developers are granted `iam:CreateRole` **ONLY** if they attach that exact boundary, and are denied from deleting or modifying the boundary itself:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowRoleCreationOnlyWithBoundary",
      "Effect": "Allow",
      "Action": ["iam:CreateRole", "iam:AttachRolePolicy", "iam:PutRolePolicy"],
      "Resource": "arn:aws:iam::111111111111:role/app-*",
      "Condition": {
        "StringEquals": {
          "iam:PermissionsBoundary": "arn:aws:iam::111111111111:policy/DeveloperWorkloadBoundary"
        }
      }
    },
    {
      "Sid": "DenyTamperingWithBoundary",
      "Effect": "Deny",
      "Action": ["iam:DeleteRolePermissionsBoundary", "iam:PutRolePermissionsBoundary"],
      "Resource": "*",
      "Condition": {
        "StringNotEquals": {
          "iam:PermissionsBoundary": "arn:aws:iam::111111111111:policy/DeveloperWorkloadBoundary"
        }
      }
    }
  ]
}
```

---

## 🏷️ Scenario 4: Scaling to 50 Microservice Teams with Zero Policy Edits (ABAC)

### The Problem
Every time a new project launches, security engineers previously had to write 4 new RBAC IAM policies (Secrets Manager, S3, EC2, DynamoDB)—creating hundreds of fragile policies hitting IAM quota limits.

### The Solution: Attribute-Based Access Control (ABAC)
1. Pass each engineer's corporate Okta/Entra ID attribute (`Department`, `Project`) as **Principal Tags** via AWS IAM Identity Center.
2. Enforce resource tagging on creation (`aws:RequestTag/Project = ${aws:PrincipalTag/Project}`).
3. Deploy **ONE single IAM policy** across all 50 teams that dynamically matches `aws:ResourceTag/Project` against `${aws:PrincipalTag/Project}`—when Project #51 spins up, zero IAM policies need to be modified!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - AWS IAM Identity Center Single Sign On SSO](./06-AWS-IAM-Identity-Center-Single-Sign-On-SSO.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
