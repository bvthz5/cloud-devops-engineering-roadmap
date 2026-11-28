# 11 - MCQ: Microsoft Entra ID & Azure RBAC

> **Focus:** AZ-104 & AZ-305 scenario-based multiple-choice questions on Microsoft Entra ID, Built-in & Custom RBAC Roles, Control Plane vs. Data Plane, Managed Identities, Service Principals, Administrative Units, and PIM.

---

### Question 1
A user is assigned the **`Reader`** role at the Subscription level and belongs to an Entra ID Security Group assigned the **`Virtual Machine Contributor`** role on Resource Group `rg-web`. What are the user's effective permissions on a VM inside `rg-web`?
- A) Read-only, because the Subscription-level `Reader` role overrides lower scopes
- B) `Virtual Machine Contributor`, because Azure RBAC is additive and computes the union of all Allow assignments
- C) Access Denied, because conflicting roles cause an explicit deny
- D) `Owner`, because combining two roles elevates privileges

### Question 2
Which built-in Azure RBAC role allows managing all Azure resources (VMs, VNets, Databases) **except** granting access to other users or managing Resource Locks?
- A) `Owner`
- B) `User Access Administrator`
- C) `Contributor`
- D) `Security Admin`

### Question 3
A production application runs across a 20-node Virtual Machine Scale Set (VMSS) and needs passwordless access to an Azure Key Vault. You also want the identity to survive if the VMSS is destroyed and recreated during a blue/green rebuild. Which identity type should you choose?
- A) System-Assigned Managed Identity
- B) User-Assigned Managed Identity
- C) Service Principal with a 24-month Client Secret
- D) Shared Storage Account Access Key

### Question 4
What HTTP header is **mandatory** when querying the Azure Instance Metadata Service (IMDS) at `http://169.254.169.254/metadata/identity/oauth2/token` to prevent Server-Side Request Forgery (SSRF) attacks?
- A) `X-Azure-Auth: true`
- B) `Metadata: true`
- C) `Authorization: Basic`
- D) `Host: management.azure.com`

### Question 5
A DevOps engineer holds the Subscription **`Owner`** role, yet receives `403 AuthorizationPermissionMismatch` when listing blobs inside a Storage Account using `--auth-mode login` (Entra ID authentication). What is the root cause?
- A) The Storage Account uses LRS instead of GRS
- B) `Owner` grants Control Plane `actions` (`*`), NOT Data Plane `dataActions` (requires `Storage Blob Data Reader` or `Contributor`)
- C) Entra ID authentication is unsupported on Blob Storage
- D) The engineer's MFA token expired

### Question 6
In an Azure Custom RBAC Role JSON definition, which property defines the exact Management Groups, Subscriptions, or Resource Groups where the custom role is permitted to be assigned?
- A) `TargetScopes`
- B) `AllowedResources`
- C) `AssignableScopes`
- D) `RoleHierarchy`

### Question 7
What is the key difference between a **Microsoft Entra ID Role** (e.g., `User Administrator`) and an **Azure RBAC Role** (e.g., `Contributor`)?
- A) Entra ID roles manage directory objects (users, groups, apps); Azure RBAC roles manage ARM cloud resources (VMs, VNets, Storage)
- B) Entra ID roles automatically grant `Owner` on all Azure Subscriptions
- C) Azure RBAC roles can reset Entra ID user passwords
- D) There is no difference; they are synonyms

### Question 8
Your company has 30,000 employees across Europe and Asia in a single Entra ID tenant. You want the Asia IT Helpdesk to reset passwords **only** for employees located in Asia. Which Entra ID feature solves this cleanly?
- A) Resource Groups
- B) Management Groups
- C) Administrative Units (AUs)
- D) Organizational Units (OUs) with GPOs

### Question 9
What is the hard limit on the number of **RBAC Role Assignments** allowed per Azure Subscription?
- A) 500
- B) 2,000
- C) 4,000
- D) 50,000

### Question 10
A GitHub Actions pipeline needs to deploy Terraform resources to Azure with **zero long-lived secrets or password rotation**. Which authentication mechanism should you configure?
- A) Store a Service Principal client secret in plain text inside `main.tf`
- B) Entra ID Federated Identity Credentials (OIDC) on a Service Principal or User-Assigned Managed Identity
- C) A Global Administrator username and password with MFA disabled
- D) SAS token generated from the Root Management Group

### Question 11
A user holds **`Owner`** on a Resource Group deployed via an Azure Managed Application, yet receives `DenyAssignmentAuthorizationFailed` when trying to modify a VM inside it. Why?
- A) Resource Locks are set to `CanNotDelete`
- B) Azure Deny Assignments always take precedence over all Allow RBAC assignments, including `Owner`
- C) The user lacks `User Access Administrator`
- D) Custom Roles override `Owner`

### Question 12
Which Entra ID feature provides **Just-In-Time (JIT)** time-bound privileged access with MFA enforcement, ticket justification, and manager approval?
- A) Entra ID Connect Sync
- B) Azure Bastion
- C) Microsoft Entra Privileged Identity Management (PIM)
- D) Azure Resource Graph

---

<details>
<summary><strong>✅ Click to Reveal Answer Key & Explanations</strong></summary>

1. **B) `Virtual Machine Contributor`, because Azure RBAC is additive...** — RBAC merges all applicable Allow roles; the highest Allow wins unless blocked by an explicit Deny Assignment.
2. **C) `Contributor`** — `Contributor` has `Actions: ["*"]` and `NotActions` explicitly blocking `Microsoft.Authorization/*/write`, `Microsoft.Authorization/*/delete` (RBAC & Locks), and Blueprints.
3. **B) User-Assigned Managed Identity** — UAMIs have an independent ARM lifecycle, can be attached to multiple compute instances simultaneously, and survive resource deletion/recreation.
4. **B) `Metadata: true`** — IMDS rejects any request missing `Metadata: true` to stop blind SSRF web-app exploits from exfiltrating Managed Identity JWT tokens.
5. **B) `Owner` grants Control Plane `actions` (`*`), NOT Data Plane `dataActions`** — Always assign explicit Data Plane roles (`Storage Blob Data Contributor`, `Key Vault Secrets User`) for Entra ID data access.
6. **C) `AssignableScopes`** — Restricts which Management Groups, Subscriptions, or Resource Groups can receive assignments of that custom role.
7. **A) Entra ID roles manage directory objects; Azure RBAC roles manage ARM cloud resources** — They are completely separate authorization planes (unless Global Admin explicitly toggles elevated root access management).
8. **C) Administrative Units (AUs)** — Entra ID does not have on-prem AD OUs/GPOs; Administrative Units provide scoped delegation over subsets of users, groups, and devices.
9. **C) 4,000** — Azure enforces 4,000 role assignments per subscription (and 5,000 custom role definitions per tenant). Always assign roles to **Security Groups**, not individual users!
10. **B) Entra ID Federated Identity Credentials (OIDC)** — Eliminates static secrets entirely by trusting short-lived cryptographic OIDC JWT tokens from GitHub Actions.
11. **B) Azure Deny Assignments always take precedence over all Allow RBAC assignments, including `Owner`** — Created by Azure Blueprints, Managed Applications, and Deployment Stacks.
12. **C) Microsoft Entra Privileged Identity Management (PIM)** — Eliminates standing admin access via JIT time-bound activation, approval workflows, and Access Reviews (requires Entra ID P2).

</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
