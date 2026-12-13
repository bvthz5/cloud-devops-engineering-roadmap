# AZ-104 Master Command Reference: Azure CLI, AzCopy & KQL Cheat Sheet

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Complete Command-Line & Query Reference* (Authentication & Subscriptions, Resource Groups, Identity & RBAC, Storage & AzCopy, Virtual Machines, Virtual Networking, Azure Monitor & KQL).

---

## 1. Authentication, Subscriptions & Resource Groups (`Domain 1`)

```bash
# Sign in interactively or with tenant
az login
az login --tenant <TENANT_ID>

# List and switch active subscription
az account list --output table
az account show
az account set --subscription "<SUBSCRIPTION_ID_OR_NAME>"

# Create, inspect, and lock a Resource Group
az group create --name rg-az104 --location centralindia
az group list --output table
az group show --name rg-az104

# Apply a CanNotDelete or ReadOnly lock
az lock create --name lock-prod --resource-group rg-az104 --lock-type CanNotDelete
```

### Identity & RBAC (`Microsoft Entra ID`)

```bash
# Create an Entra ID user
az ad user create \
  --display-name "Test User" \
  --user-principal-name "testuser@yourdomain.com" \
  --password "Use-A-Strong-Temporary-Password"

# Assign Reader or Contributor role at Subscription or RG scope
az role assignment create \
  --assignee "user@example.com" \
  --role "Reader" \
  --scope "/subscriptions/<SUBSCRIPTION_ID>/resourceGroups/rg-az104"

# List role assignments for a scope
az role assignment list --resource-group rg-az104 --output table

# Create a custom RBAC role from JSON
az role definition create --role-definition custom-role.json
```

---

## 2. Azure Storage & `AzCopy` (`Domain 2`)

```bash
# Create a GPv2 Storage Account
az storage account create \
  --name mystorageaccount123 \
  --resource-group rg-az104 \
  --location centralindia \
  --sku Standard_LRS \
  --kind StorageV2

# List Storage Accounts & Containers using Entra ID auth (no account key needed!)
az storage account list --output table
az storage container list --account-name mystorageaccount123 --auth-mode login

# Generate a read-only Container SAS token
az storage container generate-sas \
  --account-name mystorageaccount123 \
  --name backups \
  --permissions rl \
  --expiry 2026-12-31T23:59Z \
  --https-only

# AzCopy high-speed upload, download & sync
azcopy login
azcopy copy "./backup.zip" "https://mystorageaccount123.blob.core.windows.net/backups/backup.zip?<SAS>"
azcopy copy "./logs/*" "https://mystorageaccount123.blob.core.windows.net/logs/" --recursive
azcopy sync "./data" "https://mystorageaccount123.blob.core.windows.net/data?<SAS>" --delete-destination=true
```

---

## 3. Virtual Machines, Bicep & Containers (`Domain 3`)

```bash
# List, inspect, and control VM power/billing states
az vm list --output table
az vm show --resource-group rg-az104 --name vm-az104

# Start, Stop (keeps billing!), and Deallocate (releases compute billing!)
az vm start --resource-group rg-az104 --name vm-az104
az vm stop --resource-group rg-az104 --name vm-az104
az vm deallocate --resource-group rg-az104 --name vm-az104

# Run an emergency OS command without SSH/RDP open
az vm run-command invoke -g rg-az104 -n vm-az104 --command-id RunShellScript --scripts "df -h"

# Bicep compile, decompile, preview What-If, and deploy
az bicep build --file main.bicep
az bicep decompile --file azuredeploy.json
az deployment group what-if --resource-group rg-az104 --template-file main.bicep
az deployment group create --resource-group rg-az104 --template-file main.bicep

# ACR cloud build & ACI container deploy
az acr build --registry myacr01 --image web-app:v1 .
az container create -g rg-az104 -n aci-web --image mcr.microsoft.com/azuredocs/aci-helloworld --ports 80 --dns-name-label demo-aci-99
```

---

## 4. Virtual Networking (`Domain 4`)

```bash
# Inspect VNets, Subnets, NSGs, Public IPs & NICs
az network vnet list --output table
az network vnet subnet list --resource-group rg-az104 --vnet-name vnet-az104 --output table
az network nsg list --output table
az network public-ip list --output table
az network nic list --output table

# Create Route Table & User-Defined Route (UDR)
az network route-table create --name rt-private --resource-group rg-az104 --location centralindia
az network route-table route create -g rg-az104 --route-table-name rt-private \
  --name ForceFirewall --address-prefix 0.0.0.0/0 --next-hop-type VirtualAppliance --next-hop-ip-address 10.0.1.4

# Check effective routes & NSG rules on a VM NIC
az network nic show-effective-route-table -g rg-az104 -n nic-vm01 -o table
az network nic list-effective-nsg -g rg-az104 -n nic-vm01 -o table
```

---

## 5. Azure Monitor, Activity Log & KQL (`Domain 5`)

```bash
# List supported metrics for a resource & inspect recent activity logs
az monitor metrics list-definitions --resource "<RESOURCE_ID>"
az monitor activity-log list --resource-group rg-az104 --max-events 20 --output table
```

### High-Yield `KQL` Queries (`Log Analytics Workspace`)

```kql
// 1. Verify VM Agent Heartbeats (last heartbeat per computer)
Heartbeat
| summarize LastHeartbeat = max(TimeGenerated) by Computer
| order by LastHeartbeat asc

// 2. Average CPU utilization per VM over the last 24 hours
Perf
| where TimeGenerated > ago(24h)
| where ObjectName == "Processor" and CounterName == "% Processor Time"
| summarize AvgCPU = avg(CounterValue) by Computer, bin(TimeGenerated, 1h)
| order by AvgCPU desc

// 3. Find HTTP 5xx server failures in App Service / App Insights
AppRequests
| where TimeGenerated > ago(1h) and ResultCode >= 500
| project TimeGenerated, Name, Url, ResultCode, DurationMs
| top 20 by TimeGenerated desc
```
