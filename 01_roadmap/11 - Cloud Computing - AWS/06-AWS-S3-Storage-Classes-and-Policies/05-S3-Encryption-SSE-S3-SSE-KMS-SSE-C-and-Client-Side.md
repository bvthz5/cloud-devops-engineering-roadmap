# 05 - Amazon S3 Encryption: SSE-S3, SSE-KMS, DSSE-KMS, SSE-C & Client-Side

> **Focus:** Deep comparison of all 5 S3 Encryption-at-Rest models, mandatory default SSE-S3 encryption, AWS KMS audit trails & S3 Bucket Keys (99% KMS cost reduction), Dual-Layer DSSE-KMS, SSE-C headers, Client-Side Encryption, and enforcing TLS Encryption-in-Transit via Bucket Policy.

---

## 🔐 1. All 5 S3 Encryption-at-Rest Mechanisms Compared

Since **January 2023**, Amazon S3 automatically encrypts **every single new object** using **SSE-S3 (AES-256)** at zero cost—it is literally impossible to store an unencrypted new object in S3! However, regulated workloads frequently require stricter key ownership, rotation, and CloudTrail auditing:

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                     S3 ENCRYPTION SPECTRUM (AWS-MANAGED → CUSTOMER-MANAGED)              │
│                                                                                          │
│  [1. SSE-S3]       ──► AWS manages keys & encryption (AES-256) | FREE | Default          │
│  [2. SSE-KMS]      ──► AWS KMS CMK (IAM + Key Policy + CloudTrail Audit + Rotation)      │
│  [3. DSSE-KMS]     ──► TWO independent KMS AES-256 layers (Defense / CNSA compliance)    │
│  [4. SSE-C]        ──► Customer holds key outside AWS; sent per HTTPS request header     │
│  [5. Client-Side]  ──► Client encrypts payload BEFORE uploading to S3 (AWS sees cipher)  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

| Model | Algorithm | Who Manages Keys? | CloudTrail Key Audit Log? | Extra Cost? | Required HTTP Header on Upload | Best Use Case |
| :--- | :---: | :--- | :---: | :---: | :--- | :--- |
| **SSE-S3** | AES-256 | 100% Amazon S3 | No | **`$0.00`** | `x-amz-server-side-encryption: AES256` *(automatic default)* | General workloads needing free zero-overhead encryption at rest. |
| **SSE-KMS** | AES-256 (Envelope) | **AWS KMS** (Customer Managed Key CMK or `aws/s3`) | **YES!** Every `Decrypt`/`GenerateDataKey` logged! | `$1/mo` per CMK + KMS API calls *(cut 99% with Bucket Keys!)* | `x-amz-server-side-encryption: aws:kms` | **Enterprise / HIPAA / PCI-DSS:** Separate key-admin vs S3-admin duties, custom key rotation, instant key revocation! |
| **DSSE-KMS** | **2× Independent AES-256** | **AWS KMS** (two separate encryption modules) | **YES** | Higher KMS cost | `x-amz-server-side-encryption: aws:kms:dsse` | Government / Defense (**CNSA 1.0 / FIPS 140-3**) mandates requiring two independent layers of encryption. |
| **SSE-C** | AES-256 | **100% Customer** (outside AWS; S3 discards key after I/O) | No (key not in KMS) | `$0` AWS fee | `x-amz-server-side-encryption-customer-algorithm`, `...-key`, `...-key-MD5` (**HTTPS Mandatory!**) | Strict mandate that encryption keys never persist inside AWS KMS. *(Lose your key = data lost forever!)* |
| **Client-Side (CSE)** | Customer Choice (AWS Encryption SDK) | **100% Customer** (in-app / HSM before upload) | Optional (if wrapping via KMS) | Compute overhead | Standard `PUT` (S3 stores opaque ciphertext) | Zero-trust requirement that AWS infrastructure never sees plaintext bytes even in memory. |

---

## ⚡ 2. S3 Bucket Keys (CRITICAL for High-Traffic SSE-KMS Cost & Throttling!)

### The Problem with Standard SSE-KMS at Scale
Without S3 Bucket Keys, every single `PUT` or `GET` of an `SSE-KMS` object makes a live API call to AWS KMS (`kms:GenerateDataKey` or `kms:Decrypt`).
- If an EMR/Spark job reads **50 million objects/day**:
  1. **KMS API Cost:** `50,000,000 × $0.03 / 10,000 = $150/day` (`$4,500/month` just in KMS API calls!).
  2. **KMS Request Throttling (`503 SlowDown`):** You instantly slam into AWS KMS's regional rate quota (`5,500`–`30,000` req/sec)!

### The Fix: Enable **S3 Bucket Keys** (`BucketKeyEnabled: true`)
S3 requests a short-lived **Bucket-Level Key** from KMS once and caches it locally inside S3 to derive per-object data keys—slashing KMS API calls, KMS billing, and throttling risk by **up to 99%** with zero application changes!
> **Small Trade-off:** CloudTrail logs show the **Bucket ARN** instead of individual Object ARNs on KMS calls when Bucket Keys are active.

---

## 🔒 3. Enforcing Encryption in Transit (HTTPS Only) & KMS Only via Bucket Policy

### Enforce Both HTTPS-Only AND Mandatory SSE-KMS Uploads
Attach this production-hardened Bucket Policy to block any plaintext HTTP (`aws:SecureTransport=false`) or non-KMS uploads:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "DenyInsecureHTTPTransport",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": [
        "arn:aws:s3:::acme-regulated-vault",
        "arn:aws:s3:::acme-regulated-vault/*"
      ],
      "Condition": {
        "Bool": { "aws:SecureTransport": "false" }
      }
    },
    {
      "Sid": "DenyUploadsNotUsingApprovedKMSKey",
      "Effect": "Deny",
      "Principal": "*",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::acme-regulated-vault/*",
      "Condition": {
        "StringNotEquals": {
          "s3:x-amz-server-side-encryption": "aws:kms"
        }
      }
    }
  ]
}
```

---

## 💻 4. Configuration via Console, AWS CLI v2 & Terraform

### AWS Management Console Steps
1. Open **Amazon S3** → click your bucket → **Properties** tab → scroll to **Default encryption** → click **Edit**.
2. Select **Server-side encryption with AWS Key Management Service keys (SSE-KMS)** (or **DSSE-KMS**).
3. Select **Choose from your AWS KMS keys** → pick your Customer Managed Key (CMK).
4. Under **Bucket Key**, click **Enable** (saves up to 99% on KMS request charges!) → **Save changes**.

### AWS CLI v2 Commands
```bash
# 1. Configure default SSE-KMS + S3 Bucket Key on an existing bucket
aws s3api put-bucket-encryption \
  --bucket acme-regulated-vault \
  --server-side-encryption-configuration '{
    "Rules": [{
      "ApplyServerSideEncryptionByDefault": {
        "SSEAlgorithm": "aws:kms",
        "KMSMasterKeyID": "arn:aws:kms:us-east-1:123456789012:key/1234abcd-12ab-34cd-56ef-1234567890ab"
      },
      "BucketKeyEnabled": true
    }]
  }'

# 2. Upload an object explicitly with SSE-KMS
aws s3 cp secret-ledger.csv s3://acme-regulated-vault/finance/secret-ledger.csv \
  --sse aws:kms \
  --sse-kms-key-id arn:aws:kms:us-east-1:123456789012:key/1234abcd-12ab-34cd-56ef-1234567890ab

# 3. Upload with SSE-C (Customer-Provided 256-bit key — HTTPS mandatory!)
openssl rand 32 > sse-c.key
aws s3 cp secret.txt s3://acme-regulated-vault/ssec-file.txt \
  --sse-c AES256 \
  --sse-c-key fileb://sse-c.key
```

### Terraform HCL (`aws_s3_bucket_server_side_encryption_configuration`)
```hcl
resource "aws_kms_key" "s3_cmk" {
  description             = "Customer Managed Key for Regulated S3 Vault"
  deletion_window_in_days = 30
  enable_key_rotation     = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "vault" {
  bucket = aws_s3_bucket.vault.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = aws_kms_key.s3_cmk.arn
    }
    bucket_key_enabled = true # Slashes KMS API calls & costs by up to 99%!
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - S3 Security Bucket Policies ACLs and Block Public Access](./04-S3-Security-Bucket-Policies-ACLs-and-Block-Public-Access.md) | [Index](../../../README.md) | [06 - S3 Versioning Replication Cross Region Same Region →](./06-S3-Versioning-Replication-Cross-Region-Same-Region.md) |
