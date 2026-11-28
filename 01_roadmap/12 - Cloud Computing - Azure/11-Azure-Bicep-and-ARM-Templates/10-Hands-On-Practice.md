# 10 - Hands-On Practice: Modular Bicep 3-Tier Architecture & What-If Demo Project

> **Demo Goal:** Author, lint, preview (`what-if`), and deploy a **production-structured Modular Bicep 3-Tier Workload** containing:
> 1. **`modules/network.bicep`**: Virtual Network (`10.30.0.0/16`) with `snet-app` (delegated to App Service VNet Integration) + `snet-data` + hardened Network Security Groups (NSGs).
> 2. **`modules/storage.bicep`**: Hardened Storage Account (TLS 1.2, HTTPS-only, Public Blob Access Disabled, Blob Container).
> 3. **`modules/appservice.bicep`**: Linux App Service Plan (`B1`/`P0v3`) + Web App with **System-Assigned Managed Identity**, **Regional VNet Integration**, and RBAC (`Storage Blob Data Contributor`) to the Storage Account!
> 4. **`main.bicep` + `dev.bicepparam` + `bicepconfig.json`**: Orchestrating all modules with `what-if` change preview and optional **Private Bicep Registry (`ACR`)** publishing.

---

## 🏗️ Project Directory & Architecture

```text
bicep-3tier-demo/
├── bicepconfig.json              # Strict Bicep Linter rules
├── main.bicep                    # Root orchestrator wiring all 3 modules
├── dev.bicepparam                # Strongly-typed Dev environment parameters
└── modules/
    ├── network.bicep             # VNet + Delegated App Subnet + Data Subnet + NSG
    ├── storage.bicep             # Hardened Storage Account + Container
    └── appservice.bicep          # Linux App Service + Managed Identity + VNet Int + RBAC
```

---

## 💻 Part 1: Create the Project & Strict Linter Configuration

```bash
mkdir -p bicep-3tier-demo/modules && cd bicep-3tier-demo
az bicep version # Ensure Bicep CLI >= 0.28+ (run 'az bicep upgrade' if older)
```

### 1. `bicepconfig.json` (Enforce Security & Hygiene at Compile Time)
```json
{
  "analyzers": {
    "core": {
      "rules": {
        "no-hardcoded-location": { "level": "error" },
        "no-unused-params": { "level": "warning" },
        "outputs-should-not-contain-secrets": { "level": "error" },
        "secure-parameter-default": { "level": "error" }
      }
    }
  }
}
```

---

## 🧩 Part 2: Author the Three Reusable Bicep Modules

### 1. `modules/network.bicep` (VNet + Subnets + NSG)
```bicep
@description('Azure region for networking resources')
param location string

@description('Environment prefix (dev, stg, prod)')
param env string

@description('Common resource tags')
param tags object

resource nsgApp 'Microsoft.Network/networkSecurityGroups@2023-11-01' = {
  name: 'nsg-app-${env}'
  location: location
  tags: tags
  properties: {
    securityRules: [
      {
        name: 'Allow-HTTPS-Inbound'
        properties: {
          priority: 100
          direction: 'Inbound'
          access: 'Allow'
          protocol: 'Tcp'
          sourceAddressPrefix: '*'
          sourcePortRange: '*'
          destinationAddressPrefix: '*'
          destinationPortRange: '443'
        }
      }
    ]
  }
}

resource vnet 'Microsoft.Network/virtualNetworks@2023-11-01' = {
  name: 'vnet-3tier-${env}'
  location: location
  tags: tags
  properties: {
    addressSpace: {
      addressPrefixes: ['10.30.0.0/16']
    }
    subnets: [
      {
        name: 'snet-app-integration'
        properties: {
          addressPrefix: '10.30.1.0/26'
          networkSecurityGroup: { id: nsgApp.id }
          delegations: [
            {
              name: 'delegation-appservice'
              properties: {
                serviceName: 'Microsoft.Web/serverFarms'
              }
            }
          ]
        }
      }
      {
        name: 'snet-private-endpoints'
        properties: {
          addressPrefix: '10.30.2.0/24'
          privateEndpointNetworkPolicies: 'Disabled'
        }
      }
    ]
  }
}

output vnetId string = vnet.id
output appSubnetId string = vnet.properties.subnets[0].id
output peSubnetId string = vnet.properties.subnets[1].id
```

### 2. `modules/storage.bicep` (Hardened Storage Account + Blob Container)
```bicep
@description('Azure region')
param location string

@description('Globally unique Storage Account name (3-24 lowercase alphanumeric)')
@minLength(3)
@maxLength(24)
param storageAccountName string

@allowed(['Standard_LRS', 'Standard_ZRS', 'Standard_GRS'])
param skuName string = 'Standard_LRS'

param tags object

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageAccountName
  location: location
  tags: tags
  sku: { name: skuName }
  kind: 'StorageV2'
  properties: {
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false          // Security baseline: block anonymous blobs
    allowSharedKeyAccess: false           // Enforce Entra ID / Managed Identity auth!
    accessTier: 'Hot'
  }
}

resource blobService 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}

resource uploadsContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = {
  parent: blobService
  name: 'app-uploads'
  properties: {
    publicAccess: 'None'
  }
}

output storageId string = storage.id
output storageName string = storage.name
output blobEndpoint string = storage.properties.primaryEndpoints.blob
```

### 3. `modules/appservice.bicep` (Linux Web App + Managed Identity + VNet Integration + RBAC)
```bicep
@description('Azure region')
param location string

@description('Environment prefix')
param env string

@description('Globally unique Web App name')
param webAppName string

@allowed(['B1', 'S1', 'P0v3', 'P1v3'])
param planSku string = 'B1'

@description('Delegated Subnet ID for Regional VNet Integration')
param appSubnetId string

@description('Target Storage Account name for RBAC and App Settings')
param storageAccountName string

param tags object

// Reference existing Storage Account created by modules/storage.bicep
resource existingStorage 'Microsoft.Storage/storageAccounts@2023-05-01' existing = {
  name: storageAccountName
}

resource appPlan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: 'asp-3tier-${env}'
  location: location
  tags: tags
  kind: 'linux'
  sku: { name: planSku }
  properties: { reserved: true } // Required true for Linux plans!
}

resource webApp 'Microsoft.Web/sites@2023-12-01' = {
  name: webAppName
  location: location
  tags: tags
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: appPlan.id
    httpsOnly: true
    virtualNetworkSubnetId: appSubnetId
    vnetRouteAllEnabled: true
    siteConfig: {
      linuxFxVersion: 'PYTHON|3.11'
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      alwaysOn: true
      appSettings: [
        { name: 'STORAGE_ACCOUNT_NAME', value: storageAccountName }
        { name: 'APP_ENVIRONMENT', value: env }
      ]
    }
  }
}

// Built-in Role ID: Storage Blob Data Contributor
var blobContributorRoleId = 'ba92f5b4-2d11-453d-a403-e96b0029c9fe'

resource storageRbac 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(existingStorage.id, webApp.id, blobContributorRoleId)
  scope: existingStorage
  properties: {
    principalId: webApp.identity.principalId
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', blobContributorRoleId)
    principalType: 'ServicePrincipal'
  }
}

output webAppHostname string = webApp.properties.defaultHostName
output principalId string = webApp.identity.principalId
```

---

## 🎯 Part 3: Root Orchestrator (`main.bicep`) & Typed Parameters (`dev.bicepparam`)

### 1. `main.bicep`
```bicep
targetScope = 'resourceGroup'

@allowed(['dev', 'staging', 'prod'])
param env string

param location string = resourceGroup().location

@allowed(['B1', 'S1', 'P0v3', 'P1v3'])
param appPlanSku string = 'B1'

param costCenter string

// Deterministic globally unique suffix per Resource Group
var uniqueSuffix = take(uniqueString(resourceGroup().id), 6)
var commonTags = {
  Environment: env
  CostCenter: costCenter
  ManagedBy: 'Azure-Bicep'
}

module network './modules/network.bicep' = {
  name: 'deploy-network-${env}'
  params: {
    location: location
    env: env
    tags: commonTags
  }
}

module storage './modules/storage.bicep' = {
  name: 'deploy-storage-${env}'
  params: {
    location: location
    storageAccountName: 'st3tier${env}${uniqueSuffix}'
    skuName: env == 'prod' ? 'Standard_ZRS' : 'Standard_LRS'
    tags: commonTags
  }
}

module app './modules/appservice.bicep' = {
  name: 'deploy-appservice-${env}'
  params: {
    location: location
    env: env
    webAppName: 'app-3tier-${env}-${uniqueSuffix}'
    planSku: appPlanSku
    appSubnetId: network.outputs.appSubnetId
    storageAccountName: storage.outputs.storageName
    tags: commonTags
  }
}

output deployedWebAppUrl string = 'https://${app.outputs.webAppHostname}'
output deployedStorageName string = storage.outputs.storageName
output deployedVnetId string = network.outputs.vnetId
```

### 2. `dev.bicepparam`
```bicep
using './main.bicep'

param env = 'dev'
param appPlanSku = 'B1'
param costCenter = 'FIN-ENG-104'
```

---

## 🚀 Part 4: Lint, Preview (`What-If`), Deploy & Verify

```bash
export RG="rg-bicep-3tier-dev"
export LOCATION="eastus"

# 1. Create Resource Group
az group create --name $RG --location $LOCATION

# 2. Lint & Compile Bicep (verifies zero syntax/security linter errors)
az bicep build --file main.bicep

# 3. Preview EVERY resource to be created/changed BEFORE touching Azure (What-If!)
az deployment group what-if \
  --resource-group $RG \
  --template-file main.bicep \
  --parameters dev.bicepparam \
  --exclude-change-types NoChange Ignore

# 4. Execute Idempotent Deployment
az deployment group create \
  --name "3tier-dev-release-1" \
  --resource-group $RG \
  --template-file main.bicep \
  --parameters dev.bicepparam \
  --query "properties.outputs" -o json

# 5. Inspect Deployment in Azure Portal:
#    Resource Group -> rg-bicep-3tier-dev -> Settings -> Deployments -> Click '3tier-dev-release-1' -> Visualizer / Inputs / Outputs!
```

### Bonus: Publish Your Hardened Storage Module to a Private Bicep Registry (ACR)
```bash
# Optional: Publish modules/storage.bicep as versioned OCI artifact into your corporate ACR
# az bicep publish --file modules/storage.bicep --target br:<YOUR_ACR>.azurecr.io/bicep/modules/storage:v1.0.0
```

---

## 🧹 Part 5: Cleanup Resources
```bash
az group delete --name $RG --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
