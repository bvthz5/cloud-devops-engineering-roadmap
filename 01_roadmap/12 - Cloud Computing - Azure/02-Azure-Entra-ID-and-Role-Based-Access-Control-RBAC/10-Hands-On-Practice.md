# 10 - Hands-On Practice: Entra ID, Custom RBAC Role & Secretless Managed Identity Demo Project

> **Demo Project Objective:** Implement a complete **Zero-Trust Identity Pipeline** — create an Entra ID Security Group, author and deploy a least-privilege **Custom RBAC Role** in JSON (`VM Restart Operator`), provision an **Azure Key Vault (RBAC authorization mode)** + **User-Assigned Managed Identity**, attach it to an Azure VM, and fetch a production secret live via the **Azure IMDS endpoint (`169.254.169.254`)** with zero hardcoded passwords or API keys!

---

## 🏗️ Demo Project Architecture

```text
Microsoft Entra ID Tenant
 ├── Security Group: sg-vm-operators ──► Custom RBAC Role: "VM Start-Restart Operator"
 └── User-Assigned Managed Identity: uami-secretless-app
       │                                      │
       │ Attached to VM                       │ Assigned RBAC Role:
       ▼                                      │ "Key Vault Secrets User"
  Azure VM (vm-imds-demo)                     ▼
   └── curl 169.254.169.254 ──► JWT ──► Azure Key Vault (kv-zerotrust-<rand>)
                                         └── Secret: "DatabaseConnectionString"
```

---

## 🖥️ Part 1: Azure Portal Walkthrough (Entra ID, Custom Role & Key Vault RBAC)

### Step 1: Inspect Microsoft Entra ID & Create a Security Group
1. In **Azure Portal**, search **`Microsoft Entra ID`** in the Global Search Bar.
2. In the left blade, select **`Manage` → `Groups`** → click **`+ New group`**:
   - **Group type:** `Security`
   - **Group name:** `sg-vm-operators-lab`
   - **Membership type:** `Assigned`
   - Click **`No members selected`** → add your test user (or yourself) → click **`Create`**.
3. Notice how in **Azure Portal → Resource Groups → `rg-identity-lab` → `Access control (IAM)`**, you can click **`+ Add` → `Add custom role`** or **`Add role assignment`** to assign roles directly to this Security Group (never to individual users in production!).

### Step 2: Check Privileged Identity Management (PIM) Location in Portal
1. Search **`Microsoft Entra Privileged Identity Management`** in Global Search.
2. Under **Manage**, notice the two distinct scopes:
   - **Microsoft Entra roles** (directory roles like `Global Administrator`, `User Administrator`)
   - **Azure resources** (subscription/RG RBAC roles like `Owner`, `Contributor`)
3. *(Requires Entra ID P2 license to activate eligibility rules; in Free tier you can still inspect the UI and configure RBAC + Managed Identities fully!)*

---

## 💻 Part 2: Complete Azure CLI End-to-End Implementation

### Step 1: Set Up Resource Group & Variables
```bash
RG="rg-identity-zerotrust-lab"
LOC="eastus"
RAND=$RANDOM
SUB_ID=$(az account show --query id -o tsv)
KV_NAME="kv-zt-lab-${RAND}"
UAMI_NAME="uami-secretless-app"

az group create --name "$RG" --location "$LOC" --tags Environment=Lab Module=02-Identity
```

### Step 2: Create a Custom Least-Privilege RBAC Role (`VM Start-Restart Operator`)
Suppose Level-1 Support needs permission to **view and restart VMs**, but must **NEVER** delete VMs, modify NSGs, or create new compute resources. Create `vm-restart-role.json`:

```bash
cat <<EOF > vm-restart-role.json
{
  "Name": "VM Start-Restart Operator (Lab)",
  "IsCustom": true,
  "Description": "Can monitor and restart VMs in rg-identity-zerotrust-lab without create/delete rights.",
  "Actions": [
    "Microsoft.Compute/virtualMachines/read",
    "Microsoft.Compute/virtualMachines/start/action",
    "Microsoft.Compute/virtualMachines/restart/action",
    "Microsoft.Compute/virtualMachines/instanceView/read",
    "Microsoft.Resources/subscriptions/resourceGroups/read"
  ],
  "NotActions": [],
  "DataActions": [],
  "NotDataActions": [],
  "AssignableScopes": [
    "/subscriptions/${SUB_ID}/resourceGroups/${RG}"
  ]
}
EOF

# 1. Deploy the Custom RBAC Role definition
az role definition create --role-definition vm-restart-role.json

# 2. Verify the custom role exists
az role definition list --custom-role-only true \
  --query "[?roleName=='VM Start-Restart Operator (Lab)'].{Name:roleName, Actions:permissions[0].actions}" \
  -o json
```

### Step 3: Create an Entra ID Security Group & Assign the Custom Role
```bash
# 1. Create Entra ID Security Group
GROUP_ID=$(az ad group create \
  --display-name "sg-vm-operators-lab" \
  --mail-nickname "sg-vm-operators-lab-${RAND}" \
  --query id -o tsv)

# 2. Assign our Custom Role to the Security Group scoped strictly to our RG
az role assignment create \
  --assignee-object-id "$GROUP_ID" \
  --assignee-principal-type Group \
  --role "VM Start-Restart Operator (Lab)" \
  --scope "/subscriptions/${SUB_ID}/resourceGroups/${RG}"

# 3. Verify the role assignment
az role assignment list --resource-group "$RG" --output table
```

### Step 4: Provision Key Vault (Azure RBAC Mode) & Store a Secret
```bash
# 1. Create Azure Key Vault using modern Azure RBAC authorization (NOT legacy Access Policies!)
az keyvault create \
  --name "$KV_NAME" \
  --resource-group "$RG" \
  --location "$LOC" \
  --enable-rbac-authorization true

KV_ID=$(az keyvault show --name "$KV_NAME" --resource-group "$RG" --query id -o tsv)

# 2. Grant YOURSELF "Key Vault Secrets Officer" so you can seed the initial secret
MY_OID=$(az ad signed-in-user show --query id -o tsv)
az role assignment create \
  --assignee-object-id "$MY_OID" \
  --assignee-principal-type User \
  --role "Key Vault Secrets Officer" \
  --scope "$KV_ID"

# Wait ~20 seconds for RBAC propagation, then create a secret
sleep 20
az keyvault secret set \
  --vault-name "$KV_NAME" \
  --name "DatabaseConnectionString" \
  --value "Server=tcp:prod-sql.database.windows.net,1433;Database=Orders;Authentication=Active Directory Managed Identity;"
```

### Step 5: Create User-Assigned Managed Identity & Grant Least-Privilege Read Access
```bash
# 1. Create User-Assigned Managed Identity (independent lifecycle!)
az identity create --name "$UAMI_NAME" --resource-group "$RG" --location "$LOC"

UAMI_ID=$(az identity show --name "$UAMI_NAME" --resource-group "$RG" --query id -o tsv)
UAMI_PRINCIPAL_ID=$(az identity show --name "$UAMI_NAME" --resource-group "$RG" --query principalId -o tsv)
UAMI_CLIENT_ID=$(az identity show --name "$UAMI_NAME" --resource-group "$RG" --query clientId -o tsv)

echo "UAMI Client ID: $UAMI_CLIENT_ID"

# 2. Grant ONLY "Key Vault Secrets User" (Read-Only secret access, zero write/delete!)
az role assignment create \
  --assignee-object-id "$UAMI_PRINCIPAL_ID" \
  --assignee-principal-type ServicePrincipal \
  --role "Key Vault Secrets User" \
  --scope "$KV_ID"
```

### Step 6: Deploy an Ubuntu VM Attached to the UAMI & Fetch Secret via IMDS!
```bash
# 1. Deploy small burstable VM with our User-Assigned Managed Identity attached
az vm create \
  --resource-group "$RG" \
  --name "vm-imds-demo" \
  --image Ubuntu2404 \
  --size Standard_B1s \
  --admin-username azureuser \
  --generate-ssh-keys \
  --assign-identity "$UAMI_ID"

# 2. Run a remote command INSIDE the VM using az vm run-command (zero SSH port needed!)
az vm run-command invoke \
  --resource-group "$RG" \
  --name "vm-imds-demo" \
  --command-id RunShellScript \
  --scripts "
    TOKEN=\$(curl -s -H 'Metadata: true' \
      'http://169.254.169.254/metadata/identity/oauth2/token?api-version=2018-02-01&resource=https://vault.azure.net&client_id=${UAMI_CLIENT_ID}' \
      | python3 -c 'import sys,json; print(json.load(sys.stdin)[\"access_token\"])')

    echo '=== Fetching Secret Passwordlessly from Key Vault ==='
    curl -s -H \"Authorization: Bearer \$TOKEN\" \
      \"https://${KV_NAME}.vault.azure.net/secrets/DatabaseConnectionString?api-version=7.4\"
  "
```

✅ **Expected Output:**
Key Vault returns the JSON payload containing `"value": "Server=tcp:prod-sql.database.windows.net..."` — **authenticated purely through hardware-backed Entra ID Managed Identity with ZERO secrets stored on the VM!**

---

## 🧹 Part 3: Cleanup

```bash
# 1. Delete Role Assignment & Custom Role Definition
az role assignment delete --assignee "$GROUP_ID" --role "VM Start-Restart Operator (Lab)" --scope "/subscriptions/${SUB_ID}/resourceGroups/${RG}"
az role definition delete --name "VM Start-Restart Operator (Lab)"

# 2. Delete Entra ID Security Group
az ad group delete --group "$GROUP_ID"

# 3. Delete Resource Group (removes VM, NIC, Disk, UAMI, and Key Vault)
az group delete --name "$RG" --yes --no-wait

# 4. Optional: Purge soft-deleted Key Vault if you wish to reuse the exact name immediately
# az keyvault purge --name "$KV_NAME" --location "$LOC"
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
