<div align="center">

# 🐧 Complete Linux Interview Questions & Answers

**A Structured, Readable & Classified Linux Interview Preparation System (Beginner to Advanced)**

[![Scope: Pure Linux](https://img.shields.io/badge/Scope-100%25_Pure_Linux-FCC624?style=for-the-badge&logo=linux&logoColor=black)](./README.md)
[![Distros: Ubuntu & RHEL](https://img.shields.io/badge/Distros-Ubuntu%2FDebian_%26_RHEL-E95420?style=for-the-badge&logo=ubuntu&logoColor=white)](./18_Quick_Revision_and_Common_Mistakes.md)
[![Modules: 18 Guides](https://img.shields.io/badge/Modules-18_Classified_Guides-0077B6?style=for-the-badge)](./README.md)

</div>

---

<div align="justify">

## 🎯 1. Overview & Objective

Welcome to the **Complete Linux Interview Preparation System** — a cleanly organized, interview-ready knowledge base built specifically for **Junior Linux Administrators, Linux System Administrators, Systems Engineers, and DevOps Engineer** technical interviews.

Every guide in this folder is formatted to be **aligned, justified, clearly classified, and concise**—giving you crisp spoken answers, clear explanations, Ubuntu/Debian vs. RHEL comparisons, essential commands, and common interview pitfalls without bloated walls of text.

> **Strict Linux-Only Scope:** This system focuses **100% exclusively on Linux concepts, Linux administration, Linux commands, and real-world Linux troubleshooting scenarios**. External topics (networking protocols, Docker, Kubernetes, Terraform, Ansible, CI/CD, cloud platforms, and hands-on lab assignments) are intentionally excluded to keep your Linux interview preparation focused.

---

## 💡 2. Sample Quick-Read Interview Questions

Below is a preview of the concise, readable style used throughout this system:

- **What does `pwd` do?**  
  The **[pwd (Print Working Directory)](https://man7.org/linux/man-pages/man1/pwd.1.html)** command displays the full absolute path of your current working directory starting from root (`/`).

- **What is an inode?**  
  An **[inode (Index Node)](https://man7.org/linux/man-pages/man7/inode.7.html)** is a filesystem data structure that stores metadata about a file—including permissions, owner (`UID`/`GID`), file size, timestamps, and disk block locations. **It does not store the file name.**

- **What is a Zombie Process?**  
  A **[Zombie Process](https://man7.org/linux/man-pages/man2/wait.2.html)** (`Z` state / `<defunct>`) is a terminated process that has released its memory and CPU, but still holds an entry in the kernel process table because its parent process has not yet collected its exit status via `wait()`.

- **What is the use of `sudo apt update` and why is it used?**  
  The **[`sudo apt update`](https://manpages.ubuntu.com/manpages/noble/man8/apt.8.html)** command refreshes local package metadata lists from configured Ubuntu/Debian repositories (`/etc/apt/sources.list`). It does not upgrade installed software itself; it ensures `apt install` and `apt upgrade` know the latest available package versions and dependencies.

---

## 📂 3. Complete 18-Module Classified Directory

Each category file contains **6 structured parts**: *(1) Quick Revision Simple Q&As, (2) Basic Questions, (3) Intermediate Questions, (4) Advanced Questions, (5) Category Scenarios, and (6) Frequently Asked Questions (FAQs)*.

| # | Interview Guide | Core Classified Subtopics Covered | Level |
|:---:|:---|:---|:---:|
| **01** | **[Linux Fundamentals](./01_Linux_Fundamentals.md)** | What is Linux, Architecture, Distros, Kernel, GNU/Linux, Open Source, Linux vs Windows, Boot Process, BIOS/UEFI, GRUB2, `systemd` | Basic → Adv |
| **02** | **[Linux File System](./02_Linux_File_System.md)** | FHS Directory Tree (`/`, `/home`, `/root`, `/etc`, `/var`, `/tmp`, `/usr`, `/bin`, `/sbin`, `/boot`, `/dev`, `/proc`, `/sys`), Paths, File Types, Inodes, Hard vs Soft Links, Mounts | Basic → Adv |
| **03** | **[Linux Commands](./03_Linux_Commands.md)** | Navigation (`ls`, `cd`, `pwd`), File Ops (`cp`, `mv`, `rm`, `ln`), Viewers (`cat`, `less`, `tail`), Filters (`grep`, `find`, `awk`, `sed`, `cut`, `sort`, `uniq`), Archives (`tar`, `gzip`, `zip`), `xargs`, `sudo`/`su` | Basic → Adv |
| **04** | **[User & Group Management](./04_User_and_Group_Management.md)** | Root, Regular & System Users, UID/GID, Primary vs Secondary Groups, `/etc/passwd`, `/etc/shadow`, `/etc/group`, `/etc/gshadow`, `chage`, Password Policies, `sudoers`, `useradd`/`usermod` | Basic → Adv |
| **05** | **[Linux File Permissions](./05_Linux_File_Permissions.md)** | `rwx` on Files vs Directories, Symbolic & Octal Modes, `chmod`, `chown`, `chgrp`, `umask`, SUID (`4000`), SGID (`2000`), Sticky Bit (`1000`), POSIX ACLs (`setfacl`/`getfacl`), Troubleshooting | Basic → Adv |
| **06** | **[Linux Process Management](./06_Linux_Process_Management.md)** | Process Lifecycle, Parent/Child (`PID`/`PPID`), Foreground/Background, Daemons, Zombie vs Orphan Processes, States (`R`,`S`,`D`,`T`,`Z`), `nice`/`renice`, Signals, `kill`, `ps`, `top`, `htop`, `nohup` | Basic → Adv |
| **07** | **[Memory & CPU Management](./07_Memory_and_CPU_Management.md)** | Physical RAM vs Swap, Virtual Memory, Page Cache & Buffers, CPU Utilization (`us`, `sy`, `wa`, `st`), Load Average, Context Switching, OOM Killer, `free`, `vmstat`, `uptime`, `top` | Basic → Adv |
| **08** | **[Disk & Storage Management](./08_Disk_and_Storage_Management.md)** | Partitions, MBR vs GPT, LVM (`PV`, `VG`, `LV`), Filesystems (`ext4`, `XFS`, `Btrfs`), Swap, `mount`/`umount`, `/etc/fstab`, Disk & Inode Usage (`df`, `du`), Quotas, RAID (`0,1,5,6,10`), `fsck`, `lsblk`, `blkid` | Basic → Adv |
| **09** | **[Linux Package Management](./09_Linux_Package_Management.md)** | RPM vs DEB, `apt` (`update` vs `upgrade`), `dnf` & `yum`, `dpkg` & `rpm`, Repositories (`sources.list` vs `yum.repos.d`), Dependencies, Install/Remove/Purge, Verification | Basic → Adv |
| **10** | **[Services & System Management](./10_Services_and_System_Management.md)** | Services vs Daemons, `systemd`, `systemctl`, `service`, Unit Files, Service States (`active`, `failed`, `masked`), Start/Stop/Reload/Restart, Boot Targets vs Runlevels, `journalctl`, Shutdown/Reboot | Basic → Adv |
| **11** | **[Linux Shell & Bash](./11_Linux_Shell_and_Bash.md)** | Shell Types, Bash, Environment vs Local Variables, `$PATH`, Profiles (`.bashrc`, `.bash_profile`, `/etc/profile`), `$(...)`, Pipes & Redirection (`0,1,2`), Exit Status `$?`, Quoting, Scripting Basics | Basic → Adv |
| **12** | **[Logs & Troubleshooting](./12_Logs_and_Troubleshooting.md)** | System, Auth, Kernel & Boot Logs (`/var/log/syslog` vs `messages`, `auth.log` vs `secure`), `journalctl`, `dmesg`, `logrotate`, Triage for Disk Full, Read-Only FS, Boot Failures & High CPU/RAM | Basic → Adv |
| **13** | **[Scheduling & Automation](./13_Scheduling_and_Automation.md)** | `cron` & `crontab`, `at` One-Time Jobs, `systemd` Timers (`.timer` + `.service`), Cron 5-Field Syntax, Cron Minimal Environment Pitfalls, Job Execution & Logging | Basic → Adv |
| **14** | **[Linux Security](./14_Linux_Security.md)** | Root Privileges & `sudo`, File Permissions, SSH Security Theory, Password Policies, PAM, SELinux (`Enforcing`/`Permissive`, `restorecon`), AppArmor, Host Firewall Theory, `auditd`, Hardening | Basic → Adv |
| **15** | **[Linux Kernel & Architecture](./15_Linux_Kernel_and_Architecture.md)** | Monolithic Kernel, Kernel vs User Space, System Calls, Kernel Compilation Theory, Loadable Modules (`lsmod`, `modprobe`, `insmod`, `rmmod`), `/proc` & `sysctl`, `/sys`, `initramfs`, Kernel Panic | Basic → Adv |
| **16** | **[Scenario-Based Interview Questions](./16_Scenario_Based_Interview_Questions.md)** | **20 Production Troubleshooting Scenarios:** Slow Server, 100% Disk, Inode Exhaustion, Deleted Open Files, Zombie Process, Emergency Mode, Read-Only FS, Locked User, Cron Failure & More | Real-World |
| **17** | **[Important Linux Commands Reference](./17_Important_Linux_Commands_Reference.md)** | **95+ Classified Native Linux Commands:** Syntax, Essential Flags & Interview Use Cases across 11 Administration Categories | Cheat Sheet |
| **18** | **[Quick Revision & Common Mistakes](./18_Quick_Revision_and_Common_Mistakes.md)** | **Top 50 Rapid-Fire Simple Q&As**, **Ubuntu/Debian vs. RHEL Comparison Matrix**, and **Top 15 Common Candidate Mistakes** | Rapid Review |

---

## 🗺️ 4. Recommended 4-Stage Study Sequence

| Stage | Target Audience / Goal | Modules to Complete |
|:---:|:---|:---|
| **Stage 1: Core Foundations** | Freshers & Junior Admins mastering OS architecture, paths, commands, users, and permissions | Modules **01 → 02 → 03 → 04 → 05** |
| **Stage 2: Day-2 Administration** | Candidates (1–2 yrs exp) mastering processes, CPU/RAM, LVM/storage, packages, and `systemd` | Modules **06 → 07 → 08 → 09 → 10** |
| **Stage 3: Automation, Logs & Internals** | Systems & DevOps candidates mastering Bash, log analysis, scheduling, SELinux/PAM, and kernel modules | Modules **11 → 12 → 13 → 14 → 15** |
| **Stage 4: Final Interview Polish** | Pre-interview troubleshooting drills, command flags lookup, and rapid-fire revision | Modules **16 → 17 → 18** |

---

## ✅ 5. Interview Preparation Progress Tracker

Track your readiness across every category before your interview:

### Topic Mastery Checklist
- [ ] **01. Linux Fundamentals** — Can explain kernel vs distro, BIOS vs UEFI, and all 6 boot stages clearly.
- [ ] **02. Linux File System** — Know FHS directories, inodes, and hard links vs soft links cold.
- [ ] **03. Linux Commands** — Comfortable explaining syntax and flags for all 48+ core CLI commands.
- [ ] **04. User & Group Management** — Understand `/etc/passwd`, `/etc/shadow`, `UID` ranges, `usermod -aG`, and `visudo`.
- [ ] **05. Linux File Permissions** — Mastered octal/symbolic `chmod`, `umask`, SUID/SGID/Sticky bit, and ACLs.
- [ ] **06. Linux Process Management** — Can distinguish Zombie vs Orphan processes, `D` state, `SIGTERM` vs `SIGKILL`, and `nice`.
- [ ] **07. Memory & CPU Management** — Can interpret `free -h` (`available` vs `buff/cache`), Load Average, `vmstat`, and OOM Killer.
- [ ] **08. Disk & Storage Management** — Understand MBR vs GPT, `ext4` vs `XFS`, LVM (`PV/VG/LV`), `/etc/fstab`, and `df` vs `du`.
- [ ] **09. Linux Package Management** — Know `apt` vs `dpkg` (Ubuntu) and `dnf` vs `rpm` (RHEL), including `apt update` vs `upgrade`.
- [ ] **10. Services & System Management** — Comfortable with `systemctl` unit states, reload vs restart, boot targets, and `journalctl`.
- [ ] **11. Linux Shell & Bash** — Understand `$PATH`, `.bashrc` vs `.bash_profile`, `2>&1`, `$?`, quoting, and Bash script safety.
- [ ] **12. Logs & Troubleshooting** — Know Ubuntu vs RHEL log file paths, `dmesg -T`, `logrotate`, and common OS error triage.
- [ ] **13. Scheduling & Automation** — Can read any 5-field `crontab` expression, troubleshoot cron `$PATH`, and compare `systemd` timers.
- [ ] **14. Linux Security** — Can explain PAM, SSH hardening theory, SELinux modes (`restorecon`/`getenforce`), AppArmor, and `auditd`.
- [ ] **15. Linux Kernel & Architecture** — Understand User vs Kernel space, syscalls, `modprobe` vs `insmod`, `/proc`, `/sys`, and `initramfs`.

### Final Readiness Milestones
- [ ] **16. Scenario Triage Mastery** — Practiced explaining all 20 real-world production scenarios out loud.
- [ ] **17. Command Reference Review** — Reviewed key flags across all 11 command groups.
- [ ] **18. Rapid-Fire & Mistakes Check** — Completed the Top 50 short Q&As and verified zero common misconceptions.

</div>
