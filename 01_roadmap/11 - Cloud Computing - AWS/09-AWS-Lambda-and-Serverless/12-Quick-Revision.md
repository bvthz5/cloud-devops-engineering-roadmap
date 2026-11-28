# 12 - Quick Revision: AWS Serverless Cheat Sheet

> **Focus:** Ultra-concise revision sheet for AWS Lambda, API Gateway, Step Functions, EventBridge/SQS/SNS, SAM, and CDK.

---

## ⚡ 1. AWS Lambda Limits & Tuning Reference

| Property | Limit / Rule |
| :--- | :--- |
| **Max Execution Timeout** | **15 minutes** (900 seconds) |
| **Memory Allocation** | **128 MB – 10,240 MB** (1,769 MB = 1 full vCPU; 10,240 MB = 6 vCPUs) |
| **Ephemeral `/tmp` Disk** | **512 MB – 10,240 MB** (persists across warm invocations only!) |
| **Deployment Package Size** | ZIP: **50 MB** direct / **250 MB** unzipped (code + max **5 Layers**) \| Container Image: **10 GB** |
| **Sync Payload Limit** | **6 MB** buffered \| **20 MB** with Response Streaming (`RESPONSE_STREAM`) \| Async: **256 KB** |
| **Concurrency Pool** | **1,000** per region default (burst +1,000 every 10s per function); Reserved = `0` is an instant **Kill Switch**! |
| **Cold Start Accelerators** | **SnapStart** (Java/Python/.NET on Versions/Aliases) \| **Provisioned Concurrency** (0ms cold start, hourly fee) \| **ARM64** (Graviton2: ~20% cheaper + faster) |
| **VPC Internet Rule** | NEVER public subnets! Put VPC Lambda in **Private Subnets + NAT Gateway + S3/DynamoDB Gateway Endpoints**! |

---

## 🚪 2. API Gateway Quick Picker

| Need | Choose |
| :--- | :--- |
| Lowest cost (~71% cheaper), lowest latency, native OIDC/JWT auth | **HTTP API (v2)** |
| API Keys/Usage Plans, Native WAF, Private VPC API, Caching, VTL/Direct AWS Proxy, Canary | **REST API (v1)** |
| Bi-directional persistent connections (Chat, Live Dashboards) | **WebSocket API (v2)** |
| Single function HTTPS endpoint with \$0 API GW fee & 20 MB streaming | **Lambda Function URL** |

---

## 🔄 3. Step Functions Quick Picker

| Feature | Standard Workflow | Express Workflow |
| :--- | :--- | :--- |
| **Max Duration** | **1 Year** | **5 Minutes** |
| **Semantics** | **Exactly-Once** | At-Least-Once (Async) / At-Most-Once (Sync) |
| **Billing** | Per State Transition | Per Execution + Duration/RAM |
| **Callbacks & `.sync`** | ✅ `.sync` & `.waitForTaskToken` | ❌ |
| **Massive S3 Fan-Out** | **Distributed Map** (10,000 concurrent items!) | — |
| **Payload Cap** | **256 KB** (use S3 **Claim Check Pattern** for larger blobs!) | **256 KB** |

---

## 🛠️ 4. Essential CLI & SAM/CDK Commands

```bash
# Emergency Kill Switch: Stop runaway Lambda immediately!
aws lambda put-function-concurrency --function-name runaway-fn --reserved-concurrent-executions 0

# AWS SAM local build, test & rapid cloud dev loop
sam build --use-container && sam local start-api
sam sync --stack-name orders-dev --watch
sam deploy --guided

# AWS CDK preview IAM changes & deploy
cdk diff && cdk deploy --require-approval broadening
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (10-AWS-Route53-and-CloudFront) →](../10-AWS-Route53-and-CloudFront/01-Amazon-Route53-DNS-Architecture-and-Hosted-Zones.md) |
