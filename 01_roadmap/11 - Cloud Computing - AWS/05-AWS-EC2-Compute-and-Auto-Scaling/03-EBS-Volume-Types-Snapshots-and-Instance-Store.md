# 03 - Amazon EBS Volume Types, Snapshots, Encryption & Instance Store

> **Focus:** Deep technical breakdown of all 5 EBS Volume types (`gp3`, `gp2`, `io2 Block Express`, `st1`, `sc1`), pricing & IOPS math, EBS Multi-Attach, Incremental Snapshots & DLM/FSR, KMS Encryption, Ephemeral Instance Store NVMe, and live Linux mounting & zero-downtime volume expansion.

---

## 💾 1. EBS vs. Instance Store Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│                     AMAZON EBS vs. EC2 INSTANCE STORE (NVMe)                             │
│                                                                                          │
│  ┌────────────────────────────────────┐        ┌──────────────────────────────────────┐  │
│  │  Physical Host Server (Nitro)      │        │  EBS Network Storage Cluster (1 AZ!) │  │
│  │  ┌──────────────────────────────┐  │  High  │  ┌───────────────────────────────┐   │  │
│  │  │  EC2 Instance (Linux / Win)  │──┼─Speed─►│  │  EBS Volume (gp3 / io2 / st1) │   │  │
│  │  └──────────────┬───────────────┘  │  Fiber │  │  • Replicated within SAME AZ  │   │  │
│  │                 │ Direct PCIe Bus  │        │  │  • Survives Stop / Detach     │   │  │
│  │  ┌──────────────▼───────────────┐  │        │  │  • Snapshots backed up to S3  │   │  │
│  │  │  Instance Store (NVMe SSD)   │  │        │  └───────────────────────────────┘   │  │
│  │  │  • Millions of IOPS (Fastest)│  │        └──────────────────────────────────────┘  │
│  │  │  • EPHEMERAL: WIPED on Stop! │  │                                                  │
│  │  └──────────────────────────────┘  │   ⚠️ EBS volumes are ZONAL (locked to 1 AZ)!     │
│  └────────────────────────────────────┘   To move across AZs → Take Snapshot → Restore!  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📊 2. Complete Amazon EBS Volume Types Breakdown (SSD vs. HDD)

| Volume Type | Category | Size Range | Max IOPS | Max Throughput | Durability | Cost (`us-east-1`) | Bootable? | Best Production Use Case |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`gp3`** *(Default)* | General Purpose **SSD** | 1 GiB – 16 TiB | **3,000 free baseline** → up to **16,000** | **125 MB/s free baseline** → up to **1,000 MB/s** | 99.8%–99.9% | **`$0.08/GB-mo`** *(20% cheaper than gp2!)* | **Yes** | **Recommended default for 95% of workloads:** OS boot volumes, web apps, dev/prod DBs. Scale IOPS/throughput **independently** of size! |
| **`gp2`** *(Legacy)* | General Purpose **SSD** | 1 GiB – 16 TiB | 3 IOPS/GB (min 100, burst 3,000, max 16,000 at 5.33 TB) | 250 MB/s | 99.8%–99.9% | `$0.10/GB-mo` | **Yes** | Legacy — always migrate `gp2 → gp3` live online for instant 20% savings + higher baseline IOPS! |
| **`io2 Block Express`** *(also `io1`)* | Provisioned IOPS **SSD** | 4 GiB – **64 TiB** | Up to **256,000 IOPS** (1,000 IOPS/GB ratio) | Up to **4,000 MB/s** (sub-ms latency) | **99.999%** (5 nines!) | `$0.125/GB-mo` + `$0.065/IOPS` | **Yes** | Mission-critical SAP HANA, Oracle, SQL Server, PostgreSQL needing >16,000 IOPS, sub-ms latency, or **EBS Multi-Attach**. |
| **`st1`** | Throughput Optimized **HDD** | 125 GiB – 16 TiB | 500 IOPS | **500 MB/s** | 99.8%–99.9% | **`$0.045/GB-mo`** | **NO!** | Big Data, **Apache Kafka**, Hadoop HDFS, data warehouses, log processing (large sequential reads/writes). |
| **`sc1`** | Cold **HDD** | 125 GiB – 16 TiB | 250 IOPS | **250 MB/s** | 99.8%–99.9% | **`$0.015/GB-mo`** | **NO!** | Lowest-cost infrequent sequential file storage & cold archive block data. |

### Key Architectural Rules for EBS
1. **EBS Volumes Are Strictly Locked to 1 Availability Zone:** An EBS volume created in `us-east-1a` **cannot** be attached to an EC2 instance in `us-east-1b`. To move it: **Create EBS Snapshot → Create New Volume from Snapshot in `us-east-1b`**.
2. **EBS Multi-Attach (`io2` / `io1` ONLY):** Allows attaching ONE `io2` volume simultaneously to up to **16 Nitro EC2 instances in the SAME AZ**. ⚠️ Standard Linux filesystems (`ext4`, `xfs`) will **corrupt immediately** under Multi-Attach—you MUST use a cluster-aware filesystem (e.g., **GFS2**, **OCFS2**, or Oracle ASM)!
3. **`gp2` → `gp3` Zero-Downtime Migration:** EBS Elastic Volumes lets you convert `gp2` to `gp3`, increase size, or raise IOPS **online while mounted and serving production traffic** (note: you can increase volume size, never shrink an EBS volume!).

---

## 📸 3. EBS Snapshots, DLM, Fast Snapshot Restore & KMS Encryption

### How EBS Snapshots Work
- **Incremental Block-Level Backups Stored in Amazon S3** (managed transparently by AWS—not visible inside your S3 buckets).
- **Example:** Snapshot 1 copies 100 GB; Snapshot 2 only copies 4 GB of changed blocks. If you delete Snapshot 1, AWS seamlessly retains referenced blocks inside Snapshot 2—**deleting an older snapshot NEVER breaks newer snapshots!**
- **Lazy Loading & Fast Snapshot Restore (FSR):** Volumes restored from snapshots lazy-load blocks from S3 on first read (causing initial latency spikes). For critical databases or VDI golden images needing instant full performance, enable **EBS Fast Snapshot Restore (FSR)** (`$0.75/hr/AZ`) or pre-warm blocks (`fio` / `dd`).
- **EBS Snapshot Archive:** Cuts long-term full snapshot storage cost by up to **75%** (minimum 90-day retention; 24–72 hr restore time).
- **Amazon Data Lifecycle Manager (DLM):** Free native scheduler to automate daily/weekly EBS snapshot creation, cross-region DR copying, and retention pruning (or use **AWS Backup** for unified org-wide backup compliance).

### EBS Encryption with AWS KMS (AES-256)
- Encrypts data **at rest**, **all snapshots**, **all volumes restored from snapshots**, and **data in transit between EC2 and EBS**—with **zero performance penalty** (offloaded to AWS Nitro hardware!).
- **Account-Wide Default Encryption (Security Best Practice):** Enable **EBS Encryption by Default** per region so every newly created EBS volume is automatically encrypted even if a developer forgets the checkbox:
  ```bash
  aws ec2 enable-ebs-encryption-by-default --region us-east-1
  ```
- **How to Encrypt an Existing Unencrypted EBS Volume (Classic Exam Question!):** You cannot flip encryption on an existing unencrypted volume directly. Instead:
  `Unencrypted Volume` → **Take Snapshot** → **Copy Snapshot with Encryption Enabled (KMS)** → **Create New Encrypted Volume from Copied Snapshot** → **Swap & Attach to EC2**.

---

## ⚡ 4. EC2 Instance Store (Ephemeral Local NVMe)

**Instance Store** provides raw, physically attached PCIe NVMe SSDs bolted directly inside the EC2 host server (`i4i`, `m6id`, `c6gd`).
- **Pros:** Millions of IOPS, microsecond latency, included free with the instance hourly price.
- **Cons:** **Ephemeral!** Data survives a normal OS **Reboot**, but is **PERMANENTLY ERASED** on **Stop**, **Hibernate**, **Terminate**, or underlying physical host drive failure.
- **Best Uses:** Scratch disk, Redis/Nginx disk caches, swap buffers, or self-replicated distributed clusters (Cassandra, Kafka, Elasticsearch) that maintain multi-node replicas anyway.

---

## 🐧 5. Hands-On Linux Commands: Format, Mount & Live-Resize an EBS Volume

### Attach, Format (XFS), and Permanently Mount a New EBS Data Volume
```bash
# 1. Inspect attached NVMe block devices (Nitro exposes EBS as /dev/nvme1n1, etc.)
lsblk
sudo file -s /dev/nvme1n1   # Shows "data" if raw/unformatted (NEVER format a disk that already has a filesystem!)

# 2. Format with XFS (modern Linux default on Amazon Linux 2023 / RHEL)
sudo mkfs -t xfs /dev/nvme1n1

# 3. Create mount point and mount
sudo mkdir -p /data
sudo mount /dev/nvme1n1 /data

# 4. Persist across reboots in /etc/fstab using immutable UUID (NEVER /dev/xvdf — device letters shift on Nitro!)
UUID=$(sudo blkid -s UUID -o value /dev/nvme1n1)
echo "UUID=${UUID}  /data  xfs  defaults,nofail  0  2" | sudo tee -a /etc/fstab

# 5. Test fstab safely before rebooting (nofail prevents boot bricking if volume detached!)
sudo umount /data && sudo mount -a && df -hT /data
```

### Live Zero-Downtime Online EBS Volume Expansion (CLI + Linux OS)
```bash
# Step 1 (AWS CLI): Convert gp2 → gp3 and expand from 20 GiB to 50 GiB online!
aws ec2 modify-volume \
  --volume-id vol-0123456789abcdef0 \
  --volume-type gp3 \
  --size 50 \
  --iops 4000 \
  --throughput 250

# Step 2 (Inside Linux EC2): Extend partition (if partitioned) and expand filesystem online!
sudo growpart /dev/nvme0n1 1      # For partitioned root volume
sudo xfs_growfs -d /              # For XFS filesystem (use `sudo resize2fs /dev/nvme0n1p1` for ext4!)
df -h /
```

### Terraform HCL: Encrypted `gp3` Volume Attachment
```hcl
resource "aws_ebs_volume" "app_data" {
  availability_zone = aws_instance.web.availability_zone # MUST match EC2 AZ!
  size              = 50
  type              = "gp3"
  iops              = 4000
  throughput        = 250
  encrypted         = true
  kms_key_id        = aws_kms_key.ebs.arn
  tags              = { Name = "prod-app-data-gp3" }
}

resource "aws_volume_attachment" "app_data_attach" {
  device_name = "/dev/sdf"
  volume_id   = aws_ebs_volume.app_data.id
  instance_id = aws_instance.web.id
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - EC2 Pricing Models OnDemand Spot Reserved SavingsPlans](./02-EC2-Pricing-Models-OnDemand-Spot-Reserved-SavingsPlans.md) | [Index](../../../README.md) | [04 - AMI Creation Management and Packer Baking →](./04-AMI-Creation-Management-and-Packer-Baking.md) |
