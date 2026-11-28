# 07 - Real-World Scenarios: Production Azure Compute, Load Balancing & VMSS

> **Focus:** Architecting resilient, high-performance, cost-optimized Azure IaaS compute environments combining Application Gateway v2 (WAF), Zone-Redundant VMSS (Flexible Orchestration), Premium SSD v2/Ultra Disks, Spot VMs, and Azure Load Balancer.

---

## 🌐 Scenario 1: High-Traffic E-Commerce Web Tier (App Gateway WAF v2 + Zone-Redundant VMSS)

### Problem Statement
An online retailer faces 10x traffic spikes during flash sales (Black Friday), must inspect and block OWASP Top 10 attacks (SQLi, XSS) at Layer 7, requires SSL termination + path-based routing (`/api/*` vs. `/static/*`), and demands **99.99% uptime** with zero downtime during OS patching or single-datacenter outages.

### Production Architecture Solution

```text
                           [ Internet Users (HTTPS 443) ]
                                         │
                                         ▼
           ┌───────────────────────────────────────────────────────────┐
           │   Azure Application Gateway v2 (WAF_v2 — Prevention Mode) │
           │   • Zone-Redundant (AZ 1, 2, 3) + Autoscale (2–30 units)  │
           │   • TLS Termination (Key Vault Certificate via UAMI)      │
           │   • Path Rules: /api/* → API VMSS | /* → Web VMSS         │
           └─────────────────────────────┬─────────────────────────────┘
                                         │ Private Subnet Routing
          ┌──────────────────────────────┼──────────────────────────────┐
          ▼                              ▼                              ▼
  ┌───────────────┐              ┌───────────────┐              ┌───────────────┐
  │ Zone 1 (VMSS) │              │ Zone 2 (VMSS) │              │ Zone 3 (VMSS) │
  │ • D4s_v5      │              │ • D4s_v5      │              │ • D4s_v5      │
  │ • Ephemeral OS│              │ • Ephemeral OS│              │ • Ephemeral OS│
  │ • Cloud-Init  │              │ • Cloud-Init  │              │ • Cloud-Init  │
  └───────────────┘              └───────────────┘              └───────────────┘
          ▲
          └── Autoscale: Predictive + Metric (CPU > 70% for 5m → +3 instances)
```

### Engineering Design Decisions
1. **VMSS Flexible Orchestration across 3 Zones:** Spreads instances evenly across AZ 1, 2, and 3 (`zoneBalance = true`) with **Automatic Instance Repairs** tied to Application Gateway health probes (`GET /healthz`).
2. **Ephemeral OS Disks:** Because web servers are 100% stateless (sessions in Azure Cache for Redis), storing the OS on free local hypervisor cache cuts VM boot/scale-out time by **> 50%** and eliminates OS disk storage costs!
3. **Golden Images via Azure Compute Gallery (Packer):** Bake runtime dependencies + security patches into versioned VM images rather than running slow `apt install` scripts on every scale-out event.
4. **Rolling Upgrade Policy (`maxBatchInstancePercent: 20%`):** Deploys new app versions one batch at a time with health checks — zero dropped customer requests!

---

## 💾 Scenario 2: High-IOPS Database Server on Azure VMs (Disk Striping + Caching Tuning)

### Problem Statement
An enterprise migrates a self-managed **SQL Server / PostgreSQL** database onto Azure VMs requiring **40,000 IOPS**, **1,200 MB/s throughput**, and sub-millisecond write latency on transaction logs. A single `P30` Premium SSD (1 TB) caps out at only `5,000 IOPS` and `200 MB/s`.

### Production Storage Architecture Solution
1. **Select an `s`-Series VM with High Uncached Disk Throughput:** Choose `Standard_E16ds_v5` (supports up to **25,600–51,200 uncached IOPS** and `1,200 MB/s` disk bandwidth — *warning: VM-level IOPS cap always throttles disks if you under-size the VM!*).
2. **Separate Data, Transaction Log, and TempDB Across Distinct Disk Configurations:**
   - **Data Files (`/var/lib/pgdata`):** Either **1x Premium SSD v2** provisioned explicitly to `40,000 IOPS` & `1,200 MB/s` (cheaper & dynamically resizable without downtime!) OR **RAID-0 Striping** (`mdadm` / Windows Storage Spaces) across 8x `P30` disks with **`Host Caching = ReadOnly`**!
   - **Transaction Logs (`/var/lib/pgwal`):** Separate Premium SSD v2 or Ultra Disk with **`Host Caching = None`** (never use `ReadWrite` caching on databases — power loss can corrupt uncommitted WAL writes!).
   - **TempDB / Scratch:** Local ephemeral NVMe disk (`/mnt` on `E16ds_v5`) for blistering fast sorts and temp tables (rebuilt automatically on reboot).

---

## 💰 Scenario 3: Slashing Compute Costs by 70% with Mixed Spot + On-Demand VMSS

### Problem Statement
A media startup runs a video transcoding and AI inference worker fleet on 30x `Standard_F8s_v2` Pay-As-You-Go VMs, burning **\$14,500/month**. Jobs are idempotent and pulled from **Azure Service Bus** queues.

### FinOps Architecture Solution
- **VMSS Flexible Orchestration with Mixed Priorities:**
  - **Base Capacity (6 instances):** On-Demand `Standard_F8s_v2` covered by a **1-Year Azure Savings Plan** (guarantees minimum baseline SLA even if Spot capacity drops).
  - **Burst Capacity (up to 40 instances):** **Azure Spot VMs** (`maxPrice = -1`, eviction policy `Delete`, 75–85% cheaper than PayG!) scaled automatically based on **Service Bus Queue Depth**.
- **Graceful 30-Second Eviction Handler:** A lightweight daemon inside each Spot VM polls the **Azure IMDS Scheduled Events endpoint** (`http://169.254.169.254/metadata/scheduledevents?api-version=2020-07-01`) every 5 seconds. Upon receiving a `Preempt` event, the worker stops accepting new messages, checkpoints progress to Blob Storage, and returns the message to Service Bus cleanly!
- **Result:** Monthly compute spend drops from **\$14,500 → \$4,100** (~72% reduction) with zero job loss.

---

## 🛡️ Scenario 4: Internal Layer-4 Microservice Mesh Behind Internal Standard Load Balancer

### Problem Statement
A multi-tier banking platform exposes a frontend tier via Application Gateway, which calls an internal gRPC order-matching engine running on VMs inside `snet-backend` (`10.10.2.0/24`). The engine requires sub-millisecond L4 TCP passthrough with zero public exposure.

### Architecture Design
- Deploy an **Internal Azure Standard Load Balancer** (private frontend IP `10.10.2.100`, Zone-Redundant) in front of the backend VMSS.
- Configure **HA Ports** (if routing through NVAs) or explicit TCP `50051` load balancing rules with **Floating IP (Direct Server Return)** when required by clustering software (e.g., SQL Server Always On AG listeners!).
- Configure **TCP/HTTP Health Probe** on port `50051` every 5 seconds (unhealthy threshold = 2 probes) — remember to keep `AzureLoadBalancer` (`168.63.129.16`) allowed in the backend NSG!
- Attach an **Azure NAT Gateway** to `snet-backend` because **Standard Load Balancer is Secure-by-Default** (VMs behind an Internal Standard LB have **no implicit outbound internet access** unless explicitly provided via NAT Gateway or Public LB outbound rules!).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Azure Application Gateway Layer 7 and WAF](./06-Azure-Application-Gateway-Layer-7-and-WAF.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
