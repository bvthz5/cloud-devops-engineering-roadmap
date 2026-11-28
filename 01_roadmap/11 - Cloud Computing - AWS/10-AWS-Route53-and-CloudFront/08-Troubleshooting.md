# 08 - Troubleshooting Amazon Route 53, CloudFront & ACM

> **Focus:** Practical diagnostic playbooks for the top edge and DNS outages: CloudFront `403 AccessDenied` on private S3 OAC (KMS / missing object traps), `502`/`504` origin errors, stale cache bugs, SPA refresh `404`s, Route 53 `NXDOMAIN`/`SERVFAIL`, and ACM `Pending Validation` / missing CloudFront certificates.

---

## ⚡ 1. Amazon CloudFront Troubleshooting Matrix

| Symptom / HTTP Error | Root Cause | Diagnostic Check & Resolution |
| :--- | :--- | :--- |
| **`403 AccessDenied` (XML S3 Error) on Private S3 + OAC** | 1) Missing `s3:GetObject` bucket policy for `cloudfront.amazonaws.com` (or wrong `AWS:SourceArn` Distribution ID!).<br>2) Bucket uses **SSE-KMS CMK**, and KMS Key Policy does NOT allow `cloudfront.amazonaws.com` (`kms:Decrypt`, `kms:GenerateDataKey*`).<br>3) Object does NOT exist AND OAC lacks `s3:ListBucket` (S3 intentionally returns `403` instead of `404` to prevent object enumeration!). | 1) Verify Distribution ARN in S3 Bucket Policy.<br>2) Add `cloudfront.amazonaws.com` to KMS Key Policy.<br>3) Verify `DefaultRootObject = "index.html"` is set on the Distribution! |
| **`404` / `403` When Refreshing React / Angular / Vue SPA Route (`/dashboard/users`)** | Browser asks CloudFront for S3 object `/dashboard/users`, which doesn't exist in S3! | Configure CloudFront **Custom Error Responses** (`403` & `404` → return `/index.html` with HTTP `200`), OR rewrite non-file paths to `/index.html` in a **Viewer Request CloudFront Function** (cleaner because API routes aren't masked!). |
| **`502 Bad Gateway` (`CloudFront wasn't able to connect to the origin`)** | 1) Origin SSL/TLS certificate is expired, self-signed, or hostname doesn't match Origin Domain Name.<br>2) Origin supports only TLS 1.0/1.1 while CloudFront enforces TLS 1.2+.<br>3) ALB/EC2 Security Group blocks `com.amazonaws.global.cloudfront.origin-facing`! | Check `curl -vk https://<origin-dns>` directly; verify ACM cert on ALB covers the origin hostname; check origin SG allows CloudFront Prefix List. |
| **`504 Gateway Timeout`** | Origin took longer than CloudFront's **Origin Response Timeout** (default **30 seconds**, adjustable up to 60s). | Optimize slow backend SQL/API queries; inspect `X-Amz-Cf-Id` in origin/ALB logs; raise Origin Response Timeout if needed for slow report endpoints. |
| **Users Still See Old Website After S3 Deploy** | CloudFront edge caches honor TTL (default 24h) until objects expire or are invalidated. Check `X-Cache: Hit from cloudfront` + `Age:` response headers! | 1) Best practice: use **content-hashed filenames** (`app.a3f19c.js`) + `Cache-Control: max-age=31536000, immutable`.<br>2) Invalidate ONLY mutable entrypoints: `aws cloudfront create-invalidation --distribution-id E123 --paths "/index.html"`. |
| **HTTP `403` (`Bad request` / `CNAMEAlreadyExists`)** | Alternate Domain Name (CNAME like `www.example.com`) is NOT listed on the CloudFront Distribution, OR is still claimed by another AWS account's distribution! | Add `www.example.com` to **Alternate domain names (CNAMEs)** + matching `us-east-1` ACM certificate (use CloudFront wildcard conflict support / TXT verification if migrating across accounts). |

---

## 🌐 2. Amazon Route 53 Troubleshooting Runbook

### Rapid DNS Diagnostic Commands
```bash
# 1. Verify authoritative nameservers delegated at registrar match Route 53 Hosted Zone!
dig NS example.com +short

# 2. Trace full DNS resolution chain from Root (.) -> TLD (.com) -> Route 53
dig +trace app.example.com

# 3. Query a specific Route 53 nameserver directly (bypasses ISP cache!)
dig @ns-123.awsdns-15.com app.example.com A

# 4. Check DNSSEC validation chain (diagnose SERVFAIL!)
dig +dnssec +multi example.com DS
```

### Common Route 53 Failure Modes
| Symptom | Root Cause | Fix |
| :--- | :--- | :--- |
| **`NXDOMAIN` / Domain Doesn't Resolve After Creating Hosted Zone** | Domain registrar (GoDaddy/Namecheap/Route 53 Domains) still points to old `NS` records instead of the new Hosted Zone's 4 `NS` servers. | Copy the exact 4 `NS` servers from your Hosted Zone to your registrar's delegation settings (NOT just inside the zone's NS record!). |
| **`SERVFAIL` After Enabling DNSSEC** | `DS` record uploaded to parent registrar doesn't match the active Key-Signing Key (KSK) in Route 53, or KMS key for KSK was disabled. | Verify `DS` digest matches Route 53 DNSSEC Signing tab and ensure the `us-east-1` asymmetric KMS key (`ECC_NIST_P256`) is `Enabled`. |
| **Private Hosted Zone Ignores Records Inside EC2/EKS** | VPC attributes `enableDnsSupport` or `enableDnsHostnames` are disabled, OR EC2 uses custom DHCP DNS servers (`8.8.8.8`) instead of `AmazonProvidedDNS` (VPC `.2`). | Enable both VPC DNS flags and set DHCP Option Set `domain-name-servers = AmazonProvidedDNS`. |
| **Route 53 Health Check Shows Unhealthy Even Though Endpoint Works in Browser** | Security Group / WAF / firewall blocks Route 53 global health checker IPs, OR endpoint takes > 4 seconds, OR `HTTPS_STR_MATCH` string appears after the first **5,120 bytes**! | Allow `ROUTE53_HEALTHCHECKS` IPs, optimize `/health` response size under 1 KB, and inspect checker logs in **Route 53 → Health checks → Health checkers** tab! |

---

## 🔐 3. AWS Certificate Manager (ACM) Troubleshooting

| Symptom | Root Cause | Fix |
| :--- | :--- | :--- |
| **Issued ACM Cert Does NOT Appear in CloudFront Dropdown** | Certificate was requested in the wrong region (e.g., `eu-west-1` or `us-west-2`). | Re-request the certificate strictly in **`us-east-1` (N. Virginia)**! |
| **Certificate Stuck in `Pending Validation` (Fails After 72 Hours)** | 1) Validation `CNAME` wasn't added to the **authoritative** public DNS zone.<br>2) Duplicate domain suffix appended (`_abc.example.com.example.com`!).<br>3) Restrictive `CAA` DNS record blocks `amazon.com`! | Verify via `dig CNAME _abc.example.com +short` and `dig CAA example.com +short`; strip duplicated domain suffix when pasting into third-party DNS providers. |
| **Auto-Renewal Failed (`Pending Validation` Warning)** | Someone deleted the ACM DNS validation `CNAME` record after initial issuance, OR the certificate is NOT attached to any AWS service (ACM only auto-renews **in-use** certs!). | **Never delete ACM validation CNAME records!** Keep them permanently in Route 53. |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
