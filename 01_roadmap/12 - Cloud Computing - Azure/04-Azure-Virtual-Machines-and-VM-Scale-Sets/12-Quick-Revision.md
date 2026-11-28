# 12 - Quick Revision: Azure Compute, Disks, VMSS & Load Balancing Cheat Sheet

> **Focus:** Ultra-dense exam & interview quick reference covering VM SKU decoding, Lifecycle billing, Managed Disks, High Availability SLAs, VMSS Orchestration, and L4 vs. L7 Load Balancing.

---

## 🏷️ 1. VM SKU Decoding & Family Quick Map

```text
Standard_E8ds_v5  →  E = Memory Opt | 8 = vCPUs | d = Local Temp Disk | s = Premium SSD | v5 = Gen 5
```

| Series | Category | Ratio / Specialty | Best Fit |
| :--- | :--- | :--- | :--- |
| **B-Series** | Burstable | CPU credits | Dev/test, low-traffic web/jump boxes |
| **D / Ds / Das_v5** | General Purpose | `1:4` vCPU:RAM | Production web/API servers, small DBs, AKS nodes |
| **F / Fs_v2** | Compute Optimized | `1:2` vCPU:RAM | Batch processing, transcoding, gaming, CI runners |
| **E / Edsv5 / M** | Memory Optimized | `1:8`+ vCPU:RAM | SQL Server, PostgreSQL, SAP HANA, Redis |
| **L / Lsv3** | Storage Optimized | High local NVMe | Cassandra, MongoDB, Elasticsearch |
| **NC / ND / NV** | GPU Accelerated | NVIDIA GPUs | AI/LLM training & inference, 3D rendering |

---

## 🛑 2. Lifecycle, Disks & High Availability Numbers

- **Stopped (Allocated)** (`sudo poweroff` / `az vm stop`): **STILL BILLED FOR COMPUTE!** Temp disk preserved.
- **Stopped (Deallocated)** (Portal Stop / `az vm deallocate`): **\$0 COMPUTE BILLING!** Temp disk **WIPED**!
- **Trusted Launch (Gen 2 default):** Free **Secure Boot** + **vTPM 2.0**.
- **Spot VMs:** Up to **90% cheaper**; **30-sec eviction notice** via IMDS (`169.254.169.254/metadata/scheduledevents`).
- **Disk Host Caching Golden Rule:**
  - OS Disk = **`ReadWrite`** | DB Data Disk = **`ReadOnly`** | DB Transaction Log (WAL) = **`None`** (**NEVER `ReadWrite` on DBs!**).
- **Linux `/etc/fstab` Golden Rule:** Always mount by **`UUID=...`** (from `blkid`) + **`nofail`** — NEVER by `/dev/sdc1`!
- **Disk Tier Pick:**
  - **Premium SSD v1:** Production OS disks & general apps (IOPS tied to size).
  - **Premium SSD v2:** Modern DB Data disks (independent Capacity/IOPS up to 80K; online tuning; AZ-required; not OS disk).
  - **Ultra Disk:** Extreme Tier-0 DBs (up to 400K IOPS, sub-ms latency).
  - **Ephemeral OS Disk:** **\$0 cost**, ultra-fast local host SSD, stateless VMSS/AKS only (cannot deallocate).

### Resilience & SLA Cheat Table
| Architecture | Scope | Protection | SLA |
| :--- | :--- | :--- | :---: |
| Single VM (Premium SSD / Ultra) | 1 Host | Storage replication | **`99.9%`** |
| Availability Set (≤ 3 FD, ≤ 20 UD) | 1 Datacenter | Rack failure + maintenance | **`99.95%`** |
| Availability Zones (2+ VMs across AZs) | 3 Datacenters | Full datacenter outage | **`99.99%`** |
| VMSS **Flexible** Orchestration | Zones + FDs | Modern replacement for AvSet; mix Spot + On-Demand | **`99.99%`** |

---

## ⚖️ 3. Load Balancer vs. Application Gateway vs. Front Door

| Service | Layer | Scope | Key Superpower |
| :--- | :---: | :--- | :--- |
| **Standard Load Balancer** | **L4** (TCP/UDP) | Regional (Zonal/ZR) | Sub-ms TCP/UDP, HA Ports, Secure-by-Default (needs NAT GW for outbound!) |
| **Application Gateway v2** | **L7** (HTTP/S) | Regional (ZR) | TLS termination, Path/Host routing, Cookie affinity, **WAF_v2 (OWASP)** |
| **Azure Front Door** | **L7** (HTTP/S) | **Global** (Anycast) | Multi-region failover, Global Edge CDN + WAF, SSL offload at edge |

---

## 💻 4. Essential Compute CLI One-Liners

```bash
# Deallocate vs. Start VM
az vm deallocate -g <RG> -n <VM>
az vm start -g <RG> -n <VM>

# Rescue locked-out SSH / Firewall without rebuilding VM!
az vm user update -g <RG> -n <VM> -u azureuser --ssh-key-value ~/.ssh/id_rsa.pub
az vm run-command invoke -g <RG> -n <VM> --command-id RunShellScript --scripts "ufw allow 22"

# Automated OS Disk Rescue VM (fixes broken /etc/fstab!)
az vm repair create -g <RG> -n <VM> --repair-username repairadmin --repair-password '<Pass>'

# Inspect App Gateway Backend Health
az network application-gateway show-backend-health -g <RG> -n <APPGW>
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (05-Azure-Blob-Storage-and-Storage-Accounts) →](../05-Azure-Blob-Storage-and-Storage-Accounts/01-Azure-Storage-Account-Types-and-Redundancy.md) |
