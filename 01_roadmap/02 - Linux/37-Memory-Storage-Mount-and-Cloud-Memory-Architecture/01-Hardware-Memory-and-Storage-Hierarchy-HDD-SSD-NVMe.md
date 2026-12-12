# 01 — Hardware Memory & Storage Hierarchy (Registers to HDD, SSD, NVMe)

Every compute workload—from a Linux kernel syscall to a Kubernetes Pod or a Cloud VM—relies on a strict **speed-vs-capacity-vs-cost hardware hierarchy**. Moving data closer to the CPU reduces latency by orders of magnitude, while moving down increases persistence and capacity.

---

## 1. Complete Hardware Memory & Storage Hierarchy (Fastest to Slowest)

| Tier | Technology | Volatility | Typical Latency | Typical Bandwidth | Typical Capacity | Primary Role |
|:---:|---|:---:|:---:|:---:|:---:|---|
| **1** | **CPU Registers** | Volatile | **~0.3 – 0.5 ns** (1 cycle) | > 1,000 GB/s | ~1 – 2 KB / core | Immediate operands, instruction pointer (`RIP`), stack pointer (`RSP`) |
| **2** | **L1 Cache (I-Cache / D-Cache)** | Volatile (SRAM) | **~1 ns** (3–4 cycles) | ~500+ GB/s | 32 – 64 KB / core | Private per-core ultra-fast instruction & data cache |
| **3** | **L2 Cache** | Volatile (SRAM) | **~3 – 7 ns** (10–14 cycles) | ~200+ GB/s | 512 KB – 2 MB / core | Private per-core (or small cluster) unified cache |
| **4** | **L3 Cache (LLC)** | Volatile (SRAM) | **~12 – 25 ns** (40–60 cycles) | ~100+ GB/s | 16 MB – 256+ MB | Shared across all cores on a CPU socket |
| **5** | **Main Memory (RAM - DDR4/DDR5)** | Volatile (DRAM) | **~50 – 100 ns** | ~40 – 300 GB/s | 8 GB – 4 TB+ | Active OS kernel, running processes, page cache |
| **6** | **NVMe SSD (PCIe Gen4/Gen5)** | Non-Volatile (NAND) | **~10 – 80 µs** | ~3,500 – 14,000 MB/s | 250 GB – 30 TB+ | High-IOPS databases, cloud boot/OS volumes, local ephemeral NVMe |
| **7** | **SATA / SAS SSD** | Non-Volatile (NAND) | **~50 – 150 µs** | ~500 – 550 MB/s (SATA) | 250 GB – 16 TB | General purpose SSD storage bottlenecked by AHCI/SATA bus |
| **8** | **HDD (Spinning Magnetic Disk)** | Non-Volatile (Platters) | **~5 – 15 ms** | ~80 – 200 MB/s | 1 TB – 24 TB+ | Cold archives, sequential throughput logs, cheap bulk storage |

> **Mental Scale Anchor:** If 1 CPU cycle (Register access) equals **1 second**, then RAM access is roughly **3 minutes**, an NVMe SSD read is roughly **1 day**, and a spinning HDD seek is roughly **6 months**.

---

## 2. Volatile Memory: SRAM vs DRAM

### Static RAM (SRAM — Used in L1/L2/L3 CPU Caches)
- Stores each bit using a **6-transistor flip-flop** circuit; retains data as long as power is applied without needing periodic refresh cycles.
- Extremely fast and expensive per megabyte; sits directly on the CPU silicon die.
- Data moves between RAM and CPU caches in fixed **64-byte Cache Lines** (false sharing occurs when two CPU cores modify different variables sitting on the same 64-byte cache line!).

### Dynamic RAM (DRAM — DDR4 / DDR5 System Memory)
- Stores each bit as an electrical charge in a **single capacitor + transistor**, which leaks charge and requires the memory controller to **refresh** rows every ~64 ms.
- **ECC (Error-Correcting Code) RAM:** Enterprise servers and cloud hosts add extra parity bits to detect and automatically fix single-bit flips caused by cosmic rays or electrical noise.
- **NUMA (Non-Uniform Memory Access):** Multi-socket servers attach separate banks of DRAM directly to each CPU socket. Accessing RAM attached to a *remote* socket across the interconnect (UPI/Infinity Fabric) adds ~30–50% latency penalty.

---

## 3. Non-Volatile Storage: HDD vs SATA SSD vs NVMe SSD

| Dimension | HDD (Hard Disk Drive) | SATA SSD (Solid State Drive) | NVMe SSD (PCIe) |
|---|---|---|---|
| **Physical Medium** | Spinning magnetic platters + mechanical actuator arm (5,400–15,000 RPM) | NAND Flash chips over SATA III cable + AHCI protocol | NAND Flash chips wired directly into CPU **PCIe lanes** |
| **Queue Depth & Parallelism** | **1 queue**, 32 commands (NCQ); mechanical head seeks sequentially | **1 queue**, 32 commands (AHCI legacy disk bottleneck) | **Up to 64,000 queues**, **64,000 commands per queue** |
| **Random 4K IOPS** | **~75 – 200 IOPS** (crushed by random reads/writes) | **~30,000 – 90,000 IOPS** | **~200,000 – 1,500,000+ IOPS** |
| **Sequential Read/Write** | ~100 – 200 MB/s (outer tracks faster than inner) | ~500 – 550 MB/s (capped by 6 Gbps SATA bus) | ~3,500 – 14,000+ MB/s (Gen4/Gen5 x4) |
| **Wear & Maintenance** | Mechanical wear, fragmentation hurts heavily | Finite P/E (Program/Erase) cycles (**TBW**); requires **TRIM** (`fstrim`) & Garbage Collection | Same NAND Flash physics + higher controller parallelism; requires **TRIM** |
| **Best DevOps Use Case** | Cold backups, Kafka sequential commit logs (cost-optimized), archival | Legacy servers, budget boot disks | Databases (PostgreSQL, etcd), Kubernetes nodes, CI/CD runners |

### Key SSD Internals Every Engineer Should Know
1. **Pages vs Blocks & Write Amplification:** NAND Flash reads/writes in **Pages** (4–16 KB) but can only **erase** in much larger **Blocks** (256 KB – several MB). Updating a 4 KB block requires reading an entire block, erasing it, and rewriting it (*Read-Modify-Write*).
2. **FTL (Flash Translation Layer) & Wear Leveling:** The SSD controller maps logical block addresses (LBAs) to physical flash cells so writes spread evenly across the drive instead of burning out one hot cell.
3. **TRIM (`fstrim` / `discard`):** When Linux deletes a file, the filesystem unlinks metadata without telling the drive which blocks are free. **TRIM** notifies the SSD controller so it can pre-erase dead blocks in the background, preventing sudden write-latency cliffs.
