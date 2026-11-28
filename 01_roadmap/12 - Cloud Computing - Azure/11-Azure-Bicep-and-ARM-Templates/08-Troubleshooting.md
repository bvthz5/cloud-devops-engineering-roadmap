# 08 - Troubleshooting Bicep & ARM Deployments

> **Focus:** Diagnosing and resolving Bicep compilation errors, ARM deployment failures (`InvalidTemplateDeployment`, circular dependencies, `What-If` noise), scoping mismatches, and Private Registry authentication issues.

---

## 🧭 Rapid Diagnostic Triage Matrix

| Error Code / Symptom | Most Likely Cause | Immediate Diagnostic Step |
| :--- | :--- | :--- |
| **`BCP035` / `BCP036` / `BCP073`** | Missing required property, type mismatch, or invalid API version property | Hover in VS Code Bicep extension or run `az bicep build --file main.bicep` |
| **`InvalidTemplateDeployment` / `RequestDisallowedByPolicy`** | Azure Policy blocked resource (missing tag, disallowed SKU/region, public access) | Read `policyAssignmentDisplayName` in the JSON error or Deployment Operations |
| **`CircularDependencyDetected` (`BCP079`)** | Resource A references Resource B while Resource B references Resource A | Break cycle by extracting child resource (e.g., Role Assignment / Peering) or passing string ID |
| **`StorageAccountAlreadyTaken` / `VaultAlreadyExists`** | Global DNS collision or soft-deleted Key Vault holding the same name | Use `uniqueString(resourceGroup().id)` suffix or check `az keyvault list-deleted` |
| **`RoleAssignmentUpdateNotPermitted` / `RoleAssignmentExists`** | Non-deterministic `guid()` seed for RBAC Role Assignment name | Seed `guid()` strictly with `(scope.id, principalId, roleDefinitionId)` |
| **`BCP192`: Unable to restore Bicep module `br:...`** | Not logged into ACR, missing `AcrPull` RBAC, or private ACR blocked by firewall | Run `az login` / verify `AcrPull` role & `bicepconfig.json` registry alias |

---

## 🔍 1. Inspecting Deep Nested ARM Deployment Failure Details

### Symptoms
`az deployment group create` prints a vague top-level error:
`ERROR: {"status":"Failed","error":{"code":"DeploymentFailed","message":"At least one resource deployment operation failed."}}`

### Root Cause
When a Bicep file invokes child **modules**, ARM creates nested sub-deployments. The top-level error only reports that a nested deployment failed, hiding the real error inside the child operation.

### Diagnostic Commands
```bash
# 1. List all failed operations inside a Resource Group deployment (including nested modules)
az deployment operation group list \
  --resource-group rg-bicep-demo \
  --name main \
  --query "[?properties.provisioningState=='Failed'].{Resource:properties.targetResource.resourceName, Error:properties.statusMessage.error}" \
  -o json

# 2. Validate template & Azure Policy compliance BEFORE deploying
az deployment group validate \
  --resource-group rg-bicep-demo \
  --template-file main.bicep \
  --parameters main.bicepparam

# 3. Preview exact Create / Modify / Delete diff via What-If
az deployment group what-if \
  --resource-group rg-bicep-demo \
  --template-file main.bicep \
  --parameters main.bicepparam
```

---

## 🔁 2. `RoleAssignmentExists` or Non-Idempotent RBAC Re-Deployments

### Symptoms
First Bicep run succeeds, but re-running the exact same Bicep file in CI/CD fails with:
`Conflict: The role assignment already exists.` or `RoleAssignmentUpdateNotPermitted`.

### Root Cause
The `name` of a `Microsoft.Authorization/roleAssignments` resource MUST be a **deterministic GUID** derived strictly from the **Scope + Principal ID + Role Definition ID**. If you include `utcNow()` or an arbitrary string that changes across runs, ARM tries to create a second duplicate assignment for the same tuple and crashes!

### Resolution
```bicep
resource kvSecretsUserRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  // Deterministic GUID guarantees 100% idempotent re-deployments!
  name: guid(keyVault.id, webApp.id, '4633458b-17de-408a-b874-0445c86b69e6')
  scope: keyVault
  properties: {
    principalId: webApp.identity.principalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', '4633458b-17de-408a-b874-0445c86b69e6')
    principalType: 'ServicePrincipal' // Prevents Entra ID replication race errors!
  }
}
```
> **Pro Tip:** Always set `principalType: 'ServicePrincipal'` when assigning RBAC to a freshly created Managed Identity—otherwise Entra ID eventual consistency (~5–15 seconds) can trigger `PrincipalNotFound` errors!

---

## 🕸️ 3. VNet Inline Subnets Wiping Out Existing Subnets on Re-Deploy

### Symptoms
Deploying a Bicep VNet module accidentally deletes a subnet that was created separately (e.g., by AKS or a separate module), or fails with `InUseSubnetCannotBeDeleted`.

### Root Cause
Declaring subnets inside `properties.subnets: [...]` of `Microsoft.Network/virtualNetworks` treats the array as authoritative on every PUT—removing any subnet omitted from the array!
Conversely, mixing inline `subnets: [...]` AND standalone `Microsoft.Network/virtualNetworks/subnets` child resources causes race conditions and drift.

### Resolution
Pick **one** pattern consistently per VNet:
- **Recommended for modular landing zones:** Define subnets cleanly inside the VNet module when the VNet owns all subnets, OR declare subnets as standalone `parent: vnet` child resources (never mix both in the same deployment) and chain them sequentially via `dependsOn` if modifying the same VNet to prevent `AnotherOperationInProgress` HTTP `409` locks.

---

## 🔑 4. Soft-Deleted Key Vault Blocking Re-Deployment (`VaultAlreadyExists` / `Conflict`)

### Symptoms
You deleted a dev Resource Group (`az group delete`) and re-ran `az deployment group create`, which immediately fails:
`A vault with the same name already exists in deleted state.`

### Root Cause
Azure Key Vault enforces **Soft-Delete** by default (7–90 days retention). Deleting a Resource Group moves the Key Vault to a global soft-deleted state holding the name hostage.

### Resolution
```bash
# Option A: Recover the soft-deleted vault (if keeping data)
az keyvault recover --name kv-bicep-demo-123

# Option B: Permanently purge in non-production (requires Purge Protection disabled)
az keyvault purge --name kv-bicep-demo-123 --location eastus
```

---

## 🚦 5. Handling `What-If` False Positives ("Noise") in CI/CD Pipelines

### Symptoms
`az deployment group what-if` reports `Modify` on properties you never changed (e.g., `etag`, `defaultOutboundAccess`, `siteConfig.minTlsVersion` casing differences), confusing PR reviewers.

### Root Cause
ARM Resource Providers normalize or default certain properties server-side (or return read-only computed fields) differently from the template payload.

### Resolution
1. Use `--exclude-change-types NoChange Ignore Unsupported` so PR reviewers only see real `Create`, `Modify`, and `Delete` diffs:
   ```bash
   az deployment group what-if -g rg-bicep-demo -f main.bicep -p main.bicepparam \
     --exclude-change-types NoChange Ignore Unsupported
   ```
2. Keep Bicep API versions modern and match ARM's canonical casing/types in your `.bicep` properties.

---

## ⚠️ 6. Secret Leakage Warning (`BCP037` / `outputs-should-not-contain-secrets`)

### Symptoms
Bicep linter flags an error when attempting to output a Storage Account Key or Connection String from a module.

### Root Cause
ARM Deployment `outputs` are stored in **plaintext** in Azure Deployment History readable by any user with `Reader` access on the Resource Group!

### Resolution
- **Never** return keys, passwords, or `listKeys()` inside `output` blocks!
- Instead, have your Bicep module write secrets directly into **Azure Key Vault** (`Microsoft.KeyVault/vaults/secrets`) or authenticate services passwordlessly via **Managed Identity + RBAC**, and use `@secure()` decorator on all secret `param` inputs.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
