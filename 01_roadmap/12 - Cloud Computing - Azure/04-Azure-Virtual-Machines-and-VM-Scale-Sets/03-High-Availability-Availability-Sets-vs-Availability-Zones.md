# 03 - High Availability: Availability Sets vs. Availability Zones

> **Focus:** IaaS resilience engineering, Fault Domains (FDs) vs. Update Domains (UDs), Availability Sets (99.95% SLA) vs. Availability Zones (99.99% SLA), VMSS Flexible Orchestration, Proximity Placement Groups (PPGs), Composite SLA math, and Cross-Region DR with Azure Site Recovery.

---

## 🏢 1. Availability Sets: Fault Domains vs. Update Domains

An **Availability Set** is a logical grouping of VMs within a single datacenter designed to prevent simultaneous hardware outages or planned maintenance reboots:

```text
┌────────────────────────────────────────────────────────────────────────┐
│                     AVAILABILITY SET (Single Datacenter)               │
│                                                                        │
│   FAULT DOMAIN 0 (Rack 1)       FAULT DOMAIN 1 (Rack 2)                │
│   ├── VM 1 (Update Domain 0)    ├── VM 2 (Update Domain 1)             │
│   └── Independent Power/Network └── Independent Power/Network          │
└────────────────────────────────────────────────────────────────────────┘
```

- **Fault Domain (FD):** Represents physical hardware, a server rack, power supply, and top-of-rack network switch. Azure provides up to **3 Fault Domains** per Availability Set.
- **Update Domain (UD):** Represents a group of VMs that can be rebooted at the same time during planned Azure hypervisor maintenance. Azure provides up to **20 Update Domains** (Azure guarantees a minimum 30-minute recovery window between UD reboots).
- **Critical Limitation:** A VM can **only** be placed into an Availability Set **at creation time** — you cannot move an existing VM into an Availability Set without deleting the VM object and recreating it from its existing Managed Disks!

---

## 📊 2. Single VM vs. Availability Sets vs. Availability Zones vs. Multi-Region

| Resiliency Architecture | Physical Scope | Protection Level | Uptime SLA |
| :--- | :--- | :--- | :---: |
| **Single VM (Standard HDD)** | 1 Host Server | Basic dev/test only. | **`95.0%`** |
| **Single VM (Standard SSD)** | 1 Host Server | Entry production / dev. | **`99.5%`** |
| **Single VM (Premium SSD / Ultra)** | 1 Host Server | Protects against individual drive failure via 3x local storage replicas. | **`99.9%`** |
| **Availability Set (2+ VMs)** | 1 Datacenter Building | Protects against single server rack failure and planned hypervisor reboots. | **`99.95%`** |
| **Availability Zones (2+ VMs across AZs)** | 3 Separate Datacenters | Protects against full datacenter building failure (flooding, power blackout, fiber cut). | **`99.99%`** |
| **Multi-Region Active-Active / ASR** | 2+ Azure Regions | Protects against catastrophic regional disaster (natural disaster, regional grid loss). | **`99.99%+`** |

---

## 🏙️ 3. Zonal vs. Zone-Redundant Architecture

When designing across Availability Zones (`AZ 1`, `AZ 2`, `AZ 3`, interconnected by < 2 ms dark fiber), Azure differentiates two patterns:

```text
           [ Standard Load Balancer (Zone-Redundant Frontend VIP) ]
                 │                       │                       │
      ┌──────────▼──────────┐ ┌──────────▼──────────┐ ┌──────────▼──────────┐
      │ Availability Zone 1 │ │ Availability Zone 2 │ │ Availability Zone 3 │
      │  • VM-Web-01        │ │  • VM-Web-02        │ │  • VM-Web-03        │
      │  • Premium SSD ZRS  │ │  • Premium SSD ZRS  │ │  • Premium SSD ZRS  │
      └─────────────────────┘ └─────────────────────┘ └─────────────────────┘
```

- **Zonal Service:** Pinned to a **specific** zone (e.g., placing `vm-web-01` explicitly in Zone 1, `vm-web-02` in Zone 2). You achieve zone resilience by deploying **multiple zonal instances behind a Zone-Redundant Load Balancer**.
- **Zone-Redundant Service:** Azure **automatically replicates** the resource synchronously across all 3 zones behind a single endpoint (e.g., **Zone-Redundant Standard Load Balancer**, **Application Gateway v2**, **ZRS Managed Disks**, **Zone-Redundant Azure SQL**).
- **Important Note:** Availability Zone numbers (`1`, `2`, `3`) are **logical mappings unique per Subscription**! Zone 1 in Subscription A may physically correspond to Zone 3 in Subscription B.

---

## ⚡ 4. Modern Replacement: VMSS Flexible Orchestration & Proximity Placement Groups

1. **Virtual Machine Scale Sets (Flexible Orchestration Mode — Modern Best Practice):**
   Microsoft now recommends **VMSS with Flexible Orchestration (`FD >= 1`)** instead of legacy Availability Sets! Flexible VMSS lets you mix standard VMs, Spot VMs, different VM sizes, AND spread instances across **both Availability Zones AND Fault Domains** natively — while supporting automatic instance repair and autoscaling!
2. **Proximity Placement Groups (PPGs):**
   Deploying across Availability Zones introduces ~1–2 ms latency between datacenters. For ultra-low-latency tightly coupled apps (SAP HANA app-to-DB, High-Frequency Trading, HPC MPI clusters), attach a **Proximity Placement Group (PPG)** to physically co-locate VMs inside the **exact same datacenter spine/cluster** to achieve sub-millisecond latency. *(Trade-off: PPGs reduce physical placement flexibility and increase `AllocationFailed` risk if you scale aggressively.)*

---

## 📐 5. Composite SLA Math & Cross-Region Disaster Recovery

Architects compute end-to-end **Composite SLA** across serial vs. parallel components:
- **Serial Dependency (All must stay up):** $\text{SLA}_{\text{total}} = \text{SLA}_A \times \text{SLA}_B$
  - Example: Single VM (`99.9%`) + Azure SQL (`99.99%`) = `0.999 × 0.9999 = 99.89%`.
- **Parallel Redundancy (Active-Active failover):** $\text{SLA}_{\text{total}} = 1 - (1 - \text{SLA}_A) \times (1 - \text{SLA}_B)$
  - Example: Two independent regional stacks each at `99.9%` behind Azure Front Door = $1 - (0.001 \times 0.001) = 99.9999\%$ (limited by Front Door's `99.99%` SLA).

### Cross-Region VM Disaster Recovery with Azure Site Recovery (ASR)
Availability Zones do **not** protect against a full regional outage. For IaaS VMs requiring regional DR:
- Enable **Azure Site Recovery (ASR)** directly from the VM blade to continuously replicate Managed Disks block-by-block into a target region (e.g., `East US` → `West US`) with **RPO as low as 30 seconds** and **non-disruptive Test Failovers** in an isolated bubble VNet!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Azure Managed Disks Ultra Premium Standard SSD](./02-Azure-Managed-Disks-Ultra-Premium-Standard-SSD.md) | [Index](../../../README.md) | [04 - Virtual Machine Scale Sets VMSS and Autoscaling →](./04-Virtual-Machine-Scale-Sets-VMSS-and-Autoscaling.md) |
