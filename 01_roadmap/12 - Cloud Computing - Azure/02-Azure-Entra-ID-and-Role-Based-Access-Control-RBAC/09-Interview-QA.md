# 09 - Interview Q&A: Microsoft Entra ID & Azure RBAC

> **Focus:** Senior Cloud/DevOps/Security interview questions on Microsoft Entra ID vs. Windows AD, RBAC Additive Evaluation & Deny Assignments, System vs. User-Assigned Managed Identities, Service Principals vs. App Registrations, ABAC Conditions, and PIM.

---

### Q1. How is Microsoft Entra ID fundamentally different from on-premises Active Directory Domain Services (AD DS)?
**Answer:**
- **Protocol Layer:** On-premises AD DS uses **Kerberos, NTLM, and LDAP** over corporate LANs; Microsoft Entra ID is a cloud-native HTTP/HTTPS identity provider using **OAuth 2.0, OpenID Connect (OIDC), SAML 2.0, and Microsoft Graph REST API**.
- **Structure:** AD DS uses hierarchical **Forests, Domains, and Organizational Units (OUs)** with **Group Policy Objects (GPOs)**. Entra ID has a **flat tenant structure** (no OUs, no GPOs — device policy is handled by **Microsoft Intune**; scoped admin delegation uses **Administrative Units**).
- **Hybrid Bridge:** Organizations sync on-prem AD identities into Entra ID using **Microsoft Entra Connect Sync** or **Cloud Sync** with Password Hash Sync (PHS), Pass-Through Auth (PTA), or Federation (ADFS).

---

### Q2. Compare `Owner`, `Contributor`, `Reader`, and `User Access Administrator` built-in Azure RBAC roles.
**Answer:**
- **`Owner`:** Full Control Plane access (`*`) **including** delegating access (creating/deleting RBAC role assignments and Resource Locks).
- **`Contributor`:** Full Control Plane management of resources (`*`), **EXCEPT** cannot assign RBAC roles, manage Azure Blueprints, or create/delete Resource Locks (`NotActions` blocks `Microsoft.Authorization/*/write` and `delete`).
- **`Reader`:** View-only access to all Control Plane resources (`*/read`); cannot modify resources or read sensitive data planes (such as Storage blobs or Key Vault secrets).
- **`User Access Administrator`:** Can **only** manage user access (RBAC assignments and Resource Locks) — cannot create, modify, or delete actual Azure compute/network resources.

---

### Q3. How does Azure RBAC evaluate conflicting role assignments? What takes precedence?
**Answer:**
Azure RBAC is an **additive (allow-only)** model with **Deny Assignments** taking highest precedence:
1. If **no role assignment** matches → **Implicit Deny** (default).
2. If a user belongs to Group A (`Reader` at Subscription) and Group B (`Contributor` at `rg-web`), their effective permission inside `rg-web` is the **union of both (`Contributor`)** — more permissive allow wins!
3. If an explicit **Azure Deny Assignment** exists (created by Azure Blueprints, Managed Applications, or Deployment Stacks) → **Explicit Deny ALWAYS overrides ALL Allow roles, including `Owner`**.
4. Within a single Custom Role definition, **`NotActions`** subtracts permissions from **`Actions`** (e.g., `Actions: ["*"]` minus `NotActions: ["Microsoft.Authorization/*"]`), though another assigned role granting that action can still re-allow it!

---

### Q4. Explain the exact difference between an App Registration (Application Object) and an Enterprise Application (Service Principal) in Entra ID.
**Answer:**
- **App Registration (Application Object):** The **global blueprint / class definition** of an application, living in the developer's **home Entra ID tenant** (defines Redirect URIs, API permissions, client secrets/certificates, and OIDC federated credentials).
- **Enterprise Application (Service Principal):** The **local runtime instance** of that application inside a specific tenant! Every tenant where the app runs gets its own **Service Principal** holding tenant-local RBAC assignments, Conditional Access policies, and user assignments.
*(Analogy: App Registration = Object-Oriented **Class**; Service Principal = instantiated **Object** in a specific tenant.)*

---

### Q5. When should you choose a System-Assigned Managed Identity vs. a User-Assigned Managed Identity?
**Answer:**
| Dimension | System-Assigned MI | User-Assigned MI |
| :--- | :--- | :--- |
| **Lifecycle** | Tied 1:1 to the resource; **auto-deleted** when the VM/App is deleted | Independent Azure ARM resource; survives resource deletion/recreation |
| **Sharing** | Cannot be shared across resources | Can be attached to **many resources simultaneously** (e.g., 50 VMs in a VMSS) |
| **Pre-provisioning RBAC** | Must create resource first, then assign RBAC | Create UAMI & assign RBAC **before** deploying compute (cleaner IaC!) |
| **Best Use Case** | Single standalone App Service, Key Vault, or Logic App | VM Scale Sets, AKS Workload Identity, blue/green deployments, multi-tier apps |

---

### Q6. Walk through how an Azure VM obtains a token using Managed Identity without storing any credentials on disk.
**Answer:**
1. Your application running inside the VM sends a local HTTP `GET` request to the non-routable link-local **Azure Instance Metadata Service (IMDS)** endpoint: `http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://vault.azure.net` with header **`Metadata: true`** (the mandatory header prevents SSRF attacks!).
2. The Azure hypervisor host intercepts traffic to `169.254.169.254` (which never leaves the physical host) and verifies which Managed Identity is attached to that exact VM.
3. The host requests a short-lived **OAuth 2.0 JWT Access Token** from **Microsoft Entra ID** using a host-managed internal certificate rotated automatically by Azure.
4. IMDS returns the JSON access token to your app, which passes `Authorization: Bearer <JWT>` to Key Vault, Blob Storage, or Azure SQL.

---

### Q7. Why did a Subscription `Owner` get `403 AuthorizationPermissionMismatch` when trying to read a Blob via Entra ID authentication?
**Answer:**
Because Azure cleanly separates **Control Plane (`actions`)** from **Data Plane (`dataActions`)**. Built-in `Owner` and `Contributor` roles grant wildcard `actions: ["*"]` (Control Plane), but do **not** include `dataActions`! Reading/writing blobs via Entra ID requires an explicit data-plane role such as **`Storage Blob Data Reader`** or **`Storage Blob Data Contributor`**. *(Note: An Owner can still assign themselves that data-plane role, which is why production environments audit RBAC changes via Activity Log & Sentinel!)*

---

### Q8. What is the difference between Microsoft Entra ID Roles and Azure RBAC Roles?
**Answer:**
- **Microsoft Entra ID Roles** govern **directory/identity objects inside Entra ID** (Users, Groups, App Registrations, Domains, Conditional Access, Microsoft 365) — e.g., `Global Administrator`, `User Administrator`, `Application Administrator`.
- **Azure RBAC Roles** govern **Azure cloud infrastructure resources under ARM** (Management Groups, Subscriptions, Resource Groups, VMs, Storage, AKS) — e.g., `Owner`, `Contributor`, `Virtual Machine Contributor`, `Storage Blob Data Reader`.
*(Bridge Note: A `Global Administrator` does NOT automatically have access to Azure Subscriptions unless they explicitly toggle **"Access management for Azure resources"** in Entra ID Properties, which temporarily grants them `User Access Administrator` at the Tenant Root `/` scope — a heavily audited emergency action!)*

---

### Q9. What is Azure ABAC (Attribute-Based Access Control) and when do you use it?
**Answer:**
**Azure ABAC** extends standard RBAC role assignments by adding fine-grained **Role Assignment Conditions** evaluated against resource/request attributes — dramatically reducing the need to create hundreds of Custom Roles or hitting the 4,000 role-assignment limit per subscription!
- **Example 1 (Blob Storage):** Assign `Storage Blob Data Reader` at the Storage Account scope *with Condition*: `@Resource[Microsoft.Storage/storageAccounts/blobServices/containers/blobs:tags[Project]] StringEquals 'Apollo'` — user can read ONLY blobs tagged `Project=Apollo`.
- **Example 2 (Least-Privilege RBAC Delegation):** Assign `Role Based Access Control Administrator` to a team lead *with Condition*: they can ONLY assign `Reader` or `Virtual Machine Contributor` (preventing them from escalating anyone to `Owner`!).

---

### Q10. What are Break-Glass (Emergency Access) Accounts in Entra ID and how should they be configured?
**Answer:**
Break-Glass accounts are **2 cloud-only (`*.onmicrosoft.com`)** accounts assigned permanent **`Global Administrator`** to guarantee tenant recovery if Conditional Access is misconfigured, federation/ADFS fails, or all admins lose MFA devices. Best practices:
1. **Cloud-only** (not synced from on-prem AD, no custom domain dependency).
2. **Excluded from all Conditional Access policies** (to prevent accidental self-lockout).
3. **Phishing-resistant FIDO2 security keys** stored in separate physical safes (or 32+ char split passwords) — never tied to a single employee's personal phone!
4. **High-severity real-time Azure Monitor / Sentinel alert** triggered on ANY sign-in attempt by either Break-Glass account.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
