# 07 - Real-World Scenarios: Production Amazon S3 Architectures

> **Focus:** Four enterprise S3 architectures: Ransomware-Proof Medical/Financial WORM Archive, Zero-Public-Access Static SPA via CloudFront OAC, Direct Large-File Uploads via Pre-Signed URLs, and Multi-Team Data Lake Governance with S3 Access Points.

---

## 🏥 Scenario 1: Ransomware-Proof HIPAA / SEC 17a-4 Compliance Vault

### The Requirement
A hospital group must archive 200 TB of patient medical imaging & EHR audit logs for **7 years** with strict requirements:
1. Even if a hacker compromises an AWS Administrator account, backups **cannot be deleted or encrypted by ransomware**.
2. Every decryption event must be audited in CloudTrail.
3. Storage costs must drop by >85% after 90 days, with disaster recovery in a second US Region.

### The Production S3 Architecture
```text
[Medical Imaging App] ──TLS 1.3──► [Primary Bucket (us-east-1)]
                                     • Block Public Access: ALL 4 ON
                                     • Versioning: ENABLED
                                     • SSE-KMS (CMK + Bucket Key enabled)
                                     • Object Lock: COMPLIANCE MODE (7 years)
                                     • Lifecycle: 0d Standard → 30d Glacier Instant → 180d Deep Archive
                                                  │
                                    Cross-Region Replication (CRR) to Isolated Security AWS Account!
                                                  ▼
                                   [DR Vault Bucket (us-west-2, Separate AWS Account)]
                                     • Object Lock: COMPLIANCE MODE (7 years)
                                     • Storage Class: GLACIER_IR / DEEP_ARCHIVE
```
- **Why It Beats Ransomware:** Because **Compliance Mode** prevents even the Root User from deleting object versions, and the DR copy lives in a completely isolated AWS Account, attackers cannot destroy historical medical records!

---

## 🌐 Scenario 2: Private Static React/Next.js SPA Hosted via CloudFront OAC (Zero Public S3!)

### The Problem
Legacy tutorials tell engineers to enable "S3 Static Website Hosting" and attach a `"Principal": "*"` public Bucket Policy. Modern enterprise security scanners (Security Hub / AWS Config `s3-bucket-public-read-prohibited`) immediately flag public S3 buckets as **Critical vulnerabilities**, AND S3 Static Website endpoints only support plain **HTTP** (no custom HTTPS TLS certificates!).

### The Production Solution: Private S3 + Amazon CloudFront Origin Access Control (OAC)
1. Keep **Block ALL Public Access = ON** on the S3 bucket.
2. Create an **Amazon CloudFront Distribution** with an ACM TLS certificate (`https://app.acme.com`) and configure **Origin Access Control (OAC)** (the modern replacement for legacy OAI—supports **SSE-KMS**, SigV4 signing, and all AWS Regions!).
3. Attach a strict S3 Bucket Policy allowing `s3:GetObject` **ONLY** from `Service: cloudfront.amazonaws.com` conditioned on your exact `AWS:SourceArn` Distribution ARN!
4. **Result:** Global 20 ms CDN delivery, free TLS 1.3 HTTPS, AWS WAF DDoS protection, and **zero** public exposure on the S3 bucket itself!

---

## 📤 Scenario 3: Direct 10 GB Video Uploads via S3 Pre-Signed URLs (Bypassing API Gateway!)

### The Problem
Users upload 2 GB–10 GB 4K videos from mobile apps. Routing binary uploads through **Amazon API Gateway (hard 10 MB payload limit)** or **AWS Lambda (6 MB limit)** fails instantly, and proxying through EC2 saturates server RAM and doubles bandwidth costs.

### The Solution: Serverless Pre-Signed URL Upload Pipeline
```text
1. Browser/Mobile ──GET /upload-url──► [API Gateway + Lambda]
                                         • Verifies user JWT
                                         • Calls s3.generate_presigned_url('put_object', ExpiresIn=300)
2. Browser/Mobile ◄──Signed URL──────┘
3. Browser/Mobile ──Direct HTTPS PUT (Multipart + Transfer Acceleration)──► [Private S3 Bucket]
4. [S3 Event Notification] ──► [SQS Queue] ──► [MediaConvert / Lambda Video Transcoder]
```
- **Result:** Infinite concurrent uploads up to 5 TB, zero compute proxy bottlenecks, and private S3 buckets stay 100% locked down!

---

## 🗄️ Scenario 4: Scaling a Shared 5 PB Data Lake Across 60 Teams with S3 Access Points

### The Problem
Finance, Marketing, ML Science, and BI teams all query prefixes inside one central `acme-enterprise-datalake` bucket. The single S3 Bucket Policy hits the hard **20 KB JSON size limit**, and one accidental typo in the bucket policy risks breaking production pipelines for all 60 teams!

### The Solution: Dedicated S3 Access Points per Team
1. Replace the bloated central Bucket Policy with a short delegation rule delegating authority to **S3 Access Points** in the account.
2. Provision dedicated Access Points (`finance-ap`, `ml-training-ap`, `marketing-ap`)—each with its own independent, cleanly versioned Access Point Policy restricting access strictly to its prefix (`finance/*`) and even locking sensitive access points to a **specific private VPC (`VpcConfiguration`)**!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - S3 Versioning Replication Cross Region Same Region](./06-S3-Versioning-Replication-Cross-Region-Same-Region.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
