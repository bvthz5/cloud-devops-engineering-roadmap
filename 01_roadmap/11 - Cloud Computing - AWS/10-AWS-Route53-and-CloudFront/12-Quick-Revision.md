# 12 - Quick Revision: Route 53, CloudFront & ACM Cheat Sheet

> **Focus:** Rapid-review reference sheet covering Route 53 DNS, Health Checks, CloudFront Security/Edge Compute, Global Accelerator, and ACM rules.

---

## 🌐 1. Route 53 Essentials

| Concept | Key Rule to Memorize |
| :--- | :--- |
| **SLA** | **100% Availability SLA** (only AWS service with 100% SLA!) |
| **Alias vs. CNAME** | **Alias** works at **Zone Apex (`example.com`)**, **FREE** queries to AWS resources, supports `EvaluateTargetHealth`. **CNAME** cannot be at apex & charges per query. |
| **Split-Horizon DNS** | Identical domain in Public HZ (external IPs) + Private HZ (internal VPC IPs) |
| **Hybrid DNS Endpoints** | **Inbound** = On-Prem → AWS PHZ \| **Outbound** = AWS VPC → On-Prem AD/BIND |
| **3 Health Check Types** | 1) Public Endpoint (`HTTP/S/TCP/STR_MATCH` first 5,120 B) \| 2) **Calculated** (`N of M` children) \| 3) **CloudWatch Alarm** (for **Private VPC resources**!) |
| **Failover Speed** | Route 53 DNS = bound by TTL caching \| **AWS Global Accelerator** = 2 static Anycast IPs, **< 30s failover**, TCP/UDP, zero DNS lag |
| **ARC Zonal Shift** | Instantly drains ALB/NLB/EKS out of 1 degraded Availability Zone without touching DNS! |

---

## ⚡ 2. CloudFront Security & Edge Compute Matrix

| Feature | Modern Standard | Critical Detail |
| :--- | :--- | :--- |
| **Private S3 Origin** | **Origin Access Control (OAC)** | Replaces OAI; supports **SSE-KMS** (add `cloudfront.amazonaws.com` to KMS Policy!), SigV4 `PUT/POST`, & Lambda URLs! Always enforce `AWS:SourceArn` condition! |
| **ALB Origin Cloaking** | Managed Prefix List + Secret Header | SG allows `com.amazonaws.global.cloudfront.origin-facing` + ALB validates `X-Origin-Verify` header! |
| **Paid Content Access** | **Signed URLs** vs. **Signed Cookies** | Use **Trusted Key Groups** (never root keys!). URL = 1 file \| Cookie = wildcard multi-file / HLS video! |
| **Origin Protection** | **Origin Shield** | Single centralized cache layer collapsing duplicate global cache misses into 1 origin fetch |
| **CloudFront Functions** | 600+ POPs \| `< 1ms` \| **\$0.10/M** | Viewer Req/Res ONLY; zero network/body access; ideal for headers, SPA URL rewrites, KeyValueStore |
| **Lambda@Edge** | 13 Regional Edge Caches \| 5s/30s | All 4 hooks; full Node/Python + network/AWS SDK + HTTP body; ideal for SSR, Auth DB calls, image resizing |

---

## 🔐 3. AWS Certificate Manager (ACM) Rules

- **Public Certs:** **100% FREE**, auto-renewed 60 days prior to expiry when **DNS-Validated** + in-use. **NEVER delete the ACM validation `CNAME` record!**
- **Regionality Trap:**
  - **CloudFront & Edge API GW:** Certificate MUST be in **`us-east-1`**!
  - **ALB / NLB / Regional API GW:** Certificate MUST be in the **workload's AWS Region**!
- **Wildcard Coverage:** Request **both** `example.com` AND `*.example.com` (wildcard alone doesn't cover the naked apex!).
- **Private Internal PKI / mTLS:** Use **AWS Private CA** (\$400/mo General Purpose or \$50/mo Short-Lived 7-day Cert mode).

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (11-AWS-CloudWatch-and-CloudTrail) →](../11-AWS-CloudWatch-and-CloudTrail/01-Amazon-CloudWatch-Metrics-Alarms-and-Dashboards.md) |
