# 03 - S3 Lifecycle Rules: Transitions, Expirations & Multipart Cleanup

> **Focus:** Automating storage tier transitions and object deletions to slash S3 bills by 70–95%, S3 transition waterfall rules, minimum object size (128 KB) & duration traps, Noncurrent Version pruning, Aborting Incomplete Multipart Uploads, and Console + CLI + Terraform rules.

---

## 🔄 1. S3 Lifecycle Architecture & Valid Transition Waterfall

**Amazon S3 Lifecycle Policies** automatically move objects down to cheaper storage tiers as data ages (**Transition Actions**) and permanently delete obsolete objects, old versions, and orphaned uploads (**Expiration Actions**).

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       VALID S3 LIFECYCLE TRANSITION WATERFALL                          │
│                                                                                        │
│  [S3 Standard] ──(≥ 30d)──► [S3 Standard-IA / One Zone-IA]                             │
│        │                              │                                                │
│        ├──(0d+)──► [Intelligent-Tiering]                                               │
│        ├──(0d+)──► [Glacier Instant Retrieval]                                         │
│        │                              ▼                                                │
│        ├──(0d+)────────────► [Glacier Flexible Retrieval] (Min 90d storage charge)     │
│        │                              │                                                │
│        │                              ▼                                                │
│        └──(0d+)────────────► [Glacier Deep Archive]       (Min 180d storage charge)    │
│                                       │                                                │
│                                       ▼ (e.g., 7 years / 2,555 days)                   │
│                              [EXPIRATION (Permanent Delete)]                           │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Critical S3 Lifecycle Rules & Billing Traps (Exam Favorites!)

| Rule / Constraint | Exact Requirement | Hidden Trap If You Ignore It |
| :--- | :--- | :--- |
| **Minimum 30 Days Before IA** | Objects in `STANDARD` must stay **≥ 30 days** before transitioning to `STANDARD_IA` or `ONEZONE_IA`. | S3 rejects Lifecycle rules attempting to transition Standard → Standard-IA after 7 days! |
| **128 KB Minimum Object Size** | Objects **< 128 KB** are **NOT transitioned by default** to Standard-IA, One Zone-IA, or Glacier Instant Retrieval. | Even if forced via size filters, IA classes bill every tiny 5 KB JSON file **as if it were 128 KB**, which can actually **increase** your bill! |
| **Minimum Storage Duration** | `STANDARD_IA` / `ONEZONE_IA` = **30d** · `Glacier Instant` / `Flexible` = **90d** · `Deep Archive` = **180d**. | Deleting a 10 TB file from Deep Archive after 10 days still bills you for the remaining **170 days** early-deletion penalty! |
| **Versioned Buckets Trap** | `Expiration` on current objects only inserts a **Delete Marker**—the old version stays billed forever! | You MUST configure **`NoncurrentVersionTransitions`** AND **`NoncurrentVersionExpiration`** + **`ExpiredObjectDeleteMarker = true`**! |
| **Zombie Multipart Uploads** | Interrupted large uploads leave invisible orphaned chunks in S3 that **bill monthly storage forever**! | **ALWAYS** add an **`AbortIncompleteMultipartUpload` (`DaysAfterInitiation: 7`)** rule to EVERY S3 bucket! |

---

## 📊 2. S3 Storage Class Analysis (Data-Driven Lifecycle Tuning)

Not sure whether objects go cold after 30, 60, or 90 days? Enable **S3 Storage Class Analysis** on your bucket (or prefix/tag):
- Analyzes access patterns over 24–48 hours (and ongoing 30+ days) and exports daily CSV reports showing **exact age thresholds** when prefixes become infrequently accessed.
- If access patterns remain unpredictable forever, use **S3 Intelligent-Tiering** instead of rigid time-based Lifecycle rules!

---

## 🖥️ 3. Configuring Lifecycle Rules (Console, CLI v2 & Terraform)

### AWS Management Console Steps
1. Open **Amazon S3** → select your bucket → click the **Management** tab.
2. Under **Lifecycle rules**, click **Create lifecycle rule**.
3. **Rule name:** `prod-logs-tiering-and-cleanup`.
4. **Rule scope:** Choose **Limit the scope of this rule using one or more filters** (e.g., Prefix `logs/` or Object Tag `retention=standard`) OR **Apply to all objects**.
5. Check all 4 production actions:
   - **Move current versions of objects between storage classes** (`30d → Standard-IA`, `90d → Glacier Flexible`, `180d → Deep Archive`).
   - **Move noncurrent versions** (`30d → Glacier Flexible`).
   - **Permanently delete noncurrent versions** (`365d` after becoming noncurrent; optionally keep `NewerNoncurrentVersions = 3`).
   - **Delete expired object delete markers or incomplete multipart uploads** (`7 days`).
6. Review the visual transition timeline summary → click **Create rule**.

### Complete Production Lifecycle JSON via AWS CLI v2
```bash
cat <<'EOF' > lifecycle-policy.json
{
  "Rules": [
    {
      "ID": "ProdLogsArchiveAndVersionCleanup",
      "Status": "Enabled",
      "Filter": {
        "And": {
          "Prefix": "logs/",
          "ObjectSizeGreaterThan": 131072
        }
      },
      "Transitions": [
        { "Days": 30,  "StorageClass": "STANDARD_IA" },
        { "Days": 90,  "StorageClass": "GLACIER" },
        { "Days": 180, "StorageClass": "DEEP_ARCHIVE" }
      ],
      "NoncurrentVersionTransitions": [
        { "NoncurrentDays": 30, "StorageClass": "GLACIER" }
      ],
      "NoncurrentVersionExpiration": {
        "NoncurrentDays": 365,
        "NewerNoncurrentVersions": 3
      },
      "Expiration": {
        "Days": 2555
      }
    },
    {
      "ID": "CleanupZombieMultipartAndDeleteMarkers",
      "Status": "Enabled",
      "Filter": { "Prefix": "" },
      "AbortIncompleteMultipartUpload": {
        "DaysAfterInitiation": 7
      },
      "Expiration": {
        "ExpiredObjectDeleteMarker": true
      }
    }
  ]
}
EOF

aws s3api put-bucket-lifecycle-configuration \
  --bucket acme-datalake-prod-2025 \
  --lifecycle-configuration file://lifecycle-policy.json

# Verify active rules
aws s3api get-bucket-lifecycle-configuration --bucket acme-datalake-prod-2025
```

### Production Terraform HCL (`aws_s3_bucket_lifecycle_configuration`)
```hcl
resource "aws_s3_bucket_lifecycle_configuration" "datalake" {
  bucket = aws_s3_bucket.datalake.id

  rule {
    id     = "archive-logs-and-prune-versions"
    status = "Enabled"

    filter {
      and {
        prefix                   = "logs/"
        object_size_greater_than = 131072 # 128 KB minimum to avoid IA small-object surcharge!
      }
    }

    transition {
      days          = 30
      storage_class = "STANDARD_IA"
    }

    transition {
      days          = 90
      storage_class = "GLACIER"
    }

    transition {
      days          = 180
      storage_class = "DEEP_ARCHIVE"
    }

    noncurrent_version_expiration {
      noncurrent_days           = 365
      newer_noncurrent_versions = 3
    }

    expiration {
      days = 2555 # 7-year compliance retention
    }
  }

  rule {
    id     = "abort-incomplete-multipart-uploads"
    status = "Enabled"
    filter {}

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - S3 Storage Classes Standard IA Glacier Deep Archive](./02-S3-Storage-Classes-Standard-IA-Glacier-Deep-Archive.md) | [Index](../../../README.md) | [04 - S3 Security Bucket Policies ACLs and Block Public Access →](./04-S3-Security-Bucket-Policies-ACLs-and-Block-Public-Access.md) |
