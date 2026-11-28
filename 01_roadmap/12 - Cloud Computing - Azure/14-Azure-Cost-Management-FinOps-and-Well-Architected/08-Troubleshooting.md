# 08 - Troubleshooting Azure Billing Anomalies & Cost Spikes

> **Focus:** Practical runbook for diagnosing sudden Azure bill explosions, hidden egress/bandwidth charges, orphaned resources, Reservation/Savings Plan underutilization, and missing tag allocation.

---

## 🧭 Rapid Cost-Anomaly Triage Matrix

| Billing Anomaly / Symptom | Most Likely Root Cause | First Place to Investigate |
| :--- | :--- | :--- |
| **Sudden spike in `Bandwidth` / `Inter-Region Data Transfer`** | Cross-region VNet Peering, chatty microservices across AZs/regions, or Storage GRS/public downloads | Cost Analysis ➔ Group by **Meter subcategory** & **Resource** |
| **Skyrocketing `Log Analytics` / `Azure Monitor` bill** | Verbose `Debug` container logs, enabled Diagnostics on chatty NSG/Firewall, or un-sampled App Insights | Run KQL `Usage \| summarize sum(Quantity) by DataType` in LAW |
| **Paying for VMs that show `Stopped` in OS** | VM shut down *inside Guest OS* (`sudo shutdown`) instead of **Deallocated** (`az vm deallocate`)! | VM Overview: Status must say **`Stopped (deallocated)`**, NOT `Stopped` |
| **Orphaned Storage & Network charges after VM deletion** | Deleting a VM leaves behind its **OS/Data Managed Disks**, **Public IPs**, **NICs**, and **Snapshots** | Run **Azure Resource Graph** KQL orphan query |
| **Reserved Instance (RI) utilization < 80%** | VM series changed (e.g., `D_v4` ➔ `D_v5`) without exchanging RI, or RI scoped to Single Sub instead of Shared | Cost Management ➔ **Reservations ➔ Utilization** |
| **High `Untagged` spend in Cost Analysis** | Tags applied on Resource Group (RG tags do **NOT** automatically inherit to child resources!) or newly created resources | Enable **Cost Management Tag Inheritance** + Azure Policy `Modify` inherit tag |

---

## 💸 1. Unexpected Egress & Cross-Region Bandwidth Charges

### Symptoms
`Bandwidth` or `Virtual Network Peering` meter jumps by thousands of dollars overnight.

### Root Cause
1. **Cross-Region Chatty Traffic:** An App Service in `East US` querying an Azure SQL or Cosmos DB in `West US` incurs outbound inter-region egress (~$0.02/GB) plus Global VNet Peering ingress + egress fees (~$0.035/GB each way!).
2. **Public Internet Egress via NAT Gateway / Public Storage:** Heavy media/backup downloads served directly from Blob Storage instead of **Azure Front Door / CDN** (or missing Private Endpoints forcing traffic out through Azure Firewall / NAT Gateway at ~$0.045/GB processing fee!).

### Diagnosis & Resolution
1. Open **Cost Management ➔ Cost analysis** ➔ View: **CostByResource** ➔ Filter `Service name = Bandwidth` or `Virtual Network` ➔ Group by **Meter**.
2. **Co-locate** compute and databases in the **same Azure Region** (intra-region traffic inside a VNet is free; cross-AZ intra-region transfers are free for standard VNet traffic, though watch regional Peering/Private Endpoint data processing charges at scale).
3. Place **Azure Front Door** in front of static blobs and use **VNet Service Endpoints / Private Endpoints** appropriately to avoid double-hop NAT/Firewall data processing fees on huge bulk backups.

---

## 🛑 2. Paying 100% Compute Cost for "Stopped" Virtual Machines

### Symptoms
Dev teams shut down test VMs via RDP Start Menu / `sudo poweroff` every night, yet the VM compute invoice shows **730 hours/month (100% billed)**!

### Root Cause
Shutting down inside the Guest OS transitions the VM to **`Stopped`**, which **retains the underlying physical Azure host hardware allocation** and keeps billing compute every second! Only **`Stopped (deallocated)`** releases compute billing (leaving only Managed Disk storage charges).

### Diagnostic & Fix Command
```bash
# Find any VMs stuck in 'VM stopped' (still billing!) instead of 'VM deallocated'
az vm list -d --query "[?powerState=='VM stopped'].{Name:name, RG:resourceGroup, State:powerState}" -o table

# Properly deallocate VMs to stop 100% of compute charges
az vm deallocate --name vm-dev-01 --resource-group rg-dev --no-wait
```

---

## 👻 3. Hunting Hidden Orphaned Resources ("Zombie Spend")

### Symptoms
Every month, Storage and Networking bills creep higher even though no new apps were launched.

### Root Cause
Deleting a VM or AKS cluster frequently leaves behind unattached **Premium SSD Managed Disks** (billed for full provisioned size 24/7!), unattached **Standard Public IPs**, empty **App Service Plans** (you pay for the Plan even with 0 Web Apps!), and stale **Disk Snapshots**.

### Diagnostic Queries (Azure Resource Graph KQL)
```bash
# 1. Find ALL unattached Managed Disks across every subscription
az graph query -q "
resources
| where type =~ 'microsoft.compute/disks'
| where properties.diskState == 'Unattached'
| project subscriptionId, resourceGroup, name, sku=sku.name, sizeGB=properties.diskSizeGb, location
| order by toint(sizeGB) desc
" -o table

# 2. Find ALL unattached Public IP Addresses
az graph query -q "
resources
| where type =~ 'microsoft.network/publicipaddresses'
| where isnull(properties.ipConfiguration) and isnull(properties.natGateway)
| project subscriptionId, resourceGroup, name, sku=sku.name, ip=properties.ipAddress
" -o table

# 3. Find ALL EMPTY App Service Plans (Zero Web Apps deployed, still billing!)
az graph query -q "
resources
| where type =~ 'microsoft.web/serverfarms'
| where properties.numberOfSites == 0
| project subscriptionId, resourceGroup, name, sku=sku.name, location
" -o table
```

---

## 🏷️ 4. Tags Missing in Cost Analysis ("Unallocated Cost")

### Symptoms
You tagged every Resource Group with `CostCenter=FIN-201`, yet Cost Analysis shows 90% of costs under `CostCenter: (blank)`.

### Root Cause
1. By default in Azure Resource Manager, **Resource Group tags do NOT automatically propagate down to child resources**, and Cost Management historically reads tags on the individual billed resources.
2. Some meters (e.g., certain Bandwidth, Marketplace, or Reservation purchase charges) do not support native resource tags.

### Resolution
1. **Immediate Fix (Zero Redeploy):** Go to **Cost Management ➔ Configuration ➔ Tag inheritance** and toggle **ON** *Automatically apply subscription and resource group tags to child resource usage records*!
2. **Preventive Governance:** Assign Azure Policy **`Inherit a tag from the resource group if missing` (`Modify`)** and **`Require a tag on resource groups` (`Deny`)**.

---

## 📉 5. Reserved Instance (RI) Utilization Stuck Below 100%

### Symptoms
You bought 10× 1-Year Reserved Instances for `Standard_D4s_v4` in `East US`, but Utilization reports only **60%**, meaning 40% of your prepaid discount is wasted every hour!

### Root Cause & Fixes
1. **Single-Subscription Scope:** Change the Reservation scope from **Single Subscription** to **Shared** so unused RI hours automatically float across every subscription in your Enrollment/Billing Profile.
2. **Instance Size Flexibility:** Ensure **Instance Size Flexibility** is enabled so `D4s_v4` reservations automatically apply proportionally to `D2s_v4` or `D8s_v4` machines in the same VM family!
3. **Series Upgrade / Workload Migration:** If you migrated to `D_v5` or AKS/App Service, **Exchange** the Reservation for a newer series or trade into an **Azure Savings Plan for Compute** (note: check current Microsoft RI exchange/refund terms for your agreement).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
