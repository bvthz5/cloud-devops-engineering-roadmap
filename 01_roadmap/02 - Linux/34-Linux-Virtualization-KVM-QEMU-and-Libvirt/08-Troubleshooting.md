# 08 — Troubleshooting KVM, QEMU, and Libvirt

When a VM fails to boot, drops off the network, or crawls under mysterious CPU latency, knowing exactly where to look—host kernel logs (`dmesg`), QEMU domain logs (`/var/log/libvirt/qemu/<vm>.log`), and libvirt daemon journals (`journalctl -u libvirtd` / `virtqemud`)—cuts Mean Time to Recovery (MTTR) from hours to minutes.

---

## Diagnostic Checklist: Where Logs Live

```bash
# Per-VM QEMU stderr & launch command line (FIRST place to look on boot failures!)
sudo tail -n 50 /var/log/libvirt/qemu/<vm-name>.log

# Libvirt daemon logs
sudo journalctl -u libvirtd -u virtqemud --since "15 minutes ago" --no-pager

# Host kernel KVM / IOMMU / OOM / storage errors
sudo dmesg -T | grep -iE 'kvm|qemu|oom|apparmor|selinux|virbr'
```

---

## Issue 1: Hardware Virtualization Disabled in BIOS/UEFI

**Symptom:**
- `egrep -c '(vmx|svm)' /proc/cpuinfo` returns `0`, or `kvm-ok` reports: `INFO: KVM acceleration can NOT be used` / `dmesg`: `kvm: disabled by bios`.
- `virt-install` fails with: `Host does not support virtualization type 'hvm'` or falls back to excruciatingly slow TCG software emulation.

**Root Cause:**
CPU virtualization extensions are disabled in motherboard firmware, or you are running inside a cloud VM without nested virtualization enabled.

**Fix:**
1. On bare metal: Reboot into UEFI/BIOS -> **CPU / Security Settings** -> Enable **Intel Virtualization Technology (VT-x)** or **AMD SVM Mode** (and **VT-d / IOMMU** if needed) -> Cold power-cycle (some motherboards require full power-off, not just reboot).
2. On a nested VM: Verify the L0 hypervisor has `nested=1` and exposes CPU flags (`host-passthrough`).
3. Verify fix: `kvm-ok` and `lsmod | grep kvm`.

---

## Issue 2: `/dev/kvm` Permission Denied or QEMU Cannot Read Disk Image

**Symptom:**
- `Could not access KVM kernel module: Permission denied`
- `Failed to initialize KVM: Permission denied`
- `Cannot access storage file '/home/user/vm.qcow2': Permission denied`

**Root Cause (Two Variants):**
1. **User not in `kvm` / `libvirt` groups:** Current user lacks read/write access to `/dev/kvm` or the libvirt system socket.
2. **QEMU user (`libvirt-qemu` / `qemu`) cannot traverse `/home/<user>`:** Home directories default to `0700` or `0750`, so even if the `.qcow2` file is `0644`, QEMU fails directory traversal—or **SELinux/AppArmor** blocks disk images stored outside `/var/lib/libvirt/images/`.

**Fix:**
```bash
# Variant 1: Add your user to kvm and libvirt groups (re-login required!)
sudo usermod -aG libvirt,kvm $USER
newgrp libvirt

# Variant 2 (Best Practice): Move VM images into the standard libvirt directory
sudo mv ~/vm.qcow2 /var/lib/libvirt/images/
sudo chown libvirt-qemu:kvm /var/lib/libvirt/images/vm.qcow2   # Ubuntu/Debian
# On RHEL/Rocky:
sudo chown qemu:qemu /var/lib/libvirt/images/vm.qcow2
sudo restorecon -Rv /var/lib/libvirt/images/                   # Fix SELinux context!
```

---

## Issue 3: VM Stuck in `paused` State or "No Bootable Device"

### A. VM Suddenly Transitions to `paused (ioerror)`
**Symptom:** `virsh list` shows state `paused`; `virsh domstate --reason <vm>` outputs `paused (io-error)`.
**Root Cause:** The host filesystem hosting the thin-provisioned `.qcow2` disk hit **100% disk full (`ENOSPC`)**, or the underlying NFS/iSCSI storage path disconnected. QEMU intentionally pauses the VM instead of corrupting the guest filesystem.
**Fix:**
```bash
# 1. Check host disk space immediately
df -h /var/lib/libvirt/images

# 2. Free space on the host (or extend the host LV / prune old snapshots)
# 3. Resume the paused VM cleanly without data loss
virsh resume <vm-name>
```

### B. "Booting from Hard Disk... No bootable device"
**Root Causes & Fixes:**
1. **UEFI Image Booted with Legacy SeaBIOS (or vice versa):** Modern cloud images or Windows 11 require UEFI (`OVMF`). Check `<os firmware='efi'>` in `virsh dumpxml <vm>`.
2. **Wrong Boot Order or Blank Disk:** Verify `<boot dev='hd'/>` or `<boot order='1'/>` on the right disk inside `virsh edit <vm>`.
3. **Missing VirtIO Driver in Guest Initramfs (Migrated Legacy/VMware VMs):** Windows or older Linux VMs migrated from VMware/Hyper-V crash or fail to mount `/` on `virtio-blk`. Temporarily switch the disk bus to `sata` (`<target dev='sda' bus='sata'/>`), boot the VM, install VirtIO drivers (or rebuild initramfs with `dracut --add-drivers "virtio_blk virtio_scsi" -f`), then switch back to `virtio`.

---

## Issue 4: `virbr0` DHCP Failure or VMs Have No Outbound Internet

**Symptom:** VM boots fine on `default` network, gets no IP via DHCP, or gets an IP (`192.168.122.x`) but cannot ping `8.8.8.8`.

**Root Causes & Diagnostics:**
```bash
# 1. Is the default network active?
virsh net-list --all
# If inactive:
virsh net-start default && virsh net-autostart default

# 2. Is IP forwarding enabled on the host? (MUST be 1 for NAT!)
sysctl net.ipv4.ip_forward
# Fix if 0:
sudo sysctl -w net.ipv4.ip_forward=1

# 3. Check if libvirt's dnsmasq is running on virbr0
ps aux | grep dnsmasq | grep virbr0
# If port 53 conflicts with systemd-resolved or local bind9, check journalctl -u libvirtd

# 4. Docker / UFW / firewalld conflict!
# Docker sets the iptables FORWARD chain default policy to DROP, breaking virbr0 NAT!
sudo iptables -L FORWARD -n -v
```

**Fix for Docker/UFW Blocking `virbr0`:**
```bash
# Allow forwarding on virbr0 explicitly (or reload libvirt network to re-inject rules)
sudo iptables -I FORWARD 1 -i virbr0 -j ACCEPT
sudo iptables -I FORWARD 1 -o virbr0 -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT

# On Ubuntu with UFW, allow routed traffic for virbr0:
sudo ufw route allow in on virbr0
sudo ufw route allow out on virbr0
```

---

## Issue 5: High CPU Steal Time (`%st`) Inside Guest VMs

**Symptom:** Applications inside a Linux VM feel sluggish even though guest CPU usage looks low. Running `top` or `mpstat 1` inside the guest reveals high **`%st` (steal time)**—e.g., 15%–40%+.

```text
%Cpu(s): 12.4 us,  3.1 sy,  0.0 ni, 54.2 id,  0.3 wa,  0.0 hi,  0.0 si, 30.0 st
                                                                       ^^^^^^^
                                            30% of time vCPU wanted CPU, host made it wait!
```

**Root Cause:**
- **CPU Overcommitment / Noisy Neighbor:** Too many active vCPUs competing for too few physical cores on the KVM host (e.g., 64 busy vCPUs fighting over 16 physical cores).
- **Host CPU Throttling or Quota Limits:** Cgroup CPU quota (`<cputune><quota>`) throttling the VM, or host CPU frequency stuck in `powersave` governor.
- **NUMA Thrashing:** vCPUs bouncing across sockets.

**Fix:**
1. On the host, inspect per-VM CPU pressure with `virt-top` or `mpstat -P ALL 1`.
2. Migrate noisy neighbor VMs off the overloaded host (`virsh migrate --live`).
3. Pin critical VMs to dedicated physical cores (`<vcpupin>`) and set host CPU governor to `performance` (`cpupower frequency-set -g performance`).

---

## Issue 6: Disk I/O Contention & Slow VM Storage (`%wa`)

**Symptom:** High `%iowait` inside guests, slow database commits, or `blocked for more than 120 seconds` kernel warnings in guest `dmesg`.

**Root Causes & Fixes:**
1. **Unbounded CoW Snapshot Chains:** Check `qemu-img info --backing-chain <disk>`. Flatten deep chains using `virsh blockcommit`.
2. **Wrong Disk Cache / I/O Mode:** Check `virsh dumpxml <vm>` -> ensure `<driver name='qemu' type='qcow2' cache='none' io='native'/>` (or `io='io_uring'`) rather than default buffered I/O or emulated IDE/SATA.
3. **Noisy Neighbor Saturating Shared Disk:** Throttle non-critical VMs with libvirt `blkdeviotune` so backups or batch jobs cannot starve production databases:

```bash
# Cap a staging VM to 100 MB/s and 1000 IOPS live and persistently
virsh blkdeviotune staging-vm vda \
  --total-bytes-sec 104857600 \
  --total-iops-sec 1000 \
  --live --config
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real-World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview Q&A →](./09-Interview-QA.md) |
