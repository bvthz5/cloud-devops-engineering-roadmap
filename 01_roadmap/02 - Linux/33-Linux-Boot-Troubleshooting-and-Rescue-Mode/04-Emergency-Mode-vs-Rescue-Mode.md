# 04 — Emergency Mode, Rescue Mode & Live USB Chroot Recovery

When `systemd` encounters fatal errors during startup (broken `/etc/fstab`, corrupted root filesystem, failed unit dependency), it halts into one of two diagnostic targets—or you can manually force either mode directly from the GRUB2 menu or recover via a Live USB `chroot`.

---

## 1. Rescue Mode vs Emergency Mode Comparison

| Feature | Rescue Mode (`rescue.target`) | Emergency Mode (`emergency.target`) |
| :--- | :--- | :--- |
| **Root Filesystem** | Mounted **Read-Write** (`rw`) | Mounted **Read-Only** (`ro`) |
| **Other Filesystems**| Local filesystems from `/etc/fstab` mounted | **No** additional filesystems mounted |
| **System Daemons** | Basic `sysinit.target` services running | **No** daemons running (bare minimal root shell) |
| **Password Prompt** | Prompts for root password | Prompts for root password |
| **Use Case** | Service/config/package/network repair | Broken `/etc/fstab`, deep disk corruption, `fsck` |

---

## 2. Booting into Rescue or Emergency Mode via GRUB2

If the server fails to boot normally:
1. Hold **`Shift`** (BIOS) or tap **`Esc`** (UEFI) at startup to reveal the **GRUB2** menu.
2. Highlight your Linux entry and press **`e`** to edit boot parameters.
3. Locate the line beginning with `linux` (or `linuxefi`) and append ONE of the following at the end of the line:
   - `systemd.unit=rescue.target` (mounts local disks + basic system init)
   - `systemd.unit=emergency.target` (minimal environment when `/etc/fstab` itself is broken)
4. Press **`Ctrl+X`** or **`F10`** to boot.
5. In **Emergency Mode**, `/` is mounted read-only—remount read-write before editing files:
   ```bash
   mount -o remount,rw /
   ```

### Switching Targets at Runtime
```bash
# Switch to rescue mode from a live terminal
sudo systemctl isolate rescue.target

# Switch to emergency mode
sudo systemctl isolate emergency.target

# Resume normal multi-user boot after completing repairs
sudo systemctl default
```

---

## 3. Ubuntu Recovery Mode Menu Options

On Ubuntu systems, selecting **Advanced options for Ubuntu → `(recovery mode)`** in GRUB2 opens an interactive Recovery Menu with built-in maintenance tools:

| Menu Option | What It Does | When to Use |
| :--- | :--- | :--- |
| **`resume`** | Exits recovery mode and continues normal boot. | After finishing repairs in `root` or `dpkg`. |
| **`clean`** | Runs `apt-get autoclean` / frees disk space on a 100% full `/` partition. | When full root disk prevents login or GUI startup. |
| **`dpkg`** | Runs `dpkg --configure -a` and `apt-get install -f` to repair interrupted upgrades. | After a power loss or crash mid-`apt upgrade`. |
| **`fsck`** | Runs filesystem integrity check on all filesystems and remounts `/` **read-write**. | First step before entering `root` shell on Ubuntu! |
| **`grub`** | Regenerates `/boot/grub/grub.cfg` (`update-grub`). | Missing kernel entries or dual-boot OS not listed. |
| **`network`** | Enables networking (DHCP/Netplan) and remounts `/` **read-write**. | When you need `apt` or `ssh` during recovery. |
| **`root`** | Drops directly into a root maintenance shell (`#`). | Manual editing of `/etc/fstab`, SSH, PAM, or logs. |

> **Tip:** On Ubuntu Recovery Mode, selecting `root` immediately mounts `/` **read-only**. Either run **`fsck`** first, or execute `mount -o remount,rw /` inside the root shell.

---

## 4. Live USB Recovery & `chroot` Workflow (Total Boot Failure)

When GRUB itself is destroyed, the kernel panics before PID 1, or root password/PAM is completely broken, boot from a **Linux Live USB** (or cloud rescue instance with the broken root EBS volume attached as a secondary disk) and **`chroot`** into the installed OS:

```text
Live USB OS (RAM) ──► Mounts Broken Disk (/mnt) ──► Bind-Mounts /dev /proc /sys /run ──► chroot /mnt
                                                                                              │
                                                                          Now running INSIDE broken OS!
                                                                          Fix GRUB, initramfs, fstab, passwd
```

```bash
# 1. Identify the installed OS root partition (and EFI partition if UEFI)
lsblk -f

# 2. Mount the broken root filesystem (example: /dev/nvme0n1p2 = root, /dev/nvme0n1p1 = EFI)
sudo mount /dev/nvme0n1p2 /mnt
# If using a separate /boot partition, mount it too:
# sudo mount /dev/nvme0n1pX /mnt/boot
# If UEFI system, mount the EFI System Partition:
sudo mount /dev/nvme0n1p1 /mnt/boot/efi

# 3. Bind-mount essential kernel virtual filesystems into the target root
for dir in /dev /dev/pts /proc /sys /run; do
  sudo mount --bind "$dir" "/mnt$dir"
done

# 4. Copy DNS resolver if you need internet access inside chroot (apt/dnf)
sudo cp /etc/resolv.conf /mnt/etc/resolv.conf

# 5. Enter the installed system environment
sudo chroot /mnt /bin/bash

# --- INSIDE CHROOT: Perform Repairs ---
# Example A: Reinstall & rebuild GRUB2 (UEFI)
grub-install --target=x86_64-efi --efi-directory=/boot/efi --bootloader-id=ubuntu
update-grub

# Example B: Rebuild corrupted initramfs for all installed kernels
update-initramfs -u -k all     # RHEL/Rocky: dracut --regenerate-all --force

# Example C: Fix broken /etc/fstab or reset root password
findmnt --verify
passwd root

# 6. Exit chroot cleanly, unmount in reverse order, and reboot
exit
for dir in /run /sys /proc /dev/pts /dev /boot/efi; do
  sudo umount "/mnt$dir" 2>/dev/null
done
sudo umount /mnt
sudo reboot
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Initramfs and Dracut Internals](./03-Initramfs-and-Dracut-Internals.md) | [Index](../../../README.md) | [05 - Resetting Lost Root Password via GRUB →](./05-Resetting-Lost-Root-Password-via-GRUB.md) |
