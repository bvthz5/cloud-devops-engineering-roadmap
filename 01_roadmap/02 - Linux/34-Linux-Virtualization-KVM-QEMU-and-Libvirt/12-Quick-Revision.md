# 12 — Quick Revision Cheat Sheet: KVM, QEMU & Libvirt

A dense, interview-ready and on-call reference summarizing the full Linux virtualization stack, `virsh`, `qemu-img`, `virt-install`, networking, snapshots, and live migration.

---

## 1. Architecture Recap in 10 Seconds

```text
  [ virsh / virt-install / Cockpit / Terraform / OpenStack Nova ]
                                 |
                                 v
        [ Libvirt Daemon: libvirtd / virtqemud (XML Configs) ]
                                 |
                                 v
      [ QEMU User-Space Process (q35, OVMF/SeaBIOS, VirtIO, qcow2) ]
                                 |  ioctl() via /dev/kvm
                                 v
        [ Linux Kernel KVM Modules: kvm.ko + kvm_intel / kvm_amd ]
                                 |
                                 v
        [ Bare-Metal Silicon: Intel VT-x/EPT/VT-d or AMD-V/NPT/Vi ]
```

- **KVM:** Type 1 hypervisor inside the Linux kernel (`kvm.ko` + `kvm_intel`/`kvm_amd` via `/dev/kvm`). Every VM = a Linux process; every vCPU = a POSIX thread.
- **QEMU:** User-space machine & device emulator + disk tooling (`qemu-img`).
- **VirtIO:** Paravirtualized I/O drivers (`virtio-blk`, `virtio-scsi`, `virtio-net`/`vhost-net`, `virtio-balloon`, `virtio-rng`) using shared ring buffers to minimize VM-Exits.
- **Performance Pillars:** `host-passthrough` (or cluster baseline CPU) + `virtio` + `cache=none,io=native` + NUMA-aligned CPU pinning + Static HugePages (disable KSM in multi-tenant clouds).

---

## 2. Host Readiness & Diagnostics

```bash
egrep -c '(vmx|svm)' /proc/cpuinfo            # Verify Intel VT-x / AMD-V (> 0)
kvm-ok                                        # Ubuntu/Debian acceleration check
lsmod | grep kvm                              # Confirm kvm & kvm_intel/kvm_amd loaded
ls -la /dev/kvm                               # Verify device permissions (root:kvm)
sudo kvm_stat -1                              # Inspect VM-Exit counters
numactl --hardware                            # Check NUMA nodes & distances
cat /sys/module/kvm_intel/parameters/nested   # Verify nested virtualization (Y/1)
tail -n 50 /var/log/libvirt/qemu/<vm>.log     # Per-VM QEMU boot/crash logs
```

---

## 3. `qemu-img` Disk Management Cheat Sheet

```bash
# Create thin qcow2 / preallocated qcow2 / raw disks
qemu-img create -f qcow2 vm01.qcow2 40G
qemu-img create -f qcow2 -o preallocation=metadata db01.qcow2 100G
qemu-img create -f raw   -o preallocation=falloc   fast01.raw 50G

# Create instant Copy-on-Write (CoW) overlay linked to read-only golden base
qemu-img create -f qcow2 -b base.qcow2 -F qcow2 web01.qcow2 30G

# Inspect size, format, and full backing chain
qemu-img info vm01.qcow2
qemu-img info --backing-chain web01.qcow2

# Resize offline disk (+ expand inside guest with growpart + resize2fs/xfs_growfs)
qemu-img resize vm01.qcow2 +20G

# Convert formats / flatten CoW overlay / compress / reclaim sparse space
qemu-img convert -p -f vmdk  -O qcow2 legacy.vmdk vm01.qcow2
qemu-img convert -p -f qcow2 -O raw   vm01.qcow2  vm01.raw
qemu-img convert -p -O qcow2 -c       vm01.qcow2  vm01-compressed.qcow2

# Offline image integrity check & internal snapshots
qemu-img check vm01.qcow2
qemu-img snapshot -c snap1 vm01.qcow2         # Create (-l list, -a revert, -d delete)
```

---

## 4. `virsh` VM Lifecycle, Networking, Storage & Migration Cheat Sheet

```bash
# --- Always default non-root users to system URI ---
export LIBVIRT_DEFAULT_URI="qemu:///system"

# --- VM Lifecycle ---
virsh list --all                              # List running & shut-off VMs
virsh start <vm>                              # Power on
virsh shutdown <vm>                           # Graceful ACPI / guest-agent shutdown
virsh destroy <vm>                            # HARD power-off (does NOT delete VM!)
virsh undefine <vm> --remove-all-storage --nvram  # Permanently delete VM + disks
virsh autostart <vm>                          # Boot VM automatically with host
virsh dominfo <vm>                            # CPU, RAM, state, UUID summary
virsh domstate --reason <vm>                  # Why a VM stopped or paused (e.g. io-error)
virsh domifaddr <vm>                          # Get VM IP/MAC (--source agent if installed)
virsh console <vm>                            # Attach serial TTY (Ctrl + ] to exit)
virsh dumpxml <vm> > vm.xml                   # Export XML definition
virsh edit <vm>                               # Safely edit XML with validation
virsh define vm.xml                           # Register persistent VM from XML

# --- Online Disk Expansion & I/O Throttling ---
virsh blockresize <vm> vda 50G                # Expand virtual disk online
virsh blkdeviotune <vm> vda --total-iops-sec 1000 --live --config

# --- Virtual Networks ---
virsh net-list --all                          # List virbr0 (default) & bridges
virsh net-dumpxml default                     # Inspect network XML
virsh net-dhcp-leases default                 # Active DHCP leases on virbr0
virsh net-edit default                        # Edit virtual network config

# --- Storage Pools & Volumes ---
virsh pool-list --all                         # List dir/LVM/NFS/iSCSI/Ceph pools
virsh pool-refresh default                    # Rescan pool after manual file changes
virsh vol-list default                        # List volumes in pool
virsh vol-create-as default disk1.qcow2 20G --format qcow2

# --- Snapshots & Zero-Downtime Live Backup ---
virsh snapshot-create-as <vm> s1              # Internal snapshot
virsh snapshot-list <vm> --tree               # Inspect snapshot tree
virsh snapshot-revert <vm> --snapshotname s1  # Roll back internal snapshot
virsh snapshot-delete <vm> --snapshotname s1  # Delete snapshot
virsh snapshot-create-as <vm> bkp --disk-only --atomic --quiesce   # Freeze base for backup
virsh blockcommit <vm> vda --active --verbose --pivot              # Live-merge overlay back

# --- Live Migration (requires shared storage + cache=none + matching bridge/CPU baseline) ---
virsh migrate --live --persistent --undefinesource --verbose \
  <vm> qemu+ssh://root@kvm-host-02/system
```

---

## 5. `virt-install` Automated Cloud-Init One-Liner

```bash
virt-install \
  --name app01 --memory 2048 --vcpus 2 --cpu host-passthrough \
  --os-variant ubuntu24.04 \
  --disk path=/var/lib/libvirt/images/app01.qcow2,format=qcow2,bus=virtio \
  --cloud-init user-data=./user-data,meta-data=./meta-data \
  --network network=default,model=virtio \
  --graphics none --console pty,target_type=serial --import --noautoconsole
```

---

## 6. Networking & Storage Decision Matrix

| Need | Best Choice | Watch-Out |
| :--- | :--- | :--- |
| Quick laptop / isolated lab | `virbr0` NAT | Requires DNAT for inbound; Docker `FORWARD DROP` can break NAT |
| Production on-prem VMs on LAN | Linux Bridge (`br0`) | Disable `bridge-nf-call-iptables` if Docker/K8s shares the host |
| Line-rate 10–100 Gbps NFV | SR-IOV (PCIe VFs + IOMMU) | Complicates live migration (needs failover VirtIO bond) |
| Fast multi-host live migration | Shared NFS / iSCSI / Ceph RBD | Use `cache='none'` and dedicated migration VLAN |
| Maximum DB IOPS | Raw LVM / Ceph RBD + HugePages + CPU pinning | Never overcommit RAM on production databases |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (35-Enterprise-Linux-Administration-LDAP-HA-and-Clustering) →](../35-Enterprise-Linux-Administration-LDAP-HA-and-Clustering/01-Enterprise-Linux-Distributions-and-Production-Server-Administration.md) |
