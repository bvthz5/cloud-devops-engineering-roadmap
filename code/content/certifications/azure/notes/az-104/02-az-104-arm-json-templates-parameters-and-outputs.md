# AZ-104 Prerequisites: Deploy Infrastructure with JSON ARM Templates

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Prerequisites for Azure administrators* (Declarative IaC, ARM JSON Schema, Parameters, Outputs & CLI/PowerShell Deployment Steps). *(Note: Microsoft recommends **Bicep** for new IaC projects, while AZ-104 tests reading/deploying both **ARM JSON** and **Bicep**.)*

![JSON ARM Template Structure & Deployment Lifecycle](../../../../../../assets/certifications/azure/06-az104-arm-template-lifecycle.jpg)

---

## 1. Why Use JSON ARM Templates?

- **Declarative vs Imperative:** An ARM JSON template declares **what final resources and properties** you want (*declarative*), whereas Bash/CLI/PowerShell scripts list step-by-step commands (*imperative*).
- **Idempotent:** Re-running the same unchanged ARM template makes **zero destructive changes** — Azure Resource Manager compares desired JSON vs live state, creates missing resources, updates changed properties only, and respects dependencies **in parallel**!
- **Validation & History:** ARM pre-validates templates before deploying and logs full deployment history, inputs, and outputs inside the Azure Portal.

---

## 2. Complete JSON ARM Template Anatomy (`8 Elements`)

| Element | Required? | Purpose |
|---|---|---|
| **`$schema`** | **Required** | URL of the JSON schema defining allowed template syntax for your scope |
| **`contentVersion`** | **Required** | Your template version string (e.g., `"1.0.0.0"`) for change tracking |
| **`apiProfile`** | Optional | Bundles default API versions across resource types so each resource doesn't specify one |
| **`parameters`** | Optional | Runtime inputs (**max `256` parameters** per template!). Types: `string`, `secureString`, `int`, `bool`, `object`, `secureObject`, `array` |
| **`variables`** | Optional | Computed reusable values simplifying template expressions |
| **`functions`** | Optional | User-defined custom helper functions inside the template |
| **`resources`** | **Required** | Array of actual `{resource-provider}/{resource-type}` items (e.g., `Microsoft.Storage/storageAccounts`) |
| **`outputs`** | Optional | Values returned after deployment succeeds (`condition`, `type`, `value`, `copy`) |

> **Critical Security Rule:** **NEVER** hardcode usernames, passwords, or secrets! Always declare them with **`secureString`** or **`secureObject`** — ARM blocks anyone from reading or harvesting them from deployment history afterward!

---

## 3. Step-by-Step Lab: Build, Parameterize & Deploy `azuredeploy.json`

### Step 1 — Create Parameterized Template (`azuredeploy.json`) in VS Code
*(ARM templates support `//` and `/* */` comments; format cleanly in VS Code with **`Alt + Shift + F`**.)*

```json
{
  "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentTemplate.json#",
  "contentVersion": "1.0.0.0",
  "parameters": {
    "storageName": {
      "type": "string",
      "minLength": 3,
      "maxLength": 24,
      "metadata": { "description": "Unique lowercase Storage Account name" }
    },
    "storageSKU": {
      "type": "string",
      "defaultValue": "Standard_LRS",
      "allowedValues": [
        "Standard_LRS", "Standard_GRS", "Standard_RAGRS", "Standard_ZRS",
        "Premium_LRS", "Premium_ZRS", "Standard_GZRS", "Standard_RAGZRS"
      ]
    }
  },
  "functions": [],
  "variables": {},
  "resources": [
    {
      "type": "Microsoft.Storage/storageAccounts",
      "apiVersion": "2025-01-01",
      "name": "[parameters('storageName')]",
      "tags": { "displayName": "[parameters('storageName')]" },
      "location": "[resourceGroup().location]",
      "kind": "StorageV2",
      "sku": { "name": "[parameters('storageSKU')]" },
      "properties": { "supportsHttpsTrafficOnly": true }
    }
  ],
  "outputs": {
    "storageEndpoint": {
      "type": "object",
      "value": "[reference(parameters('storageName')).primaryEndpoints]"
    }
  }
}
```

### Step 2 — Deploy via Azure CLI (`az deployment group create`)
> **Deprecation Note:** Always use **`az deployment group create`** (the older `az group deployment create` command is deprecated).

```bash
# 1. Authenticate & create target Resource Group
az login
az group create --name myResourceGroup --location eastus

# 2. Deploy parameterized ARM template cleanly
az deployment group create \
  --name addOutputs-prod \
  --resource-group myResourceGroup \
  --template-file azuredeploy.json \
  --parameters storageName=uniquestore12345 storageSKU=Standard_GRS
```

### Step 3 — Deploy via Azure PowerShell (`New-AzResourceGroupDeployment`)
```powershell
Connect-AzAccount
New-AzResourceGroup -Name "myResourceGroup" -Location "eastus"
Set-AzDefault -ResourceGroupName "myResourceGroup"

$today = Get-Date -Format "MM-dd-yyyy"
New-AzResourceGroupDeployment `
  -Name "addOutputs-$today" `
  -TemplateFile "azuredeploy.json" `
  -storageName "uniquestore12345" `
  -storageSKU "Standard_LRS"
```

### Step 4 — Verify Validation, Constraints & Portal Outputs
1. **Test `allowedValues` protection:** Passing `-storageSKU Basic` fails pre-flight ARM validation before modifying anything!
2. **Inspect Portal History:** Open `Resource Group -> Deployments -> addOutputs -> Outputs` to see the live JSON `primaryEndpoints` returned by `[reference(parameters('storageName')).primaryEndpoints]`.
3. **Complex Modular Deployments:** Split big templates into **Linked Templates** (secured via **SAS token** when hosted in Storage) or run automatically via **Azure Pipelines / GitHub Actions**.
