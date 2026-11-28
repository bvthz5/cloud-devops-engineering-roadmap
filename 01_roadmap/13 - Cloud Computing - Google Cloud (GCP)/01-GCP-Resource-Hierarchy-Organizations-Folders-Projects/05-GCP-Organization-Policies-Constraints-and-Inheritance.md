# 05 - GCP Organization Policies: Constraints, Inheritance & Guardrails

While **Cloud IAM** answers *"WHO can perform WHAT action on WHICH resource?"*, **Organization Policy Service** (`orgpolicy.googleapis.com`) answers *"HOW may resources be configured across our entire cloud estate—even by Project Owners?"* Organization Policies act as preventative, centralized security and compliance guardrails across your Organization, Folders, and Projects.

---

## 1. Organization Policy Evaluation & Inheritance Architecture

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                      ORGANIZATION POLICY INHERITANCE & OVERRIDE                        │
│                                                                                        │
│  Organization: acme-corp.com                                                           │
│  ├── [Boolean] iam.disableServiceAccountKeyCreation  = ENFORCED (True)                 │
│  ├── [Boolean] compute.skipDefaultNetworkCreation    = ENFORCED (True)                 │
│  └── [List]    gcp.resourceLocations                 = ALLOW [in:us-locations,         │
│                                                               in:eu-locations]         │
│                             │                                                          │
│           ┌─────────────────┴──────────────────┐                                       │
│           ▼                                    ▼                                       │
│  Folder: fldr-production              Folder: fldr-eu-gdpr                             │
│  ├── Inherits ALL Org policies        ├── Inherits SA Key & Default VPC policies       │
│  └── [List] compute.vmExternalIpAccess└── [List] gcp.resourceLocations (OVERRIDE)      │
│       = DENY ALL (No Public IPs!)          = ALLOW [in:eu-locations] ONLY              │
│           │                                                                            │
│           ▼                                                                            │
│  Project: prj-p-dmz-bastion           (Exception granted by Org Policy Admin)          │
│  └── [List] compute.vmExternalIpAccess (OVERRIDE with Condition / Specific Allow)      │
│       = ALLOW [projects/prj-p-dmz-bastion/zones/us-central1-a/instances/edge-proxy-1]  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Boolean Constraints vs. List Constraints vs. Custom Constraints

| Constraint Type | How It Works | Example Constraint | Evaluation Behavior |
| :--- | :--- | :--- | :--- |
| **Boolean Constraint** | Simple `enforced: true` or `enforced: false` toggle. | `constraints/iam.disableServiceAccountKeyCreation` | Child inherits parent's boolean value unless explicitly overridden by an Org Policy Admin. |
| **List Constraint** | Specifies `allowed_values`, `denied_values`, or `allValues: ALLOW/DENY`. Supports **Value Groups** (`in:us-locations`, `under:organizations/123`). | `constraints/gcp.resourceLocations`, `constraints/compute.vmExternalIpAccess` | **Deny always wins over Allow** at the same policy node. Supports merging with parent (`inheritFromParent: true`) or complete replacement (`inheritFromParent: false`). |
| **Custom Organization Policy Constraint** | User-defined **CEL (Common Expression Language)** rules inspecting resource creation/update payloads for supported services (GKE, Dataproc, Cloud SQL, Firewall, Compute, Storage). | `custom.requireGkeDataplaneV2` (`resource.networkConfig.datapathProvider == 'ADVANCED_DATAPATH'`) | Evaluated synchronously by the GCP API server before the resource is persisted. |

### Tag-Based Conditional Organization Policies
Using **Resource Manager Tags**, you can attach a single Organization Policy at the Organization root with a CEL condition—for example, enforcing `compute.vmExternalIpAccess = DENY ALL` everywhere **except** on projects tagged `dmz-egress=true`. This eliminates messy per-project policy sprawl!

---

## 3. Top 12 Production-Essential GCP Organization Policy Constraints

| Constraint ID | Type | Enterprise Security / Governance Impact |
| :--- | :--- | :--- |
| `constraints/iam.disableServiceAccountKeyCreation` | Boolean | **#1 Security Guardrail.** Eliminates static downloadable JSON service account keys; forces Workload Identity / Impersonation. |
| `constraints/iam.automaticIamGrantsForDefaultServiceAccounts` | Boolean | Stops GCP from automatically granting overly permissive `roles/editor` to default Compute/App Engine service accounts! |
| `constraints/iam.allowedPolicyMemberDomains` | List | Restricts IAM bindings strictly to your Cloud Identity Customer ID (`C01ab23cd`), blocking accidental grants to `@gmail.com` or external orgs. |
| `constraints/compute.vmExternalIpAccess` | List | Denies public IPv4/IPv6 addresses on Compute Engine VMs (forcing Cloud NAT + Load Balancers + IAP). |
| `constraints/compute.skipDefaultNetworkCreation` | Boolean | Prevents creation of the insecure `default` VPC and its permissive `default-allow-ssh`/`rdp` firewall rules in new projects. |
| `constraints/compute.requireShieldedVm` | Boolean | Requires UEFI Secure Boot, vTPM, and Integrity Monitoring on all GCE instances. |
| `constraints/compute.requireOsLogin` | Boolean | Replaces ad-hoc SSH metadata keys with centrally audited IAM-driven OS Login. |
| `constraints/storage.uniformBucketLevelAccess` | Boolean | Disables legacy object ACLs on all newly created GCS buckets, enforcing pure IAM access control. |
| `constraints/storage.publicAccessPrevention` | Boolean | Blocks `allUsers` and `allAuthenticatedUsers` public exposure on GCS buckets. |
| `constraints/gcp.resourceLocations` | List | Enforces data residency (e.g., `in:eu-locations` for GDPR compliance). |
| `constraints/sql.restrictPublicIp` | Boolean | Prevents provisioning Cloud SQL instances with publicly routable IPv4 endpoints. |
| `constraints/gcp.restrictCmekCryptoKeyProjects` | List | Ensures all CMEK-encrypted resources only reference approved keys in your centralized Cloud KMS project. |

> **Important Behavioral Detail (Retroactivity):** Most Organization Policies apply **only to newly created or updated resources**—they do **not** retroactively shut down existing running VMs or delete pre-existing service account keys! Always pair Org Policies with **Dry-Run Mode** (to audit impact before enforcing) and **Security Command Center / Cloud Asset Inventory** to remediate pre-existing drift.

---

## 4. Dry-Run Organization Policies (Safe Rollout Workflow)

Before enforcing a strict constraint across 500 production projects, GCP lets you attach a **Dry-Run Policy** (`dryRunSpec`):
1. Deploy the constraint in `dryRunSpec` mode without changing `spec`.
2. GCP evaluates every incoming API call against the dry-run policy, **permits the API call to proceed**, and writes a `PolicyViolation` audit log entry to Cloud Logging whenever a request *would* have been blocked.
3. Inspect Cloud Logging for 14–30 days, fix offending pipelines, and then promote `dryRunSpec` to live `spec`.

---

## 5. Foundation Step-by-Step Setup

### Google Cloud Console Walkthrough
1. Ensure your account/group holds **`Organization Policy Administrator`** (`roles/orgpolicy.policyAdmin`) at the Organization level (note: even an **Organization Admin** cannot edit Org Policies without this role!).
2. Open **IAM & Admin → Organization Policies** (`console.cloud.google.com/iam-admin/orgpolicies`).
3. Select your target scope (Organization or specific Folder) in the top Project/Org picker.
4. Filter for **`Disable service account key creation`** (`iam.disableServiceAccountKeyCreation`) → click the constraint → click **`MANAGE POLICY`**.
5. Select **Override parent's policy** → click **`ADD A RULE`** → set **Enforcement = On** (or test first under the **Dry-run policy** tab) → click **`SET POLICY`**.

### `gcloud` CLI (`gcloud org-policies` — Modern API v2)
```bash
ORG_ID="123456789012"
PROD_FOLDER_ID="987654321098"

# 1. Inspect the effective (merged) Org Policy on a specific project
gcloud org-policies describe constraints/compute.vmExternalIpAccess \
  --project="prj-p-checkout-api-8421" \
  --effective

# 2. Enforce a Boolean constraint at the Organization root (no downloadable SA keys)
cat << 'EOF' > disable-sa-keys.yaml
name: organizations/123456789012/policies/iam.disableServiceAccountKeyCreation
spec:
  rules:
    - enforce: true
EOF
gcloud org-policies set-policy disable-sa-keys.yaml

# 3. Enforce a List constraint on Production Folder (EU data residency only)
cat << 'EOF' > eu-residency.yaml
name: folders/987654321098/policies/gcp.resourceLocations
spec:
  inheritFromParent: false
  rules:
    - values:
        allowedValues:
          - in:eu-locations
EOF
gcloud org-policies set-policy eu-residency.yaml

# 4. Deploy a Dry-Run Policy first to detect violations safely in Cloud Logging
cat << 'EOF' > no-public-ip-dryrun.yaml
name: organizations/123456789012/policies/compute.vmExternalIpAccess
dryRunSpec:
  rules:
    - denyAll: true
EOF
gcloud org-policies set-policy no-public-ip-dryrun.yaml
```

### Terraform HCL (`google_org_policy_policy` v2 + Custom Constraint)
```hcl
# 1. Enforce Disable Service Account Key Creation across the entire Organization
resource "google_org_policy_policy" "disable_sa_keys" {
  name   = "organizations/${var.org_id}/policies/iam.disableServiceAccountKeyCreation"
  parent = "organizations/${var.org_id}"

  spec {
    rules {
      enforce = "TRUE"
    }
  }
}

# 2. Deny Public VM External IPs with Tag-Based Conditional Exemption
resource "google_org_policy_policy" "no_vm_external_ip" {
  name   = "organizations/${var.org_id}/policies/compute.vmExternalIpAccess"
  parent = "organizations/${var.org_id}"

  spec {
    # Exception rule for explicitly tagged DMZ edge projects
    rules {
      condition {
        expression  = "resource.matchTag('${var.org_id}/network-tier', 'dmz-public-egress')"
        title       = "Allow DMZ Edge Projects"
        description = "Permit external IPs only where network-tier=dmz-public-egress tag is bound"
      }
      allow_all = "TRUE"
    }
    # Default deny rule for everything else
    rules {
      deny_all = "TRUE"
    }
  }
}

# 3. Custom Organization Policy Constraint: Mandate GKE Dataplane V2 (Cilium eBPF)
resource "google_org_policy_custom_constraint" "require_gke_dpv2" {
  name         = "organizations/${var.org_id}/customConstraints/custom.requireGkeDataplaneV2"
  parent       = "organizations/${var.org_id}"
  display_name = "Require GKE Dataplane V2"
  description  = "All new GKE clusters must use ADVANCED_DATAPATH (Dataplane V2)"
  action_type  = "DENY"
  condition    = "resource.networkConfig.datapathProvider != 'ADVANCED_DATAPATH'"
  method_types = ["CREATE"]
  resource_types = [
    "container.googleapis.com/Cluster"
  ]
}
```

---

## 6. Production Best Practices
- **Always validate `iam.allowedPolicyMemberDomains` carefully before enforcing**: Remember that certain Google-managed service accounts and third-party SaaS integrations (e.g., Datadog, Wiz, CrowdStrike) live outside your Cloud Identity Customer ID; add their Customer IDs or use Dry-Run mode first.
- **Pair `compute.vmExternalIpAccess = DENY ALL` with Cloud NAT & IAP**: If you block external IPs before configuring Cloud NAT and Identity-Aware Proxy (IAP), engineers won't be able to SSH into VMs or pull OS patches!
- **Version-control all Org Policies in Terraform**: Never click ad-hoc overrides in the Console—treat every policy exception as a peer-reviewed pull request with an expiration comment.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - GCP Projects Project ID Number and Lifecycle Management](./04-GCP-Projects-Project-ID-Number-and-Lifecycle-Management.md) | [Index](../../../README.md) | [06 - Google Cloud Console gcloud CLI and Cloud Shell →](./06-Google-Cloud-Console-gcloud-CLI-and-Cloud-Shell.md) |
