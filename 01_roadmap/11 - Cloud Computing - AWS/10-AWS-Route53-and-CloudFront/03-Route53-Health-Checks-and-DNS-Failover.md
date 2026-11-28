# 03 - Route 53 Health Checks, Private VPC Failover & Application Recovery Controller

> **Focus:** Deep architecture of **Amazon Route 53 Health Checks** and automated **DNS Failover** — the 3 Health Check types (Endpoint, Calculated, and **CloudWatch Alarm** for private resources!), Active-Passive vs. Active-Active DR topologies, DNS TTL caching limits vs. **AWS Global Accelerator**, and **Route 53 ARC Zonal Shift**.

---

## 🩺 1. How Route 53 Global Health Checkers Work

When you configure a Route 53 Endpoint Health Check, **15+ globally distributed AWS health checker nodes** across North America, Europe, Asia-Pacific, and South America probe your endpoint concurrently every **30 seconds** (Standard) or **10 seconds** (Fast).

- **Healthy Quorum Rule:** If **> 18%** of global health checkers report healthy, Route 53 considers the endpoint **Healthy**. If **≤ 18%** report healthy for `FailureThreshold` consecutive checks (default `3`), Route 53 marks it **Unhealthy** and stops returning that DNS record!
- **Firewall Prerequisite:** Your Security Group / NACL / WAF **must allow inbound traffic** from AWS Route 53 Health Checker CIDR ranges (filterable via `ip-ranges.json` service `"ROUTE53_HEALTHCHECKS"`), otherwise probes time out and trigger false failover!

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                  THE THREE TYPES OF ROUTE 53 HEALTH CHECKS                             │
│                                                                                        │
│  [1] ENDPOINT HEALTH CHECK           [2] CALCULATED HEALTH CHECK                       │
│  15+ Global Probers ──► HTTP/S/TCP   Parent Quorum: Healthy if >= 2 of 3 children OK!  │
│  • Checks status 2xx/3xx (< 4s)      ├── Child HC 1 (Web Tier ALB)   [Healthy]         │
│  • Optional String Match (first      ├── Child HC 2 (API Tier ALB)   [Healthy]         │
│    5,120 bytes of HTML/JSON body!)   └── Child HC 3 (Worker Queue)   [Unhealthy]       │
│  • Optional Latency Measurement      Result: Parent stays HEALTHY (no false failover!) │
│                                                                                        │
│  [3] CLOUDWATCH ALARM HEALTH CHECK  (★ ONLY WAY TO MONITOR PRIVATE VPC RESOURCES! ★)  │
│  Private Subnet EC2 / RDS / Internal ALB (Not reachable from public internet!)         │
│       ──► Pushes Metrics ──► CloudWatch Alarm ──► Route 53 Health Check watches Alarm! │
│       (Alarm = ALARM ──► Route 53 Health Check flips UNHEALTHY ──► DNS Fails Over!)    │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📊 2. Comparing the 3 Health Check Types

| Health Check Type | What It Monitors | Best Production Use Case |
| :--- | :--- | :--- |
| **1. Public Endpoint Check** | Public IP or FQDN over `HTTP`, `HTTPS`, `TCP`, or **`HTTP_STR_MATCH` / `HTTPS_STR_MATCH`** (scans first 5,120 bytes for string like `"status":"ok"`). | Internet-facing ALBs, API Gateways, EC2 web servers, or on-premises public endpoints. |
| **2. Calculated Health Check** | Aggregates up to **256 child health checks** with a configurable `HealthThreshold` (e.g., *"Healthy only if ≥ 2 of 3 services are healthy"*). | Maintenance windows (suppress failover while 1 non-critical node restarts) or composite regional health validation! |
| **3. CloudWatch Alarm Check** | Monitors the state of any **CloudWatch Metric or Composite Alarm** (`OK` = Healthy, `ALARM` = Unhealthy; configurable behavior for `INSUFFICIENT_DATA`). | **Monitoring Private VPC resources** (private RDS Aurora, internal ECS services, DynamoDB error rate spikes) that public Route 53 checkers cannot reach! |

> [!TIP]
> **Using `EvaluateTargetHealth = true` on Alias Records:** If you create a Route 53 Alias pointing directly to an **ALB**, setting `EvaluateTargetHealth = true` automatically fails over if ALL targets in the ALB Target Group become unhealthy — without paying for a separate HTTP Endpoint Health Check! Combine it with an external health check for full end-to-end string-match verification.

---

## 🔄 3. Active-Passive vs. Active-Active Multi-Region Failover

| Failover Architecture | Route 53 Routing Policy | How It Works |
| :--- | :--- | :--- |
| **Active-Passive (DR)** | **Failover Routing** (`PRIMARY` + `SECONDARY`) | 100% traffic goes to `us-east-1` (`PRIMARY`). If `PRIMARY` health check fails, Route 53 immediately serves `us-west-2` (`SECONDARY`) — or a static **S3 Maintenance Page**! |
| **Active-Active (Multi-Region)** | **Latency-Based**, **Weighted**, or **Geolocation** + Health Checks on ALL records | Both `us-east-1` and `eu-west-1` serve live traffic simultaneously. If `eu-west-1` fails its health check, Route 53 automatically withdraws it and routes European users to `us-east-1`! |

### DNS Caching Trap: Route 53 Failover vs. AWS Global Accelerator
- **Route 53 DNS Failover:** Even with a low `TTL = 60` seconds, stubborn enterprise/ISP DNS resolvers and JVM clients often ignore low TTLs and cache stale IPs for **minutes** during an outage.
- **AWS Global Accelerator:** Gives your app **2 static Anycast IPv4 addresses** announced from AWS Edge locations over the AWS private fiber backbone. Health checks detect regional failure and reroute traffic **in < 30 seconds with ZERO DNS TTL caching lag!**

---

## 🛠️ 4. Foundation Setup: Terraform Active-Passive Failover + Private CloudWatch Alarm Check

```hcl
# 1. Primary Endpoint Health Check (HTTPS + JSON body string match every 10s!)
resource "aws_route53_health_check" "primary_us_east" {
  fqdn              = "us-east-alb.example.com"
  port              = 443
  type              = "HTTPS_STR_MATCH"
  resource_path     = "/health"
  search_string     = "\"database\":\"ok\""
  request_interval  = 10
  failure_threshold = 3
  tags              = { Name = "prod-primary-us-east-1" }
}

# 2. Private VPC CloudWatch Alarm Health Check (Monitors Private RDS/ECS!)
resource "aws_route53_health_check" "private_db_alarm" {
  type                            = "CLOUDWATCH_METRIC"
  cloudwatch_alarm_name           = aws_cloudwatch_metric_alarm.rds_unhealthy.alarm_name
  cloudwatch_alarm_region         = "us-east-1"
  insufficient_data_health_status = "LastKnownStatus"
}

# 3. Calculated Parent Health Check: Primary Region is Healthy ONLY if BOTH checks pass!
resource "aws_route53_health_check" "region_primary_quorum" {
  type                   = "CALCULATED"
  child_health_threshold = 2
  child_healthchecks = [
    aws_route53_health_check.primary_us_east.id,
    aws_route53_health_check.private_db_alarm.id,
  ]
}

# 4. Primary Failover Record (us-east-1)
resource "aws_route53_record" "app_primary" {
  zone_id        = aws_route53_zone.public.zone_id
  name           = "api.example.com"
  type           = "A"
  set_identifier = "us-east-1-primary"
  health_check_id = aws_route53_health_check.region_primary_quorum.id

  failover_routing_policy { type = "PRIMARY" }
  alias {
    name                   = aws_lb.us_east.dns_name
    zone_id                = aws_lb.us_east.zone_id
    evaluate_target_health = true
  }
}

# 5. Secondary Failover Record (us-west-2 DR)
resource "aws_route53_record" "app_secondary" {
  zone_id        = aws_route53_zone.public.zone_id
  name           = "api.example.com"
  type           = "A"
  set_identifier = "us-west-2-dr"

  failover_routing_policy { type = "SECONDARY" }
  alias {
    name                   = aws_lb.us_west.dns_name
    zone_id                = aws_lb.us_west.zone_id
    evaluate_target_health = true
  }
}
```

---

## 🚨 5. Route 53 Application Recovery Controller (ARC) — Zonal Shift & Routing Control

For mission-critical Tier-1 financial/e-commerce apps:
- **Zonal Shift / Zonal Autoshift:** Allows you (or AWS automatically!) to drain all ALB/NLB/EKS traffic **out of a single impaired Availability Zone in seconds** without modifying DNS records or Terraform state!
- **Routing Controls (Data-Plane Failover Switches):** Standard AWS control-plane APIs (`us-east-1`) can degrade during a major regional event. Route 53 ARC hosts failover switches across **5 geographically isolated Regional Clusters (Data Plane)** with Safety Rules (e.g., *"Never turn off ALL regions simultaneously!"*) so your SREs can flip traffic out of a degraded region reliably during even a control-plane outage.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Route53 Routing Policies Weighted Latency Failover Geolocation](./02-Route53-Routing-Policies-Weighted-Latency-Failover-Geolocation.md) | [Index](../../../README.md) | [04 - Amazon CloudFront CDN Architecture and Origins →](./04-Amazon-CloudFront-CDN-Architecture-and-Origins.md) |
