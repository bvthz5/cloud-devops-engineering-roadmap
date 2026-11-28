# 08 - Troubleshooting Azure Entra ID, RBAC & Managed Identities

> **Focus:** Diagnosing and resolving production RBAC `AuthorizationFailed` errors, Control Plane vs. Data Plane permission gaps, Deny Assignments, Managed Identity IMDS failures, and Service Principal token/secret issues.

---

## 🔍 Quick Diagnostic Triage Matrix

| Error Message / HTTP Code | Most Likely Root Cause | Immediate Diagnostic Check |
| :--- | :--- | :--- |
| `AuthorizationFailed` (`403`) on ARM API | Missing RBAC `actions` at target scope, or role cached in stale JWT token | `az role assignment list --assignee <id> --all -o table` |
| `AuthorizationPermissionMismatch` (`403`) on Blob / Key Vault | User has `Contributor` (Control Plane) but lacks **Data Plane** role (`Storage Blob Data Reader` / `Key Vault Secrets User`) | Check IAM for `Data` roles; verify `auth-mode login` |
| `DenyAssignmentAuthorizationFailed` (`403`) | System **Deny Assignment** (e.g. Azure Blueprints, Managed App, Deployment Stack) overrides even `Owner` | Portal → Resource → **Access control (IAM)** → **Deny assignments** tab |
| `AADSTS7000215: Invalid client secret` | Service Principal client secret expired or Value vs. Secret ID confused | Check App Registration → **Certificates & secrets** expiry |
| `AADSTS50076: Multi-factor authentication required` | Conditional Access requires MFA; script using non-interactive password grant | Switch to Managed Identity, Service Principal OIDC, or `az login` |
| IMDS `400 Bad Request` (`Identity not found`) | Managed Identity not enabled on VM, or multiple UAMIs exist without specifying `client_id` | Query IMDS with explicit `client_id` / verify `az vm identity show` |

---

## 🚨 Issue 1: `Contributor` Cannot Read Blobs or Key Vault Secrets (`403 AuthorizationPermissionMismatch`)

### Symptom
A DevOps engineer has **`Owner`** or **`Contributor`** on the Resource Group, yet running `az storage blob list --auth-mode login` or `az keyvault secret show` fails with:
```text
ERROR: This request is not authorized to perform this operation using this permission.
ErrorCode: AuthorizationPermissionMismatch
```

### Root Cause
`Owner` and `Contributor` grant **`actions: ["*"]`** (Control Plane management), **NOT `dataActions`** (Data Plane access to blobs, queues, tables, or Key Vault secrets/certificates)! Microsoft intentionally isolates Control Plane admins from reading sensitive customer data by default.

### Fix
Grant the explicit **Data Plane RBAC role** at the lowest required scope (Container, Storage Account, or Key Vault):
```bash
# 1. Grant Blob Data Plane access
STORAGE_ID=$(az storage account show -g rg-app -n stappprod01 --query id -o tsv)
az role assignment create \
  --assignee "<USER_OR_MI_OBJECT_ID>" \
  --role "Storage Blob Data Contributor" \
  --scope "$STORAGE_ID"

# 2. Grant Key Vault Secret Read access (when Key Vault uses Azure RBAC authorization model)
KV_ID=$(az keyvault show -g rg-app -n kv-app-prod01 --query id -o tsv)
az role assignment create \
  --assignee "<USER_OR_MI_OBJECT_ID>" \
  --role "Key Vault Secrets User" \
  --scope "$KV_ID"
```
*(Wait 1–5 minutes for RBAC propagation and refresh CLI token if needed!)*

---

## 🚨 Issue 2: `AuthorizationFailed` Immediately After Assigning an RBAC Role

### Symptom
You just assigned `Virtual Machine Contributor` to a user or Managed Identity, but their API calls continue failing with `403 AuthorizationFailed` for several minutes.

### Root Cause
1. **Azure RBAC Propagation Delay:** New role assignments can take up to **5–10 minutes** (occasionally up to 30 minutes for token cache refresh) to propagate globally.
2. **Cached JWT Access Token:** Entra ID access tokens are cached locally (~60–90 min TTL) and Managed Identity tokens on VMs are cached by the Azure IMDS endpoint for up to 24 hours unless refreshed.

### Diagnostic & Fix
```bash
# 1. Verify the exact role assignment exists at the expected scope
az role assignment list \
  --assignee "<USER_UPN_OR_OBJECT_ID>" \
  --scope "/subscriptions/<SUB_ID>/resourceGroups/rg-app" \
  --include-inherited \
  --output table

# 2. Inspect exact missing permission from the error message:
# Example: "...does not have authorization to perform action 'Microsoft.Network/virtualNetworks/subnets/join/action'"

# 3. For interactive users, force fresh token retrieval:
az account clear && az login

# 4. For Azure Portal users: Sign out & back in, or inspect IAM → "Check access"
```

---

## 🚨 Issue 3: Managed Identity Fails with `400 Identity not found` on VM

### Symptom
Inside an Azure VM, calling the Instance Metadata Service (IMDS) returns:
```json
{"error":"invalid_request","error_description":"Identity not found"}
```
OR:
```json
{"error":"invalid_request","error_description":"Multiple user assigned identities exist, please specify the clientId / resourceId of the identity in the token request"}
```

### Root Cause
1. No System-Assigned or User-Assigned Managed Identity is attached to the VM.
2. **Multiple User-Assigned Managed Identities** (or both System + User MI) are attached, and the application code called `DefaultAzureCredential()` or IMDS **without specifying `client_id`** — so IMDS does not know which identity token to issue!

### Diagnostic & Fix
```bash
# 1. Verify attached identities on the VM from your workstation
az vm identity show --resource-group rg-app --name vm-web-01 -o json

# 2. Test IMDS directly INSIDE the VM (note mandatory Metadata: true header!)
# For System-Assigned MI:
curl -s -H "Metadata: true" \
  "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://vault.azure.net"

# For User-Assigned MI (MUST pass client_id!):
curl -s -H "Metadata: true" \
  "http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://vault.azure.net&client_id=<UAMI_CLIENT_ID>"
```
**Application Fix:** Set environment variable `AZURE_CLIENT_ID=<UAMI_CLIENT_ID>` (or pass `ManagedIdentityCredential(client_id=...)` in Azure SDKs).

---

## 🚨 Issue 4: Custom RBAC Role Fails to Create or Exceeds Subscription Limit

### Symptom
```text
ERROR: (RoleDefinitionLimitExceeded) No more role definitions can be created.
# OR: The role definition cannot contain 'NotDataActions' without 'DataActions'...
```

### Root Cause
1. Each **Microsoft Entra ID Tenant** has a hard limit of **5,000 Custom Role Definitions** (and each Subscription has a limit of **4,000 Role Assignments**!).
2. Assigning roles directly to hundreds of individual users instead of **Entra ID Security Groups** rapidly exhausts the 4,000 role assignment limit per subscription!

### Diagnostic & Fix
```bash
# 1. Count current role assignments in your subscription (watch out for 4,000 cap!)
az role assignment list --all --query "length(@)"

# 2. Identify orphaned role assignments (deleted users/SPs showing "Identity not found")
az role assignment list --all --query "[?principalName==''].{Id:id, Role:roleDefinitionName, Scope:scope}" -o table

# 3. Audit custom roles in the tenant
az role definition list --custom-role-only true --query "[].{Name:roleName, AssignableScopes:assignableScopes}" -o table
```
**Fix:** Consolidate individual user assignments into **Entra ID Security Groups**, delete orphaned role assignments left behind by deleted Service Principals, and assign common roles at **Management Group** scope instead of repeating them across 50 Resource Groups.

---

## 🚨 Issue 5: Service Principal `AADSTS7000215` (Invalid Client Secret) in CI/CD

### Symptom
Terraform or GitHub Actions fails with:
`AADSTS7000215: Invalid client secret provided. Ensure the secret being sent in the request is the client secret value, not the client secret ID.`

### Root Cause
1. The engineer copied the **Secret ID** (UUID) from Entra ID instead of the **Secret Value** (only displayed once upon creation!).
2. The secret expired (default max 24 months).

### Fix
- **Short-term:** Generate a new secret value (never copy the Secret ID!) and update your vault/CI secret.
- **Permanent Zero-Trust Fix:** Replace client secrets completely with **Entra ID Federated Identity Credentials (OIDC)** for GitHub Actions / Azure DevOps / GitLab CI so no secret ever expires or leaks!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
