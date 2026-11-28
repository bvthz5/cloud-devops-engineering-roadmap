# 04 - Ansible Configuration (`ansible.cfg`) Hierarchy & Performance Tuning

Every time you invoke `ansible`, `ansible-playbook`, `ansible-inventory`, or `ansible-vault`, `ansible-core` resolves hundreds of behavioral parameters—from inventory paths and SSH socket multiplexing to parallel worker forks and callback plugins. Understanding the exact configuration hierarchy, security protections, and production tuning knobs in `ansible.cfg` is essential for deterministic multi-environment automation.

---

## 1. The 4-Level Configuration File Search Order

Ansible does **not** merge multiple `ansible.cfg` files together. Instead, it searches four locations in strict top-to-bottom precedence and stops at the **first valid file found**:

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                  ANSIBLE.CFG RESOLUTION HIERARCHY (FIRST MATCH WINS)         │
│                                                                              │
│  Priority 1: ANSIBLE_CONFIG (Environment Variable)                           │
│              e.g., export ANSIBLE_CONFIG=/opt/deploy/prod-ansible.cfg        │
│                   │  (if unset or file does not exist)                       │
│                   ▼                                                          │
│  Priority 2: ./ansible.cfg (Current Working Directory)                       │
│              *SKIPPED IF DIRECTORY IS WORLD-WRITABLE (chmod o+w / 0777)!*    │
│                   │  (if absent or directory is world-writable)              │
│                   ▼                                                          │
│  Priority 3: ~/.ansible.cfg (Current User Home Directory)                    │
│                   │  (if absent)                                             │
│                   ▼                                                          │
│  Priority 4: /etc/ansible/ansible.cfg (System-Wide Global Default)           │
│                   │  (if absent)                                             │
│                   ▼                                                          │
│  Fallback  : Built-in ansible-core internal defaults                         │
└──────────────────────────────────────────────────────────────────────────────┘
```

### Critical Security Behavior: The World-Writable Directory Trap
If you run `ansible-playbook` inside a directory that has world-writable permissions (`o+w`, such as `/tmp`, shared NFS mounts, or improperly mounted Windows/WSL2 volumes with `0777`), Ansible **intentionally refuses to load `./ansible.cfg`** to prevent local privilege-escalation attacks where an untrusted user drops a malicious `ansible.cfg` pointing to trojanized plugins.

You will see this warning:
```text
[WARNING]: Ansible is being run in a world writable directory (/mnt/c/repo), ignoring it as an ansible.cfg source.
```

**Production Remediations:**
1. Fix directory permissions on Linux/WSL2: `chmod 755 /path/to/repo` (or configure `/etc/wsl.conf` with `[automount] options = "metadata,umask=22,fmask=11"`).
2. Explicitly pin the config file in CI/CD pipelines via `export ANSIBLE_CONFIG="$(pwd)/ansible.cfg"`, which bypasses the CWD check because you explicitly chose the path.

---

## 2. Full Parameter Resolution Precedence (Beyond `ansible.cfg`)

Even after the active `ansible.cfg` is loaded, individual settings can be overridden at runtime. For any given setting (such as `forks` or `remote_user`), Ansible applies a 4-tier override ladder:

| Precedence | Source | Example |
| :--- | :--- | :--- |
| **1 (Highest)** | Command-Line Flags | `ansible-playbook site.yml -f 50 -u deploy` |
| **2** | Environment Variables (`ANSIBLE_*`) | `export ANSIBLE_FORKS=50` / `ANSIBLE_HOST_KEY_CHECKING=False` |
| **3** | Active `ansible.cfg` file | `forks = 25` under `[defaults]` |
| **4 (Lowest)** | Internal `ansible-core` defaults | Built-in default (`forks = 5`) |

> **Important Nuance:** Playbook keywords (`remote_user`, `become`, `gather_facts`) and Inventory variables (`ansible_user`, `ansible_port`) further override `ansible.cfg` settings on a per-play or per-host basis.

---

## 3. Inspecting, Auditing & Generating Configurations

Never guess which configuration file or value is active—use `ansible-config` (built into `ansible-core`):

```bash
# 1. Confirm which ansible.cfg file was selected and active Python runtime
ansible --version

# 2. Display the raw contents of the currently active ansible.cfg
ansible-config view

# 3. Show ONLY settings that differ from built-in defaults AND their exact source (env, cfg, default)
ansible-config dump --only-changed

# 4. List every configurable option, its environment variable name, INI section, and docs
ansible-config list | less

# 5. Generate a complete reference ansible.cfg with all options commented out
ansible-config init --disabled -t all > ansible.cfg.reference
```

Sample output of `ansible-config dump --only-changed`:
```text
COLLECTIONS_PATHS(/home/devops/infra/ansible.cfg) = ['/home/devops/infra/collections']
DEFAULT_FORKS(/home/devops/infra/ansible.cfg) = 30
DEFAULT_HOST_KEY_CHECKING(env: ANSIBLE_HOST_KEY_CHECKING) = False
DEFAULT_STDOUT_CALLBACK(/home/devops/infra/ansible.cfg) = ansible.builtin.default
PIPELINING(/home/devops/infra/ansible.cfg) = True
```

Notice how `ansible-config dump --only-changed` explicitly calls out whether each value originated from `ansible.cfg` or an `env:` variable—invaluable when debugging unexpected CI/CD behavior.

---

## 4. Complete Production-Hardened `ansible.cfg` (Annotated)

Below is an enterprise-ready `ansible.cfg` tuned for `ansible-core 2.15+` (supporting modern callback formats, SSH multiplexing, fact caching, and strict inventory validation):

```ini
# ==============================================================================
# PRODUCTION ANSIBLE.CFG — Enterprise Linux Fleet Automation
# ==============================================================================

[defaults]
# --- Inventory & Paths ---
inventory                  = ./inventories/staging/
roles_path                 = ./roles:~/.ansible/roles
collections_path           = ./collections:~/.ansible/collections
filter_plugins             = ./filter_plugins
library                    = ./library

# --- Authentication & Connectivity ---
remote_user                = ansible_svc
private_key_file           = ~/.ssh/ansible_prod_ed25519
host_key_checking          = True
timeout                    = 20
interpreter_python         = auto_silent

# --- Concurrency & Execution Engine ---
# Scale forks based on Control Node RAM: ~50MB per fork + 500MB baseline
forks                      = 30
strategy                   = linear
internal_poll_interval     = 0.001

# --- Fact Gathering & Caching ---
# 'smart' gathers facts once per host and reuses cached facts within timeout
gathering                  = smart
fact_caching               = ansible.builtin.jsonfile
fact_caching_connection    = ./.ansible_fact_cache
fact_caching_timeout       = 3600

# --- Output Formatting & Profiling ---
# Note: in ansible-core 2.13+, 'yaml' callback is deprecated in favor of default + result_format=yaml
stdout_callback            = ansible.builtin.default
result_format              = yaml
callbacks_enabled          = ansible.posix.profile_tasks, ansible.posix.timer
display_skipped_hosts      = False
show_custom_stats          = True

# --- Hygiene & Safety ---
retry_files_enabled        = False
nocows                     = True
force_color                = True
deprecation_warnings       = True
error_on_undefined_vars    = True
# Prevent accidental commits of plaintext secrets to managed-node syslog
no_target_syslog           = False

# --- Multi-Environment Vault IDs ---
# vault_identity_list      = dev@~/.vault_dev, prod@prompt

[inventory]
# Explicitly restrict enabled inventory plugins for speed and security
enable_plugins             = ansible.builtin.host_list, ansible.builtin.yaml, ansible.builtin.ini, amazon.aws.aws_ec2, ansible.builtin.constructed
# Fail immediately if an inventory file cannot be parsed instead of silently skipping it!
unparsed_is_failed         = True
cache                      = True
cache_plugin               = ansible.builtin.jsonfile
cache_connection           = ./.ansible_inventory_cache
cache_timeout              = 300

[privilege_escalation]
become                     = True
become_method              = sudo
become_user                = root
become_ask_pass            = False
# -H sets HOME to target user, -S reads password from stdin if needed, -n fails non-interactively
become_flags               = -H -S -n

[ssh_connection]
# Reuse persistent SSH sockets for 5 minutes (eliminates repeated TCP + TLS/SSH handshakes)
ssh_args                   = -o ControlMaster=auto -o ControlPersist=300s -o ServerAliveInterval=30 -o PreferredAuthentications=publickey
# Keep socket path short to prevent UNIX domain socket 108-byte limit errors on long cloud FQDNs
control_path_dir           = ~/.ansible/cp
control_path               = %(directory)s/%%C
# Stream Python module over stdin instead of SFTP/SCP file transfer (2x-4x speedup!)
# Requires: 'Defaults !requiretty' in /etc/sudoers on target Linux hosts
pipelining                 = True
# Fall back automatically from SFTP -> SCP -> piped transfer if target lacks SFTP subsystem
transfer_method            = smart
retries                    = 3

[diff]
# Show unified diffs automatically when templates/files change
always                     = False
context                    = 3
```

---

## 5. Deep Dive into Critical Performance Knobs

| Parameter | Default | Production Value | Internal Architectural Impact |
| :--- | :--- | :--- | :--- |
| **`pipelining`** | `False` | `True` | Eliminates 2 of 3 SSH round-trips per task by piping the AnsiballZ Python module directly into the remote Python interpreter's `stdin` instead of opening an SFTP channel to write `~/.ansible/tmp/`. Yields **2x–4x faster** playbook execution. |
| **`ControlMaster` + `ControlPersist`** | `60s` | `300s` | Opens one master SSH TCP connection per host and multiplexes all subsequent tasks over a local UNIX domain socket (`~/.ansible/cp/%C`). Using `%C` hashes `%l%h%p%r` into a fixed 40-char SHA1 string, avoiding `path too long for Unix domain socket` errors on long AWS EC2 hostnames. |
| **`forks`** | `5` | `20`–`50` | Controls how many managed nodes Ansible processes simultaneously in a single task batch. Set conservatively on low-RAM CI runners (`2GB RAM -> forks = 20`). |
| **`gathering` + `fact_caching`** | `implicit` / `memory` | `smart` / `jsonfile` or `redis` | Prevents running `ansible.builtin.setup` (1–3 seconds per host) on every repeated playbook invocation during development or multi-playbook pipelines. |
| **`internal_poll_interval`** | `0.001` | `0.001` | Controls how frequently the Control Node checks worker processes for task completion; reducing CPU busy-wait vs latency. |
| **`unparsed_is_failed`** | `False` | `True` | By default, a syntax error in a dynamic inventory YAML file causes Ansible to print a warning and run against 0 hosts with exit code 0. Setting this to `True` forces immediate hard failure. |

---

## 6. Multi-Environment `ansible.cfg` Strategy

Never maintain separate global `/etc/ansible/ansible.cfg` files per user. Instead:
1. Commit a single project-scoped `./ansible.cfg` at the root of your Git repository.
2. Point default `inventory = ./inventories/staging/` so that an accidental `ansible-playbook site.yml` without `-i` **never hits production**.
3. Require explicit `-i inventories/production/` (or `ANSIBLE_INVENTORY=./inventories/production/`) for production runs.
4. Use `ansible.cfg` overrides via environment variables in CI/CD (`ANSIBLE_STDOUT_CALLBACK`, `ANSIBLE_FORKS`, `ANSIBLE_CONFIG`) rather than sed-patching `ansible.cfg` during builds.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Ansible Execution Flow and Module Transport](./03-Ansible-Execution-Flow-and-Module-Transport.md) | [Index](../../../README.md) | [05 - SSH Key Management Sudo and Privilege Escalation →](./05-SSH-Key-Management-Sudo-and-Privilege-Escalation.md) |
