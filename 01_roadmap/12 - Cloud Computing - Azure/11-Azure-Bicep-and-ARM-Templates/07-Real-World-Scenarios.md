# 07 - Real-World Scenarios: Enterprise Bicep Library & Landing Zones

> **Focus:** Designing enterprise Infrastructure as Code (IaC) governance with Azure Bicep Private Registries (ACR), Azure Verified Modules (AVM), Subscription-scoped Landing Zones, and Azure Deployment Stacks.

---

## 🏛️ Scenario 1: Central Platform Team Publishing an Enterprise Bicep Module Registry

### Business Context & Constraints
A global insurance firm has 35 product squads provisioning Azure Storage, Key Vaults, App Services, and SQL Databases. Previously, each squad copied raw ARM/Bicep files from the internet, causing **38% of newly deployed resources to fail security audits** (public blobs, missing TLS 1.2, disabled Diagnostic Settings, missing FinOps tags).

### Architecture Design (Private Bicep Registry in ACR + CI Validation)
```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Platform Engineering Repo: bicep-modules-catalog                           │
│ ├── modules/storage/main.bicep     (Enforces TLS 1.2, HTTPS-only, PE)      │
│ ├── modules/keyvault/main.bicep    (Enforces RBAC, Soft-Delete, PurgeProt) │
│ └── modules/appservice/main.bicep  (Enforces MI, VNet Int, Diag Settings)  │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ PR -> Bicep Lint + PSRule for Azure + SemVer Tag
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│ Central Azure Container Registry (acrplatformbicep.azurecr.io)             │
│ • br/public:avm/...  (Azure Verified Modules upstream)                     │
│ • br:acrplatformbicep.azurecr.io/bicep/modules/storage:v2.1.0              │
│ • br:acrplatformbicep.azurecr.io/bicep/modules/keyvault:v1.4.2             │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Consumed via bicepconfig.json alias (`br/corp:...`)
                ┌───────────────┴───────────────┐
                ▼                               ▼
     Squad A (Payments)               Squad B (Claims)
     main.bicep + prod.bicepparam     main.bicep + prod.bicepparam
     (Pinned immutable v2.1.0)        (Zero raw security boilerplate!)
```

### Key Architectural Decisions
1. **Immutable Semantic Versioning (`v2.1.0`):** Application teams pin exact module versions from ACR (`br/corp:storage:v2.1.0`), preventing breaking changes while letting Platform Engineering ship security updates cleanly.
2. **Shift-Left Compliance (`bicepconfig.json` + PSRule for Azure):** Every PR runs `az bicep build` with strict linter rules (`error` level) + **PSRule for Azure** against `.bicep` files before any resource ever hits ARM.
3. **Azure Verified Modules (AVM) Alignment:** Instead of reinventing every resource from scratch, the platform wraps Microsoft's official open-source **Azure Verified Modules (`br/public:avm/res/...`)** with corporate defaults (naming conventions, Diagnostic Settings, and required tags).
4. **Outcome:** Security policy compliance for new workloads jumped from **62% to 99.4%**, and onboarding a new microservice environment dropped from **3 days to 15 minutes**.

---

## 🌐 Scenario 2: Subscription-Scoped Automated Application Landing Zone Vending

### Business Context & Constraints
Whenever a new business unit requests a new Azure workload environment, Platform Engineering needs a single, repeatable Bicep pipeline that creates **Resource Groups**, **Spoke VNet + Subnets**, **Hub-Spoke VNet Peering**, **RBAC Role Assignments**, **Diagnostic Settings**, and **Monthly Cost Budget** in one deterministic run.

### Multi-Scope Bicep Architecture
```text
targetScope = 'subscription'   (Deployment runs at Subscription scope via `az deployment sub create`)
  ├── Resource: Microsoft.Resources/resourceGroups (rg-spoke-network, rg-spoke-app, rg-spoke-data)
  ├── Resource: Microsoft.Authorization/roleAssignments (Entra Squad Group -> Contributor on rg-spoke-app)
  ├── Resource: Microsoft.Consumption/budgets ($5,000/mo alert to FinOps)
  ├── Module 1 (scope: rg-spoke-network) ──▶ Spoke VNet + NSGs + Route Table (UDR to Hub Firewall)
  ├── Module 2 (scope: rg-hub-network, subscription: sub-connectivity) ──▶ Bidirectional Hub VNet Peering
  └── Module 3 (scope: rg-spoke-app) ──▶ Key Vault + Managed Identity + App Service Plan
```

### Why Multi-Scope Bicep Excels Here
- **Cross-Subscription Module Scope:** Using `scope: resourceGroup(hubSubId, hubRgName)` lets a single Bicep orchestration cleanly create both sides of a **Hub-and-Spoke VNet Peering** without fragile bash wrapper scripts.
- **No State File Overhead:** Because Azure Resource Manager (ARM) IS the state store, there is **no Terraform `.tfstate` locking, drift storage account, or secret leakage inside state files**!

---

## 🛡️ Scenario 3: Safe Lifecycle Cleanup & Anti-Drift Governance with Azure Deployment Stacks

### Business Context & Constraints
Historically, standard ARM/Bicep `Incremental` deployments **never deleted** removed resources (leaving expensive orphaned Public IPs and NSGs behind), while `Complete` mode was dangerously destructive—wiping out unrelated resources sharing a Resource Group!

### Architecture Solution: Azure Deployment Stacks (`az stack group create`)
1. The team migrated their Bicep CI/CD pipelines from `az deployment group create` to **Azure Deployment Stacks** (`az stack group create --action-on-unmanage detachAll` or `deleteResources`).
2. **Lifecycle Tracking:** ARM records an exact inventory of every resource managed by the stack. When a developer removes a Redis cache or staging subnet from `main.bicep`, updating the Deployment Stack cleanly deletes **only** the removed stack-managed resource—never touching unmanaged resources in the same RG!
3. **Built-In Deny Assignments (`--deny-settings-mode denyWriteAndDelete`):** Automatically applies a **Deny Assignment** blocking even **Subscription Owners** from clicking around in the Azure Portal and creating manual configuration drift (ClickOps) on stack-managed production infrastructure!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Bicep Private Registries and Template Specs](./06-Bicep-Private-Registries-and-Template-Specs.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
