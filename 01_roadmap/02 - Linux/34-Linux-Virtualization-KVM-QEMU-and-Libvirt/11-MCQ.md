# 11 — Multiple-Choice Questions (MCQ): KVM, QEMU & Libvirt

Test your command-line reflexes and architectural understanding across 15 realistic Linux & DevOps virtualization exam questions. Check the full answer key and explanations at the bottom.

---

### Question 1
Which command checks whether an x86_64 Linux host CPU exposes Intel VT-x or AMD-V hardware virtualization extensions?
- A) `lspci | grep -i kvm`
- B) `egrep -c '(vmx|svm)' /proc/cpuinfo`
- C) `uname -a | grep -i hvm`
- D) `dmidecode -t memory | grep virt`

### Question 2
In x86 hardware virtualization (Intel VT-x), what is the name of the hardware page-table feature that eliminates software shadow page tables by translating Guest Physical Addresses to Host Physical Addresses in silicon?
- A) IOMMU / VT-d
- B) EPT (Extended Page Tables)
- C) KSM (Kernel Same-Page Merging)
- D) APICv

### Question 3
How does the Linux kernel expose KVM virtualization capabilities to user-space VMMs such as QEMU and Firecracker?
- A) Through `/proc/kvm` read/write streams
- B) Through the `/dev/kvm` character device via `ioctl()` system calls
- C) Through a local TCP daemon on port `16509`
- D) Through `sysfs` files under `/sys/bus/virtio/`

### Question 4
In a KVM/QEMU virtual machine, each virtual CPU (vCPU) is represented on the Linux host as:
- A) A separate Linux kernel module
- B) A standard POSIX thread inside the QEMU process scheduled by the Linux scheduler
- C) A dedicated systemd service unit
- D) A Docker container managed by `containerd`

### Question 5
Which VirtIO disk controller is preferred when a VM requires more than 28 disks, SCSI LUN passthrough, or reliable `fstrim` / `UNMAP` block reclamation?
- A) `ide`
- B) `sata`
- C) `virtio-scsi`
- D) `floppy`

### Question 6
You want to create a thin-provisioned 40 GB `qcow2` overlay disk named `app01.qcow2` linked to an immutable read-only golden base image `base.qcow2`. Which `qemu-img` command is correct?
- A) `qemu-img convert -b base.qcow2 app01.qcow2 40G`
- B) `qemu-img create -f qcow2 -b base.qcow2 -F qcow2 app01.qcow2 40G`
- C) `qemu-img resize -b base.qcow2 app01.qcow2 40G`
- D) `qemu-img snapshot -c base.qcow2 app01.qcow2`

### Question 7
What happens when you execute `virsh destroy web01` on a running VM?
- A) It permanently deletes the VM XML definition and wipes its `.qcow2` disk file.
- B) It sends a graceful ACPI shutdown signal to the guest OS.
- C) It immediately cuts virtual power (hard power-off) while leaving the XML config and disk intact.
- D) It converts the VM into a read-only template.

### Question 8
Which keyboard shortcut detaches your terminal cleanly from an active `virsh console <vm>` serial session?
- A) `Ctrl + C`
- B) `Ctrl + D`
- C) `Ctrl + ]`
- D) `Ctrl + Z`

### Question 9
Why should you **avoid** enabling KSM (Kernel Same-Page Merging) on a public multi-tenant cloud KVM host?
- A) KSM is incompatible with VirtIO network drivers.
- B) KSM disables Intel VT-x hardware acceleration.
- C) Deduplicating identical memory pages across untrusted tenants introduces CPU cache timing side-channel risks (e.g., Flush+Reload) and consumes host CPU cycles.
- D) KSM forces all guest disks to run in `raw` format.

### Question 10
A Linux VM is attached to the host's physical NIC using **`macvtap` in `bridge` mode**. External machines on the LAN can SSH into the VM, **but the KVM host itself cannot ping or SSH into the VM**. Why?
- A) `dnsmasq` is stopped on `virbr0`.
- B) By Linux kernel design, macvtap isolates traffic between the host OS and macvtap guest sub-interfaces on the same physical NIC unless an upstream switch supports hairpin/VEPA reflection.
- C) The VM lacks `qemu-guest-agent`.
- D) `net.ipv4.ip_forward` is set to `1`.

### Question 11
Which disk cache mode is **mandatory** for safe shared-storage KVM live migration so the destination host never reads stale data stuck in the source host's RAM?
- A) `cache='writeback'`
- B) `cache='unsafe'`
- C) `cache='none'` (or `directsync`)
- D) `cache='writethrough'` with KSM enabled

### Question 12
You observe `virsh list` reporting a production VM in state `paused`, and `virsh domstate --reason app01` outputs `paused (io-error)`. What is the most likely root cause?
- A) The guest OS ran `systemctl suspend`.
- B) The host storage filesystem backing the thin-provisioned `.qcow2` image ran out of free disk space (`ENOSPC`) or disconnected.
- C) Someone pressed `Ctrl + ]` inside `virsh console`.
- D) The VM exceeded its `virbr0` DHCP lease time.

### Question 13
Which `virsh` command merges an active external snapshot overlay back into its read-only base disk while the VM continues running with zero downtime?
- A) `virsh snapshot-revert <vm> --live`
- B) `virsh blockcommit <vm> vda --active --verbose --pivot`
- C) `virsh vol-wipe <vm>`
- D) `virsh migrate --copy-storage-inc`

### Question 14
Inside a Linux KVM guest, running `top` shows `%st` (Steal Time) averaging **35%**. What does this indicate?
- A) Guest disk storage has 35% bad sectors.
- B) The guest's vCPUs spent 35% of the time ready to run but waiting for the hypervisor to schedule them onto physical CPU cores due to host CPU contention or throttling.
- C) 35% of the guest's RAM was reclaimed by KSM.
- D) The guest network interface is dropping 35% of incoming frames.

### Question 15
After growing a VM's virtual disk from 20 GB to 40 GB with `qemu-img resize` (or `virsh blockresize`), `df -h /` inside the guest still shows 20 GB. What remaining steps are required inside the guest OS (ext4 on `/dev/vda1`)?
- A) Rebooting automatically expands ext4 partitions—no commands are needed.
- B) Run `growpart /dev/vda 1` followed by `resize2fs /dev/vda1`.
- C) Run `virsh pool-refresh default` on the host.
- D) Run `mkfs.ext4 /dev/vda1` inside the guest.

---

## Answer Key & Detailed Explanations

| Q# | Answer | Explanation |
| :---: | :---: | :--- |
| **1** | **B** | `vmx` (Intel VT-x) and `svm` (AMD-V) appear in `/proc/cpuinfo` flags on CPUs with hardware virtualization enabled. |
| **2** | **B** | Intel **EPT** (and AMD **NPT/RVI**) translates 2D Guest Physical -> Host Physical addresses directly in the CPU MMU hardware. |
| **3** | **B** | KVM exposes `/dev/kvm`; user-space VMMs issue `ioctl()` commands like `KVM_CREATE_VM`, `KVM_CREATE_VCPU`, and `KVM_RUN`. |
| **4** | **B** | Each vCPU executes as a standard Linux POSIX thread inside the QEMU process, letting cgroups, `taskset`, and the Linux scheduler manage it natively. |
| **5** | **C** | `virtio-scsi` supports hundreds of disks per controller, native SCSI passthrough, and reliable `DISCARD`/`UNMAP` (`fstrim`) operations. |
| **6** | **B** | `qemu-img create -f qcow2 -b <backing> -F <backing_fmt> <overlay> <size>` creates an instant Copy-on-Write overlay linked to the base image. |
| **7** | **C** | `virsh destroy` is an immediate hard power-off (like pulling the power cable). Permanent removal requires `virsh undefine <vm> --remove-all-storage`. |
| **8** | **C** | `Ctrl + ]` cleanly escapes `virsh console` back to the host shell without sending signals to the guest session. |
| **9** | **C** | Sharing physical CoW memory pages across untrusted tenants enables Flush+Reload timing attacks and wastes host CPU cycles scanning memory. |
| **10** | **B** | Linux macvtap bypasses the host bridge stack, deliberately preventing direct Host <-> Guest L2 communication on the same NIC without an external hairpin switch. |
| **11** | **C** | `cache='none'` (bypassing the host page cache with `O_DIRECT`) ensures both hosts see coherent disk blocks during live migration. |
| **12** | **B** | QEMU automatically pauses a VM (`paused (io-error)`) on `ENOSPC` or storage disconnect to protect the guest filesystem from corruption; free space and run `virsh resume`. |
| **13** | **B** | `virsh blockcommit <vm> <disk> --active --pivot` live-merges external overlay writes back into the base image and switches QEMU back to the base without downtime. |
| **14** | **B** | High CPU steal time (`%st`) means physical CPU oversubscription, noisy neighbors, or host cgroup quotas are starving the guest vCPUs. |
| **15** | **B** | Growing the virtual disk only expands the raw block device (`/dev/vda`). Inside the guest, you must expand the partition table (`growpart`) and filesystem (`resize2fs` / `xfs_growfs`)—never `mkfs`, which wipes all data! |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands-On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
