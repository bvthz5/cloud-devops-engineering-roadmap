# 5. Linux Installation, VM Setup & Dual-Booting Guidelines

Deploying Linux cleanly—whether inside a local hypervisor, on bare-metal hardware, or dual-booted alongside Windows—starts with verified media, intentional partitioning, and disciplined post-install verification.

---

## 1. ISO Images & Cryptographic SHA-256 Verification

Always download ISO images strictly from official mirrors (e.g., `releases.ubuntu.com`, `rockylinux.org`, `debian.org`) and verify the **SHA-256 checksum** before flashing a USB drive or booting a VM. This catches both corrupted downloads and tampered mirrors.

### On Linux / macOS
```bash
# Download the official SHA256SUMS file alongside the ISO, then verify automatically
sha256sum -c SHA256SUMS 2>&1 | grep OK

# Or compute the hash manually and compare character-for-character
sha256sum ubuntu-24.04.1-live-server-amd64.iso
```

### On Windows (PowerShell)
```powershell
Get-FileHash .\ubuntu-24.04.1-live-server-amd64.iso -Algorithm SHA256
```

> **Security Tip:** For high-assurance environments, also verify the detached GPG signature (`SHA256SUMS.gpg`) against the vendor's official signing key using `gpg --verify SHA256SUMS.gpg SHA256SUMS`.

---

## 2. Linux Installation Methods Compared

| Method | Best For | Isolation & Risk | Hardware Access |
|---|---|---|---|
| **Virtual Machine (VirtualBox / VMware / KVM / Hyper-V)** | DevOps labs, snapshots, testing partitioning & breaking/fixing Linux safely | Complete isolation; instant rollback snapshots | Virtualized devices (minimal GPU passthrough unless configured) |
| **Bootable USB / Bare Metal** | Dedicated Linux workstation or homelab server | Wipes target disk; full OS control | 100% native CPU, RAM, NVMe, GPU, Wi-Fi |
| **Dual Boot (Windows + Linux)** | Developers needing native Linux + native Windows gaming/apps on one laptop | Medium risk (bootloader/partition mistakes can break Windows boot) | 100% native (one OS active at a time) |
| **Live USB (Try Without Installing)** | Rescue operations, `fsck`, chroot boot repair, hardware compatibility tests | Zero disk writes by default (runs in RAM) | Direct hardware access |
| **WSL2 (Windows Subsystem for Linux)** | Fast Linux CLI, Docker Desktop backend, coding inside Windows | Lightweight Hyper-V Linux VM integrated into Windows | Shared host filesystem & loopback; not ideal for systemd/GRUB/disk labs |
| **Cloud VM (AWS EC2 / GCP GCE / Azure VM)** | Production workloads, remote DevOps labs via SSH | Ephemeral cloud instances configured via `cloud-init` | Cloud hypervisor (Nitro/KVM) |

---

## 3. Ubuntu Desktop vs Ubuntu Server

| Feature | Ubuntu Desktop | Ubuntu Server |
|---|---|---|
| **Default Interface** | GNOME GUI (Wayland/X11) + desktop applications | Headless CLI only (SSH-first management) |
| **RAM / Disk Footprint** | ~1.5–2 GB RAM idle; 25+ GB recommended disk | ~250–400 MB RAM idle; 10–20 GB disk |
| **Network Manager** | `NetworkManager` (via Netplan renderer) | `systemd-networkd` (via Netplan `/etc/netplan/*.yaml`) |
| **Installer** | Flutter Desktop Installer | `Subiquity` (TUI + `autoinstall` YAML automation) |
| **OpenSSH Server** | Not installed by default | Single-checkbox install + GitHub/Launchpad SSH key import |
| **Recommended Use** | Linux laptops, GUI workstations | DevOps labs, production servers, VMs, cloud infrastructure |

---

## 4. Step-by-Step Virtual Machine Creation (DevOps Lab Standard)

Creating a Linux Server VM in VirtualBox, VMware Workstation, or KVM (`virt-manager`):

1. **Allocate Resources:**
   - **vCPU:** 2 cores (minimum 1; enable PAE/NX and nested virtualization if running KVM/containers).
   - **RAM:** 2–4 GB for Ubuntu Server; 4–8 GB for Ubuntu Desktop.
   - **Virtual Disk:** 25–40 GB dynamically allocated (`QCOW2` / `VDI` / `VMDK`). Add a second 5–10 GB virtual disk if practicing `fdisk`, LVM, or RAID!
2. **Firmware Selection (UEFI vs Legacy BIOS):**
   - Enable **UEFI (EFI)** in VM System settings whenever practicing GPT partitioning, EFI System Partitions (`/boot/efi`), and modern `systemd`/GRUB2 boot flows.
3. **Choose the Right Virtual Network Mode:**

| Network Mode | VM Gets IP From | Host ↔ VM Access | LAN / Other Devices Can Reach VM? | Internet Access |
|---|---|---|---|---|
| **NAT** | Hypervisor virtual router (e.g., `10.0.2.15`) | Only via Port Forwarding (e.g., host `2222` → VM `22`) | No | Yes |
| **Bridged** | Your physical router/DHCP server (same LAN subnet) | Direct (`ssh user@192.168.1.x`) | **Yes** | Yes |
| **Host-Only** | Hypervisor internal virtual adapter (e.g., `192.168.56.x`) | Direct (`ssh user@192.168.56.10`) | No | No (combine with a 2nd NAT NIC for internet + static SSH!) |

4. **Attach ISO & Install:** Mount the verified `.iso` on the virtual optical drive, boot, install OpenSSH Server, set a non-root sudo user, and **take a clean base snapshot** immediately after first boot!

---

## 5. Physical Hardware (Bare-Metal) Installation Workflow

1. **Create Bootable USB Media:**
   - **Windows:** Rufus (select GPT for UEFI systems) or Ventoy (drag-and-drop multiple ISOs).
   - **Linux / macOS:** BalenaEtcher or raw `dd` write:
     ```bash
     # Identify the USB device carefully with lsblk first! Writing to the wrong disk destroys data.
     sudo dd if=ubuntu-24.04.1-live-server-amd64.iso of=/dev/sdX bs=4M status=progress oflag=sync
     ```
2. **Firmware (UEFI/BIOS) Pre-Checks:**
   - Press `F2`, `F10`, `F12`, or `Del` at power-on to enter UEFI settings.
   - Verify **SATA/Storage Mode is AHCI** (not Intel RST/RAID-on, which hides NVMe drives from Linux installers).
   - Disable **Fast Boot** if the boot menu is skipped; Ubuntu supports **Secure Boot** natively via signed `shim`, though third-party DKMS drivers (e.g., NVIDIA, VirtualBox) may require MOK enrollment or disabling Secure Boot.
3. **Boot & Partition:** Choose automatic LVM (recommended for servers) or manual custom storage layout (see `04-Ubuntu-Partition-Layouts-and-Recommended-Sizes.md`).

---

## 6. Dual-Booting Ubuntu alongside Windows (Safety Checklist)

### Step 1: Critical Windows Pre-Requisites
1. **Back Up Critical Data & Recovery Keys:** Record your **BitLocker Recovery Key** (from Microsoft account or `manage-bde -protectors -get C:`) or temporarily suspend/disable BitLocker before shrinking partitions. Changing boot entries triggers BitLocker recovery prompts.
2. **Disable Windows Fast Startup:** Open Control Panel → Power Options → *Choose what the power buttons do* → uncheck **Turn on fast startup**. Fast Startup hibernates the Windows kernel and leaves NTFS partitions dirty/locked, causing Linux mount failures or filesystem corruption.
3. **Confirm Windows Boot Mode (Match UEFI!):** Run `msinfo32` in Windows and check **BIOS Mode**. If Windows is installed in **UEFI** mode (all modern PCs), you **MUST** boot the Ubuntu USB in **UEFI** mode—mixing Legacy BIOS Linux with UEFI Windows breaks dual-boot detection.
4. **Create Unallocated Space:** Open Windows **Disk Management** (`diskmgmt.msc`), right-click `C:`, choose **Shrink Volume**, and leave the freed space **Unallocated** (do not format it in Windows).

### Step 2: Ubuntu Installer ("Manual Partitioning / Something Else")
```
NVMe / SSD Layout (GPT + UEFI Dual Boot)
┌──────────────────────┬─────────────────────────┬──────────────────────┬───────────────────┐
│ Existing Windows ESP │ Windows C: (NTFS)       │ Ubuntu / (ext4)      │ Optional /home    │
│ FAT32 (100-512 MB)   │ DO NOT TOUCH / FORMAT   │ 40+ GB (Formatted)   │ ext4 (Formatted)  │
│ Mount: /boot/efi     │                         │                      │                   │
│ Format: NO!          │                         │                      │                   │
└──────────────────────┴─────────────────────────┴──────────────────────┴───────────────────┘
```
1. Select the **Unallocated Space** and create `/` (Root) formatted as `ext4` (plus optional `/home` or swap file).
2. Select the **existing Windows EFI System Partition (ESP)** and assign it as `/boot/efi`—**CRITICAL: NEVER check "Format" on the existing Windows ESP**, or Windows Boot Manager (`\EFI\Microsoft\Boot\bootmgfw.efi`) will be erased!
3. Install the **GRUB2** bootloader to the primary disk device (e.g., `/dev/nvme0n1`). On next reboot, GRUB presents both Ubuntu and Windows Boot Manager.

---

## 7. Post-Install Verification Checklist

Run these commands immediately after your first login to confirm OS health, storage layout, networking, and security updates:

```bash
# 1. Confirm distribution & kernel version
cat /etc/os-release
uname -r

# 2. Verify block devices, filesystems, UUIDs, and mount points
lsblk -f
df -hT

# 3. Verify RAM and swap allocation
free -h

# 4. Verify network interface, IP address, and default route
ip addr
ip route

# 5. Confirm zero failed systemd units at boot
systemctl --failed

# 6. Apply all latest security patches immediately
sudo apt update && sudo apt upgrade -y
```

---

## 8. Common Installation Troubleshooting

| Symptom | Root Cause | Fix |
|---|---|---|
| **Installer cannot see NVMe/SSD drive** | Laptop UEFI set to **Intel RST / VMD RAID** mode instead of AHCI | Switch storage controller to **AHCI** in UEFI (if dual-booting Windows, enable Windows Safe Boot via `bcdedit /set {current} safeboot minimal` first so Windows loads AHCI drivers cleanly). |
| **Black screen after booting Ubuntu Desktop ISO** | Incompatible open-source GPU driver (`nouveau` on NVIDIA GPUs) | Select *"Try or Install Ubuntu (safe graphics)"* or press `e` in GRUB and append `nomodeset` to the `linux` line; install proprietary NVIDIA drivers post-boot. |
| **Laptop boots straight to Windows; GRUB never appears** | UEFI NVRAM boot order prioritizes Windows Boot Manager over `ubuntu` | Enter UEFI boot order settings and move **ubuntu** above **Windows Boot Manager**, or from Windows Admin CMD run: `bcdedit /set {bootmgr} path \EFI\ubuntu\shimx64.efi`. |
| **Dual-boot clock jumps by several hours between Windows & Linux** | Linux treats hardware RTC clock as UTC; Windows treats RTC as Local Time | Run `timedatectl set-local-rtc 1 --adjust-system-clock` on Linux (or configure Windows `RealTimeIsUniversal` registry key). |
| **No Wi-Fi after bare-metal install** | Missing non-free Wi-Fi firmware or Secure Boot blocking unsigned DKMS module | Temporarily tether via USB/Ethernet, run `sudo ubuntu-drivers autoinstall` or install `linux-firmware`, and enroll MOK if Secure Boot is enabled. |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Ubuntu Partition Layouts and Recommended Sizes](./04-Ubuntu-Partition-Layouts-and-Recommended-Sizes.md) | [Index](../../../README.md) | [06 - Disk CLI Tools Lsblk Fdisk Parted Blkid →](./06-Disk-CLI-Tools-Lsblk-Fdisk-Parted-Blkid.md) |
