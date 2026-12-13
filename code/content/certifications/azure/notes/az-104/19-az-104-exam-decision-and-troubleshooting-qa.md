# AZ-104 Exam Decision Guide: High-Yield Architecture & Troubleshooting Q&A Bank

> **Certification Classification:** **Exam AZ-104: Microsoft Azure Administrator** — *Scenario Decision & Troubleshooting Q&A Bank* (Mastering "Which service?", "What happens if?", "Which scope?", "Why can't VMs communicate?", and "How do you recover?" questions).

---

## 1. Identity, RBAC & Governance Scenarios (`Domain 1`)

### Q1: A user has `Contributor` at the Subscription scope, but needs to grant another team `Reader` on one Resource Group. Can they do it, and what minimum role fixes it?
**Answer:** **No.** `Contributor` can create, modify, and delete resources, **but cannot assign or revoke RBAC permissions (`Microsoft.Authorization/*/write`)**. Assign **`User Access Administrator`** at that specific **Resource Group** scope (or `Owner` if full resource + access control is needed).

### Q2: You apply a `ReadOnly` lock on a Resource Group containing a Storage Account. Suddenly Portal admins cannot list Access Keys and an Azure Function stops running. Why?
**Answer:** A **`ReadOnly` lock blocks ALL ARM `POST` operations** in addition to `PUT`/`PATCH`/`DELETE`. Retrieving Storage Account keys (`listKeys`) is a `POST` request to ARM! Replace `ReadOnly` with **`CanNotDelete`** if runtime services or admins need `listKeys`, or migrate the Function App to **Microsoft Entra Managed Identity** (`Storage Blob Data Owner`) so `listKeys` isn't needed.

### Q3: An Azure Policy with `Deny` at the Management Group blocks Public IPs. A Subscription `Owner` tries to deploy one for a short audit in `rg-audit`. Does `Owner` override the policy?
**Answer:** **No.** Azure Policy runs at the ARM control plane independently of RBAC — **even Subscription `Owner` cannot bypass a `Deny` policy**. Create a time-bound **Policy Exemption (`Waived`)** scoped strictly to `rg-audit`.

### Q4: You add `CostCenter=IT` tag to a Resource Group, but new VMs created inside it do NOT have the tag. How do you enforce it retroactively on existing AND future VMs?
**Answer:** Tags **do not inherit automatically** from Resource Groups or Subscriptions. Assign the built-in Azure Policy *"Inherit a tag from the resource group if missing"* (which uses the **`Modify`** effect) and create a **Remediation Task** with a **Managed Identity** to patch existing resources.

---

## 2. Storage & Data Protection Scenarios (`Domain 2`)

### Q5: A compliance audit mandates that objects in `staudit01` (`GRS`) stay readable directly from the secondary region at any time, and must ALSO survive an Availability Zone outage in the primary region. Which SKU do you choose?
**Answer:** **`RA-GZRS` (Read-Access Geo-Zone-Redundant Storage)**. `GZRS` provides `ZRS` across 3 Availability Zones in the primary region + `3` geo-replicated copies in the paired secondary region, and the `RA-` prefix unlocks active read-only access via `-secondary` endpoints.

### Q6: An external partner's SAS token leaked early, and 20 other partners use SAS tokens on the same container. How do you revoke ONLY that partner's access without breaking the other 20?
**Answer:** If the SAS was linked to a **Stored Access Policy** (max `5` per container), delete or expire that Stored Access Policy to revoke it immediately without rotating the Storage Account Key. (Better yet, use **User Delegation SAS** signed by Entra ID for Blob Storage so revoking the Entra user/role invalidates the token!)

### Q7: A container holds `Archive`-tier compliance blobs (`>180 days` old) that an auditor needs to download within 45 minutes without modifying the archived original. What should you do?
**Answer:** Copy the archived blob to a new blob in the `Hot` or `Cool` tier with **Rehydrate priority = `High`** (`< 1 hour` for blobs under 20 GB; `Standard` takes up to `15 hours`).

---

## 3. Compute, Bicep & Containers Scenarios (`Domain 3`)

### Q8: An Ubuntu VM fails to boot after an admin broke `/etc/fstab`. SSH (`port 22`) is unreachable, and Bastion fails. How do you fix `/etc/fstab` quickly?
**Answer:** Open **Serial Console** in Azure Portal (requires Boot Diagnostics enabled) to sign into the text console directly and fix `/etc/fstab` (always add `nofail` on data disks!), OR use **Azure VM Repair (`az vm repair`)** to attach the broken OS disk as a data disk on a temporary rescue VM.

### Q9: During App Service `staging -> production` slot swap, staging briefly wrote test data into the Production database. How do you prevent this permanently?
**Answer:** Mark the database connection string (`SQL_CONN`) in **both** `production` and `staging` slots as a **Deployment slot setting (`sticky`)**. Sticky settings stay pinned to their slot and do **not** travel during a swap!

### Q10: You deploy two containers into one **ACI Container Group** (`web` on `:80` and `nginx` also on `:80`). The deployment fails. Why?
**Answer:** Containers inside an **ACI Container Group share a single host network namespace and do NOT support port mapping (`-p 8080:80`)**. Every container exposing a port in the same group must bind to a **unique port**. Also remember: deploying an ACI Container Group into an **Azure VNet** disables Public IP assignment (`no PIP` on VNet-injected ACI).

---

## 4. Virtual Networking & Troubleshooting Scenarios (`Domain 4`)

### Q11: Why can't VM1 (`10.1.1.4`) in `snet-web` reach VM2 (`10.1.1.5`) in the **exact same subnet** on port `22`, even though `snet-web` has no external routing issues?
**Answer:** Azure evaluates NSGs at the vSwitch port — meaning **intra-subnet traffic IS evaluated by NSGs**! Check **Network Watcher -> IP Flow Verify** and **Effective Security Rules** on both NICs: a custom high-priority `Deny` rule on either the Subnet NSG or one VM's NIC NSG is overriding the default `AllowVnetInBound` (`65000`) rule.

### Q12: You peer `Spoke1 <-> Hub` and `Spoke2 <-> Hub`. Why can't `Spoke1` ping `Spoke2` directly?
**Answer:** **VNet Peering is non-transitive!** To route `Spoke1 -> Hub -> Spoke2`, deploy an NVA / **Azure Firewall** (`10.0.1.4`) in `Hub`, enable **IP Forwarding** on the NVA NIC + OS, enable **`AllowForwardedTraffic`** on the peerings, and attach **UDRs (`10.2.0.0/16 -> VirtualAppliance 10.0.1.4`)** to the Spoke subnets (or use **Azure Virtual Network Manager Mesh** / **Virtual WAN**).

### Q13: After attaching a Route Table with `0.0.0.0/0 -> 10.0.1.4` to `GatewaySubnet`, your Site-to-Site VPN & ExpressRoute Gateways go unhealthy. Why?
**Answer:** **NEVER attach a `0.0.0.0/0` UDR (or `disableBgpRoutePropagation: true`) to `GatewaySubnet`!** It intercepts Azure's own gateway control-plane and tunnel traffic, breaking connectivity.

---

## 5. Monitor, Backup & Site Recovery Scenarios (`Domain 5`)

### Q14: You create a Recovery Services Vault (`rsv-prod`) with default `GRS` redundancy and back up 1 VM. Later, FinOps asks you to switch the vault to `LRS` to save cost. Can you change it?
**Answer:** **No.** Vault storage redundancy (`GRS` / `LRS` / `ZRS`) becomes **immutable once the first item is protected**. You must create a new vault with `LRS`, stop protection (retaining or migrating data), and re-register VMs there.

### Q15: An admin accidentally deletes a Production VM backup inside Recovery Services Vault (`Soft Delete` enabled). How long can you recover it, and how do you test a full DR failover without impacting live users?
**Answer:**
1. **Backup Deletion:** **Soft Delete** preserves deleted backup data for **`14 days`** for free so you can **Undelete** and restore.
2. **DR Testing:** Run an **Azure Site Recovery (`ASR`) Test Failover** targeting an **isolated non-production Test VNet** (never the live production VNet!), verify application health, and then run **Clean up test failover**.
