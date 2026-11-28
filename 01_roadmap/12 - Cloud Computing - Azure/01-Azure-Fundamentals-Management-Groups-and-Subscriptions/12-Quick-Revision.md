# 12 - Quick Revision: Azure Fundamentals Cheat Sheet

> **Focus:** Last-minute interview & AZ-104/AZ-305 exam quick-reference covering Azure Hierarchy, Global Infrastructure, ARM Engine, Governance (Policy, Locks, Tags), and essential CLI/PowerShell one-liners.

---

## 🏛️ 1. 4-Level Azure Hierarchy & Inheritance Rules

```text
Microsoft Entra ID Tenant (1 Tenant → Many Subscriptions)
 └── Management Groups (Max 6 levels deep; up to 10,000 per directory)
      └── Subscriptions (Billing, Quota, ARM Throttling & Isolation boundary)
           └── Resource Groups (Lifecycle container; CANNOT be nested; multi-region OK)
                └── Resources (VMs, VNets, Storage, AKS, SQL...)
```

| Governance Control | Inherits Top-Down? | Overrides Subscription `Owner`? | Scope Level |
| :--- | :---: | :---: | :--- |
| **Azure RBAC** | ✅ Yes | ❌ No (Owner has `*`) | MG → Sub → RG → Resource |
| **Azure Policy** | ✅ Yes | ✅ **Yes** (`Deny` blocks Owners!) | MG → Sub → RG |
| **Resource Locks** | ✅ Yes | ✅ **Yes** (Must delete lock first) | Sub → RG → Resource |
| **Resource Tags** | ❌ **NO** | N/A | Use Policy `Modify` to inherit tags |

---

## 🌍 2. Global Infrastructure & Resilience Numbers

- **Geography:** Sovereign data-residency boundary (e.g., United States, Europe, India) containing 2+ Regions.
- **Region:** Set of datacenters within a latency-defined perimeter (`eastus`, `westeurope`, `centralindia`).
- **Availability Zones (AZs):** 3+ physically separate datacenter facilities inside **one Region** with independent power, cooling, networking, and **< 2 ms round-trip latency** → **99.99% VM SLA**.
- **Paired Regions:** Two regions ≥ 300 miles apart in the same Geography (`East US` ↔ `West US`, `West Europe` ↔ `North Europe`) → sequential Azure platform updates + prioritized outage recovery.
- **Availability Set:** Single datacenter protection (up to **3 Fault Domains** / **20 Update Domains**) → **99.95% VM SLA**.

---

## ⚙️ 3. ARM Engine, Limits & Control vs. Data Plane

- **ARM Endpoint:** `https://management.azure.com` (Every tool — Portal, CLI, PowerShell, Terraform, Bicep — calls ARM).
- **ARM Throttling Limits (per Subscription / Tenant):** ~**12,000 Read requests/hr** and ~**1,200 Write requests/hr**.
- **Max Resource Groups per Subscription:** `980` | **Max Resources per RG (most types):** `800` per type | **Max Tags per Resource:** `50`.
- **Deployment Modes:** `Incremental` (default, leaves unlisted resources untouched) vs. `Complete` (deletes unlisted resources in RG — dangerous!).
- **Control Plane vs. Data Plane:**
  - **Control Plane** = ARM resource lifecycle (`create/delete VM`, `listKeys`). Enforced by ARM RBAC `actions` & **Resource Locks**.
  - **Data Plane** = Service data operations (`upload blob`, `SQL query`, `read secret`). Enforced by `dataActions` & service auth — **NOT blocked by Resource Locks!**
- **Lock Gotcha:** `CanNotDelete` = safe for Production RGs. `ReadOnly` = blocks ALL `POST` operations (`listKeys`, VM start, AKS scale) — use sparingly!

---

## 💻 4. Essential Azure CLI & PowerShell One-Liners

| Task | Azure CLI (`az`) | Azure PowerShell (`Az`) |
| :--- | :--- | :--- |
| **Login** | `az login --tenant <id>` | `Connect-AzAccount -Tenant <id>` |
| **Switch Sub** | `az account set --subscription "<sub-id>"` | `Set-AzContext -Subscription "<sub-id>"` |
| **Create RG** | `az group create -n rg-app -l eastus` | `New-AzResourceGroup -Name rg-app -Location eastus` |
| **Delete RG** | `az group delete -n rg-app --yes --no-wait` | `Remove-AzResourceGroup -Name rg-app -Force` |
| **Check Quotas** | `az vm list-usage -l eastus -o table` | `Get-AzVMUsage -Location eastus` |
| **Register RP** | `az provider register -n Microsoft.Compute --wait` | `Register-AzResourceProvider -ProviderNamespace Microsoft.Compute` |
| **Create Lock** | `az lock create -n no-del --lock-type CanNotDelete -g rg-app` | `New-AzResourceLock -LockName no-del -LockLevel CanNotDelete -ResourceGroupName rg-app` |
| **Query Tenant** | `az graph query -q "Resources \| summarize count() by type"` | `Search-AzGraph -Query "Resources \| summarize count() by type"` |

---

## 🎯 5. Rapid Exam & Interview Memory Hooks

1. **"Who can do what?"** = **Azure RBAC** | **"What properties are allowed?"** = **Azure Policy**.
2. **Tags never auto-inherit** from Resource Group to child resources — use Azure Policy **`Modify`** (`Inherit a tag from the resource group`).
3. **Cloud Shell persistent storage** = `$HOME/clouddrive` (Azure File Share); container resets after **20 min idle**.
4. **Export Template** / **JSON View** in Azure Portal turns click-ops directly into reusable ARM/Bicep definitions.
5. **Can a single Subscription belong to 2 Entra ID Tenants?** **NO** (1 Subscription → 1 Tenant; 1 Tenant → Many Subscriptions).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (02-Azure-Entra-ID-and-Role-Based-Access-Control-RBAC) →](../02-Azure-Entra-ID-and-Role-Based-Access-Control-RBAC/01-Microsoft-Entra-ID-Architecture-vs-Active-Directory.md) |
