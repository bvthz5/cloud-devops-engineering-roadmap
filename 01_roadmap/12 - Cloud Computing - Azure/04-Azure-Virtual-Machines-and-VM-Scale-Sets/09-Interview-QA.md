# 09 - Interview Q&A: Azure Virtual Machines, Managed Disks, VMSS & Load Balancing

> **Focus:** Senior Cloud/DevOps interview questions covering VM SKU anatomy, Stopped vs. Deallocated billing, Managed Disk types & Host Caching, Availability Sets vs. Availability Zones, VMSS Flexible vs. Uniform orchestration, Standard Load Balancer vs. Application Gateway, and Spot VMs.

---

### Q1. What happens to billing, Temporary Disk data, and Dynamic Public IPs when you run `sudo shutdown -h now` inside a VM vs. `az vm deallocate`?
**Answer:**
- **`sudo shutdown -h now` (or `az vm stop`):** Enters **`Stopped (Allocated)`** state. Azure **keeps the physical host hardware reserved** for the VM. You **STILL PAY full hourly compute charges**, the Temporary Disk remains intact, and Dynamic Public IPs stay reserved.
- **`az vm deallocate` (or clicking Stop in Azure Portal):** Enters **`Stopped (Deallocated)`** state. Azure releases the underlying CPU/RAM back to the datacenter pool:
  - Compute billing drops to **\$0** (you pay only for persistent Managed Disk storage and Static Public IPs).
  - Any data on the local **Temporary Disk** (`/dev/sdb` / `D:`) is **permanently wiped**!
  - Any **Dynamic Public IP** is released (Standard Public IPs are always Static and retained).

---

### Q2. Decode the VM SKU `Standard_E8ds_v5`. What does every letter tell an architect?
**Answer:**
- **`Standard`**: Pricing & capability tier.
- **`E`**: Memory-Optimized family (`1:8` vCPU-to-RAM ratio — `8 vCPU / 64 GB RAM`, built for SQL Server, SAP, Redis).
- **`8`**: Number of vCPUs.
- **`d`**: Includes a **local ephemeral NVMe Temporary Disk** on the host (crucial for SQL `tempdb` or swap; `E8s_v5` without `d` has no temp disk!).
- **`s`**: **Premium SSD / Ultra Disk capable** (supports high-performance managed SSD storage).
- **`v5`**: 5th-generation Intel Ice Lake / Sapphire Rapids processor architecture.

---

### Q3. Compare Azure Managed Disk tiers (Standard HDD, Standard SSD, Premium SSD, Premium SSD v2, Ultra Disk). When do you choose Premium SSD v2 over Premium SSD v1?
**Answer:**
- **Standard HDD:** Dev/test, infrequent backups, cheapest.
- **Standard SSD:** Entry web servers, light dev/test workloads needing consistent latency.
- **Premium SSD (v1):** Production OS disks & general databases; IOPS and throughput are rigidly **coupled to disk size** (`P30` 1 TB = 5,000 IOPS / 200 MB/s).
- **Premium SSD v2 (Modern Database Default):** **Decouples Capacity, IOPS (up to 80,000), and Throughput (up to 1,200 MB/s)** independently — you can provision a small 200 GB database disk with 25,000 IOPS without overpaying for a 4 TB disk, AND dynamically tune IOPS online with zero downtime! *(Note: Cannot be used as an OS disk and requires Availability Zones.)*
- **Ultra Disk:** Extreme sub-millisecond I/O for Tier-0 SAP HANA / massive transactional SQL (up to **400,000 IOPS**, **10,000 MB/s**).

---

### Q4. Why should Database Data Disks use `ReadOnly` host caching and Transaction Log (WAL) disks use `None` caching — and NEVER `ReadWrite`?
**Answer:**
- **OS Disk:** Uses **`ReadWrite`** caching for fast OS boot and file operations.
- **Database Data Disks (`.mdf` / `pgdata`):** Use **`ReadOnly`** caching — frequent random database reads hit the ultra-fast host SSD cache while writes bypass the cache directly to durable 3x-replicated Azure Storage.
- **Database Transaction Log Disks (`.ldf` / `pg_wal`):** Use **`None`** caching — WAL writes are sequential append-only and rarely re-read; bypassing host cache prevents cache pollution and guarantees zero write-back corruption on unexpected host power loss!
- **Why NEVER `ReadWrite` for Databases:** A sudden physical host crash loses dirty write-back blocks sitting in volatile host cache, causing **database corruption**!

---

### Q5. Compare Availability Sets vs. Availability Zones vs. VMSS Flexible Orchestration.
**Answer:**
- **Availability Set (`99.95%` SLA):** Legacy grouping inside a **single datacenter** across up to **3 Fault Domains** (racks/power) and **20 Update Domains** (maintenance reboots). Survives rack failure, **NOT** full datacenter outage.
- **Availability Zones (`99.99%` SLA):** 3 physically independent datacenters within a region (< 2 ms latency). Survives an entire datacenter building failure.
- **VMSS Flexible Orchestration (Modern Recommendation):** Supersedes Availability Sets! Allows mixing standard standalone VMs + Spot VMs + diverse SKUs inside a single scale set, spreading across **both Availability Zones AND Fault Domains**, with full standard VM APIs and automatic instance repair.

---

### Q6. Compare Azure Load Balancer (Standard) vs. Azure Application Gateway (v2) vs. Azure Front Door.
**Answer:**
| Feature | Azure Load Balancer (Standard) | Azure Application Gateway (v2) | Azure Front Door |
| :--- | :--- | :--- | :--- |
| **OSI Layer** | **Layer 4** (TCP / UDP) | **Layer 7** (HTTP / HTTPS / WebSockets) | **Layer 7 Global** (HTTP / HTTPS + CDN) |
| **Scope** | Regional (Zone-Redundant) | Regional (Zone-Redundant) | **Global** (Anycast Edge PoPs) |
| **WAF & SSL Offload** | ❌ No | ✅ Yes (`WAF_v2`, OWASP CRS, TLS termination) | ✅ Yes (Global Edge WAF + Caching) |
| **Routing Logic** | 5-Tuple Hash (IP/Port) | URL Path (`/api/*`), Host Header, Cookies | Latency, Priority, Weighted Geo-routing |
| **Best Use Case** | Ultra-low-latency TCP/UDP, SQL AGs, internal gRPC, NVAs | Regional web apps, AKS Ingress (AGIC), L7 WAF | Multi-region Active-Active web apps & global APIs |

---

### Q7. Why do VMs placed behind an Internal Standard Load Balancer suddenly lose outbound internet access?
**Answer:**
**Standard Load Balancer is "Secure-by-Default"** (unlike the deprecated Basic LB). Unless a VM has an explicit outbound path, outbound internet connectivity is blocked! To restore secure outbound internet access for backend VMs behind an Internal Standard LB, attach an **Azure NAT Gateway** to the backend subnet (recommended), associate a Public IP with a Public LB outbound rule, or route via Azure Firewall (`0.0.0.0/0`).

---

### Q8. What are Ephemeral OS Disks, and why are they preferred for VMSS and AKS Worker Nodes?
**Answer:**
An **Ephemeral OS Disk** creates the VM's OS disk directly on the **local physical host's SSD cache or temporary disk** instead of remote Azure Storage:
- **Cost:** **\$0** storage charge!
- **Performance:** Sub-millisecond local NVMe/SSD read/write latency.
- **Speed:** Instant OS reimaging and much faster VMSS/AKS scale-out.
- **Trade-off:** Stateless only — you **cannot stop/deallocate** an Ephemeral OS VM (it can only be deleted or reimaged), and host hardware failure wipes the local OS disk (which VMSS/AKS automatically replaces from the golden image!).

---

### Q9. How do you safely mount a Linux Managed Data Disk in `/etc/fstab` so a VM never fails to boot?
**Answer:**
1. Partition & format the disk (`parted` + `mkfs.ext4`).
2. Retrieve its immutable filesystem UUID using `sudo blkid /dev/sdc1`.
3. Add the entry to `/etc/fstab` using **`UUID=...`** (NEVER `/dev/sdc1` because SCSI letters can shift across reboots!) and ALWAYS include the **`nofail`** flag (e.g., `UUID=<uuid> /mnt/data ext4 defaults,nofail 0 2`) so Linux boots cleanly even if the data disk is later detached.
4. Test immediately before rebooting using `sudo mount -a`.

---

### Q10. How does a Spot VM handle eviction gracefully without corrupting batch jobs?
**Answer:**
Azure gives Spot VMs a **30-second advance warning** before eviction via the **Azure IMDS Scheduled Events API** (`http://169.254.169.254/metadata/scheduledevents?api-version=2020-07-01`). Well-architected Spot workloads run a lightweight sidecar/systemd script polling this endpoint every 5 seconds; upon seeing `EventType: Preempt`, the app flushes checkpoints to Azure Blob Storage, stops consuming new queue messages, and exits cleanly before Azure terminates/deallocates the instance.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
