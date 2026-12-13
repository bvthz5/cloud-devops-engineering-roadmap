# AZ-104 Compute: Planning, Creating, Managing & Backing Up Azure VMs

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Manage Azure compute resources* (Pre-Deployment Checklist, IP Reservations, Disk Types & IOPS, Portal/CLI/PowerShell/IaC Creation, Automation & Backup/Site Recovery).

![Azure Virtual Machine Anatomy, Disk Tiers & BCDR Stack](../../../../../../assets/certifications/azure/07-az104-vm-anatomy-disks-bcdr.jpg)

---

## 1. Pre-Deployment Checklist Before Creating Any VM

1. **The Virtual Network (`VNet` & Subnets) FIRST!**
   - Select **non-overlapping** RFC1918 address blocks (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`) if peering or connecting on-premises.
   - **Azure Reserves `5` IPs Per Subnet:** The **first `4` addresses** (`.0`, `.1`, `.2`, `.3`) AND the **last address** (broadcast) are reserved automatically by Azure!
   - By default subnets inside the same VNet talk freely — isolate traffic with **Network Security Groups (NSGs)** at subnet & NIC levels (free!).
2. **VM Computer Name Limits:**
   - **Linux VM:** up to **`64` characters** · **Windows VM:** up to **`15` characters**.
   - Use consistent conventions (`<env><loc>-<role>vm<##>`, e.g., `deveus-webvm01`) because renaming later requires redeploying!
3. **Region Choice:** Impacts latency, legal residency, available VM SKUs, and hourly pricing.
4. **VM Size & Resizing Rules:**
   - **Resize while running:** Only shows sizes compatible with the **current physical cluster**, and **automatically reboots the VM** (risking brief downtime + IP loss if dynamic!).
   - **Stop-Deallocate first:** Releases the host cluster so you can pick **any SKU in the region**.
5. **Storage & Billing Separation:**
   - **Compute billing:** Priced hourly, billed **per minute/second** while running -> **drops to `\$0` when Stopped (`Deallocated`)** *(Note: "Stop" inside guest OS leaves it `Stopped (Allocated)` and still bills compute!)*.
   - **Disk Storage billing:** **Continues billing even when the VM is Stopped-Deallocated!**
   - Separate application data onto **Data Disks** (`~2` data disks per vCPU max) rather than putting data on the OS disk (`~127 GiB` typical) or ephemeral local temporary disk (`/mnt` / `D:` — free, wiped on host heal/deallocation!).

---

## 2. Comparing the 5 Azure Managed Disk Types (`Exam Matrix!`)

| Disk Tier | Media | Best Scenario | Max Size | Max Throughput | Max IOPS | Usable as OS Disk? |
|---|---|---|---|---|---|---|
| **Ultra Disk** | SSD | **SAP HANA**, top-tier transaction SQL/Oracle | `65,536 GiB` | `4,000 MB/s` | **`160,000`** | **NO** |
| **Premium SSD v2** | SSD | Performance-sensitive prod needing dynamic sub-ms latency | `65,536 GiB` | `1,200 MB/s` | `80,000` | **NO** |
| **Premium SSD** | SSD | Standard production & IO-sensitive OS/apps | `32,767 GiB` | `900 MB/s` | `20,000` | **Yes** |
| **Standard SSD** | SSD | Web servers, lightly used enterprise & Dev/Test | `32,767 GiB` | `750 MB/s` | `6,000` | **Yes** |
| **Standard HDD** | HDD | Backups, non-critical infrequent access | `32,767 GiB` | `500 MB/s` | `2,000` | **Yes** |

*(Custom OS stacks can be packaged once and replicated globally across regions using **Azure Compute Gallery**, or launched prebuilt from **Azure Marketplace**.)*

---

## 3. Step-by-Step: Creating an Ubuntu Linux VM

### Option A — Azure Portal Steps
1. **Home -> Create a resource -> Virtual machine**.
2. **Basics tab:** Pick Subscription, Resource Group, VM name (`test-ubuntu-cus-vm`), Region, Availability options, Security type (`Standard`), Image (`Ubuntu Server 24.04 LTS - Gen2`), Architecture (`x64`), Size (`Standard D2s v3`), Auth type (**SSH public key** -> generate key pair), and Inbound port **`SSH (22)`**.
3. **Review + create -> Create -> Download private key** (`.pem`).

### Option B — Azure CLI (`az vm create`)
```bash
az vm create \
  --resource-group TestResourceGroup \
  --name test-wp1-eus-vm \
  --image Ubuntu2204 \
  --admin-username azureuser \
  --generate-ssh-keys
```

### Option C — Azure PowerShell (`New-AzVm`)
```powershell
New-AzVm `
  -ResourceGroupName "TestResourceGroup" `
  -Name "test-wp1-eus-vm" `
  -Location "East US" `
  -Image "Debian11" `
  -VirtualNetworkName "test-wp1-eus-network" `
  -SubnetName "default" `
  -SecurityGroupName "test-wp1-eus-nsg" `
  -PublicIpAddressName "test-wp1-eus-pubip" `
  -GenerateSshKey `
  -SshKeyName "myPSKey" -OpenPorts 22
```

*(For repeatable fleet management, Azure also supports **ARM JSON / Terraform HCL `azurerm`**, **Azure REST API / Client SDKs**, post-deploy **VM Extensions**, **Azure Automation** [Process Automation watchers, Configuration Management, Update Management], and **Auto-shutdown** schedules under VM -> Operations.)*

---

## 4. Disaster Recovery (`Site Recovery`) vs Backups (`Azure Backup`)

| Tool | Primary Job | Key Capabilities & Steps |
|---|---|---|
| **Azure Site Recovery** | **Business Continuity & Failover** (live VM replication to secondary site) | Replicates Azure VMs, Hyper-V, VMware & physical servers. Supports **test failovers without impacting production**, scripted PowerShell/Automation recovery plans, and failback! |
| **Azure Backup** | **Point-in-Time Data Restore** stored in a **Recovery Services Vault** | **Application-consistent backups (VSS)** for Windows/Linux VMs, SQL, SharePoint, Exchange & files/folders. Unlimited free ingress/egress backup transfer, LRS/GRS vault copies, encryption, via **Backup VM Extension / MARS Agent / DPM / Backup Server**. |
