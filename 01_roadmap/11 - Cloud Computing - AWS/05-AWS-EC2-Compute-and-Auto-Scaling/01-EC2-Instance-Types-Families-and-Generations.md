# 01 - Amazon EC2 Instance Types, Families, Nitro, Placement Groups & IMDSv2

> **Focus:** EC2 instance naming decoder (`c7gn.2xlarge`), master instance families, T-series burstable CPU credits, AWS Nitro System, Placement Groups (Cluster, Spread, Partition), EC2 Lifecycle states, and Instance Metadata Service v2 (IMDSv2) security.

---

## 🏷️ 1. EC2 Instance Naming Convention Decoded

```text
         c 7 g n . 2 x l a r g e
         │ │ │ │   │
         │ │ │ │   └── Instance Size: nano → micro → small → medium → large → xlarge → 2xlarge ... 48xlarge / metal
         │ │ │ └────── Additional Capabilities (see suffix table below: "n" = Enhanced Network up to 200+ Gbps)
         │ │ └──────── Processor Architecture: "g" = AWS Graviton (ARM64), "i" = Intel Xeon, "a" = AMD EPYC
         │ └────────── Hardware Generation: 7th Gen (Newer generations = faster + up to 20% cheaper!)
         └──────────── Instance Family: "c" = Compute Optimized
```

### Capability Suffix Quick Reference
| Suffix | Meaning | Example |
| :---: | :--- | :--- |
| **`g`** | **AWS Graviton (ARM64)** — up to 40% better price-performance | `m7g.large`, `c7g.xlarge`, `t4g.micro` |
| **`i`** | **Intel Xeon** (x86_64) | `m7i.large`, `c6i.2xlarge` |
| **`a`** | **AMD EPYC** (x86_64) — ~10% cheaper than Intel equivalent | `m7a.large`, `c7a.xlarge` |
| **`d`** | **Local NVMe SSD Instance Store** physically attached | `m6id.xlarge`, `i4i.2xlarge` |
| **`n`** | **High Network & EBS Bandwidth** (up to 400 Gbps ENA) | `c6in.4xlarge`, `c7gn.8xlarge` |
| **`e`** | **Extra Storage or RAM capacity** | `r5b` (EBS-optimized), `x2iezn` |
| **`flex`** | **Flex instances** — ~5% cheaper for variable non-100% CPU loads | `m7i-flex.large`, `c7i-flex.xlarge` |
| **`metal`** | **Bare Metal** — direct physical hardware access (no hypervisor) | `m7i.metal-24xl` (for nested VMs / licensing) |

---

## 📊 2. Master EC2 Instance Families Reference

| Family | Modern Series | CPU : RAM Ratio | Best Enterprise Workloads | Analogy |
| :--- | :---: | :---: | :--- | :--- |
| **General Purpose (Burstable)** | `t3`, `t3a`, `t4g` | Dynamic (Credits) | Dev/test servers, small microservices, bastion hosts, low-traffic web apps. | Scooter with a turbo boost button. |
| **General Purpose (Balanced)** | `m6i`, `m7g`, `m7i-flex` | **`1 : 4`** | Production REST APIs, Kubernetes worker nodes, enterprise microservices. | Reliable daily driver sedan. |
| **Compute Optimized** | `c6i`, `c7g`, `c7a` | **`1 : 2`** | Batch analytics, video transcoding, high-RPS web proxies, gaming servers, ML inference. | Formula 1 race car built for pure speed. |
| **Memory Optimized** | `r6i`, `r7g`, `x2idn`, `u7i` | **`1 : 8`** (up to 32 TiB) | Redis/Valkey caches, PostgreSQL/Oracle DBs, SAP HANA, real-time analytics. | Cargo ship holding massive in-memory datasets. |
| **Storage Optimized** | `i4i`, `i4g`, `im4gn`, `d3` | Local NVMe / HDD | Distributed NoSQL (Cassandra, ScyllaDB), OpenSearch/Elasticsearch, Kafka, HDFS. | Heavy-duty freight train. |
| **Accelerated Computing (GPU/AI)** | `g5`, `g6`, `p4d`, `p5`, `trn2`, `inf2` | NVIDIA / AWS Trainium & Inferentia | LLM training & inference, generative AI, 3D VFX rendering, genomics. | Dedicated AI supercomputing studio. |
| **HPC Optimized** | `hpc7g`, `hpc7a` | EFA 300 Gbps | Computational fluid dynamics, weather modeling, molecular simulations. | Scientific wind-tunnel cluster. |

### T-Series Burstable CPU Credits Trap (`Standard` vs. `Unlimited` Mode)
- `t3` / `t4g` instances earn **CPU Credits** when idle below baseline (e.g., 20% CPU) and spend credits to burst to 100%.
- **Default on `t3`/`t4g` is `Unlimited` mode:** If your app runs at 80% CPU all day and runs out of credits, AWS **does NOT throttle the server**—instead it bills **surplus credit charges (`$0.05/vCPU-hr`)**, silently making a `t3.large` MORE expensive than an `m7g.large`! Always move sustained-CPU workloads off T-series onto `m7g`/`m7i-flex`.

---

## ⚙️ 3. AWS Nitro System, Placement Groups & Lifecycle States

### AWS Nitro System (Why Modern EC2 Is Fast & Secure)
Older EC2 generations (e.g., `m4`) ran the Xen hypervisor on the main CPU, consuming up to 30% of host CPU for networking/storage virtualization. Modern EC2 generations (5th gen+) run on the **AWS Nitro System**, which offloads VPC networking, EBS encryption, storage I/O, and security onto dedicated **Nitro Hardware Cards**, delivering nearly **100% of host CPU/RAM** to your workloads with hardware-enforced tenant isolation.

### EC2 Placement Groups (Controlling Physical Hardware Topology)

```text
  CLUSTER (Single AZ)               SPREAD (Up to 7/AZ)              PARTITION (Up to 7 Partitions/AZ)
┌──────────────────────┐         ┌──────┐ ┌──────┐ ┌──────┐        ┌─────────┐ ┌─────────┐ ┌─────────┐
│ [EC2][EC2][EC2][EC2] │         │ Rack1│ │ Rack2│ │ Rack3│        │Part 1   │ │Part 2   │ │Part 3   │
│  Same Rack / Spine   │         │ [EC2]│ │ [EC2]│ │ [EC2]│        │[N1][N2] │ │[N3][N4] │ │[N5][N6] │
│  100 Gbps / Low RTT  │         │Distinct Hardware / Power│       │Independent Racks for Big Data   │
└──────────────────────┘         └──────┘ └──────┘ └──────┘        └─────────┘ └─────────┘ └─────────┘
```

| Placement Group | Scope & Max Instances | Use Case | Failure Risk |
| :--- | :--- | :--- | :--- |
| **Cluster** | **Single AZ**; non-blocking 100 Gbps+ ENA/EFA | HPC, ML distributed training, ultra-low-latency trading | High (shared rack failure domain) |
| **Spread** | Multi-AZ; **max 7 running instances per AZ** | Small critical apps where every node must sit on distinct physical hardware/racks | Lowest (isolated per instance) |
| **Partition** | Multi-AZ; up to **7 partitions per AZ** (hundreds of instances) | **Hadoop HDFS, Apache Kafka, Cassandra, HBase** (rack-aware distributed databases) | Balanced (isolated per partition) |

### EC2 Instance Lifecycle: Stop vs. Reboot vs. Hibernate vs. Terminate

| Action | Billing (Compute) | Private IP | Public IP (Non-EIP) | Elastic IP (EIP) | EBS Root Volume | Instance Store | RAM Contents |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Reboot** | Continues | Kept | Kept | Kept | Kept | **Kept** | Cleared |
| **Stop** | **Stops** *(EBS still billed!)* | Kept | **Released / Changes!** | Kept | Kept | **WIPED!** | Cleared |
| **Hibernate** | **Stops** *(EBS still billed!)* | Kept | Released | Kept | Kept (RAM saved to encrypted root EBS) | **WIPED!** | **Preserved (Fast boot!)** |
| **Terminate** | **Stops** | Released | Released | Detached (still billed!) | Deleted *(if `DeleteOnTermination=true`)* | **WIPED!** | Cleared |

---

## 🔒 4. Instance Metadata Service: IMDSv2 vs. IMDSv1 (Security Critical!)

Every EC2 instance can query its own identity, IP, AZ, and temporary IAM Role credentials from link-local address **`http://169.254.169.254/latest/meta-data/`**.
- **IMDSv1 (Legacy — Insecure):** Accepts simple unauthenticated `GET` requests. Vulnerable to **SSRF (Server-Side Request Forgery)** attacks where an attacker tricks a vulnerable web app into fetching `http://169.254.169.254/latest/meta-data/iam/security-credentials/<role>` and steals your IAM credentials!
- **IMDSv2 (Mandatory Production Standard):** Session-oriented protocol requiring a **`PUT` request** with header `X-aws-ec2-metadata-token-ttl-seconds` to obtain a short-lived secret token before any `GET` succeeds (blocks 99% of SSRF & open-proxy attacks!).

```bash
# Querying EC2 Metadata securely with IMDSv2 from inside an EC2 instance
TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" \
  -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")

curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/instance-id
curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/placement/availability-zone

# Enforce IMDSv2 Account-Wide Default via AWS CLI v2 (Security Best Practice!)
aws ec2 modify-instance-metadata-defaults --http-tokens required --http-put-response-hop-limit 1
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (04-AWS-VPC-Subnets-Routing-Gateways)](../04-AWS-VPC-Subnets-Routing-Gateways/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - EC2 Pricing Models OnDemand Spot Reserved SavingsPlans →](./02-EC2-Pricing-Models-OnDemand-Spot-Reserved-SavingsPlans.md) |
