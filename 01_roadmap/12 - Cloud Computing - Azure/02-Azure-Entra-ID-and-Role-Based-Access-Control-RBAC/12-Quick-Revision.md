# 12 - Quick Revision: Microsoft Entra ID & Azure RBAC Cheat Sheet

> **Focus:** High-density last-minute exam & interview quick reference for Microsoft Entra ID, RBAC architecture, Built-in vs. Custom roles, Managed Identities, Service Principals, OIDC Federation, ABAC, and PIM.

---

## 🏛️ 1. Entra ID vs. On-Premises Active Directory

| Feature | On-Premises AD DS | Microsoft Entra ID (formerly Azure AD) |
| :--- | :--- | :--- |
| **Protocols** | Kerberos, NTLM, LDAP | OAuth 2.0, OIDC, SAML 2.0, REST (MS Graph) |
| **Hierarchy** | Forests → Domains → OUs | Flat Tenant (scoped delegation via **Administrative Units**) |
| **Policy / Device Mgmt** | Group Policy Objects (GPOs) | Microsoft Intune & Conditional Access |
| **Hybrid Sync** | Domain Controllers | Entra Connect Sync / Cloud Sync (PHS, PTA, Federation) |

---

## 🔑 2. Core Built-In Azure RBAC Roles & Limits

| Role | Control Plane (`Actions`) | Manage RBAC & Locks? | Data Plane (`DataActions`)? |
| :--- | :---: | :---: | :---: |
| **`Owner`** | Full (`*`) | ✅ Yes | ❌ No (must assign explicit Data role) |
| **`Contributor`** | Full (`*`) | ❌ No | ❌ No |
| **`Reader`** | Read-Only (`*/read`) | ❌ No | ❌ No |
| **`User Access Administrator`** | Access Mgmt Only | ✅ Yes | ❌ No |
| **`Storage Blob Data Contributor`** | None | ❌ No | ✅ Read/Write/Delete Blobs |
| **`Key Vault Secrets User`** | None | ❌ No | ✅ Read Key Vault Secrets |

### Hard Azure RBAC Numbers to Memorize
- **Max Role Assignments per Subscription:** **`4,000`** (Always assign to **Security Groups**, not individual users!)
- **Max Role Assignments per Management Group:** **`500`**
- **Max Custom Role Definitions per Tenant:** **`5,000`**
- **Evaluation Precedence:** **Explicit Deny Assignment** > **Additive Allow Union** > **Implicit Deny (default)**

---

## 🤖 3. Machine Identities Decision Matrix

| Identity Type | Secrets to Rotate? | Lifecycle | Best Use Case |
| :--- | :---: | :--- | :--- |
| **System-Assigned Managed Identity** | ❌ **Zero** | Tied 1:1 to single Azure resource (deleted with it) | Single VM, App Service, Logic App, Azure SQL |
| **User-Assigned Managed Identity** | ❌ **Zero** | Independent ARM resource; shared across many resources | VMSS, AKS Workload Identity, blue/green deployments |
| **Service Principal + OIDC Federation** | ❌ **Zero** | App Registration + Federated Credential | GitHub Actions, GitLab CI, Azure DevOps, AWS-to-Azure |
| **Service Principal + Client Secret/Cert** | ⚠️ **Yes** | Manual/automated rotation required | Legacy on-prem apps where OIDC/MI isn't possible |

- **IMDS Endpoint (inside Azure compute):** `http://169.254.169.254/metadata/identity/oauth2/token` (Requires HTTP header **`Metadata: true`**! Pass `&client_id=<id>` when using a User-Assigned MI!)

---

## 🛡️ 4. Enterprise Security Pillars (Entra ID P1 / P2)

- **Conditional Access (P1):** `IF (User + Risk + Location + Device Compliance) THEN (Grant MFA / Block)`.
- **Privileged Identity Management — PIM (P2):** Just-In-Time (JIT) time-bound activation, approval workflow, ticket justification, and **Access Reviews** — eliminates standing admin rights.
- **Break-Glass Accounts:** 2 cloud-only (`*.onmicrosoft.com`) permanent `Global Admins`, excluded from Conditional Access, FIDO2 keys in physical safes, real-time sign-in alerting.
- **Azure ABAC:** Fine-grained **Conditions** attached to RBAC assignments (e.g., restrict Blob reads by index tags or restrict which roles a delegate can assign).

---

## 💻 5. Essential CLI One-Liners

```bash
# Assign RBAC role to a Security Group or Managed Identity
az role assignment create --assignee-object-id <OID> --assignee-principal-type Group --role "Contributor" --scope "/subscriptions/<SUB>/resourceGroups/<RG>"

# Inspect all effective role assignments on a Resource Group
az role assignment list --resource-group <RG> --include-inherited -o table

# Create & list Custom RBAC Roles
az role definition create --role-definition custom-role.json
az role definition list --custom-role-only true -o table

# Create User-Assigned Managed Identity & attach to VM
az identity create -n uami-app -g <RG>
az vm identity assign -g <RG> -n <VM> --identities <UAMI_RESOURCE_ID>

# App Registration (Blueprint) vs. Service Principal (Tenant Instance)
az ad sp create-for-rbac --name "sp-cicd-demo" --role Contributor --scopes "/subscriptions/<SUB>/resourceGroups/<RG>"
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (03-Azure-Virtual-Networks-VNet-Peering-and-NSGs) →](../03-Azure-Virtual-Networks-VNet-Peering-and-NSGs/01-Azure-Virtual-Network-VNet-Architecture-and-Subnets.md) |
