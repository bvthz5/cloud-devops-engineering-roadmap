# 12 — Quick Revision Cheat Sheet: Boot Troubleshooting

---

## 1. Emergency Commands Reference

```bash
# Check Firmware Mode (UEFI vs Legacy BIOS) & Boot Timing
test -d /sys/firmware/efi && echo UEFI || echo Legacy-BIOS
systemd-analyze && systemd-analyze blame | head -n 10
who -b

# Remount Root Filesystem Read-Write (Emergency / Single-User Shell)
mount -o remount,rw /

# Validate /etc/fstab BEFORE Rebooting
sudo findmnt --verify --verbose
sudo mount -a

# Update Bootloader Config
sudo update-grub                              # Ubuntu/Debian
sudo grub2-mkconfig -o /boot/grub2/grub.cfg  # RHEL/Rocky

# Rebuild Initramfs
sudo update-initramfs -u                      # Ubuntu/Debian
sudo dracut -f                                # RHEL/Rocky

# Live USB chroot Mount Sequence
sudo mount /dev/sda1 /mnt
sudo mount --bind /dev /mnt/dev
sudo mount --bind /proc /mnt/proc
sudo mount --bind /sys /mnt/sys
sudo chroot /mnt
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (34-Linux-Virtualization-KVM-QEMU-and-Libvirt) →](../34-Linux-Virtualization-KVM-QEMU-and-Libvirt/01-Virtualization-Fundamentals-Type1-vs-Type2-Hypervisors.md) |
