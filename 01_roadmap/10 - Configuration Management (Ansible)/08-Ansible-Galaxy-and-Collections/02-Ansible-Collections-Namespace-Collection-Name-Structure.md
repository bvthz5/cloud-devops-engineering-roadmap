# 02 - Ansible Collections Architecture (`namespace.collection`)

An **Ansible Collection** is a standardized, versioned distribution unit for all forms of Ansible content—modules, plugins, roles, playbooks, documentation, and test suites—packaged under a globally unique two-part identifier: **`<namespace>.<collection_name>`**.

Examples:
- `ansible.builtin` — Core modules shipped inside `ansible-core`
- `ansible.posix` — POSIX OS utilities (`sysctl`, `authorized_key`, `mount`, `firewalld`)
- `amazon.aws` — Official AWS cloud modules & `aws_ec2` dynamic inventory plugin
- `acme.platform` — An enterprise's internal platform engineering collection

---

## 🗂️ 1. Complete Anatomy of a Collection Directory

Every Ansible collection follows a strict filesystem contract. Deviating from this hierarchy causes the Ansible plugin loader to silently skip modules or roles.

```text
acme/
└── platform/                           # Installed at: ansible_collections/acme/platform/
    ├── galaxy.yml                      # REQUIRED: Collection metadata, version, dependencies
    ├── README.md                       # Collection overview rendered on Galaxy / PAH
    ├── CHANGELOG.rst                   # Release history (generated via antsibull-changelog)
    ├── LICENSE                         # SPDX license file (e.g., Apache-2.0, GPL-3.0-or-later)
    ├── meta/
    │   └── runtime.yml                 # REQUIRED for modern collections: requires_ansible & redirects
    ├── plugins/                        # All Python extensions live here
    │   ├── modules/                    # Custom Ansible modules (executed on managed nodes)
    │   │   └── service_health.py
    │   ├── module_utils/               # Shared Python libraries imported by modules
    │   │   └── http_client.py
    │   ├── action/                     # Controller-side action plugins wrapping modules
    │   ├── inventory/                  # Dynamic inventory plugins (e.g., cmdb_hosts.py)
    │   ├── filter/                     # Custom Jinja2 filters (e.g., net_helpers.py)
    │   ├── lookup/                     # Controller-side data lookups (Vault, APIs)
    │   ├── callback/                   # Output/telemetry plugins (JSON, Slack, ARA)
    │   ├── connection/                 # Custom transports (SSH, kubectl, winrm)
    │   ├── vars/                       # Dynamic variable injection plugins
    │   └── doc_fragments/              # Reusable DOCUMENTATION snippets for modules
    ├── roles/                          # Reusable Ansible roles inside the collection
    │   └── edge_proxy/
    │       ├── defaults/main.yml
    │       ├── handlers/main.yml
    │       ├── meta/main.yml
    │       ├── tasks/main.yml
    │       └── templates/nginx.conf.j2
    ├── playbooks/                      # Shareable playbooks invoked as acme.platform.deploy
    │   └── deploy_edge.yml
    ├── docs/                           # Additional RST/Markdown documentation
    ├── changelogs/
    │   └── changelog.yaml              # Structured fragments for antsibull-changelog
    └── tests/                          # ansible-test sanity, unit, and integration tests
        ├── unit/
        ├── integration/targets/
        └── sanity/ignore-2.16.txt
```

### Naming Constraints

Both `namespace` and `collection_name` MUST adhere to strict Python identifier rules so `ansible_collections.<namespace>.<collection_name>` can be imported as a Python package:
- Lowercase ASCII letters (`a-z`), digits (`0-9`), and underscores (`_`) only.
- **No hyphens (`-`)** — `acme-platform` is illegal; use `acme_platform`.
- Cannot start with a digit or underscore, and cannot be a Python reserved keyword (`import`, `class`, `global`).

---

## 📋 2. Core Metadata Files Explained

### A. `galaxy.yml` (Build & Publishing Manifest)

`galaxy.yml` is the source-of-truth descriptor used by `ansible-galaxy collection build`:

```yaml
---
namespace: acme
name: platform
version: 1.4.2
readme: README.md
authors:
  - Platform Engineering Team <platform@acme.example>
description: Enterprise Linux baseline, edge proxy, and observability automation for ACME Corp.
license_file: LICENSE
tags:
  - linux
  - infrastructure
  - security
  - nginx
dependencies:
  ansible.posix: ">=1.5.4,<2.0.0"
  community.general: ">=8.0.0,<10.0.0"
repository: https://github.com/acme-corp/ansible-collection-platform
documentation: https://docs.acme.example/ansible/platform
homepage: https://acme.example
issues: https://github.com/acme-corp/ansible-collection-platform/issues
build_ignore:
  - "*.tar.gz"
  - ".git"
  - ".github"
  - ".venv"
  - "tests/output"
  - "__pycache__"
  - "*.pyc"
```

### B. `meta/runtime.yml` (Compatibility & Plugin Routing)

`meta/runtime.yml` controls which versions of `ansible-core` can load the collection and provides graceful module renames, redirects, and deprecations without breaking existing user playbooks:

```yaml
---
requires_ansible: ">=2.15.0"

plugin_routing:
  modules:
    # Seamlessly redirect a renamed module so old playbooks keep working
    nginx_health:
      redirect: acme.platform.service_health
      deprecation:
        removal_version: "2.0.0"
        warning_text: "Use acme.platform.service_health instead."

    # Tombstone a permanently removed module with an actionable error message
    legacy_firewall:
      tombstone:
        removal_version: "1.0.0"
        warning_text: "Removed in 1.0.0; migrate to ansible.posix.firewalld."

action_groups:
  # Allow play-level module_defaults: { group/acme.platform.api: { api_url: ... } }
  api:
    - service_health
    - inventory_sync
```

> [!TIP]
> Defining **`action_groups`** in `meta/runtime.yml` allows playbook authors to apply `module_defaults` to every module in your collection at once—just like `group/aws` in `amazon.aws`!

---

## 🔐 3. Build Artifacts: `MANIFEST.json` & `FILES.json`

When `ansible-galaxy collection build` packages a collection into `acme-platform-1.4.2.tar.gz`, it removes `galaxy.yml` from the tarball and synthesizes two tamper-evident JSON files:

| Generated File | Purpose | Security Role |
| :--- | :--- | :--- |
| **`MANIFEST.json`** | Stores parsed `collection_info` (namespace, name, version, dependencies) + SHA-256 hash of `FILES.json` | Signed by GPG in enterprise hubs; anchors verification. |
| **`FILES.json`** | Lists every file and directory in the collection with its exact SHA-256 checksum (`chksum_sha256`) | Used by `ansible-galaxy collection verify` to detect local drift or tampering. |

```json
{
  "collection_info": {
    "namespace": "acme",
    "name": "platform",
    "version": "1.4.2",
    "dependencies": {
      "ansible.posix": ">=1.5.4,<2.0.0"
    }
  },
  "file_manifest_file": {
    "name": "FILES.json",
    "ftype": "file",
    "chksum_type": "sha256",
    "chksum_sha256": "9b74c9897bac770ffc029102a200c5de...",
    "format": 1
  },
  "format": 1
}
```

---

## 🧩 4. Invoking Collection Content in Playbooks

Once installed inside `ansible_collections/acme/platform/`, every asset type is referenced using its FQCN:

```yaml
---
- name: Configure ACME Edge Nodes
  hosts: edge_proxies
  become: true
  module_defaults:
    group/acme.platform.api:
      timeout: 15
      validate_certs: true
  roles:
    - role: acme.platform.edge_proxy
      vars:
        edge_proxy_listen_port: 443
  tasks:
    - name: Verify service endpoint health using collection module
      acme.platform.service_health:
        url: "https://{{ inventory_hostname }}/healthz"
        expected_status: 200
      register: health_result

    - name: Normalize CIDR list using collection filter plugin
      ansible.builtin.debug:
        msg: "{{ allowed_cidrs | acme.platform.normalize_cidrs }}"
```

And collection-packaged playbooks can be run directly from the CLI without knowing their filesystem path:

```bash
ansible-playbook -i inventory/prod.yml acme.platform.deploy_edge
```

---

## 🔍 5. How Ansible's Python Import Loader Finds Collection Code

Inside a custom module (`plugins/modules/service_health.py`), importing shared helpers from `plugins/module_utils/` uses the virtual `ansible_collections` root namespace:

```python
from ansible.module_utils.basic import AnsibleModule
from ansible_collections.acme.platform.plugins.module_utils.http_client import (
    probe_endpoint,
)
```

Notice that `ansible_collections` is injected dynamically by Ansible's `AnsibleCollectionConfig` import hook (`sys.meta_path`)—meaning you do **not** create `__init__.py` files at `ansible_collections/` or `ansible_collections/acme/`! Placing stray `__init__.py` files in parent directories can actually break multi-path collection resolution across `./collections` and `/usr/share/ansible/collections`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Ansible Galaxy Ecosystem and Public Hub](./01-Ansible-Galaxy-Ecosystem-and-Public-Hub.md) | [Index](../../../README.md) | [03 - Managing Dependencies with requirements yml →](./03-Managing-Dependencies-with-requirements-yml.md) |
