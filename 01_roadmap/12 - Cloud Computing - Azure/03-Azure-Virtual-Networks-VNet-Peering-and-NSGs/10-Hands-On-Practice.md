# 10 - Hands-On Practice: Enterprise Hub-Spoke VNet Peering, NSGs, Azure Bastion & Private Endpoint Demo Project

> **Demo Project Objective:** Build a real-world Zero-Trust Hub-and-Spoke Azure Network from scratch — deploying a **Hub VNet (`10.0.0.0/16`)** with **Azure Bastion**, a **Spoke VNet (`10.1.0.0/16`)** with **NSGs** and a **Private Linux VM (Zero Public IP!)**, bidirectional **VNet Peering**, a **Private Endpoint + Private DNS Zone** to Azure Blob Storage, and verifying traffic end-to-end via **Azure Bastion** and **Network Watcher**!

---

## 🏗️ Demo Project Architecture

```text
┌─────────────────────────────────────────────┐       ┌──────────────────────────────────────────────────┐
│            HUB VNET (10.0.0.0/16)           │       │            SPOKE VNET (10.1.0.0/16)              │
│                                             │       │                                                  │
│  ┌───────────────────────────────────────┐  │       │  ┌────────────────────────────────────────────┐  │
│  │ AzureBastionSubnet (10.0.1.0/26)      │  │       │  │ snet-app (10.1.1.0/24) + nsg-app           │  │
│  │ • Azure Bastion (Standard SKU)        │◄─┼───────┼─►│ • vm-spoke-private (10.1.1.4 - NO Pub IP!) │  │
│  │ • TLS 443 Browser/CLI SSH Access      │  │ VNet  │  └──────────────────────┬─────────────────────┘  │
│  └───────────────────────────────────────┘  │Peering│                         │ Private DNS Resolution │
│                                             │       │  ┌──────────────────────▼─────────────────────┐  │
│  Private DNS Zone:                          │       │  │ snet-private-endpoints (10.1.2.0/24)       │  │
│  privatelink.blob.core.windows.net          │       │  │ • Private Endpoint (10.1.2.4)              │  │
│  (Linked to BOTH Hub & Spoke VNets)         │       │  │   └──► Storage Account (Public Disabled!)  │  │
└─────────────────────────────────────────────┘       └──────────────────────────────────────────────────┘
```

---

## 🖥️ Part 1: Azure Portal Walkthrough (Visual Setup Guide)

1. **Create Hub VNet:** Search **`Virtual networks`** → **`+ Create`** → Name `vnet-hub`, Region `East US`, IPv4 Address Space `10.0.0.0/16`, add Subnet `AzureBastionSubnet` (`10.0.1.0/26`).
2. **Create Spoke VNet:** Name `vnet-spoke-app`, Region `East US`, IPv4 Address Space `10.1.0.0/16`, add Subnets `snet-app` (`10.1.1.0/24`) and `snet-private-endpoints` (`10.1.2.0/24`).
3. **Establish Bidirectional VNet Peering:** Open `vnet-hub` → **`Settings` → `Peerings`** → **`+ Add`**:
   - Peering link name: `hub-to-spoke` | Remote VNet: `vnet-spoke-app` | Remote link name: `spoke-to-hub`.
   - Enable **"Allow traffic to remote virtual network"** and **"Allow traffic forwarded from remote virtual network"** on both sides. Portal creates BOTH directions automatically and transitions status to **`Connected`**!
4. **Inspect NSG & Bastion:** In `vnet-spoke-app` → `Subnets` → associate `nsg-app` with `snet-app`. Once Bastion is deployed, click your private VM `vm-spoke-private` → **`Connect` → `Connect via Bastion`** right inside your browser with zero Public IP!

---

## 💻 Part 2: Complete Azure CLI End-to-End Implementation

### Step 1: Initialize Resource Group & VNets
```bash
RG="rg-network-hubspoke-lab"
LOC="eastus"
RAND=$RANDOM
STG="stprivlab${RAND}"

az group create --name "$RG" --location "$LOC" --tags Environment=Lab Module=03-Networking

# 1. Create Hub VNet + mandatory AzureBastionSubnet (/26 minimum!)
az network vnet create \
  --resource-group "$RG" \
  --name vnet-hub \
  --address-prefixes 10.0.0.0/16 \
  --subnet-name AzureBastionSubnet \
  --subnet-prefixes 10.0.1.0/26

# 2. Create Spoke VNet + App Subnet + Private Endpoints Subnet
az network vnet create \
  --resource-group "$RG" \
  --name vnet-spoke-app \
  --address-prefixes 10.1.0.0/16 \
  --subnet-name snet-app \
  --subnet-prefixes 10.1.1.0/24

az network vnet subnet create \
  --resource-group "$RG" \
  --vnet-name vnet-spoke-app \
  --name snet-private-endpoints \
  --address-prefixes 10.1.2.0/24
```

### Step 2: Configure Bidirectional VNet Peering (`Hub ↔ Spoke`)
*(Remember: CLI requires creating BOTH peering sides!)*

```bash
HUB_ID=$(az network vnet show -g "$RG" -n vnet-hub --query id -o tsv)
SPOKE_ID=$(az network vnet show -g "$RG" -n vnet-spoke-app --query id -o tsv)

# 1. Hub -> Spoke Peering
az network vnet peering create \
  --resource-group "$RG" \
  --name hub-to-spoke \
  --vnet-name vnet-hub \
  --remote-vnet "$SPOKE_ID" \
  --allow-vnet-access \
  --allow-forwarded-traffic

# 2. Spoke -> Hub Peering
az network vnet peering create \
  --resource-group "$RG" \
  --name spoke-to-hub \
  --vnet-name vnet-spoke-app \
  --remote-vnet "$HUB_ID" \
  --allow-vnet-access \
  --allow-forwarded-traffic

# 3. Verify BOTH peerings show PeeringState = Connected
az network vnet peering list -g "$RG" --vnet-name vnet-hub --query "[].{Name:name, State:peeringState}" -o table
```

### Step 3: Create Subnet NSG with Least-Privilege Rules (Allow SSH ONLY from Bastion!)
```bash
# 1. Create NSG and attach to Spoke App Subnet
az network nsg create --resource-group "$RG" --name nsg-spoke-app

# 2. Allow SSH (22) STRICTLY from AzureBastionSubnet (10.0.1.0/26) — NEVER 0.0.0.0/0!
az network nsg rule create \
  --resource-group "$RG" \
  --nsg-name nsg-spoke-app \
  --name Allow-SSH-From-Bastion \
  --priority 100 \
  --direction Inbound \
  --access Allow \
  --protocol Tcp \
  --source-address-prefixes 10.0.1.0/26 \
  --source-port-ranges '*' \
  --destination-address-prefixes '*' \
  --destination-port-ranges 22

# 3. Associate NSG with snet-app
az network vnet subnet update \
  --resource-group "$RG" \
  --vnet-name vnet-spoke-app \
  --name snet-app \
  --network-security-group nsg-spoke-app
```

### Step 4: Deploy a Private Spoke VM (ZERO Public IP!) & Azure Bastion
```bash
# 1. Deploy Private Ubuntu VM (--public-ip-address "" ensures NO Public IP is created!)
az vm create \
  --resource-group "$RG" \
  --name vm-spoke-private \
  --image Ubuntu2404 \
  --size Standard_B1s \
  --vnet-name vnet-spoke-app \
  --subnet snet-app \
  --nsg "" \
  --public-ip-address "" \
  --admin-username azureuser \
  --generate-ssh-keys

# 2. Deploy Standard Public IP + Azure Bastion (Standard SKU supports VNet Peering & Native CLI!)
az network public-ip create \
  --resource-group "$RG" \
  --name pip-bastion-hub \
  --sku Standard \
  --allocation-method Static

# Note: Bastion takes ~5-8 minutes to provision; use --no-wait to continue Step 5 in parallel!
az network bastion create \
  --resource-group "$RG" \
  --name bastion-hub \
  --public-ip-address pip-bastion-hub \
  --vnet-name vnet-hub \
  --sku Standard \
  --enable-tunneling true \
  --no-wait
```

### Step 5: Deploy Locked-Down Storage Account + Private Endpoint + Private DNS Zone
```bash
# 1. Create Storage Account with Public Network Access DISABLED!
az storage account create \
  --name "$STG" \
  --resource-group "$RG" \
  --location "$LOC" \
  --sku Standard_LRS \
  --kind StorageV2 \
  --public-network-access Disabled \
  --allow-blob-public-access false

STG_ID=$(az storage account show -g "$RG" -n "$STG" --query id -o tsv)

# 2. Create Private Endpoint inside snet-private-endpoints targeting sub-resource "blob"
az network private-endpoint create \
  --resource-group "$RG" \
  --name pe-storage-blob \
  --vnet-name vnet-spoke-app \
  --subnet snet-private-endpoints \
  --private-connection-resource-id "$STG_ID" \
  --group-id blob \
  --connection-name conn-pe-storage

# 3. Create Azure Private DNS Zone & Link to Spoke VNet
az network private-dns zone create \
  --resource-group "$RG" \
  --name privatelink.blob.core.windows.net

az network private-dns link vnet create \
  --resource-group "$RG" \
  --name link-spoke-dns \
  --zone-name privatelink.blob.core.windows.net \
  --virtual-network "$SPOKE_ID" \
  --registration-enabled false

# 4. Create DNS Zone Group on the Private Endpoint (auto-registers the Private A Record!)
az network private-endpoint dns-zone-group create \
  --resource-group "$RG" \
  --endpoint-name pe-storage-blob \
  --name default-dns-group \
  --private-dns-zone privatelink.blob.core.windows.net \
  --zone-name blob
```

### Step 6: Verify Private DNS, NSG Effective Rules & Bastion Connectivity!
```bash
# 1. Test Private DNS Resolution directly inside vm-spoke-private (no public IP needed!)
az vm run-command invoke \
  --resource-group "$RG" \
  --name vm-spoke-private \
  --command-id RunShellScript \
  --scripts "nslookup ${STG}.blob.core.windows.net"

# Expected Output:
# ${STG}.blob.core.windows.net  canonical name = ${STG}.privatelink.blob.core.windows.net.
# Address: 10.1.2.4  (Private RFC 1918 IP inside your VNet!)

# 2. Inspect Effective Route Table on vm-spoke-private NIC (verify VNetPeering & PrivateEndpoint routes!)
NIC_NAME=$(az vm show -g "$RG" -n vm-spoke-private --query "networkProfile.networkInterfaces[0].id" -o tsv | awk -F/ '{print $NF}')
az network nic show-effective-route-table -g "$RG" -n "$NIC_NAME" -o table

# 3. Connect via Azure Bastion Native SSH Tunnel (once Bastion status is Succeeded!)
VM_ID=$(az vm show -g "$RG" -n vm-spoke-private --query id -o tsv)
az network bastion ssh \
  --name bastion-hub \
  --resource-group "$RG" \
  --target-resource-id "$VM_ID" \
  --auth-type ssh-key \
  --username azureuser \
  --ssh-key ~/.ssh/id_rsa
```

---

## 🧹 Part 3: Cleanup (Important: Azure Bastion Costs ~\$0.29/hr!)

Always delete the lab Resource Group immediately after verification so Azure Bastion does not accrue hourly charges:

```bash
az group delete --name "$RG" --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
