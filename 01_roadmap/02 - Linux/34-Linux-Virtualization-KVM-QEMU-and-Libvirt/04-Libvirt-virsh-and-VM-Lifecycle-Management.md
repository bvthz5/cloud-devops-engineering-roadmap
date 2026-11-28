# 04 — Libvirt, `virsh`, and VM Lifecycle Management

Managing dozens of production VMs with raw 40-flag `qemu-system-x86_64` command lines is error-prone and unsustainable. **Libvirt** provides a stable, uniform management layer—comprising a daemon, C/Python/Go APIs, declarative **XML domain definitions**, and CLI tools (`virsh`, `virt-install`)—that orchestrates QEMU/KVM, storage pools, virtual networks, and security confinement (SELinux/AppArmor).

---

## 1. Libvirt Architecture: Monolithic `libvirtd` vs Modular Daemons

Historically, a single monolithic daemon (`libvirtd`) managed everything. Modern Linux distributions (RHEL 9+, Fedora, Ubuntu 24.04+) are transitioning to **modular socket-activated daemons** for reduced blast radius and cleaner privilege separation.

```text
+-------------------------------------------------------------------------+
|                        Management Clients                               |
|  [ virsh CLI ]   [ virt-install ]   [ virt-manager GUI ]   [ Terraform ]|
|                  [ Cockpit Web UI ] [ OpenStack Nova ]                  |
+----------------------------------+--------------------------------------+
                                   | Local Unix Socket or SSH/TLS URI
                                   | (qemu:///system  or  qemu+ssh://...)
+----------------------------------v--------------------------------------+
|                Libvirt Daemon Layer (/etc/libvirt/qemu/*.xml)           |
|  Monolithic: libvirtd.service                                           |
|  Modular:    virtqemud (VMs) | virtnetworkd (NAT) | virtstoraged (Disks)|
+----------------------------------+--------------------------------------+
                                   | Spawns & controls via QMP JSON socket
+----------------------------------v--------------------------------------+
|        QEMU Processes (qemu-system-x86_64)  <--->  KVM (/dev/kvm)       |
+-------------------------------------------------------------------------+
```

### System URI vs Session URI (Common Gotcha!)
Libvirt exposes two separate namespaces:
- **`qemu:///system`** (Default for root, or users in the `libvirt` group when `LIBVIRT_DEFAULT_URI` is set): Runs VMs as the system `libvirt-qemu` / `qemu` user, supports bridged networking, autostart on boot, and PCI passthrough. **Always use this for servers.**
- **`qemu:///session`**: Runs unprivileged per-user VMs (no root, limited to user-mode SLIRP networking, no host autostart).

```bash
# Permanently default non-root users in the libvirt group to system URI
echo 'export LIBVIRT_DEFAULT_URI="qemu:///system"' >> ~/.bashrc
source ~/.bashrc

# Check which libvirt daemon mode is active
systemctl status libvirtd virtqemud 2>/dev/null | grep -E '●|Active:'
```

---

## 2. Declarative XML Domain Definitions

In libvirt terminology, every VM is a **Domain**, and its full hardware specification lives as an XML document in `/etc/libvirt/qemu/<vm-name>.xml`.

> **Golden Rule:** Never edit `/etc/libvirt/qemu/<vm-name>.xml` directly with `vim`—libvirt caches definitions in memory and won't validate syntax. Always use `virsh edit <vm>` or `virsh define <file.xml>`.

### Anatomy of a Production Domain XML

```xml
<domain type='kvm'>
  <name>web-prod-01</name>
  <memory unit='GiB'>4</memory>
  <vcpu placement='static'>2</vcpu>
  <os>
    <type arch='x86_64' machine='q35'>hvm</type>
    <boot dev='hd'/>
  </os>
  <features>
    <acpi/>
    <apic/>
  </features>
  <cpu mode='host-passthrough'/>
  <devices>
    <emulator>/usr/bin/qemu-system-x86_64</emulator>
    <!-- VirtIO Paravirtualized Disk -->
    <disk type='file' device='disk'>
      <driver name='qemu' type='qcow2' cache='none' io='native' discard='unmap'/>
      <source file='/var/lib/libvirt/images/web-prod-01.qcow2'/>
      <target dev='vda' bus='virtio'/>
    </disk>
    <!-- VirtIO NIC attached to default NAT or host bridge -->
    <interface type='network'>
      <source network='default'/>
      <model type='virtio'/>
    </interface>
    <!-- Serial Console for headless virsh console access -->
    <console type='pty'>
      <target type='serial' port='0'/>
    </console>
    <!-- QEMU Guest Agent channel for graceful fsfreeze & IP discovery -->
    <channel type='unix'>
      <target type='virtio' name='org.qemu.guest_agent.0'/>
    </channel>
    <rng model='virtio'>
      <backend model='random'>/dev/urandom</backend>
    </rng>
  </devices>
</domain>
```

---

## 3. Essential `virsh` VM Lifecycle Commands

`virsh` is the primary administrative CLI for KVM/libvirt. Every Linux/DevOps engineer should know these commands cold:

| Category | Command | Description |
| :--- | :--- | :--- |
| **Inventory** | `virsh list --all` | List all running, paused, and shut-off domains |
| **Inventory** | `virsh dominfo <vm>` | Display vCPU, memory, state, UUID, autostart status |
| **Inventory** | `virsh domifaddr <vm>` | Show IP and MAC addresses (add `--source agent` if using guest-agent) |
| **Power State** | `virsh start <vm>` | Boot a defined, shut-off VM |
| **Power State** | `virsh shutdown <vm>` | Graceful ACPI / guest-agent OS shutdown |
| **Power State** | `virsh reboot <vm>` | Graceful guest OS reboot |
| **Power State** | `virsh destroy <vm>` | **Hard power-off** (pulls the plug immediately; does *not* delete the VM!) |
| **Power State** | `virsh suspend <vm>` / `virsh resume <vm>` | Freeze/unfreeze VM execution in RAM |
| **Autostart** | `virsh autostart <vm>` | Automatically boot VM when the host boots (`--disable` to revert) |
| **Console** | `virsh console <vm>` | Attach to serial TTY console (press `Ctrl + ]` to detach) |
| **Config XML** | `virsh dumpxml <vm> > vm.xml` | Export domain XML definition for backup or GitOps |
| **Config XML** | `virsh edit <vm>` | Open domain XML safely in `$EDITOR` with schema validation on save |
| **Config XML** | `virsh define vm.xml` | Register a persistent domain from an XML file without starting it |
| **Deletion** | `virsh undefine <vm> --remove-all-storage` | Remove VM definition and delete its attached disk images (add `--nvram` for UEFI VMs) |
| **Live Scaling** | `virsh setvcpus <vm> 4 --live --config` | Hot-add vCPUs (up to `<vcpu>` max ceiling) |
| **Live Scaling** | `virsh setmem <vm> 4G --live --config` | Dynamically adjust ballooned memory |

> **Watch Out:** `virsh destroy` is famously misnamed—it only cuts virtual power immediately (equivalent to holding the physical power button). Your XML config and disk files remain intact. To permanently delete a VM, run `virsh destroy <vm>` followed by `virsh undefine <vm> --remove-all-storage`.

---

## 4. Provisioning VMs with `virt-install`

`virt-install` generates valid libvirt XML and boots a VM in a single command.

### Option A: Traditional ISO Installation (Interactive)
```bash
virt-install \
  --name rhel9-lab \
  --ram 2048 \
  --vcpus 2 \
  --cpu host-passthrough \
  --os-variant rhel9.4 \
  --disk path=/var/lib/libvirt/images/rhel9-lab.qcow2,size=20,format=qcow2,bus=virtio \
  --network network=default,model=virtio \
  --cdrom /var/lib/libvirt/isos/rhel-9.4-x86_64-boot.iso \
  --graphics vnc,listen=0.0.0.0 \
  --noautoconsole
```

*(Run `virt-install --osinfo list | grep ubuntu` to find the exact `--os-variant` string; setting it automatically optimizes VirtIO disk, NIC, and tablet devices.)*

---

## 5. Automated Cloud-Style VM Provisioning with `cloud-init`

In real DevOps workflows, nobody clicks through ISO installers. Instead, you download an official **Linux Cloud Image** (Ubuntu, Rocky, Debian, AlmaLinux) and inject SSH keys, users, hostname, static IPs, and packages on first boot using a **NoCloud `cloud-init` seed ISO**.

```text
+------------------------------+     +---------------------------------+
| ubuntu-24.04-cloudimg.img    |     | seed.iso (NoCloud datasource)   |
| (Backed by CoW qcow2 overlay)|     |  - meta-data (instance-id/host) |
+--------------+---------------+     |  - user-data (SSH keys, pkgs)   |
               |                     |  - network-config (optional IP) |
               +----------+----------+---------------------------------+
                          | Attached together via virt-install --import
                          v
          +----------------------------------------+
          |  VM Boots in ~15 seconds, SSH-Ready!   |
          +----------------------------------------+
```

### Step 1: Create `meta-data` and `user-data`

```yaml
# meta-data
instance-id: app-node-01
local-hostname: app-node-01
```

```yaml
# user-data
#cloud-config
users:
  - name: devops
    sudo: ALL=(ALL) NOPASSWD:ALL
    groups: users, admin, sudo
    shell: /bin/bash
    ssh_authorized_keys:
      - ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIYourPublicKeyHere devops@workstation

package_update: true
packages:
  - qemu-guest-agent
  - curl
  - htop

runcmd:
  - systemctl enable --now qemu-guest-agent
```

### Step 2: Generate the Seed ISO & Boot with `virt-install`

```bash
# Option 1: Modern virt-install built-in cloud-init flag (simplest!)
virt-install \
  --name app-node-01 \
  --memory 2048 \
  --vcpus 2 \
  --cpu host-passthrough \
  --os-variant ubuntu24.04 \
  --disk path=/var/lib/libvirt/images/app-node-01.qcow2,format=qcow2,bus=virtio \
  --cloud-init user-data=./user-data,meta-data=./meta-data \
  --network network=default,model=virtio \
  --graphics none \
  --console pty,target_type=serial \
  --import \
  --noautoconsole

# Option 2: Manual seed ISO using cloud-localds (works on all libvirt versions)
cloud-localds /var/lib/libvirt/images/app-node-01-seed.iso user-data meta-data
# Then attach with: --disk path=/var/lib/libvirt/images/app-node-01-seed.iso,device=cdrom
```

Once booted, query its IP and SSH directly in without ever touching a GUI:
```bash
virsh domifaddr app-node-01
ssh devops@192.168.122.x
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - QEMU Machine Emulation and Disk Management](./03-QEMU-Machine-Emulation-and-Disk-Management.md) | [Index](../../../README.md) | [05 - Virtual Networking: NAT, Bridges, and Macvtap →](./05-Virtual-Networking-NAT-Bridges-and-Macvtap.md) |
