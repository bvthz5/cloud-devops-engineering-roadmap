# 06 - AWS Certificate Manager (ACM): TLS/SSL, DNS Validation & Private CA

> **Focus:** Complete lifecycle management of TLS/SSL certificates in AWS — **ACM Public Certificates** (FREE + auto-renewing!) vs. **AWS Private Certificate Authority (PCA)** for internal mTLS/PKI, **DNS vs. Email Validation**, the critical **`us-east-1` CloudFront Regionality Rule**, TLS 1.3 security policies, and CLI/Terraform automation.

---

## 🔐 1. AWS Certificate Manager (ACM) Architecture & Certificate Types

**AWS Certificate Manager (ACM)** provisions, stores, deploys, and automatically renews X.509 TLS/SSL certificates integrated directly with **Amazon CloudFront**, **Application/Network Load Balancers**, **Amazon API Gateway**, **AWS Elastic Beanstalk**, and **AWS App Runner** — eliminating catastrophic expired-certificate production outages forever!

| Feature | ACM Public Certificates | AWS Private CA (Private Certificates) | Imported 3rd-Party Certificates |
| :--- | :--- | :--- | :--- |
| **Cost** | **100% FREE** for AWS-integrated services! | **\$400/month** per General-Purpose CA (or **\$50/month** Short-Lived Cert mode for 7-day mTLS certs!) + per-cert fee | Free to store in ACM (you pay external CA like DigiCert/Sectigo) |
| **Trusted By** | All public browsers, iOS, Android, OS root stores globally | **Private internal trust only** (you distribute Root CA cert to internal servers/browsers/MDM) | Depends on external CA |
| **Automatic Managed Renewal** | ✅ **Automatic (60 days prior to expiry)** when DNS-validated & attached! | ✅ Automatic via ACM & API/SPIFFE | ❌ **Manual!** (Must alert via EventBridge `ACM Certificate Approaching Expiration`) |
| **Export Private Key to EC2/Nginx?** | ❌ Non-exportable by default (paid exportable option available for hybrid needs) | ✅ **Yes!** Exportable for EC2, EKS pods, IoT, on-prem | You already hold the private key |
| **Ideal Use Case** | All public HTTPS websites, CloudFront, ALBs, API Gateways. | Internal corporate domains (`*.corp.internal`), Zero-Trust **mTLS**, API Gateway Mutual TLS, EKS cert-manager. | Legacy EV certificates or mandatory corporate external CA compliance. |

---

## ⚠️ 2. The #1 ACM Regionality Rule (Exam & Production Classic!)

ACM certificates are **strictly regional resources** — you CANNOT attach a certificate from `eu-west-1` to a load balancer in `us-east-1`, AND CloudFront has a special global requirement:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       ACM CERTIFICATE REGIONALITY RULES                                │
│                                                                                        │
│  • Amazon CloudFront (Global)        ──► ACM Certificate MUST be in  ★ us-east-1 ★     │
│  • API Gateway Edge-Optimized        ──► ACM Certificate MUST be in  ★ us-east-1 ★     │
│  • ALB / NLB in eu-west-1            ──► ACM Certificate MUST be in  eu-west-1         │
│  • API Gateway Regional in ap-south-1──► ACM Certificate MUST be in  ap-south-1        │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
*(If you created an ACM cert in `us-west-2` and can't see it in the CloudFront SSL dropdown, this is 100% why!)*

---

## ✅ 3. DNS Validation vs. Email Validation (Always Choose DNS!)

| Criteria | **DNS Validation (Recommended)** | Email Validation (Legacy / Avoid) |
| :--- | :--- | :--- |
| **How It Proves Ownership** | Adds a single unique `CNAME` record (`_abc123.example.com → _xyz789.acm-validations.aws.`) to your DNS zone. | Sends approval emails to `admin@`, `hostmaster@`, `postmaster@`, `webmaster@` + WHOIS contacts. |
| **Issuance Speed** | **30 seconds – 5 minutes** (1-click auto-create if domain is in Route 53!). | Requires human clicking links in inbox. |
| **Zero-Touch Auto-Renewal** | ✅ **100% automated forever** as long as the validation `CNAME` stays in DNS! | ❌ Fails silently if nobody clicks the renewal email 60 days before expiry! |
| **Terraform / CI/CD Friendly?** | ✅ Fully automatable with `aws_acm_certificate_validation`! | ❌ Blocks IaC pipelines waiting for human email click. |

### Wildcard & Subject Alternative Names (SANs) Gotcha
- A single wildcard certificate for `*.example.com` covers `api.example.com` and `www.example.com`, **but does NOT cover the naked apex `example.com` OR multi-level subdomains (`a.b.example.com`)!**
- **Best Practice:** Request `example.com` as the Primary Domain Name AND `*.example.com` as a **Subject Alternative Name (SAN)** on the same certificate!

---

## 🛠️ 4. Complete Foundation Setup: Terraform ACM (`us-east-1` for CloudFront) + Auto DNS Validation

```hcl
# Separate provider alias strictly for CloudFront ACM certs!
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"
}

resource "aws_acm_certificate" "cloudfront_cert" {
  provider                  = aws.us_east_1
  domain_name               = "example.com"
  subject_alternative_names = ["*.example.com"]
  validation_method         = "DNS"
  key_algorithm             = "EC_prime256v1" # Modern ECDSA P-256 (faster TLS handshakes than RSA-2048!)

  lifecycle {
    create_before_destroy = true # Zero downtime when rotating certificates!
  }
}

# Automatically create Route 53 DNS validation CNAME records
resource "aws_route53_record" "cert_validation" {
  for_each = {
    for dvo in aws_acm_certificate.cloudfront_cert.domain_validation_options : dvo.domain_name => {
      name   = dvo.resource_record_name
      record = dvo.resource_record_value
      type   = dvo.resource_record_type
    }
  }

  allow_overwrite = true
  name            = each.value.name
  records         = [each.value.record]
  ttl             = 60
  type            = each.value.type
  zone_id         = aws_route53_zone.public.zone_id
}

# Wait until ACM verifies DNS and marks certificate ISSUED before attaching to CloudFront!
resource "aws_acm_certificate_validation" "cloudfront_cert" {
  provider                = aws.us_east_1
  certificate_arn         = aws_acm_certificate.cloudfront_cert.arn
  validation_record_fqdns = [for record in aws_route53_record.cert_validation : record.fqdn]
}
```

### AWS CLI v2 Quick Verification & Expiry Monitoring
```bash
# Request certificate via CLI
aws acm request-certificate \
  --domain-name example.com \
  --subject-alternative-names "*.example.com" \
  --validation-method DNS \
  --region us-east-1

# Check certificate status & validation CNAME details
aws acm describe-certificate \
  --certificate-arn arn:aws:acm:us-east-1:123456789012:certificate/12345678-aaaa-bbbb-cccc-1234567890ab \
  --region us-east-1 \
  --query 'Certificate.{Status:Status,NotAfter:NotAfter,DVO:DomainValidationOptions}'
```
*(Monitoring Tip: ACM automatically emits **`DaysToExpiry`** to CloudWatch Metrics and fires **`ACM Certificate Approaching Expiration`** events to **Amazon EventBridge** starting 45 days before expiry — always wire an EventBridge rule to SNS/Slack for imported or unattached certs!)*

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - CloudFront Security Signed URLs OAC and Lambda Edge](./05-CloudFront-Security-Signed-URLs-OAC-and-Lambda-Edge.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
