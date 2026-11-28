# CMEK (Customer-Managed Encryption Keys) vs CSEK

Google Cloud encrypts **100% of customer data at rest by default** using AES-256 and in transit using TLS/ALTS without requiring any configuration. However, regulated industries (finance, healthcare, sovereign government) often demand direct ownership over encryption key lifecycles, hardware isolation, cryptographic kill-switches, and even memory-level protection during compute execution. GCP provides four distinct encryption tiers: **GMEK**, **CMEK**, **CSEK**, and **Confidential Computing**.

---

## 1. Comprehensive Encryption Model Comparison

| Feature / Criterion | GMEK (Google-Managed Default) | CMEK (Customer-Managed Keys) | CSEK (Customer-Supplied Keys) | Confidential Computing (Encryption-in-Use) |
| :--- | :--- | :--- | :--- | :--- |
| **Protects Data State** | At Rest | At Rest | At Rest | **In Use (Active CPU & RAM)** |
| **Where KEK Resides** | Google's internal KMS (transparent) | Customer's **Cloud KMS** (Software, Cloud HSM, or Cloud EKM) | Customer's **on-premises / external** system; passed in every API call | Hardware CPU silicon (AMD SEV / SEV-SNP or Intel TDX Secure Processor) |
| **Google Stores Key?** | Yes (managed by Google) | Yes (except Cloud EKM where key stays external) | **Never stored on disk** — volatile RAM only during request execution | **Never visible** to Google hypervisor, host OS, or engineers |
| **Key Rotation & Revocation** | Managed automatically by Google | Full customer control (rotation schedule, disable, destroy, IAM revoke) | 100% manual customer responsibility | Ephemeral hardware memory key regenerated per VM boot |
| **Supported GCP Services** | All GCP services | 40+ services (GCS, BigQuery, GCE PDs, Cloud SQL, GKE, Spanner, Pub/Sub, Secret Manager, Artifact Registry, Logging) | **ONLY Cloud Storage (GCS) & Compute Engine Persistent Disks / Images** | Confidential VMs, Confidential GKE Nodes, Confidential Space, Dataproc/Dataflow |
| **Data Recovery if Key Lost** | Managed by Google | Unrecoverable after `destroy_scheduled_duration` expires | **Permanent, instant data loss** — Google has zero copy of the key | Memory contents protected against cold-boot/hypervisor dumps |
| **Operational Overhead** | Zero (default) | Low–Medium (KMS IAM, Org Policies, or KMS Autokey) | **Very High** (supply raw 256-bit key header on every read/write; breaks GCS Signed URLs & many managed analytics) | Minimal (enable flag on supported N2D/C2D/C3/C3D machine series) |
| **Additional Cost** | Free | Cloud KMS active key version + API operations (+ HSM/EKM fees) | Free on GCP (customer pays for own key vault) | Minor compute overhead (~1–5% memory encryption latency) |

---

## 2. Deep Dive into Each Encryption Model

### A. Google-Managed Encryption Keys (GMEK)
- Every object in Cloud Storage, table in BigQuery, and block on a Compute Engine Persistent Disk is broken into chunks, encrypted with a unique DEK, and wrapped by Google-managed KEKs stored in Google's internal KMS.
- Even if a physical hard drive is stolen from a Google data center, the raw sectors are cryptographically unintelligible.
- **When to use:** Default baseline for non-regulated workloads where you do not need customer-controlled rotation schedules or an independent cryptographic kill-switch.

### B. Customer-Managed Encryption Keys (CMEK)
- You own the KEK in **Cloud KMS** (Software, FIPS 140-2 Level 3 Cloud HSM, or external Cloud EKM).
- Google Cloud services still generate fast per-chunk DEKs, but they call *your* Cloud KMS CryptoKey to wrap and unwrap those DEKs.
- **Region Co-location Rule:** The Cloud KMS key location **must match** the resource location:
  - Regional Compute Engine disk in `us-central1-a` -> requires key in `us-central1`.
  - Multi-region Cloud Storage bucket in `EU` -> requires key in `europe` (multi-region).
  - Dual-region bucket in `nam4` -> requires key in `nam4`.
- **When to use:** Almost all enterprise compliance mandates (PCI-DSS, HIPAA, SOC 2, ISO 27001, FedRAMP) requiring auditable key access logs, custom rotation periods, HSM/EKM backing, and centralized revocation.

### C. Customer-Supplied Encryption Keys (CSEK)
- You generate a raw **256-bit (32-byte) AES key** locally, base64-encode it, and supply it in HTTP headers (`x-goog-encryption-key` + SHA-256 hash) or `gcloud` flags on **every single read, write, or disk attach operation**.
- Google uses the key strictly in memory to encrypt/decrypt the DEK and immediately purges it when the request finishes.
- **Critical Limitations:**
  - Supported **exclusively on Cloud Storage (GCS) and Compute Engine Persistent Disks/Images**.
  - Incompatible with BigQuery, Cloud SQL, GKE etcd encryption, GCS Signed URLs, and Cloud CDN.
  - Because losing the raw key means irreversible data destruction, modern regulated architectures almost always choose **Cloud EKM (CMEK with an external KMS)** instead of raw CSEK—gaining external key custody across 40+ services with automated rotation and Key Access Justifications.

### D. Confidential Computing (Encryption-in-Use)
- Traditional at-rest encryption (GMEK/CMEK/CSEK) decrypts data into plaintext inside RAM while the CPU processes it.
- **Confidential VMs** and **Confidential GKE Nodes** leverage **AMD SEV / SEV-SNP** (N2D, C2D, C3D) and **Intel TDX** (C3) hardware extensions to encrypt all VM memory pages with dedicated hardware keys generated inside the CPU silicon.
- Provides **hardware attestation** reports proving that workloads are running inside genuine encrypted memory enclaves—protecting sensitive ML models, PII processing, and multi-party clean rooms (Confidential Space).

---

## 3. The CMEK Service Agent IAM Pattern

A common pitfall when configuring CMEK is granting KMS permissions to the *developer* instead of the **Google-managed Service Agent** that actually executes background encryption/decryption.

```text
+-----------------------------------+       +----------------------------------------+
| Workload Project (app-prod-01)    |       | Central KMS Project (sec-kms-prod-01)  |
|                                   |       |                                        |
|  [GCS Bucket / BQ / Cloud SQL]    |       |  [Key Ring: prod-us-ring]              |
|        │                          |       |     └── [CryptoKey: data-cmek]         |
|        ▼                          |       |           IAM Policy Binding:          |
|  Google-Managed Service Agent ────┼──────►│           roles/cloudkms.              |
|  service-123456@gs-project-       |  Wrap |           cryptoKeyEncrypterDecrypter  |
|  accounts.iam.gserviceaccount.com | /Unwrap                                        |
+-----------------------------------+       +----------------------------------------+
```

### Standard Google-Managed Service Agent Identities

| GCP Service | Service Agent Email Pattern | CLI Command to Provision / Retrieve |
| :--- | :--- | :--- |
| **Cloud Storage (GCS)** | `service-PROJECT_NUMBER@gs-project-accounts.iam.gserviceaccount.com` | `gcloud storage service-agent --project=PROJECT_ID` |
| **Compute Engine (PDs/Images)** | `service-PROJECT_NUMBER@compute-system.iam.gserviceaccount.com` | Auto-created on `compute.googleapis.com` enable |
| **BigQuery** | `bq-PROJECT_NUMBER@bigquery-encryption.iam.gserviceaccount.com` | `bq show --encryption_service_account --project_id=PROJECT_ID` |
| **Cloud SQL** | `service-PROJECT_NUMBER@gcp-sa-cloud-sql.iam.gserviceaccount.com` | `gcloud beta services identity create --service=sqladmin.googleapis.com` |
| **Pub/Sub** | `service-PROJECT_NUMBER@gcp-sa-pubsub.iam.gserviceaccount.com` | `gcloud beta services identity create --service=pubsub.googleapis.com` |
| **Secret Manager** | `service-PROJECT_NUMBER@gcp-sa-secretmanager.iam.gserviceaccount.com` | `gcloud beta services identity create --service=secretmanager.googleapis.com` |
| **GKE (Application-layer etcd)** | `service-PROJECT_NUMBER@container-engine-robot.iam.gserviceaccount.com` | Auto-created on `container.googleapis.com` enable |

> **Rule of Thumb:** Grant `roles/cloudkms.cryptoKeyEncrypterDecrypter` to the **Service Agent** on the **CryptoKey** *before* creating the CMEK-protected resource, otherwise resource provisioning immediately fails with `PERMISSION_DENIED`.

---

## 4. Enforcing CMEK at Scale with Organization Policies

To prevent teams from accidentally deploying unencrypted (GMEK-only) buckets or pointing resources to unauthorized dev KMS keys, apply **CMEK Organization Policies** at the Organization or Folder level:

1. **`constraints/gcp.restrictNonCmekServices`** (Deny list of services):
   - Blocks creation of new resources in specified services (e.g., `storage.googleapis.com`, `bigquery.googleapis.com`, `compute.googleapis.com`, `sqladmin.googleapis.com`) unless a valid CMEK key is explicitly attached.
   - Note: Does **not** retroactively break existing GMEK resources; it enforces compliance on all newly created resources.
2. **`constraints/gcp.restrictCmekCryptoKeyProjects`** (Allow list):
   - Restricts CMEK keys to originate strictly from designated central security projects (e.g., `under:projects/prod-kms-security-01` or `under:folders/security-kms-folder`).
3. **`constraints/cloudkms.allowedProtectionLevels`**:
   - Enforces that only `HSM` or `EXTERNAL_VPC` keys can be created within regulated folders.
4. **`constraints/cloudkms.minimumDestroyScheduledDuration`**:
   - Enforces a minimum recovery window (e.g., 30 days) so a compromised admin cannot execute instant cryptographic shredding.

---

## 5. Cryptographic Shredding & Key Revocation Impact

One of CMEK's strongest capabilities is acting as a **cryptographic kill-switch**. Disabling a `CryptoKeyVersion`, scheduling it for destruction, or revoking the Service Agent's IAM binding cuts off data access—however, each GCP service handles revocation slightly differently due to DEK caching:

| Service | Immediate Impact of Disabling/Revoking CMEK Key | Recovery Behavior if Key Re-enabled |
| :--- | :--- | :--- |
| **Cloud Storage (GCS)** | Reads/downloads of objects encrypted by that key version fail with KMS errors once short DEK caches expire (seconds to minutes). | Objects become readable again once the key version is re-enabled and IAM restored. |
| **BigQuery** | Queries, exports, and table previews fail immediately when attempting to unwrap table DEKs. | Queries resume cleanly after restoring key access. |
| **Cloud SQL** | Existing instances **automatically shut down / enter `SUSPENDED` state** (typically within 1 hour, or immediately upon failover/restart). Backups tied to that key become unrecoverable. | Must re-enable key and manually restart/restore the Cloud SQL instance. |
| **Compute Engine PD** | Running VMs continue operating while the unwrapped DEK remains cached in hypervisor RAM, but the disk **cannot be attached, snapshotted, or booted** once the VM stops or migrates. | Re-enable key to boot/attach disk again. |

> **Warning:** Permanently reaching the `DESTROYED` state after `destroy_scheduled_duration` constitutes **irreversible cryptographic shredding**—even Google Support cannot recover the data.

---

## 6. Implementation: Console UI, gcloud CLI & Terraform

### Google Cloud Console Path
1. **Cloud Storage CMEK:** Go to **Cloud Storage -> Buckets -> Create** -> **Choose how to protect object data** -> select **Customer-managed encryption key (CMEK)** -> pick your KMS key. The Console even offers a one-click **Grant** button if the GCS Service Agent lacks `cryptoKeyEncrypterDecrypter`.
2. **Organization Policy:** Go to **IAM & Admin -> Organization Policies** -> search `Restrict non-CMEK services` (`gcp.restrictNonCmekServices`) -> click **Manage Policy** -> add `storage.googleapis.com` and `bigquery.googleapis.com` under Denied values.

### gcloud CLI: CMEK on GCS, BigQuery & Compute Disk (+ CSEK Example)
```bash
export APP_PROJECT="prod-app-01"
export KMS_KEY="projects/prod-kms-security-01/locations/us-central1/keyRings/prod-ring/cryptoKeys/data-cmek"

# 1. Discover GCS Service Agent & bind KMS IAM role
GCS_SA=$(gcloud storage service-agent --project="${APP_PROJECT}")
gcloud kms keys add-iam-policy-binding "${KMS_KEY}" \
  --member="serviceAccount:${GCS_SA}" \
  --role="roles/cloudkms.cryptoKeyEncrypterDecrypter"

# 2. Create CMEK-encrypted Cloud Storage bucket (must match key location!)
gcloud storage buckets create "gs://${APP_PROJECT}-cmek-vault" \
  --project="${APP_PROJECT}" \
  --location="us-central1" \
  --default-encryption-key="${KMS_KEY}" \
  --uniform-bucket-level-access

# 3. Create CMEK-encrypted BigQuery Dataset
BQ_SA=$(bq show --encryption_service_account --project_id="${APP_PROJECT}" | awk '{print $NF}')
gcloud kms keys add-iam-policy-binding "${KMS_KEY}" \
  --member="serviceAccount:${BQ_SA}" \
  --role="roles/cloudkms.cryptoKeyEncrypterDecrypter"

bq mk --dataset \
  --location="us-central1" \
  --default_kms_key="${KMS_KEY}" \
  "${APP_PROJECT}:regulated_finance"

# 4. Create CMEK-encrypted Compute Engine Persistent Disk
PROJECT_NUM=$(gcloud projects describe "${APP_PROJECT}" --format="value(projectNumber)")
gcloud kms keys add-iam-policy-binding "${KMS_KEY}" \
  --member="serviceAccount:service-${PROJECT_NUM}@compute-system.iam.gserviceaccount.com" \
  --role="roles/cloudkms.cryptoKeyEncrypterDecrypter"

gcloud compute disks create "prod-db-disk-cmek" \
  --project="${APP_PROJECT}" \
  --zone="us-central1-a" \
  --size="100GB" \
  --type="pd-ssd" \
  --kms-key="${KMS_KEY}"

# 5. CSEK Example (GCS upload using local raw 256-bit key — NOT stored by Google)
RAW_CSEK=$(openssl rand -base64 32)
echo "top-secret-ledger" > ledger.txt
gcloud storage cp ledger.txt "gs://${APP_PROJECT}-cmek-vault/ledger-csek.txt" \
  --encryption-key="${RAW_CSEK}"
```

### Terraform: CMEK Across GCS, BigQuery & Persistent Disk
```hcl
data "google_project" "app" {
  project_id = var.app_project_id
}

data "google_storage_project_service_account" "gcs_account" {
  project = var.app_project_id
}

# Bind Service Agents to the central CryptoKey
resource "google_kms_crypto_key_iam_member" "gcs_cmek" {
  crypto_key_id = var.kms_crypto_key_id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = "serviceAccount:${data.google_storage_project_service_account.gcs_account.email_address}"
}

resource "google_kms_crypto_key_iam_member" "bq_cmek" {
  crypto_key_id = var.kms_crypto_key_id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = "serviceAccount:bq-${data.google_project.app.number}@bigquery-encryption.iam.gserviceaccount.com"
}

resource "google_kms_crypto_key_iam_member" "compute_cmek" {
  crypto_key_id = var.kms_crypto_key_id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = "serviceAccount:service-${data.google_project.app.number}@compute-system.iam.gserviceaccount.com"
}

# 1. CMEK Cloud Storage Bucket
resource "google_storage_bucket" "regulated_bucket" {
  name                        = "${var.app_project_id}-cmek-vault"
  project                     = var.app_project_id
  location                    = "US-CENTRAL1"
  uniform_bucket_level_access = true

  encryption {
    default_kms_key_name = var.kms_crypto_key_id
  }

  depends_on = [google_kms_crypto_key_iam_member.gcs_cmek]
}

# 2. CMEK BigQuery Dataset
resource "google_bigquery_dataset" "regulated_dataset" {
  dataset_id = "regulated_finance"
  project    = var.app_project_id
  location   = "us-central1"

  default_encryption_configuration {
    kms_key_name = var.kms_crypto_key_id
  }

  depends_on = [google_kms_crypto_key_iam_member.bq_cmek]
}

# 3. CMEK Compute Persistent Disk
resource "google_compute_disk" "regulated_disk" {
  name    = "prod-db-disk-cmek"
  project = var.app_project_id
  zone    = "us-central1-a"
  size    = 100
  type    = "pd-ssd"

  disk_encryption_key {
    kms_key_self_link = var.kms_crypto_key_id
  }

  depends_on = [google_kms_crypto_key_iam_member.compute_cmek]
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Cloud KMS Symmetric Asymmetric Keys and Envelope Encryption](./01-Cloud-KMS-Symmetric-Asymmetric-Keys-and-Envelope-Encryption.md) | [Index](../../../README.md) | [03 - Cloud Armor DDoS Protection WAF and IP Rate Limiting →](./03-Cloud-Armor-DDoS-Protection-WAF-and-IP-Rate-Limiting.md) |
