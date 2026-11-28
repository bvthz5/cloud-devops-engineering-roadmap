# 10 - Hands-On Practice: Complete Azure VM Creation (All 7 Portal Tabs + CLI/Bicep/Terraform) & Production VMSS Demo Project

> **Flagship End-to-End Demo Project:** Master Azure Compute from zero to production!
> - **Part A:** Complete step-by-step **Azure Portal "Create a Virtual Machine" Wizard across ALL 7 Tabs** (Trusted Launch Ubuntu 24.04 + Premium SSD OS & 64 GB Data Disk + NSG + Managed Identity + Auto-Shutdown + `cloud-init` Nginx).
> - **Part B:** Equivalent **Azure CLI**, **Bicep**, and **Terraform** templates for the exact same VM.
> - **Part C:** Connecting via **SSH / Azure Bastion**, verifying **Nginx**, and partitioning/formatting/mounting the **Managed Data Disk** safely via UUID + `nofail` in `/etc/fstab`.
> - **Part D:** Scaling out into a **Zone-Redundant Production VMSS (Flexible Orchestration) behind an Azure Standard Load Balancer** with CPU Autoscaling & live load testing!

---

## 🏗️ Complete Project Architecture

```text
PART A–C (Single Hardened VM Demo)               PART D (Production Scale-Out Architecture)
┌───────────────────────────────────────┐        ┌───────────────────────────────────────────────────┐
│  rg-compute-demo (East US, Zone 1)    │        │    Azure Standard Load Balancer (Zone-Redundant)  │
│  ┌─────────────────────────────────┐  │        │    Frontend Public IP :80 → Health Probe /        │
│  │ vm-web-demo (Standard_B2s)      │  │        └───────────┬─────────────┬─────────────┬───────────┘
│  │ • Ubuntu 24.04 LTS (Gen2)       │  │                    ▼             ▼             ▼
│  │ • Trusted Launch (vTPM+SecBoot) │  │        ┌───────────────────────────────────────────────────┐
│  │ • System-Assigned MI            │  │        │  VM Scale Set (Flexible Orchestration, Zones 1-3) │
│  │ • cloud-init → Nginx (:80)      │  │        │  • Instance 1 (AZ 1) | Instance 2 (AZ 2) | ...    │
│  │ • OS Disk: Premium SSD 30 GB    │  │        │  • Autoscale: CPU > 75% (+1) | CPU < 25% (-1)     │
│  │ • Data Disk: Premium SSD 64 GB  │  │        └───────────────────────────────────────────────────┘
│  │   mounted persistently at /data │  │
│  └─────────────────────────────────┘  │
└───────────────────────────────────────┘
```

---

## 🖥️ Part A: Step-by-Step Azure Portal "Create a Virtual Machine" Wizard (All 7 Tabs!)

Open **`https://portal.azure.com`** → Global Search **`Virtual machines`** → Click **`+ Create`** → **`Azure virtual machine`**.

### Tab 1: `Basics` (Core Identity, Region, Zone, Security & Compute Size)
| Field | Value to Configure | Engineering Rationale |
| :--- | :--- | :--- |
| **Subscription** | Your active Subscription | Billing & quota boundary |
| **Resource group** | Create new → **`rg-compute-demo`** | Clean lifecycle grouping & easy one-command cleanup |
| **Virtual machine name** | **`vm-web-demo`** | Follows CAF naming convention (`vm-<workload>-<env>`) |
| **Region** | **`(US) East US`** (or `East US 2`) | Supports all 3 Availability Zones & lowest pricing |
| **Availability options** | **`Availability zone`** → Select **`Zone 1`** | Pins VM explicitly to a physical AZ datacenter |
| **Security type** | **`Trusted launch virtual machines`** | Enables **Secure Boot** & **vTPM 2.0** (free Gen2 hardening!) |
| **Image** | **`Ubuntu Server 24.04 LTS - x64 Gen2`** | Modern Long-Term Support Linux image |
| **VM architecture** | **`x64`** | Standard Intel/AMD compatibility |
| **Size** | **`Standard_B2s`** (2 vCPU, 4 GiB RAM) or **`Standard_D2s_v5`** | Cost-effective burstable (`s` = Premium SSD capable!) |
| **Authentication type** | **`SSH public key`** *(Never Password in production!)* | Cryptographically immune to SSH brute-force attacks |
| **Username** | **`azureuser`** | Avoids default `root`/`ubuntu`/`admin` scanner targets |
| **SSH public key source** | **`Generate new key pair`** → Key pair name: `vm-web-demo_key` | Azure generates RSA key & lets you download `.pem` on Create |
| **Public inbound ports** | **`Allow selected ports`** → check **`SSH (22)`**, **`HTTP (80)`**, **`HTTPS (443)`** | Demo access *(In production, choose `None` + Azure Bastion!)* |

Click **`Next : Disks >`**.

---

### Tab 2: `Disks` (OS Disk + Attach Persistent 64 GB Managed Data Disk)
1. **OS disk size:** `Image default (30 GiB)`
2. **OS disk type:** **`Premium SSD (locally-redundant storage)`** (`99.9%` single-VM SLA!)
3. **Delete with VM:** ✅ Checked (prevents orphaned disks leaking cost after VM deletion!)
4. **Key management:** `Platform-managed key (PMK)` (SSE AES-256 enabled automatically)
5. Under **Data disks**, click **`Create and attach a new disk`**:
   - **Name:** `disk-vm-web-demo-data-01`
   - **Source type:** `None (empty disk)`
   - **Size:** Click `Change size` → Select **`64 GiB (P6 - Premium SSD)`** → OK
   - **Host caching:** **`Read-only`** (best practice for app/database data disks!)
   - **Delete disk with VM:** ✅ Checked
   - Click **OK**.

Click **`Next : Networking >`**.

---

### Tab 3: `Networking` (VNet, Subnet, Standard Public IP & NSG)
1. **Virtual network:** Create new → **`vnet-compute-demo`** (`10.20.0.0/16`)
2. **Subnet:** **`snet-web`** (`10.20.1.0/24`)
3. **Public IP:** Create new → **`pip-vm-web-demo`** (SKU: **`Standard`**, Assignment: **`Static`**)
4. **NIC network security group:** **`Basic`** (creates NSG with ports `22`, `80`, `443` — in prod attach NSG to Subnet instead!)
5. **Delete public IP and NIC when VM is deleted:** ✅ Checked (keeps RG clean!)
6. **Accelerated networking:** ✅ Checked (if supported by chosen SKU like `D2s_v5` — enables SR-IOV hardware offload!)

Click **`Next : Management >`**.

---

### Tab 4: `Management` (Managed Identity & Auto-Shutdown Cost Guardrail)
1. **Identity → Enable system assigned managed identity:** ✅ **Checked!** (Prepares VM for passwordless Key Vault/Storage access via IMDS!)
2. **Auto-shutdown → Enable auto-shutdown:** ✅ **Checked!**
   - **Shutdown time:** `19:00` (UTC or your local timezone)
   - **Send notification before auto-shutdown:** ✅ Checked (15-min email warning with postpone link!)
   - *(Automatically **deallocates** the VM every evening so you never burn money overnight!)*
3. **Guest OS updates:** `Orchestration mode: Automatic by OS`

Click **`Next : Monitoring >`**.

---

### Tab 5: `Monitoring` (Boot Diagnostics & Health Alerts)
1. **Alerts:** Optionally enable recommended alerts (CPU > 80%, Available Memory < 1 GB).
2. **Boot diagnostics:** **`Enable with managed storage account (recommended)`** — unlocks **Azure Serial Console** and boot screenshots for troubleshooting `/etc/fstab` or kernel issues!

Click **`Next : Advanced >`**.

---

### Tab 6: `Advanced` (Automated Bootstrap via `cloud-init` Custom Data!)
Paste this **`cloud-init` YAML** into the **Custom data** text box so Nginx installs and configures a custom dynamic page automatically on first boot:

```yaml
#cloud-config
package_update: true
package_upgrade: false
packages:
  - nginx
  - jq
write_files:
  - path: /var/www/html/index.html
    content: |
      <!DOCTYPE html>
      <html>
      <head><title>Azure VM Demo</title></head>
      <body style="font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc;">
        <h1>Azure VM Deployed Successfully!</h1>
        <p>Provisioned with Trusted Launch, Ubuntu 24.04 LTS, cloud-init &amp; Nginx.</p>
      </body>
      </html>
runcmd:
  - systemctl enable nginx
  - systemctl restart nginx
```

Click **`Next : Tags >`**.

---

### Tab 7: `Tags` → `Review + create`
1. Add FinOps tags:
   - `Environment` = `Demo`
   - `Owner` = `DevOps`
   - `CostCenter` = `CC-100`
2. Click **`Review + create`**. Wait for **`Validation passed`** and inspect the estimated hourly price (e.g., `~\$0.04/hr` for `Standard_B2s`).
3. *(Pro Tip!)* Click **`Download a template for automation`** at the bottom to inspect the ARM JSON Azure generated!
4. Click **`Create`** → Click **`Download private key and create resource`** to save `vm-web-demo_key.pem` safely!

---

## 💻 Part B: Equivalent IaC — Azure CLI, Bicep & Terraform

### Option 1: Exact Equivalent via Azure CLI (`az`)
Save the `cloud-init` YAML above as `cloud-init-nginx.yaml`, then run:

```bash
RG="rg-compute-demo"
LOC="eastus"

az group create --name "$RG" --location "$LOC" --tags Environment=Demo Owner=DevOps CostCenter=CC-100

# Create VM with Trusted Launch, Zone 1, Premium SSD OS + 64 GB Data Disk, Managed Identity, and cloud-init!
az vm create \
  --resource-group "$RG" \
  --name vm-web-demo \
  --location "$LOC" \
  --zone 1 \
  --image Ubuntu2404 \
  --size Standard_B2s \
  --security-type TrustedLaunch \
  --enable-secure-boot true \
  --enable-vtpm true \
  --os-disk-size-gb 30 \
  --storage-sku Premium_LRS \
  --data-disk-sizes-gb 64 \
  --data-disk-caching ReadOnly \
  --public-ip-sku Standard \
  --assign-identity \
  --admin-username azureuser \
  --generate-ssh-keys \
  --custom-data cloud-init-nginx.yaml \
  --tags Environment=Demo Owner=DevOps CostCenter=CC-100

# Open HTTP (80) and HTTPS (443) in addition to SSH (22)
az vm open-port --resource-group "$RG" --name vm-web-demo --port 80 --priority 1010
az vm open-port --resource-group "$RG" --name vm-web-demo --port 443 --priority 1020

# Enable Auto-Shutdown at 19:00 UTC daily (cost protection!)
az vm auto-shutdown --resource-group "$RG" --name vm-web-demo --time 1900

# Retrieve the VM's Public IP
VM_IP=$(az vm show -d -g "$RG" -n vm-web-demo --query publicIps -o tsv)
echo "VM Public IP: $VM_IP"
```

### Option 2: Equivalent Bicep Snippet (`vm.bicep`)
```bicep
param location string = resourceGroup().location
param adminPublicKey string

resource vm 'Microsoft.Compute/virtualMachines@2024-03-01' = {
  name: 'vm-web-demo'
  location: location
  zones: [ '1' ]
  identity: { type: 'SystemAssigned' }
  tags: { Environment: 'Demo', Owner: 'DevOps', CostCenter: 'CC-100' }
  properties: {
    hardwareProfile: { vmSize: 'Standard_B2s' }
    securityProfile: {
      securityType: 'TrustedLaunch'
      uefiSettings: { secureBootEnabled: true, vTpmEnabled: true }
    }
    storageProfile: {
      imageReference: {
        publisher: 'Canonical'
        offer: 'ubuntu-24_04-lts'
        sku: 'server'
        version: 'latest'
      }
      osDisk: {
        createOption: 'FromImage'
        deleteOption: 'Delete'
        managedDisk: { storageAccountType: 'Premium_LRS' }
      }
      dataDisks: [
        {
          lun: 0
          createOption: 'Empty'
          diskSizeGB: 64
          caching: 'ReadOnly'
          deleteOption: 'Delete'
          managedDisk: { storageAccountType: 'Premium_LRS' }
        }
      ]
    }
    osProfile: {
      computerName: 'vm-web-demo'
      adminUsername: 'azureuser'
      customData: loadFileAsBase64('cloud-init-nginx.yaml')
      linuxConfiguration: {
        disablePasswordAuthentication: true
        ssh: { publicKeys: [ { path: '/home/azureuser/.ssh/authorized_keys', keyData: adminPublicKey } ] }
      }
    }
    networkProfile: {
      networkInterfaces: [ { id: nic.id, properties: { deleteOption: 'Delete' } } ]
    }
    diagnosticsProfile: { bootDiagnostics: { enabled: true } }
  }
}
```

### Option 3: Equivalent Terraform Resource (`main.tf`)
```hcl
resource "azurerm_linux_virtual_machine" "web" {
  name                = "vm-web-demo"
  resource_group_name = azurerm_resource_group.demo.name
  location            = azurerm_resource_group.demo.location
  zone                = "1"
  size                = "Standard_B2s"
  admin_username      = "azureuser"
  network_interface_ids = [azurerm_network_interface.web.id]
  custom_data         = filebase64("${path.module}/cloud-init-nginx.yaml")

  secure_boot_enabled = true
  vtpm_enabled        = true

  identity { type = "SystemAssigned" }

  admin_ssh_key {
    username   = "azureuser"
    public_key = file("~/.ssh/id_rsa.pub")
  }

  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "Premium_LRS"
    disk_size_gb         = 30
  }

  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "latest"
  }

  boot_diagnostics {}
  tags = { Environment = "Demo", Owner = "DevOps", CostCenter = "CC-100" }
}
```

---

## 🔌 Part C: Connect via SSH, Verify Nginx & Mount the 64 GB Managed Data Disk

### Step 1: Test Nginx & SSH Into Your VM
```bash
# 1. Verify cloud-init deployed Nginx cleanly over HTTP!
curl -i "http://${VM_IP}"

# 2. Restrict key permissions & SSH into the VM (or use Azure Portal -> Connect -> Bastion!)
chmod 400 ~/Downloads/vm-web-demo_key.pem
ssh -i ~/Downloads/vm-web-demo_key.pem azureuser@"${VM_IP}"
# (If created via CLI --generate-ssh-keys, simply run: ssh azureuser@${VM_IP})
```

### Step 2: Partition, Format & Persistently Mount the 64 GB Managed Data Disk (Inside VM!)
```bash
# 1. Locate the unformatted 64G data disk (always verify LUN via lsblk / /dev/disk/azure/scsi1/lun0!)
lsblk -o NAME,HCTL,SIZE,MOUNTPOINT
DATA_DISK=$(readlink -f /dev/disk/azure/scsi1/lun0)
echo "Target LUN 0 Data Disk: $DATA_DISK"

# 2. Create GPT partition table & single ext4 partition
sudo parted "$DATA_DISK" --script mklabel gpt mkpart xfspart ext4 0% 100%
sudo partprobe "$DATA_DISK"
PART="${DATA_DISK}1"
sudo mkfs.ext4 "$PART"

# 3. Create mount point and mount the disk
sudo mkdir -p /data
sudo mount "$PART" /data

# 4. CRITICAL PRODUCTION STEP: Add to /etc/fstab using immutable UUID + nofail!
DISK_UUID=$(sudo blkid -s UUID -o value "$PART")
echo "UUID=${DISK_UUID}  /data  ext4  defaults,nofail  0  2" | sudo tee -a /etc/fstab

# 5. Validate /etc/fstab syntax immediately (zero errors = safe to reboot!)
sudo umount /data && sudo mount -a
df -h /data

# 6. Verify VM metadata directly from Azure IMDS!
curl -s -H "Metadata: true" "http://169.254.169.254/metadata/instance/compute?api-version=2021-02-01" | jq '{name, location, zone, vmSize}'
```

---

## 🚀 Part D: Production Scale-Out — Zone-Redundant VMSS + Standard Load Balancer + Autoscaling!

Now upgrade from a single VM to a **Zone-Redundant Virtual Machine Scale Set (`Flexible Orchestration`) across Availability Zones 1, 2, and 3** behind a **Standard Load Balancer** with automatic CPU scaling!

```bash
# 1. Deploy Zone-Redundant VMSS (Flexible Orchestration) + Standard LB automatically!
az vmss create \
  --resource-group "$RG" \
  --name vmss-web-prod \
  --orchestration-mode Flexible \
  --zones 1 2 3 \
  --image Ubuntu2404 \
  --vm-sku Standard_B2s \
  --instance-count 2 \
  --admin-username azureuser \
  --generate-ssh-keys \
  --load-balancer lb-web-prod \
  --lb-sku Standard \
  --backend-pool-name bpool-web \
  --custom-data cloud-init-nginx.yaml

# 2. Create HTTP Health Probe (port 80) & Load Balancing Rule on the Standard Load Balancer
az network lb probe create \
  --resource-group "$RG" \
  --lb-name lb-web-prod \
  --name probe-http-80 \
  --protocol Http \
  --port 80 \
  --path /

az network lb rule create \
  --resource-group "$RG" \
  --lb-name lb-web-prod \
  --name rule-http-80 \
  --protocol Tcp \
  --frontend-port 80 \
  --backend-port 80 \
  --frontend-ip-name LoadBalancerFrontEnd \
  --backend-pool-name bpool-web \
  --probe-name probe-http-80

# 3. Allow Port 80 inbound on the VMSS NSG
VMSS_NSG=$(az network nsg list -g "$RG" --query "[?contains(name,'vmss')].name | [0]" -o tsv)
az network nsg rule create \
  --resource-group "$RG" \
  --nsg-name "$VMSS_NSG" \
  --name Allow-HTTP-80 \
  --priority 100 \
  --direction Inbound \
  --access Allow \
  --protocol Tcp \
  --destination-port-ranges 80

# 4. Configure Metric-Based Autoscale (Min 2, Default 2, Max 5: Scale Out > 75% CPU, Scale In < 25% CPU)
az monitor autoscale create \
  --resource-group "$RG" \
  --resource vmss-web-prod \
  --resource-type Microsoft.Compute/virtualMachineScaleSets \
  --name autoscale-web-cpu \
  --min-count 2 \
  --max-count 5 \
  --count 2

az monitor autoscale rule create \
  --resource-group "$RG" \
  --autoscale-name autoscale-web-cpu \
  --condition "Percentage CPU > 75 avg 5m" \
  --scale out 1

az monitor autoscale rule create \
  --resource-group "$RG" \
  --autoscale-name autoscale-web-cpu \
  --condition "Percentage CPU < 25 avg 10m" \
  --scale in 1

# 5. Test the Production Standard Load Balancer Frontend Public IP!
LB_IP=$(az network public-ip list -g "$RG" --query "[?contains(name,'lb-web-prod')].ipAddress | [0]" -o tsv)
echo "Load Balancer URL: http://${LB_IP}"
curl -s "http://${LB_IP}" | grep "<h1>"

# 6. Inspect VMSS instances distributed across Availability Zones
az vmss list-instances -g "$RG" -n vmss-web-prod --query "[].{Name:name, Zone:zones[0], State:provisioningState}" -o table
```

---

## 🧹 Part E: Cleanup (Stop All Compute & Public IP Charges!)

```bash
# Quick option to pause single VM compute billing without deleting:
# az vm deallocate --resource-group "$RG" --name vm-web-demo

# Complete cleanup of all lab resources (VM, Disks, VMSS, Standard LB, Public IPs):
az group delete --name "$RG" --yes --no-wait
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
