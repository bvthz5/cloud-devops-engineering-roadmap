# 05 - Fully Qualified Collection Names (FQCN)

A **Fully Qualified Collection Name (FQCN)** unambiguously identifies an Ansible module, plugin, or role by prefixing its short name with its owning namespace and collection:

```text
    ansible      .      posix      .      sysctl
  └────┬────┘        └────┬────┘        └────┬────┘
   Namespace          Collection         Plugin/Module
```

Examples:
- `ansible.builtin.copy` (instead of bare `copy`)
- `ansible.posix.sysctl` (instead of bare `sysctl`)
- `community.general.ufw` (instead of bare `ufw`)
- `amazon.aws.ec2_instance` (instead of bare `ec2_instance`)
- `kubernetes.core.k8s` (instead of bare `k8s`)

---

## ⚠️ 1. Why Short Names Are Dangerous in Production

Using unqualified short names (like `firewalld`, `user`, `k8s`, or `docker_container`) relies on legacy routing tables and implicit search lists, creating four serious operational hazards:

1. **Module Name Collisions & Shadowing:**
   Suppose your play uses the `collections:` search list `[acme.platform, community.general, ansible.builtin]`. If someone adds a custom module named `template.py` inside `acme.platform`, every bare `template:` task in the play is silently hijacked!
2. **Broken Legacy Redirects on Core Upgrades:**
   In `ansible-core`, `ansible.builtin` still carries a compatibility routing table (`ansible_builtin_runtime.yml`) that maps certain pre-2.10 short names (like `sysctl` -> `ansible.posix.sysctl`). Newer modules added after 2.10 have **no short-name redirects**, and deprecated redirects are periodically tombstoned.
3. **Unreadable Dependency Footprint:**
   When reviewing a playbook containing bare `ufw:` or `postgresql_db:`, an engineer cannot tell at a glance which collections must be listed in `requirements.yml` or baked into an Execution Environment.
4. **Slow Plugin Lookup Overhead:**
   Short names force Ansible's plugin loader to probe multiple namespaces and routing tables before locating the target Python file.

---

## 🔍 2. How Ansible Resolves Plugin Names

```text
Task references module name
           │
           ├── Contains 2 dots (namespace.collection.plugin)?
           │         │
           │         ▼ YES (FQCN — Fast, Deterministic)
           │   1. Locate ansible_collections/<ns>/<col>/
           │   2. Check meta/runtime.yml (redirect / tombstone?)
           │   3. Load plugins/action/<plugin>.py or plugins/modules/<plugin>.py
           │
           └── Bare short name (e.g., "sysctl")?
                     │
                     ▼ NO (Legacy Search — Ambiguous & Slower)
               1. Check play-level `collections:` keyword in listed order
               2. Check local playbook `./library/` directory
               3. Check `ansible.builtin` + `ansible_builtin_runtime.yml` redirects
               4. Fail with: ERROR! couldn't resolve module/action
```

---

## 🔄 3. Short Name vs. FQCN Migration Reference Table

| Legacy Short Name | Modern FQCN | Owning Collection |
| :--- | :--- | :--- |
| `apt`, `dnf`, `yum`, `package` | `ansible.builtin.apt`, `ansible.builtin.dnf`, `ansible.builtin.package` | `ansible.builtin` (`ansible-core`) |
| `copy`, `template`, `file`, `lineinfile` | `ansible.builtin.copy`, `ansible.builtin.template`, `ansible.builtin.file` | `ansible.builtin` (`ansible-core`) |
| `service`, `systemd`, `systemd_service` | `ansible.builtin.systemd_service` | `ansible.builtin` (`ansible-core`) |
| `command`, `shell`, `raw`, `script` | `ansible.builtin.command`, `ansible.builtin.shell` | `ansible.builtin` (`ansible-core`) |
| `sysctl`, `mount`, `synchronize`, `firewalld`, `authorized_key` | `ansible.posix.sysctl`, `ansible.posix.mount`, `ansible.posix.firewalld`, `ansible.posix.authorized_key` | `ansible.posix` |
| `ufw`, `timezone`, `modprobe`, `sefcontext`, `pam_limits` | `community.general.ufw`, `community.general.timezone`, `community.general.pam_limits` | `community.general` |
| `openssl_certificate`, `x509_certificate` | `community.crypto.x509_certificate` | `community.crypto` |
| `docker_container`, `docker_compose_v2` | `community.docker.docker_container`, `community.docker.docker_compose_v2` | `community.docker` |
| `k8s`, `helm` | `kubernetes.core.k8s`, `kubernetes.core.helm` | `kubernetes.core` |
| `ec2_instance`, `s3_bucket` | `amazon.aws.ec2_instance`, `amazon.aws.s3_bucket` | `amazon.aws` |

---

## ❌ vs ✅ 4. Refactoring Legacy Playbooks to Strict FQCN

### Anti-Pattern (Short Names + Implicit `collections:` Search)

```yaml
- name: Harden Linux host (LEGACY - DO NOT USE)
  hosts: all
  become: true
  collections:
    - ansible.posix
    - community.general
  tasks:
    - name: Set kernel parameters
      sysctl:
        name: net.ipv4.ip_forward
        value: "0"
        reload: true

    - name: Allow SSH in UFW
      ufw:
        rule: allow
        port: "22"
        proto: tcp

    - name: Restart SSH
      service:
        name: sshd
        state: restarted
```

### Production Best Practice (100% Explicit FQCN)

```yaml
- name: Harden Linux host (FQCN COMPLIANT)
  hosts: all
  become: true
  tasks:
    - name: Set kernel IP forwarding parameter
      ansible.posix.sysctl:
        name: net.ipv4.ip_forward
        value: "0"
        sysctl_set: true
        state: present
        reload: true

    - name: Allow SSH traffic through UFW
      community.general.ufw:
        rule: allow
        port: "22"
        proto: tcp

    - name: Restart OpenSSH daemon
      ansible.builtin.systemd_service:
        name: sshd
        state: restarted
```

---

## 🛡️ 5. Enforcing FQCN Automatically in CI/CD

### Using `ansible-lint`

Enable strict FQCN rules in `.ansible-lint` so non-FQCN code is blocked at Pull Request time:

```yaml
# .ansible-lint
profile: production
enable_list:
  - fqcn[action-core]
  - fqcn[action]
  - fqcn[canonical]
```

You can even auto-fix hundreds of legacy playbooks automatically using `ansible-lint --fix`:

```bash
# Rewrite bare module names to canonical FQCNs across your entire repo
ansible-lint --fix=fqcn playbooks/ roles/
```

### Don't Forget Non-Module Plugins!

FQCN applies beyond task modules—use it for **filters, lookups, callbacks, tests, and inventory plugins** too:

```yaml
# Filter plugin FQCN
password_hash: "{{ raw_secret | ansible.builtin.password_hash('sha512') }}"
flat_list: "{{ nested_ips | community.general.json_query('[*].ip') }}"

# Lookup plugin FQCN
db_pass: "{{ lookup('community.hashi_vault.hashi_vault', 'secret=kv/data/db:password') }}"

# Inventory plugin FQCN (inside inventory/aws_ec2.yml)
plugin: amazon.aws.aws_ec2
```

> [!NOTE]
> Even `ansible.builtin.set_fact`, `ansible.builtin.import_tasks`, `ansible.builtin.include_role`, and `ansible.builtin.meta` have FQCNs. Using `fqcn[action-core]` guarantees consistent, unambiguous YAML across the entire codebase.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Building Publishing and Hosting Custom Collections](./04-Building-Publishing-and-Hosting-Custom-Collections.md) | [Index](../../../README.md) | [06 - Private Galaxy Servers and Red Hat Automation Hub →](./06-Private-Galaxy-Servers-and-Red-Hat-Automation-Hub.md) |
