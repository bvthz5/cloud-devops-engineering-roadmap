# 12 - Quick Revision: Azure Bicep Cheat Sheet

> **Rapid Review:** Bicep syntax, decorators, target scopes, module registries, Deployment Stacks, and essential CLI commands.

---

## 🧩 1. Core Bicep Language Anatomy

```bicep
targetScope = 'resourceGroup'              // resourceGroup | subscription | managementGroup | tenant

@description('Target environment')
@allowed(['dev', 'staging', 'prod'])       // Validation decorators: @minLength, @maxLength, @minValue, @maxValue
param env string = 'dev'

@secure()                                  // Masks secret in ARM history & logs!
param dbPassword string

var suffix = take(uniqueString(resourceGroup().id), 6)  // Deterministic unique naming
var isProd = env == 'prod'

resource existingKv 'Microsoft.KeyVault/vaults@2023-07-01' existing = {
  name: 'kv-shared-prod'
  scope: resourceGroup('rg-shared')        // Cross-RG read-only reference
}

@batchSize(1)                              // Sequential loop (prevents VNet 409 lock conflicts!)
resource subnets 'Microsoft.Network/virtualNetworks/subnets@2023-11-01' = [for s in ['app', 'db']: {
  name: 'vnet-main/snet-${s}'
  properties: { addressPrefix: s == 'app' ? '10.0.1.0/24' : '10.0.2.0/24' }
}]

module app './modules/app.bicep' = if (isProd) {        // Conditional deployment
  name: 'deploy-app'
  params: { kvSecret: existingKv.getSecret('ApiKey') }  // Deploy-time Key Vault secret fetch!
}

output appUrl string = app.outputs.hostname             // NEVER output secrets/keys!
```

---

## 🎯 2. Target Scopes & Matching CLI Commands

| `targetScope` | Typical Resources Deployed | Azure CLI Deployment Command |
| :--- | :--- | :--- |
| **`resourceGroup`** (Default) | VNets, VMs, App Service, Storage, SQL, AKS | `az deployment group create -g <RG> -f main.bicep -p dev.bicepparam` |
| **`subscription`** | Resource Groups, Budgets, Sub RBAC, Activity Alerts | `az deployment sub create -l eastus -f main.bicep` |
| **`managementGroup`** | Enterprise Azure Policies, Initiatives, MG RBAC | `az deployment mg create -m <MG_ID> -l eastus -f main.bicep` |
| **`tenant`** | Root Management Groups, Tenant Governance | `az deployment tenant create -l eastus -f main.bicep` |

---

## 📦 3. Module Sharing: Private Registry (ACR) vs. Template Specs vs. AVM

| Mechanism | Reference Syntax in Bicep | Best Use Case |
| :--- | :--- | :--- |
| **Local Relative Module** | `module net './modules/net.bicep'` | Single-repo application infrastructure |
| **Private Bicep Registry (ACR)** | `module st 'br:myacr.azurecr.io/bicep/st:v1.0.0'` | Organization-wide versioned IaC catalog (OCI artifacts) |
| **Public Azure Verified Modules (AVM)** | `module kv 'br/public:avm/res/key-vault/vault:0.9.0'` | Microsoft-maintained production-hardened open-source modules |
| **Azure Template Specs** | `module app 'ts:<subId>/<rg>/appSpec:1.0'` | Native ARM resource for Portal self-service & RBAC sharing |

---

## 🛡️ 4. Deployment Lifecycle Modes Compared

| Mode / Tool | Unlisted Existing Resources | Blocks Portal ClickOps Drift? | Production Recommendation |
| :--- | :--- | :---: | :--- |
| **`Incremental`** | Kept untouched (causes orphans over time) | No | Safe default for simple deploys |
| **`Complete`** | **Deletes ALL unlisted resources in RG!** | No | **Avoid** in shared Resource Groups |
| **Deployment Stacks** | Safely deletes/detaches **only** stack-managed items | **Yes (`denyWriteAndDelete`)** | **Recommended modern standard!** |

---

## 💻 5. Essential Bicep CLI Commands

```bash
# Install / Upgrade Bicep CLI
az bicep install && az bicep upgrade

# Compile & Lint (.bicep -> ARM .json) / Reverse-engineer (ARM .json -> .bicep)
az bicep build --file main.bicep
az bicep decompile --file legacy-template.json
az bicep format --file main.bicep

# Validate & Preview Exact Diff (What-If) BEFORE Deploying
az deployment group validate -g rg-app -f main.bicep -p prod.bicepparam
az deployment group what-if  -g rg-app -f main.bicep -p prod.bicepparam --exclude-change-types NoChange Ignore

# Deploy via Deployment Stack (Safe cleanup + Deny ClickOps)
az stack group create --name stk-app-prod -g rg-app -f main.bicep -p prod.bicepparam \
  --action-on-unmanage deleteResources --deny-settings-mode denyWriteAndDelete

# Publish Module to Private ACR Registry
az bicep publish --file modules/storage.bicep --target br:myacr.azurecr.io/bicep/modules/storage:v1.0.0
```

---

## 🚨 6. Top 5 Bicep Best Practices & Gotchas
1. **Deterministic RBAC Names:** Always name Role Assignments `guid(scope.id, principalId, roleDefId)` and set `principalType: 'ServicePrincipal'` for Managed Identities.
2. **Never Output Secrets:** ARM outputs are plaintext; use `@secure()` params + Key Vault `getSecret()`.
3. **Never Mix Inline + Child Subnets:** Pick one subnet declaration method per VNet to prevent silent subnet deletion.
4. **Use `.bicepparam` + `bicepconfig.json`:** Enforce strict linter rules as errors in CI/CD PR checks.
5. **Pair `uniqueString(resourceGroup().id)`** for globally unique Storage/Key Vault/ACR names so templates remain portable across regions and environments.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (12-Azure-Security-Key-Vault-Policies-and-Defender-for-Cloud) →](../12-Azure-Security-Key-Vault-Policies-and-Defender-for-Cloud/01-Azure-Key-Vault-Architecture-Secrets-Keys-Certificates.md) |
