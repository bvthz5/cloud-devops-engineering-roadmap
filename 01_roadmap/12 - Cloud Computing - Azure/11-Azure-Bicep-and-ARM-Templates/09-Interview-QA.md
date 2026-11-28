# 09 - Interview Q&A: Azure Bicep & ARM Templates

> **Focus:** Cloud Infrastructure, DevOps, and Azure Solutions Architect interview questions comparing Bicep vs. ARM JSON vs. Terraform, Deployment Modes, Deployment Stacks, Target Scopes, Private Registries, and Secret Handling.

---

### Q1: What is Azure Bicep, and why did Microsoft create it to replace raw ARM JSON templates?
**Answer:** Azure Bicep is a **Domain-Specific Language (DSL)** that transpiles cleanly into standard Azure Resource Manager (ARM) JSON templates before submission to the ARM engine.
Microsoft built Bicep because raw ARM JSON was notoriously verbose, hard to read, error-prone with complex `[concat(variables('...'))]` string expressions, and painful to modularize. Bicep delivers:
- **60–75% less boilerplate** with clean declarative syntax and full VS Code IntelliSense + type safety.
- **Day-Zero Azure Support:** Every newly released Azure API version and preview property works immediately in Bicep (no waiting weeks for third-party provider updates).
- **Automatic Dependency Resolution:** Referencing `vnet.id` inside a subnet automatically generates ARM `dependsOn` metadata—eliminating manual dependency bugs.
- **Zero External State Management:** ARM itself holds live state, eliminating `.tfstate` locking and storage-account management.

---

### Q2: Compare Azure Bicep vs. Terraform for an Enterprise Cloud Organization. When do you choose each?
**Answer:**

| Dimension | Azure Bicep | Terraform (HashiCorp / OpenTofu) |
| :--- | :--- | :--- |
| **Cloud Scope** | **Azure-native only** (plus Microsoft Graph / Kubernetes extensions) | **Multi-Cloud & SaaS** (Azure, AWS, GCP, Cloudflare, Datadog, GitHub) |
| **State Management** | **Stateless** (ARM control plane IS the live state; **Deployment Stacks** handle cleanup) | **Stateful** (`terraform.tfstate` stored in Blob Storage with leasing/locking) |
| **Day-Zero Azure Features** | **Immediate** (any ARM API version works Day 0) | Slight lag until `azurerm` provider updates (mitigated via `azapi` provider) |
| **Drift Detection & Plan** | `az deployment what-if` + **Deployment Stacks** (`denyWriteAndDelete`) | Mature `terraform plan` graph diff |
| **Best Fit** | Pure Azure shops wanting zero state overhead, Microsoft Support SLAs, and Day-0 APIs | Multi-cloud organizations or teams managing external SaaS alongside Azure |

---

### Q3: Explain the difference between `Incremental` mode, `Complete` mode, and **Azure Deployment Stacks**.
**Answer:**
- **`Incremental` Mode (Default):** Creates new resources and updates modified ones, but **leaves existing resources not defined in the template untouched**. Safe against accidental deletion, but creates orphaned resources over time.
- **`Complete` Mode (Legacy / Dangerous):** Deletes **every** resource inside the Resource Group that is not explicitly declared in the current template. Extremely risky in shared Resource Groups!
- **Azure Deployment Stacks (Modern Replacement for Complete Mode):** Tracks a curated manifest of resources managed by a specific Bicep deployment. When you remove a resource from Bicep, updating the stack cleanly deletes or detaches **only** stack-managed resources—leaving unrelated resources in the RG completely safe—AND can attach **Deny Assignments** to block manual ClickOps modifications!

---

### Q4: What are the four `targetScope` levels in Bicep, and when is each used?
**Answer:**
1. **`resourceGroup` (Default):** Deploys workload resources (VNets, VMs, Storage, App Services, SQL) into an existing Resource Group (`az deployment group create`).
2. **`subscription`:** Creates Resource Groups themselves, Subscription-level RBAC assignments, Azure Budgets, Activity Log Alerts, and Policy assignments (`az deployment sub create`).
3. **`managementGroup`:** Deploys enterprise governance (Azure Policy Definitions/Initiatives, Management Group RBAC, Landing Zone hierarchy) across dozens of subscriptions (`az deployment mg create`).
4. **`tenant`:** Root-level hierarchy operations (creating Management Groups, tenant-wide RBAC/billing governance) (`az deployment tenant create`).

---

### Q5: How do `.bicepparam` files improve over traditional ARM `parameters.json` files?
**Answer:** Traditional `parameters.json` files suffered from verbose JSON wrapping (`{"value": "..."}`) and zero compile-time validation against the target `.bicep` file.
**`.bicepparam` files** bind directly to a template via `using './main.bicep'`, providing:
- Full VS Code **IntelliSense, autocompletion, and type checking** for every required parameter.
- Support for expressions (`readEnvironmentVariable('DEPLOY_ENV')`, `loadTextContent()`, string interpolation) and clean key-value syntax (`param location = 'eastus'`).
- Easy multi-environment separation (`dev.bicepparam`, `staging.bicepparam`, `prod.bicepparam`).

---

### Q6: What is the difference between a **Bicep Private Registry (ACR)** and **Azure Template Specs**?
**Answer:**
- **Bicep Private Registry:** Uses an **Azure Container Registry (ACR)** via OCI artifacts (`az bicep publish --target br:myacr.azurecr.io/bicep/modules/vnet:v1.0`). Best for **developer-centric modular libraries** consumed inside other `.bicep` files (`module vnet 'br:...'`) with SemVer tags and CI/CD pipelines.
- **Azure Template Specs:** Stores versioned compiled ARM templates as native **ARM Resources** (`Microsoft.Resources/templateSpecs`) inside a Resource Group. Best for **Portal/RBAC self-service deployment** where ops teams click **Deploy** directly in the Azure Portal (`ts:sub/rg/specName:1.0`) without needing ACR credentials.

---

### Q7: How does the `existing` keyword work in Bicep, and why is it essential in real projects?
**Answer:** The `existing` keyword creates a **read-only reference** to a pre-existing Azure resource (in the same or a different Resource Group/Subscription) without attempting to re-create or modify it.
Common use cases:
- Referencing a central Hub VNet or Shared Key Vault (`resource kv 'Microsoft.KeyVault/vaults@2023-07-01' existing = { name: 'kv-shared'; scope: resourceGroup('rg-shared') }`).
- Passing a secret securely into a module parameter via `kv.getSecret('SqlAdminPassword')` (resolved at ARM deploy time without ever exposing the secret in Git or logs!).

---

### Q8: How do you safely pass secrets in Bicep without ever committing them to Git or leaking them in Deployment History?
**Answer:**
1. Annotate secret parameters with the **`@secure()`** decorator (`@secure() param sqlAdminPassword string`) so ARM masks values in deployment history and logs.
2. Fetch secrets directly from **Azure Key Vault** at deployment time using `existing` Key Vault + `kv.getSecret('SecretName')` (requires *"Azure Resource Manager for template deployment"* enabled on the Key Vault) or Key Vault parameter references in `.bicepparam`.
3. **Never** emit secrets, keys, or `listKeys()` in Bicep `output` blocks (ARM outputs are stored in plaintext!).

---

### Q9: What are Bicep **User-Defined Types (`type`)** and **Loops (`for`)**, and how do they harden IaC?
**Answer:**
- **User-Defined Types** let platform engineers define strict object schemas (e.g., `type subnetConfig = { name: string, addressPrefix: string, privateEndpointPolicies: 'Enabled' | 'Disabled' }`) instead of untyped `object` blobs—catching misspellings and invalid enum values at **compile time** before deployment!
- **Resource & Property Loops (`[for subnet in subnets: { ... }]`)** declaratively generate N subnets, storage containers, or role assignments from a parameter array, paired with `@batchSize(1)` when ARM requires sequential provisioning (such as creating multiple subnets on the same VNet).

---

### Q10: How do you migrate legacy manual ("ClickOps") Azure resources or existing ARM JSON templates into Bicep?
**Answer:**
- **From existing ARM JSON:** Run `az bicep decompile --file template.json` to auto-generate `.bicep` code, then refactor parameters, loops, and hardcoded names.
- **From live Azure resources:** Run `az bicep decompile-params` or use the VS Code Bicep extension command **Insert Resource** (or `az group export` ➔ `az bicep decompile`) to reverse-engineer live ARM resources into clean Bicep modules, then verify zero unintended changes using `az deployment group what-if`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
