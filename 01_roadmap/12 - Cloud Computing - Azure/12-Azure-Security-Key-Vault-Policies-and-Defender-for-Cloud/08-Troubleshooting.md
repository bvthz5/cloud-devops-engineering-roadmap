# 08 - Troubleshooting Azure Security Services

> **Focus:** Field diagnostics for Key Vault `403 Forbidden` (RBAC vs. Access Policy & Firewall), Azure Policy `RequestDisallowedByPolicy` & remediation errors, WAF false positives blocking legitimate users, and Defender for Cloud / Sentinel connector issues.

---

## 🧭 Rapid Diagnostic Triage Matrix

| Error / Symptom | Most Likely Root Cause | First Diagnostic Check |
| :--- | :--- | :--- |
| **Key Vault `403 Forbidden (Caller is not authorized)`** | Missing **Data Plane RBAC role** (Subscription `Owner` has NO secret read access!) | Key Vault ➔ **Access control (IAM)** + **Access configuration** (RBAC vs. Access Policy) |
| **Key Vault `403 Forbidden (Client address is not authorized)`** | Key Vault Firewall enabled without client IP, Private Endpoint, or Trusted Services bypass | Key Vault ➔ **Networking** (`publicNetworkAccess`, IP rules, Private Endpoints) |
| **`RequestDisallowedByPolicy` on ARM/Bicep deploy** | Azure Policy `Deny` rule matched a property (region, SKU, missing tag, public access) | Read `policyAssignmentName` in error JSON or **Policy ➔ Events** |
| **Azure Policy Remediation Task fails (`AuthorizationFailed`)** | Policy Assignment's Managed Identity lacks RBAC role (`Contributor` / `Log Analytics Contributor`) | **Policy ➔ Assignments ➔ Remediation** ➔ check Managed Identity RBAC |
| **WAF blocks legitimate API JSON/file upload (`HTTP 403`)** | OWASP Managed Rule **False Positive** (e.g., rule `942430` SQLi triggered on JWT/base64 body) | Query `AzureDiagnostics` (`Category == "ApplicationGatewayFirewallLog"`) for `ruleId_s` |
| **Defender for Cloud Secure Score doesn't update immediately** | Assessment refresh cycle (~30 min to 24h) or exempt/unhealthy sub-resources | **Defender for Cloud ➔ Recommendations** ➔ check *Freshness interval* |

---

## 🔐 1. Key Vault `403 Forbidden` Even Though You Are Subscription `Owner`!

### Symptoms
You are `Owner` or `Contributor` on the Subscription, you just created a Key Vault with RBAC enabled, and running `az keyvault secret set` immediately fails with:
`ERROR: (Forbidden) Caller is not authorized to perform action on resource. Action: 'Microsoft.KeyVault/vaults/secrets/setSecret/action'`

### Root Cause
In Azure Key Vault's **RBAC Permission Model**, **Management Plane roles (`Owner`, `Contributor`) intentionally grant ZERO Data Plane permissions** to read, write, or delete secrets, keys, or certificates (separation of duties)!

### Resolution
Explicitly assign a **Key Vault Data Plane RBAC role**:
```bash
MY_OID=$(az ad signed-in-user show --query id -o tsv)
KV_ID=$(az keyvault show --name kv-sec-demo --resource-group rg-sec-demo --query id -o tsv)

# For administrators/CI pipelines managing secrets:
az role assignment create --role "Key Vault Secrets Officer" --assignee $MY_OID --scope $KV_ID

# For applications (least privilege — READ ONLY!):
az role assignment create --role "Key Vault Secrets User" --assignee <APP_MI_PRINCIPAL_ID> --scope $KV_ID
```
> **Note:** Key Vault RBAC propagation can take **15–60 seconds**; if testing immediately after assignment, wait a moment and retry.

---

## 🧱 2. Key Vault Firewall Blocking Legitimate ARM / App Service / DevOps Calls

### Symptoms
`ForbiddenByFirewall: Client address is not authorized and caller is not a trusted service.`

### Diagnosis & Resolution
1. **Enable Trusted Microsoft Services Bypass:** Allows Azure Backup, Azure Site Recovery, Disk Encryption, and ARM template deployments to reach Key Vault when the firewall is on:
   ```bash
   az keyvault update --name kv-sec-demo --resource-group rg-sec-demo --bypass AzureServices
   ```
2. **Note on Azure Pipelines / App Services:** Neither Microsoft-Hosted Azure Pipelines agents nor multi-tenant App Services are in the "Trusted Services" bypass list! For App Service, use **VNet Integration + Key Vault Private Endpoint**. For pipelines, use a **VNet-injected Self-Hosted / Managed DevOps Pool Agent**.

---

## 📜 3. Diagnosing `RequestDisallowedByPolicy` During Terraform / Bicep / Portal Deployments

### Symptoms
Deployment fails with:
`{"code": "RequestDisallowedByPolicy", "message": "Resource 'sttest123' was disallowed by policy. Policy identifiers: '[{\"policyAssignment\":{\"name\":\"deny-public-blob\"}}]'"}`

### Diagnosis & Resolution
```bash
# 1. Inspect the exact Policy Assignment & Definition details
az policy assignment show --name "deny-public-blob" --scope "/subscriptions/<SUB_ID>/resourceGroups/rg-sec-demo"

# 2. Check all non-compliant resources across the Resource Group
az policy state list --resource-group rg-sec-demo \
  --filter "ComplianceState eq 'NonCompliant'" \
  --query "[].{Resource:resourceId, Policy:policyDefinitionName, Assignment:policyAssignmentName}" -o table

# 3. Force an immediate on-demand compliance re-evaluation scan
az policy state trigger-scan --resource-group rg-sec-demo --no-wait
```
- **Fix:** Align your Bicep/Terraform property (e.g., set `allowBlobPublicAccess: false` or add required tags). Never disable the org policy; if a genuine exception exists, request a time-bound **Azure Policy Exemption** (`Waiver` or `Mitigated`) with an expiration date!

---

## 🔥 4. Troubleshooting Azure WAF False Positives (`HTTP 403` Blocking Valid Traffic)

### Symptoms
Users uploading a rich-text form, sending a cookie containing special characters, or calling a GraphQL API suddenly get `HTTP 403 Forbidden` after switching WAF from **Detection** to **Prevention** mode.

### Diagnosis (KQL in Log Analytics)
Never blindly turn off WAF or switch back to Detection mode! Query the exact offending OWASP rule ID and variable:
```kql
AzureDiagnostics
| where TimeGenerated > ago(2h)
| where Category == "ApplicationGatewayFirewallLog"
| where action_s in ("Blocked", "Matched")
| project TimeGenerated, clientIp_s, requestUri_s, ruleId_s, Message, details_matches_s
| order by TimeGenerated desc
```

### Precision Resolution
1. Identify the exact `ruleId_s` (e.g., `942430`) and parameter (`REQUEST_COOKIES:session_token` or `ARGS:html_description`).
2. Add a scoped **WAF Exclusion** targeting **only** that exact cookie/header/query argument (or a **Per-URI Policy** on that specific route) instead of globally disabling the entire SQLi rule across your whole site!

---

## 🔄 5. Soft-Deleted Key Vault & Purge Protection Lockout

### Symptoms
Attempting to delete and recreate `kv-prod-01` fails with `VaultAlreadyExists`, and `az keyvault purge` returns:
`Purge operation is not permitted because Purge Protection is enabled.`

### Root Cause & Explanation
**Purge Protection** is an **irreversible safety lock** designed to stop ransomware attackers or rogue admins from permanently wiping encryption keys (which would make CMK-encrypted SQL/Storage backups permanently unrecoverable!).
- **Resolution:** Either **recover** the original vault (`az keyvault recover --name kv-prod-01`) OR wait out the soft-delete retention period (7–90 days) OR use a new vault name (`kv-prod-02`). *Tip:* Enable Purge Protection in **Production**, but keep it off in temporary CI/sandbox labs!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
