<div align="center">

# 10. Services & System Management — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[🏠 Master Index](./README.md) | [⬅️ Prev: 09. Linux Package Management](./09_Linux_Package_Management.md) | [➡️ Next: 11. Linux Shell & Bash](./11_Linux_Shell_and_Bash.md)

</div>

---

<div align="justify">

## 📊 Topic Classification Overview

| Category | Core Concepts & Tools Covered |
|:---|:---|
| **Init Architecture & Daemons** | Services vs Daemons, `systemd` (PID 1, parallel startup, `cgroups`, Unix socket/D-Bus activation), legacy SysVinit & `service` wrapper |
| **Lifecycle & State Management** | `systemctl` (`start`, `stop`, `restart`, `reload`, `enable --now`, `disable`, `mask`, `status`), active vs boot-enablement states |
| **Unit Files & Overrides** | `[Unit]`, `[Service]`, `[Install]` sections, `/usr/lib/systemd/system` vs `/etc/systemd/system`, `systemctl edit`, `systemctl daemon-reload` |
| **Boot Targets & Runlevels** | SysVinit runlevels (0–6) mapped to `systemd` targets (`multi-user.target`, `graphical.target`, `rescue.target`, `emergency.target`), `get-default`/`set-default` |
| **Journal Logging & Power Control** | `systemd-journald` (`/run/log/journal` vs `/var/log/journal`), `journalctl` (`-u`, `-f`, `-p`, `-b`, `--since`), `shutdown`, `reboot`, `poweroff` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

**Q1. What is the difference between a daemon and a service in Linux?**  
A **daemon** is the actual background process running without an interactive terminal (often ending in `d`, such as `crond` or `rsyslogd`), whereas a **service** is the broader managed unit (`*.service`) wrapping that daemon with startup configurations, lifecycle policies, and `systemd` controls.

**Q2. What is `systemd` and why is it always assigned PID 1?**  
[`systemd`](https://www.freedesktop.org/software/systemd/man/latest/systemd.html) is the modern Linux system and service manager spawned directly by the kernel as the very first user-space process (**PID 1**), responsible for initializing the OS, managing background services via control groups (`cgroups`), and reaping orphaned zombie processes.

**Q3. What is the difference between `systemctl` and the legacy `service` command?**  
[`systemctl`](https://man7.org/linux/man-pages/man1/systemctl.1.html) is the native, full-featured interface for `systemd` units, targets, and dependencies, whereas `service` is a minimal backward-compatibility wrapper from legacy SysVinit that redirects basic `start`/`stop`/`status` calls to `systemctl`.

**Q4. What does `sudo systemctl enable --now <service>` do?**  
It performs two actions in a single command: creating the boot-time symbolic links so the service starts automatically on future system boots (`enable`) and starting the service immediately in the current session (`--now`).

**Q5. Why must you run `sudo systemctl daemon-reload` after editing a unit file?**  
`systemd` caches parsed unit configurations in memory for performance; `systemctl daemon-reload` instructs PID 1 to re-scan `/etc/systemd/system` and `/usr/lib/systemd/system` on disk without restarting running services.

**Q6. What is a `systemd` target and what did it replace?**  
A [target unit](https://www.freedesktop.org/software/systemd/man/latest/systemd.target.html) (`*.target`) is a synchronization group of units representing a specific system operational state (such as `multi-user.target` or `graphical.target`), replacing rigid numbered SysVinit runlevels (0–6).

**Q7. What is `systemd-journald` and how do you query its logs?**  
[`systemd-journald`](https://www.freedesktop.org/software/systemd/man/latest/systemd-journald.service.html) is a system daemon that collects structured, indexed binary logs from the kernel, early boot, and all service `stdout`/`stderr` streams, queried via the [`journalctl`](https://man7.org/linux/man-pages/man1/journalctl.1.html) utility.

**Q8. How do you safely schedule a graceful system shutdown or reboot?**  
Use [`shutdown -h +5 "System maintenance"`](https://man7.org/linux/man-pages/man8/shutdown.8.html) (halt/poweroff in 5 minutes) or `shutdown -r +5` (reboot), which broadcasts warning messages to logged-in users, blocks new logins, and cleanly stops services before powering down.

---

## 🟢 Part 2: Basic Interview Questions

### Q9. What is the difference between `systemctl restart` and `systemctl reload`?

**Answer:** `systemctl restart` completely terminates the running service process and spawns a brand-new PID, causing a brief interruption. `systemctl reload` keeps the existing PID running uninterrupted and sends a signal (typically `SIGHUP` or `ExecReload=`) instructing the daemon to re-read its configuration files on the fly.

- **Detailed Explanation:** Not every daemon supports live configuration reloading. If unsure in automation scripts, use `systemctl reload-or-restart <service>`, which reloads cleanly if supported and falls back to a full restart otherwise.
- **Interviewer Expectation:** Understanding PID continuity (`reload`) versus process termination (`restart`) and knowing `reload-or-restart`.
- **Common Mistake:** Running `systemctl reload` after editing a `.service` unit file instead of `systemctl daemon-reload` + `restart`.

```bash
sudo systemctl reload rsyslog              # Re-read /etc/rsyslog.conf without dropping PID
sudo systemctl reload-or-restart rsyslog   # Safe fallback if reload is unsupported
```

### Q10. What is the difference between starting/stopping a service and enabling/disabling it?

**Answer:** `start` and `stop` control only the **immediate runtime state** of a service in the current session and do not persist across a reboot. `enable` and `disable` control **boot-time persistence** by creating or removing `.wants/` symlinks in `/etc/systemd/system/`, without starting or stopping the currently running process unless `--now` is passed.

- **Detailed Explanation:** A service can be `active (running)` yet `disabled` (started manually, won't survive reboot), or `inactive (dead)` yet `enabled` (stopped manually, will start automatically on next boot).
- **Interviewer Expectation:** Clearly separating runtime state (`is-active`) from boot configuration (`is-enabled`).
- **Common Mistake:** Running `sudo systemctl enable cron` and assuming the service is now running without verifying `systemctl status cron`.

```bash
sudo systemctl enable --now atd            # Enable at boot AND start immediately
systemctl is-active atd && systemctl is-enabled atd
```

### Q11. Explain the common `systemd` runtime states: `active (running)`, `active (exited)`, `inactive (dead)`, and `failed`.

**Answer:** `active (running)` means one or more daemon processes are currently alive in the service's cgroup. `active (exited)` means a one-shot initialization task completed successfully (`exit 0`) and has no lingering process, `inactive (dead)` means the unit is cleanly stopped, and `failed` means the process crashed on a fatal signal or returned a non-zero exit code.

- **Detailed Explanation:** Seeing `active (exited)` on setup services (such as `systemd-remount-fs.service` or `apparmor.service`) is completely healthy because `Type=oneshot` with `RemainAfterExit=yes` marks completion without keeping a background daemon alive.
- **Interviewer Expectation:** Distinguishing healthy `active (exited)` one-shot units from crashed `failed` or stopped `inactive` daemons.
- **Common Mistake:** Trying to troubleshoot an `active (exited)` unit thinking the daemon died unexpectedly.

```bash
systemctl status cron                      # Ubuntu/Debian: inspect service state & cgroup PIDs
systemctl status crond                     # RHEL/Rocky: inspect service state & cgroup PIDs
```

### Q12. How do legacy SysVinit runlevels (0–6) map to modern `systemd` boot targets?

**Answer:** Legacy numbered SysVinit runlevels map directly to descriptive `systemd` target units: Runlevel `0` is `poweroff.target`, Runlevel `1` is `rescue.target` (single-user maintenance), Runlevels `2`/`3`/`4` map to `multi-user.target` (CLI server mode), Runlevel `5` is `graphical.target` (desktop GUI), and Runlevel `6` is `reboot.target`.

- **Detailed Explanation:** On RHEL/Rocky Linux, SysVinit differentiated Runlevel `2` (no remote shares) and Runlevel `3` (full multi-user CLI), whereas Debian/Ubuntu treated `2–5` identically; `systemd` standardizes server CLI boots across both families under `multi-user.target`.
- **Interviewer Expectation:** Accurate recall of runlevels `0`, `1`, `3`, `5`, and `6` and their exact `.target` counterparts.
- **Common Mistake:** Setting a server's default target to `reboot.target` (runlevel 6) or `poweroff.target` (runlevel 0), causing an endless boot loop.

```bash
ls -l /usr/lib/systemd/system/runlevel*.target    # View compatibility symlinks to targets
```

### Q13. How do you check and change the default boot target in Linux?

**Answer:** Check the current boot target with `systemctl get-default` and permanently change it for future boots using `sudo systemctl set-default <target>` (such as `multi-user.target` for headless servers). Behind the scenes, `set-default` updates the `/etc/systemd/system/default.target` symlink.

- **Detailed Explanation:** Changing the default target does not switch the currently running session immediately; to switch modes right now without rebooting, run `sudo systemctl isolate multi-user.target`.
- **Interviewer Expectation:** Knowing `get-default`, `set-default`, and the underlying `/etc/systemd/system/default.target` symlink.
- **Common Mistake:** Editing legacy `/etc/inittab` on modern Ubuntu or RHEL systems—`/etc/inittab` is no longer used by `systemd`.

```bash
systemctl get-default                             # Display current boot target
sudo systemctl set-default multi-user.target      # Boot into CLI mode by default
```

### Q14. How do core service unit names differ between Ubuntu/Debian and RHEL/Rocky Linux?

**Answer:** While `systemd` commands are identical everywhere, package maintainers name certain core units differently across families—for example, task scheduling is `cron.service` on Ubuntu/Debian versus `crond.service` on RHEL/Rocky, and Mandatory Access Control is `apparmor.service` on Ubuntu versus `auditd.service`/SELinux on RHEL.

- **Detailed Explanation:** Whenever unsure of the exact unit name on an unfamiliar distribution, use `systemctl list-unit-files --type=service` rather than guessing.
- **Interviewer Expectation:** Practical cross-distro awareness (`cron` vs `crond`) when administering mixed Linux fleets.
- **Common Mistake:** Assuming a service isn't installed on RHEL because `systemctl status cron` returns `Unit cron.service could not be found`.

```bash
systemctl list-unit-files --type=service | grep -i cron
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q15. What are the three main sections of a `systemd` `.service` unit file?

**Answer:** A standard [`systemd.service`](https://www.freedesktop.org/software/systemd/man/latest/systemd.service.html) file contains `[Unit]` (description, documentation, ordering `After=`/`Before=`, and dependencies `Requires=`/`Wants=`), `[Service]` (execution parameters like `Type=`, `User=`, `ExecStart=`, `ExecReload=`, and `Restart=`), and `[Install]` (`WantedBy=`, defining which target enables the unit at boot).

- **Detailed Explanation:** Note that `ExecStart=` requires absolute binary paths (e.g., `/usr/local/bin/worker`) and is not parsed by a shell directly—shell pipes (`|`) or redirections (`>`) will fail unless explicitly wrapped in `/bin/bash -c '...'`.
- **Interviewer Expectation:** Clear breakdown of `[Unit]`, `[Service]`, and `[Install]` roles plus the absolute-path requirement for `ExecStart=`.
- **Common Mistake:** Omitting the `[Install]` section (`WantedBy=multi-user.target`), which makes `systemctl enable` do nothing because static units lack installation targets.

```ini
# /etc/systemd/system/report-worker.service
[Unit]
Description=Local Report Queue Worker
After=local-fs.target

[Service]
Type=simple
User=svc_worker
ExecStart=/usr/local/bin/report-worker --daemon
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

### Q16. Where are `systemd` unit files stored, and what is their override precedence order?

**Answer:** Vendor-packaged default unit files live in `/usr/lib/systemd/system/` (symlinked as `/lib/systemd/system/` on merged-`/usr` Ubuntu/Debian), runtime-generated transient units live in `/run/systemd/system/`, and administrator custom units and overrides live in `/etc/systemd/system/`, which holds the **highest precedence**.

- **Detailed Explanation:** Never edit files inside `/usr/lib/systemd/system/` directly because a future `apt upgrade` or `dnf upgrade` will silently overwrite your changes! Always place custom units or drop-in overrides under `/etc/systemd/system/`.
- **Interviewer Expectation:** Knowing the exact 3-tier hierarchy (`/etc` > `/run` > `/usr/lib`) and why vendor files must remain untouched.
- **Common Mistake:** Modifying `/lib/systemd/system/*.service` directly and losing customizations during routine OS patching.

```bash
systemctl cat rsyslog.service    # View effective unit file + active override file paths
```

### Q17. What is the difference between a `disabled` service and a `masked` service?

**Answer:** A `disabled` service simply removes its boot-time target symlink, so it will not start automatically on boot—however, any administrator or dependent `Requires=`/`Wants=` service can still start it manually or indirectly. A **`masked`** service creates a symlink from `/etc/systemd/system/<unit>` to `/dev/null`, making it completely impossible to start manually or via dependencies until `unmask` is run.

- **Detailed Explanation:** Masking is used when two system daemons conflict directly (for example, masking `ctrl-alt-del.target` on production servers so an accidental keyboard chord at a physical console cannot reboot the machine).
- **Interviewer Expectation:** Understanding the `/dev/null` symlink mechanism and why `disable` alone does not prevent dependency activation.
- **Common Mistake:** Masking critical system units like `systemd-udev` or `dbus`, which breaks system boot.

```bash
sudo systemctl mask ctrl-alt-del.target       # Symlink unit to /dev/null (cannot be triggered)
sudo systemctl unmask ctrl-alt-del.target     # Restore normal ability to start unit
```

### Q18. How do you filter `systemd` logs effectively using `journalctl`?

**Answer:** [`journalctl`](https://man7.org/linux/man-pages/man1/journalctl.1.html) filters structured journal metadata cleanly: `-u <unit>` isolates a single service, `-f` follows live logs like `tail -f`, `-p err` filters for error-severity (`3`) and more severe (`crit`, `alert`, `emerg`), `-b -1` views the previous boot, and `--since` / `--until` narrows time windows.

- **Detailed Explanation:** Unlike `grep` on raw text files, `journalctl` queries indexed binary fields (`_SYSTEMD_UNIT`, `PRIORITY`, `_PID`), allowing combinations like `journalctl -u crond -p warning --since "1 hour ago"` instantaneously.
- **Interviewer Expectation:** Proficiency with `-u`, `-f`, `-p`, `-b`, and `--since` flags for rapid service diagnostics.
- **Common Mistake:** Running bare `journalctl` without flags on a long-running server, paging forward from months-old oldest entries instead of jumping to recent errors (`-xe` or `--since`).

```bash
sudo journalctl -u rsyslog -p err --since "today"   # Today's errors+ for rsyslog
sudo journalctl -b -1 -p crit                       # Critical errors from previous boot
sudo journalctl -u atd -f                           # Follow live service logs
```

### Q19. What is the difference between volatile (`/run/log/journal`) and persistent (`/var/log/journal`) journal storage?

**Answer:** Volatile journals reside in `/run/log/journal`, which is a RAM-backed `tmpfs` filesystem wiped clean on every reboot. Persistent journals reside on disk in `/var/log/journal`, preserving historical boot logs (`journalctl --list-boots` / `-b -1`) across reboots and crashes.

- **Detailed Explanation:** Controlled by `Storage=` in `/etc/systemd/journald.conf` (`auto`, `persistent`, or `volatile`). Under the default `Storage=auto`, `journald` writes persistently if `/var/log/journal` exists on disk, and falls back to volatile `/run/log/journal` otherwise (historically common on minimal RHEL installs, whereas modern Ubuntu creates `/var/log/journal` by default).
- **Interviewer Expectation:** Knowing `/run/log/journal` (`tmpfs`) vs `/var/log/journal` (disk) and `/etc/systemd/journald.conf`.
- **Common Mistake:** Forgetting disk retention limits (`SystemMaxUse=` or `journalctl --vacuum-time=7d`) when enabling persistent journals on small `/var` partitions.

```bash
sudo mkdir -p /var/log/journal && sudo systemd-tmpfiles --create --prefix /var/log/journal
sudo systemctl restart systemd-journald
journalctl --disk-usage                             # Check journal disk footprint
```

### Q20. What is the difference between `rescue.target` and `emergency.target` during system recovery?

**Answer:** **`rescue.target`** (equivalent to single-user Runlevel 1) mounts all local filesystems from `/etc/fstab`, starts basic early system services (`udev`, `journald`), and drops to a root password prompt. **`emergency.target`** is far more minimal: it mounts `/` **read-only**, skips `/etc/fstab` mounts and almost all services, and opens an emergency root shell.

- **Detailed Explanation:** Use `rescue.target` to reset lost user configurations or fix broken application services; use `emergency.target` when `/etc/fstab` itself is corrupted or local filesystems fail to mount during `rescue.target`.
- **Interviewer Expectation:** Knowing that `emergency.target` leaves `/` read-only (`mount -o remount,rw /` required before editing `/etc/fstab`).
- **Common Mistake:** Trying to edit `/etc/fstab` in `emergency.target` before remounting `/` read-write.

```bash
# Inside emergency.target shell: remount root read-write before fixing configs
mount -o remount,rw /
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q21. How does `systemd` achieve faster boots and stricter process tracking than legacy SysVinit?

**Answer:** Legacy SysVinit executed shell scripts sequentially one by one (`S01...`, `S02...`) and lost track of double-forking background daemons. `systemd` accelerates boot via **parallelized dependency graphs** and on-demand local Unix/D-Bus socket activation, while isolating every service inside a dedicated Linux kernel **control group (`cgroup`)** so no child process can escape tracking or termination.

- **Detailed Explanation:** When stopping a service, SysVinit relied on fragile `/run/*.pid` files that could go stale; `systemd` kills every process inside the unit's `system.slice/<service>` cgroup cleanly and reliably.
- **Interviewer Expectation:** Explaining parallel startup + local IPC socket activation + kernel `cgroups` process tracking (versus fragile PID files).
- **Common Mistake:** Claiming `systemd` is faster merely "because it is written in C rather than Bash".

```bash
systemd-cgls /system.slice                # View exact cgroup hierarchy and tracked child PIDs
```

### Q22. How do you customize a vendor-supplied unit file safely using drop-in overrides (`systemctl edit`)?

**Answer:** Run `sudo systemctl edit <service>`, which creates `/etc/systemd/system/<service>.d/override.conf` and automatically triggers `daemon-reload` upon saving. Only the changed directives (for example, `MemoryMax=512M` or `RestartSec=5`) go into `override.conf`, merging seamlessly atop the vendor base file in `/usr/lib/systemd/system/`.

- **Detailed Explanation:** Notice one subtle `systemd` quirk: when overriding multi-value directives like `ExecStart=`, you must first clear the vendor list with an empty `ExecStart=` line before specifying your replacement `ExecStart=/new/cmd`. Use `systemctl revert <service>` to undo all local overrides cleanly.
- **Interviewer Expectation:** Knowing drop-in directories (`*.service.d/override.conf`), the empty `ExecStart=` reset rule, and `systemctl edit` vs `edit --full`.
- **Common Mistake:** Copying the entire vendor `.service` file into `/etc/systemd/system/`, which blocks future security updates to the vendor base unit.

```bash
sudo systemctl edit rsyslog.service       # Opens drop-in /etc/systemd/system/rsyslog.service.d/override.conf
systemd-delta --type=extended             # Audit all overridden & extended systemd units
```

### Q23. What is the critical difference between `Requires=`/`Wants=` and `After=`/`Before=` in a `[Unit]` section?

**Answer:** `Wants=` and `Requires=` define **activation dependencies** (which other units should be pulled in when this unit starts), whereas `After=` and `Before=` define **execution ordering** (which starts first if both are starting). Crucially, in `systemd`, dependency and ordering are completely orthogonal!

- **Detailed Explanation:** Specifying `Requires=auditd.service` *without* `After=auditd.service` causes `systemd` to launch **both units simultaneously in parallel**! Furthermore, `Requires=` is strict (if the dependency fails, your unit stops), whereas `Wants=` is soft/recommended (your unit still starts even if the wanted unit fails).
- **Interviewer Expectation:** Highlighting that `Requires=`/`Wants=` alone launches units in parallel unless paired with `After=`.
- **Common Mistake:** Writing `Requires=local-db.service` without `After=local-db.service` and suffering startup race conditions.

```ini
[Unit]
Wants=rsyslog.service
After=rsyslog.service
```

### Q24. Compare `Type=simple`, `Type=forking`, and `Type=oneshot` in `[Service]` configurations.

**Answer:** `Type=simple` (default) expects the command in `ExecStart=` to stay in the foreground as the main daemon process. `Type=forking` is for traditional Unix daemons that fork a background child and exit the parent immediately, whereas `Type=oneshot` runs a short-lived script to completion before allowing `After=` dependent units to start.

- **Detailed Explanation:** Modern daemons should always prefer `Type=simple` (or `Type=notify`, where the daemon signals readiness via `sd_notify()`) rather than legacy daemonizing (`Type=forking`). Pairing `Restart=on-failure` with `RestartSec=5s` provides automatic self-healing against crashes without tight restart loops (`StartLimitBurst`).
- **Interviewer Expectation:** Matching `Type=` correctly to foreground vs backgrounding binaries so `systemd` doesn't mistakenly kill the child process.
- **Common Mistake:** Setting `Type=simple` on a binary passed a `-d` (daemonize/background) flag—when the parent exits `0`, `systemd` thinks the service stopped and kills its children!

```bash
systemctl show -p Type,Restart,RestartUSec crond.service   # Query active unit properties
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q25. Scenario: A custom background service (`data-archiver.service`) immediately enters the `failed` state on `systemctl start`. How do you find the exact root cause?

**Answer:** Run `systemctl status data-archiver.service` and `sudo journalctl -xeu data-archiver.service` to check the `Main PID` exit code (`status=203/EXEC`, `status=217/USER`, or `status=1/FAILURE`) and captured `stderr`. Then inspect the merged unit configuration via `systemctl cat data-archiver.service` and validate syntax with `systemd-analyze verify`.

- **Detailed Explanation:** Specific `systemd` exit codes pinpoint failures instantly: `203/EXEC` means a missing binary path, missing `chmod +x` bit, missing script shebang (`#!/usr/bin/env bash`), or SELinux denial on RHEL (`ausearch -m avc -ts recent`); `217/USER` means the `User=` account does not exist.
- **Interviewer Expectation:** Methodical triage reading `systemd` exit status codes (`203/EXEC`, `217/USER`) and `journalctl -xeu` output rather than guessing.
- **Common Mistake:** Re-running `systemctl restart` repeatedly until hitting `start-limit-hit` instead of reading `journalctl -xeu` first.

```bash
systemctl status data-archiver.service
sudo journalctl -xeu data-archiver.service
systemd-analyze verify /etc/systemd/system/data-archiver.service
```

### Q26. Scenario: You ran `sudo systemctl stop bluetooth` and `sudo systemctl disable bluetooth`, yet a day later `bluetooth.service` is running again without a reboot. Why did this happen, and how do you stop it permanently?

**Answer:** `systemctl disable` only removes the boot target `.wants` symlink—it does **not** block D-Bus activation, udev hardware plug events, local socket activation, or another service declaring `Wants=bluetooth.service`. To block all manual and automatic activation paths completely, run `sudo systemctl mask --now bluetooth.service`.

- **Detailed Explanation:** You can verify what triggered or requires a unit beforehand by running `systemctl list-dependencies --reverse bluetooth.service`. Masking points `/etc/systemd/system/bluetooth.service -> /dev/null`, guaranteeing nothing on the system can spawn it.
- **Interviewer Expectation:** Recognizing dynamic activation (D-Bus / udev / reverse dependencies) and applying `systemctl mask --now`.
- **Common Mistake:** Uninstalling shared system packages recklessly with `apt remove` (which might remove desktop meta-packages) when `systemctl mask` cleanly neutralizes the service.

```bash
systemctl list-dependencies --reverse bluetooth.service   # See which units pull it in
sudo systemctl mask --now bluetooth.service               # Stop & permanently block activation
```

### Q27. Scenario: After an unexpected crash and reboot, `journalctl -b -1` outputs `Specifying boot ID or boot offset has no effect, no persistent journal was found`. Why did this happen and how do you fix it?

**Answer:** `systemd-journald` was logging in volatile mode (`/run/log/journal` in `tmpfs` RAM), so all prior boot entries vanished on power loss. To retain historical boot logs on disk, either set `Storage=persistent` in `/etc/systemd/journald.conf` (or create `/var/log/journal` when `Storage=auto`) and restart `systemd-journald` (or run `journalctl --flush`).

- **Detailed Explanation:** Also configure `SystemMaxUse=500M` inside `/etc/systemd/journald.conf` (or drop-in `/etc/systemd/journald.conf.d/size.conf`) so persistent binary journals cannot fill `/var` on disk-constrained servers. Note that traditional text logs in `/var/log/syslog` or `/var/log/messages` may still contain clues from the lost crash if `rsyslog` was installed!
- **Interviewer Expectation:** Explaining volatile `tmpfs` loss, configuring persistent journal storage with size caps, and checking `/var/log/messages` or `/var/log/syslog` as a fallback for that specific past crash.
- **Common Mistake:** Giving up on investigating the crash before checking whether `rsyslog` saved text logs in `/var/log/`.

```bash
sudo mkdir -p /var/log/journal
sudo journalctl --flush                           # Flush volatile /run/log/journal to disk
journalctl --list-boots                           # Confirm boot history tracking is active
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q28. What is the difference between `systemctl set-default` and `systemctl isolate`?

**Answer:** `systemctl set-default <target>` updates the `/etc/systemd/system/default.target` symlink for **future reboots** without altering currently running services. `systemctl isolate <target>` transitions the **live running system immediately** by starting everything in the new target and stopping all services not part of it.

- **Detailed Explanation:** Only targets containing `AllowIsolate=yes` in their unit file (such as `multi-user.target`, `graphical.target`, and `rescue.target`) permit live isolation.
- **Interviewer Expectation:** Clear distinction between persistent boot configuration (`set-default`) and immediate live state transition (`isolate`).
- **Common Mistake:** Running `systemctl isolate rescue.target` remotely, which terminates multi-user background daemons and locks out non-console sessions.

```bash
sudo systemctl set-default multi-user.target      # Takes effect on next reboot
sudo systemctl isolate multi-user.target          # Switches live system immediately
```

### Q29. How do you diagnose slow Linux boot times using `systemd` tools?

**Answer:** Use [`systemd-analyze`](https://man7.org/linux/man-pages/man1/systemd-analyze.1.html) to view total boot time split across firmware, bootloader, kernel, `initrd`, and userspace. Then run `systemd-analyze blame` to list individual units sorted by initialization duration, and `systemd-analyze critical-chain` to trace the sequential dependency bottleneck path.

- **Detailed Explanation:** A unit taking 10 seconds in `blame` only delays system readiness if other critical units wait `After=` it—`critical-chain` highlights slow blocking units in red (`@time +delta`).
- **Interviewer Expectation:** Knowing `systemd-analyze`, `blame`, and `critical-chain` (understanding parallel vs blocking boot delays).
- **Common Mistake:** Disabling services listed at the top of `systemd-analyze blame` (such as background disk scrubs) that actually ran asynchronously without delaying login readiness.

```bash
systemd-analyze                                   # Overall kernel + initrd + userspace time
systemd-analyze blame | head -n 10                # Top 10 longest-running startup units
systemd-analyze critical-chain                    # Blocking dependency tree
```

### Q30. What is the difference between `halt`, `poweroff`, `reboot`, and `shutdown` on modern Linux?

**Answer:** On modern `systemd` distributions, `halt`, `poweroff`, `reboot`, and `shutdown` are all symlinks to `/bin/systemctl`! `poweroff` cleanly stops services, unmounts filesystems, and sends an ACPI power-off signal to hardware; `halt` stops the OS and CPU without cutting power; `reboot` restarts the machine; and `shutdown` adds timed scheduling (`+10`, `23:00`), wall broadcasts, and cancellation (`shutdown -c`).

- **Detailed Explanation:** During planned maintenance on shared multi-user servers, `sudo shutdown -r +10 "Kernel patching in 10 mins"` is best practice because `/run/nologin` prevents new user logins in the final 5 minutes before reboot.
- **Interviewer Expectation:** Knowing `halt` vs `poweroff` (ACPI power cut) and `shutdown`'s scheduling/cancellation (`shutdown -c`) advantages.
- **Common Mistake:** Using `reboot -f` (forced immediate kernel reboot bypassing `systemd`) during normal operations, risking dirty filesystems and unflushed disk buffers.

```bash
sudo shutdown -r +10 "Scheduled kernel reboot"    # Schedule reboot in 10 minutes
sudo shutdown -c                                  # Cancel a pending scheduled shutdown
```

### Q31. How do you list all failed services across an entire Linux server with a single command?

**Answer:** Run `systemctl --failed` (short for `systemctl list-units --state=failed`). It immediately summarizes every unit on the system that crashed or exited non-zero during boot or runtime, returning clean empty table output when the host is healthy.

- **Detailed Explanation:** If a transient or one-off failed unit has already been resolved and no longer needs attention, clear its historical failed badge from `systemctl --failed` using `sudo systemctl reset-failed <unit>`.
- **Interviewer Expectation:** Instant recall of `systemctl --failed` as the first health-check command upon logging into a degraded Linux host.
- **Common Mistake:** Piping `systemctl list-units` through complex `awk`/`grep` chains instead of using the built-in `--failed` flag.

```bash
systemctl --failed                                # List all units currently in failed state
sudo systemctl reset-failed                       # Clear stale failed markers once resolved
```

---

[🏠 Master Index](./README.md) | [⬅️ Prev: 09. Linux Package Management](./09_Linux_Package_Management.md) | [➡️ Next: 11. Linux Shell & Bash](./11_Linux_Shell_and_Bash.md)

</div>
