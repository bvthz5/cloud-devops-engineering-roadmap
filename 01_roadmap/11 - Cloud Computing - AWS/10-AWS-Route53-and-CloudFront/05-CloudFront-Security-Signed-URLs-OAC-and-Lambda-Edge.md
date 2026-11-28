# 05 - CloudFront Security: OAC, Signed URLs/Cookies, Origin Cloaking & Edge Compute

> **Focus:** Defense-in-depth edge security and programmable edge computing on **Amazon CloudFront** — **Origin Access Control (OAC)** (replacing legacy OAI), **Signed URLs vs. Signed Cookies** with Key Groups, **Origin Cloaking** for ALBs, **Field-Level Encryption**, and choosing between **CloudFront Functions** vs. **Lambda@Edge**.

---

## 🔒 1. Origin Access Control (OAC) — Securing Private S3 & Lambda Origins

Never make an S3 bucket public to serve content through CloudFront! **Origin Access Control (OAC)** is the modern AWS security standard (fully superseding legacy Origin Access Identity [OAI]) that authenticates CloudFront to your private origin using short-lived **AWS SigV4** request signing:

| Capability | Legacy OAI (Deprecated) | Modern **OAC** (Required Standard) |
| :--- | :---: | :---: |
| **Private S3 Bucket Support** | ✅ Standard regions only | ✅ **All AWS Regions** (including opt-in regions) |
| **S3 SSE-KMS Customer Managed Key Support** | ❌ **Broken!** (Failed with 403!) | ✅ **Fully supported!** (Authorize `cloudfront.amazonaws.com` in KMS Policy) |
| **HTTP `PUT` / `POST` / `DELETE` Dynamic Uploads** | ❌ Read-only (`GET`/`HEAD`) | ✅ Full SigV4 payload signing for uploads |
| **Non-S3 AWS Origins** | ❌ S3 only | ✅ **S3, AWS Lambda Function URLs, MediaPackage, MediaStore** |

### Production S3 Bucket Policy for OAC (With Mandatory `AWS:SourceArn` Confused-Deputy Guard!)
```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Sid": "AllowCloudFrontServicePrincipalReadOnly",
    "Effect": "Allow",
    "Principal": { "Service": "cloudfront.amazonaws.com" },
    "Action": "s3:GetObject",
    "Resource": "arn:aws:s3:::prod-private-webapp-bucket/*",
    "Condition": {
      "StringEquals": {
        "AWS:SourceArn": "arn:aws:cloudfront::123456789012:distribution/E1A2B3C4D5E6F7"
      }
    }
  }]
}
```
*(CRITICAL: Without the `AWS:SourceArn` condition, **any other AWS customer's** CloudFront distribution could access your bucket if they guessed the bucket name!)*

### Origin Cloaking for Public ALB / EC2 Origins (Preventing Direct WAF Bypass!)
Attackers often discover your ALB's public DNS name and attack it directly — bypassing CloudFront + AWS WAF! Lock down ALB origins with **two layers**:
1. **ALB Security Group Inbound Rule:** Restrict TCP `443` exclusively to the **AWS-Managed Prefix List `com.amazonaws.global.cloudfront.origin-facing`**!
2. **Custom Secret Header (`X-Origin-Verify`):** Configure CloudFront to inject `X-Origin-Verify: <secret-rotated-via-Secrets-Manager>`, and configure an **ALB Listener Rule** that forwards traffic **only** when that exact header matches (returning HTTP `403` to everyone else!).

---

## 🎟️ 2. Paid/Private Content Distribution: Signed URLs vs. Signed Cookies

When distributing premium videos, paid PDFs, or tenant-private files at global edge speed, restrict a CloudFront Cache Behavior using **Trusted Key Groups** (modern best practice — NEVER use legacy AWS Root Account CloudFront Key Pairs!):

| Criteria | CloudFront **Signed URLs** | CloudFront **Signed Cookies** |
| :--- | :--- | :--- |
| **Access Scope** | Grants access to **one specific file** (`https://cdn.example.com/report.pdf?Expires=...&Signature=...`). | Grants access to **multiple files/directories** via wildcard policy (`https://cdn.example.com/courses/aws/*`). |
| **Client Requirements** | Works with **any client** (mobile apps, RTMP/HLS players, CLI `curl`, clients rejecting cookies). | Requires browser/HTTP client supporting cookies (sets `CloudFront-Policy`, `CloudFront-Signature`, `CloudFront-Key-Pair-Id`). |
| **URL Cleanliness** | Appends long query signature to every URL. | Keeps original URLs 100% clean (ideal for streaming HLS `.ts` video chunks or SaaS protected SPAs!). |
| **vs. S3 Presigned URLs** | Serves globally cached content from **600+ CloudFront Edge POPs** (cheaper egress + lower latency!). | S3 Presigned URLs hit the regional S3 bucket directly (no CDN caching, higher S3 egress cost). |

---

## ⚡ 3. Programmable Edge Compute: CloudFront Functions vs. Lambda@Edge

```text
                       THE 4 CLOUDFRONT REQUEST / RESPONSE HOOKS
[ Viewer ] ──(1) Viewer Request──► [ CloudFront Cache ] ──(2) Origin Request──► [ Origin ]
[ Viewer ] ◄─(4) Viewer Response── [ CloudFront Cache ] ◄─(3) Origin Response── [ Origin ]

  • CloudFront Functions: Runs ONLY at (1) Viewer Request & (4) Viewer Response (Ultra-fast!)
  • Lambda@Edge:          Runs at ALL 4 hooks (1, 2, 3, 4) — heavy logic + network/AWS SDK!
```

| Feature | CloudFront Functions | Lambda@Edge |
| :--- | :--- | :--- |
| **Execution Location** | All **600+ Edge Locations** (closest to user) | **13 Regional Edge Caches** |
| **Runtime & Startup** | Lightweight JS (`ECMAScript 5.1+`) — **< 1 ms, ZERO cold starts!** | Full Node.js / Python (up to 50 MB) — may incur cold starts |
| **Max Execution Time & RAM** | **< 1 ms** \| **2 MB RAM** | **5s** (Viewer) / **30s** (Origin) \| **Up to 10 GB RAM** |
| **Network / File System / Request Body Access** | ❌ No network calls, no request body access (can read **CloudFront KeyValueStore**!) | ✅ Full network/HTTP/AWS SDK calls (DynamoDB/Secrets Manager), full request body! |
| **Pricing (us-east-1)** | **\$0.10 / million invocations** (6× cheaper!) | \$0.60 / million invocations + compute GB-seconds |
| **Best Use Cases** | Security headers (`HSTS`, `CSP`), URL rewrites (`SPA index.html`), cache key normalization, lightweight JWT signature checks, A/B cookie routing via KeyValueStore. | Dynamic server-side rendering (SSR), calling Cognito/DynamoDB/Auth0 on origin request, image resizing on the fly, inspecting/transforming HTTP POST bodies. |

### Production CloudFront Function (Security Headers + Clean SPA URL Rewrite)
```javascript
// Attach to: Viewer Response (Security Headers) — runs in < 0.1ms at 600+ Edge POPs!
function handler(event) {
    var response = event.response;
    var headers = response.headers;

    headers['strict-transport-security'] = { value: 'max-age=63072000; includeSubdomains; preload' };
    headers['x-content-type-options']    = { value: 'nosniff' };
    headers['x-frame-options']           = { value: 'DENY' };
    headers['referrer-policy']           = { value: 'strict-origin-when-cross-origin' };
    headers['content-security-policy']   = { value: "default-src 'self'; img-src 'self' https:; object-src 'none';" };
    return response;
}
```
*(Tip: For static security headers without custom logic, AWS also offers built-in **CloudFront Response Headers Policies** at \$0 invocation cost!)*

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Amazon CloudFront CDN Architecture and Origins](./04-Amazon-CloudFront-CDN-Architecture-and-Origins.md) | [Index](../../../README.md) | [06 - AWS Certificate Manager ACM and TLS SSL Certificates →](./06-AWS-Certificate-Manager-ACM-and-TLS-SSL-Certificates.md) |
