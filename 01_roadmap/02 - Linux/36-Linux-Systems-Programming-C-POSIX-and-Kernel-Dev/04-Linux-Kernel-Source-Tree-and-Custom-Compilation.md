# 04 — Linux Kernel Source Tree and Custom Kernel Compilation

Whether you are enabling an experimental eBPF/networking feature, backporting a security CVE patch, stripping down an embedded/cloud microVM kernel (Firecracker/Kata Containers), or debugging a kernel stack trace, knowing how to navigate the official `kernel.org` source tree and compile, boot, and safely roll back a custom Linux kernel is an essential senior systems skill.

---

## 1. Linux Kernel Release Streams (`kernel.org`)

| Stream | Maintained By | Characteristics | Recommended For |
| :--- | :--- | :--- | :--- |
| **Mainline** | Linus Torvalds (`torvalds/linux.git`) | New features merged every ~9–10 weeks (`v6.x-rc1..rc7` -> `v6.x`) | Kernel development, upstream testing |
| **Stable** | Greg Kroah-Hartman & Sasha Levin | Bug/security fixes backported from mainline (`6.13.1`, `6.13.2`) | Desktops, bleeding-edge servers |
| **Longterm (LTS)** | Stable team | Maintained for 2–6+ years (e.g., `6.1`, `6.6`, `6.12`) | Production servers, enterprise distros, embedded |
| **linux-next** | Stephen Rothwell | Daily integration tree staging patches for next merge window | Subsystem maintainers and CI |

---

## 2. Complete Linux Kernel Source Tree Layout

The modern Linux kernel contains over 35 million lines of code organized cleanly by subsystem:

```text
linux-6.12.x/
├── arch/        # Architecture-specific code (x86/, arm64/, riscv/, powerpc/)
├── block/       # Block device layer, blk-mq, I/O schedulers (mq-deadline, bfq, kyber)
├── crypto/      # Cryptographic API (AES-NI, SHA, ChaCha20, IPsec/WireGuard ciphers)
├── Documentation/ # Official kernel docs (Sphinx .rst), admin-guide, ABI specs
├── drivers/     # Device drivers (>60% of tree: char/, net/, pci/, nvme/, gpu/, usb/)
├── fs/          # VFS core + filesystems (ext4/, xfs/, btrfs/, overlayfs/, proc/, sysfs/)
├── include/     # Kernel internal headers (include/linux/) & user ABI (include/uapi/)
├── init/        # Early boot initialization (main.c -> start_kernel(), initramfs)
├── ipc/         # System V & POSIX IPC (msg.c, sem.c, shm.c, mqueue.c)
├── kernel/      # Core kernel: scheduler (sched/), locking, signals, timers, bpf/, trace/
├── lib/         # Generic kernel helper libraries (rbtree, xarray, crc32, zlib, zstd)
├── mm/          # Memory management: buddy allocator, SLUB, page cache, swap, OOM killer
├── net/         # Network stack: core/, ipv4/, ipv6/, netfilter/, unix/, xdp/, sched/
├── rust/        # Rust-for-Linux kernel bindings and abstractions
├── scripts/     # Kbuild, Kconfig, scripts/config, checkpatch.pl, decode_stacktrace.sh
├── security/    # Linux Security Modules (LSM): selinux/, apparmor/, landlock/, smack/
├── sound/       # ALSA audio subsystem and sound drivers
└── tools/       # User-space kernel tools: tools/perf/, tools/bpf/bpftool/, selftests/
```

### Deep-Dive Reference Table of Core Directories

| Directory | Key Files / Subdirectories | What Lives Here |
| :--- | :--- | :--- |
| `arch/x86/` | `entry/entry_64.S`, `kernel/`, `mm/`, `boot/bzImage` | CPU boot stub, syscall entry assembly, page table setup, interrupt tables |
| `kernel/` | `sched/fair.c`, `fork.c`, `exit.c`, `signal.c`, `bpf/`, `trace/` | EEVDF/CFS scheduler, `clone()`/`fork()` implementation, `printk`, `ftrace`, eBPF verifier |
| `mm/` | `page_alloc.c`, `slub.c`, `filemap.c`, `oom_kill.c`, `mmap.c` | Physical buddy allocator, SLUB object allocator, page cache, virtual memory areas (VMAs) |
| `fs/` | `open.c`, `read_write.c`, `dcache.c`, `inode.c`, `ext4/`, `xfs/` | VFS layer (`struct file/dentry/inode/super_block`) and all filesystem drivers |
| `net/` | `socket.c`, `core/skbuff.c`, `ipv4/tcp.c`, `netfilter/` | `sk_buff` packet core, BSD socket layer, TCP/UDP/IP, `nftables`/Netfilter hooks |
| `drivers/` | `base/`, `char/`, `block/`, `net/ethernet/`, `nvme/`, `virtio/` | Unified device model (`kobject`, `sysfs`) and hardware/paravirtualized drivers |
| `include/` | `include/linux/*.h`, `include/uapi/linux/*.h` | Internal kernel APIs vs frozen User-Space ABI headers exported to glibc |
| `block/` | `blk-mq.c`, `blk-core.c`, `mq-deadline.c`, `bfq-iosched.c` | Multi-queue block layer bridging VFS/page cache to NVMe/SCSI/virtio-blk drivers |
| `security/` | `security.c`, `selinux/`, `apparmor/`, `landlock/`, `keys/` | LSM hooks enforcing Mandatory Access Control (MAC) and kernel module signing |
| `ipc/` | `mqueue.c`, `shm.c`, `sem.c`, `msg.c`, `namespace.c` | POSIX message queues, SysV IPC, and IPC namespaces for containers |
| `scripts/` | `Kbuild`, `kconfig/`, `config`, `sign-file`, `checkpatch.pl` | Build machinery, `.config` CLI toggles, module signing, patch style checker |
| `tools/` | `perf/`, `bpf/bpftool/`, `testing/selftests/`, `objtool/` | First-party tracing, BPF introspection, and kernel regression test suites |

### Fast Source Navigation Tips

- **Online cross-reference**: [Bootlin Elixir](https://elixir.bootlin.com/linux/latest/source) lets you jump to any kernel struct or symbol across every release version.
- **Local indexing**: Run `make cscope` or `make tags` inside the kernel tree, or search directly with `git grep "struct task_struct {" include/`.

---

## 3. Step-by-Step Custom Linux Kernel Compilation

> **Safety Rule:** Always practice custom kernel compilation inside a dedicated VM (KVM/QEMU, VirtualBox, or cloud sandbox) with console access so you can select the stock kernel from GRUB if a configuration mistake prevents booting.

### Step 1: Install Build Prerequisites

```bash
# Ubuntu / Debian
sudo apt update && sudo apt install -y \
  build-essential libncurses-dev bison flex libssl-dev libelf-dev \
  bc dwarves zstd rsync git wget gnupg2

# RHEL / Rocky / Alma / Fedora
sudo dnf groupinstall -y "Development Tools"
sudo dnf install -y ncurses-devel bison flex elfutils-libelf-devel \
  openssl-devel bc dwarves zstd rsync perl
```

*(Note: `dwarves` provides `pahole`, required to generate **BTF** debug info when `CONFIG_DEBUG_INFO_BTF=y` is enabled for eBPF CO-RE.)*

### Step 2: Download and Cryptographically Verify Kernel Source

```bash
mkdir -p ~/kernel-build && cd ~/kernel-build

# Download LTS kernel tarball and detached PGP signature
KVER="6.12.10"
wget https://cdn.kernel.org/pub/linux/kernel/v6.x/linux-${KVER}.tar.xz
wget https://cdn.kernel.org/pub/linux/kernel/v6.x/linux-${KVER}.tar.sign

# Decompress and verify signature against Torvalds / Kroah-Hartman keys
unxz -k linux-${KVER}.tar.xz
gpg2 --locate-keys torvalds@kernel.org gregkh@kernel.org
gpg2 --verify linux-${KVER}.tar.sign linux-${KVER}.tar

# Extract source tree
tar -xf linux-${KVER}.tar
cd linux-${KVER}
```

### Step 3: Seed and Customize `.config`

Starting from your running distribution's proven configuration guarantees all storage (NVMe/virtio/LVM) and network drivers remain enabled:

```bash
# 1. Copy current running kernel configuration as baseline
cp -v /boot/config-$(uname -r) .config

# 2. Update old config for new kernel options (accept safe defaults)
make olddefconfig

# 3. Prevent Debian/Ubuntu distro certificate build errors & set custom suffix
scripts/config --disable SYSTEM_TRUSTED_KEYS
scripts/config --disable SYSTEM_REVOCATION_KEYS
scripts/config --set-str CONFIG_LOCALVERSION "-custom-lab"

# Optional (Huge speedup for VMs!): strip unused drivers, keeping ONLY currently loaded modules
# make localmodconfig

# 4. Interactive TUI customization (press '/' to search options)
make menuconfig
```

Inside `make menuconfig`, each option has three possible states:
- `[*]` (`=y`): Compiled **built-in** directly into `vmlinuz` (required for root storage drivers if not in initramfs).
- `[M]` (`=m`): Compiled as a **Loadable Kernel Module** (`.ko` installed under `/lib/modules/`).
- `[ ]` (`is not set`): Disabled and excluded from compilation.

### Step 4: Compile Kernel Image and Modules

Ensure you have at least **25–35 GB** of free disk space (for full distro `.config` with debug info) or **4–6 GB** if using `localmodconfig` + disabled debug symbols:

```bash
# Compile bzImage + all modules using all available CPU cores
time make -j$(nproc)

# Verify built kernel image and kernel release string
ls -lh arch/x86/boot/bzImage vmlinux
make kernelrelease
# Example output: 6.12.10-custom-lab
```

### Step 5: Install Modules, Kernel Image, Initramfs, and GRUB

```bash
# 1. Install .ko modules into /lib/modules/6.12.10-custom-lab/
#    INSTALL_MOD_STRIP=1 strips huge debug symbols from installed modules to save /boot & disk space
sudo make INSTALL_MOD_STRIP=1 modules_install

# 2. Copy bzImage -> /boot/vmlinuz-6.12.10-custom-lab, System.map, and .config
sudo make install

# 3. Generate initramfs and update GRUB bootloader menu
# --- On Ubuntu / Debian ---
sudo update-initramfs -c -k 6.12.10-custom-lab
sudo update-grub

# --- On RHEL / Rocky / Fedora ---
sudo dracut --force --kver 6.12.10-custom-lab
sudo grub2-mkconfig -o /boot/grub2/grub.cfg
```

---

## 4. Safe Testing and GRUB Rollback Strategy

Never blindly set an untested kernel as the permanent default on a remote machine! Use GRUB's **one-shot reboot** (`grub-reboot`) so that if the custom kernel panics, a hard power cycle automatically boots back into your known-good distribution kernel:

```bash
# 1. Inspect available GRUB menu entries
grep -E "menuentry |submenu " /boot/grub/grub.cfg

# 2. Ensure GRUB_DEFAULT=saved is configured in /etc/default/grub
#    Set your stable stock kernel as the permanent fallback:
sudo grub-set-default "Ubuntu"

# 3. Boot into the custom kernel ONCE for testing
sudo grub-reboot "Advanced options for Ubuntu>Ubuntu, with Linux 6.12.10-custom-lab"
sudo reboot

# 4. After boot, verify running custom kernel
uname -r
# Output: 6.12.10-custom-lab
```

### Manual GRUB Rollback & Clean Removal

If your custom kernel fails to boot on a VM console:
1. Hold **Shift** (BIOS) or tap **Esc** (UEFI) during POST to open the GRUB menu.
2. Select **Advanced options** -> choose your previous stock kernel -> boot normally.
3. Cleanly remove the broken custom kernel artifacts:

```bash
KREL="6.12.10-custom-lab"
sudo rm -rf /lib/modules/${KREL}
sudo rm -f /boot/vmlinuz-${KREL} /boot/initrd.img-${KREL} \
           /boot/System.map-${KREL} /boot/config-${KREL}
sudo update-grub   # or grub2-mkconfig on RHEL/Fedora
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - IPC and Linux Socket Programming in C](./03-IPC-and-Linux-Socket-Programming-in-C.md) | [Index](../../../README.md) | [05 - Kernel Module and Device Driver Development →](./05-Kernel-Module-and-Device-Driver-Development.md) |
