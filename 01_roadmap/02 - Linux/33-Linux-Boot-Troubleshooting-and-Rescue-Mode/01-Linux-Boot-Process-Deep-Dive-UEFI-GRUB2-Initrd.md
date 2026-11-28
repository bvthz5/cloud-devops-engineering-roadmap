# 01 — Linux Boot Process Deep Dive: UEFI, GRUB2, and Initramfs

The journey from pressing the physical power button (or launching a cloud VM) to an interactive bash prompt involves five distinct, sequential phases.

---

## 1. The 5 Boot Stages

```text
[ 1. Firmware Stage: BIOS / UEFI ]
- POST (Power-On Self-Test) hardware validation
- Reads NVRAM boot entries; locates EFI System Partition (ESP)
- Loads bootloader EFI binary (e.g. /EFI/ubuntu/grubx64.efi)
       ↓
[ 2. Bootloader Stage: GRUB2 ]
- Reads /boot/grub/grub.cfg
- Displays boot menu (or auto-selects default kernel)
- Loads Kernel image (vmlinuz) and Initial Ramdisk (initramfs) into memory
       ↓
[ 3. Kernel Initialization Stage ]
- Uncompresses kernel and initializes CPU, memory, and devices
- Executes kernel code: setup architecture, page tables, interrupts
       ↓
[ 4. Initramfs / Initrd Stage (Temporary Root) ]
- Kernel mounts in-memory initramfs as temporary root (/)
- Loads essential storage drivers (NVMe, SCSI, RAID, LVM)
- Mounts real root filesystem from disk onto /sysroot
- Executes pivot_root to switch to real disk root filesystem
       ↓
[ 5. systemd Initialization Stage (PID 1) ]
- Executes /sbin/init (systemd)
- Mounts filesystems defined in /etc/fstab
- Starts services in parallel based on default.target (multi-user.target)
- Spawns login prompts / SSH daemon (sshd)
```

---

## 2. Verifying Firmware Mode (UEFI vs Legacy BIOS)

Before repairing a bootloader (`grub-install`) or resizing partitions, always confirm whether the running host booted in **UEFI** or **Legacy BIOS** mode:

```bash
# Instant one-liner to verify firmware mode
test -d /sys/firmware/efi && echo UEFI || echo Legacy-BIOS

# On UEFI systems, inspect NVRAM boot entries and boot order
sudo efibootmgr -v

# Verify EFI System Partition (ESP) mount at /boot/efi
findmnt /boot/efi
```

| Firmware Type | Partition Table | Bootloader Location | Key Repair Clue |
| :--- | :--- | :--- | :--- |
| **UEFI (Modern Standard)** | GPT | FAT32 ESP mounted at `/boot/efi/EFI/<distro>/` | Uses `shimx64.efi` (Secure Boot) + `grubx64.efi`; NVRAM tracked via `efibootmgr`. |
| **Legacy BIOS (MBR)** | MBR (or GPT with `bios_grub` partition) | First 446 bytes of MBR + post-MBR gap | `grub-install /dev/sda` writes directly to disk boot sectors. |

---

## 3. Profiling Boot Performance & Slow Services (`systemd-analyze`)

When a server takes 2 minutes to boot (common when an NFS mount, cloud-init network wait, or misconfigured daemon times out), **`systemd-analyze`** pinpoints the exact bottleneck:

```bash
# 1. Total boot duration broken down by firmware, loader, kernel, initrd, and userspace
systemd-analyze
# Example: Startup finished in 4.12s (kernel) + 2.85s (initrd) + 18.40s (userspace) = 25.37s

# 2. Rank every systemd unit by initialization time (slowest at the top)
systemd-analyze blame | head -n 20

# 3. Trace the exact serial blocking dependency chain that delayed boot
systemd-analyze critical-chain

# 4. Inspect why a specific service started slowly
systemd-analyze critical-chain nginx.service

# 5. Export a full visual timeline SVG chart of parallel unit startup
systemd-analyze plot > /tmp/boot-timeline.svg
```

---

## 4. Inspecting Last Boot Timestamp & Reboot History

During incident response or outage investigations, confirm whether a server rebooted unexpectedly (kernel panic, hardware reset, cloud host migration):

```bash
# Exact date and time of the most recent system boot
who -b

# Boot timestamp in ISO format and total uptime
uptime -s && uptime -p

# Historical log of reboots and crashes
last reboot | head -n 10

# List previous boots stored in persistent systemd journal (inspect crashes with journalctl -b -1 -p err)
journalctl --list-boots
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (32-SSH-Architecture-Key-Management-and-Tunneling)](../32-SSH-Architecture-Key-Management-and-Tunneling/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - GRUB2 Configuration and Kernel Parameters →](./02-GRUB2-Configuration-and-Kernel-Parameters.md) |
