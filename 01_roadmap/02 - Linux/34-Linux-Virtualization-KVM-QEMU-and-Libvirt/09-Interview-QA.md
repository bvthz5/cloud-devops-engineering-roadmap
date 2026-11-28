# 09 — Senior Linux & DevOps Virtualization Interview Q&A

These 12 questions target mid-to-senior Linux Systems Engineers, SREs, Platform Engineers, and Cloud Infrastructure roles. Focus on *why* mechanisms work under the hood rather than just reciting CLI flags.

---

### Q1. Is KVM a Type 1 or Type 2 hypervisor? Explain why.
**Answer:**
KVM is a **Type 1 (bare-metal) hypervisor**. When `kvm.ko` and `kvm_intel.ko`/`kvm_amd.ko` are loaded, the Linux kernel itself operates directly on hardware in **VMX Root Mode** and schedules guest vCPUs directly on physical CPU cores via `/dev/kvm`. Even though QEMU runs in user space to provide device emulation and machine setup, guest CPU execution and memory translation (EPT/NPT) bypass host user space and run natively on bare-metal silicon.

---

### Q2. Explain the relationship between KVM, QEMU, and Libvirt.
**Answer:**
- **KVM (Kernel Space):** Linux kernel module providing hardware-assisted CPU (`VT-x`/`AMD-V`) and memory (`EPT`/`NPT`) virtualization via `/dev/kvm`. It does not emulate disks, NICs, or BIOS.
- **QEMU (User Space):** Creates the virtual machine environment (motherboard chipset `q35`, SeaBIOS/OVMF UEFI, VirtIO disk/NIC backends, VNC/serial console) and delegates vCPU execution to KVM via `ioctl(KVM_RUN)`.
- **Libvirt (Management Layer):** Daemon (`libvirtd`/`virtqemud`), API, and CLI (`virsh`, `virt-install`) that manages VM XML definitions, storage pools, virtual networks, security confinement (SELinux/AppArmor), snapshots, and live migration across QEMU/KVM hosts.

---

### Q3. Why is VirtIO dramatically faster than emulated hardware like `e1000` or `IDE/SATA`?
**Answer:**
Emulating legacy hardware (`e1000`, IDE) forces the guest OS to read and write dozens of hardware I/O ports and MMIO registers per packet or disk block. Each register trap causes a costly **VM-Exit** from Guest Mode to KVM and then to user-space QEMU.
**VirtIO** is a paravirtualized driver standard using lockless **shared-memory ring buffers (`virtqueues`)** between guest and host. Guests batch many I/O requests into memory before signaling the hypervisor once (and with **`vhost-net`** or **`io_uring`**, I/O is processed directly in kernel space without waking QEMU), slashing VM-Exits and enabling 10–100 Gbps networking and hundreds of thousands of IOPS.

---

### Q4. Compare `raw` vs `qcow2` disk formats. When would you choose each in production?
**Answer:**
- **`raw`:** Direct 1:1 flat block mapping (or raw LVM/Ceph RBD block device). Delivers maximum IOPS and lowest latency because there is zero cluster-table metadata lookup. Choose `raw` (especially on LVM or Ceph RBD) for latency-sensitive databases (PostgreSQL, MySQL, Kafka) where storage-layer snapshots handle backups.
- **`qcow2`:** Supports native thin provisioning, CoW backing-file clones, internal/external snapshots, compression, and LUKS encryption. With `preallocation=metadata`, performance reaches ~95–98% of raw. Choose `qcow2` for golden cloud images, file-based NFS/directory pools, CI/CD templates, and environments requiring libvirt-native snapshots.

---

### Q5. What happens if you modify or delete a `qcow2` backing file while overlay VMs exist?
**Answer:**
Every overlay `.qcow2` disk stores only modified delta clusters and points back to exact cluster offsets inside its read-only backing file for unmodified OS blocks. Modifying the backing file silently corrupts every dependent VM's filesystem; deleting it makes every overlay VM unbootable immediately. Always mark base images read-only (`chmod 444`), inspect dependencies with `qemu-img info --backing-chain`, and flatten (`qemu-img convert`) or rebase (`qemu-img rebase`) before removing a base image.

---

### Q6. What does `virsh destroy <vm>` actually do? How do you cleanly delete a VM?
**Answer:**
Despite its name, `virsh destroy` performs an immediate **hard power-off** (identical to yanking the physical power cord). It does *not* delete the XML definition or virtual disks.
To delete a VM completely:
1. Shut down or force-stop it: `virsh shutdown <vm>` (or `virsh destroy <vm>`).
2. Undefine and purge storage (plus UEFI NVRAM if present):
   `virsh undefine <vm> --remove-all-storage --nvram`

---

### Q7. How do you take a zero-downtime, crash-consistent backup of a running KVM VM?
**Answer:**
1. Ensure `qemu-guest-agent` is running inside the VM.
2. Create an **external, quiesced, disk-only snapshot**:
   `virsh snapshot-create-as <vm> snap-tmp --disk-only --atomic --quiesce`
   `--quiesce` issues `fsfreeze` inside the guest so filesystems flush dirty pages cleanly; the base disk becomes read-only while live writes divert into an overlay file.
3. Copy the frozen base disk off-host (`rsync`, Borg, Restic, S3).
4. Merge live overlay writes back into the base disk without downtime:
   `virsh blockcommit <vm> vda --active --verbose --pivot`
5. Delete the snapshot metadata (`virsh snapshot-delete <vm> snap-tmp --metadata`) and temporary overlay file.

---

### Q8. Explain the difference between `virbr0` (NAT), Linux Bridge (`br0`), `macvtap`, and SR-IOV.
**Answer:**
- **`virbr0` (NAT):** Private subnet (`192.168.122.0/24`) with `dnsmasq` DHCP and host `MASQUERADE`. Great for laptops/labs, but VMs aren't directly reachable from the LAN without DNAT port forwarding.
- **Linux Bridge (`br0`):** Software L2 switch attaching physical NIC + VM TAP ports. VMs appear as native hosts on the corporate LAN and can communicate with the host. Standard for production on-prem KVM.
- **`macvtap`:** Attaches a VM directly to a physical NIC bypassing the Linux bridge for lower overhead, **but breaks direct Host <-> VM communication** unless an external switch supports hairpin/VEPA reflection.
- **SR-IOV:** Splits a physical NIC into hardware PCIe Virtual Functions (VFs) passed directly to VMs via IOMMU/VFIO for line-rate 10–100 Gbps latency, at the cost of complex live migration.

---

### Q9. What is CPU Steal Time (`%st`) in `top`, and how do you diagnose and fix it?
**Answer:**
**`%st` (Steal Time)** is the percentage of time a guest VM's vCPU was ready to execute runnable instructions, but the hypervisor refused to schedule it on a physical CPU because other VMs or host processes were using the cores (or a cgroup quota throttled it).
Sustained `%st > 5–10%` signals CPU overcommitment or a noisy neighbor. Fix by checking host utilization (`virt-top`, `mpstat -P ALL`), live-migrating competing VMs to underutilized hosts, reducing vCPU overcommit ratios, and configuring NUMA-aware 1:1 CPU pinning (`<vcpupin>`).

---

### Q10. Why do static HugePages improve KVM performance, and what is the trade-off vs KSM?
**Answer:**
Without HugePages, a 64 GB VM needs ~16.7 million 4 KB page table entries. In virtualization, every CPU TLB miss triggers an expensive 2D hardware EPT page-table walk (up to 24 memory accesses). **2 MB or 1 GB static HugePages** reduce page table entries by 512x+, dramatically improving TLB hit rates and cutting memory overhead by 5–15%.
- **Trade-off:** Static HugePages are pre-reserved and **cannot be overcommitted, swapped, or deduplicated by KSM**.
- **KSM (Kernel Same-Page Merging)** deduplicates identical 4 KB guest pages to allow memory overcommit in homogeneous labs/VDI, but adds host CPU overhead and poses side-channel risks in untrusted multi-tenant clouds.

---

### Q11. What prerequisites are required for Live Migration (`virsh migrate --live`) to succeed?
**Answer:**
1. **Shared storage** mounted at the exact same path on both hosts (NFS, Ceph RBD, iSCSI)—unless using slower `--copy-storage-all`.
2. **Matching network bridge/libvirt network names** on source and destination.
3. **Compatible CPU model** across both hosts (avoid `host-passthrough` across heterogeneous CPU generations; use a common baseline like `Skylake-Server` or `EPYC-Milan`).
4. **Disk cache mode `cache='none'` (or `directsync`)** to prevent stale host page-cache corruption.
5. **Open firewall ports** (`22`/`16514` for libvirt + `49152–49215/tcp` for QEMU migration streams) and time synchronization (NTP/Chrony).

---

### Q12. Why did AWS build Firecracker instead of running standard QEMU for AWS Lambda?
**Answer:**
Standard QEMU carries ~2 million lines of C code emulating decades of legacy hardware (IDE, floppy, VGA, USB, PS/2), which increases memory footprint (~30–100+ MB per VM), boot latency, and CVE attack surface. **Firecracker** is a minimalist Rust VMM talking directly to Linux **`/dev/kvm`**, emulating only 5 VirtIO/serial devices. It cuts overhead to **<5 MB RAM** and **~125 ms cold-boot time** while retaining full hardware VT-x/EPT multi-tenant isolation.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands-On Practice →](./10-Hands-On-Practice.md) |
