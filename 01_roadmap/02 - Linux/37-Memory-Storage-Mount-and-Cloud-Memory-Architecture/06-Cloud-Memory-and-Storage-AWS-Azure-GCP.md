# 06 — How Cloud Platforms (AWS, Azure, GCP) Use Memory & Storage

In public clouds, memory and storage span **VM hypervisor allocation**, **network-attached block storage vs local NVMe**, **in-memory managed caches**, and **serverless memory-coupled compute**.

---

## 1. Cloud Compute & VM Memory Architecture

| Concept | AWS (EC2 / Nitro) | Microsoft Azure | Google Cloud (GCP) |
|---|---|---|---|
| **General Purpose (Balanced ~1:4 vCPU:RAM)** | `M6i` / `M7i` / `M7g` (Graviton) | `D-series` (`D4s_v5`) | `N2` / `N2D` / `C3` / `E2` |
| **Memory-Optimized (~1:8 to 1:32+ vCPU:RAM)** | `R6i` / `R7i` (1:8), `X2idn` (1:16–1:32), `U-series` (High Memory up to 24 TB) | `E-series` (`E8s_v5`), `M-series` (up to 11.4 TB) | `N2-highmem`, `M2` / `M3` (Ultra-highmem up to 11+ TB) |
| **Hypervisor Overhead** | **AWS Nitro System** offloads networking/EBS/security to dedicated hardware cards → near-100% host RAM delivered to guest VM! | Hyper-V host partition reserves small RAM overhead per VM | KVM + Andromeda/Titanium offload cards |
| **Spot / Preemptible Eviction** | 2-minute warning before RAM & VM reclaimed | 30-second eviction notice | 30-second preemption (`SIGTERM`) |

> **vCPU vs RAM Reality:** On hyper-threaded x86 cloud instances, **1 vCPU = 1 hardware thread** (half a physical core), whereas ARM instances (AWS **Graviton**, GCP **Axion**, Azure **Cobalt**) give **1 vCPU = 1 full physical core**—making RAM bandwidth and cache efficiency far more predictable per vCPU.

---

## 2. Cloud Block Storage (HDD vs SSD vs Local NVMe)

Cloud block disks (**AWS EBS**, **Azure Managed Disks**, **GCP Persistent Disks**) are **network-attached distributed storage**, NOT local physical disks inside the server—unless you explicitly use **Instance Store / Local SSD**!

### A. Network-Attached Persistent Block Storage
| Tier | AWS EBS | Azure Managed Disks | GCP Persistent Disk / Hyperdisk | Best Workload |
|---|---|---|---|---|
| **High-Performance NVMe/SSD** | `io2` / `io2 Block Express` (up to 256,000 IOPS, sub-ms) | Ultra Disk / Premium SSD v2 | `pd-extreme` / Hyperdisk Extreme | Tier-1 OLTP databases, SAP HANA |
| **Balanced General SSD** | **`gp3`** (3,000 baseline IOPS + independent IOPS/throughput tuning!) | Premium SSD / Standard SSD | `pd-balanced` / `pd-ssd` / Hyperdisk Balanced | OS boot disks, Kubernetes PVCs, microservices |
| **Throughput HDD** | `st1` (Throughput Optimized HDD) | Standard HDD | `pd-standard` (HDD) | Big data, Kafka sequential streams, ETL |
| **Cold / Archival HDD** | `sc1` (Cold HDD) | Standard HDD | `pd-standard` | Infrequently accessed archives |

### B. Ephemeral Local NVMe Storage (Critical Cloud Trap!)
- **AWS Instance Store (`c5d`, `i3en`, `m6id`)**, **Azure Temp Disk (`/dev/sdb` on `D*d_v5`)**, and **GCP Local SSD**:
  - Physically soldered NVMe drives on the bare-metal hypervisor host (**millions of IOPS, microseconds latency**).
  - **VOLATILE ON STOP/TERMINATE:** Stopping or deallocating the VM **permanently wipes** Instance Store / Local SSD data (only survives OS `reboot`, NOT `stop`!). Never put a database's sole copy here—use it for Swap, Kubernetes scratch, or replicated caches!

---

## 3. Cloud Shared File, Object & In-Memory Services

1. **Shared Network File Systems (NFS / SMB — `ReadWriteMany`):**
   - **AWS EFS**, **Azure Files**, **GCP Filestore**. Mounted via `/etc/fstab` or Kubernetes CSI across hundreds of nodes simultaneously (higher latency than local SSD, billed per GB/month).
2. **Object Storage (Not POSIX Block Storage!):**
   - **AWS S3**, **Azure Blob Storage**, **GCP Cloud Storage**. Accessed via HTTP REST APIs (cannot be formatted with `mkfs.ext4` or mounted natively as a true POSIX database disk).
3. **Managed In-Memory Caches (100% RAM):**
   - **AWS ElastiCache (Valkey / Redis)**, **Azure Cache for Redis**, **GCP Memorystore**.
   - Keep working datasets entirely in RAM for `<1 ms` responses; configure `maxmemory-policy` (`allkeys-lru` vs `noeviction`) and `reserved-memory` for fork/snapshot (`BGSAVE` uses Copy-on-Write RAM!).
4. **Serverless Memory Coupling (AWS Lambda / GCP Cloud Run):**
   - In **AWS Lambda**, configuring Memory (`128 MB` → `10,240 MB`) **proportionally scales vCPU and network bandwidth** (`1,769 MB` = 1 full vCPU). Increasing Lambda memory often makes CPU-bound jobs finish faster and *cheaper*!
   - In **Cloud Run**, containers hold an in-memory `tmpfs` root/writable filesystem—any files written to `/tmp` consume your container's **RAM limit**!
