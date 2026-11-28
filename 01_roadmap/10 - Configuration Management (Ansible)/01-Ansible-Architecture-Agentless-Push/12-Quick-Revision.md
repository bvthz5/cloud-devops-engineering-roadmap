# 12 - Quick Revision & Cheat Sheet: Ansible Architecture & Foundation

A high-yield reference card for daily engineering, troubleshooting, and certification/interview prep.

---

## 1. `ansible.cfg` 4-Level Precedence (First Match Wins — No Merging!)
1. **`ANSIBLE_CONFIG`** environment variable
2. **`./ansible.cfg`** in current working directory *(silently ignored if directory is `o+w` world-writable!)*
3. **`~/.ansible.cfg`** in user home directory
4. **`/etc/ansible/ansible.cfg`** global default

**Parameter Override Order:** `CLI Flags` > `ANSIBLE_* Env Vars` > `Active ansible.cfg` > `Built-in Defaults`

---

## 2. Core Transport & Performance Tuning Knobs

| Knob (`ansible.cfg`) | Section | Recommended Value | Why It Matters |
| :--- | :--- | :--- | :--- |
| `pipelining` | `[ssh_connection]` | `True` | Streams modules over stdin (2x–4x faster); requires `!requiretty` in sudoers |
| `ssh_args` | `[ssh_connection]` | `-o ControlMaster=auto -o ControlPersist=300s -o IdentitiesOnly=yes` | Reuses persistent SSH sockets; avoids `MaxAuthTries` failures |
| `control_path` | `[ssh_connection]` | `%(directory)s/%%C` | Fixed 40-char hash; prevents 108-byte UNIX socket overflow |
| `forks` | `[defaults]` | `20`–`50` | Parallel worker processes (~50MB RAM each + 500MB base) |
| `gathering` | `[defaults]` | `smart` | Reuses cached facts instead of re-running `setup` every play |
| `unparsed_is_failed` | `[inventory]` | `True` | Fails hard instead of silently running on 0 hosts if inventory has bad YAML |
| `interpreter_python` | `[defaults]` | `auto_silent` | Cleanly discovers `/usr/bin/python3` without noisy warnings |

---

## 3. SSH Trust & Privilege Escalation (`become`) Essentials

```bash
# Key generation & strict permissions
ssh-keygen -t ed25519 -a 100 -f ~/.ssh/ansible_ed25519
chmod 700 ~/.ssh && chmod 600 ~/.ssh/ansible_ed25519

# Passphrase key caching in RAM (4 hours)
eval "$(ssh-agent -s)" && ssh-add -t 14400 ~/.ssh/ansible_ed25519

# Private VPC Bastion tunneling (zero private keys on bastion)
ansible_ssh_common_args: '-o ProxyJump=bastion_user@bastion.corp.net -o IdentitiesOnly=yes'
```

**Managed Node `/etc/sudoers.d/ansible_svc` (`chmod 0440`, check with `visudo -cf`):**
```text
Defaults:ansible_svc !requiretty
ansible_svc ALL=(ALL) NOPASSWD: ALL
```

| CLI Flag | Long Form | Purpose |
| :--- | :--- | :--- |
| `-u USER` | `--user` | Remote SSH login user |
| `-k` | `--ask-pass` | Prompt for SSH login password |
| `-b` | `--become` | Enable privilege escalation |
| `-K` | `--ask-become-pass` | Prompt for sudo/become password |
| `--become-user USER` | — | Target user to escalate to (default `root`) |
| `--private-key FILE` | — | Explicit SSH private key path |

---

## 4. Packaging & Essential Foundation CLI Commands

- **`ansible-core`:** Lean engine + `ansible.builtin` (~70 core modules) -> **Best for CI/CD & Production** (pin collections in `collections/requirements.yml`).
- **`ansible`:** Community bundle (`ansible-core` + ~100 collections) -> Convenient for developer workstations.
- **FQCN Standard:** Always write `ansible.builtin.copy`, `ansible.posix.authorized_key`, `amazon.aws.ec2_instance`.

| Command | Action |
| :--- | :--- |
| `ansible --version` | Verify active `ansible.cfg`, `ansible-core`, and Python versions |
| `ansible-config dump --only-changed` | Audit every non-default setting and its exact source |
| `ansible-config view` | Display raw active `ansible.cfg` |
| `ansible-galaxy collection install -r collections/requirements.yml` | Install pinned collections |
| `ansible all -m ansible.builtin.ping` | Validate SSH + Python execution on all hosts |
| `ansible web01 -m ansible.builtin.ping -vvvv` | Wire-level OpenSSH + become troubleshooting |
| `ansible-doc ansible.builtin.apt` | Read offline module documentation & examples |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (02-Inventory-Management-Static-and-Dynamic) →](../02-Inventory-Management-Static-and-Dynamic/01-Static-Inventories-INI-vs-YAML-Formats.md) |
