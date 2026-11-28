# 01 - Amazon S3 Architecture: Buckets, Objects, Limits, Consistency & Performance

> **Focus:** Object storage architecture, globally unique bucket naming rules, flat key-prefix design, 5 TB object & Multipart Upload limits, Strong Read-After-Write Consistency, 11 9s durability, prefix performance scaling, S3 Transfer Acceleration, Pre-Signed URLs, and S3 Express One Zone.

---

## 🪣 1. Amazon S3 Architecture & Namespace Hierarchy

**Amazon Simple Storage Service (S3)** is AWS's foundational object storage service storing hundreds of trillions of objects with **99.999999999% (11 nines) durability** by automatically replicating data across at least **3 physically separated Availability Zones** within your chosen AWS Region.

```text
Virtual-Hosted-Style URL: https://<bucket-name>.s3.<region>.amazonaws.com/<object-key>
   │
   └── Bucket: "acme-datalake-prod-2025" (Globally unique DNS name, lives in 1 AWS Region)
        │
        └── Object: Key = "raw/2025/11/orders.parquet"  (Flat key-value — NO real folders!)
             ├── Value (Data Stream): 0 bytes to 5 TB maximum size
             ├── System & User Metadata: Content-Type, Cache-Control, x-amz-meta-*
             ├── Version ID: Unique string (if S3 Versioning is enabled)
             ├── Tags: Up to 10 key-value tags (used for ABAC, Cost Allocation, Lifecycle)
             └── Access Controls: Block Public Access, Bucket Policy, IAM, S3 Access Points
```

### Bucket Naming & Hard Service Limits (Exam Essentials!)
| Specification | Exact Limit / Rule |
| :--- | :--- |
| **Bucket Name Namespace** | **Globally unique across ALL AWS accounts & regions** (3–63 chars, lowercase letters, numbers, hyphens only; no underscores, no uppercase, no IP format). |
| **Bucket Residency** | Created inside a **specific AWS Region**; data never leaves that region unless you explicitly configure Cross-Region Replication (CRR). |
| **Max Buckets per Account** | 100 default soft quota (adjustable up to 1,000+ or 10,000 via Service Quotas). |
| **Object Size Range** | **0 bytes to 5 TB** (`5,000 GB`) maximum per object. |
| **Single `PUT` Upload Limit** | **5 GB maximum** in one request! Files **> 5 GB MUST use Multipart Upload** (AWS recommends Multipart Upload for all files **> 100 MB** for parallel speed & resume-on-failure!). |
| **Durability vs. Availability** | S3 Standard: **11 9s Durability (`99.999999999%`)** · **99.99% Availability SLA** (99.9% guaranteed SLA). |

---

## ⚡ 2. Strong Read-After-Write Consistency (Automatic & Free)

Since December 2020, Amazon S3 delivers **Strong Read-After-Write Consistency** globally across all regions at zero extra cost:
- After a successful `PUT` of a **new object** or an **overwrite** of an existing object, any immediate `GET`, `HEAD`, or `LIST` request is **guaranteed** to return the latest object version.
- After a successful `DELETE`, subsequent reads immediately return HTTP `404 Not Found`.
- Crucial for big-data engines (Apache Spark, Athena, Presto, Databricks) reading S3 directly without needing a separate DynamoDB consistency sidecar (`s3guard` is obsolete!).

---

## 🚀 3. S3 Performance Scaling, Transfer Acceleration & S3 Express One Zone

### Automatic Prefix Partitioning Performance
S3 delivers massive horizontal request throughput automatically **per partitioned prefix** inside a bucket:
- **Writes:** **`3,500` `PUT` / `COPY` / `POST` / `DELETE`** requests per second **per prefix**.
- **Reads:** **`5,500` `GET` / `HEAD`** requests per second **per prefix**.
- **Scaling Tip:** Spreading objects across 10 prefixes (`/app/0/` … `/app/9/`) immediately yields **55,000 GETs/sec** with zero limits on total prefixes!

### High-Speed S3 Feature Accelerators
| Feature | How It Works | When to Use |
| :--- | :--- | :--- |
| **Multipart Upload** | Splits large files into parallel 5 MB – 5 GB chunks uploaded simultaneously over multiple TCP streams. | Mandatory > 5 GB; recommended for **all files > 100 MB** (`aws s3 cp` does this automatically!). |
| **S3 Byte-Range Fetches** | Downloads parallel byte slices (`Range: bytes=0-1048575`) of large objects simultaneously. | Accelerating huge file downloads or reading only the Parquet/CSV header of a 50 GB object. |
| **S3 Transfer Acceleration** | Users upload to the nearest of **600+ CloudFront Edge Locations** (`<bucket>.s3-accelerate.amazonaws.com`), then traverse AWS's private backbone to the bucket's region. | Global users uploading large media/backups across continents (up to 50–500% faster; billed per GB only when faster). |
| **S3 Pre-Signed URLs** | Time-limited cryptographically signed HTTPS URL (up to 7 days) granting temporary `GET` or `PUT` access to a private object without making the bucket public! | Direct browser uploads/downloads (videos, PDFs, invoices) bypassing API Gateway/EC2 servers. |
| **S3 Express One Zone** | High-performance **single-AZ** Directory Bucket tier delivering **single-digit millisecond latency (10x faster than S3 Standard)** & hundreds of thousands of req/sec. | AI/ML training checkpoints, real-time analytics, financial modeling, interactive Spark shuffles. |
| **S3 Access Points** | Unique hostnames + dedicated fine-grained access policies attached to one shared data-lake bucket. | Eliminates hitting the 20 KB S3 Bucket Policy limit when 50 different teams share one giant Data Lake bucket! |

---

## 💻 4. Essential AWS CLI v2 & Terraform Operations

```bash
# 1. Create a Bucket (Note: regions other than us-east-1 require --create-bucket-configuration!)
aws s3api create-bucket \
  --bucket acme-datalake-prod-2025 \
  --region us-west-2 \
  --create-bucket-configuration LocationConstraint=us-west-2

# 2. High-level sync (automatically uses Multipart Upload for large files + parallel threads!)
aws s3 sync ./local-reports/ s3://acme-datalake-prod-2025/reports/ --storage-class STANDARD

# 3. Generate a temporary 15-minute Pre-Signed URL for a private file
aws s3 presign s3://acme-datalake-prod-2025/reports/q4-summary.pdf --expires-in 900

# 4. Upload an object with custom metadata and tags
aws s3 cp ./data.csv s3://acme-datalake-prod-2025/raw/data.csv \
  --metadata "department=finance,classification=confidential"
```

```hcl
resource "aws_s3_bucket" "datalake" {
  bucket = "acme-datalake-prod-2025"
}

resource "aws_s3_bucket_accelerate_configuration" "datalake" {
  bucket = aws_s3_bucket.datalake.id
  status = "Enabled"
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (05-AWS-EC2-Compute-and-Auto-Scaling)](../05-AWS-EC2-Compute-and-Auto-Scaling/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - S3 Storage Classes Standard IA Glacier Deep Archive →](./02-S3-Storage-Classes-Standard-IA-Glacier-Deep-Archive.md) |
