# AZ-104 Availability: Fault/Update Domains, Zones, VMSS & Autoscale

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Configure virtual machine availability* (Maintenance Types, Availability Sets, Update/Fault Domains, Availability Zones, VMSS Flexible vs Uniform, Max Spreading & Autoscale Rules).

![Azure VM High Availability: Fault/Update Domains, Zones & VMSS Autoscale](../../../../../../assets/certifications/azure/08-az104-vm-availability-zones-vmss.jpg)

---

## 1. Three Azure Platform Maintenance & Failure Types

| Event Type | Cause | Azure Platform Behavior & Impact |
|---|---|---|
| **1. Unplanned Hardware Maintenance** | Azure predicts imminent hardware/host failure before it breaks | Runs **Live Migration** moving your VM to a healthy host — brief **short pause** (minimal downtime, temporary perf dip) |
| **2. Unexpected Downtime** | Sudden physical rack, power, switch, or disk hardware failure | Azure **auto-heals** by moving/restarting the VM on another healthy host in the datacenter — **VM reboots and local temporary drive data may be lost!** |
| **3. Planned Maintenance** | Microsoft host OS/hardware upgrades | Usually zero VM impact; occasionally requires controlled VM reboot staggered across **Update Domains** *(Note: Microsoft never patches your guest OS inside the VM!)* |

---

## 2. Availability Sets (`Update Domains` vs `Fault Domains`)

**In simple words:** An **Availability Set** protects VMs inside **one datacenter** against single rack failures and simultaneous reboot updates.

- **Important Creation Rules:**
  - Place identical roles together in **separate Availability Sets per tier** (e.g., `Web-AS` and `SQL-AS`).
  - A VM can ONLY join an Availability Set **at creation time** (moving an existing VM requires deleting & recreating it from its disk!).
  - Availability Sets cost `$0` extra (pay for VMs only), and don't protect against OS/app crashes or full datacenter outages.

| Concept | Exact Meaning | Limits & Defaults (`AZ-104 Exam Rule!`) |
|---|---|---|
| **Update Domain (`UD`)** | Logical group of VMs **rebooted together** during planned Microsoft maintenance (only **1 UD** reboots at a time!) | Configurable **`1` to `20`** update domains (**default `5`**) — **immutable after creation!** |
| **Fault Domain (`FD`)** | Physical failure unit sharing a **server rack, power source & top-of-rack network switch** | Spreads VMs across **`2`–`3` separate racks** so 1 rack failure leaves the remaining VMs online |

---

## 3. Availability Zones *(Stronger Cross-Datacenter Resiliency)*

**Availability Zones** are **3+ physically separate datacenters** in an Azure region with independent power, cooling, and fiber networks.
- Deploying 3 VMs across **3 Availability Zones** automatically distributes them across **3 Fault Domains and 3 Update Domains**!
- **Zonal vs Zone-Redundant Services:**
  - **Zonal:** pinned to one exact zone (VMs, Managed Disks, Zonal Public IPs).
  - **Zone-Redundant:** auto-replicated across all zones in the region (`ZRS` storage, `Azure SQL`, **Standard Zone-Redundant Public IPs**).

---

## 4. Step-by-Step: Implementing Virtual Machine Scale Sets (`VMSS`) & Autoscale

**VMSS** centrally deploys, load-balances (`L4 Load Balancer` or `L7 App Gateway`), and scales **0 to 1,000** VMs automatically!

### Step 1 — Choose Orchestration Mode & Spreading (`Critical Portal Settings!`)

| Setting | Options & Microsoft Recommendation |
|---|---|
| **Orchestration Mode** *(immutable after create!)* | - **Flexible (Default & Recommended):** Lets you mix VM sizes/images and standard VMs inside the same scale set with high zone resiliency<br>- **Uniform:** Strict single base OS image + identical config across all instances |
| **VM Architecture** | **`x64`** (broadest software compatibility) vs **`Arm64`** (**up to 50% better price-performance**!) |
| **Spreading Algorithm** *(Advanced tab)* | - **Max spreading (Recommended):** Spreads VMs across as many fault domains as possible (`never fails` if `<5` FDs exist)<br>- **Fixed spreading:** Always demands exactly `5` fault domains — **fails deployment if `<5` FDs exist!** |

### Step 2 — Configure Autoscale Rules (`Portal Steps`)
1. Open **Virtual Machine Scale Set -> Scaling** in Azure Portal.
2. Choose **Custom autoscale** (instead of *Manual scale* `0–1000` fixed count).
3. Configure **Limits & Rules**:
   - **Default instance count:** Starting VM count (`e.g. 2`).
   - **Instance limits:** **Minimum** (`e.g. 2` for HA) and **Maximum** (`e.g. 5` or `10` for cost cap — *if max is set too low, scale-out stalls during spikes!*).
   - **Scale-Out Rule:** Trigger when **Average CPU > `75%`** across **Query duration** lookback window -> **Increase count by `1`**.
   - **Scale-In Rule:** Trigger when **Average CPU < `25%`** -> **Decrease count by `1`**. *(Configure **Scale-in policy** to choose which VMs delete first, e.g., balance zones then delete newest/highest ID.)*
   - **Optional Schedule Profiles:** Scale out ahead of predictable events (e.g., holiday sales or business hours) and shrink overnight!
