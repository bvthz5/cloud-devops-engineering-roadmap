# 03 - Managing Dependencies with `requirements.yml`

Unpinned infrastructure dependencies are a silent source of production outages. If a playbook installs "whatever is latest" on Galaxy during a Monday deployment, a major version bump in `community.general` or `amazon.aws` can drop deprecated module parameters or alter default return structures overnight.

**`requirements.yml`** acts as Ansible's declarative dependency manifest (analogous to `package.json` or `requirements.txt`), allowing teams to version-pin collections and roles reproducibly across developer laptops, CI runners, Execution Environments, and AWX/AAP projects.

---

## 📜 1. Unified `requirements.yml` Structure (Collections + Roles)

A single `requirements.yml` file can declare **both** `collections:` and `roles:` sections—and can pull from Galaxy servers, private hubs, Git repositories, HTTP URLs, or local offline tarballs:

```yaml
---
collections:
  # 1. Exact version pin from default Galaxy / configured server_list (RECOMMENDED for prod)
  - name: ansible.posix
    version: "==1.5.4"

  # 2. Bounded SemVer range (allows patch updates, blocks breaking minor/major)
  - name: community.general
    version: ">=8.6.0,<9.0.0"

  # 3. Explicitly target a specific Galaxy / Private Automation Hub server
  - name: amazon.aws
    version: "8.2.1"
    source: https://hub.internal.acme.example/api/galaxy/content/rh-certified/

  # 4. Private Git repository pinned to an immutable tag or commit SHA
  - name: git@github.com:acme-corp/ansible-collection-platform.git
    type: git
    version: v1.4.2

  # 5. Monorepo subdirectory containing a collection (append #/subpath)
  - name: https://github.com/acme-corp/infra-monorepo.git#/collections/acme/netops
    type: git
    version: 9f3c1b2e4d8a7f6c5b4a3e2d1c0b9a8f7e6d5c4b

  # 6. Pre-built local or air-gapped tarball artifact
  - name: ./vendor/acme-security-2.1.0.tar.gz
    type: file

roles:
  # 7. Legacy Galaxy role with version pin
  - name: geerlingguy.docker
    version: "7.4.1"

  # 8. Git-hosted standalone role with explicit local rename
  - name: acme.node_exporter
    src: git+https://github.com/acme-corp/ansible-role-node-exporter.git
    scm: git
    version: v2.3.0
```

---

## 🔢 2. Semantic Versioning (SemVer) Constraint Operators

`ansible-galaxy` evaluates PEP 440 / SemVer version specifiers when resolving transitive dependencies:

| Specifier | Meaning | Production Suitability |
| :--- | :--- | :--- |
| `==1.5.4` or `1.5.4` | Exact version match only | **Gold standard for production** (100% deterministic builds). |
| `>=1.5.0,<2.0.0` | Any `1.x` starting at `1.5.0`, excluding breaking `2.0.0` | Ideal inside `galaxy.yml` `dependencies:` of reusable collections. |
| `>=2.0.0,!=2.1.3,<3.0.0` | Range excluding a known buggy release (`2.1.3`) | Useful when dodging a CVE or regression in an upstream patch. |
| `*` (or omitted) | Latest available stable version | **Avoid in production**; acceptable only in exploratory sandboxes. |

> [!WARNING]
> **Avoid `galaxy.yml` exact pins vs. `requirements.yml` exact pins:**
> Inside a shared collection's `galaxy.yml`, use **compatible ranges** (`>=1.5.0,<2.0.0`) so consumers don't hit unsolvable diamond dependency conflicts. Inside an application/infrastructure repository's `requirements.yml`, use **exact pins** (`==1.5.4`) for deterministic deployments!

---

## ⚙️ 3. Installing, Updating & Verifying Dependencies

Notice an important CLI subtlety: `ansible-galaxy install -r requirements.yml` installs **both** roles and collections (in modern `ansible-core`), whereas `ansible-galaxy collection install -r` installs **only** the `collections:` block.

```bash
# Install BOTH collections and roles into project-local paths
ansible-galaxy install -r requirements.yml

# Install collections strictly into ./collections and ignore already-installed mismatches
ansible-galaxy collection install -r requirements.yml -p ./collections --force

# Force-reinstall even transitive dependencies (--force-with-deps)
ansible-galaxy collection install -r requirements.yml -p ./collections --force-with-deps

# Offline-only install without contacting any upstream Galaxy server
ansible-galaxy collection install -r requirements.yml --offline -p ./collections

# Allow pre-release versions (e.g., 2.0.0-rc1) during staging validation
ansible-galaxy collection install -r requirements.yml --pre
```

### Flag Behavior Matrix

| Flag | Effect on Direct Dependencies | Effect on Transitive Dependencies |
| :--- | :--- | :--- |
| *(none)* | Skips any collection already installed (even if wrong version!) | Skips already installed |
| `--upgrade` | Upgrades installed collections to newest version matching constraint | Upgrades transitive deps |
| `--force` | Overwrites direct collections even if already installed | Leaves transitive deps untouched |
| `--force-with-deps` | Overwrites direct collections | Overwrites all transitive deps too |
| `--no-deps` | Installs only direct collections listed | Completely skips transitive deps |

---

## 📦 4. Air-Gapped / Offline Dependency Bundling

In restricted VPCs, defense networks, or financial data centers where control nodes have zero internet access, use `ansible-galaxy collection download` on a connected staging host to assemble a self-contained offline bundle:

```text
┌────────────────────────────┐         Approved Transfer         ┌────────────────────────────┐
│  CONNECTED BUILD RUNNER    │       (Artifact Repo / Media)     │    AIR-GAPPED CONTROL      │
│                            │                                   │                            │
│ ansible-galaxy collection  │   offline-collections/            │ ansible-galaxy collection  │
│   download -r reqs.yml     │ ──► • amazon-aws-8.2.1.tar.gz ──► │   install -r               │
│   -p ./offline-collections │     • ansible-posix-1.5.4.tar.gz  │   offline-collections/     │
│                            │     • requirements.yml (generated)│   requirements.yml         │
└────────────────────────────┘                                   └────────────────────────────┘
```

```bash
# Step 1 (Connected host): Download tarballs + ALL transitive dependencies + auto-generated manifest
ansible-galaxy collection download -r requirements.yml -p ./offline-collections

# Inspect what was generated inside ./offline-collections/
ls -la ./offline-collections/
# amazon-aws-8.2.1.tar.gz
# ansible-posix-1.5.4.tar.gz
# community-general-8.6.5.tar.gz
# requirements.yml   <-- Automatically references local .tar.gz filenames!

# Step 2 (Air-gapped host): Install with zero network calls
ansible-galaxy collection install \
  -r ./offline-collections/requirements.yml \
  --offline \
  -p /usr/share/ansible/collections
```

---

## 🤖 5. Automatic Dependency Sync in AWX & Automation Controller

AWX and Red Hat Ansible Automation Platform natively look for two magic file paths inside every Git Project repository during **Project Update**:

```text
my-infra-repo/
├── collections/
│   └── requirements.yml   ◄── AWX auto-runs `ansible-galaxy collection install` if enabled
├── roles/
│   └── requirements.yml   ◄── AWX auto-runs `ansible-galaxy role install` if enabled
├── inventory/
└── playbooks/
```

> [!IMPORTANT]
> **Execution Environments vs. Dynamic Project Sync:**
> In modern AWX/AAP architectures, baking `collections/requirements.yml` directly into an immutable **Execution Environment (EE)** container image via `ansible-builder` is strongly preferred over dynamic project downloads. Dynamic downloads fail if Galaxy has an outage and slow down every Git sync!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Ansible Collections Namespace Collection Name Structure](./02-Ansible-Collections-Namespace-Collection-Name-Structure.md) | [Index](../../../README.md) | [04 - Building Publishing and Hosting Custom Collections →](./04-Building-Publishing-and-Hosting-Custom-Collections.md) |
