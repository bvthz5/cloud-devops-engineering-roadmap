# 09 - Interview Q&A: Azure Fundamentals, Hierarchy & ARM

> **Focus:** Mid-level to Staff/Principal Cloud & DevOps interview questions covering Azure's 4-level Resource Hierarchy, Management Groups, ARM Engine internals, Availability Zones vs. Region Pairs, Azure Policy vs. RBAC, and Resource Locks.

---

### Q1. Explain Azure's 4-level resource hierarchy and how governance flows across it.
**Answer:**
Azure organizes cloud resources in a strict 4-tier hierarchy under a single **Microsoft Entra ID Tenant**:
1. **Management Groups** (up to 6 levels deep, excluding the Tenant Root Group and Subscriptions) — group subscriptions by org unit/workload (`Platform`, `Landing Zones`, `Sandbox`).
2. **Subscriptions** — billing, quota, API throttling, and access isolation boundary.
3. **Resource Groups** — logical lifecycle containers for related resources deployed, managed, and deleted together.
4. **Resources** — individual service instances (VMs, VNets, Storage Accounts, AKS clusters).

**Inheritance Rule:** **RBAC permissions**, **Azure Policies**, and **Resource Locks** inherit **strictly top-down** from Management Group → Subscription → Resource Group → Resource. **Exception:** **Resource Tags do NOT inherit** by default (you must use Azure Policy with a `Modify` effect to copy tags from a Resource Group to child resources).

---

### Q2. Can a Resource Group in `eastus` contain resources deployed in `westeurope`? Why does a Resource Group even have a region?
**Answer:**
**Yes!** A Resource Group in `eastus` can hold resources in `westeurope`, `japaneast`, or any other Azure region.
A Resource Group requires a region strictly to store its **ARM metadata** (definitions, tags, deployment history). Best practice is to place the Resource Group in the **same region as the majority of its workloads** — because if the Resource Group's metadata region suffers a complete control-plane outage, you will be unable to run ARM management operations (create, update, delete) on resources inside that Resource Group, even though the data plane of resources running in other healthy regions continues serving traffic.

---

### Q3. What is the exact difference between Azure RBAC and Azure Policy? Give a production example.
**Answer:**
- **Azure RBAC** controls **WHO** can perform **WHAT actions** on **WHICH scopes** (user/identity permissions — e.g., *"Alice can create and delete Virtual Machines in `rg-dev`"*).
- **Azure Policy** controls **WHAT properties/states** resources are allowed to have, **regardless of who** deploys them — even Subscription **Owners**! (e.g., *"No one — not even an Owner — may deploy a VM outside `eastus2` or without TLS 1.2 enabled"*).

Together they provide layered governance: RBAC grants developers autonomy (`Contributor` in Dev), while Azure Policy establishes non-negotiable guardrails (SKU limits, allowed regions, encryption enforcement).

---

### Q4. Walk through what happens inside Azure Resource Manager (ARM) when you execute `az vm create` or `terraform apply`.
**Answer:**
1. **Authentication:** The client (`az`, Portal, Terraform) obtains an **OAuth 2.0 JWT token** from **Microsoft Entra ID** and sends an HTTPS `PUT` request to `https://management.azure.com/subscriptions/.../providers/Microsoft.Compute/virtualMachines/...`.
2. **ARM Front Door & Token Validation:** ARM validates the JWT signature, tenant, and caller identity.
3. **RBAC Evaluation:** ARM checks whether the caller has `Microsoft.Compute/virtualMachines/write` (and related NIC/Disk permissions) at that scope.
4. **Resource Lock Check:** ARM verifies no `ReadOnly` lock blocks writes (or `CanNotDelete` blocks deletes).
5. **Azure Policy Evaluation:** ARM evaluates synchronous policies (`Append`, `Modify`, `Deny`) against the incoming JSON payload.
6. **Resource Provider Dispatch:** ARM forwards the validated JSON request to the specific **Resource Provider** (`Microsoft.Compute`), which provisions the actual hypervisor VM asynchronously and returns `201 Created` / `202 Accepted` with an `Azure-AsyncOperation` polling URL.

---

### Q5. What is the critical trap with applying a `ReadOnly` Resource Lock to a Production Resource Group?
**Answer:**
A `ReadOnly` lock restricts callers to `GET` operations only — it blocks **all `POST`, `PUT`, `PATCH`, and `DELETE`** control-plane actions on ARM. Many everyday operational actions in Azure are actually **`POST`** calls under the hood:
- Listing Storage Account keys (`listKeys` is a `POST` request!)
- Generating SAS tokens via ARM
- Scaling AKS nodes or restarting/starting a VM (`POST /start`)
- Rotating Managed Identity or App Service secrets

Therefore, production teams almost always use **`CanNotDelete`** locks on production Resource Groups and reserve `ReadOnly` locks only for strictly immutable archival resources (such as static audit logs or finalized compliance snapshots).

---

### Q6. Compare Azure Availability Zones vs. Paired Regions. When do you need both?
**Answer:**
- **Availability Zones (AZs):** 3+ physically separate datacenter facilities **within a single Azure Region**, connected by high-speed fiber with **< 2 ms round-trip latency**, each having independent power, cooling, and networking. Protects against **datacenter-level failure** and enables synchronous replication (e.g., ZRS storage, zone-redundant SQL) with **99.99% VM SLA**.
- **Paired Regions:** Two geographically separated regions (typically ≥ 300 miles apart) within the same **Geography** (e.g., `East US` ↔ `West US`, `West Europe` ↔ `North Europe`). Protects against **catastrophic regional disasters** (hurricanes, grid blackouts). Microsoft guarantees **sequential platform updates** (never updating both paired regions simultaneously) and prioritizes bringing one region of each pair back first during broad outages.

**When you need both:** Mission-critical Tier-0 systems (banking, healthcare, global e-commerce) deploy **Zone-Redundant** inside the primary region for instant zero-RPO HA, AND replicate asynchronously to a **secondary region** (paired or non-paired) for regional Disaster Recovery (DR).

---

### Q7. How do `Incremental` and `Complete` deployment modes differ in ARM/Bicep deployments?
**Answer:**
- **`Incremental` (Default & Recommended):** ARM adds or updates resources declared in the template and **leaves existing resources in the Resource Group untouched** if they are not in the template.
- **`Complete` (Dangerous!):** ARM **deletes** any resource inside the target Resource Group that is **not explicitly declared** in the template. A single missing resource block in a `Complete` deployment can wipe out production databases or networking! (In modern IaC, **Azure Deployment Stacks** replace legacy `Complete` mode with safe, explicit lifecycle tracking and deny-settings.)

---

### Q8. What is the difference between Control Plane and Data Plane operations in Azure?
**Answer:**
- **Control Plane:** Manages the **lifecycle and configuration** of Azure resources via ARM (`https://management.azure.com`) — e.g., creating a Storage Account, deleting a VM, assigning RBAC, changing firewall rules. Governed by ARM RBAC `actions` and Resource Locks.
- **Data Plane:** Interacts with the **data/capabilities inside** an already provisioned resource directly via its service endpoint (e.g., `https://mystorage.blob.core.windows.net`) — uploading a blob, running a SQL `SELECT`, reading a Key Vault secret, pushing a Docker image to ACR. Governed by RBAC `dataActions` (e.g., `Storage Blob Data Contributor`) or service-native auth (SAS, SQL logins).
*(Note: Resource Locks ONLY enforce Control Plane operations; a `CanNotDelete` lock on a Storage Account stops deleting the account, NOT deleting blobs inside it!)*

---

### Q9. When should an organization create a NEW Subscription vs. a NEW Resource Group?
**Answer:**
Create a **new Subscription** when you need:
- Hard **billing/invoice separation** (different business units, clients, or Prod vs. Non-Prod budgets).
- Independent **ARM API rate limits** and **service quotas** (e.g., separate vCPU/NIC quotas so Dev load tests never starve Prod).
- Strict **blast-radius & security isolation** (e.g., PCI-DSS regulated workload or Sandbox environment).

Create a **new Resource Group** within an existing subscription when resources share the **same deployment lifecycle, team ownership, and security boundary** (e.g., `rg-checkout-api-prod` holding the App Service, Redis cache, and Application Insights for one microservice).

---

### Q10. Why would you use Azure Resource Graph instead of running `az resource list` in a loop across 50 subscriptions?
**Answer:**
`az resource list` sends live paginated REST queries to ARM per subscription, quickly hitting **ARM read throttling (`12,000 reads/hour`)** and taking minutes across 50+ subscriptions. **Azure Resource Graph** maintains a continuously indexed, globally replicated read-only catalog of ARM resource properties queried via **KQL** (`az graph query` or Portal Resource Graph Explorer). It returns cross-subscription inventory, tag compliance, and orphaned resource reports in **sub-second latency** without burning ARM throttling quotas.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
