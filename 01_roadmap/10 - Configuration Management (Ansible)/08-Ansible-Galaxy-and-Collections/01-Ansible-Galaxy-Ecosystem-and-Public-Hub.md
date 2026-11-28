# 01 - Ansible Galaxy Ecosystem & Public Hub

Prior to Ansible 2.10, thousands of third-party modules—covering AWS, Cisco, VMware, Kubernetes, Windows, and Linux—were shipped inside a single monolithic `ansible` repository. Release bottlenecks became unsustainable: fixing a single AWS EC2 bug required waiting months for the next core Ansible release.

To solve this, Ansible decoupled the execution engine (**`ansible-core`**) from content distribution (**Ansible Collections**), centered around **Ansible Galaxy** (`galaxy.ansible.com`)—the official public hub for sharing, versioning, and discovering reusable Ansible Roles and Collections.

---

## 🏗️ 1. The Decoupled Ansible Ecosystem Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                       MODERN ANSIBLE CONTENT DISTRIBUTION ARCHITECTURE                   │
│                                                                                          │
│  ┌───────────────────────────────────────┐    ┌───────────────────────────────────────┐  │
│  │        PUBLIC / UPSTREAM HUBS         │    │      ENTERPRISE / PRIVATE HUBS        │  │
│  │  • galaxy.ansible.com (Galaxy NG v3)  │    │  • Red Hat Automation Hub (Certified) │  │
│  │  • GitHub / GitLab Collection Repos   │    │  • Private Automation Hub (Pulp)      │  │
│  └──────────────────┬────────────────────┘    └──────────────────┬────────────────────┘  │
│                     │ HTTPS / Galaxy v3 API                      │ Token / mTLS          │
│                     └─────────────────────┬──────────────────────┘                       │
│                                           ▼                                              │
│                       ┌───────────────────────────────────────┐                          │
│                       │     ansible-galaxy CLI / Builder      │                          │
│                       │  install | list | verify | download   │                          │
│                       └───────────────────┬───────────────────┘                          │
│                                           ▼                                              │
│  ┌────────────────────────────────────────────────────────────────────────────────────┐  │
│  │                    CONTROL NODE / EXECUTION ENVIRONMENT (EE)                       │  │
│  │  ┌────────────────────────┐   ┌─────────────────────────────────────────────────┐  │  │
│  │  │     ansible-core       │   │  Installed Collections (~/.ansible/collections) │  │  │
│  │  │  • Engine & CLI tools  │   │  • amazon.aws          • kubernetes.core        │  │  │
│  │  │  • ansible.builtin     │   │  • ansible.posix       • community.general      │  │  │
│  │  │  • Jinja2 & Plugin API │   │  • community.crypto    • acme.platform          │  │  │
│  │  └────────────────────────┘   └─────────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📦 2. `ansible-core` vs. `ansible` Community Package vs. Galaxy

Understanding package boundaries prevents bloated Execution Environments and dependency conflicts:

| Package / Artifact | Contents | Release Cadence | Enterprise Recommendation |
| :--- | :--- | :--- | :--- |
| **`ansible-core`** | Core engine (`ansible-playbook`, `ansible-galaxy`, `ansible-vault`) + ~70 `ansible.builtin` plugins | Every 6 months (18-month support) | **Always pin `ansible-core`** in Execution Environments and CI runners. |
| **`ansible` (PyPI meta-pkg)** | `ansible-core` + 100+ pre-bundled community collections (~400 MB uncompressed) | Monthly minor releases | Convenient for laptops; **avoid in production EEs** (huge attack surface & slow builds). |
| **Standalone Galaxy Collections** | Individual `namespace.collection` packages installed explicitly via `requirements.yml` | Independent per vendor/maintainer | **Best practice**: install only the exact collections your playbooks require. |

---

## 🏷️ 3. Content Trust Tiers in the Galaxy Ecosystem

Not every collection on `galaxy.ansible.com` carries the same maintenance SLA or security review:

| Content Tier | Hosted On | Examples | Support & Security Posture |
| :--- | :--- | :--- | :--- |
| **Core Built-ins** | Bundled with `ansible-core` | `ansible.builtin` | Officially maintained by the core Ansible engineering team. |
| **Red Hat Certified** | Red Hat Automation Hub (`console.redhat.com`) | `ansible.posix`, `amazon.aws`, `kubernetes.core`, `cisco.ios`, `redhat.rhel_system_roles` | Jointly supported by Red Hat and technology partners; cryptographically signed. |
| **Red Hat Validated** | Red Hat Automation Hub | `infra.controller_configuration`, `redhat.cop` | Opinionated, Red Hat–reviewed operational patterns (e.g., AAP Configuration-as-Code). |
| **Community Maintained** | Public Ansible Galaxy (`galaxy.ansible.com`) | `community.general`, `community.docker`, `community.postgresql`, `geerlingguy.*` | High quality in major namespaces, but no commercial SLA; always audit and pin versions. |

---

## 💻 4. Mastering the `ansible-galaxy` CLI

The `ansible-galaxy` CLI manages both **collections** (modern packaging format) and legacy standalone **roles**.

### Discovering & Inspecting Collections

```bash
# Search Galaxy for Kubernetes collections (Galaxy NG v3 API)
ansible-galaxy collection list

# Install a single collection (latest compatible version)
ansible-galaxy collection install community.postgresql

# Install an exact version into a project-local directory
ansible-galaxy collection install amazon.aws:==8.2.1 -p ./collections

# Upgrade an already installed collection in place
ansible-galaxy collection install ansible.posix --upgrade

# Verify installed collection checksums against the upstream hub
ansible-galaxy collection verify ansible.posix --server https://galaxy.ansible.com/api/

# Inspect all plugins and modules inside an installed collection
ansible-doc -l community.general | head -n 20
ansible-doc ansible.posix.sysctl
```

### Managing Legacy Standalone Roles

```bash
# Search public roles by keyword and platform
ansible-galaxy role search nginx --platforms Ubuntu

# Inspect detailed role metadata (author, GitHub stars, supported OSes, dependencies)
ansible-galaxy role info geerlingguy.nginx

# Install a role into ./roles
ansible-galaxy role install geerlingguy.nginx,3.1.4 -p ./roles

# List installed roles and their versions across configured ROLES_PATH
ansible-galaxy role list

# Remove an installed role
ansible-galaxy role remove geerlingguy.nginx
```

---

## 📂 5. Default Search Paths & Resolution Order

When Ansible executes a playbook, it searches for collections and roles in a strict precedence order controlled by `ansible.cfg` or environment variables:

```ini
# ansible.cfg
[defaults]
# Project-local directories take precedence over user and system paths
collections_path = ./collections:~/.ansible/collections:/usr/share/ansible/collections
roles_path       = ./roles:~/.ansible/roles:/etc/ansible/roles
```

1. **Adjacent `collections/` directory** next to the executing playbook (`./collections/ansible_collections/<namespace>/<name>/`).
2. **`ANSIBLE_COLLECTIONS_PATH`** environment variable (colon-separated list).
3. **`collections_path`** in `ansible.cfg`.
4. **User default**: `~/.ansible/collections`.
5. **System default**: `/usr/share/ansible/collections`.

> [!IMPORTANT]
> **Galaxy NG API Transition:** In late 2023, `galaxy.ansible.com` migrated to **Galaxy NG** (powered by Pulp). Legacy Ansible versions (`< 2.13`) that do not properly follow v3 API endpoints frequently fail with HTTP 404 or pagination errors when resolving collections. Always run `ansible-core >= 2.15` for full Galaxy NG v3 compatibility.

---

## 🔐 6. Supply-Chain Hygiene When Consuming Public Content

Pulling unpinned community collections directly into production introduces supply-chain risk because Ansible modules execute arbitrary Python on your control node and target hosts:

1. **Always pin exact versions** (`==x.y.z`) in `requirements.yml` rather than floating `*` ranges.
2. **Audit before upgrading:** Read the collection's `CHANGELOG.rst` and diff `plugins/` between versions before bumping production pins.
3. **Mirror internally:** In regulated enterprises, disallow direct internet egress from control nodes to `galaxy.ansible.com`; mirror approved versions through a Private Automation Hub or internal artifact repository.
4. **Separate roles from collections:** Prefer collections over standalone legacy roles because collections bundle matching `module_utils`, custom plugins, semantic versioning, and `MANIFEST.json` SHA-256 integrity manifests.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (07-Ansible-Vault-and-Secret-Management)](../07-Ansible-Vault-and-Secret-Management/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Ansible Collections Namespace Collection Name Structure →](./02-Ansible-Collections-Namespace-Collection-Name-Structure.md) |
