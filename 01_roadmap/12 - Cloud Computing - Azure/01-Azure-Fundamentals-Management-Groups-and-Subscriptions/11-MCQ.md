# 11 - MCQ: Azure Fundamentals, Hierarchy & ARM

> **Focus:** AZ-104 & AZ-305 certification-style scenario questions testing Management Groups, Subscriptions, Resource Groups, ARM Engine, Azure Policy, Resource Locks, Availability Zones, and Management Interfaces.

---

### Question 1
What is the maximum depth of an Azure Management Group hierarchy (excluding the Tenant Root Group and Subscriptions)?
- A) 3 levels
- B) 6 levels
- C) 10 levels
- D) Unlimited

### Question 2
You apply the tag `CostCenter: CC-400` to an Azure Resource Group named `rg-finance`. You then deploy a new Virtual Machine and Storage Account inside `rg-finance` without specifying tags on those resources. What tags will the new Storage Account have?
- A) `CostCenter: CC-400` automatically inherited from `rg-finance`
- B) No tags, unless an Azure Policy (`Modify` / `Inherit a tag from the resource group`) is assigned
- C) `CostCenter: CC-400` only if the Storage Account is in the same region as `rg-finance`
- D) Deployment fails because ARM requires child tags to match parent Resource Group tags

### Question 3
A Subscription Owner attempts to delete an Azure SQL Server inside a Resource Group that has a `CanNotDelete` Resource Lock applied at the Resource Group scope. What happens?
- A) The deletion succeeds because the Owner role overrides all Resource Locks
- B) The deletion fails with `ScopeLocked` until the Owner (or User Access Administrator) removes the lock first
- C) The deletion succeeds, but Azure prompts for MFA confirmation
- D) The SQL Server moves into a soft-deleted state for 14 days

### Question 4
An administrator applies a `ReadOnly` Resource Lock on a Resource Group containing a Storage Account to prevent anyone from modifying settings. Shortly afterward, an application using `listKeys` via ARM to retrieve the Storage Account key starts failing. Why?
- A) `ReadOnly` locks block all Blob data-plane `GET` requests
- B) `ReadOnly` locks block ARM `POST` actions, and `listKeys` is a `POST` control-plane operation
- C) `ReadOnly` locks automatically rotate Storage Account access keys
- D) `ReadOnly` locks can only be applied to Virtual Machines, not Storage Accounts

### Question 5
Which statement about Azure Resource Groups and Regions is **TRUE**?
- A) Every resource inside a Resource Group must reside in the same Azure Region as the Resource Group
- B) You can nest a Resource Group inside another Resource Group for sub-project grouping
- C) A Resource Group can contain resources located across multiple Azure Regions, while its own location stores its ARM metadata
- D) Deleting a Resource Group preserves Managed Disks and Public IPs by default

### Question 6
You want to guarantee that **no user — including Subscription Owners — can deploy Virtual Machines outside `eastus2` or `centralus`**. Which Azure service should you use?
- A) Azure RBAC Custom Role
- B) Azure Resource Locks (`ReadOnly`)
- C) Azure Policy (`Allowed locations` with `Deny` effect)
- D) Azure Cost Management Budgets

### Question 7
What happens when you execute an ARM/Bicep template deployment in **`Complete` mode** against an existing Resource Group that already contains a Production VNet not listed in the template?
- A) ARM ignores the VNet and only deploys the new resources in the template
- B) ARM throws a validation error and aborts the deployment
- C) ARM deletes the existing Production VNet because it is absent from the template
- D) ARM moves the Production VNet to a temporary quarantine Resource Group

### Question 8
Which statement accurately distinguishes **Azure Availability Zones** from **Azure Paired Regions**?
- A) Availability Zones are separated by ≥ 300 miles; Paired Regions are within the same datacenter
- B) Availability Zones are physically separate datacenters within a single region (< 2 ms latency); Paired Regions are two distinct regions in the same Geography providing regional DR and sequential platform updates
- C) Availability Zones provide a 99.95% SLA; Availability Sets provide a 99.99% SLA
- D) Paired Regions synchronize data synchronously with zero latency

### Question 9
You need to run a fast inventory query across **45 Azure Subscriptions** to find all unattached Managed Disks without hitting ARM API rate limits. Which tool is best suited?
- A) `az disk list` inside a Bash `for` loop across all 45 subscriptions
- B) Azure Resource Graph Explorer (KQL query)
- C) Azure Activity Log
- D) Azure Advisor Cost Blade only

### Question 10
Which Azure CLI command syntax returns ONLY the raw active Subscription ID string (no quotes, no JSON braces) suitable for assigning to a Bash variable `SUB_ID=$(...)`?
- A) `az account show --query id --output table`
- B) `az account show --query id --output json`
- C) `az account show --query id --output tsv`
- D) `az account list --query "[0].id"`

### Question 11
A developer deletes a critical file inside an Azure Blob Container even though a `CanNotDelete` Resource Lock is applied to the parent Storage Account. Why did the lock not prevent the blob deletion?
- A) Resource Locks only take effect after 24 hours of replication
- B) Resource Locks apply strictly to ARM **Control Plane** operations, not **Data Plane** blob operations
- C) The developer had the `Storage Blob Data Reader` role
- D) `CanNotDelete` locks do not apply to Storage Accounts

### Question 12
In Azure Cloud Shell, where must you save scripts so they persist after your 20-minute idle session timeout?
- A) `/tmp`
- B) `/etc/azure`
- C) `$HOME/clouddrive` (backed by a mounted Azure File Share)
- D) Cloud Shell sessions never time out

---

<details>
<summary><strong>✅ Click to Reveal Answer Key & Explanations</strong></summary>

1. **B) 6 levels** — Management Groups support up to 6 levels of depth (excluding the Tenant Root Group at the top and Subscriptions at the bottom).
2. **B) No tags, unless an Azure Policy (`Modify` / `Inherit a tag from the resource group`) is assigned** — Resource Tags do **not** inherit automatically from Resource Groups to child resources in Azure.
3. **B) The deletion fails with `ScopeLocked` until the Owner (or User Access Administrator) removes the lock first** — Resource Locks override all RBAC permissions, including Subscription `Owner`.
4. **B) `ReadOnly` locks block ARM `POST` actions, and `listKeys` is a `POST` control-plane operation** — Always prefer `CanNotDelete` over `ReadOnly` on operational resources like Storage Accounts and AKS.
5. **C) A Resource Group can contain resources located across multiple Azure Regions, while its own location stores its ARM metadata** — Resource Groups cannot be nested, and deleting a Resource Group permanently deletes every resource inside it.
6. **C) Azure Policy (`Allowed locations` with `Deny` effect)** — RBAC restricts *who* can act; Azure Policy enforces *resource compliance guardrails* even against Subscription Owners.
7. **C) ARM deletes the existing Production VNet because it is absent from the template** — `Complete` mode treats the template as the exhaustive state of the entire Resource Group; always default to `Incremental` mode (or Azure Deployment Stacks).
8. **B) Availability Zones are physically separate datacenters within a single region (< 2 ms latency); Paired Regions are two distinct regions in the same Geography...** — AZs protect against datacenter failure (99.99% VM SLA); Paired Regions protect against regional catastrophes.
9. **B) Azure Resource Graph Explorer (KQL query)** — Resource Graph queries an indexed multi-subscription catalog in milliseconds without consuming ARM read throttling quotas (12,000 reads/hr per subscription).
10. **C) `az account show --query id --output tsv`** — Tab-Separated Values (`-o tsv`) strips JSON quotes and formatting cleanly for shell variables.
11. **B) Resource Locks apply strictly to ARM Control Plane operations, not Data Plane blob operations** — To protect blobs from deletion, enable **Blob Soft Delete**, **Versioning**, and **Immutable Blob Storage (WORM)**.
12. **C) `$HOME/clouddrive`** — Cloud Shell containers are ephemeral and reset after 20 minutes of inactivity; files inside `$HOME/clouddrive` (and the `$HOME` `.img` backed by the mounted Azure File Share) persist across sessions.

</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
