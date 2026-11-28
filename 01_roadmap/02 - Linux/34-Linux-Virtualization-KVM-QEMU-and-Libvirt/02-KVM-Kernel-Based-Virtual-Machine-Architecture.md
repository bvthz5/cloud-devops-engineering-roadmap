# 02 — KVM (Kernel-Based Virtual Machine) Architecture

**KVM** (Kernel-based Virtual Machine) has been merged into the mainline Linux kernel since **Linux 2.6.20 (2007)**. Rather than rewriting a memory manager, process scheduler, network stack, and hardware driver ecosystem from scratch, KVM transforms the existing Linux kernel into a bare-metal **Type 1 hypervisor** through a pair of loadable kernel modules and a character device interface (`/dev/kvm`).

---

## 1. How Linux Becomes a Type 1 Hypervisor

When KVM is loaded, every virtual machine runs as a **standard Linux process** (typically launched by QEMU), and every virtual CPU (**vCPU**) inside that VM runs as a **standard POSIX thread** scheduled by the Linux kernel's Completely Fair Scheduler / EEVDF scheduler.

```text
+-------------------------------------------------------------------------+
|                            USER SPACE                                   |
|  +---------------------------+     +---------------------------+        |
|  |  VM 1 (qemu-system-x86_64)|     |  VM 2 (qemu-system-x86_64)|        |
|  |  +-------+ +-------+      |     |  +-------+ +-------+      |        |
|  |  |vCPU 0 | |vCPU 1 | I/O  |     |  |vCPU 0 | |vCPU 1 | I/O  |        |
|  |  |Thread | |Thread | Thr  |     |  |Thread | |Thread | Thr  |        |
|  |  +---+---+ +---+---+      |     |  +---+---+ +---+---+      |        |
|  +------|---------|----------+     +------|---------|----------+        |
|         | ioctl() |                       | ioctl() |                   |
+---------|---------|-----------------------|---------|-------------------+
          v         v                       v         v
      ==================   /dev/kvm (Character Device)   ==================
+-------------------------------------------------------------------------+
|                           LINUX KERNEL SPACE                            |
|  +-------------------------------------------------------------------+  |
|  |  kvm.ko  (Core Virtualization Infrastructure & Memory Slots)      |  |
|  +---------------------------------+---------------------------------+  |
|  |  kvm_intel.ko (Intel VT-x/EPT)  |  kvm_amd.ko (AMD-V/NPT)         |  |
|  +---------------------------------+---------------------------------+  |
|  |  Linux Scheduler | Memory Manager (MM/HugePages) | Net | Storage  |  |
|  +-------------------------------------------------------------------+  |
+-------------------------------------------------------------------------+
|        Physical Hardware (CPU with VT-x/AMD-V, RAM, IOMMU, NICs)        |
+-------------------------------------------------------------------------+
```

### The Three Execution Modes of a KVM Host
On a standard Linux system, CPUs switch between **User Mode** and **Kernel Mode**. With KVM enabled, the Linux kernel adds a third execution context:
1. **Kernel Mode (VMX Root, Ring 0):** Host kernel executes, manages physical hardware, handles VM-Exits, and schedules vCPU threads.
2. **User Mode (VMX Root, Ring 3):** QEMU emulates non-accelerated devices (BIOS/UEFI, USB, video, disk I/O dispatch) and processes management commands.
3. **Guest Mode (VMX Non-Root, Ring 0–3):** Guest OS kernel and guest user processes run natively on physical CPU silicon at full speed until a VM-Exit occurs.

### Core KVM Components
- **`kvm.ko`**: Architecture-independent core module managing VM file descriptors, vCPU structures, memory slots, and the `/dev/kvm` `ioctl()` API.
- **`kvm_intel.ko` / `kvm_amd.ko`**: Processor-specific module implementing VMX (`VMLAUNCH`/`VMRESUME`) or SVM (`VMRUN`) instructions and hardware EPT/NPT translation.
- **`/dev/kvm`**: Character device through which user-space VMMs (QEMU, Firecracker, Cloud Hypervisor, crosvm) issue `ioctl()` calls:
  - `KVM_CREATE_VM` — allocates an empty VM context.
  - `KVM_SET_USER_MEMORY_REGION` — maps host virtual memory into guest physical RAM.
  - `KVM_CREATE_VCPU` — creates a vCPU file descriptor.
  - `KVM_RUN` — transitions the calling thread into Guest Mode until a VM-Exit returns control.

Because VMs are ordinary Linux processes, you immediately inherit the full Linux ecosystem: **cgroups v2** for CPU/memory/I/O quotas, **SELinux/sVirt** for mandatory isolation, `top`/`htop`/`perf` for observability, and `numactl`/`taskset` for topology control.

---

## 2. Verifying Hardware Virtualization Support

Before deploying KVM on bare metal (or inside a nested virtualization lab), verify CPU flags, BIOS enablement, and kernel module status.

```bash
# 1. Count CPU cores exposing Intel VT-x (vmx) or AMD-V (svm)
# Must return > 0; 0 means unsupported CPU or disabled in BIOS/UEFI
egrep -c '(vmx|svm)' /proc/cpuinfo

# 2. Check lscpu summary
lscpu | grep -E 'Model name|Virtualization|NUMA'

# 3. Debian/Ubuntu convenience check (from cpu-checker package)
sudo apt-get install -y cpu-checker
kvm-ok
# Expected output:
# INFO: /dev/kvm exists
# KVM acceleration can be used

# 4. Verify KVM kernel modules are loaded
lsmod | grep kvm
# Expected (Intel):
# kvm_intel             380928  4
# kvm                  1146880  1 kvm_intel

# 5. Verify /dev/kvm device node and permissions
ls -la /dev/kvm
# crw-rw----+ 1 root kvm 10, 232 ...

# 6. Check IOMMU (Intel VT-d / AMD-Vi) for PCIe passthrough
dmesg | grep -iE 'DMAR|IOMMU'
```

If `kvm_intel` fails to load with `kvm: disabled by bios`, reboot into UEFI/BIOS and enable **Intel Virtualization Technology (VT-x)** or **AMD SVM Mode**, plus **VT-d / IOMMU** if you plan to use SR-IOV or GPU passthrough.

---

## 3. Production KVM Performance Tuning Internals

Running VMs with default settings works for development, but latency-sensitive databases, Kubernetes nodes, and high-throughput networking require four kernel-level KVM optimizations.

### A. CPU Pinning & Host CPU Isolation
By default, the host scheduler migrates vCPU threads across physical cores, invalidating L1/L2 CPU caches and introducing jitter. **CPU pinning** binds each vCPU thread 1:1 to a dedicated physical core (or sibling hyperthread).

```xml
<!-- Inside libvirt domain XML (virsh edit vm01) -->
<vcpu placement='static'>4</vcpu>
<cputune>
  <vcpupin vcpu='0' cpuset='2'/>
  <vcpupin vcpu='1' cpuset='3'/>
  <vcpupin vcpu='2' cpuset='4'/>
  <vcpupin vcpu='3' cpuset='5'/>
  <!-- Pin QEMU emulator & I/O threads to host housekeeping cores -->
  <emulatorpin cpuset='0-1'/>
</cputune>
```

For ultra-low-latency workloads (NFV, trading, real-time telco), also add kernel boot parameters on the host so host OS tasks never interrupt VM cores:
`isolcpus=2-15 nohz_full=2-15 rcu_nocbs=2-15`

### B. NUMA Awareness (Non-Uniform Memory Access)
Dual- and quad-socket servers split RAM across **NUMA nodes** (one local memory controller per CPU socket). Accessing remote socket RAM over UPI/Infinity Fabric increases memory latency by 30–60%.

```bash
# Inspect host NUMA topology and inter-node latency distances
numactl --hardware
lstopo --of txt   # from hwloc package
```

**Best Practice:** Pin a VM's vCPUs and allocate its RAM strictly from the **same NUMA node** (or expose matching virtual NUMA topology if the VM exceeds one socket's capacity):

```xml
<numatune>
  <memory mode='strict' nodeset='0'/>
</numatune>
```

### C. Static HugePages (2 MB / 1 GB Pages)
Standard x86 memory uses **4 KB pages**. A 64 GB VM needs **16.7 million** 4 KB page table entries, thrashing the CPU's Translation Lookaside Buffer (TLB) and triggering costly 2D EPT page walks on TLB misses.

Using **2 MB** or **1 GB HugePages** shrinks the page table by 512x–262,144x, cuts memory virtualization overhead by 5–15%, and locks VM memory against swapping.

```bash
# Check current HugePages status
grep -i huge /proc/meminfo

# Allocate 16 GB of 2 MB static HugePages (8192 * 2MB = 16384 MB)
sudo sysctl -w vm.nr_hugepages=8192

# Make persistent across reboots
echo "vm.nr_hugepages = 8192" | sudo tee /etc/sysctl.d/99-kvm-hugepages.conf

# For 1 GB HugePages, pass kernel boot parameters in GRUB:
# default_hugepagesz=1G hugepagesz=1G hugepages=32
```

In libvirt domain XML, back the VM with HugePages:
```xml
<memoryBacking>
  <hugepages/>
</memoryBacking>
```

> **Static HugePages vs Transparent HugePages (THP):** Production KVM hosts generally prefer **static HugePages** over THP for database VMs because THP compaction (`khugepaged`) can cause brief latency spikes under memory pressure.

### D. KSM (Kernel Same-Page Merging)
**KSM** (`ksmd` kernel daemon) scans anonymous memory pages across running VMs, identifies identical 4 KB pages (e.g., 50 identical Ubuntu VMs sharing the same kernel/glibc code pages), and deduplicates them into a single **Copy-on-Write (CoW)** physical page.

```bash
# Enable KSM
echo 1 | sudo tee /sys/kernel/mm/ksm/run

# Inspect memory saved (pages_sharing * 4 KB)
grep . /sys/kernel/mm/ksm/pages_shared /sys/kernel/mm/ksm/pages_sharing
```

| Feature | Benefit | Trade-Off / Caveat |
| :--- | :--- | :--- |
| **KSM Enabled** | Allows 1.5x–3x memory overcommit on homogeneous VMs (e.g., VDI, lab farms) | Consumes host CPU scanning pages; **disabled in multi-tenant clouds** due to side-channel (Flush+Reload) risks; incompatible with HugePages |
| **Static HugePages** | Maximum memory throughput, zero TLB thrashing, no swapping | Pre-allocated RAM cannot be used by regular host processes or overcommitted |

---

## 4. Inspecting Live KVM Activity

```bash
# Real-time VM-Exit statistics (great for spotting I/O or interrupt storms)
sudo kvm_stat -1        # One-shot summary
sudo kvm_stat           # Interactive top-like live view

# Identify vCPU thread PIDs for a running QEMU VM
ps -eLf | grep qemu-system
```

High rates of `io_exits`, `mmio_exits`, or `halt_exits` in `kvm_stat` usually indicate that a guest is still using emulated hardware (`e1000`/`ide`) instead of paravirtualized **VirtIO** drivers.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Virtualization Fundamentals: Type 1 vs Type 2 Hypervisors](./01-Virtualization-Fundamentals-Type1-vs-Type2-Hypervisors.md) | [Index](../../../README.md) | [03 - QEMU Machine Emulation and Disk Management →](./03-QEMU-Machine-Emulation-and-Disk-Management.md) |
