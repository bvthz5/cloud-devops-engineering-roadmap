# Chapter 25 — Linux Boot Process and Kernel

---

## ⚡ Chapter 25: Core Questions & Answers

### Q1. How do BIOS and UEFI compare?

**Difficulty:** Beginner | **Answer:** **BIOS** (Basic Input/Output System) and **UEFI** (Unified Extensible Firmware Interface) are the two firmware standards stored on a motherboard/VM that initialize hardware during power-on (**POST**) and locate a bootloader—with **UEFI** replacing legacy 16-bit BIOS by offering 64-bit execution, GPT support for >2 TB disks, Secure Boot, and an explicit EFI System Partition.

| Feature | Legacy BIOS | UEFI |
| :--- | :--- | :--- |
| **Execution Mode** | 16-bit Real Mode (1 MB addressable RAM) | 32-bit / 64-bit Protected Mode |
| **Partition Table & Max Disk** | **MBR** (max **2 TB**, max 4 primary partitions) | **GPT** (up to **9.4 ZB**, 128+ partitions) |
| **Bootloader Location** | Raw first 512 bytes of disk (MBR boot sector) | FAT32 **EFI System Partition (ESP)** (`/boot/efi/EFI/.../*.efi`) |
| **Security** | None (no signature verification) | **Secure Boot** (cryptographically verifies bootloader & kernel signatures) |
| **Boot Speed & UI** | Slower sequential device probing; text-only | Parallel driver init, faster boot, mouse/network/shell support |

```bash
# Check if your running Linux host booted via UEFI or Legacy BIOS
ls /sys/firmware/efi && echo "UEFI Mode" || echo "Legacy BIOS Mode"
```

---

### Q2. What are the bootloader and GRUB2?

**Difficulty:** Intermediate | **Answer:** A **bootloader** is the first piece of OS-level software loaded by BIOS/UEFI whose job is to present boot choices, load the Linux kernel (`vmlinuz`) and initial RAM filesystem (`initramfs`) into memory, pass kernel boot parameters (`root=`, `ro`, `quiet`), and hand over CPU control. **GRUB2** (Grand Unified Bootloader v2) is the standard bootloader across nearly all Linux server distributions.

- **Key GRUB2 Files & Commands:**
  - **`/boot/grub/grub.cfg`** (or `/boot/grub2/grub.cfg` on RHEL): Auto-generated configuration read at boot—**never edit directly**.
  - **`/etc/default/grub`**: Human-edited settings (`GRUB_TIMEOUT`, `GRUB_CMDLINE_LINUX` for kernel flags like `console=ttyS0` or `cgroup_enable=memory`).
  - **`/etc/grub.d/`**: Scripts generating menu entries (e.g., `10_linux`, `40_custom`).
- **Applying GRUB2 Changes Safely:**
  ```bash
  # Ubuntu / Debian
  sudo update-grub

  # RHEL / Rocky / AlmaLinux (UEFI & BIOS)
  sudo grub2-mkconfig -o /boot/grub2/grub.cfg
  ```

---

### Q3. Walk through the complete Linux boot sequence.

**Difficulty:** Intermediate | **Answer:** The **Linux boot sequence** progresses through six deterministic stages from hardware power-on to a login prompt: **Power-On & POST → Firmware (BIOS/UEFI) → Bootloader (GRUB2) → Kernel + `initramfs` → `systemd` (PID 1) → Target / Login Prompt**.

```text
[1. Power On & POST]  CPU initializes, checks RAM/hardware
         │
         ▼
[2. BIOS / UEFI]      BIOS reads MBR sector ─OR─ UEFI reads /boot/efi/*.efi
         │
         ▼
[3. GRUB2 Bootloader] Displays menu, loads vmlinuz + initramfs into RAM
         │
         ▼
[4. Linux Kernel]     Decompresses, mounts initramfs, loads storage/FS drivers,
         │            mounts real root (/) read-only, executes /sbin/init
         ▼
[5. systemd (PID 1)]  Remounts / read-write, mounts /etc/fstab, starts daemons
         │            in parallel toward default.target (multi-user / graphical)
         ▼
[6. Login / Services] SSHD, web servers, getty login prompt ready
```

- **Inspecting Boot Timing in Production:**
  ```bash
  systemd-analyze                  # Total kernel + initrd + userspace boot duration
  systemd-analyze blame            # Slowest systemd units during boot
  systemd-analyze critical-chain   # Dependency chain causing boot bottlenecks
  ```

---

### Q4. How does Linux kernel initialization (and `initramfs`) work?

**Difficulty:** Intermediate | **Answer:** When GRUB2 loads the compressed kernel (`vmlinuz`), the kernel self-decompresses into RAM, initializes CPU scheduling, memory management, and interrupts, and mounts **`initramfs`** (Initial RAM Filesystem)—a temporary root filesystem in memory containing the storage drivers (`nvme`, `virtio_blk`, `lvm2`, `dm-crypt`) needed to discover and mount the real root disk.

- **Why `initramfs` Is Essential:**
  - Modern kernels are modular rather than compiling every RAID, LVM, LUKS encryption, or NVMe driver directly inside `vmlinuz`.
  - Without `initramfs`, a kernel sitting on an encrypted LVM/NVMe root partition could not read the driver needed to unlock and mount its own `/` filesystem (**chicken-and-egg problem**).
- **The `switch_root` Handoff:**
  1. Kernel unpacks `initramfs` into a temporary `tmpfs` root and runs its `/init` script.
  2. `/init` runs `udev` / `lvm` / `cryptsetup` to activate the real root block device (matching `root=UUID=...`).
  3. Kernel mounts the real root filesystem (initially read-only), runs `switch_root` to discard `initramfs` from RAM, and executes **`/sbin/init`** (`systemd`) as PID 1.
- **Rebuilding `initramfs` (e.g., after driver or `/etc/crypttab` changes):**
  ```bash
  sudo update-initramfs -u -k all     # Debian/Ubuntu
  sudo dracut --force                 # RHEL/Rocky/Amazon Linux
  ```

---

### Q5. How do `init` and `systemd` (PID 1) initialize user space?

**Difficulty:** Intermediate | **Answer:** Once the kernel executes `/sbin/init` (symlinked to `/lib/systemd/systemd`) as **PID 1**, `systemd` becomes the root parent of all user-space processes—reading **`default.target`**, remounting `/` read-write, mounting filesystems from `/etc/fstab`, initializing `udev` and `journald`, configuring networking, and launching services concurrently according to their dependency graph.

- **Key Steps Performed by `systemd` at Boot:**
  1. **Early User Space:** Mounts virtual filesystems (`/proc`, `/sys`, `/dev`, `/run`) and starts `systemd-journald` and `systemd-udevd` to populate device nodes.
  2. **Storage & Filesystems (`local-fs.target`):** Runs `fsck` if needed, remounts `/` read-write, and mounts everything in `/etc/fstab` (including swap).
  3. **Network & Basic System (`sysinit.target` → `basic.target`):** Sets hostname, applies sysctl kernel parameters (`/etc/sysctl.d/`), and brings up network interfaces (`network-online.target`).
  4. **Target Reaching (`multi-user.target` / `graphical.target`):** Starts enabled services (`sshd`, `docker`, `nginx`), activates timers, and spawns `getty` login prompts.

```bash
systemctl get-default                         # Check default boot target
sudo systemctl set-default multi-user.target  # Boot headless (no GUI)
```

---

### Q6. What is the difference between kernel space and user space?

**Difficulty:** Intermediate | **Answer:** **Kernel space** and **user space** are CPU hardware-enforced privilege rings (**Ring 0** vs **Ring 3** on x86_64) that separate the trusted OS kernel—which has unrestricted access to physical RAM, CPU instructions, and hardware devices—from untrusted applications, ensuring a buggy or compromised user process cannot corrupt memory or crash other processes.

| Dimension | Kernel Space (Ring 0) | User Space (Ring 3) |
| :--- | :--- | :--- |
| **Privilege Level** | Full hardware, I/O, and physical memory access | Restricted; isolated per-process virtual address space |
| **Code Running Here** | Core Linux kernel, device drivers, Netfilter, filesystems | Shells, Python/Go/Java apps, NGINX, Docker containers |
| **Interaction Mechanism** | Handles hardware interrupts & system calls | Calls C library (`glibc`) wrappers → triggers **syscalls** |
| **Failure / Crash Impact** | **Kernel Panic / Oops** — crashes the entire OS host | **Segfault (`SIGSEGV`)** — kernel kills only that process |
| **Memory Protection** | Shared kernel address space across all tasks | Hardware MMU isolates each process's virtual memory |

---

### Q7. What are system calls (`syscalls`)?

**Difficulty:** Intermediate | **Answer:** A **system call (`syscall`)** is the formal, controlled programmatic interface through which a user-space process asks the Linux kernel to perform a privileged operation on its behalf—such as reading/writing files (`read`, `write`, `openat`), spawning processes (`clone`, `execve`), allocating memory (`mmap`, `brk`), or opening network sockets (`socket`, `connect`).

- **How a Syscall Executes Under the Hood:**
  1. Your application calls a high-level function (e.g., Python `open()` or C `fopen()`), which calls a **`glibc`** wrapper.
  2. `glibc` places the syscall number and arguments into CPU registers and executes a special CPU trap instruction (`syscall` on x86_64, `svc` on ARM64).
  3. The CPU switches from **Ring 3 (User Space)** to **Ring 0 (Kernel Space)**, validates permissions/pointers, executes the kernel handler, and returns the result (or negative `-errno` like `-EACCES` / `-ENOENT`) back to user space.
- **Debugging Production Bugs with `strace`:**
  ```bash
  # Trace all file-open and network syscalls of a command or running PID
  strace -e trace=file,network curl -s https://example.com
  strace -p 1234 -f -e trace=openat,connect   # Attach to running PID + child threads
  ```
  *(`strace` is invaluable when an app fails silently without useful logs—you immediately see the exact missing file returning `ENOENT` or denied permission returning `EACCES`.)*

---

### Q8. How do Linux kernel modules (`lsmod`, `modprobe`, `rmmod`) work?

**Difficulty:** Intermediate | **Answer:** **Linux Kernel Modules (LKMs, `.ko` files)** are compiled pieces of kernel code (device drivers, filesystems, Netfilter extensions) stored under `/lib/modules/$(uname -r)/` that can be **dynamically loaded into and unloaded from the running kernel** on demand without recompiling the kernel or rebooting the machine.

- **Essential Kernel Module Commands:**
  - **`lsmod`:** Lists all currently loaded kernel modules, memory sizes, and reference counts.
  - **`modinfo <module>`:** Displays module metadata, file path, dependencies, author, and tunable parameters.
  - **`modprobe <module>`:** Smart loader—reads `modules.dep` and automatically loads the requested module **plus all its dependencies** (`modprobe -r` cleanly removes a module and unused dependencies).
  - **`insmod` / `rmmod`:** Low-level primitives to insert by exact `.ko` file path or remove a module (fails if dependencies are missing or module is in use—prefer `modprobe`).

```bash
lsmod | grep overlay                    # Check if container overlayfs module is loaded
modinfo wireguard                       # Inspect WireGuard kernel module details
sudo modprobe br_netfilter              # Load bridge netfilter (required by Kubernetes)
sudo modprobe -r usb_storage            # Unload module cleanly

# Persist module loading across reboots
echo "br_netfilter" | sudo tee /etc/modules-load.d/k8s.conf
```

---

### Q9. What are `/proc` and `/sys` virtual filesystems?

**Difficulty:** Intermediate | **Answer:** **`/proc` (`procfs`)** and **`/sys` (`sysfs`)** are pseudo-filesystems created entirely in RAM by the Linux kernel at boot (taking zero disk space) that expose live kernel internals, process state, hardware topology, and runtime tunable knobs as readable/writable text files.

- **`/proc` (`procfs`) — Process & Kernel Runtime Telemetry:**
  - **`/proc/<PID>/`:** Per-process directories containing `cmdline`, `environ`, `fd/` (open file descriptors), `maps` (memory layout), and `status`—tools like `ps`, `top`, and `lsof` simply read `/proc`.
  - **`/proc/cpuinfo`, `/proc/meminfo`, `/proc/loadavg`, `/proc/uptime`, `/proc/mounts`:** Live system hardware and mount status.
  - **`/proc/sys/` (managed via `sysctl`):** Runtime kernel parameters (e.g., `/proc/sys/net/ipv4/ip_forward` for routing/NAT).
- **`/sys` (`sysfs`) — Structured Hardware & Kernel Objects:**
  - Organizes physical/virtual devices, block disks (`/sys/block/nvme0n1/queue/scheduler`), network interfaces (`/sys/class/net/eth0/statistics/`), and `cgroups` (`/sys/fs/cgroup/`) in a strict device-driver hierarchy.

```bash
cat /proc/meminfo | head -n 5                 # Read live kernel memory counters
sysctl net.ipv4.ip_forward                    # Query /proc/sys/net/ipv4/ip_forward
sudo sysctl -w net.ipv4.ip_forward=1          # Enable IP forwarding dynamically
```

---

### Q10. How do you troubleshoot Linux boot failures?

**Difficulty:** Advanced | **Answer:** Boot failures occur at one of three layers—**GRUB2 / Firmware** (cannot find kernel or root disk), **initramfs / `dracut` shell** (cannot unlock/mount `/` due to bad UUID, missing driver, or filesystem corruption), or **`systemd` emergency/rescue target** (bad `/etc/fstab` entry or broken unit)—and are recovered by editing boot entries at the GRUB prompt, dropping into single-user/emergency mode, or booting a Live ISO + `chroot`.

- **Common Failure Scenarios & Exact Fixes:**
  1. **Corrupted `/etc/fstab` (Drops into `Emergency Mode`):**
     - Log in with root password at the emergency prompt (or append `systemd.unit=rescue.target` in GRUB).
     - Remount `/` read-write: `mount -o remount,rw /`.
     - Fix or comment out the broken disk line in `/etc/fstab` (always verify mounts with `sudo mount -a` before rebooting, and use `nofail` for non-root data disks!).
  2. **Filesystem Corruption on Unclean Shutdown:**
     - From `initramfs` or Live USB (with target partition **unmounted**!): run `fsck -y /dev/nvme0n1p2` (for `ext4`) or `xfs_repair /dev/nvme0n1p2` (for `XFS`).
  3. **Broken Kernel Upgrade / Bad Driver:**
     - Reboot, press **`Esc`** or **`Shift`** to show the GRUB menu, select **Advanced Options**, and boot the **previous working kernel version**.
  4. **Lost Root Password or Broken `sudoers` / `sshd`:**
     - In GRUB, press `e` on the boot entry, append `rd.break` (RHEL) or `init=/bin/bash` (Debian/Ubuntu) to the `linux` line, press `Ctrl+X`, remount `/` read-write, fix the config (or `passwd`), run `touch /.autorelabel` if SELinux is enabled, and reboot.
  5. **Broken GRUB / Unbootable Cloud VM:**
     - In cloud environments (AWS/GCP), detach the root EBS/Persistent Disk, attach it to a healthy rescue VM as a secondary volume, mount it, fix `/etc/fstab` or `chroot` to reinstall GRUB (`grub-install` + `update-grub`), detach, and reattach to the original instance.
