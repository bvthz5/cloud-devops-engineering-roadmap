# AZ-104 Governance (`Domain 1`): RBAC, Custom Roles, Locks, Tags, Policy & Cost

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Domain 1: Manage Azure identities and governance (20–25%)* — *Manage access to Azure resources & Manage Azure subscriptions and governance* (Scope Hierarchy, Built-in vs. Custom RBAC JSON, Management Groups, Locks, Tags, Azure Policy Effects & Remediation, Azure Cost Management & Budgets).

---

## 1. Azure Governance Hierarchy & Inheritance

**In simple words:** Every Azure control (**RBAC role assignments**, **Azure Policy**, **Resource Locks**) flows **top-down** from parent to child scopes — *except **Tags**, which do NOT inherit automatically!*

```text
Tenant Root Group
  └── Management Group (Up to 6 levels deep, excluding Root & Subscriptions; max 10,000 per directory)
        └── Subscription (Billing boundary; can move subscriptions/resources)
              └── Resource Group (Logical lifecycle container; holds metadata)
                    └── Individual Resource (VM, Storage Account, VNet)
```

| Action / Rule | Exact Exam Behavior |
|---|---|
| **RBAC & Policy Inheritance** | Assigned at Management Group or Subscription -> **automatically applies to all nested Resource Groups and Resources** |
| **Deny Precedence (`Deny Assignments`)** | Azure Blueprints / Managed Applications can place explicit **Deny Assignments** that override `Owner` RBAC roles! |
| **Moving Resources Between RGs / Subscriptions** | Both source and destination **must support moving** that resource type; **Resource Locks** must be removed first; moving a resource **does NOT change its Azure Region** (`move region` requires Azure Resource Mover!) |

---

## 2. Azure Role-Based Access Control (`RBAC`) & Custom Roles

### Crucial Distinction: Azure RBAC vs. Microsoft Entra Roles
- **Azure RBAC Roles:** Govern **Azure resources** (`VMs`, `Storage`, `Key Vault`, `Resource Groups`). Stored at subscription/RG/resource scopes.
- **Microsoft Entra Roles:** Govern **Microsoft Entra directory objects** (`Users`, `Groups`, `App Registrations`, `Domains`). Stored at Tenant / AU scope (`Global Administrator` does NOT automatically have Subscription access unless they elevate via *"Access management for Azure resources"*!).

### Essential Built-In Azure RBAC Roles

| Role Name | Exact Permissions (`AZ-104 Exam Rule!`) |
|---|---|
| **`Owner`** | Full control over all resources **AND** can assign/revoke RBAC access (`Microsoft.Authorization/*/write`) |
| **`Contributor`** | Can create, modify, and delete all resources, **CANNOT** assign RBAC roles or manage Azure Blueprints/Locks in some scopes |
| **`Reader`** | View-only access to all resource configurations (**cannot** read Storage Blob data or secrets unless granted data-plane role!) |
| **`User Access Administrator`** | Can **ONLY manage RBAC role assignments** — cannot create/edit VMs or Storage Accounts! |

### Custom RBAC Role JSON Structure
When built-in roles are too broad, write a custom role (`up to 5,000` custom roles per Entra tenant, `2,000` for earlier limits):

```json
{
  "Name": "Virtual Machine Operator Custom",
  "IsCustom": true,
  "Description": "Can monitor, start, and restart VMs, but cannot delete or resize.",
  "Actions": [
    "Microsoft.Compute/virtualMachines/read",
    "Microsoft.Compute/virtualMachines/start/action",
    "Microsoft.Compute/virtualMachines/restart/action",
    "Microsoft.Resources/subscriptions/resourceGroups/read"
  ],
  "NotActions": [],
  "DataActions": [],
  "NotDataActions": [],
  "AssignableScopes": [
    "/subscriptions/11111111-2222-3333-4444-555555555555"
  ]
}
```

- **`Actions` / `NotActions`:** Control-plane operations (ARM REST calls like creating a Storage Account or starting a VM).
- **`DataActions` / `NotDataActions`:** Data-plane operations inside a service (e.g., reading Blobs, reading Key Vault Secrets — evaluated **separately** from `Actions`!).
- **`AssignableScopes`:** List of Management Groups, Subscriptions, or Resource Groups where the custom role can be assigned *(Management Group scope cannot be mixed cleanly in some older CLI templates; `Subscriptions` and `RGs` work universally)*.

### Step-by-Step: Create Custom Role & Assign Scope (`Azure CLI`)
```bash
# 1. Create custom role from JSON definition
az role definition create --role-definition vm-operator-role.json

# 2. Assign role scoped strictly to one Resource Group
az role assignment create \
  --assignee "maya@contoso.onmicrosoft.com" \
  --role "Virtual Machine Operator Custom" \
  --scope "/subscriptions/<SUB_ID>/resourceGroups/rg-prod-compute"
```

---

## 3. Resource Locks & Resource Tags

### Resource Locks (`CanNotDelete` vs. `ReadOnly`)
Locks prevent accidental deletion or modification by **ANY user — including `Owner`!** Only an `Owner` or `User Access Administrator` can delete the lock first.

| Lock Type | Allowed Operations | Blocked Operations (`Hidden Exam Traps!`) |
|---|---|---|
| **`CanNotDelete` (`Delete`)** | Read and **modify** resources (e.g., upload blobs, resize VMs, start/stop VM) | Deleting the resource, deleting its Resource Group, or actions requiring DELETE internally |
| **`ReadOnly`** | **`GET` (Read) operations ONLY** | **Blocks `POST`/`PUT`/`DELETE`** — including listing Storage Account **Access Keys (`listKeys` uses POST!)**, **scaling VMSS/App Service**, creating App Service slots, or restarting some services! |

### Resource Tags
- Metadata `Key: Value` pairs (`Environment: Production`, `CostCenter: IT-402`) used for **cost allocation billing reports** and automation queries.
- **Limit:** Max **`50` tags per resource / resource group** *(Storage blobs/index tags are separate)*.
- **Non-Inheriting:** Tags applied on a Subscription or Resource Group **DO NOT automatically copy to child resources** — you must enforce inheritance using **Azure Policy**!

---

## 4. Azure Policy & Initiatives

**In simple words:** **RBAC controls WHO** can perform actions; **Azure Policy controls WHAT** configurations are allowed or enforced (e.g., *"only allow `Standard_D2s_v3` VMs"* or *"deploy diagnostic agent if missing"*).

- **Initiative (`Policy Set`):** Groups multiple related Policy Definitions under one assignment (e.g., *CIS Benchmark* or *NIST 800-53*).

### Exact Azure Policy Evaluation Effects (`High-Yield Exam List!`)

| Effect | Behavior on Existing & New Resources |
|---|---|
| **`Deny`** | Blocks non-compliant resource creation/update immediately |
| **`Audit`** | Allows creation, logs non-compliance warning in Activity Log & Policy Dashboard |
| **`Append`** | Adds missing fields during creation (e.g., injects default tag or IP rule) |
| **`Modify`** | Adds, updates, or removes tags/properties **on new AND existing resources** *(uses a Managed Identity for remediation!)* |
| **`DeployIfNotExists` (`DINE`)** | Checks if a related child/extension resource exists (e.g., Log Analytics / Diagnostic setting); deploys a nested ARM template automatically if missing |
| **`Disabled`** | Temporarily turns off rule evaluation without unassigning |

### Step-by-Step: Enforce & Remediate Tags with Azure Policy
1. Portal -> **Policy -> Authoring -> Definitions** -> search built-in policy *"Inherit a tag from the resource group if missing"* (`Modify` effect).
2. Click **Assign** -> set **Scope** (Subscription/RG) -> specify **Tag Name** (`CostCenter`).
3. On the **Remediation** tab, check **Create a remediation task** and select **Create a Managed Identity** (Policy auto-grants `Contributor`/`Tag Contributor` to the Managed Identity so it can update existing non-compliant resources!).

---

## 5. Azure Cost Management & Budgets

1. **Cost Analysis:** Break down daily/monthly burn by **Service name**, **Resource group**, **Location**, or **Tag**.
2. **Budgets & Automated Alerts:**
   - Open **Cost Management + Billing -> Budgets -> + Add**.
   - Define monthly/quarterly/annual threshold (e.g., `$500`).
   - Add Alert Conditions based on **Actual spend** (e.g., `80%`, `100%`) AND **Forecasted spend** (e.g., `110%` predicted!) -> attach an **Action Group** to notify managers or trigger a webhook/Runbook to stop non-prod VMs!
