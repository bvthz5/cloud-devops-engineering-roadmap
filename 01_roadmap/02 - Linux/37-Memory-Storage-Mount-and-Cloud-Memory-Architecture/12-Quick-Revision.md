# 12 — Quick Revision Cheat Sheet: Memory, Storage, Mounts & Cloud

| Layer | Must-Know Rules & Commands |
|---|---|
| **Hardware Hierarchy** | Registers (`0.5ns`) → L1/L2/L3 SRAM (`1-25ns`) → DRAM (`50-100ns`) → NVMe SSD (`10-80µs`, 64K queues) → SATA SSD (`50-150µs`, 1 queue) → HDD (`5-15ms`, ~100 IOPS) |
| **Linux Memory Types** | Anonymous (Heap/Stack) · Page Cache (`Cached`) · Dirty Pages · `Buffers` · Slab (`dentry`/`inode`) · `Shmem` (`tmpfs`) · HugePages · Swap/`zram` |
| **Linux Memory Rule** | Check **`available`** in `free -h`, NOT `free`. Watch `si`/`so` in `vmstat 1` for thrashing; check `dmesg -T` for OOM kills (`Exit 137`). |
| **Linux Mount Order** | `lsblk -f` → `parted` (GPT) → Optional LVM (`pvcreate`→`vgcreate`→`lvcreate`) → `mkfs.ext4`/`mkfs.xfs` → `mkdir` & `mount` → `/etc/fstab` (`UUID=... noatime,nofail 0 2`) → `mount -a` |
| **Docker Memory** | Governed by **cgroups** (`anon + file cache + slab + /dev/shm`). `--memory-swap` = **RAM + Swap combined**. Default `/dev/shm` = `64m`. |
| **Kubernetes Memory** | Memory is **non-compressible** (`OOMKilled` Exit `137`). QoS eviction order: **`BestEffort` → `Burstable` → `Guaranteed`**. `emptyDir: { medium: Memory }` counts against `limits.memory`! |
| **Cloud Storage/RAM** | **EBS `gp3`/`io2`**, **Managed Disk**, **PD** = persistent network block. **Instance Store / Temp Disk / Local SSD** = ultra-fast ephemeral NVMe (**wiped on Stop!**). **Lambda** memory scales vCPU proportionally! |
