# AZ-104 Compute & Containers (`Domain 3`): Bicep, VM Extensions, Encryption, ACR & ACA

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Domain 3: Deploy and manage Azure compute resources (20–25%)* — *Bicep & ARM Export/What-If, Moving VMs, VM Extensions & Custom Script Extension, Disk Encryption (`SSE`, `Encryption at Host`, `ADE`), Azure Container Registry (`ACR`) & Azure Container Apps (`ACA`) Configuration.*

![AZ-104 Compute Automation and Containers: Bicep, Extensions, ACR and ACA](../../../../../../assets/certifications/azure/16-az104-bicep-acr-aca-architecture.jpg)

---

## 1. Bicep, ARM Template Export & Deployment `What-If`

**In simple words:** **Bicep** is Azure's clean, concise declarative Infrastructure-as-Code language that **transpiles cleanly into standard ARM JSON** (`az bicep build`) under the hood — no verbose brackets or nested strings required!

### Bicep vs. ARM JSON Quick Reference

| Command / Operation | What It Does (`AZ-104 Exam Commands!`) |
|---|---|
| `az bicep build --file main.bicep` | Compiles Bicep into `main.json` ARM template |
| `az bicep decompile --file azuredeploy.json` | Converts existing legacy ARM JSON template into readable `.bicep` |
| `az deployment group what-if -g rg-app -f main.bicep` | **Dry-run preview** showing exact resources to `Create`, `Modify`, or `Delete` **without applying changes** *(supports both `Incremental` default & `Complete` destructive mode!)* |
| **Portal -> Export template** | Generates an instant reusable ARM JSON / Bicep snapshot from an already-configured Resource Group or VM |

### Sample Minimal Bicep File (`storage.bicep`)
```bicep
param location string = resourceGroup().location
param storageName string = 'stg${uniqueString(resourceGroup().id)}'

resource sa 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  sku: { name: 'Standard_ZRS' }
  kind: 'StorageV2'
}

output blobEndpoint string = sa.properties.primaryEndpoints.blob
```

---

## 2. Managing VMs: Moving VMs, Extensions & Disk Encryption

### Moving VMs Across Resource Groups, Subscriptions & Regions

| Move Scope | Tool / Rules (`Exam Traps!`) |
|---|---|
| **Different Resource Group / Subscription** *(Same Region)* | Portal **Move** button (`Microsoft.Compute/virtualMachines/move`). **Must move dependent resources together** (VM + NIC + Managed Disks + PIP + VNet if isolated); remove **Resource Locks** first! |
| **Different Azure Region** | Cannot use standard RG Move — use **Azure Resource Mover** (replicates VM disks/config across regions, prepares -> commits -> cleans up source) |

### VM Extensions (`Post-Deployment Automation`)
- **Custom Script Extension (`CSE`):** Downloads and executes PowerShell (`Windows`) or Bash (`Linux`) scripts right inside the VM upon provisioning (`90-minute timeout`!).
- **Desired State Configuration (`DSC`) / `cloud-init`:** Declaratively installs software/IIS/Nginx and configures OS users cleanly on first boot.
- **Run Command (`az vm run-command invoke`):** Executes emergency PowerShell/Bash troubleshooting commands through the VM Agent **even when SSH/RDP ports (`22`/`3389`) are blocked!**

### Three Azure VM Disk Encryption Modes (`Compare Carefully!`)

| Mode | Where Encryption Happens | Protects Temp/OS Cache & Key Options |
|---|---|---|
| **Server-Side Encryption (`SSE`)** *(Default)* | Physical storage hardware at rest | Always ON (`Platform-Managed Keys `PMK`` default, or `Customer-Managed Keys `CMK`` in Azure Key Vault via **Disk Encryption Set**) |
| **Encryption at Host** | **VM compute host** *before* storage transit | Encrypts **Temp Disk + OS/Data disk caches** in addition to storage at rest (`ZERO` guest CPU overhead — **Recommended!**) |
| **Azure Disk Encryption (`ADE`)** | **Inside the Guest OS** (`BitLocker` for Windows / `dm-crypt` for Linux) | Writes keys into Key Vault; requires VM Agent & memory (`>= 2 GB` Linux); **incompatible with some newer Gen2/Trusted Launch features compared to Encryption at Host** |

---

## 3. Azure Container Registry (`ACR`)

**ACR** is your private managed Docker/OCI registry hosted inside Azure (`<registryname>.azurecr.io`).

| ACR SKU | Key Capabilities (`AZ-104 Selection Rule!`) |
|---|---|
| **`Basic`** | Cost-optimized learning/dev-test registry (`10 GB` storage, limited webhooks) |
| **`Standard`** | Production capacity (`100 GB`), higher throughput & webhooks |
| **`Premium`** | **`500 GB`+**, **Geo-replication** across regions, **Private Link**, **Content Trust (image signing)** & **Customer-Managed Keys** |

### Step-by-Step: Build Images in Cloud (`ACR Tasks`) & Pull via Managed Identity
1. **Build directly in Azure without local Docker (`ACR Tasks`):**
```bash
az acr build --registry myhotelacr --image web-api:v1 .
```
2. **Secure Authentication Best Practice:** Instead of enabling the risky shared **Admin user**, attach a **Managed Identity** to AKS / ACA / App Service and grant the **`AcrPull`** RBAC role!

---

## 4. Azure Container Apps (`ACA`) Deep Configuration

**Azure Container Apps (`ACA`)** runs containerized microservices on top of managed Kubernetes (`KEDA` + `Dapr` + `Envoy`) **without exposing raw Kubernetes APIs**.

| ACA Feature | Configuration & Scaling Mechanics |
|---|---|
| **Container Apps Environment** | Secure boundary sharing a single **VNet** + **Log Analytics Workspace** across one or more Container Apps |
| **Revisions & Traffic Splitting** | Immutable snapshots created automatically when changing template config (image tag, env vars). Supports **Single Revision** vs. **Multiple Revisions** for **Blue/Green & Canary (`80% / 20%`) splits** |
| **Ingress (`Envoy`)** | `External` (public HTTPS `:443`) vs. `Internal` (VNet-only) -> handles TLS termination automatically |
| **KEDA Autoscaling Rules (`Scale-to-Zero`)** | Scales replicas **`0 -> 300`** based on **HTTP concurrent requests**, **CPU/Memory**, or **KEDA Event Triggers** (`Azure Service Bus`, `Storage Queue`, `Kafka`, `Event Hubs`) |

### Step-by-Step: Deploy & Scale an Azure Container App (`CLI`)
```bash
# 1. Create ACA Environment
az containerapp env create -n my-aca-env -g rg-containers --location eastus

# 2. Deploy app with external HTTPS ingress and HTTP KEDA scaling (0 to 10 replicas)
az containerapp create \
  --name order-api \
  --resource-group rg-containers \
  --environment my-aca-env \
  --image myhotelacr.azurecr.io/web-api:v1 \
  --target-port 80 \
  --ingress external \
  --min-replicas 0 \
  --max-replicas 10
```
