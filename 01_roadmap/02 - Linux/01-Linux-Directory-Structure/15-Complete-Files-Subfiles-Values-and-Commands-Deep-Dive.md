# 15 — Complete Linux Directory, Sub-Files, Sample Values & Commands Deep Dive

This guide walks from `/` (Root) through every critical Linux directory, its sub-files, exact sample outputs (`ls`, `cat`, `stat`), field-by-field value meanings, and why each file exists in production.

---

## 1. Root `/` — Top-Level Layout (`ls -la /`)

```bash
$ ls -la /
lrwxrwxrwx   1 root root     7 Apr 20 10:00 bin -> usr/bin
drwxr-xr-x   4 root root  4096 May 12 08:12 boot
drwxr-xr-x  20 root root  3900 May 12 08:12 dev
drwxr-xr-x 112 root root  4096 May 12 09:45 etc
drwxr-xr-x   3 root root  4096 Apr 20 10:05 home
lrwxrwxrwx   1 root root     7 Apr 20 10:00 lib -> usr/lib
lrwxrwxrwx   1 root root     8 Apr 20 10:00 lib64 -> usr/lib64
drwxr-xr-x   2 root root  4096 Apr 20 10:00 media
drwxr-xr-x   3 root root  4096 May 10 14:22 mnt
drwxr-xr-x   3 root root  4096 May 01 11:10 opt
dr-xr-xr-x 248 root root     0 May 12 08:12 proc
drwx------   5 root root  4096 May 12 09:00 root
drwxr-xr-x  32 root root  1020 May 12 09:50 run
lrwxrwxrwx   1 root root     8 Apr 20 10:00 sbin -> usr/sbin
drwxr-xr-x   2 root root  4096 Apr 20 10:00 srv
dr-xr-xr-x  13 root root     0 May 12 08:12 sys
drwxrwxrwt  12 root root  4096 May 12 09:55 tmp
drwxr-xr-x  14 root root  4096 Apr 20 10:00 usr
drwxr-xr-x  13 root root  4096 Apr 20 10:02 var
```
- Notice `/bin`, `/sbin`, `/lib`, `/lib64` on modern Ubuntu/RHEL are **symlinks** into `/usr/*` (the **UsrMerge** standard).
- Notice `/proc` and `/sys` show **size `0`** and permissions `dr-xr-xr-x` because they live purely in kernel RAM, not on disk!
- Notice `/tmp` has `drwxrwxrwt` (`t` = **Sticky Bit `1777`**): any user can create files, but only the file owner or `root` can delete their own file.

---

## 2. `/boot` — Kernel, Initramfs & Bootloader Files (`ls -lh /boot`)

```bash
$ ls -lh /boot
-rw-r--r-- 1 root root 276K config-6.8.0-45-generic
drwxr-xr-x 3 root root 4.0K efi
drwxr-xr-x 5 root root 4.0K grub
-rw-r--r-- 1 root root  68M initrd.img-6.8.0-45-generic   # (initramfs-*.img on RHEL)
-rw------- 1 root root 6.8M System.map-6.8.0-45-generic
-rw------- 1 root root  14M vmlinuz-6.8.0-45-generic
```

| Sub-File / Folder | Why It Is Used | What Values / Contents It Contains |
|---|---|---|
| **`vmlinuz-<version>`** | The actual compressed, bootable Linux kernel executable. | Binary machine code loaded into RAM by GRUB2. |
| **`initrd.img-*` / `initramfs-*.img`** | Temporary miniature root filesystem loaded into RAM at boot. | Contains essential storage/NVMe/LVM/LUKS drivers needed to mount the real `/` disk. |
| **`config-<version>`** | Exact kernel compile flags used to build this kernel. | `CONFIG_CGROUPS=y`, `CONFIG_OVERLAY_FS=m`, `CONFIG_SECCOMP=y` (inspect via `grep CONFIG_OVERLAY /boot/config-$(uname -r)`). |
| **`System.map-<version>`** | Kernel symbol address lookup table for debugging panics/oops. | Hex kernel addresses mapped to C function names (`ffffffff81000000 T _text`). |
| **`grub/grub.cfg`** | Boot menu & kernel command-line arguments (generated—do not hand-edit!). | `linux /boot/vmlinuz-... root=UUID=... ro quiet splash` (edited via `/etc/default/grub` + `update-grub` / `grub2-mkconfig`). |
| **`efi/EFI/`** | EFI System Partition (ESP, FAT32) mounted on UEFI servers. | `ubuntu/grubx64.efi`, `BOOT/BOOTX64.EFI`, `redhat/shimx64.efi`. |

---

## 3. `/etc` — All System & Service Configuration Files

### A. Identity & Privilege Files
1. **`/etc/passwd`** — Public user registry (`cat /etc/passwd`):
   ```text
   root:x:0:0:root:/root:/bin/bash
   www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin
   binil:x:1000:1000:Binil:/home/binil:/bin/bash
   ```
   - **7 Colon Fields:** `username : password_placeholder(x) : UID : Primary_GID : GECOS_comment : Home_Directory : Login_Shell`
   - Service accounts use `/usr/sbin/nologin` or `/bin/false` so they cannot open interactive SSH shells.

2. **`/etc/shadow`** — Encrypted password hashes (`sudo cat /etc/shadow`, permissions `0640` / `0000`):
   ```text
   binil:$y$j9T$SaltHere$HashHere:19850:0:99999:7:::
   ```
   - **Fields:** `username : $algo_id$salt$hash ($y$=yescrypt, $6$=SHA-512) : last_changed_days : min_age : max_age : warn_days : inactive : expire`. `!` or `*` means password login is locked!

3. **`/etc/group`** — Group definitions (`cat /etc/group`):
   ```text
   sudo:x:27:binil
   docker:x:998:binil
   ```
   - **4 Fields:** `group_name : password(x) : GID : comma_separated_members`

4. **`/etc/sudoers` & `/etc/sudoers.d/*`** — Root privilege rules (ALWAYS edit via `sudo visudo`):
   ```text
   %sudo   ALL=(ALL:ALL) ALL
   deploy  ALL=(ALL) NOPASSWD: /usr/bin/systemctl restart nginx
   ```

### B. Storage, Network & OS Identity Files
5. **`/etc/fstab`** — Persistent disk mounts read at boot:
   ```text
   UUID=8f1e2a4b-1234-4abc-9def-0123456789ab  /          ext4  errors=remount-ro     0  1
   UUID=9a2b3c4d-5678-4def-8abc-112233445566  /mnt/data  xfs   defaults,noatime,nofail 0  2
   /swapfile                                  none       swap  sw                    0  0
   ```
6. **`/etc/hosts`** — Local static IP-to-hostname map (overrides DNS if `files` precedes `dns` in `/etc/nsswitch.conf`):
   ```text
   127.0.0.1   localhost
   10.0.1.25   db-primary.internal db-primary
   ```
7. **`/etc/resolv.conf`** — DNS resolver nameservers & search domains:
   ```text
   nameserver 127.0.0.53
   options edns0 trust-ad
   search prod.internal
   ```
8. **`/etc/nsswitch.conf`** — Resolution order (`hosts: files dns` tells Linux to check `/etc/hosts` before DNS!).
9. **`/etc/os-release`** — Standard distro identifier (`ID=ubuntu`, `VERSION_ID="24.04"`, `PRETTY_NAME`).
10. **`/etc/sysctl.conf` & `/etc/sysctl.d/*.conf`** — Persistent kernel runtime tunables (`net.ipv4.ip_forward = 1`, `vm.swappiness = 10`, `fs.inotify.max_user_watches = 524288`). Apply with `sudo sysctl -p`.
11. **`/etc/ssh/sshd_config`** — SSH daemon settings (`Port 22`, `PermitRootLogin no`, `PasswordAuthentication no`, `PubkeyAuthentication yes`).
12. **`/etc/systemd/system/*.service`** — Custom `systemd` unit files (`[Unit]`, `[Service]`, `[Install]`).
13. **`/etc/docker/daemon.json`** — Docker daemon config (`log-driver`, `max-size`, `storage-driver: "overlay2"`, `live-restore: true`).

---

## 4. `/proc` — Live Kernel & Process Virtual Files (`cat /proc/...`)

Everything in `/proc` is generated dynamically from kernel RAM:

| File / Path | Command | Sample Values & What They Mean |
|---|---|---|
| **`/proc/cpuinfo`** | `cat /proc/cpuinfo` | `processor`, `model name`, `cpu MHz`, `cache size`, `flags` (`vmx`/`svm` = hardware virtualization enabled) |
| **`/proc/meminfo`** | `cat /proc/meminfo` | `MemTotal`, `MemFree`, `MemAvailable`, `Buffers`, `Cached`, `Dirty`, `Slab`, `SReclaimable`, `SwapTotal`, `HugePages_Total` |
| **`/proc/loadavg`** | `cat /proc/loadavg` | `1.42 1.18 0.95 2/341 18422` → 1m/5m/15m load avg, `running/total` kernel tasks, last created PID |
| **`/proc/uptime`** | `cat /proc/uptime` | `86420.15 682110.44` → total seconds system up, cumulative idle seconds across all cores |
| **`/proc/mounts`** | `cat /proc/mounts` | Live kernel mount table (identical format to `/etc/fstab`—shows *actual* runtime mount flags!) |
| **`/proc/<PID>/cmdline`** | `tr '\0' ' ' < /proc/1/cmdline` | Exact command + arguments that launched PID |
| **`/proc/<PID>/fd/`** | `ls -l /proc/<PID>/fd/` | Symlinks to every open file, pipe, and socket held by the process (shows `(deleted)` if unlinked!) |
| **`/proc/<PID>/limits`** | `cat /proc/<PID>/limits` | Soft & hard `ulimit` caps (`Max open files`, `Max stack size`, `Max processes`) |
| **`/proc/<PID>/wchan`** | `cat /proc/<PID>/wchan` | Exact kernel function where a `D`-state (uninterruptible sleep) process is blocked |
| **`/proc/<PID>/oom_score`** | `cat /proc/<PID>/oom_score` | OOM Killer score (`0–1000+`); tuned via `/proc/<PID>/oom_score_adj` |

---

## 5. `/sys`, `/dev`, `/var` & `/run` — Key Sub-Files at a Glance

- **`/sys/` (`sysfs`)**:
  - `/sys/fs/cgroup/` — Live cgroup v2 CPU/Memory/PID limits (`memory.current`, `memory.max`, `cpu.max`)
  - `/sys/block/nvme0n1/queue/scheduler` — Active disk I/O scheduler (`none`, `mq-deadline`, `bfq`, `kyber`)
  - `/sys/class/net/eth0/statistics/rx_dropped` — NIC packet drop counters
- **`/dev/` (`devtmpfs`)**:
  - `/dev/sda`, `/dev/nvme0n1` — Raw block storage disks
  - `/dev/null` (discards all writes), `/dev/zero` (infinite `0x00` bytes), `/dev/urandom` (CSPRNG entropy), `/dev/shm` (`tmpfs` shared memory)
- **`/var/` (Persistent Mutating State)**:
  - `/var/log/syslog` (Ubuntu) or `/var/log/messages` (RHEL), `/var/log/auth.log` or `/var/log/secure` (SSH/sudo audits), `/var/log/journal/` (`systemd` binary logs)
  - `/var/lib/docker/` (images, `overlay2/`, volumes), `/var/lib/kubelet/` (Pod volumes & kubelet state), `/var/lib/postgresql/`
  - `/var/spool/cron/crontabs/` (user cron schedules)
- **`/run/` (`tmpfs` Runtime State)**:
  - `/run/docker.sock` (Docker daemon UNIX socket), `/run/containerd/containerd.sock`, `/run/sshd.pid`, `/run/systemd/`
