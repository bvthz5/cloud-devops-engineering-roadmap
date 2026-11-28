# GCP Terraform Remote State Storage in GCS with State Locking

> **Module Focus:** Deep internals of the Terraform **Google Cloud Storage (`gcs`) remote backend**—how GCS guarantees atomic state locking without an external database, enterprise hardening checklists (Versioning, UBLA, PAP, CMEK, Soft Delete, prefix-scoped IAM), workspace vs. directory isolation, stale lock recovery, and secure cross-stack data sharing.

---

## 1. Why Remote State Is Non-Negotiable in Team Environments

Terraform tracks the mapping between your HCL code and live Google Cloud resource IDs inside a JSON file (`terraform.tfstate`). Storing that file locally on a laptop breaks down immediately in production:

1. **No Shared Truth:** Two engineers running `terraform apply` from different machines create conflicting infrastructure or destroy each other's resources.
2. **Race Conditions & State Corruption:** Concurrent writes to an unlocked state file truncate or overwrite resource mappings, causing orphaned cloud resources and painful state surgery.
3. **Plaintext Secrets Exposure:** Terraform state inevitably contains sensitive attributes (Cloud SQL generated passwords, service account keys if accidentally created, database connection strings, internal IPs). Committing `terraform.tfstate` to Git is a critical security breach.

Google Cloud Storage (`backend "gcs"`) solves all three problems natively.

---

## 2. GCS Native State Locking Internals (`ifGenerationMatch=0`)

One major architectural advantage GCP holds over traditional AWS S3 setups (prior to S3's recent native lockfile feature) is that **GCS has always supported native, strongly consistent state locking out of the box—requiring ZERO separate lock database like DynamoDB**.

### How GCS Atomic Optimistic Concurrency Locking Works

GCS provides **strong global read-after-write consistency** for object creation and metadata, combined with HTTP request preconditions (`ifGenerationMatch`). When Terraform starts a state-mutating operation (`plan`, `apply`, `destroy`, `import`), the `gcs` backend executes the following protocol:

```
  CI Runner A (terraform apply)                       CI Runner B (terraform apply)
               │                                                    │
               │ 1. PUT .../default.tflock                          │
               │    Header: ifGenerationMatch=0                     │
               ▼                                                    │
    ┌─────────────────────────────┐                                 │
    │   GCS State Bucket          │                                 │
    │   gs://acme-tfstate-prod/   │◄────────────────────────────────┤
    │   env/prod/network/         │ 2. PUT .../default.tflock       │
    │   ├── default.tfstate       │    Header: ifGenerationMatch=0  │
    │   └── default.tflock  ◄─────┼─── HTTP 412 Precondition Failed!│
    └──────────┬──────────────────┘                                 │
               │                                                    ▼
               │ 3. HTTP 200 OK (Lock Acquired!)       Runner B aborts safely:
               │    Lock JSON contains ID, Who,        "Error acquiring the state lock"
               │    Operation, Created timestamp
               │
               │ 4. Mutate GCP resources & upload
               │    new generation of default.tfstate
               │
               │ 5. DELETE .../default.tflock (Lock Released)
               ▼
```

- **`ifGenerationMatch=0`** instructs GCS: *"Create `default.tflock` ONLY IF no live object currently exists at this path; otherwise reject atomically with HTTP `412 Precondition Failed`."*
- Because GCS enforces metadata preconditions atomically at the storage control plane, **two concurrent Terraform runs can never acquire the lock simultaneously**.
- Inside `default.tflock`, Terraform stores JSON lock metadata (`ID`, `Operation`, `Info`, `Who`, `Version`, `Created`, `Path`) so operators immediately see which user or Cloud Build job holds the lock.

---

## 3. State Bucket Hardening Checklist (Tier-0 Security Asset)

Because `terraform.tfstate` contains sensitive infrastructure topology and potentially secrets, treat your state bucket as a **Tier-0 security asset** hosted in a dedicated **Bootstrap / Seed Project** isolated from application workloads.

| Security Control | Setting | Why It Is Required |
| :--- | :--- | :--- |
| **Object Versioning** | `Enabled` | Every `terraform apply` creates a new immutable generation of `default.tfstate`, allowing instant point-in-time rollback if state becomes corrupted. |
| **Uniform Bucket-Level Access (UBLA)** | `Enabled` | Disables legacy object ACLs; ensures all access is governed strictly by auditable Cloud IAM policies. |
| **Public Access Prevention (PAP)** | `enforced` | Blocks any accidental `allUsers` or `allAuthenticatedUsers` IAM binding at the bucket level (backstopped by Org Policy `constraints/storage.publicAccessPrevention`). |
| **Encryption (CMEK)** | Cloud KMS `CryptoKey` | Provides customer-controlled key rotation and cryptographic kill-switch capability on top of Google default AES-256 encryption. |
| **Lifecycle Policy (Noncurrent Versions)** | Keep last `10`–`30` noncurrent versions (or expire after `90` days) | Prevents unbounded storage bloat while retaining an audit trail and recovery window. |
| **Soft Delete Policy** | `7`–`30` days retention | Protects deleted state objects from accidental or malicious permanent erasure (even by privileged accounts). |
| **IAM Least Privilege** | Scoped to **bucket** + **IAM Condition on prefix** | Grant `roles/storage.objectUser` / `roles/storage.objectAdmin` **strictly on the state bucket (and prefix)**—never project-wide `roles/storage.admin`! |
| **Cloud Audit Logs** | Enable `DATA_READ` & `DATA_WRITE` for `storage.googleapis.com` | Records every human or CI runner that reads (`terraform plan`) or modifies (`terraform apply`) state. |

### Console UI Verification Path

Navigate to **Google Cloud Console → Cloud Storage → Buckets → `acme-iac-tfstate-prod`**:
1. **Protection** tab: Verify **Object versioning: On**, **Soft delete policy: Enabled**, **Public access prevention: Enforced**, and **Encryption: Customer-managed (CMEK)**.
2. **Permissions** tab: Verify **Access control: Uniform**, and inspect IAM bindings to confirm only dedicated Terraform Runner SAs (never `allUsers` or broad developer groups) hold object access.
3. **Objects** tab: Toggle **Show version history** to inspect previous generations of `default.tfstate` and verify `default.tflock` only exists during active runs.

---

## 4. Bootstrapping the Hardened GCS State Bucket

### 4.1 CLI Bootstrap (`gcloud storage`)

```bash
export SEED_PROJECT="acme-iac-seed-prod"
export REGION="us-central1"
export STATE_BUCKET="gs://acme-iac-tfstate-prod-01"
export KMS_KEY="projects/${SEED_PROJECT}/locations/${REGION}/keyRings/tfstate-kr/cryptoKeys/tfstate-key"

# 1. Create the hardened bucket with UBLA, PAP, Versioning, and CMEK
gcloud storage buckets create "${STATE_BUCKET}" \
  --project="${SEED_PROJECT}" \
  --location="${REGION}" \
  --uniform-bucket-level-access \
  --public-access-prevention \
  --default-encryption-key="${KMS_KEY}"

# 2. Enable Object Versioning and 14-day Soft Delete protection
gcloud storage buckets update "${STATE_BUCKET}" \
  --versioning \
  --soft-delete-duration=14d

# 3. Apply a lifecycle policy to retain the latest 20 historical state versions
cat <<'EOF' > lifecycle.json
{
  "rule": [
    {
      "action": {"type": "Delete"},
      "condition": {
        "isLive": false,
        "numNewerVersions": 20
      }
    }
  ]
}
EOF

gcloud storage buckets update "${STATE_BUCKET}" \
  --lifecycle-file=lifecycle.json

# 4. Grant prefix-scoped IAM using an IAM Condition so the dev SA CANNOT read prod state!
gcloud storage buckets add-iam-policy-binding "${STATE_BUCKET}" \
  --member="serviceAccount:tf-dev-runner@${SEED_PROJECT}.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin" \
  --condition="expression=resource.name.startsWith('projects/_/buckets/acme-iac-tfstate-prod-01/objects/env/dev/'),title=DevStatePrefixOnly,description=Restrict dev SA strictly to env/dev state objects"
```

### 4.2 Bootstrap Terraform HCL for Managing the State Bucket

```hcl
# bootstrap/state_bucket.tf
resource "google_storage_bucket" "terraform_state" {
  project                     = var.seed_project_id
  name                        = "${var.org_prefix}-iac-tfstate-${var.env}"
  location                    = var.region
  storage_class               = "STANDARD"
  force_destroy               = false # Never allow Terraform to destroy non-empty state bucket
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  soft_delete_policy {
    retention_duration_seconds = 1209600 # 14 days
  }

  encryption {
    default_kms_key_name = google_kms_crypto_key.tfstate_key.id
  }

  lifecycle_rule {
    action {
      type = "Delete"
    }
    condition {
      num_newer_versions = 20
      with_state         = "ARCHIVED"
    }
  }

  lifecycle {
    prevent_destroy = true
  }
}
```

### 4.3 Configuring `backend "gcs"` in Workload Stacks

```hcl
# environments/prod/network/backend.tf
terraform {
  backend "gcs" {
    bucket                      = "acme-iac-tfstate-prod-01"
    prefix                      = "env/prod/network"
    impersonate_service_account = "tf-prod-net-admin@acme-iac-seed-prod.iam.gserviceaccount.com"
  }
}
```

> **Note:** Terraform `backend` blocks do not allow variables (`var.*`). To keep environments DRY, either maintain a tiny 6-line `backend.tf` per environment directory or pass partial backend configuration via `terraform init -backend-config="prefix=env/prod/network"`.

---

## 5. Workspace vs. Directory-Based Environment Isolation

Terraform offers two ways to isolate `dev`, `staging`, and `prod` states inside GCS:

| Isolation Strategy | GCS State Object Path | IAM Isolation | Production Recommendation |
| :--- | :--- | :--- | :--- |
| **Directory-Based Roots** (`environments/dev/`, `environments/prod/`) | `env/dev/network/default.tfstate` vs. `env/prod/network/default.tfstate` (or separate buckets per env) | **Strong:** Separate buckets or IAM prefix conditions + distinct Runner SAs per env | **STRONGLY RECOMMENDED** for production GCP estates. Prevents accidental cross-environment applies and lets environments run pinned module versions independently. |
| **Terraform Workspaces** (`terraform workspace select prod`) | `network/default.tfstate`, `network/staging.tfstate`, `network/prod.tfstate` | **Weak:** All workspaces share the same backend bucket/prefix IAM boundary | Useful **only** for ephemeral developer sandboxes or identical preview PR environments—avoid for `prod` vs. `dev` separation. |

---

## 6. Operational Playbooks: Drift Detection, Stale Locks, and State Rollback

### 6.1 Detecting Configuration Drift

Run a scheduled, non-mutating drift check (for example, nightly in Cloud Build using a read-only Plan SA):

```bash
# Exit codes: 0 = no diff, 1 = error, 2 = drift detected!
terraform plan -refresh-only -detailed-exitcode
```

### 6.2 Recovering Safely from a Stale Lock (`terraform force-unlock`)

If a CI runner crashes mid-apply (OOM kill, spot VM preemption, or network drop) before deleting `default.tflock`, subsequent runs fail with `Error acquiring the state lock` displaying the Lock ID.

1. **Verify NO run is genuinely active** in Cloud Build / GitHub Actions / Infrastructure Manager! Never blindly force-unlock while another apply is still mutating GCP APIs.
2. **Inspect lock metadata** directly from GCS:
   ```bash
   gcloud storage cat gs://acme-iac-tfstate-prod-01/env/prod/network/default.tflock
   ```
3. **Release the stale lock** using the exact Lock ID:
   ```bash
   terraform force-unlock 1732784912345678
   ```
4. Immediately run `terraform plan` to reconcile any half-completed changes from the crashed run.

### 6.3 Rolling Back a Corrupted State File via GCS Versioning

```bash
# 1. List historical generations of default.tfstate
gcloud storage ls -a gs://acme-iac-tfstate-prod-01/env/prod/network/default.tfstate

# 2. Copy the last known-good generation back as the live object
gcloud storage cp \
  "gs://acme-iac-tfstate-prod-01/env/prod/network/default.tfstate#1732780011223344" \
  "gs://acme-iac-tfstate-prod-01/env/prod/network/default.tfstate"
```

---

## 7. Cross-Stack Data Sharing: Why to Avoid `terraform_remote_state`

A common legacy pattern uses the `terraform_remote_state` data source to read outputs directly from another layer's GCS state file (for example, a Workload stack reading subnet links from the Network stack's `default.tfstate`).

**Why `terraform_remote_state` is an Anti-Pattern at Scale:**
- It forces you to grant Layer 4 (Application) Service Accounts **read access to the entire Layer 2 (Network) state file**, violating least privilege because `default.tfstate` exposes *every* attribute and secret in that state, not just `outputs`.
- It creates tight runtime coupling between state file schemas.

### Better Production Alternatives on GCP

1. **Native GCP Data Sources (Preferred):** Query GCP APIs directly using read-only data sources (`data "google_compute_subnetwork"`, `data "google_project"`, `data "google_kms_crypto_key"`).
2. **Explicit Configuration Store:** Publish non-sensitive cross-stack identifiers (subnet self-links, cluster endpoints, KMS key IDs) to **Cloud DNS**, **Secret Manager** (for sensitive outputs), or a versioned JSON/YAML artifact in a read-only GCS bucket—keeping the raw `terraform.tfstate` strictly locked down.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Terraform Google Provider Best Practices and Module Design](./03-Terraform-Google-Provider-Best-Practices-and-Module-Design.md) | [Index](../../../README.md) | [05 - Config Connector Managing GCP Resources via Kubernetes CRDs →](./05-Config-Connector-Managing-GCP-Resources-via-Kubernetes-CRDs.md) |
