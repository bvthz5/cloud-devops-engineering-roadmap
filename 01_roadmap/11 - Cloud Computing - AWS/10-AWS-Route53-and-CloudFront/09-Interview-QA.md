# 09 - Interview Q&A: Route 53, CloudFront, Global Accelerator & ACM

> **Focus:** 12 senior-level cloud networking and edge delivery interview questions covering Alias vs. CNAME, Private VPC health checks, CloudFront OAC vs. OAI, Signed URLs vs. Cookies, CloudFront Functions vs. Lambda@Edge, Origin Shield, Global Accelerator vs. CloudFront, and ACM rules.

---

### Q1: Why can't you create a standard `CNAME` record at the DNS Zone Apex (`example.com`), and how does Route 53 solve this?
**Answer:** RFC 1034 prohibits a `CNAME` record from coexisting with any other record at the same DNS node. Because every Zone Apex (`example.com`) MUST contain authoritative `NS` and `SOA` records, placing a `CNAME` there is illegal. **Route 53 Alias records** solve this by resolving the target AWS resource (ALB, CloudFront, S3, API Gateway) internally inside Route 53 and returning valid `A` or `AAAA` IP addresses directly — for **free** (no Route 53 query charge!) and with automatic IP tracking.

---

### Q2: How do you configure a Route 53 Health Check to trigger DNS Failover when a *private* RDS database or internal microservice inside a private VPC subnet fails?
**Answer:** Public Route 53 health checkers operate from the public internet and **cannot reach private subnet IPs**. The AWS pattern is a **CloudWatch Alarm Health Check**:
1. Publish health metrics from your private RDS/ECS/EC2 service to Amazon CloudWatch and create a CloudWatch Alarm (or Composite Alarm).
2. Create a **Route 53 Health Check of type `CLOUDWATCH_METRIC`** watching that alarm (`OK` = Healthy, `ALARM` = Unhealthy).
3. Attach that Health Check to your `PRIMARY` Route 53 Failover record!

---

### Q3: Compare **Amazon CloudFront** vs. **AWS Global Accelerator**. When would you use each (or both together)?
**Answer:**
- **CloudFront (Layer 7 HTTP/HTTPS CDN):** **Caches** static & dynamic web content at 600+ Edge POPs, supports WAF, OAC, Signed URLs, and Edge Functions — best for HTTP websites, APIs, SPAs, and video delivery.
- **AWS Global Accelerator (Layer 4 TCP/UDP Anycast):** Does **NOT cache content**; gives you **2 static Anycast IPv4 addresses** riding AWS's private global fiber backbone with **< 30-second instant failover (zero DNS TTL caching lag!)** — best for **non-HTTP protocols** (gaming UDP, VoIP, MQTT, IoT, FIX financial trading), strict enterprise firewall IP whitelisting, and instant multi-region DR failover!

---

### Q4: Why did AWS introduce **CloudFront Origin Access Control (OAC)** to replace legacy **OAI**?
**Answer:** Legacy OAI failed to support **S3 SSE-KMS Customer Managed Keys** (returning 403!), failed in newer AWS opt-in regions, only supported `GET`/`HEAD` (breaking S3 `PUT`/`POST` uploads), and only worked with S3. **OAC** uses modern short-lived **AWS SigV4 signing**, supports **all regions**, works seamlessly with **SSE-KMS**, supports **`PUT`/`POST`**, and protects **S3, Lambda Function URLs, and MediaPackage** origins — with an `AWS:SourceArn` bucket condition preventing confused-deputy attacks.

---

### Q5: When should you choose CloudFront **Signed Cookies** over **Signed URLs** — and when should you use **S3 Presigned URLs** instead?
**Answer:**
- **CloudFront Signed URLs:** Grant temporary edge-cached access to **one specific object** (e.g., a single paid PDF download or client that doesn't support cookies).
- **CloudFront Signed Cookies:** Grant temporary edge-cached access to **multiple files/wildcards** (`/courses/aws/*` or HLS `.ts` video segments) without altering URLs.
- **S3 Presigned URLs:** Best for direct **client-to-S3 file uploads (`PUT`)** or one-off uncached private downloads straight from S3 without needing a CloudFront distribution.

---

### Q6: Compare **CloudFront Functions** vs. **Lambda@Edge**. Give concrete examples of when each is mandatory.
**Answer:**
- **CloudFront Functions** run at **600+ Edge POPs**, start in `< 1 ms` with **zero cold starts**, cost **6× less** (\$0.10/M), run lightweight JS (`< 1 ms`, `2 MB` RAM), and execute ONLY on **Viewer Request / Viewer Response** (no network calls or body inspection). Use for: **security headers, URL rewrites, cache-key normalization, A/B routing with KeyValueStore**.
- **Lambda@Edge** runs at **13 Regional Edge Caches**, supports full Node.js/Python (up to 30s & 10 GB RAM), runs on **all 4 hooks** (including Origin Request/Response), and has full **network/AWS SDK + HTTP body access**. Use for: **calling DynamoDB/Cognito/Auth0 on origin requests, dynamic SSR, inspecting POST bodies, on-the-fly image resizing**.

---

### Q7: What is **CloudFront Origin Shield**, and how does it reduce both origin load and AWS bills?
**Answer:** Without Origin Shield, cache misses from 13 Regional Edge Caches all hammer your origin independently (especially during viral spikes or cache invalidations). **Origin Shield** inserts a **single centralized caching layer** directly in front of your origin in the origin's AWS region — collapsing duplicate origin fetches across the globe into **one single origin request**, raising your Cache Hit Ratio and protecting fragile backend databases/ALB compute!

---

### Q8: How do you guarantee attackers cannot bypass CloudFront + AWS WAF by hitting your Application Load Balancer's public DNS directly?
**Answer:** Implement **two-layer Origin Cloaking**:
1. **Network Layer:** Restrict the ALB Security Group inbound port `443` exclusively to the AWS-managed prefix list **`com.amazonaws.global.cloudfront.origin-facing`**.
2. **Application Layer:** Configure CloudFront to add a custom secret origin header (`X-Origin-Verify: <rotated-secret>`), and configure an ALB Listener Rule to forward traffic **only** when that header matches (returning `403 Forbidden` to everyone else — preventing even another AWS customer's CloudFront distribution from reaching your ALB!).

---

### Q9: Why must ACM certificates for CloudFront ALWAYS be created in `us-east-1`, and why does DNS Validation beat Email Validation?
**Answer:** CloudFront's global control plane lives in **`us-east-1`**, so it only reads ACM certificates stored in `us-east-1` (unlike regional ALBs/API Gateways, which require certs in their own region). **DNS Validation** proves domain ownership via a single `CNAME` record, validates in ~60 seconds, automates cleanly in Terraform/CloudFormation, and provides **100% hands-free automatic renewal forever** (as long as the CNAME stays in DNS and the cert is attached to an AWS resource).

---

### Q10: Explain **Split-Horizon DNS** in Route 53 and give a real enterprise use case.
**Answer:** Split-Horizon DNS means creating **both** a Public Hosted Zone and a Private Hosted Zone with the **exact same domain name** (e.g., `api.company.com`). External internet users resolve `api.company.com` via the Public Zone to CloudFront/Public ALB, while EC2/EKS/Lambda workloads inside your VPC resolve `api.company.com` via the Private Zone straight to an **Internal ALB private IP (`10.0.x.x`)** — avoiding NAT Gateway data transfer fees and keeping internal RPC traffic off the internet!

---

### Q11: What happens when a Route 53 **Latency-Based Routing** record in `eu-west-1` fails its Health Check?
**Answer:** Route 53 automatically removes `eu-west-1` from DNS answers and routes European users to the **next lowest-latency healthy AWS region** (e.g., `eu-central-1` or `us-east-1`). *(Always attach Health Checks to every Latency/Weighted/Geolocation record in active-active topologies!)*

---

### Q12: How does **Route 53 Application Recovery Controller (ARC) Zonal Shift** differ from standard DNS Failover?
**Answer:** Standard DNS Failover shifts traffic across **Regions** and suffers from client/ISP DNS TTL caching delays. **ARC Zonal Shift (and Zonal Autoshift)** operates inside the AWS load balancer / EKS data plane to **instantly drain traffic out of a single gray-failing Availability Zone** (e.g., `us-east-1b` experiencing elevated packet loss or power degradation) in seconds with **zero DNS changes**!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
