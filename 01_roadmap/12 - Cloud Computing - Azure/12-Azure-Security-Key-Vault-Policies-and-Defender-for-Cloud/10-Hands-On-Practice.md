# 10 - Hands-On Practice: Key Vault RBAC, Azure Policy Deny Guardrails, Defender & WAF Demo Project

> **Demo Goal:** Build a complete defense-in-depth Azure Security lab demonstrating **four core pillars**:
> 1. **Azure Key Vault (RBAC Permission Model)** with Soft-Delete, scoped per-secret RBAC, and passwordless secret retrieval via Managed Identity.
> 2. **Azure Policy `Deny` Assignment** enforcing *"Secure transfer (HTTPS) required on Storage Accounts"* — proving that even a Subscription Owner is blocked when violating a policy!
> 3. **Microsoft Defender for Cloud** Secure Score & Recommendation inspection via CLI + Portal.
> 4. **Azure WAF Policy (OWASP 3.2 Prevention Mode + Custom Geo/Rate-Limit Rule)** ready for Application Gateway protection.

---

## 🏗️ Lab Architecture
```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│ Resource Group: rg-security-lab                                                  │
│                                                                                  │
│  1. Azure Policy Assignment [Effect: Deny]                                       │
│     • Policy: "Secure transfer to storage accounts should be enabled"            │
│     • Test A: Create HTTP Storage Account  ──▶ ❌ BLOCKED (RequestDisallowedByPolicy)
│     • Test B: Create HTTPS Storage Account ──▶ ✅ ALLOWED                        │
│                                                                                  │
│  2. Azure Key Vault (RBAC Model + Soft Delete)                                   │
│     • Assign 'Key Vault Secrets Officer' to Admin (write secret)                 │
│     • Assign 'Key Vault Secrets User' to User-Assigned MI on /secrets/DbConn ONLY│
│                                                                                  │
│  3. Azure WAF v2 Policy (Prevention Mode)                                        │
│     • Managed Rule Set: OWASP 3.2 (Blocks SQLi, XSS, LFI)                        │
│     • Custom Rule: Block /admin from non-approved IPs / Rate limit               │
│                                                                                  │
│  4. Microsoft Defender for Cloud (CSPM Secure Score + Recommendations Audit)     │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🖱️ Part 1: Azure Portal Security Foundation Click Paths

1. **Key Vault RBAC Setup:** Search **Key vaults ➔ + Create** ➔ **Access configuration**: select **Azure role-based access control (recommended)** ➔ **Networking**: disable public access (or enable Selected networks + Trusted services) ➔ After creation go to **Access control (IAM) ➔ + Add role assignment** (`Key Vault Secrets Officer` / `Key Vault Secrets User`).
2. **Azure Policy Guardrail:** Search **Policy ➔ Authoring ➔ Definitions** ➔ Filter `"Secure transfer to storage accounts"` ➔ Click **Assign** ➔ Scope to `rg-security-lab` ➔ Verify **Policy enforcement = Enabled**.
3. **Defender for Cloud:** Search **Microsoft Defender for Cloud** ➔ Inspect **Overview (Secure Score %)** ➔ **Environment settings** (toggle CSPM / Defender Plans) ➔ **Recommendations** (click any recommendation to see *Remediation steps* or *Fix* button).
4. **Web Application Firewall (WAF):** Search **Web Application Firewall policies (WAF) ➔ + Create** ➔ Policy for: *Regional WAF (Application Gateway)* ➔ Mode: **Prevention** ➔ Managed rules: **OWASP 3.2** ➔ Custom rules: Add IP/Geo/Rate-limit rule.

---

## 💻 Part 2: Complete Azure CLI Security Implementation

### Step 1: Provision Key Vault (RBAC Mode) & Per-Secret Least Privilege
```bash
# 1. Variables
export LOCATION="eastus"
export RG="rg-security-lab"
export RAND=$RANDOM
export KV="kv-seclab-$RAND"
export UAMI="mi-app-reader-$RAND"
export ST_GOOD="stsechttps$RAND"
export ST_BAD="stsechttp$RAND"
export WAF_POLICY="waf-policy-seclab-$RAND"

# 2. Create Resource Group
az group create --name $RG --location $LOCATION

# 3. Create Key Vault strictly in RBAC Permission Mode (Purge Protection off for easy lab cleanup; enable in PROD!)
az keyvault create \
  --name $KV \
  --resource-group $RG \
  --location $LOCATION \
  --enable-rbac-authorization true \
  --retention-days 7

KV_ID=$(az keyvault show --name $KV --resource-group $RG --query id -o tsv)
MY_OID=$(az ad signed-in-user show --query id -o tsv)

# 4. Notice: Before granting a Data Plane role, trying to set a secret FAILS with 403 Forbidden even as Owner!
# Now grant yourself 'Key Vault Secrets Officer' on the vault:
az role assignment create \
  --role "Key Vault Secrets Officer" \
  --assignee $MY_OID \
  --scope $KV_ID

echo "Waiting 20 seconds for RBAC propagation..." && sleep 20

# 5. Store two secrets inside Key Vault
az keyvault secret set --vault-name $KV --name "AppDbConnection" --value "Server=sql-prod;Auth=ManagedIdentity;"
az keyvault secret set --vault-name $KV --name "PayrollMasterKey" --value "TOP-SECRET-HR-KEY"

# 6. Create a User-Assigned Managed Identity and grant PER-SECRET Read-Only RBAC ONLY on 'AppDbConnection'!
MI_PRINCIPAL=$(az identity create --name $UAMI --resource-group $RG --query principalId -o tsv)

az role assignment create \
  --role "Key Vault Secrets User" \
  --assignee-object-id $MI_PRINCIPAL \
  --assignee-principal-type ServicePrincipal \
  --scope "${KV_ID}/secrets/AppDbConnection"

# Verify: $UAMI can read ONLY 'AppDbConnection' and gets 403 Forbidden on 'PayrollMasterKey'!
az role assignment list --scope "${KV_ID}/secrets/AppDbConnection" -o table
```

### Step 2: Assign Azure Policy (`Deny`) & Prove Enforcement Live
```bash
RG_ID=$(az group show --name $RG --query id -o tsv)

# 1. Look up built-in Policy Definition: "Secure transfer to storage accounts should be enabled"
POLICY_ID=$(az policy definition list \
  --query "[?displayName=='Secure transfer to storage accounts should be enabled'].id | [0]" -o tsv)

# 2. Assign the Policy in Enforce/Deny mode strictly to our lab Resource Group
az policy assignment create \
  --name "deny-insecure-http-storage" \
  --display-name "Deny Storage Accounts without HTTPS-Only" \
  --scope $RG_ID \
  --policy $POLICY_ID \
  --params '{"effect": {"value": "Deny"}}'

echo "Waiting 30 seconds for Azure Policy engine cache sync..." && sleep 30

# 3. NEGATIVE TEST: Attempt to create an INSECURE Storage Account (--https-only false)
#    EXPECTED RESULT: ❌ ERROR: RequestDisallowedByPolicy!
az storage account create \
  --name $ST_BAD \
  --resource-group $RG \
  --location $LOCATION \
  --sku Standard_LRS \
  --https-only false || echo "✅ SUCCESS: Azure Policy BLOCKED the insecure HTTP storage account!"

# 4. POSITIVE TEST: Create a COMPLIANT Storage Account (--https-only true --min-tls-version TLS1_2)
#    EXPECTED RESULT: ✅ Succeeded!
az storage account create \
  --name $ST_GOOD \
  --resource-group $RG \
  --location $LOCATION \
  --sku Standard_LRS \
  --https-only true \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false
```

### Step 3: Create an Azure WAF v2 Policy (OWASP 3.2 Prevention + Custom Attack Block Rule)
```bash
# 1. Create Regional Application Gateway WAF Policy in Prevention Mode (OWASP 3.2)
az network application-gateway waf-policy create \
  --name $WAF_POLICY \
  --resource-group $RG \
  --location $LOCATION \
  --type OWASP \
  --version 3.2

az network application-gateway waf-policy policy-setting update \
  --policy-name $WAF_POLICY \
  --resource-group $RG \
  --mode Prevention \
  --state Enabled \
  --request-body-check true \
  --max-request-body-size-in-kb 128

# 2. Add a Custom Rule blocking requests targeting '/admin' containing suspicious query payloads or bad user-agents
az network application-gateway waf-policy custom-rule create \
  --name "BlockAdminScannerBots" \
  --policy-name $WAF_POLICY \
  --resource-group $RG \
  --priority 10 \
  --rule-type MatchRule \
  --action Block

az network application-gateway waf-policy custom-rule match-condition add \
  --name "BlockAdminScannerBots" \
  --policy-name $WAF_POLICY \
  --resource-group $RG \
  --match-variables RequestUri \
  --operator Contains \
  --values "/admin" "/wp-login.php"

# 3. Inspect configured Managed + Custom Rules
az network application-gateway waf-policy show --name $WAF_POLICY --resource-group $RG \
  --query "{Mode:policySettings.mode, ManagedRules:managedRules.managedRuleSets, CustomRules:customRules[].name}" -o json
```

### Step 4: Audit Microsoft Defender for Cloud Secure Score & Top Recommendations via CLI
```bash
# 1. Check current Subscription Secure Score
az security secure-scores list \
  --query "[].{Name:displayName, CurrentScore:current, MaxScore:max, Percentage:percentage}" -o table

# 2. List Top Unhealthy Security Controls dragging down your Secure Score
az security secure-score-controls list \
  --query "[?unhealthyResourceCount > `0`].{Control:displayName, Score:current, Max:max, Unhealthy:unhealthyResourceCount}" -o table

# 3. Inspect enabled Defender Plans (CSPM, Servers, Storage, KeyVault, Containers)
az security pricing list --query "[].{Plan:name, PricingTier:pricingTier, SubPlan:subPlan}" -o table
```

---

## 🧹 Part 3: Cleanup Resources
```bash
# 1. Delete Resource Group (removes Policy Assignment, Storage, Key Vault, Managed Identity, WAF Policy)
az group delete --name $RG --yes --no-wait

# 2. (Optional) Purge soft-deleted Key Vault immediately once RG deletion completes
# az keyvault purge --name $KV --location $LOCATION
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
