# Essential Linux Break-Fix: Services, Boot, Kernel & Time Sync Scenarios

> **Interview Focus:** `systemd` lifecycle debugging, SELinux & socket conflicts, GRUB/initramfs recovery, boot target management, and NTP/`chronyd` clock synchronization.

---

## 📌 Scenario 15: A `systemd` Service Fails to Start

### 🚨 The Production Scenario
After a configuration update or package upgrade, `sudo systemctl start nginx` (or a custom app service) exits immediately with `Job for nginx.service failed because the control process exited with error code`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
`systemctl start` failing immediately means the service's `ExecStartPre` or `ExecStart` binary exited non-zero (or was blocked by kernel MAC/SELinux before binding). The top four causes in production are:
1. **Invalid service configuration syntax** (broken directive in `/etc/nginx/nginx.conf` or `/etc/systemd/system/foo.service`).
2. **Port binding conflict (`EADDRINUSE`):** Another process is already listening on the configured TCP/UDP port (e.g., `apache2` holding `:80`).
3. **SELinux / AppArmor denial (`EACCES`):** On enforcing RHEL/Rocky hosts, binding to a non-standard port (e.g., `8081` without `semanage port`) or reading files with the wrong SELinux context (`httpd_sys_content_t`) fails even if Unix permissions (`chmod 755`) look correct.
4. **Missing paths/permissions:** Unreachable PID directory, non-executable binary, or wrong `User=` ownership.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Inspect the unit status and full untruncated error lines (`systemctl status -l nginx.service`).
- Step 2: Read the unit's full journal logs with explanations (`journalctl -xeu nginx.service`).
- Step 3: Run the daemon's native config syntax test (`nginx -t`, `sshd -t`, `httpd -t`) or `systemd-analyze verify` on the unit file.
- Step 4: Check for port conflicts (`ss -tlnp | grep :80`) to see if another daemon already owns the socket.
- Step 5: Check SELinux mode (`getenforce`) and recent AVC denials (`ausearch -m avc -ts recent` or `grep AVC /var/log/audit/audit.log`), fix permissions/ports (`restorecon` or `semanage port`), and restart.

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo systemctl status -l nginx.service
sudo journalctl -xeu nginx.service -n 50 --no-pager
sudo nginx -t
sudo ss -tlnp | grep -E ":80|:443"
getenforce
sudo ausearch -m avc -ts recent
sudo restorecon -Rv /etc/nginx /var/www/html
sudo systemctl start nginx.service
```

### 🔍 Command & Flag Breakdown
- `sudo systemctl status -l nginx.service`: `-l` (`--full`) prevents ellipsizing (`...`) of long error lines and displays exit codes (`status=1/FAILURE`) plus PID info.
- `sudo journalctl -xeu nginx.service -n 50 --no-pager`: `-x` adds catalog help text, `-e` jumps to the end of the journal, `-u nginx.service` filters to that unit, `-n 50` shows the last 50 lines, `--no-pager` prints directly without opening `less`.
- `sudo nginx -t`: `-t` tests the NGINX configuration syntax and included files without starting or reloading the daemon.
- `sudo ss -tlnp | grep -E ":80|:443"`: `-t` TCP sockets, `-l` listening sockets only, `-n` numeric ports/IPs (no DNS lookup), `-p` shows owning PID and process name.
- `getenforce`: prints current SELinux enforcement state (`Enforcing`, `Permissive`, or `Disabled`).
- `sudo ausearch -m avc -ts recent`: `-m avc` searches audit logs for SELinux Access Vector Cache denials, `-ts recent` limits to the last 10 minutes.
- `sudo restorecon -Rv /etc/nginx /var/www/html`: `-R` recursively restores default SELinux file security contexts, `-v` prints changed labels.
- `sudo systemctl start nginx.service`: starts the service after resolving the syntax, port, or SELinux fault.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a `systemd` service fails to start, I start with `systemctl status -l` and `journalctl -xeu <service>` to see the exact exit status and daemon error message rather than guessing. From there, I check the big three culprits: I validate the app's own config syntax (like `nginx -t`), check `ss -tlnp` to verify nothing else already bound its listening port, and run `getenforce` plus `ausearch -m avc -ts recent` to catch silent SELinux denials on custom ports or mislabeled directories. Once the root cause—syntax, port conflict, or SELinux label—is resolved, `systemctl start` brings it up cleanly."

---

## 📌 Scenario 16: A Service Works When Started Manually but Stops After Every Reboot

### 🚨 The Production Scenario
An engineer fixes an application issue, runs `sudo systemctl start myapp`, and verifies everything is healthy. Three days later, after routine monthly OS patching and reboot, the application is down again—even though nothing in the config changed.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
In `systemd`, **runtime state** (`active`/`inactive`) and **boot persistence** (`enabled`/`disabled`) are completely independent:
- `systemctl start` starts a unit in the current runtime only.
- `systemctl enable` creates a symlink inside the target's `.wants/` directory (typically `/etc/systemd/system/multi-user.target.wants/myapp.service` -> unit file) based on the `[Install] WantedBy=` stanza.
If the service was never `enable`d (or lacked an `[Install]` section, or is `masked` via symlink to `/dev/null`), `systemd` will never start it during boot. Alternatively, if the service *is* enabled but depends on networking/mounts not declared via `After=network-online.target` / `Wants=network-online.target`, it starts too early during boot and crashes immediately.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check whether the unit is enabled for boot (`systemctl is-enabled myapp.service`).
- Step 2: Inspect the unit file (`systemctl cat myapp.service`) to verify it contains a valid `[Install]` section (e.g., `WantedBy=multi-user.target`) and proper `After=` ordering.
- Step 3: Verify the actual `.wants` symlink exists in `/etc/systemd/system/multi-user.target.wants/` (or check `systemctl list-dependencies multi-user.target`).
- Step 4: Enable (and start if currently down) in one command (`sudo systemctl enable --now myapp.service`).
- Step 5: Confirm boot logs (`journalctl -b -u myapp.service`) after a test reboot or check `systemctl is-enabled` + `systemctl is-active`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
systemctl is-enabled myapp.service
systemctl is-active myapp.service
systemctl cat myapp.service
ls -l /etc/systemd/system/multi-user.target.wants/myapp.service
sudo systemctl enable --now myapp.service
systemctl list-dependencies multi-user.target | grep myapp
```

### 🔍 Command & Flag Breakdown
- `systemctl is-enabled myapp.service`: prints the boot enablement state (`enabled`, `disabled`, `static`, or `masked`) and exits 0 only if enabled.
- `systemctl is-active myapp.service`: prints the current runtime state (`active`, `inactive`, or `failed`).
- `systemctl cat myapp.service`: prints the full unit definition and drop-in overrides so you can confirm `[Install] WantedBy=multi-user.target` and `After=` dependencies exist.
- `ls -l /etc/systemd/system/multi-user.target.wants/myapp.service`: `-l` verifies the actual symlink created by `systemctl enable` inside the target `.wants` directory.
- `sudo systemctl enable --now myapp.service`: `enable` creates the boot-time target `.wants` symlink; `--now` simultaneously starts the unit if it isn't already running.
- `systemctl list-dependencies multi-user.target | grep myapp`: displays the dependency tree pulled in by `multi-user.target` and confirms `myapp.service` is wired into boot.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A service that runs fine when started manually but stays down after a reboot almost always means it was `start`ed without being `enable`d—because `systemd` separates runtime activation from boot persistence. I check `systemctl is-enabled myapp.service`, inspect `systemctl cat myapp.service` to make sure it has an `[Install] WantedBy=multi-user.target` section, and verify the symlink in `/etc/systemd/system/multi-user.target.wants/`. Running `sudo systemctl enable --now myapp.service` fixes boot persistence cleanly. If it *was* already enabled, I check `journalctl -b -u myapp.service` for a boot-ordering race like missing `After=network-online.target`."

---

## 📌 Scenario 17: A Server Will Not Boot After a Kernel Update

### 🚨 The Production Scenario
Following a `dnf upgrade` that installed a new Linux kernel, the server is rebooted—and never rejoins the network. On the hypervisor/cloud serial console, boot hangs with a kernel panic (`VFS: Unable to mount root fs`), a missing driver/initramfs error, or drops to `dracut` emergency shell.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Linux distributions keep multiple kernels installed (default `installonly_limit=3` on RHEL/Fedora) precisely so bad kernel updates are recoverable. A post-upgrade boot failure usually stems from:
1. A corrupted or incomplete `initramfs` (e.g., `/boot` ran out of space mid-`dracut`, leaving out NVMe/LVM/filesystem drivers needed to mount `/`).
2. An out-of-tree kernel module (storage/NIC driver or DKMS module) failing to compile for the new kernel ABI.
3. Incompatible kernel boot parameters added to `/etc/default/grub` / BLS entries.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Connect to the hypervisor/cloud serial console and reboot; at the GRUB menu, press the arrow keys to interrupt the timeout and select the **previous working kernel** entry to restore production service immediately.
- Step 2: Once booted into the working kernel, inspect failed previous-boot logs (`journalctl -b -1`) if the root filesystem had mounted, and verify `/boot` free space (`df -h /boot`).
- Step 3: List all installed GRUB kernel entries (`grubby --info=ALL` or `awk -F\' '/menuentry / {print $2}' /boot/grub2/grub.cfg`).
- Step 4: Pin the known-good previous kernel as the default boot target (`grubby --set-default=/boot/vmlinuz-<working-version>`) so accidental reboots stay safe.
- Step 5: Diagnose/regenerate the broken kernel's initramfs (`dracut --force --kver <broken-version>`) or remove the broken kernel package (`dnf remove kernel-core-<broken-version>`).

### 💻 Exact Diagnostic & Remediation Commands
```bash
uname -r
df -h /boot
sudo journalctl -b -1 -p err --no-pager
sudo grubby --info=ALL
sudo grubby --default-kernel
sudo grubby --set-default=/boot/vmlinuz-5.14.0-427.18.1.el9_4.x86_64
sudo dracut --force --kver 5.14.0-427.24.1.el9_4.x86_64
```

### 🔍 Command & Flag Breakdown
- `uname -r`: `-r` prints the currently running kernel release version so you can confirm the host booted from the fallback kernel.
- `df -h /boot`: `-h` prints human-readable disk usage for `/boot` to detect whether a full `/boot` partition truncated the new `initramfs`.
- `sudo journalctl -b -1 -p err --no-pager`: `-b -1` reads logs from the previous (failed) boot if root mounted far enough to flush logs, `-p err` filters for error severity and above, `--no-pager` prints directly.
- `sudo grubby --info=ALL`: `--info=ALL` lists every kernel boot entry, index, `vmlinuz` path, `initrd` path, and kernel command-line arguments in BLS/GRUB.
- `sudo grubby --default-kernel`: prints the path of the kernel currently configured to boot by default.
- `sudo grubby --set-default=/boot/vmlinuz-5.14.0-427.18.1.el9_4.x86_64`: `--set-default=` pins the verified working kernel as the persistent GRUB default so unattended reboots remain safe.
- `sudo dracut --force --kver 5.14.0-427.24.1.el9_4.x86_64`: `--force` overwrites an existing/broken initramfs image, `--kver` specifies the target kernel version to rebuild initramfs for (once `/boot` space or drivers are fixed).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "If a server fails to boot after a kernel update, my priority is restoring service fast: I open the hypervisor or cloud serial console, interrupt GRUB, and boot the previous known-good kernel. Once the host is back up and confirmed with `uname -r`, I check `df -h /boot`—because a full `/boot` partition truncating the `initramfs` is a super common culprit—and check `journalctl -b -1` if root mounted. Next, I list entries with `grubby --info=ALL` and pin the working kernel as default using `grubby --set-default=/boot/vmlinuz-...` so another reboot won't break it again, before either rebuilding the bad initramfs with `dracut --force` or removing the faulty kernel."

---

## 📌 Scenario 18: You Lost the `root` Password on a Linux Server — How Do You Recover It?

### 🚨 The Production Scenario
You inherit an isolated RHEL/Rocky/Alma VM (no working SSH key, no valid `sudo` user, or broken PAM/auth) and need to recover the local `root` password via hypervisor/cloud console access.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
On RHEL-family systems using GRUB2 + `dracut` + SELinux, passing `rd.break` on the kernel command line instructs `dracut` (initramfs) to halt boot right before switching root (`switch_root`) from initramfs into the real OS (`/sysroot`), dropping you into an emergency initramfs shell:
- At this stage, the real root filesystem is mounted **read-only** at `/sysroot`, and **SELinux policy is not loaded yet**.
- If you modify `/etc/shadow` via `passwd root` inside `chroot /sysroot` while SELinux is inactive, `/etc/shadow` loses its `shadow_t` SELinux label (`unlabeled_t` or `etc_t`). On the next enforcing boot, `sshd` and `login` will fail to read `/etc/shadow`—locking everyone out unless you create `/.autorelabel` so SELinux relabels the filesystem on boot. (Note: if `rd.break` isn't available or on Debian/Ubuntu, `init=/bin/bash` with `mount -o remount,rw /` works equivalently.)

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Reboot the VM from the console, interrupt the GRUB2 menu by pressing `e` on the target kernel entry.
- Step 2: Locate the `linux` (or `linuxefi`) line, append `rd.break` at the end (and remove `rhgb quiet` if desired for visibility), then press `Ctrl+X` to boot.
- Step 3: At the `switch_root:/#` prompt, remount `/sysroot` read-write (`mount -o remount,rw /sysroot`) and `chroot /sysroot`.
- Step 4: Reset the password with `passwd root`, then create `/.autorelabel` (`touch /.autorelabel`) so SELinux restores `/etc/shadow`'s context on reboot.
- Step 5: Exit the `chroot` (`exit`), then exit the initramfs shell (`exit`)—never run `reboot` from inside `chroot`—and wait for SELinux relabeling and normal boot to finish.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. In GRUB2 edit mode ('e'), append 'rd.break' to the 'linux' kernel line and press Ctrl+X
# 2. At the initramfs switch_root:/# prompt:
mount -o remount,rw /sysroot
chroot /sysroot
passwd root
touch /.autorelabel
exit
exit
```

### 🔍 Command & Flag Breakdown
- `rd.break` *(GRUB kernel arg)*: tells `dracut` to drop into an emergency root shell inside initramfs right before `switch_root` mounts the real OS as `/`.
- `mount -o remount,rw /sysroot`: `-o remount,rw` remounts the real root filesystem at `/sysroot` from read-only (`ro`) to read-write (`rw`) so `/etc/shadow` can be updated.
- `chroot /sysroot`: changes the active root directory `/` for the current shell to `/sysroot`, making `/sysroot/etc/shadow` and `/sysroot/usr/bin/passwd` behave as the native OS.
- `passwd root`: prompts for and updates the hashed `root` password in `/etc/shadow`.
- `touch /.autorelabel`: creates an empty `.autorelabel` marker file at the real root `/` so `systemd`/SELinux triggers a full context relabel on the next boot, fixing `/etc/shadow`'s `shadow_t` context.
- `exit` *(first)*: exits the `chroot /sysroot` subshell back to `switch_root:/#`.
- `exit` *(second)*: exits the initramfs debug shell so `dracut` resumes normal boot and mounts/relabels the system cleanly.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "With console access on a RHEL-based server, I reboot, press `e` in GRUB2, append `rd.break` to the `linux` kernel line, and boot with `Ctrl+X`. That pauses initramfs just before `switch_root` with the OS mounted read-only at `/sysroot`. I run `mount -o remount,rw /sysroot`, `chroot /sysroot`, and set the new password with `passwd root`. The critical step people forget is `touch /.autorelabel`—because SELinux isn't loaded inside `rd.break`, modifying `/etc/shadow` strips its `shadow_t` label, which would break logins on an enforcing reboot. Finally, I type `exit` twice to let the boot and SELinux relabel proceed cleanly."

---

## 📌 Scenario 19: Server Boots to Graphical Target Instead of CLI (`multi-user.target`) & Logs Vanish After Reboot

### 🚨 The Production Scenario
A minimal production server boots into a heavy GUI desktop (`graphical.target`), wasting RAM and CPU—and worse, when the team investigates a crash after a reboot, `journalctl` only shows logs from the *current* boot (`--list-boots` shows only 1 boot), wiping out all historical crash logs.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
1. **Wrong Boot Target:** `systemd` determines boot runlevel via `/etc/systemd/system/default.target`. If desktop packages were installed or someone set `graphical.target`, `systemd` launches a display manager (GDM/X11/Wayland) on every boot instead of the headless server target (`multi-user.target`).
2. **Volatile `journald` Storage:** By default on several Linux distributions, `/etc/systemd/journald.conf` uses `Storage=auto`, which writes journals to `/var/log/journal` *only if that directory already exists*—otherwise it falls back to `/run/log/journal` (a `tmpfs` in RAM!). Anything in `/run/log/journal` is **permanently lost on every reboot**. Setting `Storage=persistent` (or creating `/var/log/journal` and restarting `systemd-journald`) forces persistent on-disk binary journals across reboots.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check the current default boot target (`systemctl get-default`) and boot history (`journalctl --list-boots`).
- Step 2: Switch the persistent default boot target to CLI (`sudo systemctl set-default multi-user.target`) and immediately transition the live system without rebooting (`sudo systemctl isolate multi-user.target`).
- Step 3: Inspect `/etc/systemd/journald.conf` for `Storage=` and verify whether `/var/log/journal` exists.
- Step 4: Set `Storage=persistent` in `/etc/systemd/journald.conf` (and configure `SystemMaxUse=` so journals don't fill `/var`), then restart `systemd-journald` (`systemctl restart systemd-journald`).
- Step 5: Verify `/var/log/journal` is populated (`ls -la /var/log/journal`) and confirm historical persistence across a controlled reboot (`journalctl --list-boots`).

### 💻 Exact Diagnostic & Remediation Commands
```bash
systemctl get-default
sudo systemctl set-default multi-user.target
sudo systemctl isolate multi-user.target
journalctl --list-boots
grep -E "^#?Storage=" /etc/systemd/journald.conf
sudo sed -i 's/^#\?Storage=.*/Storage=persistent/' /etc/systemd/journald.conf
sudo systemctl restart systemd-journald
ls -la /var/log/journal
```

### 🔍 Command & Flag Breakdown
- `systemctl get-default`: prints the currently configured default boot target (`graphical.target` vs `multi-user.target`).
- `sudo systemctl set-default multi-user.target`: updates `/etc/systemd/system/default.target` symlink to `multi-user.target` for all future boots.
- `sudo systemctl isolate multi-user.target`: stops units not required by `multi-user.target` (such as GUI/display manager) and transitions the live host immediately without rebooting.
- `journalctl --list-boots`: lists all recorded boot IDs and timestamps; seeing only `0` after a reboot proves logs were stored in volatile `/run/log/journal`.
- `grep -E "^#?Storage=" /etc/systemd/journald.conf`: `-E` matches commented or uncommented `Storage=` directives in `journald.conf`.
- `sudo sed -i 's/^#\?Storage=.*/Storage=persistent/' /etc/systemd/journald.conf`: `-i` edits `journald.conf` in-place to set `Storage=persistent` so `journald` creates and writes to `/var/log/journal` on disk.
- `sudo systemctl restart systemd-journald`: restarts `systemd-journald`, automatically flushing `/run/log/journal` data into `/var/log/journal` on disk.
- `ls -la /var/log/journal`: `-l` long listing, `-a` all entries; confirms the persistent machine-ID journal directory now exists on disk.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "First, I check `systemctl get-default`—if it's `graphical.target`, I switch it persistently with `sudo systemctl set-default multi-user.target` and drop the live GUI immediately via `sudo systemctl isolate multi-user.target`. Second, logs vanishing across reboots happens because `journald`'s default `Storage=auto` writes to volatile RAM in `/run/log/journal` whenever `/var/log/journal` doesn't exist—which I confirm using `journalctl --list-boots`. Setting `Storage=persistent` in `/etc/systemd/journald.conf` and restarting `systemd-journald` creates `/var/log/journal` on disk and flushes active logs there so crash evidence survives future reboots."

---

## 📌 Scenario 20: Server Clock Is Several Minutes Wrong Breaking Auth

### 🚨 The Production Scenario
Users and microservices on a Linux node begin failing Kerberos/LDAP logins, TLS certificate validation, AWS/GCP signed API requests (`RequestTimeTooSkewed`), and distributed JWT verification. Checking `date` reveals the host clock is drifting 7 minutes behind UTC.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Modern authentication protocols (Kerberos 5-minute ticket skew window, SAML/JWT `nbf`/`exp`, cloud SigV4 signatures, TOTP MFA) strictly reject clocks skewed by more than a few minutes.
On modern Linux (`chrony` replacing legacy `ntpd`):
- If `chronyd` is stopped, masked, or blocked from reaching upstream NTP peers over **UDP port `123`** (firewalld, cloud Security Group/NACL egress, or dead internal NTP server), the hardware RTC drifts unchecked.
- Even when `chronyd` reconnects, by default `chronyd` **slews** (gradually speeds up/slows down) the clock cleanly—Wait: `makestep 1.0 3` in `/etc/chrony.conf` only **steps** large offsets during the first 3 clock updates at boot. Once booted, a 7-minute skew takes hours or days to slew slowly unless manually stepped with `chronyc makestep`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Inspect system time, NTP enabled status, and sync status (`timedatectl`).
- Step 2: Check whether `chronyd` is running (`systemctl status chronyd`) and inspect upstream NTP peers/reachability (`chronyc sources -v` and `chronyc tracking`).
- Step 3: Verify configured servers/pools in `/etc/chrony.conf` and confirm outbound **UDP 123** traffic isn't blocked by host firewall (`firewall-cmd`) or cloud Security Groups / NACLs.
- Step 4: Ensure NTP sync is enabled (`timedatectl set-ntp true`), restart `chronyd` if needed, and force an immediate clock jump (`chronyc makestep`)—bearing in mind large backward jumps can affect sensitive databases, so confirm safe maintenance impact.
- Step 5: Verify `System clock synchronized: yes` in `timedatectl` and `*` (current synced source) in `chronyc sources -v`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
timedatectl
sudo systemctl status chronyd
chronyc sources -v
chronyc tracking
grep -E "^(server|pool|makestep)" /etc/chrony.conf
sudo timedatectl set-ntp true
sudo chronyc makestep
```

### 🔍 Command & Flag Breakdown
- `timedatectl`: displays local time, UTC time, RTC time, timezone, `NTP service`, and `System clock synchronized` status.
- `sudo systemctl status chronyd`: verifies the `chronyd` NTP daemon is active and running without config errors.
- `chronyc sources -v`: lists configured NTP servers/pools with `-v` verbose column legend (`^*` = synced source, `^?` = unreachable, `Reach` `377` = last 8 polls succeeded, `0` = UDP 123 blocked/unreachable).
- `chronyc tracking`: shows current clock stratum, reference ID, system time offset, frequency skew, and leap status.
- `grep -E "^(server|pool|makestep)" /etc/chrony.conf`: inspects configured NTP upstream servers/pools and `makestep` policy in `/etc/chrony.conf`.
- `sudo timedatectl set-ntp true`: enables and starts the system's NTP synchronization service (`chronyd`).
- `sudo chronyc makestep`: forces `chronyd` to immediately step the system clock to match NTP time instead of waiting hours to slew a multi-minute drift.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When clock skew breaks Kerberos, JWTs, or cloud API signatures, I start with `timedatectl` to check `System clock synchronized` and `NTP service`, then run `chronyc sources -v` and `chronyc tracking`. If `Reach` is `0` or sources show `^?`, either `chronyd` isn't running, `/etc/chrony.conf` points to dead servers, or UDP port 123 is blocked by a firewall or cloud Security Group. Once connectivity to valid NTP peers is restored and `timedatectl set-ntp true` is active, a multi-minute skew won't correct instantly because `chronyd` slews slowly after boot—so I run `sudo chronyc makestep` to snap the clock back in sync immediately."
