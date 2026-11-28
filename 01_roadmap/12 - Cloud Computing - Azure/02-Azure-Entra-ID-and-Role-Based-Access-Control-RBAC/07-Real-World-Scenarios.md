# 07 - Real-World Scenarios: Zero-Trust Identity & RBAC in Azure

> **Focus:** Designing real-world Zero-Trust Identity architectures with Microsoft Entra ID, Privileged Identity Management (PIM), Custom Least-Privilege RBAC Roles, Managed Identities, and OIDC Federated Workload Identity for CI/CD.

---

## 🔐 Scenario 1: Eliminating Standing Production Admin Access with Entra ID PIM

### Problem Statement
A regulated e-commerce enterprise has 14 DevOps engineers permanently assigned the **`Owner`** role on the Production Subscription and **`Global Administrator`** in Entra ID. A SOC 2 auditor flags this as a critical finding because any compromised developer laptop yields immediate, unapproved control over all production databases and identity policies.

### Zero-Trust Architecture Solution

```text
  Engineer (Day-to-Day) ──► Permanent "Reader" Role ONLY (Zero write access!)
         │
         │ Production Incident / Approved Change Ticket (INC-4821)
         ▼
  Microsoft Entra ID PIM (Just-In-Time Elevation)
   ├── 1. Requires Phishing-Resistant MFA (FIDO2 / Authenticator)
   ├── 2. Requires Justification + Ticket Number
   ├── 3. Requires Peer/Manager Approval (for Prod Owner/Contributor)
   └── 4. Time-Bound Activation (Max 4 Hours → Auto-Revokes!)
         │
         ▼
  Full Audit Trail → Entra Audit Logs + Microsoft Sentinel Alert
```

### Key Architectural Decisions
1. **Zero Standing Privileges:** Demote all 14 engineers from active `Owner` to **Permanent `Reader`** + **PIM-Eligible `Contributor`** (max 4-hour activation). Keep only 2 cloud-only **Break-Glass Emergency Accounts** (`Global Administrator`, excluded from Conditional Access, protected by FIDO2 hardware keys stored in physical safes, monitored by real-time sign-in alerts).
2. **Group-Based RBAC Assignments:** Assign Azure RBAC roles exclusively to **Entra ID Security Groups** (`sg-az-prod-sre-eligible`), never directly to individual user accounts — simplifying onboarding, offboarding, and **Entra ID Access Reviews**.
3. **Separate Data Plane & Control Plane Roles:** Production SREs receive `Contributor` (Control Plane) but are explicitly denied `Key Vault Secrets Officer` or `Storage Blob Data Contributor` unless separately elevated via PIM.

---

## 🤖 Scenario 2: Eliminating Hardcoded Secrets in Applications (Managed Identities)

### Problem Statement
A backend web application running on Azure VMs and AKS reads customer payment configuration from **Azure Key Vault** and uploads invoices to **Azure Blob Storage**. Currently, developers pass a Service Principal `CLIENT_SECRET` via environment variables and rotate it manually every 6 months — causing two production outages when secrets expired unnoticed.

### Zero-Trust Solution: System-Assigned vs. User-Assigned Managed Identity

```text
┌─────────────────────────────────────┐
│   Azure VM / App Service / AKS Pod  │
│   (No secrets in code or env vars!) │
└──────────────────┬──────────────────┘
                   │ 1. Local HTTP GET to IMDS (169.254.169.254)
                   ▼
┌─────────────────────────────────────┐
│  Azure Instance Metadata Service    │
│  (Requests short-lived JWT from     │
│   Microsoft Entra ID automatically) │
└──────────────────┬──────────────────┘
                   │ 2. Presents OAuth 2.0 Bearer Token
                   ▼
┌─────────────────────────────────────┐       ┌────────────────────────────────┐
│   Azure Key Vault (RBAC Mode)       │       │  Azure Blob Storage Account    │
│   Role: Key Vault Secrets User      │       │  Role: Storage Blob Data       │
│   (Read-only secret retrieval)      │       │        Contributor             │
└─────────────────────────────────────┘       └────────────────────────────────┘
```

### Which Managed Identity Type to Choose?
- **Use System-Assigned Managed Identity** for a single dedicated resource (e.g., 1 Azure App Service or 1 SQL Server) whose identity lifecycle should die automatically when the resource is deleted.
- **Use User-Assigned Managed Identity (`uami-billing-app-prod`)** when **multiple compute instances** (e.g., 15 VMs in a VMSS, multiple AKS microservices, or blue/green App Service slots) share the exact same downstream RBAC permissions, OR when you need to pre-authorize RBAC in Terraform/Bicep **before** creating the compute resource!

---

## 🔄 Scenario 3: Passwordless CI/CD Pipelines with GitHub Actions & OIDC Federation

### Problem Statement
Your CI/CD pipelines deploy Terraform/Bicep to Azure using a Service Principal secret (`AZURE_CLIENT_SECRET`) stored in GitHub Secrets. Security mandates zero long-lived static credentials across all GitHub repositories.

### Architecture Solution: Entra ID App Registration + Federated Identity Credentials (OIDC)
1. Create a **User-Assigned Managed Identity** (or **App Registration / Service Principal**) in Entra ID named `sp-github-deploy-prod`.
2. Add a **Federated Identity Credential** trusting ONLY your exact GitHub repository and branch/environment:
   - **Issuer:** `https://token.actions.githubusercontent.com`
   - **Subject (`sub`):** `repo:myorg/infra-azure:environment:production`
   - **Audience:** `api://AzureADTokenExchange`
3. Assign scoped least-privilege RBAC (`Contributor` on `rg-app-prod` + `User Access Administrator` with an **ABAC Condition** restricting role assignments only to non-privileged roles!).
4. When GitHub Actions runs, GitHub mints a short-lived OIDC JWT (~5 min TTL), Entra ID verifies the cryptographic signature & exact `sub` claim, and returns an Azure access token — **zero secrets to store, leak, or rotate!**

---

## 🏢 Scenario 4: Delegating Department User Admin with Administrative Units

### Problem Statement
A global retail company with 40,000 employees in a single Entra ID Tenant has regional IT helpdesks in India, Germany, and the US. Giving regional helpdesk admins the tenant-wide `User Administrator` role allows an admin in India to reset the password of the CEO in the US.

### Architecture Solution: Entra ID Administrative Units (AUs)
- Create three **Administrative Units**: `AU-India`, `AU-Germany`, `AU-US` using **Dynamic Membership Rules** (`user.country -eq "India"`).
- Assign the `Helpdesk Administrator` and `User Administrator` roles to each regional IT team **scoped strictly to their respective Administrative Unit**.
- Result: Regional IT can reset passwords, manage MFA, and edit group membership ONLY for users inside their geographic unit — achieving strict multi-region least privilege inside one unified Entra ID tenant.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Service Principals App Registrations and PIM](./06-Service-Principals-App-Registrations-and-PIM.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
