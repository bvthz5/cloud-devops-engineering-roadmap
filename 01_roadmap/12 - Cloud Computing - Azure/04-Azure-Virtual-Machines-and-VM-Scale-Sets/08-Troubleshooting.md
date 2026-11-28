# 08 - Troubleshooting Azure Virtual Machines, Disks, Load Balancers & VMSS

> **Focus:** Diagnosing real-world Azure VM SSH/RDP lockouts, broken `/etc/fstab` boot failures, VM resize `AllocationFailed` errors, IOPS throttling, Standard Load Balancer probe failures, and VMSS autoscale stagnation.

---

## 🔍 Quick Compute Diagnostic Triage Matrix

| Symptom | Most Likely Root Cause | First Diagnostic Tool / Command |
| :--- | :--- | :--- |
| VM fails to boot after mounting Data Disk | Missing `nofail` or wrong `/dev/sdX` name (instead of UUID) in `/etc/fstab` | **Azure Serial Console** + **Boot Diagnostics** screenshot |
| SSH / RDP locked out (wrong key or `ufw` blocked port 22) | Lost SSH key, expired password, or guest firewall blocking SSH | `az vm user update` (VMAccess extension) or `az vm run-command invoke` |
| `AllocationFailed` during VM start or resize | Current physical host cluster lacks capacity for target SKU | Deallocate ALL VMs in AvSet/PPG, resize, or switch VM family/zone |
| High Disk Latency / slow database despite `P50` disk | **VM-level IOPS/MBps cap throttled** OR wrong host caching (`ReadWrite` on DB) | Monitor `VM Cached/Uncached IOPS Consumed Percentage` in Azure Monitor |
| Standard Load Balancer returns timeout / `502` | Health Probe failing (NSG blocks `168.63.129.16`, app listens on `127.0.0.1` not `0.0.0.0`) | Check LB Metrics: `Health Probe Status` (`DipAvailability`) |
| VMs behind Internal Standard LB lost outbound internet | Standard LB is **Secure-by-Default** (blocks implicit outbound access) | Attach **Azure NAT Gateway** to the backend subnet |

---

## 🚨 Issue 1: Linux VM Stuck in Emergency Mode After Attaching a Data Disk (`/etc/fstab` Failure!)

### Symptom
You attached a 64 GB Managed Data Disk, formatted it, added `/dev/sdc1 /data ext4 defaults 0 0` to `/etc/fstab`, and rebooted. Now SSH times out and **Boot Diagnostics** shows:
```text
You are in emergency mode. Cannot open access to console, the root account is locked.
```

### Root Cause
Two classic Linux-on-Azure mistakes:
1. Linux SCSI device letters (`/dev/sdc`, `/dev/sdd`) **can change across Azure reboots/deallocations**! You must ALWAYS mount by persistent **`UUID=...`** (from `blkid`), NEVER by `/dev/sdX`.
2. Missing the **`nofail`** mount option in `/etc/fstab` causes `systemd` to halt the entire boot sequence if a data disk is temporarily detached or slow to appear!

### Fix (Zero Data Loss Recovery via Azure Serial Console or Repair VM)
```bash
# Option A (Fastest): Open Azure Portal -> VM -> Help -> Serial Console
# Press Enter -> log in or reboot into single-user mode -> fix /etc/fstab:
# UUID=<disk-uuid>  /data  ext4  defaults,nofail  0  2

# Option B (Automated Recovery if Serial Console is locked): Azure VM Repair CLI!
az extension add --name vm-repair
az vm repair create -g rg-prod -n vm-broken-01 --repair-username repairadmin --repair-password 'StrongPassword!23' --verbose
# Azure automatically creates a Rescue VM, attaches the broken OS disk as a data disk,
# lets you mount & fix /etc/fstab, then swaps the repaired OS disk back via:
az vm repair restore -g rg-prod -n vm-broken-01 --verbose
```

---

## 🚨 Issue 2: Locked Out of Linux/Windows VM (Lost SSH Key or Guest Firewall Blocked Port 22)

### Symptom
SSH returns `Permission denied (publickey)` or `Connection timed out` after someone ran `sudo ufw enable` without allowing port `22`.

### Fix (Without Rebuilding the VM!)
Use **`az vm run-command invoke`** (runs via Azure VM Guest Agent over `168.63.129.16` — works even when SSH & NSG ports are completely closed!) OR the **VMAccess Extension**:

```bash
# 1. Reset SSH public key or admin password using VMAccess Extension (az vm user update)
az vm user update \
  --resource-group rg-prod \
  --name vm-web-01 \
  --username azureuser \
  --ssh-key-value ~/.ssh/id_rsa.pub

# 2. Reset broken sshd_config back to clean defaults
az vm user reset-ssh --resource-group rg-prod --name vm-web-01

# 3. Disable rogue guest OS firewall (ufw / firewalld) directly via Run Command!
az vm run-command invoke \
  --resource-group rg-prod \
  --name vm-web-01 \
  --command-id RunShellScript \
  --scripts "ufw allow 22/tcp && ufw status && systemctl restart ssh"
```

---

## 🚨 Issue 3: `AllocationFailed` Error When Resizing or Starting a VM

### Symptom
```text
ERROR: Allocation failed. We do not have sufficient capacity for the requested VM size in this region/cluster.
```

### Root Cause
When resizing a running VM, Azure tries to place the new SKU inside the **same underlying hardware cluster** (or Availability Set / Proximity Placement Group). If that physical rack cluster doesn't host the newer v5 hardware generation, allocation fails!

### Fix
```bash
# 1. Deallocate the VM first (releases the old hardware cluster pin!)
az vm deallocate --resource-group rg-prod --name vm-web-01

# 2. Check available resize SKUs supported for this VM
az vm list-vm-resize-options --resource-group rg-prod --name vm-web-01 -o table

# 3. Resize and start on fresh hardware cluster
az vm resize --resource-group rg-prod --name vm-web-01 --size Standard_D4s_v5
az vm start --resource-group rg-prod --name vm-web-01
```
*(Note: If the VM is inside an **Availability Set**, you must deallocate **ALL** VMs in that Availability Set simultaneously to migrate the set to a newer hardware cluster!)*

---

## 🚨 Issue 4: Load Balancer / Application Gateway Returns `502 Bad Gateway` or Drops Traffic

### Symptom
Clients hitting the Standard Load Balancer IP or Application Gateway receive connection timeouts or `502 Bad Gateway`, even though Nginx is running on the backend VMs.

### Root Cause Checklist
1. **App bound to `127.0.0.1` instead of `0.0.0.0`:** Health probes from `168.63.129.16` (LB) or App Gateway subnet cannot reach `localhost`.
2. **Backend Health Endpoint returns `301`/`401`/`404`:** Standard LB HTTP probes require **`HTTP 200 OK`** strictly! (Application Gateway default probe accepts `200–399`.)
3. **NSG Blocks Health Probe Source:** Blocking `AzureLoadBalancer` service tag (LB) or `GatewayManager` ports `65200–65535` (App Gateway v2!) marks all backends unhealthy!
4. **TLS Hostname Mismatch (App Gateway End-to-End TLS):** Backend server expects a different `Host` header than the backend pool IP; enable **"Pick host name from backend target"** or custom probe hostname.

### Diagnostic Commands
```bash
# 1. Inspect Application Gateway Backend Health directly from CLI!
az network application-gateway show-backend-health \
  --resource-group rg-prod \
  --name appgw-web-prod \
  --query "backendAddressPools[].backendHttpSettingsCollection[].servers[].{IP:address, Health:health, Log:healthProbeLog}" \
  -o table

# 2. Check Standard Load Balancer Health Probe metric (100 = healthy, 0 = down)
LB_ID=$(az network lb show -g rg-prod -n lb-web-prod --query id -o tsv)
az monitor metrics list --resource "$LB_ID" --metric DipAvailability --interval PT1M -o table
```

---

## 🚨 Issue 5: VMSS Autoscale Not Triggering (or Flapping Rapidly)

### Symptom
CPU hits 95% on VMSS instances, yet new instances never launch — OR instances scale up and immediately scale back down every 5 minutes (flapping).

### Root Cause & Fix
1. **Exceeding Max Capacity or Subscription Regional vCPU Quota:** Check **Activity Log** on the VMSS for `QuotaExceeded` or `AutoscaleScaleUpFailed`.
2. **Flapping (Narrow Scale-Out / Scale-In Thresholds):** If Scale-Out = `CPU > 70%` and Scale-In = `CPU < 65%`, adding 1 VM immediately drops average CPU to `60%` and triggers scale-in!
   - **Best Practice Rule:** Maintain a **≥ 30–40% gap** between thresholds (e.g., **Scale Out > 75% for 5 min**, **Scale In < 25% for 10 min**) with a **5–10 minute Cool Down period**.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
