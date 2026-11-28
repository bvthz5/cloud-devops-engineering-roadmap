# Cloud KMS: Symmetric/Asymmetric Keys and Envelope Encryption

Cloud Key Management Service (Cloud KMS) is Google Cloud's centralized, low-latency, high-availability cryptographic key management control plane. It lets security teams generate, import, rotate, audit, and destroy cryptographic keys used to protect sensitive data across GCP services (via CMEK) and custom applications (via Cloud KMS APIs), without ever exposing raw key material to application developers or service accounts.

---

## 1. Cloud KMS Resource Hierarchy

Every cryptographic asset in Cloud KMS lives inside a strict four-tier resource hierarchy. Understanding the mutability rules at each level is critical for production design and compliance.

```text
Organization / Folder
  └── Dedicated KMS Project (e.g., prod-kms-security-01)
        └── Location (e.g., us-central1, europe-west4, us, global)
              └── Key Ring (Logical grouping — CANNOT BE DELETED!)
                    └── CryptoKey (Logical key identity — CANNOT BE DELETED!)
                          ├── CryptoKeyVersion 1 (ENABLED — historical decrypt)
                          ├── CryptoKeyVersion 2 (ENABLED — historical decrypt)
                          └── CryptoKeyVersion 3 (PRIMARY — active encrypt & decrypt)
```

### Resource Lifecycle & Immutability Rules

| Resource Level | Full Resource Name Pattern | Deletable? | Billing Impact | Key Operational Constraint |
| :--- | :--- | :--- | :--- | :--- |
| **Location** | `projects/{p}/locations/{loc}` | N/A | None | Must match the location of CMEK resources (e.g., `us-central1` disk needs `us-central1` key; `us` multi-region bucket needs `us` key). |
| **Key Ring** | `.../keyRings/{ring}` | **No** (permanent) | Free (metadata only) | Used as an IAM boundary and organizational container. Choose naming conventions carefully because names cannot be reclaimed. |
| **CryptoKey** | `.../cryptoKeys/{key}` | **No** (permanent) | Free (metadata only) | Holds purpose, protection level, rotation policy, and `destroy_scheduled_duration` (immutable after creation). |
| **CryptoKeyVersion** | `.../cryptoKeyVersions/{v}` | **Yes** (key material only) | Billed per active version + crypto operations | Only the underlying cryptographic key material is destroyed after the scheduled destruction window; version metadata remains permanently in `DESTROYED` state. |

> **Why can't Key Rings or CryptoKeys be deleted?**
> Preventing deletion eliminates the risk of resource-name reuse attacks, where an attacker or misconfigured automation recreates a key with the same resource path and accidentally grants unintended IAM permissions or confuses audit trails tied to historical ciphertexts.

---

## 2. Protection Levels: Software vs Cloud HSM vs Cloud EKM

Cloud KMS lets you choose the physical and sovereign trust boundary where your key material is generated, stored, and executed.

| Dimension | Software (`SOFTWARE`) | Cloud HSM (`HSM`) | Cloud EKM (`EXTERNAL` / `EXTERNAL_VPC`) |
| :--- | :--- | :--- | :--- |
| **Where Key Material Lives** | Google-managed multi-tenant KMS software (BoringCrypto) | Dedicated FIPS 140-2 Level 3 certified hardware security modules managed by Google | External KMS appliance outside Google Cloud (Thales CipherTrust, Fortanix DSM, Futurex, Entrust, Utimaco) |
| **Key Export / Extraction** | Never leaves KMS in plaintext | Never leaves HSM silicon boundary in plaintext | Never enters Google infrastructure at rest; operations execute remotely at partner KMS |
| **Compliance & Sovereignty** | General enterprise, SOC 2, ISO 27001 | PCI-DSS, HIPAA, FedRAMP High, cryptographic HSM attestation certificates | Strict data sovereignty (EU Schrems II, financial regulators requiring external hold-your-own-key / HYOK) |
| **Connectivity & Latency** | Sub-millisecond internal Google RPC | Low-latency internal Google RPC | Higher latency; connects via Internet TLS (`EXTERNAL`) or private VPC / Private Service Connect (`EXTERNAL_VPC`) |
| **Key Access Justifications (KAJ)** | Not available | Not available | **Supported** — inspect and programmatically approve/deny *why* Google requested key access |
| **Availability Dependency** | Google Cloud KMS SLA (99.95%+) | Google Cloud KMS SLA | Depends on customer's external KMS uptime and network path |

> **Architect's Tip on Cloud EKM:** Always prefer **`EXTERNAL_VPC`** (via an `EkmConnection` over Cloud VPN/Interconnect and Private Service Connect) over public-internet `EXTERNAL` for production workloads. If your external KMS goes offline, every GCP resource relying on that EKM key for new DEK unwrapping will experience immediate errors.

---

## 3. Cryptographic Key Purposes & Algorithms

When creating a `CryptoKey`, you select an immutable `purpose`:

1. **Symmetric Encrypt / Decrypt (`ENCRYPT_DECRYPT`)**
   - Uses **AES-256-GCM** (authenticated encryption with associated data — AEAD).
   - Used for all GCP **CMEK integrations** and application-level envelope encryption.
   - Supports **automated key rotation** and optional Additional Authenticated Data (AAD) to bind ciphertext to a context (e.g., tenant ID or row ID).
   - Direct API payload size limit: **64 KiB** (explicitly designed to wrap DEKs, not bulk files).

2. **Asymmetric Signing (`ASYMMETRIC_SIGN`)**
   - Algorithms: RSA-PSS / RSA-PKCS1 (2048, 3072, 4096-bit) and Elliptic Curve ECDSA (P-256, P-384, secp256k1).
   - Private key stays inside Cloud KMS/HSM; public key can be freely downloaded (`gcloud kms keys versions get-public-key`).
   - Ideal for JWT signing, Binary Authorization container attestations, code signing, and PKI/Certificate Authority Service roots.

3. **Asymmetric Decryption (`ASYMMETRIC_DECRYPT`)**
   - Algorithms: RSA-OAEP (2048, 3072, 4096-bit with SHA-1/256/512).
   - External clients encrypt payloads using the downloadable public key; only principals with `roles/cloudkms.cryptoKeyDecrypter` can decrypt inside GCP.

4. **Message Authentication Codes (`MAC`)**
   - Algorithms: `HMAC_SHA256`, `HMAC_SHA1`, `HMAC_SHA384`, `HMAC_SHA512`.
   - Generates and verifies fast cryptographic message digests without exposing the shared HMAC secret to callers.

5. **Raw Symmetric Encryption (`RAW_ENCRYPT_DECRYPT`)**
   - Supports `AES_128_GCM`, `AES_256_GCM`, `AES_128_CBC`, `AES_256_CBC`, `AES_128_CTR`, `AES_256_CTR` without Cloud KMS's proprietary framing header—used for migrating legacy cryptographic formats.

---

## 4. Envelope Encryption Mechanics

Cloud KMS is **not** meant to encrypt gigabytes of application payloads directly over HTTP/gRPC (symmetric payloads are capped at 64 KiB). Instead, both Google Cloud services (GCS, BigQuery, Compute Engine) and well-architected applications use **Envelope Encryption**.

```text
ENCRYPTION FLOW (Local Compute + Cloud KMS)
===========================================
[Plaintext File / Data Chunks (10 GB)]
         │
         ├──► Generate ephemeral 256-bit DEK locally in RAM
         │
         ├──► Encrypt Data locally with DEK (AES-256-GCM) ──► [Ciphertext Chunks]
         │                                                           │
         └──► Send 32-byte DEK to Cloud KMS ──► Wrap with KEK ──► [Wrapped DEK]
                                                (stays in KMS)       │
                                                                     ▼
                                                  Store [Ciphertext + Wrapped DEK]
                                                  (Zeroize plaintext DEK from RAM!)

DECRYPTION FLOW
===============
Read [Ciphertext + Wrapped DEK]
         │
         ├──► Send 32-byte Wrapped DEK to Cloud KMS ──► Unwrap with KEK ──► [Plaintext DEK]
         │                                                                        │
         └────────────────────────► Decrypt Ciphertext locally in RAM ◄───────────┘
```

### Why Envelope Encryption Wins in Production
- **Throughput & Cost:** Only a single 32-byte DEK travels to Cloud KMS per object or chunk—avoiding network bottlenecks and per-operation KMS API costs on bulk data.
- **Fast KEK Rotation:** Rotating a Key Encryption Key (KEK) in Cloud KMS does not require rewriting petabytes of data; new objects simply wrap their DEKs under the new KEK version, or you re-wrap only the tiny DEK headers.
- **Blast-Radius Isolation:** Every object/chunk gets a unique DEK; compromising one DEK never exposes other objects.

---

## 5. Key Rotation, Scheduled Destruction & Cloud KMS Autokey

### Automated Key Rotation
- Applies to symmetric (`ENCRYPT_DECRYPT`) and `MAC` keys.
- Configured via `rotation_period` (minimum 1 day / `86400s`, common enterprise standard: **90 days / `7776000s`**) and `next_rotation_time`.
- **Crucial Behavior:** When Cloud KMS rotates a key, it generates a new `CryptoKeyVersion` and promotes it to `PRIMARY`. **All previous versions remain `ENABLED`** so existing data encrypted with older DEKs/KEKs remains decryptable!
- Rotation **does not** automatically re-encrypt existing objects in GCS or tables in BigQuery; to re-encrypt old objects under the new primary version, rewrite them (e.g., `gcloud storage objects update --encryption-key=...`) or run a Dataflow/Storage Transfer re-encryption job.

### Scheduled Key Destruction
- To protect against accidental or malicious instant cryptographic shredding, Cloud KMS enforces a mandatory waiting period (`destroy_scheduled_duration`) when destroying a `CryptoKeyVersion`.
- **Default:** 30 days (`2592000s`). **Configurable range:** 24 hours (`86400s`) to 120 days (`10368000s`) at key creation time (immutable once set).
- During `DESTROY_SCHEDULED`, the key version is immediately unusable for encrypt/decrypt operations (allowing instant emergency revocation), yet an authorized admin can still run `restore` before the countdown expires. Once elapsed, the version enters `DESTROYED` permanently.

### Cloud KMS Autokey
Managing CMEK manually at scale (creating key rings per region, creating keys per resource, wiring Google-managed Service Agent IAM roles) creates massive operational friction. **Cloud KMS Autokey** automates this at the folder level:
1. Security admins configure a central **Key Project** and link it to a target **Resource Folder**.
2. When a developer provisions a GCS bucket, BigQuery dataset, Compute disk, or Secret Manager secret with Autokey enabled, Autokey dynamically mints a dedicated CryptoKey in the central Key Project, grants `roles/cloudkms.cryptoKeyEncrypterDecrypter` to the service agent, and returns the key reference.
3. Enforces consistent **separation of duties**, uniform rotation policies, and optional HSM protection across hundreds of projects automatically.

---

## 6. IAM Least Privilege & Separation of Duties

Production environments must strictly isolate **who manages keys** from **who uses keys to access data**:

| IAM Role | Capabilities | Intended Principal |
| :--- | :--- | :--- |
| `roles/cloudkms.admin` | Create key rings/keys, rotate, schedule destruction, edit KMS IAM policies. **Cannot encrypt or decrypt data!** | Dedicated Security / Key Custodian Team |
| `roles/cloudkms.cryptoKeyEncrypterDecrypter` | Call `encrypt` and `decrypt` on key versions. **Cannot destroy keys, rotate, or alter IAM!** | Application Service Accounts & GCP Service Agents |
| `roles/cloudkms.cryptoKeyEncrypter` | Encrypt-only (e.g., write-only log forwarders or ingestion pipelines) | Ingestion Service Accounts |
| `roles/cloudkms.cryptoKeyDecrypter` | Decrypt-only (e.g., downstream decryption/reporting jobs) | Analytics / Audit Service Accounts |
| `roles/cloudkms.signerVerifier` | Sign digests and fetch public keys for asymmetric signing keys | CI/CD Attestation / Auth Services |
| `roles/cloudkms.viewer` | Read-only metadata inspection (no crypto operations) | Security Auditors / Monitoring |

> **Critical Anti-Pattern:** Never place Cloud KMS keys inside the same project where application engineers hold `roles/owner` or `roles/editor`, because project Owners can grant themselves both `cloudkms.admin` and `cloudkms.cryptoKeyEncrypterDecrypter`, breaking separation of duties. Always isolate KMS keys in a locked-down **Central KMS Project**.

---

## 7. Implementation: Console UI, gcloud CLI & Terraform

### Google Cloud Console Path
1. Navigate to **Security -> Key Management** (`console.cloud.google.com/security/kms`).
2. Click **+ Create Key Ring** -> provide a permanent name (e.g., `prod-app-keyring`) and select **Location type** (`Region`, `Dual-region`, `Multi-region`, or `Global`).
3. Click **+ Create Key** -> select **Generated key**, choose **Protection level** (`Software` or `HSM`), **Purpose** (`Symmetric encrypt/decrypt`), set **Rotation period** (e.g., `90 days`), and configure **Destroy scheduled duration** (e.g., `30 days`).
4. Open the key's **Permissions** tab -> grant `Cloud KMS CryptoKey Encrypter/Decrypter` strictly to the target workload Service Account or GCP Service Agent.

### gcloud CLI Reference
```bash
export KMS_PROJECT="prod-kms-security-01"
export LOCATION="us-central1"
export KEY_RING="prod-payments-ring"
export CRYPTO_KEY="payments-cmek-hsm"

# 1. Enable Cloud KMS API
gcloud services enable cloudkms.googleapis.com --project="${KMS_PROJECT}"

# 2. Create a regional Key Ring (permanent)
gcloud kms keyrings create "${KEY_RING}" \
  --location="${LOCATION}" \
  --project="${KMS_PROJECT}"

# 3. Create an HSM-backed symmetric CryptoKey with 90-day rotation & 30-day destruction window
gcloud kms keys create "${CRYPTO_KEY}" \
  --location="${LOCATION}" \
  --keyring="${KEY_RING}" \
  --purpose="encryption" \
  --protection-level="hsm" \
  --rotation-period="90d" \
  --next-rotation-time="2026-12-31T00:00:00Z" \
  --destroy-scheduled-duration="30d" \
  --project="${KMS_PROJECT}"

# 4. Grant least-privilege Encrypter/Decrypter role to an application Service Account
gcloud kms keys add-iam-policy-binding "${CRYPTO_KEY}" \
  --location="${LOCATION}" \
  --keyring="${KEY_RING}" \
  --member="serviceAccount:payments-api@prod-app-01.iam.gserviceaccount.com" \
  --role="roles/cloudkms.cryptoKeyEncrypterDecrypter" \
  --project="${KMS_PROJECT}"

# 5. Encrypt & Decrypt a local 32-byte DEK file (Envelope Encryption test)
openssl rand 32 > dek.bin
gcloud kms encrypt \
  --location="${LOCATION}" \
  --keyring="${KEY_RING}" \
  --key="${CRYPTO_KEY}" \
  --plaintext-file="dek.bin" \
  --ciphertext-file="dek.bin.enc" \
  --project="${KMS_PROJECT}"

gcloud kms decrypt \
  --location="${LOCATION}" \
  --keyring="${KEY_RING}" \
  --key="${CRYPTO_KEY}" \
  --ciphertext-file="dek.bin.enc" \
  --plaintext-file="dek.decrypted.bin" \
  --project="${KMS_PROJECT}"

# 6. Schedule destruction (reversible) or restore a key version
gcloud kms keys versions destroy 1 \
  --location="${LOCATION}" --keyring="${KEY_RING}" --key="${CRYPTO_KEY}" \
  --project="${KMS_PROJECT}"

gcloud kms keys versions restore 1 \
  --location="${LOCATION}" --keyring="${KEY_RING}" --key="${CRYPTO_KEY}" \
  --project="${KMS_PROJECT}"
```

### Terraform Configuration
```hcl
resource "google_kms_key_ring" "payments_ring" {
  name     = "prod-payments-ring"
  location = "us-central1"
  project  = var.kms_project_id
}

resource "google_kms_crypto_key" "payments_cmek" {
  name                          = "payments-cmek-hsm"
  key_ring                      = google_kms_key_ring.payments_ring.id
  purpose                       = "ENCRYPT_DECRYPT"
  rotation_period               = "7776000s" # 90 days
  destroy_scheduled_duration    = "2592000s" # 30 days
  skip_initial_version_creation = false

  version_template {
    algorithm        = "GOOGLE_SYMMETRIC_ENCRYPTION"
    protection_level = "HSM" # SOFTWARE, HSM, EXTERNAL, or EXTERNAL_VPC
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_kms_crypto_key_iam_member" "app_encrypter_decrypter" {
  crypto_key_id = google_kms_crypto_key.payments_cmek.id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = "serviceAccount:payments-api@prod-app-01.iam.gserviceaccount.com"
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (10-Google-Cloud-Operations-Cloud-Monitoring-and-Logging)](../10-Google-Cloud-Operations-Cloud-Monitoring-and-Logging/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - CMEK Customer Managed Encryption Keys vs CSEK →](./02-CMEK-Customer-Managed-Encryption-Keys-vs-CSEK.md) |
