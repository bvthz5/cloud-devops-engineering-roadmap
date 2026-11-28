# 10 — Hands-On Practice Lab: End-to-End KVM, QEMU & Libvirt Deployment

In this complete production-style lab, you will build a headless KVM hypervisor host, download an official Ubuntu 24.04 Cloud Image, automate first-boot SSH & user provisioning with `cloud-init`, manage the VM lifecycle via `virsh`, practice creating/reverting snapshots, and perform a live-style `qcow2` disk + guest filesystem expansion.

> **Lab Prerequisites:** A Linux machine (bare metal or cloud VM with nested virtualization enabled—e.g., GCP/Azure/VMware/Proxmox) running Ubuntu 22.04/24.04 or RHEL/Rocky/AlmaLinux 9, with at least 4 GB RAM, 2 CPU cores, and 15 GB free disk space.

---

## Step 1: Verify Hardware Virtualization Support

```bash
# Confirm CPU exposes Intel VT-x (vmx) or AMD-V (svm)
egrep -c '(vmx|svm)' /proc/cpuinfo
# Expected: integer >= 1 (if 0, enable VT-x/AMD-V in BIOS or cloud VM settings)

lscpu | grep -i virtualization
```

---

## Step 2: Install KVM, QEMU, Libvirt & Cloud-Init Tooling

### Option A: Ubuntu / Debian
```bash
sudo apt-get update
sudo apt-get install -y \
  qemu-kvm \
  libvirt-daemon-system \
  libvirt-clients \
  virtinst \
  bridge-utils \
  cpu-checker \
  cloud-image-utils \
  libguestfs-tools

# Verify KVM acceleration is active
kvm-ok
# Expected:
# INFO: /dev/kvm exists
# KVM acceleration can be used
```

### Option B: RHEL / Rocky / AlmaLinux 9
```bash
sudo dnf install -y \
  qemu-kvm \
  libvirt \
  virt-install \
  virt-viewer \
  cloud-utils \
  genisoimage \
  libguestfs-tools

sudo systemctl enable --now libvirtd
```

### Configure Non-Root Admin Access (Both Distros)
```bash
# Add your user to libvirt and kvm groups
sudo usermod -aG libvirt,kvm $USER

# Default virsh to system URI so you don't need sudo or --connect flags
echo 'export LIBVIRT_DEFAULT_URI="qemu:///system"' >> ~/.bashrc
export LIBVIRT_DEFAULT_URI="qemu:///system"

# Activate group membership in current shell
newgrp libvirt

# Ensure libvirt daemon and default NAT network are running
sudo systemctl enable --now libvirtd
virsh net-list --all
# If 'default' is inactive:
virsh net-start default
virsh net-autostart default
```

---

## Step 3: Download an Ubuntu Cloud Image & Create a CoW Backing Disk

Instead of manually clicking through a 2 GB installer ISO, we use an official cloud image as a read-only golden base and spawn a Copy-on-Write (`qcow2`) overlay disk in under 1 second.

```bash
# Create working directory for lab assets
mkdir -p ~/kvm-lab && cd ~/kvm-lab

# Download Ubuntu 24.04 LTS (Noble) cloud image (~600 MB)
curl -LO https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img

# Move base image into libvirt's default storage pool and protect it read-only
sudo cp noble-server-cloudimg-amd64.img /var/lib/libvirt/images/ubuntu-24.04-base.qcow2
sudo chmod 444 /var/lib/libvirt/images/ubuntu-24.04-base.qcow2

# Create a 20 GB CoW overlay disk for our VM backed by the golden base image
sudo qemu-img create -f qcow2 \
  -b /var/lib/libvirt/images/ubuntu-24.04-base.qcow2 \
  -F qcow2 \
  /var/lib/libvirt/images/web-lab-01.qcow2 20G

# Inspect the thin disk (notice actual disk size is only ~196 KB!)
sudo qemu-img info --backing-chain /var/lib/libvirt/images/web-lab-01.qcow2
```

---

## Step 4: Create a `cloud-init` Seed ISO for Automated Provisioning

First, ensure you have an SSH keypair on the host (`ssh-keygen -t ed25519 -N "" -f ~/.ssh/id_ed25519` if you don't already have one).

```bash
PUB_KEY=$(cat ~/.ssh/id_ed25519.pub)

# 1. Create meta-data (unique instance identity & hostname)
cat << 'EOF' > ~/kvm-lab/meta-data
instance-id: web-lab-01
local-hostname: web-lab-01
EOF

# 2. Create user-data (SSH key, passwordless sudo, qemu-guest-agent, Nginx)
cat << EOF > ~/kvm-lab/user-data
#cloud-config
users:
  - name: devops
    sudo: ALL=(ALL) NOPASSWD:ALL
    groups: users, admin, sudo
    shell: /bin/bash
    lock_passwd: false
    ssh_authorized_keys:
      - ${PUB_KEY}

chpasswd:
  list: |
    devops:LabPass123!
  expire: false

ssh_pwauth: true
package_update: true
packages:
  - qemu-guest-agent
  - nginx
  - curl

runcmd:
  - systemctl enable --now qemu-guest-agent
  - systemctl enable --now nginx
EOF

# 3. Package meta-data + user-data into a NoCloud seed ISO
# On Ubuntu/Debian (cloud-image-utils):
cloud-localds ~/kvm-lab/web-lab-01-seed.iso ~/kvm-lab/user-data ~/kvm-lab/meta-data

# (Alternative on RHEL/Rocky if cloud-localds isn't installed):
# mkisofs -o ~/kvm-lab/web-lab-01-seed.iso -V cidata -r -J ~/kvm-lab/user-data ~/kvm-lab/meta-data

sudo cp ~/kvm-lab/web-lab-01-seed.iso /var/lib/libvirt/images/
```

---

## Step 5: Provision & Boot the VM with `virt-install`

```bash
virt-install \
  --name web-lab-01 \
  --memory 2048 \
  --vcpus 2 \
  --cpu host-passthrough \
  --os-variant ubuntu24.04 \
  --disk path=/var/lib/libvirt/images/web-lab-01.qcow2,format=qcow2,bus=virtio \
  --disk path=/var/lib/libvirt/images/web-lab-01-seed.iso,device=cdrom \
  --network network=default,model=virtio \
  --graphics none \
  --console pty,target_type=serial \
  --import \
  --noautoconsole
```

*(Note: If your host's `osinfo-db` doesn't list `ubuntu24.04` yet, substitute `--os-variant ubuntu22.04` or `generic`.)*

### Verify Boot, Serial Console & SSH Connectivity

```bash
# Watch boot progress on the headless serial console (press Ctrl + ] to exit!)
virsh console web-lab-01

# Discover the VM's DHCP IP address on virbr0
virsh domifaddr web-lab-01
# Example output:
#  Name       MAC address          Protocol     Address
# -----------------------------------------------------------------
#  vnet0      52:54:00:1a:2b:3c    ipv4         192.168.122.142/24

# SSH directly into your new automated VM and test Nginx
VM_IP=$(virsh domifaddr web-lab-01 | awk '/ipv4/ {split($4,a,"/"); print a[1]}')
ssh -o StrictHostKeyChecking=no devops@${VM_IP} "hostname && uname -r && curl -sI http://localhost | head -n 1"
```

---

## Step 6: Practice `virsh` Lifecycle Management

```bash
# Check VM state, vCPUs, memory, and autostart flag
virsh list --all
virsh dominfo web-lab-01

# Enable automatic start when host reboots
virsh autostart web-lab-01

# Export declarative XML config as backup
virsh dumpxml web-lab-01 > ~/kvm-lab/web-lab-01.xml

# Test graceful shutdown and clean boot
virsh shutdown web-lab-01
sleep 10
virsh list --all        # Should show: shut off
virsh start web-lab-01
```

---

## Step 7: Create, Break, and Revert a VM Snapshot

```bash
# 1. Create a snapshot of the healthy running VM
virsh snapshot-create-as --domain web-lab-01 \
  --name clean-nginx \
  --description "Baseline with working Nginx"

virsh snapshot-list web-lab-01

# 2. Simulate an accidental production outage inside the VM
ssh devops@${VM_IP} "sudo systemctl stop nginx && echo 'BROKEN_CONFIG' | sudo tee /etc/nginx/nginx.conf"
curl -sI http://${VM_IP}   # Fails / connection refused

# 3. Instantly revert the VM back to the clean-nginx snapshot!
virsh snapshot-revert web-lab-01 --snapshotname clean-nginx

# 4. Verify Nginx and config are completely restored
curl -sI http://${VM_IP} | head -n 1
# Expected: HTTP/1.1 200 OK

# 5. Clean up the snapshot before resizing the disk
virsh snapshot-delete web-lab-01 --snapshotname clean-nginx
```

---

## Step 8: Expand the `qcow2` Virtual Disk & Guest Filesystem

You can expand a VM's root disk either **online** (`virsh blockresize`) or **offline** (`qemu-img resize`). Let's expand `web-lab-01.qcow2` from **20 GB to 30 GB**:

```bash
# Check current disk size inside the guest first (20G)
ssh devops@${VM_IP} "df -h / && lsblk"

# Option A (Offline resize with qemu-img):
virsh shutdown web-lab-01
sleep 10
sudo qemu-img resize /var/lib/libvirt/images/web-lab-01.qcow2 +10G
virsh start web-lab-01
sleep 15

# (Option B — Online zero-downtime alternative while VM stays running):
# virsh blockresize web-lab-01 vda 30G

# Grow the partition and ext4 filesystem inside the guest VM
ssh devops@${VM_IP} "sudo growpart /dev/vda 1 && sudo resize2fs /dev/vda1 && df -h /"
# Verify root partition (/) now reports ~29G!
```

---

## Step 9: Lab Cleanup (Optional)

```bash
# Power off and remove the VM + its overlay disk (keeps golden base image intact)
virsh destroy web-lab-01 2>/dev/null || true
virsh undefine web-lab-01 --remove-all-storage
sudo rm -f /var/lib/libvirt/images/web-lab-01-seed.iso
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview Q&A](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
