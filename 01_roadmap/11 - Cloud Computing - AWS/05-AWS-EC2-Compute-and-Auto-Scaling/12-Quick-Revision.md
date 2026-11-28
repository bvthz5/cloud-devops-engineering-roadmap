# 12 - Quick Revision Cheat Sheet: EC2, EBS, AMI, ELB & Auto Scaling

> **Purpose:** High-speed exam & production cheat sheet covering EC2 Families, Pricing, EBS Volume Specs, AMI Baking, Load Balancers, and Auto Scaling Groups.

---

## 💻 1. EC2 Compute, Pricing & Lifecycle

| Concept | Rapid Exam & Interview Facts |
| :--- | :--- |
| **Instance Families** | `t` Burstable (CPU credits!) · `m` Balanced (`1:4`) · `c` Compute (`1:2`) · `r`/`x` Memory (`1:8+`) · `i`/`d` Storage NVMe · `g`/`p`/`inf`/`trn` GPU/AI. |
| **Suffixes** | `g` = Graviton ARM64 (-40% TCO) · `i` = Intel · `a` = AMD · `d` = Local NVMe · `n` = High Network · `metal` = Bare Metal. |
| **Pricing Models** | **On-Demand** (flexible) · **Compute Savings Plans** (up to 66% off across EC2/Fargate/Lambda) · **RI / EC2 SP** (up to 72% off) · **Spot** (up to 90% off, 2-min notice) · **Dedicated Hosts** (BYOL per-socket licensing!). |
| **Placement Groups** | **Cluster** = 1 AZ, lowest latency (HPC) · **Spread** = Multi-AZ, max **7/AZ** distinct racks · **Partition** = Multi-AZ, up to **7 partitions/AZ** (Kafka/HDFS/Cassandra). |
| **IMDSv2 Security** | Always require `HttpTokens = required` (`PUT` token handshake) to block SSRF attacks against `169.254.169.254`. |
| **Status Checks** | **System Check Failed** = Host hardware issue → **Stop & Start** (migrates host!) · **Instance Check Failed** = Guest OS issue → check console log / reboot. |

---

## 💾 2. Amazon EBS vs. Instance Store & AMIs

| Storage / Image | Key Specs & Traps |
| :--- | :--- |
| **`gp3` SSD (Default)** | `$0.08/GB-mo` (-20% vs `gp2`), **3,000 IOPS & 125 MB/s FREE baseline**, scales to 16k IOPS / 1,000 MB/s independently. |
| **`io2 Block Express`** | Up to **256,000 IOPS**, **99.999% durability**, up to 64 TiB, ONLY family supporting **EBS Multi-Attach** (same AZ + cluster FS like GFS2!). |
| **`st1` / `sc1` HDD** | Cheap sequential HDD (`st1` = 500 MB/s for Kafka/Hadoop; `sc1` = Cold HDD). **CANNOT be boot volumes!** |
| **EBS Scope & Moving AZs** | EBS is **Zonal (1 AZ)**. Move across AZs/Regions via **Snapshot → Restore Volume**. Snapshots are incremental and stored in S3. |
| **Encrypting Existing EBS** | Snapshot → **Copy Snapshot (Encrypt with KMS)** → Create Encrypted Volume from Snapshot. |
| **Instance Store (NVMe)** | Ephemeral fastest local disk. Survives **Reboot**; **WIPED on Stop, Hibernate, Terminate, or host failure!** |
| **AMIs & Packer** | AMIs are **Regional**. Sharing encrypted AMI cross-account requires **Customer Managed KMS Key (CMK)**. Deregistering an AMI does NOT delete its backing snapshot unless `--delete-associated-snapshots` is passed! |

---

## ⚖️ 3. Load Balancers & Auto Scaling Groups

| Component | Quick-Fire Rules |
| :--- | :--- |
| **ALB (Layer 7)** | HTTP/HTTPS/gRPC/WebSockets, path/host/header routing, WAF, Lambda targets, Cross-Zone LB always ON & FREE. |
| **NLB (Layer 4)** | TCP/UDP/TLS, millions RPS, static EIP per AZ, preserves client IP, backs **AWS PrivateLink**, Cross-Zone OFF by default. |
| **GWLB (Layer 3)** | GENEVE (port 6081) for inline third-party virtual firewalls (Palo Alto/Fortinet). |
| **ALB `502` vs `503` vs `504`** | `502` = Bad backend response / Keep-Alive race (`app timeout < 60s`) · `503` = Zero healthy targets · `504` = Backend timeout / SG blocked! |
| **ASG Best Practices** | Use **Launch Templates** (not legacy Launch Configs), set **`HealthCheckType = ELB`** behind ALB, align `HealthCheckGracePeriod` to app boot time, use **Warm Pools** for slow-booting apps, **Instance Refresh** for rolling AMI upgrades, and **Mixed Instances (`price-capacity-optimized`) + Capacity Rebalancing** for Spot resilience! |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (06-AWS-S3-Storage-Classes-and-Policies) →](../06-AWS-S3-Storage-Classes-and-Policies/01-S3-Architecture-Buckets-Objects-and-Namespaces.md) |
