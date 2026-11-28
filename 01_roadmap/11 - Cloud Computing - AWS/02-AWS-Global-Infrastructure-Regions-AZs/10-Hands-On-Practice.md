# 10 - Hands-On Practice Lab: Multi-AZ Inspection, Immutable AZ IDs & Global Latency Benchmark Demo

> **Lab Objective:** Inspect AWS Regions, immutable AZ IDs, and Local Zones via Console and AWS CLI v2; run a multi-region latency benchmark script comparing direct regional endpoints vs. CloudFront Edge; and author a Terraform Multi-AZ discovery data block that guarantees deterministic AZ-ID placement.
> **Estimated Cost:** `$0.00` (Read-only API queries and HTTP probes only).

---

## 🏗️ Lab Workflow Architecture

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│                GLOBAL INFRASTRUCTURE & LATENCY DEMO LAB                      │
│                                                                              │
│  [Task 1] Console & CLI  ──► Audit Enabled vs Opt-In Regions & AZ IDs        │
│  [Task 2] Multi-Region   ──► Benchmark Live TLS/TTFB Latency Across 6 Regions│
│  [Task 3] Edge vs Origin ──► Inspect CloudFront PoP (x-amz-cf-pop Header)    │
│  [Task 4] Terraform HCL  ──► Pin Subnets Deterministically via AZ IDs        │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 🧪 Task 1: Inspect Regions, Immutable AZ IDs & Local Zones (Console + CLI)

### Via AWS Management Console
1. Sign in to the AWS Console → click your **Account Name** (top-right) → **Account** → scroll to **AWS Regions**.
2. Observe which regions show **Enabled by default** (e.g., `us-east-1`, `eu-west-1`, `ap-south-1`) vs **Disabled** opt-in regions launched after 2019 (e.g., `ap-south-2`, `me-central-1`, `il-central-1`).
3. Search **EC2** → left menu **EC2 Dashboard** → click **Zones** (under Account attributes) to inspect your account's Availability Zones and Local Zones.

### Via AWS CLI v2
```bash
# 1. List ALL AWS Regions and their opt-in status
aws ec2 describe-regions \
  --all-regions \
  --query "Regions[].{Region:RegionName, Status:OptInStatus, Endpoint:Endpoint}" \
  --output table

# 2. Inspect AZ Names vs. Immutable Physical AZ IDs in us-east-1
aws ec2 describe-availability-zones \
  --region us-east-1 \
  --query "AvailabilityZones[].{AZ_Name:ZoneName, Immutable_AZ_ID:ZoneId, State:State, Type:ZoneType}" \
  --output table

# 3. Discover available AWS Local Zones attached to us-east-1
aws ec2 describe-availability-zones \
  --region us-east-1 \
  --all-availability-zones \
  --filters "Name=zone-type,Values=local-zone" \
  --query "AvailabilityZones[].[ZoneName,ZoneId,GroupName,OptInStatus]" \
  --output table
```

> **Key Takeaway:** Notice how `us-east-1a` in your account may map to `use1-az4` or `use1-az6`—not necessarily `use1-az1`!

---

## 🧪 Task 2: Live Multi-Region Latency Benchmark Script

Measure TCP connect time and Time-to-First-Byte (TTFB) from your current physical location to 6 global AWS Regions so you can quantitatively pick the optimal Region for your users:

```bash
#!/usr/bin/env bash
# Save as benchmark-aws-regions.sh and run: bash benchmark-aws-regions.sh

REGIONS=(
  "us-east-1"      # N. Virginia
  "us-west-2"      # Oregon
  "eu-central-1"   # Frankfurt
  "eu-west-1"      # Ireland
  "ap-south-1"     # Mumbai
  "ap-northeast-1" # Tokyo
)

printf "%-16s | %-10s | %-10s | %-10s\n" "AWS Region" "DNS (s)" "TCP (s)" "Total (s)"
printf "%-16s-+-%-10s-+-%-10s-+-%-10s\n" "----------------" "----------" "----------" "----------"

for region in "${REGIONS[@]}"; do
  url="https://dynamodb.${region}.amazonaws.com/ping"
  metrics=$(curl -o /dev/null -s -w "%{time_namelookup} %{time_connect} %{time_total}" --max-time 5 "$url")
  read -r dns tcp total <<< "$metrics"
  printf "%-16s | %-10s | %-10s | %-10s\n" "$region" "$dns" "$tcp" "$total"
done
```

### Windows PowerShell Equivalent
```powershell
$regions = @("us-east-1","us-west-2","eu-central-1","eu-west-1","ap-south-1","ap-northeast-1")
foreach ($r in $regions) {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    try { Invoke-WebRequest -Uri "https://dynamodb.$r.amazonaws.com/ping" -UseBasicParsing -TimeoutSec 5 | Out-Null } catch {}
    $sw.Stop()
    "{0,-16} | {1,6} ms" -f $r, $sw.ElapsedMilliseconds
}
```

---

## 🧪 Task 3: Inspect Your Nearest CloudFront Edge Location (PoP)

Query an AWS CloudFront-backed endpoint and inspect the `x-amz-cf-pop` response header (which displays the 3-letter IATA airport code of the nearest AWS Edge Location serving you!):

```bash
# Inspect Edge PoP code (e.g., BOM52-P1 = Mumbai, IAD89-C2 = Ashburn/Virginia, FRA56-P2 = Frankfurt)
curl -sI https://aws.amazon.com | grep -iE "x-amz-cf-pop|x-cache|via"

# Measure detailed timing breakdown to nearest Edge Location
curl -w "DNS: %{time_namelookup}s | TCP: %{time_connect}s | TLS: %{time_appconnect}s | TTFB: %{time_starttransfer}s | Total: %{time_total}s\n" \
  -o /dev/null -s https://aws.amazon.com
```

---

## 🧪 Task 4: Deterministic Multi-AZ Placement in Terraform (Using AZ IDs)

When building Multi-Account shared architectures, never hardcode `us-east-1a`. Query available AZs dynamically or pin explicitly by `availability_zone_id`:

```hcl
# Discover all available standard AZs in the current region dynamically
data "aws_availability_zones" "available" {
  state = "available"
  filter {
    name   = "zone-type"
    values = ["availability-zone"]
  }
}

output "account_az_mapping" {
  description = "Maps Account-specific AZ Names to Globally Consistent Immutable AZ IDs"
  value       = zipmap(data.aws_availability_zones.available.names, data.aws_availability_zones.available.zone_ids)
}

# Example: Pinning a shared subnet to an exact physical facility across AWS Accounts
resource "aws_subnet" "deterministic_app_az1" {
  vpc_id               = aws_vpc.main.id
  cidr_block           = "10.10.1.0/24"
  availability_zone_id = "use1-az1" # Guaranteed same physical datacenter in every AWS Account!

  tags = {
    Name = "app-private-use1-az1"
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
