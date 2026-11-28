# 01 — Enterprise Linux Distributions and Production Server Administration

Running Linux in a personal homelab is fundamentally different from operating hundreds or thousands of production servers under strict SLAs, security compliance audits (SOC 2, ISO 27001, PCI-DSS, HIPAA), and 24/7 uptime commitments. Enterprise Linux administration focuses on **predictability, ABI/API stability, long-term security support, reproducible provisioning, and safe operational workflows**.

---

## 1. Enterprise Linux Distributions Compared

Enterprise organizations standardize on distributions that guarantee **multi-year stability**—meaning major package versions (e.g., OpenSSL, glibc, PostgreSQL, kernel major ABI) remain locked while vendors **backport security fixes** without breaking production applications.

### Comparison Matrix: Ubuntu Server LTS vs RHEL vs Rocky Linux vs AlmaLinux

| Feature | Ubuntu Server LTS | Red Hat Enterprise Linux (RHEL) | Rocky Linux | AlmaLinux |
| :--- | :--- | :--- | :--- | :--- |
| **Upstream Base** | Debian (snapshot every 2 years) | Fedora → CentOS Stream → RHEL | Downstream bug-for-bug RHEL rebuild | ABI-compatible RHEL-family enterprise Linux |
| **Package Manager** | `apt` / `dpkg` (`.deb`) | `dnf` / `rpm` (`.rpm`) | `dnf` / `rpm` (`.rpm`) | `dnf` / `rpm` (`.rpm`) |
| **MAC Security** | AppArmor (default) | SELinux (Enforcing default) | SELinux (Enforcing default) | SELinux (Enforcing default) |
| **Release Cadence** | Every 2 years (April of even years: 20.04, 22.04, 24.04) | Every ~3 years (RHEL 8, 9, 10) | Tracks RHEL major/minor releases | Tracks RHEL major/minor releases |
| **Standard Support** | **5 years** (free) | **5 years Full** + **5 years Maintenance** (10 yrs total) | **10 years** (community-backed) | **10 years** (community-backed) |
| **Extended Support** | **+5 yrs ESM** (10 yrs via Ubuntu Pro) + **+2 yrs Legacy** (12 yrs total) | **+2–4 yrs ELS** (Extended Life Cycle Support) | Commercial support via CIQ | Commercial support via TuxCare |
| **Licensing Model** | Free OS; Ubuntu Pro paid per node (free up to 5 personal nodes) | Paid subscription per socket/VM (free Developer sub up to 16 nodes) | 100% Free & Open Source | 100% Free & Open Source |
| **Compliance Certs** | FIPS 140-3, CIS, DISA STIG (via Ubuntu Pro) | FIPS 140-3, Common Criteria, DISA STIG, HIPAA | Community CIS/STIG profiles; FIPS via vendors | FIPS 140-3 validated (via TuxCare/AlmaLinux) |
| **Best Fit** | Cloud-native, Kubernetes nodes, DevOps/CI fleets, AI/ML workloads | Regulated enterprises needing vendor SLAs, SAP/Oracle certified stacks | Drop-in free RHEL replacement for enterprise/on-prem fleets | Cloud/on-prem RHEL-compatible workloads prioritizing rapid security fixes |

> **What happened to CentOS?** CentOS Linux 7 reached End-of-Life (EOL) on June 30, 2024, and CentOS 8 ended in 2021. Red Hat replaced traditional downstream CentOS with **CentOS Stream**, which sits *upstream* of RHEL minor releases (continuous delivery). Organizations requiring static RHEL-compatible clones migrated to **Rocky Linux**, **AlmaLinux**, or **Oracle Linux**.

---

## 2. Support Lifecycles and Patching Architecture

Understanding lifecycle phases prevents running unpatched production servers past EOL:

```text
Ubuntu 24.04 LTS (Noble Numbat) — 12-Year Lifecycle
|======== Standard (5 yrs: 2024–2029) ========|======== ESM (5 yrs: 2029–2034) ========|== Legacy (2 yrs) ==|

RHEL 9 — 10+ Year Lifecycle
|==== Full Support (5 yrs: 2022–2027) ====|==== Maintenance Support (5 yrs: 2027–2032) ====|=== ELS (+3 yrs) ===|
  • New hardware enablement                 • Critical/Important CVEs & urgent bug fixes     • Critical CVEs only
  • Minor releases (9.1, 9.2 ... 9.10)      • No new features or hardware drivers            • Paid add-on
```

### Extended Update Support (EUS) on RHEL
Large database/ERP platforms often certify against a *specific minor version* (e.g., RHEL 9.4). **EUS** locks a system to a minor release for up to **24 months** while receiving critical security backports without upgrading to 9.5/9.6.

---

## 3. Kernel Live Patching (`canonical-livepatch` & `kpatch`)

Critical kernel CVEs (e.g., Dirty Pipe, privilege escalations, network stack overflows) traditionally forced emergency server reboots. **Kernel Live Patching** applies binary hotfixes directly to the running Linux kernel in memory using the kernel's `ftrace` / `livepatch` (`CONFIG_LIVEPATCH`) subsystem—redirecting vulnerable function entry points to patched functions with **zero downtime**.

```text
Normal Function Call:     syscall -> vulnerable_fn()  [BUG]
                                         |
Livepatch Active (ftrace): syscall -> vulnerable_fn() --(trampoline)--> patched_fn() [FIXED]
```

### Ubuntu: `canonical-livepatch` (Ubuntu Pro)

```bash
# Attach machine to Ubuntu Pro token
sudo pro attach <YOUR_UBUNTU_PRO_TOKEN>

# Enable livepatch service
sudo pro enable livepatch

# Inspect active kernel livepatches and status
canonical-livepatch status --verbose

# Force immediate check for new kernel patches
sudo canonical-livepatch refresh
```

### RHEL / Rocky / AlmaLinux: `kpatch`

```bash
# Install kpatch utilities and enable automatic kernel patch loading
sudo dnf install -y kpatch kpatch-dnf

# Subscribe current running kernel to automatic kpatch updates
sudo dnf kpatch auto

# List installed and currently loaded live kernel patch modules
sudo kpatch list

# Verify loaded patch inside sysfs
ls /sys/kernel/livepatch/
```

### Limitations of Kernel Live Patching
Live patching is a **bridge to your next planned maintenance window**, not a permanent replacement for reboots:
1. It only patches **High/Critical security CVEs**, not performance regressions or new hardware drivers.
2. Changes to core kernel data structures (`struct task_struct`, memory layout) or `systemd`/glibc user-space libraries cannot be live-patched into already-running daemons without restarting services or rebooting.
3. Most vendors provide live patches for a rolling window (e.g., 6–12 months per kernel release); eventually, you must reboot into a newer kernel image.

---

## 4. Production Server Provisioning: Golden Images vs Automated Installers

Manual "click-through" OS installations create **snowflake servers**—unique, undocumented hosts that cause configuration drift and unrepeatable outages. Enterprise teams use automated, code-driven provisioning.

### Provisioning Methodologies

| Method | Target Environment | How It Works | Strengths |
| :--- | :--- | :--- | :--- |
| **Kickstart (`.ks`)** | Bare-metal / VMware / KVM (RHEL, Rocky, Alma) | PXE boot + HTTP/NFS Kickstart answer file drives Anaconda installer | 100% deterministic bare-metal partitioning, RAID, LVM, and package selection |
| **Ubuntu Autoinstall** | Bare-metal / VM (Ubuntu 20.04+ Subiquity) | YAML `user-data` via cloud-init/NoCloud ISO or PXE HTTP server | Replaces legacy Debian preseed with modern cloud-init syntax |
| **cloud-init** | AWS, GCP, Azure, OpenStack, Proxmox, KVM | Runs on first boot; parses instance metadata & `user-data` YAML | Universal cloud standard for SSH keys, users, disks, packages, and boot scripts |
| **Golden Images (Packer)** | Immutable cloud/VM fleets | HashiCorp Packer builds pre-hardened AMI/VHD/QCOW2 images in CI/CD | Fast autoscaling (<30s boot), identical tested artifacts, minimal drift |
| **Ansible / Puppet / Chef** | Day-2 Configuration Management | Declarative playbooks converge OS state over SSH or agents | Continuous compliance enforcement, patching, and fleet orchestration |

### Example: Production `cloud-init` (`user-data.yaml`)

```yaml
#cloud-config
hostname: app-prod-01
fqdn: app-prod-01.corp.example.com
manage_etc_hosts: true
timezone: UTC

users:
  - name: opsadmin
    groups: [sudo, adm]
    shell: /bin/bash
    sudo: "ALL=(ALL) NOPASSWD:ALL"
    ssh_authorized_keys:
      - ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExampleKeyDataHere opsadmin@bastion

package_update: true
package_upgrade: true
packages:
  - chrony
  - tmux
  - auditd
  - fail2ban
  - node-exporter

write_files:
  - path: /etc/ssh/sshd_config.d/99-hardening.conf
    permissions: "0600"
    content: |
      PermitRootLogin no
      PasswordAuthentication no
      MaxAuthTries 3
      AllowUsers opsadmin

runcmd:
  - systemctl enable --now chrony
  - systemctl restart sshd
```

### Example: RHEL/Rocky Kickstart Snippet (`/var/www/html/ks/prod-server.ks`)

```ini
#version=RHEL9
text
reboot --eject
lang en_US.UTF-8
keyboard us
timezone Etc/UTC --utc

network --bootproto=static --device=ens192 --ip=10.20.1.50 --netmask=255.255.255.0 --gateway=10.20.1.1 --nameserver=10.20.1.10 --hostname=db-prod-01.corp.example.com

zerombr
clearpart --all --initlabel
part /boot/efi --fstype="efi"  --size=512
part /boot     --fstype="xfs"  --size=1024
part pv.01     --size=1 --grow
volgroup vg_sys pv.01
logvol /        --vgname=vg_sys --name=lv_root --fstype="xfs" --size=20480
logvol /var     --vgname=vg_sys --name=lv_var  --fstype="xfs" --size=20480
logvol /var/log --vgname=vg_sys --name=lv_log  --fstype="xfs" --size=10240
logvol swap     --vgname=vg_sys --name=lv_swap --fstype="swap" --size=4096

selinux --enforcing
firewall --enabled --service=ssh

%packages
@^minimal-environment
chrony
tmux
sssd
realmd
%end
```

---

## 5. Secure Remote Administration: SSH Bastion & Terminal Multiplexers

Production servers should **never** expose TCP port 22 directly to the public internet. Access flows through a hardened **SSH Bastion (Jump Host)**—or zero-trust equivalents like AWS SSM Session Manager, Teleport, or Tailscale SSH—and operators always wrap long-running commands in **`tmux`** or **`screen`**.

```text
[Engineer Laptop] ===(SSH + Hardware Key / Cert)===> [Bastion Host] ===(Internal VLAN)===> [Private Prod Server]
                                                      (Audit Logged,                        (No Public IP,
                                                       MFA Enforced,                         Ingress ONLY from
                                                       No Prod Data)                         Bastion SG/VLAN)
```

### SSH Bastion Client Configuration (`~/.ssh/config`)

Use `ProxyJump` (`-J`) instead of SSH Agent Forwarding (`ForwardAgent yes`) whenever possible, because `ProxyJump` keeps your private key strictly on your local workstation rather than exposing an agent socket on the jump host.

```sshconfig
Host bastion
    HostName bastion.corp.example.com
    User jdoe
    IdentityFile ~/.ssh/id_ed25519_work
    IdentitiesOnly yes
    ServerAliveInterval 30
    ServerAliveCountMax 3

Host prod-*
    User jdoe
    ProxyJump bastion
    IdentityFile ~/.ssh/id_ed25519_work
    IdentitiesOnly yes
    ForwardAgent no
```

```bash
# Connect seamlessly through bastion to private host
ssh prod-db-01.internal

# Or one-liner without ~/.ssh/config
ssh -J jdoe@bastion.corp.example.com jdoe@10.20.1.50
```

### Protecting Maintenance Tasks with `tmux`

If your laptop Wi-Fi drops mid-`apt full-upgrade`, `dnf update`, or database migration without a multiplexer, `sshd` sends `SIGHUP` to your shell—terminating the upgrade mid-transaction and potentially corrupting dpkg/rpm databases or leaving services half-upgraded.

```bash
# Start a named persistent session before running maintenance
tmux new -s patch-window-2026

# Detach safely while task runs in background: press Ctrl+b then d

# List active sessions after reconnecting
tmux ls

# Reattach to the running session
tmux attach -t patch-window-2026

# Enable logging of the entire terminal session for change-ticket audit evidence
# (Inside tmux: Ctrl+b then :pipe-pane -o 'cat >> ~/patch-audit.log')
```

---

## 6. Change Management & Maintenance Windows Overview

Production stability requires discipline around **when** and **how** changes occur:

1. **Standardized Maintenance Windows**: Pre-approved low-traffic windows (e.g., Sundays 02:00–04:00 UTC) communicated to stakeholders and recorded in monitoring silence rules (Alertmanager/PagerDuty maintenance windows) to prevent false P1 pages.
2. **Pre-Change Snapshots & Backouts**: Before kernel/package updates, verify LVM/VM snapshots or immutable golden-image rollback targets exist.
3. **Configuration Drift Control**: Never edit `/etc/` manually on a single node in a cluster without backporting the change into Ansible/Terraform/Git; otherwise, the next configuration run will overwrite your fix or cause asymmetric cluster behavior.
4. **Phased Rollouts**: Promote OS updates from **Dev → Staging → Prod Canary → Prod Fleet** rather than patching all nodes simultaneously (covered in depth in `06-Operational-Runbooks-SOPs-and-Enterprise-Change-Management.md`).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (34-Linux-Virtualization-KVM-QEMU-and-Libvirt)](../34-Linux-Virtualization-KVM-QEMU-and-Libvirt/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Centralized Authentication: LDAP, Active Directory, and SSSD →](./02-Centralized-Authentication-LDAP-Active-Directory-and-SSSD.md) |
