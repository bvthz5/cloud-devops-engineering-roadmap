# 04 - Building, Signing & Publishing Custom Collections

Once an engineering organization maintains more than a handful of shared Ansible roles, custom modules, or Jinja2 filters across multiple repositories, copy-pasting code leads to drift and broken upgrades. Packaging internal automation into a **custom Ansible Collection** provides semantic versioning, SHA-256 integrity verification, automated sanity testing, and clean distribution across teams.

---

## 🏗️ 1. Complete Collection Authoring-to-Release Pipeline

```text
┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐   ┌──────────────┐
│  1. SCAFFOLD │──►│  2. DEVELOP  │──►│  3. VALIDATE │──►│ 4. BUILD &   │──►│  5. PUBLISH  │
│              │   │              │   │              │   │    SIGN      │   │              │
│ ansible-     │   │ roles/,      │   │ ansible-test │   │ collection   │   │ Galaxy / PAH │
│ galaxy       │   │ plugins/,    │   │ sanity &     │   │ build +      │   │ / Artifactory│
│ collection   │   │ meta/runtime │   │ ansible-lint │   │ gpg --detach │   │ / Git Release│
│ init         │   │ galaxy.yml   │   │ + Molecule   │   │ -sign        │   │              │
└──────────────┘   └──────────────┘   └──────────────┘   └──────────────┘   └──────────────┘
```

---

## 🛠️ 2. Scaffolding & Configuring a New Collection

```bash
# Scaffold the directory tree under ./acme/platform
ansible-galaxy collection init acme.platform

# Verify generated layout
tree acme/platform
# acme/platform/
# ├── docs/
# ├── galaxy.yml
# ├── meta/
# │   └── runtime.yml
# ├── plugins/
# │   └── README.md
# ├── README.md
# └── roles/
```

### Critical Pre-Build Hygiene (`galaxy.yml`)

Always configure `build_ignore` so temporary files, `.git` history, virtual environments, Molecule caches, and secrets are **never** baked into your release tarball:

```yaml
build_ignore:
  - ".git"
  - ".github"
  - ".gitlab-ci.yml"
  - ".venv"
  - ".tox"
  - ".pytest_cache"
  - "tests/output"
  - "*.tar.gz"
  - "*.asc"
  - "*.retry"
  - "__pycache__"
```

---

## ✅ 3. Validating Quality Before Packaging (`ansible-test` & `ansible-lint`)

Before building a tarball, run Ansible's official `ansible-test` sanity suite. Note that `ansible-test` requires your collection checkout to reside inside a path ending in `ansible_collections/<namespace>/<name>/`:

```bash
# Create proper namespace hierarchy for ansible-test
mkdir -p ~/dev/ansible_collections/acme
ln -s ~/repos/ansible-collection-platform ~/dev/ansible_collections/acme/platform
cd ~/dev/ansible_collections/acme/platform

# 1. Run official Ansible sanity checks (validate-modules, pep8, import, yaml, runtime-metadata)
ansible-test sanity --docker default

# 2. Run Python unit tests for plugins/modules and plugins/filter
ansible-test units --docker default

# 3. Run ansible-lint in strict production profile
ansible-lint --profile=production
```

Common `ansible-test sanity` checks enforced on certified collections:
- `validate-modules`: Verifies `DOCUMENTATION`, `EXAMPLES`, and `RETURN` YAML docstrings inside every Python module match its `argument_spec`.
- `import`: Ensures all plugins import cleanly under every supported Python version.
- `shebang` / `no-smart-quotes` / `future-import-boilerplate`: Enforces portable Python standards.
- `runtime-metadata`: Validates `meta/runtime.yml` schema and routing targets.

---

## 📦 4. Building & Cryptographically Signing the Collection Tarball

```bash
# Build the distribution archive (creates ./dist/acme-platform-1.4.2.tar.gz)
ansible-galaxy collection build --output-path ./dist --force

# Inspect tarball contents to ensure zero unwanted files leaked in
tar -tzf ./dist/acme-platform-1.4.2.tar.gz
```

### Cryptographic Signing with GPG

Enterprise hubs (Pulp / Private Automation Hub) sign **`MANIFEST.json`** inside the collection tarball rather than the outer gzip wrapper (because gzip timestamps can vary). Consumers verify signatures against a pinned enterprise GPG keyring:

```bash
# Extract MANIFEST.json from the built tarball and create a detached ASCII signature
tar -xOzf ./dist/acme-platform-1.4.2.tar.gz MANIFEST.json > ./dist/MANIFEST.json
gpg --batch --yes --armor --detach-sign \
    --local-user "release-bot@acme.example" \
    --output ./dist/MANIFEST.json.asc \
    ./dist/MANIFEST.json

# Consumer-side verification of an installed collection using the enterprise keyring
ansible-galaxy collection verify acme.platform \
  --keyring /etc/ansible/keyrings/acme-pubring.kbx \
  --signature file://./dist/MANIFEST.json.asc \
  --required-valid-signature-count 1
```

---

## 🚀 5. Publishing & Hosting Options Compared

You do **not** have to publish internal collections to public `galaxy.ansible.com`. Choose the hosting strategy that matches your security boundary:

| Hosting Mechanism | Protocol | Pros | Cons |
| :--- | :--- | :--- | :--- |
| **Public Ansible Galaxy** | Galaxy v3 API (`publish`) | Free, discoverable, community adoption | Public only; unsuitable for proprietary IP |
| **Private Automation Hub / Pulp** | Galaxy v3 API (`publish`) | RBAC, approval staging workflow, GPG signing, caching proxy | Requires running PAH / Pulp infrastructure |
| **JFrog Artifactory / Sonatype Nexus** | Galaxy API proxy / tarball repo | Reuses existing enterprise artifact manager | Limited Ansible-specific approval workflows |
| **Private Git Repo (GitHub/GitLab)** | `type: git` over SSH/HTTPS | Zero extra infra; instant tag/SHA pinning | Slower installs (full clone); no Galaxy dependency solver cache |
| **Internal S3 / Nginx Tarball Store** | `type: url` (`https://.../pkg.tar.gz`) | Ultra-simple static hosting | Manual index & transitive dependency management |

### Publishing via CLI to Galaxy or Private Automation Hub

```bash
# Publish to Private Automation Hub using an environment-injected API token
ansible-galaxy collection publish ./dist/acme-platform-1.4.2.tar.gz \
  --server https://hub.internal.acme.example/api/galaxy/content/inbound-acme/ \
  --api-key "${PAH_API_TOKEN}" \
  --timeout 120
```

---

## 🤖 6. Automated Collection Release Workflow (GitHub Actions)

Triggering collection builds exclusively from signed Git tags (`v*.*.*`) guarantees that published artifacts match reviewed commits:

```yaml
name: Build and Publish Collection

on:
  push:
    tags:
      - "v*.*.*"

jobs:
  release:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout inside ansible_collections path
        uses: actions/checkout@v4
        with:
          path: ansible_collections/acme/platform

      - name: Verify git tag matches galaxy.yml version
        working-directory: ansible_collections/acme/platform
        run: |
          TAG_VER="${GITHUB_REF_NAME#v}"
          GALAXY_VER=$(python3 -c "import yaml; print(yaml.safe_load(open('galaxy.yml'))['version'])")
          test "${TAG_VER}" = "${GALAXY_VER}"

      - name: Install ansible-core & ansible-lint
        run: pip install ansible-core==2.16.8 ansible-lint

      - name: Run ansible-test sanity & ansible-lint
        working-directory: ansible_collections/acme/platform
        run: |
          ansible-test sanity --docker default
          ansible-lint --profile=production

      - name: Build collection tarball
        working-directory: ansible_collections/acme/platform
        run: ansible-galaxy collection build --output-path dist/

      - name: Publish to Private Automation Hub
        working-directory: ansible_collections/acme/platform
        env:
          ANSIBLE_GALAXY_TOKEN: ${{ secrets.PAH_API_TOKEN }}
        run: |
          ansible-galaxy collection publish dist/acme-platform-*.tar.gz \
            --server https://hub.internal.acme.example/api/galaxy/content/inbound-acme/ \
            --api-key "${ANSIBLE_GALAXY_TOKEN}"
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Managing Dependencies with requirements yml](./03-Managing-Dependencies-with-requirements-yml.md) | [Index](../../../README.md) | [05 - Fully Qualified Collection Names FQCN Best Practices →](./05-Fully-Qualified-Collection-Names-FQCN-Best-Practices.md) |
