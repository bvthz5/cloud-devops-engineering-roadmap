<div align="center">

# 01. Linux Fundamentals — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[🏠 Master Index](./README.md) | [➡️ Next: 02. Linux File System](./02_Linux_File_System.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Core Concepts & Philosophy** | What is Linux, GNU/Linux ecosystem, Open-source philosophy (GPLv2), Linux advantages, Linux vs Windows |
| **System Architecture** | Four-layer architecture (Hardware, Kernel, Shell, Applications/Utilities), Monolithic modular kernel, User space vs Kernel space |
| **Linux Distributions** | Enterprise families: Debian/Ubuntu (`dpkg`/`apt`) vs RHEL/Rocky/AlmaLinux/Fedora (`rpm`/`dnf`) |
| **Firmware & Bootloading** | 6-stage Linux boot process, Legacy BIOS (MBR) vs UEFI (GPT & ESP), GRUB2 configuration (`update-grub` vs `grub2-mkconfig`) |
| **Initialization & Service Init** | Kernel (`vmlinuz`) & `initramfs` (`initramfs-tools` vs `dracut`), PID 1 system initialization, `systemd` targets and units |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is Linux?
**[Linux](https://www.kernel.org/category/about.html)** is a free, open-source, Unix-like operating system kernel created by Linus Torvalds in 1991. Combined with GNU user-space tools, it forms complete operating systems known as Linux distributions.

### Q2. What are the four main layers of Linux architecture?
Linux architecture consists of **Hardware** (CPU, RAM, disks), the **[Kernel](https://www.kernel.org/)** (hardware abstraction and resource management), the **[Shell](https://www.gnu.org/software/bash/)** (command interpreter), and **Utilities/Applications** running in user space.

### Q3. Why is the operating system often called GNU/Linux?
Linux strictly refers to the operating system kernel, whereas the **[GNU Project](https://www.gnu.org/gnu/linux-and-gnu.en.html)** provides essential user-space components such as the C library (`glibc`), core utilities (`coreutils`), `bash` shell, and compilers (`gcc`).

### Q4. Under what open-source license is the Linux kernel released?
The Linux kernel is licensed under the **[GNU General Public License version 2 (GPLv2)](https://www.gnu.org/licenses/old-licenses/gpl-2.0.en.html)**, which grants users the freedom to inspect, modify, and redistribute source code provided derivative works keep the same license.

### Q5. What is `vmlinuz` in Linux?
**`vmlinuz`** (Virtual Memory Linux gzip) is the compressed, bootable Linux kernel executable file located inside `/boot` that the bootloader loads into memory during system startup.

### Q6. What is PID 1 in a Linux system?
**PID 1** is the very first user-space process started by the Linux kernel after mounting the root filesystem. On modern Ubuntu and RHEL distributions, PID 1 is **[`systemd`](https://man7.org/linux/man-pages/man1/systemd.1.html)**, the parent or ancestor of all other user-space processes.

### Q7. What is the role of the GRUB2 bootloader?
**[GRUB2 (Grand Unified Bootloader v2)](https://www.gnu.org/software/grub/)** presents the boot menu, loads the selected Linux kernel (`vmlinuz`) and initial RAM disk (`initramfs`) into memory, and hands over execution to the kernel.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Explain the four layers of Linux system architecture and how they interact.

**Answer:** Linux follows a layered architecture comprising **Hardware**, **Kernel**, **[Shell](https://www.gnu.org/software/bash/)**, and **User Applications**. Applications and shells never touch physical hardware directly; instead, they request services from the kernel via system calls.

- **Detailed Explanation:** Physical hardware sits at the bottom. The **Kernel** runs in privileged mode to schedule CPU tasks, manage memory, and control device drivers. The **Shell** (`bash`, `zsh`) interprets user commands into **[system calls](https://man7.org/linux/man-pages/man2/syscalls.2.html)** (`open()`, `read()`, `fork()`), serving user-space utilities identically across Ubuntu and RHEL.
- **Interviewer Expectation:** Clear separation between privileged kernel space and unprivileged user space bridged by system calls.
- **Common Mistake:** Confusing the shell or graphical desktop environment with the operating system kernel itself.

```bash
# Inspect kernel details and active shell
uname -srm
echo "$SHELL"
```

### Q9. What are the key differences between Debian/Ubuntu and RHEL/Rocky/AlmaLinux distributions?

**Answer:** Both families share the Linux kernel and **[GNU coreutils](https://www.gnu.org/software/coreutils/)**, but differ in package formats, release models, and default security frameworks. **Debian/Ubuntu** use `.deb` packages (`apt`/`dpkg`), whereas **RHEL/Rocky/AlmaLinux** use `.rpm` packages (`dnf`/`rpm`).

- **Detailed Explanation:** Ubuntu LTS releases every two years with **AppArmor** enabled by default and administrative privileges granted via the `sudo` group. RHEL and its binary-compatible clones (Rocky Linux, AlmaLinux, upstreamed by Fedora) offer 10-year lifecycles, enforce **SELinux** by default, and use the `wheel` group.
- **Interviewer Expectation:** Awareness of package managers, Mandatory Access Control defaults (AppArmor vs SELinux), and admin group conventions.
- **Common Mistake:** Claiming RHEL and Ubuntu use fundamentally different kernels rather than differently configured builds of the upstream Linux kernel.

```bash
# Identify the exact Linux distribution and family
cat /etc/os-release
```

### Q10. How does Linux differ from Windows for enterprise administration, and what are its core advantages?

**Answer:** Linux is open-source, strictly case-sensitive, uses a unified single-root (`/`) directory tree instead of drive letters, and treats everything—including hardware devices—as a file. Its lightweight CLI design provides superior stability, security, and scriptability.

- **Detailed Explanation:** Unlike Windows, which relies heavily on a centralized binary Registry and GUI components, Linux stores configuration in human-readable plain-text files under `/etc`. Most kernel parameters and package updates on Linux apply cleanly without mandatory system reboots, maximizing enterprise server uptime.
- **Interviewer Expectation:** Mentioning plain-text `/etc` configuration, multi-user permission boundaries, case sensitivity, and minimal resource overhead.
- **Common Mistake:** Focusing only on license cost ("Linux is free") while overlooking plain-text automation, modularity, and uptime advantages.

```bash
# Check OS kernel release and continuous system uptime
uname -a && uptime -p
```

### Q11. What is the Linux kernel, and why is it called a "modular monolithic" kernel?

**Answer:** The **[Linux kernel](https://www.kernel.org/)** is the core program managing CPU scheduling, virtual memory, filesystems, and hardware drivers. It is **monolithic** because core subsystems run in a single kernel address space, yet **modular** because drivers can be loaded dynamically at runtime.

- **Detailed Explanation:** Pure microkernels isolate drivers in user space at the cost of context-switch overhead. Linux achieves high performance by keeping subsystems in kernel space while supporting Loadable Kernel Modules (`.ko` files) via [`modprobe`](https://man7.org/linux/man-pages/man8/modprobe.8.html) without recompiling the kernel or rebooting.
- **Interviewer Expectation:** Understanding how Loadable Kernel Modules combine monolithic speed with runtime extensibility.
- **Common Mistake:** Calling Linux a microkernel simply because kernel modules can be dynamically loaded and unloaded.

```bash
# List loaded kernel modules and inspect a specific filesystem module
lsmod | head -n 5
modinfo ext4 | head -n 6
```

### Q12. What does the Open-Source Philosophy (GPLv2) mean in enterprise Linux environments?

**Answer:** Under **[GPLv2](https://www.gnu.org/licenses/old-licenses/gpl-2.0.en.html)**, anyone can run, inspect, modify, and redistribute the Linux source code, provided distributed binary modifications also include their corresponding source code. Enterprise vendors monetize support, certification, and lifecycle maintenance rather than closed source code.

- **Detailed Explanation:** This copyleft model allows distributions like **Rocky Linux** and **AlmaLinux** to rebuild RHEL's published source packages legally into free, binary-compatible enterprise systems, while Canonical (Ubuntu Pro) and Red Hat sell enterprise SLAs and certified security patches.
- **Interviewer Expectation:** Distinguishing between open-source licensing ("free as in freedom") and paid commercial enterprise support subscriptions.
- **Common Mistake:** Assuming open-source software cannot be used commercially or lacks enterprise security accountability.

```bash
# View kernel build compiler and distribution build metadata
cat /proc/version
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Walk through the 6 stages of the Linux boot process in sequential order.

**Answer:** The 6 stages of the **[Linux boot process](https://man7.org/linux/man-pages/man7/bootup.7.html)** are: **1) BIOS/UEFI**, **2) MBR/GPT**, **3) GRUB2 Bootloader**, **4) Kernel (`vmlinuz`)**, **5) `initramfs`**, and **6) `systemd` (PID 1)**. Each stage initializes essential resources and hands control to the next.

- **Detailed Explanation:** Firmware runs POST and reads boot media from MBR or the EFI System Partition (ESP). **GRUB2** loads `vmlinuz` and the temporary root image (`initramfs`, e.g., `/boot/initrd.img-*` on Ubuntu or `/boot/initramfs-*.img` on RHEL) to load disk drivers, mounts the real `/` filesystem, and launches `/sbin/init` (`systemd`).
- **Interviewer Expectation:** Accurate chronological sequence and clear explanation of why `initramfs` is required before mounting `/`.
- **Common Mistake:** Skipping `initramfs` or stating that BIOS/UEFI loads the Linux kernel directly without a bootloader.

```bash
# Measure startup duration spent in firmware, loader, kernel, and userspace
systemd-analyze time
```

### Q14. Compare Legacy BIOS (MBR) and UEFI (GPT) boot mechanisms in Linux.

**Answer:** **Legacy BIOS** reads a 512-byte Master Boot Record (MBR) restricted to 2 TiB disks and 4 primary partitions. **UEFI** replaces BIOS with modern firmware that uses GUID Partition Tables (GPT) and loads `.efi` binaries from a dedicated **EFI System Partition (ESP)**.

- **Detailed Explanation:** UEFI supports disks far beyond 2 TiB, up to 128 partitions by default, faster initialization, and **Secure Boot** cryptographic verification of bootloaders and kernels. On both Ubuntu and RHEL, the FAT32 ESP is typically mounted at `/boot/efi`.
- **Interviewer Expectation:** Contrasting MBR's 2 TiB / 4-partition limits with UEFI's GPT support, `/boot/efi` ESP, and Secure Boot.
- **Common Mistake:** Thinking UEFI still executes boot code from sector 0 (MBR) instead of reading `.efi` executables from `/boot/efi`.

```bash
# Check if the system booted in UEFI mode (directory exists only on UEFI)
ls -ld /sys/firmware/efi
```

### Q15. How do you safely modify GRUB2 boot parameters on Ubuntu/Debian versus RHEL/Rocky Linux?

**Answer:** Never edit the generated `grub.cfg` file directly. Instead, modify **`/etc/default/grub`** (specifically `GRUB_CMDLINE_LINUX`) and regenerate the bootloader configuration using `update-grub` on Ubuntu/Debian or `grub2-mkconfig` on RHEL/Rocky Linux.

- **Detailed Explanation:** On **Ubuntu/Debian**, running `sudo update-grub` wraps `grub-mkconfig -o /boot/grub/grub.cfg`. On **RHEL 9 / Rocky 9**, running `sudo grub2-mkconfig -o /boot/grub2/grub.cfg` updates the boot entries (with BLS snippets stored in `/boot/loader/entries/`).
- **Interviewer Expectation:** Knowing `/etc/default/grub` as the source file and the exact distro-specific regeneration commands.
- **Common Mistake:** Editing `/boot/grub/grub.cfg` directly, which gets overwritten automatically during the next kernel package upgrade.

```bash
# Inspect current kernel boot parameters and regenerate GRUB config
cat /proc/cmdline
# Ubuntu/Debian: sudo update-grub
# RHEL/Rocky:    sudo grub2-mkconfig -o /boot/grub2/grub.cfg
```

### Q16. What is `initramfs`, and how is it managed on Ubuntu versus RHEL?

**Answer:** **`initramfs` (Initial RAM Filesystem)** is a compressed `cpio` archive loaded into memory by GRUB2 alongside the kernel. It provides essential storage, RAID, LVM, and filesystem drivers needed for the kernel to mount the real root (`/`) partition.

- **Detailed Explanation:** Keeping every storage driver compiled directly inside `vmlinuz` would bloat the kernel. On **Ubuntu/Debian**, images are named `/boot/initrd.img-<version>` and rebuilt via [`update-initramfs`](https://manpages.ubuntu.com/manpages/noble/man8/update-initramfs.8.html). On **RHEL/Rocky**, images are `/boot/initramfs-<version>.img` and rebuilt via [`dracut`](https://man7.org/linux/man-pages/man8/dracut.8.html).
- **Interviewer Expectation:** Understanding the chicken-and-egg root driver problem solved by `initramfs` and knowing `update-initramfs` vs `dracut`.
- **Common Mistake:** Believing `initramfs` remains mounted as `/` after boot, when `systemd` pivots to the real disk via `switch_root`.

```bash
# Inspect files inside initramfs
# Ubuntu: lsinitramfs /boot/initrd.img-$(uname -r) | head -n 5
# RHEL:   lsinitrd /boot/initramfs-$(uname -r).img | head -n 5
```

### Q17. What is `systemd`, and why did it replace traditional SysVinit?

**Answer:** **[`systemd`](https://man7.org/linux/man-pages/man1/systemd.1.html)** is the modern Linux system and service manager running as PID 1. It replaced sequential SysVinit shell scripts by introducing parallel service startup, declarative unit files, on-demand activation, cgroup tracking, and unified binary logging (`journald`).

- **Detailed Explanation:** SysVinit executed numbered `/etc/rc*.d/` scripts strictly one by one and relied on fragile PID files. `systemd` resolves dependencies concurrently, tracks child processes reliably using kernel **control groups (`cgroups`)**, and standardizes management via `systemctl` across both Ubuntu and RHEL.
- **Interviewer Expectation:** Highlighting parallel boot speed, declarative unit files, `cgroups` process tracking, and `journalctl` integration.
- **Common Mistake:** Treating `systemd` as only a service starter while ignoring timers, mount units, targets, and `journald`.

```bash
# View system boot state and top slowest-starting systemd units
systemctl status | head -n 5
systemd-analyze blame | head -n 5
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. How do `systemd` targets map to legacy SysVinit runlevels, and how do you switch defaults?

**Answer:** **[`systemd` targets](https://man7.org/linux/man-pages/man5/systemd.target.5.html)** group unit dependencies into synchronization states that replace numeric SysVinit runlevels. Key mappings include `poweroff.target` (0), `rescue.target` (1), `multi-user.target` (3), `graphical.target` (5), and `reboot.target` (6).

- **Detailed Explanation:** Unlike rigid runlevels, multiple `systemd` targets can be active simultaneously. The default boot state is controlled by the symbolic link `/etc/systemd/system/default.target`, managed cleanly via `systemctl get-default` and `systemctl set-default` on both Ubuntu and RHEL.
- **Interviewer Expectation:** Accurate mapping of `multi-user.target` (CLI server mode) vs `graphical.target` (GUI) and usage of `systemctl isolate`.
- **Common Mistake:** Looking for `/etc/inittab` to change runlevels on modern Ubuntu or RHEL systems where that file is obsolete.

```bash
# Check default boot target and configure headless CLI server mode
systemctl get-default
sudo systemctl set-default multi-user.target
```

### Q19. Explain the directory precedence order for `systemd` unit files and how to override vendor settings safely.

**Answer:** `systemd` loads unit files from three primary directories in increasing priority: **`/lib/systemd/system/`** (or `/usr/lib/systemd/system/`, vendor defaults), **`/run/systemd/system/`** (runtime volatile units), and **`/etc/systemd/system/`** (highest-priority administrator overrides).

- **Detailed Explanation:** Package updates overwrite vendor files under `/usr/lib/systemd/system/`. To customize a service (such as `Restart=always` or memory limits) without losing vendor updates, administrators create drop-in snippets using `systemctl edit <service>`, which writes `/etc/systemd/system/<service>.service.d/override.conf`.
- **Interviewer Expectation:** Knowing the 3-tier precedence hierarchy and using drop-in overrides (`systemctl edit`) + `systemctl daemon-reload`.
- **Common Mistake:** Editing files directly inside `/lib/systemd/system/`, which are silently overwritten during `apt` or `dnf` upgrades.

```bash
# Inspect all unit files and overrides loaded for cron/crond
systemctl cat cron 2>/dev/null || systemctl cat crond
```

### Q20. What happens during a transition from user space to kernel space via a system call?

**Answer:** User applications cannot execute privileged CPU instructions or access hardware directly. When a program invokes a **[system call](https://man7.org/linux/man-pages/man2/syscalls.2.html)** (usually wrapped by `glibc`), the CPU executes a trap instruction (`syscall` on x86_64) to switch from unprivileged Ring 3 to privileged Ring 0.

- **Detailed Explanation:** The kernel validates arguments, performs the requested I/O, process, or memory operation safely, writes the return value back to registers, and switches the CPU back to user space. Tools like [`strace`](https://man7.org/linux/man-pages/man1/strace.1.html) intercept and inspect these exact transitions for debugging.
- **Interviewer Expectation:** Understanding CPU privilege rings, `glibc` wrapper functions, and `strace` visibility into system calls.
- **Common Mistake:** Confusing standard C library functions (`printf()`) with actual kernel system calls (`write()`).

```bash
# Count system calls invoked during a simple directory listing
strace -c ls /tmp
```

### Q21. What is the difference between `rescue.target` and `emergency.target` in `systemd`?

**Answer:** **`rescue.target`** mounts local filesystems, initializes basic system services, and drops into a root maintenance shell (similar to single-user mode). **`emergency.target`** is far more minimal: it mounts `/` read-only and starts almost no services, launching an emergency root shell immediately.

- **Detailed Explanation:** Use `rescue.target` when system services misbehave or user configuration needs repair while `/etc` and `/var` are mounted normally. Use `emergency.target` (or `rd.break` on RHEL / `init=/bin/bash` in GRUB) when `/etc/fstab` is broken or a secondary filesystem fails to mount.
- **Interviewer Expectation:** Distinguishing mounted read-write local filesystems in `rescue.target` from the bare read-only root shell in `emergency.target`.
- **Common Mistake:** Attempting to save edits to `/etc/fstab` in `emergency.target` without first remounting `/` read-write (`mount -o remount,rw /`).

```bash
# Remount root filesystem read-write when inside emergency.target
mount -o remount,rw /
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. Scenario: After installing a new storage controller or migrating disk layout, a RHEL/Ubuntu server drops into an `initramfs` / `dracut` emergency shell unable to find the root filesystem. How do you diagnose and resolve it?

**Answer:** Dropping into the `initramfs` or `dracut` shell indicates the kernel booted, but the temporary RAM disk either lacks the required storage/LVM kernel module or references an outdated block device UUID in GRUB/`/etc/fstab`.

- **Detailed Explanation:** Reboot and select the previous working kernel from the GRUB2 menu. Once booted, verify partition UUIDs with `blkid` against `/etc/fstab`, ensure required driver modules are included, and regenerate the initial RAM disk (`sudo update-initramfs -u -k all` on Ubuntu or `sudo dracut --regenerate-all --force` on RHEL).
- **Interviewer Expectation:** Methodical recovery using a fallback GRUB kernel, checking `blkid` UUIDs, and rebuilding `initramfs`.
- **Common Mistake:** Reinstalling the entire OS instead of booting the previous kernel entry preserved by GRUB2.

```bash
# Verify block device UUIDs and rebuild initramfs on the affected kernel
blkid
# Ubuntu: sudo update-initramfs -u -k all
# RHEL:   sudo dracut -f --regenerate-all
```

### Q23. Scenario: A production Linux server takes over 4 minutes to boot after a maintenance reboot. How do you identify the bottleneck without guessing?

**Answer:** Use **`systemd-analyze`** and **`journalctl -b`** to pinpoint whether the delay occurred in hardware firmware, bootloader, kernel initialization, or a specific stalling user-space `systemd` unit.

- **Detailed Explanation:** Run `systemd-analyze time` for high-level phase timings, followed by `systemd-analyze critical-chain` to inspect the blocking dependency tree (often a missing secondary disk mount timing out for 90 seconds in `/etc/fstab` or a hung startup script). Inspect logs for the slow unit via `journalctl -b -u <unit>`.
- **Interviewer Expectation:** Using `systemd-analyze critical-chain` (not just `blame`, which ignores dependency chains) alongside boot-scoped journal logs.
- **Common Mistake:** Disabling random services blindly instead of checking `systemd-analyze critical-chain` to see what actually blocked the target.

```bash
# Identify the exact critical-path unit delaying boot completion
systemd-analyze critical-chain
journalctl -b -p err
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q24. Is Linux an operating system or just a kernel?

**Answer:** Strictly speaking, **[Linux](https://www.kernel.org/)** is only the **operating system kernel**. A usable operating system—called a **Linux distribution** (such as Ubuntu, Debian, or RHEL)—combines the Linux kernel with GNU user-space utilities, system libraries (`glibc`), a package manager, and `systemd`.

- **Detailed Explanation:** In everyday engineering interviews, "Linux" is accepted shorthand for the full OS, but demonstrating clarity between the kernel (`vmlinuz`) and GNU/user-space userland immediately signals strong foundational accuracy.
- **Interviewer Expectation:** Crisp distinction between the kernel itself and a complete GNU/Linux distribution.
- **Common Mistake:** Saying Linux includes a single built-in GUI or package manager, when those vary across distributions.

```bash
# Compare kernel release vs full distribution identity
uname -r && hostnamectl | grep -E "Operating System|Kernel"
```

### Q25. What is the difference between `systemctl reload` and `systemctl restart`?

**Answer:** **`systemctl restart`** completely stops a running service process and starts a fresh process (assigning a new PID), briefly interrupting active operations. **`systemctl reload`** sends a signal (typically `SIGHUP`) instructing the running daemon to re-read its configuration files seamlessly without stopping or changing its PID.

- **Detailed Explanation:** Not every daemon supports graceful reloading; using `systemctl reload-or-restart <service>` safely reloads the configuration if supported by the unit file (`ExecReload=`) and falls back to a full restart otherwise.
- **Interviewer Expectation:** Knowing PID preservation, zero-interruption reloads via `SIGHUP`, and `reload-or-restart`.
- **Common Mistake:** Running `systemctl reload` after editing a `.service` unit file instead of running `systemctl daemon-reload` first.

```bash
# Reload systemd manager configuration, then gracefully reload rsyslog
sudo systemctl daemon-reload
sudo systemctl reload-or-restart rsyslog
```

### Q26. Why does Linux rarely require a full system reboot after routine software updates?

**Answer:** In Linux, open files and running binaries remain valid via their underlying **inodes** in memory even while package managers (`apt` or `dnf`) unlink and replace old files on disk. Services can simply be restarted individually without rebooting the OS.

- **Detailed Explanation:** A full system reboot (or live kernel patching via Canonical Livepatch / RHEL `kpatch`) is generally required **only** when upgrading the Linux kernel (`vmlinuz`), core system firmware, `glibc`, or `systemd` itself. Tools like `needrestart` (Ubuntu) or `dnf needs-restarting -r` (RHEL) verify whether a reboot is necessary.
- **Interviewer Expectation:** Understanding inode replacement mechanics and knowing that kernel/`glibc` updates are the primary triggers for reboots.
- **Common Mistake:** Rebooting Linux servers unnecessarily after routine user-space utility updates, or conversely forgetting to reboot into a newly patched kernel.

```bash
# Check if a kernel or core library update requires a system reboot
# Ubuntu: sudo needrestart -b
# RHEL:   sudo dnf needs-restarting -r
```

</div>
