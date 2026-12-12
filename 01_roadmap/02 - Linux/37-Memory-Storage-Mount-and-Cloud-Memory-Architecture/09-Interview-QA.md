# 09 — Interview Q&A: Memory, Storage, Linux Mounts, Docker, K8s & Cloud

### Q1. Explain the full hardware memory and storage hierarchy from CPU Registers down to HDD.
**Difficulty:** Beginner | **Answer:** Data moves across tiers trading speed for capacity and persistence: **CPU Registers** (~0.5 ns) → **L1/L2/L3 SRAM Caches** (1–25 ns) → **Main DRAM / RAM** (50–100 ns, volatile) → **NVMe SSD** (10–80 µs, PCIe parallel queues) → **SATA SSD** (50–150 µs, AHCI single-queue bottleneck) → **HDD** (5–15 ms, spinning mechanical platters).

---

### Q2. Why is an NVMe SSD orders of magnitude faster than a SATA SSD and an HDD?
**Difficulty:** Intermediate | **Answer:** An HDD uses spinning platters with mechanical head seeks (~75–200 IOPS). A SATA SSD removes moving parts but connects over a legacy SATA bus using the AHCI protocol, which supports only **1 command queue of 32 commands**. An **NVMe SSD** attaches directly to CPU **PCIe lanes** and supports up to **64,000 queues with 64,000 commands per queue**, reaching hundreds of thousands to millions of IOPS.

---

### Q3. What are all the main types of memory tracked by the Linux kernel in `/proc/meminfo` and `free -h`?
**Difficulty:** Intermediate | **Answer:** Linux divides physical RAM into **Anonymous Memory** (process Heap & Stack), **Page Cache** (file reads cached in RAM for speed), **Dirty Pages** (modified cache pages awaiting disk flush), **Buffers** (raw block-device metadata), **Slab/SLUB Cache** (kernel `dentry` and `inode` object caches), **Shared Memory / `tmpfs`** (`Shmem`), **HugePages** (2 MB/1 GB TLB-optimized pages), and optional **Swap / `zram`** overflow.

---

### Q4. In `free -h`, why is `free` often very small while `available` is large? Which should you monitor?
**Difficulty:** Beginner | **Answer:** Always monitor **`available`**, not `free`. Linux treats idle RAM as wasted hardware and fills unused RAM with reclaimable **Page Cache (`buff/cache`)** and reclaimable Slab (`SReclaimable`). When an application needs memory, the kernel instantly evicts clean Page Cache pages without hitting disk.

---

### Q5. What is the difference between `RSS`, `VSZ`, `PSS`, and `USS` for a Linux process?
**Difficulty:** Advanced | **Answer:** **`VSZ`** is total virtual address space reserved (including unallocated `malloc` regions and shared libraries). **`RSS`** is physical RAM frames currently mapped to the process (double-counting shared libraries across processes). **`PSS`** divides shared pages proportionally across processes using them (best for summing fleet RAM), and **`USS`** is purely private RAM freed immediately if the process exits.

---

### Q6. Walk through the exact step-by-step order to attach, format, and permanently mount a new disk in Linux.
**Difficulty:** Intermediate | **Answer:**
1. **Discover device:** `lsblk -f` and `sudo blkid` (identify `/dev/nvme1n1`).
2. **Partition (optional/recommended):** `parted` or `fdisk` with **GPT** (`/dev/nvme1n1p1`).
3. **Optional LVM:** `pvcreate` → `vgcreate` → `lvcreate` for live resizing (`lvextend -r`).
4. **Format filesystem:** `sudo mkfs.ext4` or `sudo mkfs.xfs`.
5. **Create mount point & mount:** `sudo mkdir -p /mnt/data && sudo mount /dev/nvme1n1p1 /mnt/data`.
6. **Persist in `/etc/fstab` & verify:** Add `UUID=... /mnt/data ext4 defaults,noatime,nofail 0 2` and test with `sudo mount -a && sudo findmnt --verify`.

---

### Q7. Why should you always use `UUID=` and `nofail` in `/etc/fstab`?
**Difficulty:** Intermediate | **Answer:** Raw device names like `/dev/sdb1` can shift if disks are added, removed, or reordered at boot, whereas a filesystem **UUID** is permanently tied to the formatted volume. Adding **`nofail`** prevents `systemd` from dropping the server into Emergency Rescue Mode if a secondary data disk is detached or unavailable during startup.

---

### Q8. What is the difference between `tmpfs` and `ramfs`, and where does Linux use `tmpfs` by default?
**Difficulty:** Intermediate | **Answer:** Both store files directly in RAM. **`tmpfs`** enforces a strict `size=` limit (default 50% RAM), shows accurate capacity in `df -h`, and can swap pages under pressure; **`ramfs`** has no size limit and can exhaust 100% of kernel RAM and crash the host. Linux uses `tmpfs` for **`/dev/shm`** and **`/run`**.

---

### Q9. How does Docker enforce memory limits, and what is the trap with `--memory-swap`?
**Difficulty:** Intermediate | **Answer:** Docker enforces memory via Linux **cgroups** (`memory.max`), counting process anonymous RAM, container Page Cache, Slab, and `/dev/shm` (`tmpfs`). The common trap is **`--memory-swap`**: it specifies **RAM + Swap combined**, not Swap alone. Setting `--memory=512m --memory-swap=512m` gives **0 swap**, while `--memory=512m --memory-swap=1g` gives 512 MB RAM + 512 MB Swap.

---

### Q10. Why do Kubernetes Pods get `OOMKilled` (`Exit Code 137`), and how do QoS classes affect eviction?
**Difficulty:** Intermediate | **Answer:** Unlike CPU (which is compressible and throttles), **Memory is non-compressible**: crossing `resources.limits.memory` triggers an immediate kernel cgroup OOM Kill (`Exit Code 137`). Under node memory pressure, Kubernetes evicts **`BestEffort`** Pods (`oom_score_adj: 1000`, no requests/limits) first, **`Burstable`** second, and **`Guaranteed`** (`requests == limits` for CPU and Memory, `oom_score_adj: -997`) last.

---

### Q11. How can an `emptyDir` volume cause a Kubernetes Pod to crash with `OOMKilled`?
**Difficulty:** Advanced | **Answer:** If `emptyDir` sets **`medium: Memory`**, Kubernetes mounts a RAM-backed **`tmpfs`**. Every megabyte written into that directory counts directly against the Pod's `limits.memory` cgroup ceiling—potentially exhausting memory even when the application heap itself is small.

---

### Q12. Compare AWS EBS (`gp3` / `io2` / `st1`), AWS Instance Store, EFS, and S3 for memory/storage behavior.
**Difficulty:** Intermediate | **Answer:** **EBS** (`gp3` balanced SSD, `io2` high-IOPS NVMe, `st1` throughput HDD) is network-attached persistent block storage that survives VM Stop/Start. **Instance Store** (and Azure Temp Disk / GCP Local SSD) is physically attached local NVMe with ultra-low latency, **but all data is wiped when the instance Stops or Terminates**. **EFS** is shared POSIX NFS across AZs, and **S3** is HTTP object storage (not a mountable block device).
