# 08 - Troubleshooting Azure CLI, ARM & Subscriptions

> **Focus:** Diagnosing and resolving real-world Azure CLI authentication failures, Subscription/Quota errors, ARM Resource Provider registration issues, Resource Lock blocks, and Azure Policy deployment denials.

---

## 🔍 Quick Diagnostic Triage Matrix

| Error Code / Symptom | Most Likely Root Cause | First Command to Run |
| :--- | :--- | :--- |
| `SubscriptionNotFound` / `No subscriptions found` | Logged into wrong Entra ID Tenant or RBAC role missing on subscription | `az account list --all -o table` |
| `MissingSubscriptionRegistration` | ARM Resource Provider (e.g. `Microsoft.ContainerService`) not registered | `az provider show -n <ns> --query registrationState` |
| `QuotaExceeded` / `SkuNotAvailable` | Regional vCPU quota exhausted or VM SKU unavailable in target region/zone | `az vm list-usage --location <loc> -o table` |
| `ScopeLocked` | `CanNotDelete` or `ReadOnly` lock exists on resource, RG, or Subscription | `az lock list --resource-group <rg> -o table` |
| `RequestDisallowedByPolicy` | Azure Policy (`Deny`) blocked location, SKU, or missing tag | Inspect `policyAssignmentId` in error JSON + `az policy assignment show` |
| `TooManyRequests` (`HTTP 429`) | Exceeded ARM subscription read (12,000/hr) or write (1,200/hr) rate limit | Check `Retry-After` header; split workloads across subscriptions |

---

## 🚨 Issue 1: `SubscriptionNotFound` or Wrong Subscription Targeted

### Symptom
```text
ERROR: The subscription '<sub-id>' could not be found.
# OR commands deploy resources into the wrong Dev/Prod subscription!
```

### Root Cause
1. You belong to multiple **Microsoft Entra ID Tenants** (e.g., personal account + corporate directory), and `az login` defaulted to a tenant that contains no subscriptions.
2. Your local CLI cache (`~/.azure/azureProfile.json`) is pointed to an old default subscription.

### Diagnostic & Fix
```bash
# 1. Inspect current active tenant & subscription
az account show -o table

# 2. List ALL subscriptions including disabled ones across cached tenants
az account list --all -o table

# 3. Re-authenticate explicitly to the target Entra ID Tenant
az login --tenant "<TENANT_ID_OR_DOMAIN.ONMICROSOFT.COM>"

# 4. Set the exact target subscription as active context
az account set --subscription "<SUBSCRIPTION_ID>"

# 5. Clear stale tokens if MFA / Conditional Access refresh fails
az account clear && az login --tenant "<TENANT_ID>"
```

---

## 🚨 Issue 2: `MissingSubscriptionRegistration` During Deployment

### Symptom
```text
ERROR: (MissingSubscriptionRegistration) The subscription is not registered to use namespace 'Microsoft.ContainerService'.
```

### Root Cause
Brand-new Azure subscriptions do not automatically register every ARM Resource Provider (`Microsoft.ContainerService`, `Microsoft.Network`, `Microsoft.Insights`, `Microsoft.OperationalInsights`). Portal wizards auto-register them, whereas Terraform, Bicep, or CLI scripts may fail if the caller lacks `*/register/action` permission.

### Diagnostic & Fix
```bash
# 1. Check registration state of the namespace
az provider show --namespace Microsoft.ContainerService --query "registrationState" -o tsv

# 2. Register the provider and wait until it completes (~1-3 minutes)
az provider register --namespace Microsoft.ContainerService --wait

# 3. Check all unregistered providers if needed
az provider list --query "[?registrationState=='NotRegistered'].namespace" -o table
```
**Prevention:** In Terraform (`azurerm` provider), ensure `resource_provider_registrations = "core"` (or `"all"`) is configured, or pre-register required providers during Subscription Vending!

---

## 🚨 Issue 3: `QuotaExceeded` or `SkuNotAvailable` When Creating Resources

### Symptom
```text
ERROR: (QuotaExceeded) Operation could not be completed as it results in exceeding approved standardDSv5Family Cores quota. Additional details - Location: eastus, Current Limit: 10, Current Usage: 8, Additional Required: 4.
```
OR:
```text
ERROR: (SkuNotAvailable) The requested VM size 'Standard_D4s_v5' is not available in location 'eastus' for zones '1,2,3'.
```

### Root Cause
- **Free/PayG Subscriptions** start with strict regional vCPU limits (often 4–10 vCPUs per VM family).
- **Capacity / Zone Restrictions:** A specific VM SKU may have hardware capacity constraints or restrictions in a given region/subscription.

### Diagnostic & Fix
```bash
# 1. Inspect regional vCPU quota vs. current usage
az vm list-usage --location eastus --output table | grep -iE "Name|Total Regional|DSv5|BS"

# 2. Discover which SKUs are actually available (unrestricted) in your region & zones
az vm list-skus --location eastus --size Standard_D --all --output table

# 3. Find non-restricted sizes cleanly with JMESPath
az vm list-skus --location eastus --resource-type virtualMachines \
  --query "[?length(restrictions)==\`0\` && starts_with(name, 'Standard_D2')].{Name:name, Zones:locationInfo[0].zones}" \
  -o table
```
**Fix:** Either select an unrestricted region/SKU (e.g., `eastus2`, `westus2`, `Standard_D2as_v5`) OR request a quota increase via **Portal → Subscriptions → Usage + quotas → Request quota increase** (most standard vCPU quota increases are auto-approved within 2 minutes).

---

## 🚨 Issue 4: `ScopeLocked` — Cannot Modify or Delete Resource (or Storage ListKeys Fails!)

### Symptom
```text
ERROR: (ScopeLocked) The scope '/subscriptions/.../resourceGroups/rg-prod' cannot perform delete operation because following scope(s) are locked: '/subscriptions/.../resourceGroups/rg-prod'.
```
*(Or an application/admin receives `ScopeLocked` trying to read Storage Account keys or scale AKS because someone applied a `ReadOnly` lock!)*

### Root Cause
Resource Locks inherit **downward** from Subscription → Resource Group → Child Resources. Remember:
- **`CanNotDelete`** allows reads and modifications, blocks deletes.
- **`ReadOnly`** blocks **ALL `PUT`/`PATCH`/`POST`/`DELETE`** requests to ARM — including control-plane `POST` actions like listing Storage Keys or regenerating SAS tokens!

### Diagnostic & Fix
```bash
# 1. List all locks affecting a Resource Group (including inherited Subscription locks!)
az lock list --resource-group rg-prod --output table

# 2. Check Subscription-level locks too
az lock list --output table

# 3. Remove the lock (requires Owner or User Access Administrator role!)
az lock delete --name lock-prod-rg --resource-group rg-prod

# 4. Perform planned maintenance/deletion, then immediately re-apply CanNotDelete lock
az lock create --name lock-prod-rg --lock-type CanNotDelete --resource-group rg-prod
```

---

## 🚨 Issue 5: `RequestDisallowedByPolicy` During ARM / Terraform / CLI Deploy

### Symptom
```text
ERROR: (RequestDisallowedByPolicy) Resource 'stappdemo001' was disallowed by policy. Policy identifiers: '[{"policyAssignment":{"name":"Allowed-Locations","id":"/providers/Microsoft.Management/managementGroups/mg-prod/..."}}]'.
```

### Root Cause
An **Azure Policy** assigned at the Management Group, Subscription, or Resource Group scope evaluated the ARM JSON payload before provisioning and triggered a **`Deny`** effect (e.g., disallowed region, disallowed VM SKU, missing mandatory tag, or `allowBlobPublicAccess: true`).

### Diagnostic & Fix
```bash
# 1. Inspect the exact policy assignment cited in the error
az policy assignment show --name "Allowed-Locations" --scope "/subscriptions/<SUB_ID>"

# 2. Review non-compliant resources across the subscription
az policy state list \
  --filter "ComplianceState eq 'NonCompliant'" \
  --query "[].{Resource:resourceId, Policy:policyAssignmentName}" -o table

# 3. Inspect full ARM deployment failure details (for Bicep/ARM deployments)
az deployment group list --resource-group rg-prod --query "[0].name" -o tsv
az deployment operation group list --resource-group rg-prod --name "<DEPLOYMENT_NAME>" \
  --query "[?properties.provisioningState=='Failed'].properties.statusMessage"
```
**Fix:** Align your template/command with corporate policy (e.g., deploy to an allowed region, add required tags, disable public blob access). Never disable a security policy to bypass a deployment error — request a documented **Policy Exemption** with an expiration date if truly justified.

---

## 🚨 Issue 6: Azure Cloud Shell Fails to Mount Storage or Hangs

### Symptom
Cloud Shell displays `Requesting a Cloud Shell... Failed to mount file share` or `Your storage account is unreachable`.

### Root Cause
1. The Storage Account backing Cloud Shell was deleted, locked with `ReadOnly`, or had its **Firewall / Networking** changed from public access to "Selected Networks" (blocking Cloud Shell container infrastructure).
2. Browser blocks third-party cookies required by the Cloud Shell iframe.

### Fix
```bash
# Inside Cloud Shell (if accessible) — inspect current mount settings
clouddrive unmount   # Prompts to re-associate with a healthy Storage Account on next start
```
- Or in **Azure Portal → Cloud Shell toolbar → Settings (`⚙`) → Reset User Settings** to re-provision a clean File Share mount.
- Ensure the Cloud Shell Storage Account allows Azure services or uses the supported **Cloud Shell VNet isolation** deployment mode.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
