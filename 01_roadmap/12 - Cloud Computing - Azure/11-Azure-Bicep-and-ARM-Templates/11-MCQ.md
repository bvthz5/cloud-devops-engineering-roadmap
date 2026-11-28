# 11 - MCQ: Azure Bicep & ARM Templates

> **Exam Alignment:** AZ-104 (Azure Administrator), AZ-305 (Solutions Architect), and AZ-400 (DevOps Engineer).

---

#### Q1. Which command previews the exact resources that will be created, modified, or deleted by a Bicep template BEFORE actually executing the deployment?
- [ ] A) `az bicep build`
- [x] B) `az deployment group what-if`
- [ ] C) `az bicep decompile`
- [ ] D) `az group export`

<details><summary>Explanation</summary>`az deployment group what-if` calls the ARM What-If API to simulate the deployment against live Azure state and prints a color-coded Create (`+`), Modify (`~`), and Delete (`-`) diff without mutating resources.</details>

---

#### Q2. You need to write a Bicep template that creates **three new Resource Groups** and assigns Subscription-level RBAC roles to them. Which `targetScope` MUST you declare at the top of `main.bicep`?
- [ ] A) `targetScope = 'resourceGroup'`
- [x] B) `targetScope = 'subscription'`
- [ ] C) `targetScope = 'tenant'`
- [ ] D) No `targetScope` is needed

<details><summary>Explanation</summary>Resource Groups (`Microsoft.Resources/resourceGroups`) are subscription-level resources. You must set `targetScope = 'subscription'` and deploy via `az deployment sub create`.</details>

---

#### Q3. Why should you NEVER emit a Storage Account access key (`listKeys()`) or database password inside a Bicep `output` block?
- [ ] A) Bicep syntax forbids `output` values longer than 32 characters
- [x] B) ARM Deployment outputs are stored in **plaintext** in Deployment History readable by anyone with `Reader` access
- [ ] C) Outputs break `what-if` evaluations
- [ ] D) Outputs double the deployment execution time

<details><summary>Explanation</summary>ARM does not support `@secure()` outputs—every output value is saved in clear text inside Deployment History. Store secrets directly in Key Vault or use Managed Identities instead.</details>

---

#### Q4. Which Azure feature replaces legacy `Complete` deployment mode by safely tracking and cleaning up **only** the resources owned by a specific Bicep deployment (and optionally applying Deny Assignments to stop ClickOps drift)?
- [ ] A) Resource Locks
- [x] B) **Azure Deployment Stacks**
- [ ] C) Azure Blueprints
- [ ] D) Bicep Decompiler

<details><summary>Explanation</summary>**Azure Deployment Stacks** track the exact lifecycle of stack-managed resources, safely deleting or detaching unmanaged items without destroying unrelated resources in the same Resource Group, and enforce Deny Assignments (`denyWriteAndDelete`) against portal drift.</details>

---

#### Q5. Which Bicep keyword lets you reference an already-deployed Azure Key Vault or Hub VNet in another Resource Group **without** re-creating or modifying it?
- [ ] A) `import`
- [x] B) `existing`
- [ ] C) `external`
- [ ] D) `readonly`

<details><summary>Explanation</summary>Declaring `resource kv 'Microsoft.KeyVault/vaults@...' existing = { name: 'kv-shared'; scope: resourceGroup('rg-shared') }` gives read-only access to the resource's ID, properties, and `getSecret()` method.</details>

---

#### Q6. You want to share versioned, immutable corporate Bicep modules (`v1.0.0`, `v1.1.0`) across 25 engineering teams so they can reference them directly inside `module` statements (`br:...`). Which Azure service hosts a **Bicep Private Registry**?
- [ ] A) Azure Blob Storage
- [x] B) **Azure Container Registry (ACR)**
- [ ] C) Azure Key Vault
- [ ] D) Azure Artifacts NuGet Feed

<details><summary>Explanation</summary>Bicep Private Registries store modules as **OCI artifacts** inside an **Azure Container Registry (ACR)**, published via `az bicep publish` and consumed with `br:<acr>.azurecr.io/...:v1.0.0`.</details>

---

#### Q7. How do you ensure a Bicep `Microsoft.Authorization/roleAssignments` resource is **100% idempotent** across repeated CI/CD runs without throwing `RoleAssignmentExists` errors?
- [ ] A) Generate the `name` using `utcNow()`
- [x] B) Generate the `name` deterministically using `guid(targetScope.id, principalId, roleDefinitionId)`
- [ ] C) Hardcode `name: 'my-role-assignment'`
- [ ] D) Set `mode: 'Complete'`

<details><summary>Explanation</summary>Azure RBAC Role Assignments require a GUID as their resource name. Seeding `guid()` with the exact `(scope, principalId, roleDefinitionId)` tuple guarantees the exact same GUID on every run so ARM treats re-deployments cleanly as idempotent updates.</details>

---

#### Q8. What file extension links strongly-typed environment parameter values directly to a `.bicep` file via `using './main.bicep'` with full VS Code compile-time validation?
- [ ] A) `.armparams`
- [ ] B) `.tfvars`
- [x] C) `.bicepparam`
- [ ] D) `.bicep.yaml`

<details><summary>Explanation</summary>**`.bicepparam`** files declare `using './main.bicep'` and validate all parameter names, data types, and allowed values at compile time before hitting Azure.</details>

---

#### Q9. What does the `@batchSize(1)` decorator do when placed above a Bicep resource `for` loop?
- [ ] A) Limits deployment to 1 total resource and discards the rest
- [x] B) Forces ARM to deploy loop iterations **sequentially (one at a time)** instead of in parallel
- [ ] C) Retries failed deployments once
- [ ] D) Enables single-instance scaling on App Service

<details><summary>Explanation</summary>By default, Bicep resource loops execute in parallel. Adding `@batchSize(1)` serializes creation—critical when creating multiple subnets or peerings against the same VNet to avoid `AnotherOperationInProgress` (`409 Conflict`) errors.</details>

---

#### Q10. Which CLI command converts an existing legacy ARM JSON template (`template.json`) into a Bicep file?
- [ ] A) `az bicep build --file template.json`
- [x] B) `az bicep decompile --file template.json`
- [ ] C) `az bicep restore --file template.json`
- [ ] D) `az deployment group export`

<details><summary>Explanation</summary>`az bicep decompile --file template.json` performs best-effort conversion from ARM JSON into readable `.bicep` syntax (while `az bicep build` compiles `.bicep` ➔ `.json`).</details>

---

#### Q11. What decorator MUST you add to a password or API key `param` in Bicep so ARM masks the value in deployment logs and portal history?
- [ ] A) `@secret()`
- [x] B) `@secure()`
- [ ] C) `@encrypted()`
- [ ] D) `@hidden()`

<details><summary>Explanation</summary>The **`@secure()`** decorator marks `string` or `object` parameters as sensitive so ARM never logs or stores their values in deployment history.</details>

---

#### Q12. When deploying a Bicep module that grants RBAC to a **brand-new System-Assigned Managed Identity** created in the same template, which property on `roleAssignments` prevents transient Entra ID replication errors?
- [ ] A) `dependsOn: []`
- [x] B) `principalType: 'ServicePrincipal'`
- [ ] C) `delegatedManagedIdentityResourceId`
- [ ] D) `conditionVersion: '2.0'`

<details><summary>Explanation</summary>Explicitly specifying `principalType: 'ServicePrincipal'` instructs ARM to bypass immediate Entra ID graph lookup retries that otherwise fail when a newly minted Managed Identity hasn't finished global directory replication.</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
