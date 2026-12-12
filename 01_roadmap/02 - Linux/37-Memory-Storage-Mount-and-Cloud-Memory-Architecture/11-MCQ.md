# 11 — Multiple Choice Assessment: Memory, Storage, Mounts & Cloud

### Question 1
Which column in `free -h` accurately shows how much RAM Linux can immediately allocate to new applications without swapping?
- [ ] A) `free`
- [ ] B) `shared`
- [x] C) `available`
- [ ] D) `used`

<details>
<summary>Explanation</summary>
Linux intentionally uses spare RAM for reclaimable Page Cache (`buff/cache`). The `available` column accounts for both completely unused RAM and reclaimable caches that can be freed instantly.
</details>

---

### Question 2
Why does an NVMe SSD deliver dramatically higher random IOPS than a SATA SSD?
- [ ] A) NVMe uses spinning magnetic platters at 15,000 RPM
- [x] B) NVMe connects directly to PCIe lanes and supports up to 64,000 parallel queues (64,000 commands each) instead of AHCI's single 32-command queue
- [ ] C) NVMe stores data in volatile SRAM instead of NAND Flash
- [ ] D) NVMe skips the Flash Translation Layer (FTL)

<details>
<summary>Explanation</summary>
SATA SSDs are bottlenecked by the legacy AHCI protocol (1 queue, 32 commands) and the 6 Gbps SATA bus. NVMe speaks directly over PCIe with massive multi-queue parallelism.
</details>

---

### Question 3
Which command sequence represents the correct order to attach, format, and permanently mount a brand-new Linux data disk?
- [ ] A) `mount` → `mkfs.ext4` → `fdisk` → `/etc/fstab`
- [ ] B) `mkfs.ext4` → `parted` → `mount` → `lsblk`
- [x] C) `lsblk` → partition (`parted`/`fdisk`) → `mkfs.ext4` → `mkdir` & `mount` → `/etc/fstab` (`UUID=` + `nofail`) → `mount -a`
- [ ] D) `blkid` → `/etc/fstab` → `mkfs.xfs` → `umount`

<details>
<summary>Explanation</summary>
You must discover the device, partition (and optionally configure LVM), format it with a filesystem (`mkfs`), mount it onto a directory, then persist its UUID in `/etc/fstab` and test with `mount -a`.
</details>

---

### Question 4
What happens if you run `docker run --memory=512m --memory-swap=512m my-app`?
- [ ] A) The container gets 512 MB RAM plus 512 MB Swap (1 GB total)
- [x] B) The container gets 512 MB RAM and 0 MB Swap (Swap is disabled)
- [ ] C) The container gets unlimited Swap
- [ ] D) Docker rejects the command as invalid

<details>
<summary>Explanation</summary>
In Docker, `--memory-swap` sets the combined total of `RAM + Swap`. When `--memory-swap` equals `--memory`, the available swap inside the container is `0`.
</details>

---

### Question 5
Which Kubernetes QoS class gets the lowest `oom_score_adj` (`-997`) and is evicted LAST under node memory pressure?
- [ ] A) `BestEffort`
- [ ] B) `Burstable`
- [x] C) `Guaranteed`
- [ ] D) `CriticalBestEffort`

<details>
<summary>Explanation</summary>
A Pod receives the `Guaranteed` QoS class when every container defines identical `requests` and `limits` (`requests == limits`) for both CPU and Memory, giving it the strongest OOM protection (`-997`).
</details>

---

### Question 6
What happens to data stored on an AWS EC2 local NVMe **Instance Store** volume when you **Stop** and **Start** the EC2 instance?
- [ ] A) It persists identically like an EBS volume
- [ ] B) It is automatically backed up to S3
- [x] C) All data on the Instance Store is permanently wiped
- [ ] D) It converts into an `st1` HDD volume

<details>
<summary>Explanation</summary>
Instance Store (and Azure Temp Disk / GCP Local SSD) is ephemeral physical storage on the host blade. It survives OS `reboot`, but **stopping or terminating** the VM releases the host and wipes the drive.
</details>
