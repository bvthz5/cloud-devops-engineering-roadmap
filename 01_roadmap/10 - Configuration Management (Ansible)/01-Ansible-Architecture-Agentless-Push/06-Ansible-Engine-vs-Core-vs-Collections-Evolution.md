# 06 - Ansible Engine vs. `ansible-core` vs. Collections Evolution

Understanding how Ansible is packaged and distributed saves teams from broken CI builds, conflicting module versions, and outdated OS repository installations. Between Ansible 2.9 and modern Ansible 2.15+, the project underwent its largest architectural transformation: decoupling the core execution engine from thousands of vendor and cloud modules.

---

## 1. Historical Packaging Evolution (2.9 Monolith to Modular Collections)

Prior to **Ansible 2.10** (2020), the single `ansible/ansible` GitHub repository shipped the core engine **plus** over 3,500 modules for AWS, Azure, Cisco, VMware, Docker, PostgreSQL, and more. Every cloud provider bug fix was bottlenecked behind Ansible's twice-yearly core release cycle.

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                 ANSIBLE PACKAGING EVOLUTION TIMELINE                         │
│                                                                              │
│  Ansible <= 2.9 (Monolith)                                                   │
│  └── Single 'ansible' package: Engine + ~3,500 bundled modules               │
│                                                                              │
│  Ansible 2.10 (Transition Split)                                             │
│  ├── 'ansible-base' 2.10 (Minimal core engine + ansible.builtin)             │
│  └── 'ansible' 2.10      (Community bundle = ansible-base + collections)     │
│                                                                              │
│  Ansible 2.11+ / Modern Era (Standardized)                                   │
│  ├── 'ansible-core' 2.15–2.18+  (Lean CLI, parser, ansible.builtin ~70 mods) │
│  ├── 'ansible' 8.x–11.x         (Community meta-package: core + ~100 colls)  │
│  └── Execution Environments     (OCI container images via ansible-builder)   │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Comparing `ansible-core`, `ansible`, AWX & AAP

| Distribution | What It Contains | Versioning Scheme | Best Used For |
| :--- | :--- | :--- | :--- |
| **`ansible-core`** | Core engine, CLI binaries (`ansible`, `ansible-playbook`, `ansible-vault`, `ansible-galaxy`), and **`ansible.builtin`** (~70 foundational modules: `copy`, `template`, `apt`, `dnf`, `file`, `user`, `command`, `uri`). | `2.16.x`, `2.17.x`, `2.18.x` | **Production CI/CD & Enterprise teams** that explicitly pin only the exact collections they need (`collections/requirements.yml`). Minimal attack surface & fast installs (~30MB). |
| **`ansible`** *(Community Package)* | Pulls in `ansible-core` as a dependency + **~100 curated community collections** (`amazon.aws`, `community.general`, `ansible.posix`, `kubernetes.core`, `cisco.ios`, etc.). | `9.x`, `10.x`, `11.x` | Developer laptops, quick prototyping, and labs where batteries-included convenience beats minimal size (~450MB installed). |
| **AWX** *(Upstream OSS)* | Open-source web UI, REST API, RBAC, credential vault, and Kubernetes-based job execution engine for Ansible. | Calendar/SemVer (`24.x`) | Self-hosted community automation portal (fast-moving upstream; not enterprise-SLA backed). |
| **Red Hat AAP** *(Ansible Automation Platform)* | Commercial enterprise suite: Automation Controller (downstream of AWX), Private Automation Hub, Event-Driven Ansible (EDA), and supported Certified Collections. | `2.4`, `2.5` | Regulated enterprises requiring RBAC, compliance auditing, Red Hat SLA support, and signed certified content. |

---

## 3. Inside an Ansible Collection & FQCN Routing

A **Collection** is the universal packaging format for distributing Ansible modules, plugins, roles, and playbooks independently of `ansible-core`.

### Fully Qualified Collection Names (FQCN)
Always use 3-part FQCNs (`<namespace>.<collection>.<plugin_name>`) in modern playbooks to eliminate ambiguity and avoid deprecation warnings:

| Short Legacy Name | Modern FQCN | Collection Source |
| :--- | :--- | :--- |
| `apt` | `ansible.builtin.apt` | Built into `ansible-core` |
| `template` | `ansible.builtin.template` | Built into `ansible-core` |
| `authorized_key` | `ansible.posix.authorized_key` | `ansible.posix` collection |
| `synchronize` | `ansible.posix.synchronize` | `ansible.posix` collection |
| `ufw` | `community.general.ufw` | `community.general` collection |
| `ec2_instance` | `amazon.aws.ec2_instance` | `amazon.aws` collection |
| `docker_container` | `community.docker.docker_container` | `community.docker` collection |

### Standard Collection Directory Layout
```text
collections/ansible_collections/amazon/aws/
├── galaxy.yml                 # Collection metadata, version, dependencies
├── meta/
│   └── runtime.yml            # requires_ansible constraint & deprecated plugin redirects
├── plugins/
│   ├── inventory/             # Dynamic inventory plugins (e.g., aws_ec2.py)
│   ├── lookup/                # Lookup plugins (e.g., aws_secret.py)
│   ├── modules/               # Actionable Python modules (e.g., ec2_instance.py)
│   └── filter/                # Custom Jinja2 filters
├── roles/                     # Bundled reusable roles
└── docs/
```

### Pinning Collections Deterministically (`collections/requirements.yml`)
Never rely on globally installed collections that drift across developer laptops. Commit a pinned manifest:

```yaml
# collections/requirements.yml
---
collections:
  - name: ansible.posix
    version: "1.5.4"
  - name: community.general
    version: "9.5.0"
  - name: amazon.aws
    version: ">=8.0.0,<9.0.0"
  - name: https://git.internal.corp/platform/ansible-collection-secops.git
    type: git
    version: v2.3.1
```

Install into your project-local `./collections` directory (matching `collections_path = ./collections` in `ansible.cfg`):
```bash
ansible-galaxy collection install -r collections/requirements.yml -p ./collections
ansible-galaxy collection list
```

---

## 4. Modern Python Installation Best Practices on Control Nodes

**Avoid `sudo apt install ansible` or `sudo pip install ansible` globally!** OS distro packages ship years-old versions (e.g., Ubuntu 22.04 ships an older core), and global `pip` installs trigger PEP 668 `externally-managed-environment` errors or corrupt system Python tools.

### Option A: `pipx` (Best for Engineer Workstations)
`pipx` installs Ansible in an isolated virtual environment while exposing CLI binaries cleanly on your `$PATH`:
```bash
sudo apt update && sudo apt install -y pipx python3-venv
pipx ensurepath
# Install minimal ansible-core + inject extra Python SDKs (boto3, netaddr, jmespath)
pipx install --include-deps ansible-core==2.17.5
pipx inject ansible-core boto3 botocore netaddr jmespath hvac
```

### Option B: Project-Scoped `venv` (Best for Git Repos & CI/CD)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
```

Sample `requirements.txt` pinned for deterministic CI/CD runs:
```text
ansible-core==2.17.5
ansible-lint==24.9.2
boto3==1.35.30
netaddr==1.3.0
jmespath==1.0.1
```

### Option C: Execution Environments (EE) with `ansible-navigator` (Enterprise Standard)
Instead of installing Python dependencies directly onto CI runners or engineer laptops, package `ansible-core` + exact Python pip wheels + OS RPM/DEB libraries + Galaxy collections into an immutable OCI container image (`execution-environment.yml` built via `ansible-builder`) and run playbooks inside it with `ansible-navigator run site.yml --eei quay.io/myorg/ansible-ee:2.17`.

---

## 5. Control Node vs. Managed Node Python Compatibility Matrix

`ansible-core` enforces distinct Python version requirements for the Control Node (where the engine runs) versus Managed Nodes (where AnsiballZ modules run):

| `ansible-core` Version | Control Node Python | Managed Node Python |
| :--- | :--- | :--- |
| **2.15** | Python 3.9 – 3.11 | Python 2.7 or 3.5 – 3.11 |
| **2.16** | Python 3.10 – 3.12 | Python 2.7 or 3.6 – 3.12 |
| **2.17** | Python 3.10 – 3.12 | Python 3.7 – 3.12 *(Python 2.7 dropped!)* |
| **2.18** | Python 3.11 – 3.13 | Python 3.8 – 3.13 |

> **Upgrade Watch-Out:** Upgrading to `ansible-core >= 2.17` drops Python 2.7 managed-node support completely. If you still manage legacy CentOS 7 or RHEL 7 hosts, ensure Python 3 (`/usr/bin/python3`) is installed on those targets and set `ansible_python_interpreter: /usr/bin/python3`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - SSH Key Management Sudo and Privilege Escalation](./05-SSH-Key-Management-Sudo-and-Privilege-Escalation.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
