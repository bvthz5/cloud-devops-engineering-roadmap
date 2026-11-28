# 05 — Network Storage: NFS, Samba (SMB/CIFS) & iSCSI

Shared network storage allows Linux servers, Windows clients, and Kubernetes workloads to access centralized filesystems (file-level storage via **NFS** / **SMB**) or raw remote disks (block-level storage via **iSCSI**).

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                     NETWORK STORAGE ARCHITECTURE                             │
├───────────────────────┬──────────────────────────┬───────────────────────────┤
│  NFSv4 (File-Level)   │ Samba / SMB3 (File-Level)│   iSCSI (Block-Level)     │
│  TCP Port 2049        │ TCP Port 445             │   TCP Port 3260           │
│  Linux ↔ Linux / K8s  │ Linux ↔ Windows / macOS  │   SAN Target ↔ Initiator  │
│  Shared POSIX Mount   │ Cross-Platform Shares    │   Raw /dev/sdX Block Disk │
└───────────────────────┴──────────────────────────┴───────────────────────────┘
```

---

## 1. NFSv4 Server and Client Setup

### On NFS Server:
```bash
# Install NFS kernel server
sudo apt-get install -y nfs-kernel-server

# Create export directory
sudo mkdir -p /srv/nfs/shared
sudo chown -R nobody:nogroup /srv/nfs/shared

# Configure export rules in /etc/exports
echo "/srv/nfs/shared 10.0.1.0/24(rw,sync,no_subtree_check,no_root_squash)" | sudo tee -a /etc/exports

# Apply exports
sudo exportfs -rav
```

### On NFS Client (Web / App Servers):
```bash
sudo apt-get install -y nfs-common
sudo mkdir -p /mnt/shared

# Mount with production-optimized NFSv4 options
sudo mount -t nfs -o proto=tcp,port=2049,nfsvers=4.1,rsize=1048576,wsize=1048576,hard,timeo=600 10.0.1.10:/srv/nfs/shared /mnt/shared
```

---

## 2. Samba (SMB/CIFS) Cross-Platform File Sharing

**Samba** implements the **SMB/CIFS** protocol on Linux, enabling seamless file sharing between Linux servers, Windows desktops/servers, and macOS clients (as well as Active Directory integration).

### On the Samba Server:
```bash
# 1. Install Samba packages (Ubuntu/Debian)
sudo apt-get update && sudo apt-get install -y samba smbclient cifs-utils

# 2. Create a shared directory and dedicated group
sudo groupadd smbshare
sudo mkdir -p /srv/samba/engineering
sudo chown -R root:smbshare /srv/samba/engineering
sudo chmod 2770 /srv/samba/engineering   # SetGID (2) ensures new files inherit smbshare group

# 3. Map an existing Linux user and assign a separate Samba password
sudo usermod -aG smbshare devuser
sudo smbpasswd -a devuser
sudo smbpasswd -e devuser
```

### Configure `/etc/samba/smb.conf`:
```ini
[global]
   workgroup = WORKGROUP
   server string = Production Samba File Server
   server min protocol = SMB2_10
   smb encrypt = required
   map to guest = Never

[engineering]
   comment = Engineering Shared Files
   path = /srv/samba/engineering
   valid users = @smbshare
   browseable = yes
   writable = yes
   read only = no
   create mask = 0660
   directory mask = 2770
```

### Validate, Start Services & Open Firewall:
```bash
# Validate smb.conf syntax before restarting (CRITICAL)
testparm -s

# Enable and start Samba daemons (smbd = SMB file server, nmbd = NetBIOS name resolution)
sudo systemctl enable --now smbd nmbd

# Open SMB ports in firewall
sudo ufw allow Samba
# On RHEL/Rocky Linux (firewalld):
# sudo firewall-cmd --permanent --add-service=samba && sudo firewall-cmd --reload
```

### On the Linux SMB Client (Mount & Persistent `/etc/fstab`):
```bash
# Install CIFS kernel mount helper
sudo apt-get install -y cifs-utils
sudo mkdir -p /mnt/engineering

# Store credentials securely outside /etc/fstab (NEVER put plaintext passwords in world-readable /etc/fstab!)
sudo tee /etc/samba/credentials > /dev/null <<'EOF'
username=devuser
password=StrongSambaPassword!
domain=WORKGROUP
EOF
sudo chmod 600 /etc/samba/credentials

# One-time manual mount test (SMB 3.1.1 encrypted)
sudo mount -t cifs //10.0.1.10/engineering /mnt/engineering \
  -o credentials=/etc/samba/credentials,vers=3.1.1,seal,iocharset=utf8

# Persistent /etc/fstab entry (use _netdev and nofail so boot never hangs if server is unreachable)
# //10.0.1.10/engineering  /mnt/engineering  cifs  credentials=/etc/samba/credentials,vers=3.1.1,seal,_netdev,nofail  0  0
```

---

## 3. iSCSI Block Storage (SAN over TCP/IP)

Unlike NFS or SMB (which share pre-formatted directories), **iSCSI (Internet Small Computer Systems Interface)** encapsulates raw SCSI block commands inside TCP/IP packets (port **3260**). The client sees a **raw local block device** (e.g., `/dev/sdb`) that it partitions and formats itself with `ext4`, `XFS`, or LVM.

```
┌──────────────────────────────┐         TCP/3260 (Dedicated SAN VLAN)        ┌──────────────────────────────┐
│      iSCSI TARGET (Server)   │ ◄══════════════════════════════════════════► │    iSCSI INITIATOR (Client)  │
│  targetcli (LIO Kernel)      │                                              │  open-iscsi (iscsiadm)       │
│  Backstore: /dev/vg0/lv_lun0 │         IQN Authentication + ACLs            │  Appears as raw /dev/sdb     │
│  IQN: iqn.2026-01.com.corp:  │                                              │  + multipathd (/dev/mapper/) │
│       san-target01           │                                              │  mkfs.xfs → mount _netdev    │
└──────────────────────────────┘                                              └──────────────────────────────┘
```

### IQN (iSCSI Qualified Name) Format
Every Target and Initiator has a globally unique **IQN**:
```text
iqn.<YYYY-MM>.<reversed-domain-name>:<unique-identifier>
Example Target:    iqn.2026-01.com.example:storage.target01
Example Initiator: iqn.2026-01.com.example:web-node01
```

### Part A: Configure iSCSI Target (Storage Server using `targetcli`)
```bash
# Install Linux-IO (LIO) targetcli
sudo apt-get install -y targetcli-fb             # RHEL/Rocky: sudo dnf install -y targetcli
sudo systemctl enable --now rtslib-fb-targetctl  # RHEL/Rocky: sudo systemctl enable --now target

# Launch interactive targetcli shell
sudo targetcli
```
Inside `targetcli`:
```text
# 1. Create a block backstore pointing to an LVM Logical Volume or raw disk
/> /backstores/block create name=lun0_disk dev=/dev/vg_san/lv_lun0

# 2. Create the iSCSI Target IQN
/> /iscsi create iqn.2026-01.com.example:storage.target01

# 3. Map the backstore as LUN 0 inside Target Portal Group 1 (tpg1)
/> /iscsi/iqn.2026-01.com.example:storage.target01/tpg1/luns create /backstores/block/lun0_disk

# 4. Authorize the specific Initiator IQN (from client's /etc/iscsi/initiatorname.iscsi)
/> /iscsi/iqn.2026-01.com.example:storage.target01/tpg1/acls create iqn.2026-01.com.example:web-node01

# 5. Verify listening portal (0.0.0.0:3260 by default; restrict to dedicated SAN IP in prod)
/> ls
/> saveconfig
/> exit
```
Open TCP port `3260` on the target firewall (`sudo ufw allow from 10.0.2.0/24 to any port 3260 proto tcp`).

### Part B: Configure iSCSI Initiator (Client using `open-iscsi`)
```bash
# 1. Install open-iscsi and multipath-tools
sudo apt-get install -y open-iscsi multipath-tools

# 2. Check or customize the client's Initiator IQN (must match Target ACL!)
cat /etc/iscsi/initiatorname.iscsi
# InitiatorName=iqn.2026-01.com.example:web-node01
sudo systemctl enable --now iscsid open-iscsi

# 3. Discover available targets on the storage server
sudo iscsiadm -m discovery -t sendtargets -p 10.0.2.10:3260

# 4. Log in to the discovered target (and mark automatic login on boot)
sudo iscsiadm -m node \
  -T iqn.2026-01.com.example:storage.target01 \
  -p 10.0.2.10:3260 --login

sudo iscsiadm -m node \
  -T iqn.2026-01.com.example:storage.target01 \
  -p 10.0.2.10:3260 --op update -n node.startup -v automatic

# 5. Verify active iSCSI session and newly attached block device
sudo iscsiadm -m session -P 3
lsblk -f
```

### Part C: Multipathing (`multipathd`), Formatting & Persistent `_netdev` Mount
In production SANs, dual NICs connect over two independent switches to the same LUN. Without **`multipathd`**, the same remote LUN appears as two conflicting devices (`/dev/sdb` and `/dev/sdc`).
```bash
# Enable DM-Multipath so redundant paths collapse into one resilient /dev/mapper/mpatha device
sudo systemctl enable --now multipathd
sudo multipath -ll

# Format the iSCSI LUN (ONLY on one initiator unless using a clustered filesystem like GFS2/OCFS2!)
sudo mkfs.xfs /dev/sdb
sudo blkid /dev/sdb    # Copy the UUID

# Mount persistently in /etc/fstab with _netdev (waits for network + iSCSI before mounting!)
sudo mkdir -p /mnt/iscsi-db
echo "UUID=8a9c4d12-1122-3344-5566-778899aabbcc /mnt/iscsi-db xfs defaults,_netdev,nofail 0 0" | sudo tee -a /etc/fstab
sudo mount -a
```
> **Warning:** Never mount a standard non-clustered filesystem (`ext4`/`XFS`) on the same iSCSI LUN from two different servers simultaneously—both kernels will overwrite metadata independently and immediately corrupt the disk!

---

## 4. Production `/etc/fstab` Persistent Mounts

Never mount cloud or iSCSI volumes with brittle device names like `/dev/sdb` (device letters can shift across reboots!). Always mount via **UUID**:

```text
# Local/Cloud EBS volume
UUID=3f1b4a22-9a3d-4e9b-810a-313210190123 /data ext4 defaults,noatime,nofail 0 2

# Network block device (iSCSI) — _netdev ensures systemd waits for network-online.target
UUID=8a9c4d12-1122-3344-5566-778899aabbcc /mnt/iscsi-db xfs defaults,_netdev,nofail 0 0
```
- **`noatime`:** Disables writing access timestamps every time a file is read, boosting I/O performance by 20–30%.
- **`_netdev`:** Instructs `systemd` to delay mounting until networking (and iSCSI/NFS/SMB transport) is active, and unmount cleanly before shutting down networking on reboot.
- **`nofail`:** Critical in cloud environments. If the secondary disk or remote share fails to attach, the VM will still boot normally instead of halting into an emergency recovery shell.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Filesystem Internals ext4 XFS and Btrfs ZFS](./04-Filesystem-Internals-ext4-XFS-and-Btrfs-ZFS.md) | [Index](../../../README.md) | [06 - Online Filesystem Expansion and Maintenance →](./06-Online-Filesystem-Expansion-and-Maintenance.md) |
