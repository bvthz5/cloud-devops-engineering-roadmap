# Chapter 41 — Ansible and Configuration Management

---

## ⚡ Chapter 41: Core Questions & Answers

### Q1. What is configuration management?

**Difficulty:** Beginner | **Answer:** **Configuration management (CM)** is the automated engineering practice of installing packages, writing configuration files, managing system users, and enforcing consistent OS/application states across fleets of servers—preventing **configuration drift** caused by manual SSH tweaks.

- **Key Capabilities:**
  - **Consistency Across Environments:** Guarantees every web, database, or Kubernetes node matches an identical, auditable baseline.
  - **Idempotency:** Running the same automation 1 time or 100 times produces the exact same end state without breaking already-configured services.
  - **Scale:** Patch or reconfigure 500 Linux/Windows hosts in parallel with one command instead of logging into servers individually.

---

### Q2. What is Ansible architecture (agentless push over SSH/WinRM)?

**Difficulty:** Beginner | **Answer:** **Ansible** uses an **agentless, push-based architecture** where a single **Control Node** connects over standard **SSH** (Linux/network devices) or **WinRM/PowerShell** (Windows) to **Managed Nodes**, pushes tiny temporary Python modules, executes them, and removes them—requiring **zero background agents or daemons** on target hosts.

```text
┌─────────────────────────────┐
│       Control Node          │  (Linux/macOS/WSL + Python + Ansible)
│  - Playbooks (.yml)         │
│  - Inventory (hosts)        │
│  - Roles / Vault Secrets    │
└──────────────┬──────────────┘
               │ Push via SSH (Port 22) / WinRM (5985/5986)
     ┌─────────┼─────────┐
     ▼         ▼         ▼
┌─────────┐ ┌─────────┐ ┌─────────┐
│ Web-01  │ │ Web-02  │ │ DB-01   │   Managed Nodes
│ (Linux) │ │ (Linux) │ │ (Linux) │   (No Ansible agent required; Python only)
└─────────┘ └─────────┘ └─────────┘
```

- **Why Agentless Push Matters:**
  - Zero agent installation, zero agent upgrade headaches, and zero open custom ports on managed servers (only standard SSH/WinRM or AWS SSM Session Manager).

---

### Q3. How do the Control Node and Managed Nodes interact?

**Difficulty:** Beginner | **Answer:** During execution, the **Control Node** compiles each playbook task into a self-contained Python (or PowerShell) module, opens an **SSH/WinRM** session to each **Managed Node**, transfers the module to a temporary directory (`~/.ansible/tmp`), executes it, reads back structured JSON results (`ok`, `changed`, `failed`), and deletes the temporary module.

- **Execution Flow Per Task:**
  1. **Fact Gathering (optional `setup` module):** Collects OS, IP, CPU, memory, and disk metadata from managed nodes.
  2. **Parallel Forks:** By default, Ansible processes `forks = 5` hosts concurrently (tunable in `ansible.cfg` to 20–50+ for large fleets), using SSH `ControlPersist` multiplexing for speed.
  3. **Privilege Escalation (`become: true`):** Logs in as a standard user (`ansible` or `ubuntu`) and escalates via `sudo` only for tasks requiring root privileges.

---

### Q4. How do static and dynamic Ansible inventories work?

**Difficulty:** Intermediate | **Answer:** An **Ansible inventory** defines the target hosts, logical groups, and connection variables. **Static inventories** are manually maintained INI or YAML files for fixed hosts, whereas **dynamic inventories** use cloud plugins (`aws_ec2`, `azure_rm`, `gcp_compute`) to query cloud APIs at runtime and automatically group ephemeral VMs by tags, VPC, or region.

```ini
# Static Inventory (inventory.ini)
[web]
web01.example.com ansible_host=10.0.1.10
web02.example.com ansible_host=10.0.1.11

[db]
db01.example.com ansible_host=10.0.2.20

[prod:children]
web
db

[prod:vars]
ansible_user=ubuntu
ansible_ssh_private_key_file=~/.ssh/prod_ed25519
```

- **Why Dynamic Inventories Are Essential in Cloud:** Auto-scaling groups and Terraform-managed VMs constantly change IP addresses; dynamic plugins keep host lists 100% accurate without manual file edits.

---

### Q5. How do Ansible ad-hoc commands work?

**Difficulty:** Beginner | **Answer:** **Ansible ad-hoc commands** run a single Ansible module directly from the CLI against an inventory target group (`ansible <pattern> -m <module> -a "<args>"`)—ideal for quick diagnostics, one-off restarts, or gathering system info without writing a full playbook.

```bash
# Check SSH + Python connectivity across all hosts
ansible all -i inventory.ini -m ping

# Inspect disk space across web servers
ansible web -i inventory.ini -m command -a "df -h"

# Restart nginx with sudo privilege escalation
ansible web -i inventory.ini -b -m service -a "name=nginx state=restarted"

# Gather OS & IP facts for db hosts
ansible db -i inventory.ini -m setup -a "filter=ansible_distribution*"
```

---

### Q6. How are Ansible playbooks and idempotent tasks written?

**Difficulty:** Intermediate | **Answer:** **Ansible playbooks** are declarative YAML files mapping host groups (`hosts:`) to ordered lists of **tasks**, where each task invokes a built-in **idempotent module** (`apt`, `copy`, `template`, `service`, `user`) instead of raw shell commands so re-running the playbook only applies changes when drift exists.

```yaml
---
- name: Configure NGINX web servers
  hosts: web
  become: true

  tasks:
    - name: Ensure nginx is installed
      ansible.builtin.apt:
        name: nginx
        state: present
        update_cache: true

    - name: Deploy hardened nginx configuration
      ansible.builtin.template:
        src: templates/nginx.conf.j2
        dest: /etc/nginx/nginx.conf
        owner: root
        group: root
        mode: "0644"
        validate: "nginx -t -c %s"
      notify: Reload nginx

    - name: Ensure nginx is enabled and running
      ansible.builtin.service:
        name: nginx
        state: started
        enabled: true

  handlers:
    - name: Reload nginx
      ansible.builtin.service:
        name: nginx
        state: reloaded
```

- **Avoiding Non-Idempotent `shell`/`command`:** Only use `shell`/`command` when no native module exists, and always pair them with `creates:`, `removes:`, or `changed_when:` so Ansible accurately tracks whether a change occurred.

---

### Q7. How do Ansible variables, precedence, and gathered facts work?

**Difficulty:** Intermediate | **Answer:** **Ansible variables** customize tasks across environments and hosts, **gathered facts** (`ansible_facts`) automatically expose target system hardware/OS/network properties discovered at runtime, and **variable precedence** resolves conflicts across 22 ordered levels—where command-line `-e` extra vars always win.

- **Simplified Precedence Order (Lowest → Highest):**
  1. Role `defaults/main.yml` (lowest—easy to override)
  2. Inventory group/host `vars` (`group_vars/`, `host_vars/`)
  3. Playbook `vars:` / `vars_files:`
  4. `set_fact` / `register` runtime variables
  5. Role `vars/main.yml`
  6. CLI `--extra-vars` (`-e "env=prod"`) — **highest priority**
- **Using Gathered Facts:**
  - `ansible_facts['os_family']` (e.g., `"Debian"` vs `"RedHat"`), `ansible_facts['default_ipv4']['address']`, `ansible_facts['processor_vcpus']` let a single playbook adapt package names or worker counts dynamically per host.

---

### Q8. How do Jinja2 templates (`template` module) work in Ansible?

**Difficulty:** Intermediate | **Answer:** The **`ansible.builtin.template`** module processes **`.j2` Jinja2 template files** on the Control Node—substituting variables (`{{ var }}`), conditionals (`{% if %}`), and loops (`{% for %}`)—and writes the rendered configuration file onto each Managed Node atomically.

```jinja2
{# templates/nginx.conf.j2 #}
worker_processes {{ ansible_facts['processor_vcpus'] | default(2) }};

events {
    worker_connections {{ nginx_worker_connections | default(1024) }};
}

http {
    upstream app_backend {
    {% for host in groups['app_servers'] %}
        server {{ hostvars[host]['ansible_facts']['default_ipv4']['address'] }}:{{ app_port }};
    {% endfor %}
    }

    server {
        listen 80;
        location / {
            proxy_pass http://app_backend;
        }
    }
}
```

- **Safety Tip:** Use `validate: "nginx -t -c %s"` or `visudo -cf %s` inside `template` tasks so Ansible validates syntax *before* overwriting the live production file.

---

### Q9. How do Ansible roles organize reusable automation?

**Difficulty:** Intermediate | **Answer:** **Ansible Roles** standardize playbooks into a predictable directory layout (`tasks/`, `handlers/`, `templates/`, `files/`, `vars/`, `defaults/`, `meta/`) so teams can share, version, and compose clean infrastructure components via **Ansible Galaxy** or private Git repositories.

```text
roles/
└── nginx/
    ├── defaults/main.yml   # Low-priority default variables (meant to be overridden)
    ├── files/              # Static files copied verbatim
    ├── handlers/main.yml   # Service reload/restart handlers
    ├── meta/main.yml       # Role dependencies & metadata
    ├── tasks/main.yml      # Entrypoint task list
    ├── templates/          # Jinja2 .j2 configuration templates
    └── vars/main.yml       # High-priority internal role constants
```

```yaml
# Consuming roles in a playbook
- hosts: web
  become: true
  roles:
    - role: common_hardening
    - role: nginx
      vars:
        nginx_worker_connections: 2048
```

---

### Q10. How does Ansible Vault encrypt sensitive secrets?

**Difficulty:** Intermediate | **Answer:** **Ansible Vault** encrypts sensitive files (like `group_vars/prod/vault.yml`) or individual YAML string values using **AES-256 symmetric encryption**, allowing encrypted secrets to be safely committed to Git and decrypted solely in memory at runtime via a vault password file or prompt.

```bash
# Create an encrypted secrets file
ansible-vault create group_vars/prod/vault.yml

# Encrypt a single inline variable (keeps variable names readable in Git diffs!)
ansible-vault encrypt_string 'SuperSecretDBPass!' --name 'vault_db_password'

# Run playbook supplying password file (e.g., injected by CI/CD)
ansible-playbook site.yml --vault-password-file ~/.vault_pass.txt
```

- **Best Practice (`vault_` Prefix Pattern):** Store non-sensitive defaults in `vars.yml`, encrypted secrets in `vault.yml` with a `vault_` prefix (`vault_db_password`), and map `db_password: "{{ vault_db_password }}"` in `vars.yml`—making secret references searchable while keeping plaintext out of Git. Paired with `no_log: true` on sensitive tasks, passwords never appear in stdout logs.

---

### Q11. How do Ansible handlers (`notify` / `listen`) work?

**Difficulty:** Intermediate | **Answer:** **Handlers** are special conditional tasks triggered *only* when a notifying task reports a **`changed`** state—running **once at the very end of the play** (even if notified by five different tasks) to prevent unnecessary service restarts when configs haven't changed.

```yaml
tasks:
  - name: Update TLS certificate
    ansible.builtin.copy:
      src: server.crt
      dest: /etc/ssl/certs/server.crt
    notify: Restart web stack

  - name: Update nginx vhost
    ansible.builtin.template:
      src: vhost.conf.j2
      dest: /etc/nginx/conf.d/app.conf
    notify: Restart web stack

handlers:
  - name: Reload nginx service
    ansible.builtin.service:
      name: nginx
      state: reloaded
    listen: Restart web stack   # Multiple handlers can subscribe to one topic
```

- **Key Behavior:** If a task fails midway through a play, pending handlers won't run unless `--force-handlers` is passed; if you need a handler to run immediately before subsequent tasks (like waiting for a restarted DB), insert `- ansible.builtin.meta: flush_handlers`.

---

### Q12. How are Ansible and Terraform combined effectively?

**Difficulty:** Intermediate | **Answer:** **Terraform** excels at **Day-0/Day-1 infrastructure provisioning** (VPCs, subnets, IAM, load balancers, VMs, managed DBs with state tracking), while **Ansible** excels at **Day-1/Day-2 OS & application configuration** inside VMs (packages, hardening, systemd units, patching). Using each for its strength avoids brittle `remote-exec` provisioners in Terraform.

| Responsibility | Terraform (Provisioning) | Ansible (Configuration) |
| :--- | :--- | :--- |
| **Primary Domain** | Cloud APIs (VPCs, VMs, RDS, EKS/AKS, DNS, IAM) | Inside the OS (packages, sysctl, users, nginx, systemd) |
| **State Model** | Explicit state file (`terraform.tfstate`) | Stateless / inspects live host state during run |
| **Best Integration Pattern** | Outputs infra metadata / tags VMs cleanly | Discovers VMs via dynamic inventory (`aws_ec2` / `azure_rm`) |
| **Anti-Pattern to Avoid** | Embedding huge bash/Ansible `local-exec` inside `.tf` | Trying to manage complex VPC/IAM dependency graphs in Ansible |

---

### Q13. What does an end-to-end infrastructure provisioning + configuration workflow look like?

**Difficulty:** Advanced | **Answer:** A clean end-to-end workflow separates **Terraform provisioning** and **Ansible configuration** into sequential pipeline stages connected via **cloud tags + dynamic inventory** (or **Packer golden images** built by Ansible and deployed by Terraform).

```text
1. Git Push to main
        │
        ▼
2. CI Stage 1: Terraform Plan & Apply
   ├── Provisions VPC, Security Groups, EC2/Azure VMs, Load Balancer
   └── Tags instances: Role=webserver, Env=prod
        │
        ▼
3. CI Stage 2: Wait for Cloud-Init / SSH (or SSM) Readiness
        │
        ▼
4. CI Stage 3: Ansible Playbook Execution
   ├── Dynamic inventory (`aws_ec2` / `azure_rm`) discovers instances tagged Env=prod
   ├── Decrypts secrets (Ansible Vault / Cloud Secret Manager)
   └── Hardens OS, configures app/monitoring agents, starts services
        │
        ▼
5. CI Stage 4: Smoke Test & Health Check (HTTP 200 via Load Balancer)
```

- **Alternative Immutable Pattern:** Run **Ansible inside Packer** beforehand to bake a pre-hardened golden AMI/Azure Image, and let **Terraform** deploy Auto Scaling Groups/VMSS straight from that image—reducing boot-time configuration to seconds.
