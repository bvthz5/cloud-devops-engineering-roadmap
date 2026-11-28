# 07 — Real-World Virtualization Scenarios

Understanding KVM, QEMU, and Libvirt commands in isolation is only half the job. In production engineering, you apply these building blocks to design bare-metal clusters, run nested CI/CD labs, and reason about how hyperscale clouds like AWS, GCP, and OpenStack actually execute your VMs under the hood.

---

## Scenario 1: Designing a Production Bare-Metal KVM Host Cluster

**Context:** Your organization is building a 6-node on-premise private cloud to host 80 production Linux VMs (PostgreSQL databases, Kafka brokers, and Kubernetes control/worker nodes) with high availability and zero-downtime hardware maintenance.

### Reference Production Architecture

```text
+-------------------------------------------------------------------------+
|                  Physical KVM Host (Dual-Socket EPYC / Xeon)            |
|  - 512 GB ECC RAM  |  2x 480 GB RAID-1 NVMe (OS)  |  2x 25GbE LACP Bond |
+-------------------------------------------------------------------------+
|  Network Separation (VLANs over bond0 -> br0 / OVS):                    |
|    VLAN 10: Management & Libvirt SSH/TLS                                |
|    VLAN 20: VM Live Migration (Dedicated 10/25GbE MTU 9000)             |
|    VLAN 30: Storage Network (Ceph RBD / NFSv4.2 / iSCSI MTU 9000)       |
|    VLAN 40+: Tenant / Production Workload Bridges                       |
+-------------------------------------------------------------------------+
|  Host OS Tuning:                                                        |
|    - Reserve 2-4 physical cores + 16 GB RAM for host OS & Ceph/OVS      |
|    - Static 2 MB HugePages for database VMs; disable host swap on VMs   |
|    - NUMA-aligned CPU pinning for latency-sensitive DB / Kafka VMs      |
|    - Shared cluster CPU model (e.g., EPYC-Milan) to allow live migrate  |
|    - Disable KSM in multi-tenant environments                           |
|    - Enable sVirt (SELinux/AppArmor) + qemu-guest-agent on every VM     |
+-------------------------------------------------------------------------+
```

**Key Engineering Decisions:**
1. **CPU Overcommit Ratios:** Run **1:1 (zero overcommit)** for databases and Kafka; up to **3:1–4:1 vCPU:pCPU** for bursty web/staging VMs.
2. **Never Overcommit RAM on Production Databases:** Memory ballooning or host swapping causes catastrophic tail-latency spikes and OOM kills.
3. **Separate Migration & Storage Traffic:** Live-migrating a 64 GB RAM VM saturates a 10 Gbps link—if migration shares the same NIC as Ceph storage or production traffic, cluster storage I/O stalls.
4. **Disk Cache Settings:** Use `cache='none' io='native'` (or `io_uring`) with `discard='unmap'` on `virtio-scsi` so `fstrim` inside guests reclaims thin-provisioned Ceph/NVMe blocks automatically.

---

## Scenario 2: Nested Virtualization for DevOps Labs & CI Runners

**Context:** Your team wants to run a 3-node KVM lab (or build golden VM images with Packer + QEMU, or run Kata Containers/Android emulators) *inside* a cloud VM (e.g., GCP Compute Engine, Azure Dv5, or an internal KVM host).

**How Nested Virtualization Works:**
- **L0 Host:** Physical bare-metal server running KVM.
- **L1 Guest (Hypervisor):** A VM that receives exposed `vmx`/`svm` CPU extensions from L0.
- **L2 Guest:** Nested VMs running inside L1 using hardware acceleration instead of slow TCG software emulation.

### Enabling Nested Virtualization on an L0 KVM Host

```bash
# 1. Check whether nesting is currently enabled (Intel: Y/1, AMD: 1)
cat /sys/module/kvm_intel/parameters/nested   # Intel
cat /sys/module/kvm_amd/parameters/nested     # AMD

# 2. Enable persistently via modprobe config (Intel example)
echo "options kvm_intel nested=1" | sudo tee /etc/modprobe.d/kvm-nested.conf
# For AMD CPUs:
# echo "options kvm_amd nested=1" | sudo tee /etc/modprobe.d/kvm-nested.conf

# 3. Reload the module (requires all running VMs to be stopped first)
sudo modprobe -r kvm_intel
sudo modprobe kvm_intel

# 4. Expose CPU virtualization flags to the L1 VM in libvirt XML:
#    <cpu mode='host-passthrough' check='none'/>
#    (or via virt-install: --cpu host-passthrough)
```

> **Cloud Note:** Standard AWS EC2 instances (like `t3`/`m6i`) do **not** expose nested VT-x—you must use `.metal` bare-metal instances (`c6i.metal`). By contrast, **GCP Compute Engine** (`--enable-nested-virtualization`) and **Azure Dv3/Ev3+** support nested virtualization natively on standard VMs.

---

## Scenario 3: Hyperscale Cloud Hypervisors — AWS Nitro, Firecracker & OpenStack Nova

When you launch an EC2 instance, GCP VM, or OpenStack VM, you are using KVM under the hood—evolved to eliminate traditional hypervisor bottlenecks.

### 1. OpenStack Nova (Classic KVM + Libvirt at Cloud Scale)
In OpenStack private clouds, the **Nova Compute (`nova-compute`)** service runs directly on every bare-metal hypervisor node and talks directly to **libvirt/QEMU/KVM**:
- **Glance** stores base `qcow2`/`raw` golden images -> Nova creates CoW backing-file overlays (or Ceph RBD clones) in seconds.
- **Neutron** wires VM VirtIO TAP interfaces (`tapXXXX`) into Open vSwitch / OVN bridges with Security Group eBPF/nftables rules.
- **Cinder** attaches block storage volumes (Ceph RBD / iSCSI) dynamically via `virsh attach-device`.

### 2. AWS Nitro System (Hardware-Offloaded KVM)
Early EC2 ran Xen (consuming up to 15–30% of host CPU for Dom0 networking, EBS storage, and management). AWS replaced Xen with the **Nitro System**:
- **Thin Purpose-Built KVM Hypervisor:** Stripped-down firmware-like KVM layer consuming **<1% CPU**, giving customers virtually 100% of host CPU and RAM.
- **Dedicated Nitro ASIC Cards:** Hardware PCIe cards handle **VPC networking (ENA)**, **EBS NVMe block storage**, encryption, and telemetry completely off the main host CPU. To the guest VM, EBS disks look like local NVMe drives and ENA looks like a native PCIe SR-IOV NIC.

### 3. AWS Firecracker (Minimalist Rust VMM on `/dev/kvm`)
For **AWS Lambda** and **AWS Fargate**, QEMU's ~2 million lines of legacy device emulation (floppy drives, PS/2 keyboards, VGA) was too heavy and had too large a security attack surface. AWS built **Firecracker** in Rust:
- Talks directly to Linux **`/dev/kvm`**.
- Emulates only **5 minimal VirtIO devices** (`virtio-net`, `virtio-block`, `virtio-vsock`, `virtio-balloon`, serial console).
- Boots a microVM in **~125 ms** with **<5 MB memory overhead**, enabling thousands of hardware-isolated serverless functions on a single bare-metal server.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - VM Storage Pools, Snapshots, and Live Migration](./06-VM-Storage-Pools-Snapshots-and-Live-Migration.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
