# 01 - Amazon Route 53: Global DNS Architecture, Hosted Zones, Alias vs. CNAME & Hybrid Resolver

> **Focus:** Complete foundation of **Amazon Route 53** — Anycast global DNS with a 100% uptime SLA, **Public vs. Private Hosted Zones (Split-Horizon DNS)**, core DNS record types, **AWS Alias Records vs. Standard CNAMEs**, **Route 53 Resolver Inbound/Outbound Endpoints** for hybrid corporate networks, DNSSEC, and CLI/Terraform setup.

---

## 🌐 1. Amazon Route 53 Global DNS Architecture

**Amazon Route 53** is AWS's globally distributed, Anycast-routed authoritative DNS service (named after UDP/TCP **port 53** and US Route 66). It is the **only AWS service backed by a 100% Availability SLA** — delivering domain registration, authoritative DNS routing, active health checking, and hybrid VPC DNS resolution.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                      AMAZON ROUTE 53 DNS RESOLUTION & HYBRID FLOW                      │
│                                                                                        │
│  PUBLIC INTERNET USER                          PRIVATE VPC & ON-PREMISES HYBRID        │
│  [ Browser: app.example.com ]                  [ EC2 / EKS Pod in VPC 10.0.0.0/16 ]    │
│           │                                                 │                          │
│           ▼                                                 ▼                          │
│  [ ISP Recursive Resolver ]                    [ VPC DNS Resolver (.2 address) ]       │
│           │ Anycast UDP/TCP 53                    ├── *.corp.internal ──► Private HZ   │
│           ▼                                       └── *.onprem.local  ──► Outbound EP  │
│  [ Route 53 Public Hosted Zone ]                                            │ (DX/VPN) │
│   • 4 Global Authoritative NS                                               ▼          │
│   • Alias ──► CloudFront / ALB / S3            [ On-Premises Active Directory / BIND ] │
│   • DNSSEC Cryptographic Signing                ▲                                      │
│                                                 └── Queries *.aws.internal ──► Inbound │
│                                                                              Endpoint  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📂 2. Public Hosted Zones vs. Private Hosted Zones (Split-Horizon DNS)

| Feature | Public Hosted Zone | Private Hosted Zone (PHZ) |
| :--- | :--- | :--- |
| **Visibility** | Resolvable globally across the public internet. | Resolvable **only inside associated AWS VPCs** (can share across accounts!). |
| **Delegation** | Requires pointing domain registrar's `NS` records to Route 53's 4 assigned nameservers. | Automatically authoritative inside associated VPCs (requires `enableDnsSupport = true` & `enableDnsHostnames = true` on the VPC!). |
| **Pricing** | \$0.50 / zone / month + \$0.40 per million standard queries (Alias to AWS resources = **FREE!**). | \$0.50 / zone / month + standard VPC query charges. |
| **Split-Horizon DNS** | Public `api.example.com` resolves to Internet-facing CloudFront/ALB (`203.0.113.10`). | Identical domain `api.example.com` inside a PHZ resolves to Internal ALB (`10.0.12.5`) — keeping internal traffic 100% private! |

---

## ⚖️ 3. AWS Alias Records vs. Standard CNAME Records (Critical Exam & Prod Rule!)

| Comparison Criteria | Route 53 **Alias Record** (AWS Extension) | Standard **CNAME Record** (RFC 1034) |
| :--- | :--- | :--- |
| **Works at Zone Apex (`example.com`)?** | ✅ **YES!** RFC prohibits CNAME at root apex, so Alias is mandatory for naked domains! | ❌ **NO!** Only works on subdomains (`www.example.com`). |
| **Query Billing Cost** | **FREE** when pointing to AWS resources (ALB, NLB, CloudFront, S3, API GW, VPC Endpoint, Global Accelerator). | Billed per million DNS queries. |
| **Target IP Resolution** | Resolves transparently to `A`/`AAAA` IPs directly inside Route 53 (single DNS lookup, zero extra RTT!). | Requires a second recursive DNS lookup by client. |
| **Valid Targets** | AWS resources + other records in the **same** Hosted Zone. | **Any** DNS hostname anywhere on the internet (e.g., `shops.myshopify.com`, `cdn.external.net`). |
| **Custom TTL** | Managed automatically by AWS (tracks underlying ALB/CloudFront IP changes immediately). | Manually configurable (`60s` to `86400s`). |
| **Health Check Integration** | Supports native **`EvaluateTargetHealth = true`** (inherits ALB target health!). | Requires explicit Route 53 Health Check ID. |

### Common DNS Record Types Cheat Table
- **`A` / `AAAA`:** Maps hostname → IPv4 / IPv6 address (or AWS Alias target).
- **`CNAME`:** Maps subdomain → another domain name.
- **`NS` / `SOA`:** Authoritative nameservers & Start of Authority zone metadata (never delete the root `NS`/`SOA` records!).
- **`MX`:** Mail server priority routing (e.g., `10 inbound-smtp.us-east-1.amazonaws.com`).
- **`TXT`:** SPF/DKIM/DMARC email security, domain ownership verification.
- **`CAA`:** Restricts which Certificate Authorities (e.g., `0 issue "amazon.com"`) are legally allowed to issue TLS certs for your domain!

---

## 🔀 4. Hybrid Cloud DNS: Route 53 Resolver Inbound & Outbound Endpoints

When enterprises connect on-premises data centers to AWS via **Direct Connect** or **Site-to-Site VPN**, two directions of private DNS resolution are required:
1. **Route 53 Resolver Inbound Endpoint:** Allocates ENI private IPs inside your AWS VPC (across ≥ 2 AZs) so **on-premises DNS servers** can forward queries for `*.aws.company.internal` into AWS Private Hosted Zones.
2. **Route 53 Resolver Outbound Endpoint + Forwarding Rules:** Allows **EC2/EKS/Lambda inside AWS VPCs** to forward queries for `*.corp.local` over VPN/Direct Connect to your **on-premises Active Directory / BIND** DNS servers (shareable across all accounts via **AWS RAM**!).
3. **Route 53 Resolver DNS Firewall:** Blocks outbound DNS lookups to known malware/C2/DGA domains right at the VPC `.2` resolver!

---

## 🛠️ 5. Foundation Setup: Console, AWS CLI v2 & Terraform

### AWS CLI v2: Create Public Zone, Inspect NS Records & Add Alias Record
```bash
# 1. Create Public Hosted Zone
ZONE_ID=$(aws route53 create-hosted-zone \
  --name example.com \
  --caller-reference "zone-$(date +%s)" \
  --query 'HostedZone.Id' --output text)

# 2. Retrieve the 4 authoritative NS records to enter at your domain registrar
aws route53 get-hosted-zone --id "$ZONE_ID" --query 'DelegationSet.NameServers'

# 3. Create Zone Apex Alias pointing example.com -> CloudFront (HostedZoneId Z2FDTNDATAQYW2 is ALWAYS CloudFront!)
cat <<'EOF' > alias-change.json
{
  "Changes": [{
    "Action": "UPSERT",
    "ResourceRecordSet": {
      "Name": "example.com",
      "Type": "A",
      "AliasTarget": {
        "HostedZoneId": "Z2FDTNDATAQYW2",
        "DNSName": "d111111abcdef8.cloudfront.net.",
        "EvaluateTargetHealth": false
      }
    }
  }]
}
EOF
aws route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" --change-batch file://alias-change.json
```

### Terraform: Split-Horizon Public & Private Zones + CAA Guardrail
```hcl
resource "aws_route53_zone" "public" {
  name = "example.com"
}

resource "aws_route53_zone" "private" {
  name = "example.com"
  vpc { vpc_id = aws_vpc.prod.id }
}

resource "aws_route53_record" "apex_alb" {
  zone_id = aws_route53_zone.public.zone_id
  name    = "example.com"
  type    = "A"
  alias {
    name                   = aws_lb.public_alb.dns_name
    zone_id                = aws_lb.public_alb.zone_id
    evaluate_target_health = true
  }
}

resource "aws_route53_record" "caa_acm_only" {
  zone_id = aws_route53_zone.public.zone_id
  name    = "example.com"
  type    = "CAA"
  ttl     = 3600
  records = ["0 issue \"amazon.com\"", "0 issuewild \"amazon.com\""]
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (09-AWS-Lambda-and-Serverless)](../09-AWS-Lambda-and-Serverless/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - Route53 Routing Policies Weighted Latency Failover Geolocation →](./02-Route53-Routing-Policies-Weighted-Latency-Failover-Geolocation.md) |
