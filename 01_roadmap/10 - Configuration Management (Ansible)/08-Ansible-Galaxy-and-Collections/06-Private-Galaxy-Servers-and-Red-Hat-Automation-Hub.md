# 06 - Private Galaxy Servers & Red Hat Automation Hub

In enterprise and regulated environments (banking, healthcare, defense, telecom), production control nodes and CI/CD runners are forbidden from pulling arbitrary automation code directly from public `galaxy.ansible.com`.

To solve content governance, supply-chain signing, caching, and air-gapped distribution, Ansible supports **Private Galaxy Servers**—specifically **Red Hat Private Automation Hub (PAH)** and its upstream open-source equivalent, **Galaxy NG** built on **Pulp (`pulp_ansible`)**.

---

## 🏛️ 1. Enterprise Content Governance Architecture

```text
┌───────────────────────────┐     ┌──────────────────────────────────┐
│  Red Hat Automation Hub   │     │   Public Ansible Galaxy          │
│  (console.redhat.com)     │     │   (galaxy.ansible.com)           │
│  • Certified Collections  │     │   • Community Collections        │
│  • Validated Content      │     └────────────────┬─────────────────┘
└────────────┬──────────────┘                      │ Curated allowlist
             │ Authenticated Sync                  │ (requirements.yml)
             └──────────────────┬──────────────────┘
                                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│                 PRIVATE AUTOMATION HUB (Galaxy NG / Pulp)                 │
│                                                                           │
│  ┌──────────────────┐   ┌──────────────────┐   ┌───────────────────────┐  │
│  │  rh-certified    │   │  community       │   │  Internal Staging     │  │
│  │  (Synced Repo)   │   │  (Filtered Repo) │   │  (inbound-acme)       │  │
│  └────────┬─────────┘   └────────┬─────────┘   └──────────┬────────────┘  │
│           │                      │                        │ Security &    │
│           │                      │                        │ QA Approval   │
│           │                      │                        ▼               │
│           │                      │             ┌───────────────────────┐  │
│           │                      │             │  Published Repo       │  │
│           │                      │             │  (published + GPG)    │  │
│           │                      │             └──────────┬────────────┘  │
│           │                      │                        │               │
│  ┌────────┴──────────────────────┴────────────────────────┴────────────┐  │
│  │  Built-in OCI Container Registry (Execution Environment Images)     │  │
│  └─────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────┬──────────────────────────────────────┘
                                     │ Internal HTTPS + API Token
        ┌────────────────────────────┼────────────────────────────┐
        ▼                            ▼                            ▼
┌───────────────┐          ┌──────────────────┐          ┌────────────────┐
│ Developer     │          │ CI/CD Runners    │          │ AWX / AAP      │
│ Workstations  │          │ (ansible-builder)│          │ Controllers    │
└───────────────┘          └──────────────────┘          └────────────────┘
```

---

## 🔄 2. Comparing Hub Platforms

| Capability | Public `galaxy.ansible.com` | Red Hat Automation Hub (SaaS) | Private Automation Hub (PAH) | Open-Source Pulp / Galaxy NG |
| :--- | :--- | :--- | :--- | :--- |
| **Deployment Model** | Public SaaS | Red Hat Cloud SaaS | Self-hosted (RHEL / OpenShift) | Self-hosted container / K8s |
| **Private Internal Collections** | No | No | **Yes** (with approval queues) | **Yes** |
| **Built-in EE Container Registry** | No | `registry.redhat.io` | **Yes** (OCI v2 registry) | **Yes** (`pulp_container`) |
| **GPG Signature Management** | No | Red Hat Signed | **Yes** (auto-sign on approve) | **Yes** |
| **Air-Gapped Sync / Export** | No | No | **Yes** (Pulp repo exports) | **Yes** |
| **License / Support** | Free / OSS | AAP Subscription | AAP Subscription | Free / Apache-2.0 |

---

## ⚙️ 3. Configuring Multiple Galaxy Servers in `ansible.cfg`

`ansible-galaxy` supports an ordered **`server_list`** in `ansible.cfg`. When resolving a collection, the CLI queries servers strictly in list order and stops at the first match—ensuring internal and certified collections ALWAYS win over public community versions:

```ini
# ansible.cfg
[galaxy]
server_list = pah_published, pah_certified, pah_community

[galaxy_server.pah_published]
url = https://hub.internal.acme.example/api/galaxy/content/published/
# Prefer ANSIBLE_GALAXY_SERVER_PAH_PUBLISHED_TOKEN env var over hardcoding tokens!
# token = <never commit raw token to git>

[galaxy_server.pah_certified]
url = https://hub.internal.acme.example/api/galaxy/content/rh-certified/
validate_certs = true

[galaxy_server.pah_community]
url = https://hub.internal.acme.example/api/galaxy/content/community/
```

### Passing Tokens Securely via Environment Variables

Never commit API tokens into `ansible.cfg`. Ansible automatically maps environment variables using the pattern `ANSIBLE_GALAXY_SERVER_<UPPER_SERVER_ID>_TOKEN`:

```bash
export ANSIBLE_GALAXY_SERVER_PAH_PUBLISHED_TOKEN="${VAULT_PAH_TOKEN}"
export ANSIBLE_GALAXY_SERVER_PAH_CERTIFIED_TOKEN="${VAULT_PAH_TOKEN}"
export ANSIBLE_GALAXY_SERVER_PAH_COMMUNITY_TOKEN="${VAULT_PAH_TOKEN}"

# Now installs resolve transparently through your internal Private Automation Hub
ansible-galaxy collection install -r collections/requirements.yml
```

For Red Hat Cloud Automation Hub (`console.redhat.com`), OAuth2 SSO `auth_url` is required alongside your offline refresh token:

```ini
[galaxy_server.automation_hub]
url = https://console.redhat.com/api/automation-hub/content/published/
auth_url = https://sso.redhat.com/auth/realms/redhat-external/protocol/openid-connect/token
```

---

## 🛡️ 4. Enterprise Approval Workflow (Staging -> Published)

Private Automation Hub enforces separation of duties between **Collection Authors** and **Platform Reviewers**:

1. **Author publishes** `acme-platform-1.5.0.tar.gz` via CI into the `staging` repository (`inbound-acme`).
2. **Automated checks** (or security review) inspect `galaxy.yml`, `MANIFEST.json`, and test reports.
3. **Platform Approver** clicks **Approve** (or calls the Galaxy NG approval API):
   - PAH moves the artifact from `staging` -> `published`.
   - PAH invokes its internal **GPG signing service** to attach a detached signature to `MANIFEST.json`.
4. **Consumers** (`ansible-builder`, AWX, developer machines) can only read from `published`—making unreviewed code physically unreachable!

---

## ✈️ 5. Air-Gapped Repository Synchronization with Pulp

For fully disconnected networks (zero outbound internet), administrators run a **Connected Mirror PAH** in the DMZ and export Pulp repository snapshots onto approved transfer media:

```bash
# === ON CONNECTED DMZ HUB ===
# 1. Sync only approved community collections using a curated requirements.yml
pulp ansible remote -t collection update \
  --name community-remote \
  --requirements @/etc/pah/approved-community-requirements.yml

pulp ansible repository sync --name community --remote community-remote

# 2. Create a Pulp exporter & export an incremental or full archive
pulp exporter pulp create --name airgap-export --path /var/lib/pulp/exports \
  --repository rh-certified --repository community
pulp export pulp run --exporter airgap-export --full true

# === ON AIR-GAPPED INTERNAL HUB ===
# 3. Verify SHA-256 of transfer archive and import into internal PAH
pulp importer pulp create --name airgap-import \
  --repo-mapping '{"rh-certified": "rh-certified", "community": "community"}'
pulp importer pulp import --importer airgap-import \
  --path /mnt/transfer/export-2026-11-28-full.tar.gz
```

---

## 🧪 6. Lightweight Self-Hosted Pulp / Galaxy NG Sandbox

Teams without an AAP license can self-host an open-source private Galaxy server + OCI container registry using the official **Pulp in One Container** (`pulp/pulp-minimal` or `pulp/galaxy`) image:

```bash
podman run -d --name private-galaxy \
  -p 8080:80 \
  -v pulp_storage:/var/lib/pulp:Z \
  -v pulp_pgsql:/var/lib/pgsql:Z \
  -e PULP_CONTENT_ORIGIN="http://localhost:8080" \
  pulp/pulp-minimal:latest
```

Combined with `pulp-cli` (`pip install pulp-cli[ansible]`), this gives smaller engineering teams private collection hosting, caching of upstream `galaxy.ansible.com`, and RBAC without commercial licensing overhead.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Fully Qualified Collection Names FQCN Best Practices](./05-Fully-Qualified-Collection-Names-FQCN-Best-Practices.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
