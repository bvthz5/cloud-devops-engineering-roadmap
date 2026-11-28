# 08 - Troubleshooting Azure Virtual Networks, NSGs, Peering & Private Endpoints

> **Focus:** Systematic troubleshooting of NSG traffic blocks, asymmetric routing with UDRs, broken VNet Peering, Private Endpoint DNS resolution mismatches, and SNAT port exhaustion using Azure Network Watcher and CLI diagnostics.

---

## 🔍 Quick Network Diagnostic Triage Matrix

| Symptom | Most Likely Root Cause | First Diagnostic Command / Tool |
| :--- | :--- | :--- |
| SSH/HTTP times out to VM | NSG rule blocking at **Subnet OR NIC** level, or guest OS firewall (`ufw`) | `az network watcher test-ip-flow` + `az network nic list-effective-nsg` |
| Spoke A cannot reach Spoke B via Hub | VNet Peering is **non-transitive**, missing UDR, or NVA missing **IP Forwarding** | `az network nic show-effective-route-table` + check `--ip-forwarding true` |
| Asymmetric routing drops TCP replies | Inbound hits Public IP/LB, outbound UDR routes via Firewall (`0.0.0.0/0` → NVA) | Check `Next Hop` & effective routes on VM NIC; add SNAT or bypass route |
| Private Endpoint resolves to Public IP! | Missing **Private DNS Zone VNet Link** or custom DNS server not forwarding to `168.63.129.16` | `nslookup <account>.blob.core.windows.net` inside VM |
| VNet Peering stuck in `Initiated` state | Peering created only on VNet A, missing reverse peering on VNet B | `az network vnet peering list` on BOTH VNets |
| Outbound HTTPS fails intermittently (`EADDRNOTAVAIL`) | **SNAT Port Exhaustion** on Basic/Standard LB or default outbound access | Migrate to **Azure NAT Gateway** (64,512 SNAT ports per Public IP!) |

---

## 🚨 Issue 1: VM Unreachable Even Though Subnet NSG Allows Port 443/22

### Symptom
You added an Inbound Allow rule for TCP `443` (or `22`) on the **Subnet NSG**, yet external connections still time out.

### Root Cause
In Azure, traffic must pass **BOTH** the **Subnet NSG** AND the **NIC NSG** independently!
- **Inbound traffic path:** Subnet NSG evaluated FIRST → then NIC NSG evaluated SECOND.
- **Outbound traffic path:** NIC NSG evaluated FIRST → then Subnet NSG evaluated SECOND.
A lower-priority Deny rule (or missing Allow rule) on the **NIC NSG** silently drops packets even when the Subnet NSG allows them!

### Step-by-Step Diagnosis & Fix
```bash
# 1. Inspect ALL merged effective NSG rules actually applied to the VM's NIC!
az network nic list-effective-nsg \
  --resource-group rg-network-prod \
  --name vm-web-01-nic \
  --output json

# 2. Run Azure Network Watcher IP Flow Verify (pinpoints the EXACT blocking rule name!)
az network watcher test-ip-flow \
  --direction Inbound \
  --protocol TCP \
  --local 10.10.1.4:443 \
  --remote 203.0.113.25:54321 \
  --vm vm-web-01 \
  --resource-group rg-network-prod
```
**Fix:** Best practice is to attach NSGs **at the Subnet level only** (using **Application Security Groups — ASGs** for granular tier rules) rather than splitting rules across both Subnet and NIC NSGs.

---

## 🚨 Issue 2: Traffic Dropped Through Hub NVA / Firewall (Missing IP Forwarding or UDR)

### Symptom
Spoke A (`10.10.1.4`) pings Spoke B (`10.20.1.4`) via an NVA/Linux router (`10.0.2.4`) in the Hub VNet, and every packet times out despite NSGs allowing ICMP/TCP.

### Root Cause
1. **IP Forwarding Disabled on NVA NIC:** By default, Azure drops any packet arriving at a VM NIC whose destination IP does not match the NIC's own IP! Every NVA VM (Palo Alto, Fortinet, Linux router) requires **Azure NIC IP Forwarding enabled** AND guest OS `net.ipv4.ip_forward = 1`.
2. **Missing `AllowForwardedTraffic` on Peering:** Peering links from Hub → Spoke must have `--allow-forwarded-traffic true` to accept packets routed from another VNet!
3. **Asymmetric Routing:** Spoke A routes to Hub NVA, but Spoke B replies directly to Spoke A (if peered) or via default route, causing the stateful firewall to drop SYN-ACK packets!

### Step-by-Step Diagnosis & Fix
```bash
# 1. Inspect the EXACT effective route table on the Spoke A VM NIC
az network nic show-effective-route-table \
  --resource-group rg-spoke-a \
  --name vm-spoke-a-nic \
  --output table

# 2. Verify Next Hop for destination IP using Network Watcher
az network watcher show-next-hop \
  --resource-group rg-spoke-a \
  --vm vm-spoke-a \
  --source-ip 10.10.1.4 \
  --dest-ip 10.20.1.4

# 3. Enable IP Forwarding on the NVA NIC (if using custom NVA instead of Azure Firewall)
az network nic update \
  --resource-group rg-hub \
  --name nva-hub-nic \
  --ip-forwarding true

# 4. Verify Peering flags (AllowForwardedTraffic & PeeringState == Connected)
az network vnet peering list \
  --resource-group rg-hub \
  --vnet-name vnet-hub \
  --query "[].{Name:name, State:peeringState, FwdTraffic:allowForwardedTraffic, GwTransit:allowGatewayTransit}" \
  -o table
```

---

## 🚨 Issue 3: Private Endpoint Deployed, Yet App Still Hits Public IP (`403 Firewall Blocked`)

### Symptom
You deployed a Private Endpoint (`10.10.4.5`) for Storage Account `stproddata01` and disabled public network access. Now your VM inside the VNet fails with `403 This request is not authorized to perform this operation` or resolves `stproddata01.blob.core.windows.net` to a public IP (`52.239.x.x`).

### Root Cause
Private Endpoints rely completely on **DNS CNAME redirection**:
`stproddata01.blob.core.windows.net` → CNAME → `stproddata01.privatelink.blob.core.windows.net` → A record → `10.10.4.5`.
If the **Private DNS Zone (`privatelink.blob.core.windows.net`)** is NOT linked to the VM's VNet (or if the VNet uses custom on-prem DNS servers that do NOT conditionally forward `privatelink.*` to **Azure Recursive Resolver `168.63.129.16`** / **Azure DNS Private Resolver**), the query resolves to the public IP!

### Diagnosis & Fix
```bash
# 1. Run inside the VM to inspect DNS chain
nslookup stproddata01.blob.core.windows.net
# Expected: CNAME stproddata01.privatelink.blob.core.windows.net -> Address: 10.10.4.5

# 2. Check Private DNS Zone Virtual Network Links from CLI
az network private-dns link vnet list \
  --resource-group rg-hub-dns \
  --zone-name privatelink.blob.core.windows.net \
  --output table

# 3. Link the Spoke VNet to the Private DNS Zone if missing!
az network private-dns link vnet create \
  --resource-group rg-hub-dns \
  --zone-name privatelink.blob.core.windows.net \
  --name link-spoke-a \
  --virtual-network <SPOKE_VNET_RESOURCE_ID> \
  --registration-enabled false
```

---

## 🚨 Issue 4: VNet Peering Creation Fails (`OverlappingAddressSpace`) or Stuck `Initiated`

### Symptom
- `VNetPeeringCannotHaveOverlappingAddressSpace`: Creation fails immediately.
- `PeeringState: Initiated`: Creation succeeded on VNet A, but traffic fails completely.

### Root Cause & Fix
1. **Overlapping CIDRs:** Two peered VNets **cannot have any overlapping IP ranges** (e.g., both using `10.0.0.0/16`). **Fix:** Always maintain an IPAM spreadsheet/Azure Virtual Network Manager IPAM pool (`Hub: 10.0.0.0/16`, `Spoke-1: 10.1.0.0/16`, `Spoke-2: 10.2.0.0/16`) before provisioning!
2. **One-Way Peering (`Initiated`):** VNet Peering requires **two peering resources** — one on VNet A pointing to VNet B, AND one on VNet B pointing back to VNet A. Both must reach **`PeeringState: Connected`**.

---

## 🚨 Issue 5: Intermittent Outbound Connection Failures (SNAT Port Exhaustion)

### Symptom
High-throughput VMs or AKS pods making thousands of outbound HTTPS API calls suffer intermittent `Connection timed out` or `SocketException` errors under load.

### Root Cause
VMs behind a Standard Load Balancer share a limited default pool of outbound **SNAT ports** (e.g., 1,024 ports per VM), and Azure is retiring legacy default outbound access for VMs without explicit outbound methods.

### Fix
Attach an **Azure NAT Gateway** to the outbound workload subnet!
- Provides **64,512 SNAT ports per attached Public IP** (up to 16 Public IPs = **1+ million SNAT ports**!).
- Dynamically allocates ports across all subnet VMs/pods on demand, eliminating SNAT exhaustion AND providing static whitelisted outbound IPs for external partners.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
