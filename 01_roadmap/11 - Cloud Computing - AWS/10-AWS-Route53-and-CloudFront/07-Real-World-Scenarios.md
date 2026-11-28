# 07 - Real-World Scenarios: Global Edge Delivery, DNS Failover & CDN Security

> **Focus:** Four production architecture war stories demonstrating global static SPA hosting with zero public buckets, defending against direct-to-ALB WAF bypass attacks, multi-region active-passive DR failover for private backends, and monetized EdTech video delivery with Signed Cookies.

---

## 🌍 Scenario 1: Global High-Security React/Next.js SPA with Zero Public S3 Buckets

### The Challenge
A SaaS company hosted its global customer portal on EC2 Nginx servers in `us-east-1`. Users in Tokyo and London endured **650 ms TTFB**, deployments required SSH/Ansible, and security auditors failed them for missing `HSTS`/`CSP` headers and an exposed S3 asset bucket.

### Production Architecture Solution
1. **Private S3 Origin + CloudFront OAC:** Enabled **S3 Block Public Access** globally, encrypted objects with SSE-KMS, and authorized **only** the CloudFront distribution ARN via **Origin Access Control (OAC)** + KMS Key Policy.
2. **ACM Certificate (`us-east-1`) + Route 53 Apex Alias:** Issued an ECDSA P-256 DNS-validated ACM cert in `us-east-1` covering `app.example.com` and pointed a free Route 53 Alias record to CloudFront.
3. **CloudFront Function (Viewer Response + Request):** Injected strict `HSTS`, `CSP`, `X-Frame-Options: DENY` headers at 600+ Edge locations in `< 0.1ms` and rewrote clean client-side SPA routes (`/dashboard/settings` → `/index.html`) without breaking API paths.
4. **Immutable Content-Hashed Caching (`main.8f2a9c.js`):** Cached JS/CSS assets for **1 year** (`Cache-Control: public, max-age=31536000, immutable`) and invalidated ONLY `/index.html` on deploy (zero invalidation fees, 99.4% cache hit ratio!).

### Result
Global TTFB plummeted from **650 ms → 24 ms**, EC2 hosting costs dropped **96%**, and the security audit passed with zero findings.

---

## 🛡️ Scenario 2: Stopping a Layer-7 DDoS Attack Bypassing AWS WAF Directly Against the ALB

### The Crisis
An e-commerce site placed **CloudFront + AWS WAF (Rate Limiting + Bot Control)** in front of their `us-east-1` Application Load Balancer. During a bot attack, their backend ECS cluster crashed anyway! Investigation of ALB Access Logs revealed attackers had scanned public DNS history, discovered the raw `prod-alb-1234.us-east-1.elb.amazonaws.com` hostname, and sent 40,000 RPS directly to the ALB — **completely bypassing CloudFront and WAF!**

### Production Architecture Solution (Origin Cloaking Defense-in-Depth)
1. **Layer 1 (Network):** Replaced `0.0.0.0/0` on the ALB Security Group with the **AWS-Managed Prefix List `com.amazonaws.global.cloudfront.origin-facing`** — instantly dropping all non-CloudFront packets at the VPC boundary!
2. **Layer 2 (Application Header Auth):** Configured CloudFront to inject a custom secret header `X-Origin-Verify: <32-byte-secret>` (automatically rotated monthly via Secrets Manager + Lambda). Updated the ALB HTTPS Listener so Rule #1 forwards traffic **only if `X-Origin-Verify` matches**, while the Default Rule returns a fixed **`403 Forbidden`**.

### Result
100% of direct-to-ALB bypass traffic was dropped instantly at the edge; AWS WAF + Shield absorbed the entire 40,000 RPS bot flood with zero backend CPU impact.

---

## 🔄 Scenario 3: Multi-Region Automated Failover Triggered by a Private RDS Outage

### The Challenge
A healthcare portal ran Active-Passive across `us-east-1` (Primary) and `us-west-2` (DR). During a regional database failure, the frontend ALB in `us-east-1` still returned `200 OK` on `/ping` (because Nginx was alive!), so a naive HTTP endpoint health check **failed to trigger Route 53 DNS Failover** for 22 minutes!

### Production Architecture Solution
1. Created a **CloudWatch Composite Alarm** in `us-east-1` combining **Private Aurora RDS write-availability failure** AND **ALB Target 5xx Error Rate > 5%**.
2. Configured a **Route 53 CloudWatch Alarm Health Check** watching that Composite Alarm, combined inside a **Calculated Parent Health Check** alongside a deep **`HTTPS_STR_MATCH` `/health`** check verifying `"db":"connected"`.
3. Wired Route 53 **Failover Routing (`PRIMARY` / `SECONDARY`)** with `TTL = 30s` and deployed **AWS Global Accelerator** for the core API endpoint so mobile clients experienced **< 25-second failover with zero DNS caching lag**.

---

## 🎬 Scenario 4: Monetized Global EdTech Video Streaming with CloudFront Signed Cookies

### The Challenge
An online university hosted 40,000 HLS video lectures (each video split into hundreds of `.ts` segments + `.m3u8` playlist). Generating individual **S3 Presigned URLs** for every `.ts` chunk broke video players, incurred massive S3 regional egress fees, and exposed direct S3 latency in India and Brazil.

### Production Architecture Solution
- Placed all HLS streams inside a private S3 bucket fronted by **CloudFront + OAC + Origin Shield** (boosting cache hit ratio across 600+ POPs and slashing S3 origin fetches by 92%).
- Configured a **Trusted Key Group** on the `/courses/*` Cache Behavior.
- Upon user login and subscription check, the backend auth Lambda sets 3 **`HttpOnly; Secure` CloudFront Signed Cookies** (`CloudFront-Policy`, `CloudFront-Signature`, `CloudFront-Key-Pair-Id`) scoped to `/courses/aws-pro/*` expiring in 4 hours.
- The HTML5 video player seamlessly downloads hundreds of `.ts` video chunks straight from the nearest CloudFront Edge location with zero backend load per chunk!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - AWS Certificate Manager ACM and TLS SSL Certificates](./06-AWS-Certificate-Manager-ACM-and-TLS-SSL-Certificates.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
