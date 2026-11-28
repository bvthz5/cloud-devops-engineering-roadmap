# 06 — Recovering from fstab Errors, Filesystem Corruption & Kernel Panics

A single typographical error in `/etc/fstab` (such as a misspelled UUID or an unattached secondary disk without `nofail`) causes `systemd` to fail mount checks and halt into an emergency shell. Equally critical are knowing how to safely run `fsck` and how to recover from a kernel panic after a bad kernel update.

---

## 1. Preventing & Fixing `/etc/fstab` Errors

### Pre-Reboot Safety Validation (NEVER Reboot Without Running Both!)
Whenever you edit `/etc/fstab` on a live server, validate syntax and mounts **before** rebooting:
```bash
# 1. Static syntax, mountpoint, UUID, and option verifier (catches typos instantly!)
sudo findmnt --verify --verbose

# 2. Test-mount every entry in /etc/fstab right now
sudo mount -a

# 3. Reload systemd mount unit generators after any fstab change
sudo systemctl daemon-reload
```

> [!TIP]
> Always include **`nofail`** on non-critical secondary data disks and **`_netdev,nofail`** on NFS/SMB/iSCSI mounts (e.g., `UUID=... /data ext4 defaults,noatime,nofail 0 2`) so the server boots normally even if a secondary cloud volume or network share is temporarily unavailable!

### Recovering a Broken `/etc/fstab` in Emergency Mode
1. At the emergency shell prompt, the root filesystem is mounted **read-only (`ro`)**.
2. Remount root as **read-write**:
   ```bash
   mount -o remount,rw /
   ```
3. Inspect the failed mount error in the boot journal and compare against live disk UUIDs:
   ```bash
   journalctl -xb -p err | grep -i mount
   blkid
   ```
4. Edit `/etc/fstab` to correct the typo or comment out the broken entry:
   ```bash
   nano /etc/fstab
   ```
5. Validate and test all mounts before resuming boot:
   ```bash
   findmnt --verify --verbose
   mount -a
   systemctl daemon-reload
   ```
6. Resume normal boot:
   ```bash
   systemctl default
   ```

---

## 2. Filesystem Corruption Repair (`fsck` / `e2fsck` / `xfs_repair`)

> [!CAUTION]
> **GOLDEN RULE: NEVER run `fsck`, `e2fsck`, or `xfs_repair` on a mounted read-write (`rw`) filesystem!**
> The Linux kernel caches inodes, directory entries, and dirty superblocks in RAM. Modifying on-disk metadata underneath a live read-write mount causes **irreversible filesystem destruction**.

### Safe Repair Procedure
```bash
# 1. Verify the target partition is NOT mounted (or mounted strictly read-only)
findmnt /dev/sdb1

# 2. Unmount a non-root data partition first
sudo umount /dev/sdb1

# 3. Run filesystem check on ext4 (-f = force check even if marked clean, -p = safe auto-repair, -y = assume yes)
sudo e2fsck -f -p /dev/sdb1
# For severe corruption requiring interactive/automatic yes:
# sudo fsck -f -y /dev/sdb1

# 4. For XFS filesystems (fsck.xfs is a no-op! Always use xfs_repair on an UNMOUNTED device):
sudo xfs_repair /dev/sdb1
# Only if log replay fails and you accept losing dirty journal transactions:
# sudo xfs_repair -L /dev/sdb1

# 5. For a corrupted ROOT (/) filesystem:
#    - Boot from a Live USB (recommended) and run fsck on the unmounted root partition, OR
#    - Append `fsck.mode=force fsck.repair=yes` to the GRUB2 `linux` kernel line so initramfs repairs `/` BEFORE mounting it rw!
```

---

## 3. Kernel Panic Diagnostics & Booting Older Kernels

A **Kernel Panic** (`Kernel panic - not syncing: VFS: Unable to mount root fs` or `Attempted to kill init!`) occurs when the kernel encounters an unrecoverable fatal error.

### Common Root Causes
- Corrupted or missing `initramfs` image after an interrupted `apt upgrade` / `dnf update` (e.g., `/boot` filled to 100%).
- Storage controller driver (`nvme`, `virtio_blk`, `md_mod`, `dm-mod`) missing from `initramfs`.
- `root=UUID=...` kernel parameter pointing to a non-existent or altered UUID.
- Buggy newly installed kernel or out-of-tree DKMS driver regression.

### Recovery Procedure: Booting an Older Known-Good Kernel
Linux package managers intentionally keep at least 2–3 previous kernels installed in `/boot` specifically for instant fallback:
1. Reboot the machine and open the **GRUB2 menu** (hold `Shift` for BIOS or tap `Esc` for UEFI).
2. Select **"Advanced options for Ubuntu"** (on RHEL/Rocky, older kernels appear directly in the main GRUB list).
3. Choose the **previous known-good kernel version** (NOT recovery mode first) and press `Enter`.
4. Once booted cleanly, inspect `/boot` space, rebuild the broken kernel's initramfs, or remove the bad kernel:
   ```bash
   # Check if /boot ran out of space during the last kernel upgrade
   df -h /boot
   ls -lh /boot/vmlinuz-* /boot/initrd.img-*

   # Rebuild missing/corrupted initramfs for a specific kernel version (Ubuntu/Debian)
   sudo update-initramfs -c -k 6.8.0-45-generic
   sudo update-grub

   # Rebuild initramfs on RHEL / Rocky / AlmaLinux
   sudo dracut -f /boot/initramfs-5.14.0-427.el9.x86_64.img 5.14.0-427.el9.x86_64
   sudo grub2-mkconfig -o /boot/grub2/grub.cfg
   ```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Resetting Lost Root Password via GRUB](./05-Resetting-Lost-Root-Password-via-GRUB.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
