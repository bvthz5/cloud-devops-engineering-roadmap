# 06 - S3 Versioning, MFA Delete, CRR/SRR Replication & Object Lock (WORM)

> **Focus:** Protecting data against accidental deletion, ransomware, and regional disasters using S3 Versioning & Delete Markers, MFA Delete, Cross-Region Replication (CRR) vs. Same-Region Replication (SRR), Replication Time Control (RTC), S3 Batch Replication, and S3 Object Lock (WORM Compliance vs. Governance Mode).

---

## 📚 1. S3 Versioning, Delete Markers & MFA Delete

Enabling **S3 Versioning** retains every historical variant of an object (identified by a unique `VersionId`) inside the same bucket. Once enabled, Versioning can **never be completely disabled**—only **Suspended**!

```text
Uploading & Deleting "report.pdf" in a Versioned Bucket:

  1. PUT report.pdf (v1)   ──► VersionId: a1b2  (Latest)
  2. PUT report.pdf (v2)   ──► VersionId: c3d4  (Latest) | a1b2 preserved underneath!
  3. DELETE report.pdf     ──► Inserts a 0-byte [Delete Marker: e5f6] on top!
                               • Plain GET returns 404 Not Found.
                               • v1 (a1b2) and v2 (c3d4) are STILL SAFE AND INTACT!
  4. RESTORE report.pdf    ──► DELETE the Delete Marker (VersionId: e5f6) ──► v2 is instantly restored!
  5. PERMANENT DELETE      ──► DELETE specifying exact VersionId (c3d4) ──► Irreversibly erased!
```

### MFA Delete (Extra Guardrail Against Compromised Admin Accounts)
- Requires a physical/virtual **MFA 6-digit code** before permanently deleting an object version OR suspending bucket versioning.
- **Classic AWS Exam Rules for MFA Delete:**
  1. Versioning MUST be enabled first.
  2. **ONLY the AWS Account Root User** can enable/disable MFA Delete—and **ONLY via AWS CLI/API** (not via the AWS Console UI!).

---

## 🌍 2. S3 Replication: CRR vs. SRR, RTC & Batch Replication

```text
┌──────────────────────────────┐        Async Replication        ┌──────────────────────────────┐
│ Source Bucket (us-east-1)    │       via IAM Replication Role  │ Destination Bucket           │
│  • Versioning: ENABLED       ├────────────────────────────────►│  • Versioning: ENABLED       │
│  • Can filter by Prefix/Tag  │   CRR → eu-west-1 / us-west-2   │  • Same OR Cross-Account!    │
│                              │   SRR → us-east-1 (same region) │  • Can change Storage Class! │
└──────────────────────────────┘                                 └──────────────────────────────┘
```

### Cross-Region Replication (CRR) vs. Same-Region Replication (SRR)

| Feature | Cross-Region Replication (CRR) | Same-Region Replication (SRR) |
| :--- | :--- | :--- |
| **Destination Region** | **Different AWS Region** (e.g., `us-east-1` → `eu-central-1`) | **Same AWS Region** (e.g., `us-east-1` → `us-east-1`) |
| **Primary Use Cases** | **Disaster Recovery**, global low-latency read access, regulatory geographic separation | **Log aggregation** across accounts, live sync between Prod & Test accounts, **data sovereignty compliance** (keep backup in same country!) |
| **Inter-Region Egress Fee?** | Yes (standard cross-region transfer fee) | **`$0` inter-region transfer fee** |

### 6 Critical S3 Replication Behaviors & Gotchas (Must Know for Exams!)
1. **Versioning MUST be enabled on BOTH Source AND Destination buckets.**
2. **Replication Is NOT Retroactive!** Enabling CRR/SRR only replicates **new objects uploaded AFTER activation**. To copy pre-existing objects, run **S3 Batch Replication**!
3. **Permanent Deletes (`VersionId`) are NEVER replicated** (protects your backup bucket from malicious/accidental mass-deletion!).
4. **Delete Markers are NOT replicated by default** (you can explicitly opt-in to `DeleteMarkerReplication` if desired).
5. **No Transitive Chaining:** If Bucket A replicates to Bucket B, and Bucket B replicates to Bucket C, objects from A will **NOT** chain into C.
6. **S3 Replication Time Control (RTC):** Optional SLA feature guaranteeing **99.99% of objects replicate within 15 minutes** (most in seconds) with CloudWatch replication metrics.
7. **SSE-KMS Replication:** Requires explicitly granting the IAM Replication Role `kms:Decrypt` on the Source CMK and `kms:Encrypt` on the Destination Region's CMK!

---

## 🔒 3. S3 Object Lock (WORM — Write Once, Read Many)

**S3 Object Lock** prevents objects from being deleted or overwritten for a fixed retention period or indefinitely—meeting strict **SEC Rule 17a-4(f), FINRA, CFTC, HIPAA, and ransomware vault** requirements. *(Note: Versioning is automatically enabled and cannot be suspended when Object Lock is active.)*

| Protection Mode | Who Can Delete or Shorten Retention? | Best Use Case |
| :--- | :--- | :--- |
| **Compliance Mode** | **NOBODY — NOT EVEN THE AWS ACCOUNT ROOT USER!** (Not even AWS Support can override it before the timer expires!) | Strict financial/legal compliance (SEC 17a-4) & air-gapped ransomware immutability vaults. |
| **Governance Mode** | Protected from regular users/admins; ONLY principals with explicit **`s3:BypassGovernanceRetention`** IAM permission can delete/shorten it. | Testing retention rules safely or protecting production backups while retaining break-glass cleanup ability. |
| **Legal Hold (`ON` / `OFF`)** | Blocks ALL deletions **indefinitely** (independent of retention date) until an authorized user with `s3:PutObjectLegalHold` switches it `OFF`. | Active lawsuits, e-discovery, or forensic security investigations. |

---

## 💻 4. Configuration via Console, AWS CLI v2 & Terraform

### AWS Management Console Steps (Enabling CRR + Object Lock)
1. **Object Lock:** When creating a new bucket (or on an existing versioned bucket), enable **Bucket Versioning** → expand **Advanced settings** → enable **Object Lock** → configure **Default retention** (e.g., `Governance` or `Compliance`, `7 years`).
2. **Replication Rule:** Open Source Bucket → **Management** tab → **Replication rules** → **Create replication rule**:
   - Select destination bucket (same or different AWS account/region), choose or auto-create an **IAM Role**, optionally check **Replicate objects encrypted with AWS KMS**, optionally change destination storage class (e.g., directly to **Glacier Instant Retrieval** to save DR storage costs!), and enable **RTC** if a 15-minute SLA is required.

### AWS CLI v2 Commands (Versioning, Restore Deleted File & Object Lock)
```bash
# 1. Create a bucket with Object Lock enabled
aws s3api create-bucket \
  --bucket acme-ransomware-vault-2025 \
  --object-lock-enabled-for-bucket

# 2. Set default 30-day Governance retention on all uploaded objects
aws s3api put-object-lock-configuration \
  --bucket acme-ransomware-vault-2025 \
  --object-lock-configuration '{
    "ObjectLockEnabled": "Enabled",
    "Rule": { "DefaultRetention": { "Mode": "GOVERNANCE", "Days": 30 } }
  }'

# 3. HOW TO RESTORE AN ACCIDENTALLY DELETED FILE IN A VERSIONED BUCKET:
# Step A: List versions & Delete Markers to find the Delete Marker's VersionId
aws s3api list-object-versions \
  --bucket acme-datalake-prod-2025 \
  --prefix "finance/report.pdf"

# Step B: Delete ONLY the Delete Marker -> original file instantly reappears!
aws s3api delete-object \
  --bucket acme-datalake-prod-2025 \
  --key "finance/report.pdf" \
  --version-id "<DELETE_MARKER_VERSION_ID>"
```

### Terraform HCL (S3 Versioning + Cross-Region Replication + Object Lock)
```hcl
resource "aws_s3_bucket" "vault" {
  bucket              = "acme-immutable-vault-prod"
  object_lock_enabled = true
}

resource "aws_s3_bucket_versioning" "vault" {
  bucket = aws_s3_bucket.vault.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_object_lock_configuration" "vault" {
  bucket = aws_s3_bucket.vault.id

  rule {
    default_retention {
      mode = "COMPLIANCE"
      days = 2555 # 7-year immutable WORM lock!
    }
  }
}

resource "aws_s3_bucket_replication_configuration" "crr_to_west" {
  depends_on = [aws_s3_bucket_versioning.vault]
  role       = aws_iam_role.s3_replication.arn
  bucket     = aws_s3_bucket.vault.id

  rule {
    id     = "replicate-all-to-dr"
    status = "Enabled"

    destination {
      bucket        = aws_s3_bucket.vault_dr_west.arn
      storage_class = "STANDARD_IA"
      replication_time {
        status = "Enabled"
        time { minutes = 15 }
      }
      metrics {
        status = "Enabled"
        event_threshold { minutes = 15 }
      }
    }
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - S3 Encryption SSE S3 SSE KMS SSE C and Client Side](./05-S3-Encryption-SSE-S3-SSE-KMS-SSE-C-and-Client-Side.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
