# 10 - Hands-On Practice: Complete Azure Foundation Setup, Portal Tour, CLI, Locks & Policy

> **Demo Project Objective:** Build a production-ready Azure Account Foundation from scratch — covering Free/PayG signup, Tenant/Subscription verification, complete Azure Portal blade walkthrough (Budgets, Quotas, Resource Graph Explorer, Cloud Shell), local Azure CLI + PowerShell authentication, tagged Resource Groups, `CanNotDelete` Resource Locks, and `Allowed Locations` Azure Policy enforcement.

---

## 🏗️ Lab Architecture

```text
Microsoft Entra ID Tenant (your-org.onmicrosoft.com)
 └── Azure Subscription (Free Trial / Pay-As-You-Go)
      ├── Cost Management Budget (\$25/month alert @ 50%, 80%, 100%)
      ├── Azure Cloud Shell (Mounted File Share in rg-cloudshell)
      └── Resource Group: rg-azure-foundation-lab (eastus)
           ├── Tags: Environment=Lab, Owner=DevOps, CostCenter=CC-001
           ├── Azure Policy: Allowed Locations = [eastus, eastus2]
           ├── Storage Account: stfoundlab<random>
           └── Resource Lock: lock-prevent-delete (CanNotDelete)
```

---

## 🛠️ Part 1: Complete Azure Account & Portal Foundation Setup (GUI Walkthrough)

### Step 1: Create Your Azure Account (Free Tier or Pay-As-You-Go)
1. Navigate to `https://azure.microsoft.com/free` and click **Start free**.
2. Sign in with your Microsoft Account (`@outlook.com` / `@gmail.com`) or Corporate Microsoft Entra ID account.
3. Complete Identity Verification via SMS phone code and Credit/Debit card verification (card is used strictly for fraud prevention — Azure will **not** auto-charge when your \$200 / 30-day credit expires unless you manually click **Upgrade to Pay-As-You-Go**).
4. Once provisioned, open **`https://portal.azure.com`**.

### Step 2: Verify Your Entra ID Tenant & Subscription in Azure Portal
1. Click the **Directories + subscriptions** gear icon (`⚙`) in the top-right Portal bar.
2. Confirm your **Current directory** (your Entra ID Tenant) and note the **Tenant ID** (`Directory ID`).
3. Use the **Global Search Bar** (shortcut: press `G + /`), type **`Subscriptions`**, and select your active subscription (`Azure subscription 1` or `Free Trial`).
4. On the Subscription Overview blade, copy your **Subscription ID** (UUID) and inspect:
   - **Left Menu → `Settings` → `Usage + quotas`**: Check your available `Total Regional vCPUs` in `East US` and `East US 2` (verify you have at least 4 vCPUs available for upcoming VM labs).
   - **Left Menu → `Settings` → `Resource providers`**: Search `Microsoft.Compute`, `Microsoft.Network`, and `Microsoft.Storage` — verify all show status **`Registered`**.

### Step 3: Set Up a Cost Management Budget (Never Get a Surprise Bill!)
1. In the Global Search Bar, search **`Cost Management`** → open **Cost Management + Billing** → select **Budgets** under Cost Management.
2. Click **`+ Add`**:
   - **Name:** `budget-learning-lab-monthly`
   - **Reset period:** `Billing month`
   - **Amount:** `25` (USD — or set to `10` for tight personal labs)
3. Click **Next** to configure **Alert conditions**:
   - Alert 1: `Actual` ≥ `50%` of budget → enter your email address.
   - Alert 2: `Actual` ≥ `80%` of budget → enter your email address.
   - Alert 3: `Forecasted` ≥ `100%` of budget → enter your email address.
4. Click **Create**. You now have automated billing protection across your entire subscription!

### Step 4: Initialize Azure Cloud Shell (Browser-Based Admin Terminal)
1. Click the **`>_` (Cloud Shell)** icon in the top-right Portal toolbar.
2. Select **Bash** (you can switch to PowerShell anytime via `pwsh`).
3. When prompted for storage, choose **Mount storage account** → select your Subscription → let Azure create a dedicated Storage Account & 5 GB File Share (costs ~\$0.30/month) OR select **No storage account required** for a free ephemeral session.
4. Once the terminal prompt appears, run:
   ```bash
   az account show --output table
   ```

---

## 💻 Part 2: Local Machine Setup — Azure CLI & Azure PowerShell

Run these commands on your workstation (Windows PowerShell, macOS Terminal, or Linux Bash):

### Option A: Azure CLI (`az`)
```bash
# 1. Verify Azure CLI installation (install via winget / brew / apt if missing)
az version

# 2. Authenticate via browser (use --use-device-code on headless machines)
az login

# 3. View all subscriptions and lock onto your learning subscription
az account list --output table
az account set --subscription "<YOUR_SUBSCRIPTION_ID_OR_NAME>"

# 4. Verify active subscription context
az account show --query "{SubName:name, SubId:id, TenantId:tenantId, State:state}" -o table
```

### Option B: Azure PowerShell (`Az` Module)
```powershell
# 1. Install Az module (one-time)
Install-Module -Name Az -Repository PSGallery -Scope CurrentUser -Force

# 2. Authenticate and set active subscription context
Connect-AzAccount
Get-AzSubscription | Format-Table Name, Id, State
Set-AzContext -Subscription "<YOUR_SUBSCRIPTION_ID_OR_NAME>"
```

---

## 🚀 Part 3: End-to-End Governance Demo (Resource Group, Tags, Policy & Locks)

### Step 1: Create a Tagged Resource Group & Sample Resource
```bash
# Set variables for clean repeatable commands
RG="rg-azure-foundation-lab"
LOC="eastus"
RAND=$RANDOM
STG="stfoundlab${RAND}"

# 1. Create Resource Group with FinOps tags
az group create \
  --name "$RG" \
  --location "$LOC" \
  --tags Environment=Lab Owner=DevOps CostCenter=CC-001

# 2. Verify tags on the Resource Group
az group show --name "$RG" --query "{Name:name, Location:location, Tags:tags}" -o json

# 3. Deploy a low-cost Standard_LRS Storage Account inside the RG
az storage account create \
  --name "$STG" \
  --resource-group "$RG" \
  --location "$LOC" \
  --sku Standard_LRS \
  --kind StorageV2 \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false
```

### Step 2: Prove That Tags Do NOT Auto-Inherit (Critical Azure Concept!)
```bash
# Notice that tags on the child Storage Account are empty unless explicitly set or enforced via Policy!
az storage account show --name "$STG" --resource-group "$RG" --query "tags" -o json
# Expected output: {}
```

### Step 3: Enforce Allowed Regions with Azure Policy (`Deny` Effect)
```bash
# Get the Resource Group scope ID
RG_ID=$(az group show --name "$RG" --query id -o tsv)

# Assign built-in Policy "Allowed locations" (Definition ID: e56962a6-4747-49cd-b67b-bf8b01975c4c)
az policy assignment create \
  --name "restrict-regions-eastus" \
  --display-name "Restrict Lab Deployments to East US Only" \
  --scope "$RG_ID" \
  --policy "e56962a6-4747-49cd-b67b-bf8b01975c4c" \
  --params '{"listOfAllowedLocations": {"value": ["eastus", "eastus2"]}}'
```

**Test the Policy Guardrail (wait ~30 seconds for policy propagation, then try deploying to `westeurope`):**
```bash
az storage account create \
  --name "stblocked${RAND}" \
  --resource-group "$RG" \
  --location "westeurope" \
  --sku Standard_LRS
```
✅ **Expected Result:** ARM rejects the request immediately with **`(RequestDisallowedByPolicy)`** — even though you are the Subscription Owner!

### Step 4: Protect Production Resources with a `CanNotDelete` Lock
```bash
# 1. Apply a CanNotDelete lock at the Resource Group level
az lock create \
  --name "lock-rg-cannot-delete" \
  --lock-type CanNotDelete \
  --resource-group "$RG" \
  --notes "Protects foundation lab resources from accidental deletion"

# 2. Verify lock is inherited down to child resources
az lock list --resource-group "$RG" -o table

# 3. Attempt to delete the Storage Account (WILL BE BLOCKED!)
az storage account delete --name "$STG" --resource-group "$RG" --yes
# Expected error: (ScopeLocked) The scope cannot perform delete operation...
```

### Step 5: Query Your Entire Tenant in Sub-Second Latency with Resource Graph Explorer
1. In **Azure Portal**, search **`Resource Graph Explorer`** (or install `az extension add --name resource-graph` in CLI).
2. Execute this KQL query:
   ```kusto
   Resources
   | where resourceGroup =~ "rg-azure-foundation-lab"
   | project name, type, location, skuName = sku.name, tags
   ```
3. Or run the exact same query via Azure CLI:
   ```bash
   az extension add --name resource-graph --yes
   az graph query -q "Resources | where resourceGroup =~ 'rg-azure-foundation-lab' | project name, type, location" -o table
   ```

---

## 🧹 Part 4: Cleanup (Avoid Ongoing Charges)

Because we applied a `CanNotDelete` lock, we must **explicitly remove the lock first** before deleting the Resource Group:

```bash
# 1. Remove the CanNotDelete lock
az lock delete --name "lock-rg-cannot-delete" --resource-group "$RG"

# 2. Remove the Policy assignment (optional — deleting the RG also removes RG-scoped assignments)
az policy assignment delete --name "restrict-regions-eastus" --scope "$RG_ID"

# 3. Delete the Resource Group and ALL contained resources cleanly
az group delete --name "$RG" --yes --no-wait

# 4. Confirm deletion progress
az group list --query "[?name=='$RG']" -o table
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
