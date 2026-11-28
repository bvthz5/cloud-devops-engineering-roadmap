# 05 - SSH Key Management, Sudo & Privilege Escalation (`become`)

Because Ansible is agentless and executes orchestration tasks directly over OpenSSH, your **SSH trust model** and **privilege escalation (`become`) architecture** form the entire security perimeter of your infrastructure automation. Misconfigured SSH permissions, shared unencrypted keys, or sloppy sudoers rules turn a Control Node into a single point of total fleet compromise.

---

## 1. End-to-End SSH Key Lifecycle for Automation

### Generating Cryptographically Strong Keys (Ed25519)
Prefer **Ed25519** over legacy RSA-2048: it uses elliptic-curve cryptography (Curve25519), produces compact keys, resists side-channel timing attacks, and verifies significantly faster when managing hundreds of servers.

```bash
# Generate an Ed25519 key pair with 100 KDF rounds for strong passphrase protection
ssh-keygen -t ed25519 -a 100 \
  -C "ansible-control-prod@$(hostname -f)" \
  -f ~/.ssh/ansible_ed25519

# Enforce mandatory strict permissions on the Control Node
chmod 700 ~/.ssh
chmod 600 ~/.ssh/ansible_ed25519
chmod 644 ~/.ssh/ansible_ed25519.pub
```

### Distributing Public Keys Safely
```bash
# Method 1: Interactive bootstrap onto a new managed node
ssh-copy-id -i ~/.ssh/ansible_ed25519.pub ansible_svc@10.0.1.15

# Method 2: Pre-populating known_hosts to keep host_key_checking = True
ssh-keyscan -t ed25519 10.0.1.15 10.0.1.16 >> ~/.ssh/known_hosts
chmod 644 ~/.ssh/known_hosts

# Verify passwordless, non-interactive login (BatchMode=yes prevents password prompts)
ssh -i ~/.ssh/ansible_ed25519 -o BatchMode=yes ansible_svc@10.0.1.15 "hostname && id"
```

### Mandatory File Permission Matrix (OpenSSH StrictModes)
OpenSSH's `StrictModes yes` (enabled by default) silently rejects public-key authentication if **any** path in the trust chain is group- or world-writable:

| Node | Path | Required Mode | Failure Symptom if Misconfigured |
| :--- | :--- | :--- | :--- |
| Control Node | `~/.ssh` | `0700` | `Permissions are too open` |
| Control Node | `~/.ssh/ansible_ed25519` | `0600` | `UNPROTECTED PRIVATE KEY FILE! Key ignored` |
| Managed Node | `/home/ansible_svc` | `0750` or `0700` | `Authentication refused: bad ownership or modes for directory` |
| Managed Node | `/home/ansible_svc/.ssh` | `0700` | `Permission denied (publickey)` |
| Managed Node | `/home/ansible_svc/.ssh/authorized_keys` | `0600` | `Permission denied (publickey)` |

### Using `ssh-agent` with Passphrase-Protected Keys
Engineers running Ansible from laptops or bastion workstations should **never** store unencrypted private keys on disk. Load passphrase-protected keys into memory via `ssh-agent`:

```bash
# Start agent and cache decrypted key in RAM for 4 hours (14400 seconds)
eval "$(ssh-agent -s)"
ssh-add -t 14400 ~/.ssh/ansible_ed25519

# Confirm key is loaded in memory
ssh-add -l

# Ansible automatically queries SSH_AUTH_SOCK without prompting for the key passphrase
ansible all -m ansible.builtin.ping
```

> **Enterprise Upgrade — Ephemeral SSH Certificates:** At scale (>500 hosts), static `authorized_keys` files become hard to rotate. Use an SSH Certificate Authority (HashiCorp Vault SSH Secrets Engine or Smallstep `step-ca`) to issue short-lived (15–60 minute) signed SSH user certificates (`-s ca_key`), eliminating `authorized_keys` management across managed nodes entirely.

---

## 2. How Privilege Escalation (`become`) Works Internally

Ansible strictly separates the **connection user** (`remote_user` / `ansible_user`) from the **execution user** (`become_user`). You should never permit direct SSH login as `root` (`PermitRootLogin no` in `/etc/ssh/sshd_config`). Instead, SSH connects as a dedicated service user (`ansible_svc`), and Ansible escalates only when `become: true` is requested.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                 INTERNAL PRIVILEGE ESCALATION PIPELINE                       │
│                                                                              │
│  1. Control Node opens SSH channel as `ansible_svc`                          │
│     ssh -o ControlMaster=auto ... ansible_svc@10.0.1.15                      │
│                                                                              │
│  2. Ansible wraps the AnsiballZ module command in the `become_method` shell: │
│     /bin/sh -c 'sudo -H -S -n -u root /bin/sh -c                             │
│       '"'"'echo BECOME-SUCCESS-kx82j9a; /usr/bin/python3 ...'"'"''           │
│                                                                              │
│  3. Control Node watches stdout for the unique token `BECOME-SUCCESS-kx82j9a`│
│     • If sudo prompts for password & become_pass is set -> writes password   │
│     • If sudo prompts & no password provided -> "Missing sudo password"      │
│     • Once token is seen -> module executes as UID 0 (or target become_user) │
│                                                                              │
│  4. Module returns JSON over stdout -> Control Node parses changed/failed    │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Supported `become_method` Plugins

| `become_method` | Platform / Use Case | Underlying Mechanism |
| :--- | :--- | :--- |
| **`sudo`** *(Default)* | Linux / macOS | `sudo -H -S -n -u <user>` |
| **`su`** | Minimal Linux / BSD without `sudo` | `su <user> -c ...` (requires target user's password) |
| **`doas`** | OpenBSD / Alpine Linux hardened nodes | Lightweight alternative to `sudo` |
| **`runas`** | Windows Managed Nodes | Executes elevated / alternate-user WinRM actions |
| **`enable`** | Network gear (Cisco IOS, Arista EOS) | Enters privileged EXEC mode (`enable`) |
| **`pbrun` / `dzdo` / `ksu`** | Enterprise PAM / Kerberos / Centrify | Enterprise privileged access management wrappers |

---

## 3. Configuring `become` Across All Scopes

Privilege escalation can be enabled globally, per-play, per-block, per-task, or overridden from the CLI. **Best Practice:** Follow the Principle of Least Privilege—avoid setting `become: true` globally in `ansible.cfg` if half your tasks run locally or don't need root; apply it cleanly at the play or task level.

```yaml
---
- name: Harden Web Server & Run Unprivileged App Migration
  hosts: webservers
  remote_user: ansible_svc
  become: false  # Default play to unprivileged; escalate explicitly where needed

  tasks:
    - name: Gather non-privileged health check
      ansible.builtin.command: uptime
      changed_when: false

    - name: Install Nginx and write system config as root
      become: true
      become_method: sudo
      become_user: root
      block:
        - name: Install nginx package
          ansible.builtin.apt:
            name: nginx
            state: present
            update_cache: true

        - name: Ensure nginx is started and enabled
          ansible.builtin.systemd_service:
            name: nginx
            state: started
            enabled: true

    - name: Run database backup as dedicated postgres service account
      become: true
      become_user: postgres
      ansible.builtin.command: pg_dump -Fc appdb -f /var/backups/appdb.dump
      changed_when: true
```

### CLI Privilege Escalation Flags
```bash
# Enable become on the fly (-b) and prompt interactively for sudo password (-K)
ansible-playbook site.yml -b -K

# Escalate to a specific non-root service user via CLI
ansible webservers -b --become-user www-data -m ansible.builtin.command -a "id"
```

---

## 4. The Non-Root `become_user` Temporary File Trap

A classic production failure occurs when you SSH in as an unprivileged user (`ansible_svc`) and use `become_user: postgres` (another **non-root** user). Without pipelining:
1. `ansible_svc` creates `/home/ansible_svc/.ansible/tmp/ansible-tmp-.../AnsiballZ_command.py` owned by `ansible_svc:ansible_svc` (`0700`).
2. `sudo -u postgres` attempts to execute that Python script—and fails with `Permission denied` because `postgres` cannot read `ansible_svc`'s private temp directory!

**Error Message:**
```text
Failed to set permissions on the temporary files Ansible needs to create when becoming an unprivileged user
```

**Three Clean Fixes (In Order of Security Preference):**
1. **Enable SSH Pipelining (Recommended):** Set `pipelining = True` in `ansible.cfg` (`[ssh_connection]`). Because modules stream over `stdin`, no temporary files are written to disk for most modules.
2. **Install POSIX `acl` package on managed nodes:** `apt install acl` (`setfacl`). Ansible automatically grants exact read+execute ACLs solely to `postgres` on the temp file—no world-readable exposure!
3. *(Last Resort Only — Insecure on Multi-Tenant Hosts)*: Set `allow_world_readable_tmpfiles = True` in `ansible.cfg`.

---

## 5. Hardening `/etc/sudoers.d/` for Ansible Managed Nodes

Never edit `/etc/sudoers` directly. Drop an isolated file in `/etc/sudoers.d/ansible_svc` with strict `0440` permissions and always validate with `visudo -cf`.

### Standard Automation Configuration (With Pipelining & Audit Logging)
```text
# /etc/sudoers.d/ansible_svc  (Permissions: root:root 0440)
# Required so SSH pipelining (pipelining = True) works without allocating a PTY
Defaults:ansible_svc !requiretty

# Log every escalated command and its output for SOC/compliance auditing
Defaults:ansible_svc log_input, log_output, iolog_dir=/var/log/sudo-io/%{user}

# Grant passwordless sudo for full configuration management
ansible_svc ALL=(ALL) NOPASSWD: ALL
```

### Least-Privilege Sudoers Example (Restricted App-Deploy Account)
If an automation account only deploys a single application rather than managing the full OS, restrict its sudoers capabilities explicitly:

```text
# /etc/sudoers.d/app_deployer  (Permissions: root:root 0440)
Defaults:app_deployer !requiretty
Cmnd_Alias APP_DEPLOY_CMDS = /usr/bin/systemctl restart myapp, \
                             /usr/bin/systemctl reload nginx, \
                             /usr/sbin/nginx -t
app_deployer ALL=(root) NOPASSWD: APP_DEPLOY_CMDS
```

> **Caveat on Restricted `Cmnd_Alias` with Ansible Modules:** Standard Ansible modules wrap execution inside `/bin/sh -c '... /usr/bin/python3 ...'`. Therefore, narrow `Cmnd_Alias` rules do **not** match normal Ansible modules (which invoke `/bin/sh` + `python3`). If you use restricted `Cmnd_Alias`, you must either allow the narrow helper script invoked via `ansible.builtin.raw`/`command` (with `become: false` and explicit `sudo /usr/bin/systemctl reload nginx` inside the command) OR scope privilege via separate dedicated service accounts (`become_user: myapp`) instead of `root`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Ansible Configuration ansible cfg Hierarchy](./04-Ansible-Configuration-ansible-cfg-Hierarchy.md) | [Index](../../../README.md) | [06 - Ansible Engine vs Core vs Collections Evolution →](./06-Ansible-Engine-vs-Core-vs-Collections-Evolution.md) |
