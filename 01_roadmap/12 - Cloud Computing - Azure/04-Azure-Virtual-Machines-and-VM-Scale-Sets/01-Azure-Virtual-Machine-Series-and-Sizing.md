# 01 - Azure Virtual Machine Series, Sizing, Disks & Lifecycle Management

> **Focus:** IaaS compute fundamentals, VM size naming convention, VM family classifications (B, D, E, F, L, N), OS image marketplace, Generation 2 & Trusted Launch security, Managed Disks breakdown (OS, Temp, Data, Ephemeral), pricing & Spot VMs, compute lifecycle (Stop vs. Deallocate), and the 7-Tab Azure Portal VM Creation flow.

---

## 💻 1. Azure Virtual Machines (VM) Architecture

An Azure Virtual Machine is an **Infrastructure as a Service (IaaS)** resource. Azure provides the physical datacenter hardware, hypervisor, and network connectivity; you own and manage the Operating System, middleware, runtime environment, application code, and data.

```text
┌────────────────────────────────────────────────────────┐
│                   Azure Virtual Machine                │
│                                                        │
│  ┌────────────────┐ ┌────────────────┐ ┌─────────────┐ │
│  │    OS Disk     │ │   Data Disk    │ │  Temp Disk  │ │
│  │ (Managed SSD)  │ │ (Managed SSD)  │ │(Local Host) │ │
│  │ Persistent     │ │ Persistent     │ │ Ephemeral   │ │
│  └────────────────┘ └────────────────┘ └─────────────┘ │
│          │                  │                 │        │
└──────────┼──────────────────┼─────────────────┼────────┘
           ▼                  ▼                 ▼
  Azure Managed Disks Storage Subsystem     Host RAM/SSD
```

---

## 🏷️ 2. Azure VM Size Naming Syntax Decoded

Azure uses a structured naming syntax for all VM SKUs:

```text
         Standard_D4s_v5
         │        │││  │
         │        │││  └── Generation: Version 5 (Processor microarchitecture)
         │        ││└───── Sub-feature: "s" = Premium SSD capable
         │        │└────── vCPU Count: 4 Virtual CPUs
         │        └─────── Family: "D" = General Purpose
         └──────────────── Pricing Tier: "Standard" (Production Grade)
```

### 🔠 Sub-letter Attribute Table:
- **`s`**: Premium SSD / Ultra Disk capable (e.g., `Standard_D4s_v5`). Non-`s` sizes only support Standard HDD/SSD.
- **`a`**: AMD EPYC processor based (cost-optimized).
- **`p`**: ARM64 processor based (Ampere Altra / Cobalt CPUs with exceptional power and cost efficiency).
- **`m`**: Memory-intensive SKU variant (higher RAM per vCPU).
- **`d`**: Includes a fast local ephemeral scratch disk on the physical hypervisor host (e.g., `Standard_D4ds_v5` has a local temp disk; `Standard_D4s_v5` does NOT!).
- **`i`**: Isolated physical host dedicated to a single customer.
- **`c`**: Confidential computing (AMD SEV-SNP / Intel TDX hardware memory encryption).

---

## 📊 3. Master Azure VM Families Comparison Matrix

| Family | Series | vCPU : RAM Ratio | Real-World Workload Suitability | Analogy |
| :--- | :--- | :---: | :--- | :--- |
| **General Purpose** | **B, D, Dsv5, Dasv5** | `1 : 4` | Web servers, dev/test environments, small to medium databases, CI/CD runners. | Daily commuter SUV; versatile and dependable. |
| **Compute Optimized** | **F, Fsv2, Fx** | `1 : 2` | High CPU-to-memory workloads, batch processing, web analytics engines, video transcoding. | Lightweight sports car built for pure acceleration. |
| **Memory Optimized** | **E, Edsv5, M** | `1 : 8` | Large in-memory relational databases (SQL Server, Oracle), SAP HANA, Redis caching clusters. | High-capacity cargo ship built to transport massive loads. |
| **Storage Optimized** | **L, Lsv3, Lasv3** | `1 : 8` + NVMe | Low-latency local NVMe I/O, NoSQL databases (Cassandra, MongoDB), Elasticsearch clusters. | Flatbed transport freight truck designed for direct heavy cargo. |
| **GPU Accelerated** | **NC, ND, NV** | Dedicated GPU | Deep learning / LLM AI training, 3D CAD visualization, seismic simulation, video rendering. | Specialized movie studio rendering farm. |
| **High Performance Compute** | **HB, HC, HX** | InfiniBand RDMA | Fluid dynamics, weather modeling, molecular dynamics, finite element analysis. | Supercomputer cluster linked by fiber optics. |
| **Burstable Economy** | **B-Series (B2s, B2ls_v2)** | Dynamic | Small workloads that stay idle and burst up to 100% CPU when traffic arrives using accumulated CPU credits. | Scooter with an on-demand turbo booster button. |

---

## 💽 4. VM Disks Architecture: OS vs. Data vs. Temp vs. Ephemeral OS

Every Azure VM supports distinct disk architectures:

| Disk Type | Persistent? | Default Location | Description & Best Practice |
| :--- | :---: | :--- | :--- |
| **OS Disk** | **Yes** | Azure Managed Disks | Boots the operating system. Max size 4 TB (typically 30–128 GB). Registered as `/dev/sda` (Linux) or `C:` (Windows). |
| **Temporary Disk** | ❌ **NO** | Physical Hypervisor Host | Fast local NVMe/SSD on the host machine (only on `d`-series SKUs like `D2ds_v5`). **DATA IS LOST ON STOP/DEALLOCATE**. Used solely for pagefiles, swap, and `tempdb`. |
| **Data Disk** | **Yes** | Azure Managed Disks | Dedicated virtual disks attached for databases and application files. Max 32–64 TB each. Up to 64 disks per VM. |
| **Ephemeral OS Disk** | ❌ **NO** | Local Host OS Cache / Temp SSD | **Free storage cost** + ultra-low latency + near-instant VM reimaging! Ideal for **stateless AKS nodes and VMSS instances** (cannot be deallocated; only deleted/rebuilt). |

---

## 🔐 5. VM Generations & Trusted Launch Security

- **Generation 2 VMs (Default Standard):** UEFI-based boot architecture supporting OS disks > 2 TB, **Trusted Launch**, Shielded/Confidential VMs, and **NVMe** disk controllers. Always prefer **Gen 2** images (e.g., `Ubuntu2404`, Windows Server 2022/2025 Gen2).
- **Trusted Launch (Default on Gen 2):** Hardens VMs against bootkits, rootkits, and kernel-level malware at zero extra cost by enabling:
  1. **Secure Boot:** Cryptographically verifies OS bootloader and kernel signatures before boot.
  2. **vTPM (Virtual Trusted Platform Module 2.0):** Dedicated hardware-isolated vault for boot attestation, BitLocker/LUKS key sealing, and Defender for Cloud integrity checks.

---

## 💰 6. VM Pricing Models & Cost Optimization

| Pricing Model | Typical Discount | Commitment | Best Workload Fit |
| :--- | :---: | :--- | :--- |
| **Pay-As-You-Go (PayG)** | 0% (List Price) | None (billed per second) | Short-term spikes, unpredictable dev/test, quick prototypes. |
| **Azure Savings Plan for Compute** | Up to **65%** | 1 or 3 years (hourly \$ spend commitment) | Flexible teams migrating across VM families, regions, AKS, and Container Apps. |
| **Reserved VM Instances (RIs)** | Up to **72%** | 1 or 3 years (specific VM family + region) | Steady-state 24x7 baseline production servers & databases. |
| **Azure Hybrid Benefit (AHB)** | Up to **40–85%** (combined with RIs) | Existing Windows Server / SQL / RHEL licenses with Software Assurance | Enterprises migrating licensed Windows Server or SQL Server workloads to Azure. |
| **Azure Spot VMs** | Up to **90%** | None — **evictable with 30-second notice!** | Stateless batch jobs, CI/CD build runners, ML training checkpoints, fault-tolerant rendering. *(Configure Eviction Policy: `Deallocate` vs. `Delete`.)* |

---

## 🛑 7. Critical Compute Lifecycle: Stopped vs. Deallocated

Understanding compute state transitions is mandatory for cost optimization:

```text
   [Running] ──(OS Shutdown or az vm stop)──► [Stopped / Allocated]
                                                    │  (Still occupies host CPU/RAM)
                                                    │  (COMPUTE CHARGES CONTINUE!)
                                                    ▼
                                           [Deallocated]
                                           (Compute released)
                                           (COMPUTE CHARGES DROP TO $0!)
                                           (Only pay for persistent disk storage)
```

- **Stopped (Allocated):** Triggered when shutting down the VM from inside the OS (`sudo shutdown -h now`) or via `az vm stop`. The hypervisor host retains the CPU/RAM hardware allocation. **You are still billed for full compute hourly rates.**
- **Deallocated:** Triggered via Azure Portal (**Stop** button in Overview blade) or CLI (`az vm deallocate`). Azure releases the hardware back to the datacenter pool. **Compute billing halts completely.** You only pay small storage fees for persistent Managed Disks and any static Public IP.

---

## 🧭 8. Overview: Creating an Azure VM in the Portal (All 7 Wizard Tabs)

When you click **Virtual Machines → `+ Create` → `Azure virtual machine`** in the Azure Portal, Azure walks you through **7 structured configuration tabs**:
1. **Basics:** Subscription, Resource Group, VM Name, Region, Availability Options (AZ / AvSet), Security Type (`Trusted launch`), OS Image (`Ubuntu Server 24.04 LTS - Gen2`), VM Size (`Standard_B2s` / `Standard_D2s_v5`), Authentication (`SSH public key` or Password).
2. **Disks:** OS Disk type (`Premium SSD LRS`), Encryption at host, Delete with VM toggle, and **Create and attach a new Data Disk** (with ReadOnly/None caching).
3. **Networking:** VNet, Subnet, Public IP (Standard SKU or None for Bastion), NIC NSG inbound ports (`22`, `80`, `443`), Accelerated Networking, Load Balancing attachment.
4. **Management:** Microsoft Entra ID login, **System-Assigned Managed Identity**, **Auto-shutdown** schedule (crucial for dev cost control!), Backup & Guest OS Patching.
5. **Monitoring:** Recommended Alert Rules (CPU > 80%, Memory, Disk), **Boot Diagnostics** (Serial Console & screenshot capture), OS Guest Diagnostics.
6. **Advanced:** **Extensions** (Custom Script, Azure Monitor Agent), **`cloud-init` Custom Data** (bootstrap Nginx/Docker automatically on first boot!), Host Group, Proximity Placement Group.
7. **Tags → Review + Create:** FinOps metadata (`Environment`, `Owner`, `CostCenter`), ARM pre-flight validation, and **Export ARM/Bicep Template** before clicking Create!

> 👉 **For the complete step-by-step Portal walkthrough + CLI, Bicep, Terraform, Disk Mounting, and Production VMSS Demo Project, see [10 - Hands-On Practice](./10-Hands-On-Practice.md)!**

---

### 💻 Production Azure CLI VM Deployment

```bash
# 1. Create a Resource Group
az group create --name demo-rg --location eastus

# 2. Deploy an Ubuntu 24.04 LTS Gen2 VM (B2s Burstable) with Trusted Launch & Managed Identity
az vm create \
  --resource-group demo-rg \
  --name my-ubuntu-vm \
  --image Ubuntu2404 \
  --size Standard_B2s \
  --security-type TrustedLaunch \
  --enable-secure-boot true \
  --enable-vtpm true \
  --assign-identity \
  --admin-username azureuser \
  --generate-ssh-keys

# 3. Open Port 22 for SSH Management (Lab only — use Azure Bastion in Production!)
az vm open-port --port 22 --resource-group demo-rg --name my-ubuntu-vm

# 4. Deallocate VM when not in use (Stops compute billing!)
az vm deallocate --resource-group demo-rg --name my-ubuntu-vm

# 5. Start VM again
az vm start --resource-group demo-rg --name my-ubuntu-vm
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (03-Azure-Virtual-Networks-VNet-Peering-and-NSGs)](../03-Azure-Virtual-Networks-VNet-Peering-and-NSGs/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Azure Managed Disks Ultra Premium Standard SSD →](./02-Azure-Managed-Disks-Ultra-Premium-Standard-SSD.md) |
