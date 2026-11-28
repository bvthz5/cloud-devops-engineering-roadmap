# 05 - VPC Endpoints, AWS PrivateLink & VPC Flow Logs

> **Focus:** Private AWS service connectivity without NAT Gateways or public internet exposure: Gateway Endpoints (S3 & DynamoDB) vs. Interface Endpoints (AWS PrivateLink), Endpoint Policies, Private SaaS Endpoint Services, and VPC Flow Logs architecture & analysis.

---

## 🔌 1. Why VPC Endpoints Matter (Security + Massive Cost Savings)

By default, an EC2 instance inside a private subnet calling S3, DynamoDB, SQS, ECR, or Secrets Manager sends traffic out through a **NAT Gateway** (`$0.045/GB`) onto AWS's public regional endpoint. **VPC Endpoints** keep 100% of that traffic **strictly inside the private AWS network backbone**—eliminating internet exposure and slashing NAT Gateway bills by 60–95%.

```text
┌────────────────────────────────── VPC (10.0.0.0/16) ──────────────────────────────────┐
│                                                                                       │
│   ┌─────────────────────────┐                                                         │
│   │ Private Subnet EC2 / EKS│                                                         │
│   └───────┬───────────┬─────┘                                                         │
│           │           │                                                               │
│  1. Route Table       │ 2. Private DNS resolves ssm.us-east-1.amazonaws.com           │
│     Prefix List       │    directly to Private ENI IP (10.0.11.45)!                   │
│     pl-xxxx → vpce    ▼                                                               │
│           │   ┌──────────────────────────┐    AWS PrivateLink    ┌─────────────────┐  │
│           │   │ Interface Endpoint (ENI) ├──────────────────────►│ Secrets Manager │  │
│           │   │ Protected by Sec. Group  │    (Private Backbone) │ ECR / SQS / SSM │  │
│           │   └──────────────────────────┘                       └─────────────────┘  │
│           ▼                                                                           │
│   ┌──────────────────────────┐                Private Backbone   ┌─────────────────┐  │
│   │ Gateway Endpoint (FREE!) ├──────────────────────────────────►│ Amazon S3 &     │  │
│   │ Route Table Target Only  │                                   │ DynamoDB ONLY   │  │
│   └──────────────────────────┘                                   └─────────────────┘  │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

---

## ⚖️ 2. Gateway Endpoints vs. Interface Endpoints (AWS PrivateLink)

| Feature | Gateway VPC Endpoint | Interface VPC Endpoint (AWS PrivateLink) |
| :--- | :--- | :--- |
| **Supported Services** | **ONLY 2 Services:** Amazon **S3** & Amazon **DynamoDB** | **150+ AWS Services** (ECR, Secrets Manager, SSM, SQS, SNS, KMS, CloudWatch, STS, AND **S3**) + **Custom SaaS Services** |
| **Underlying Mechanism** | **Route Table entry** using AWS-managed Prefix List (`pl-63a5400a → vpce-xxxx`) | **Elastic Network Interface (ENI)** with a Private IP created inside each chosen subnet |
| **Pricing** | **`$0.00` (100% FREE!)** — zero hourly or per-GB fees | **`~$0.01/hr per AZ`** (`~$7.30/mo/AZ`) + **`$0.01/GB`** processed |
| **Security Controls** | VPC Endpoint Policy (JSON) only — **NO Security Group** | **Security Group** (port 443) + VPC Endpoint Policy (JSON) |
| **DNS Behavior** | Uses public regional DNS transparently; route table hijacks traffic privately | **Private DNS** (`EnablePrivateDnsName`) transparently resolves `*.us-east-1.amazonaws.com` to the local ENI Private IP! |
| **Reachable from On-Premises (VPN / DX) or Peered VPC?** | **NO!** Gateway Endpoints are strictly local to the VPC where they reside. | **YES!** On-premises servers over Direct Connect/VPN can connect directly to the Interface Endpoint ENI private IP (which is why **S3 Interface Endpoints** exist!). |

> **Exam Favorite Trap:** *"An on-premises datacenter connected via AWS Direct Connect needs private access to Amazon S3 without traversing the public internet."*
> - Can they use an **S3 Gateway Endpoint**? **NO!** Gateway Endpoints cannot be extended over VPN, Direct Connect, or VPC Peering.
> - **Correct Answer:** Deploy an **S3 Interface Endpoint (AWS PrivateLink)** inside a shared services VPC (or use a Direct Connect Public VIF).

### Exposing Your Own Private Microservice via AWS PrivateLink
You can publish your own internal SaaS/API service to hundreds of consumer VPCs **even when CIDR blocks overlap (`10.0.0.0/16` ↔ `10.0.0.0/16`)**:
1. **Provider VPC:** Place your application behind an **Internal Network Load Balancer (NLB)** → create a **VPC Endpoint Service** pointing to that NLB → whitelist Consumer AWS Account IDs.
2. **Consumer VPC:** Create an **Interface VPC Endpoint** referencing the Provider's Service Name (`com.amazonaws.vpce.us-east-1.vpce-svc-xxxx`) → receives a local private ENI IP with one-way consumer-to-provider connectivity!

### Endpoint Policies (Preventing Data Exfiltration)
A VPC Endpoint Policy restricts **which buckets or accounts** can be accessed through that endpoint—stopping a compromised EC2 instance from exfiltrating data to an attacker's personal S3 bucket:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowOnlyCompanyOrgBuckets",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:*",
      "Resource": "*",
      "Condition": {
        "StringEquals": {
          "aws:ResourceOrgID": "o-a1b2c3d4e5"
        }
      }
    }
  ]
}
```

---

## 📜 3. VPC Flow Logs: Network Forensics & Traffic Auditing

**VPC Flow Logs** capture metadata (headers only—**NOT packet payloads**) about IP traffic entering and leaving network interfaces in your VPC.

### Capture Scope & Delivery Destinations
- **Levels:** Can be attached at the **VPC level**, **Subnet level**, or individual **ENI level**.
- **Filters:** `ACCEPT` only, `REJECT` only (great for intrusion/firewall debugging), or `ALL`.
- **Destinations:**
  1. **Amazon CloudWatch Logs** (real-time Log Insights queries, metric filters & alarms).
  2. **Amazon S3** (cheapest long-term archive; store in **Apache Parquet** + Hive-compatible partitioning for fast Amazon Athena SQL queries!).
  3. **Amazon Data Firehose** (streaming directly to Splunk, Datadog, or OpenSearch).

### Anatomy of a Default VPC Flow Log Record (v2 Format)
```text
2 123456789012 eni-0a1b2c3d4e5f67890 10.0.1.25 198.51.100.42 49152 443 6 15 4200 1732700000 1732700060 ACCEPT OK
│       │                │               │          │          │    │  │  │   │       │          │        │    │
ver  account          eni-id          srcaddr    dstaddr   srcport dst proto pkts bytes  start      end   action status
```
- **Protocol Numbers:** `6` = TCP, `17` = UDP, `1` = ICMP.
- **Log Status:** `OK` (normal), `NODATA` (no traffic during window), `SKIPDATA` (capacity drop).

### Traffic Types VPC Flow Logs DO NOT Capture (Classic Exam Traps!)
1. Traffic to/from the **Amazon DNS Server** (`VPC_CIDR + 2`, e.g., `10.0.0.2` or `169.254.169.253`) — use **Route 53 Resolver Query Logs** instead.
2. Traffic to/from **EC2 Instance Metadata (`169.254.169.254`)** and **Amazon Time Sync Service (`169.254.169.123`)**.
3. **DHCP** traffic, **ARP** traffic, and **Windows License Activation** traffic.
4. Traffic mirrored by **VPC Traffic Mirroring** (use Traffic Mirroring when you need full L3–L7 packet payloads for IDS/IPS deep packet inspection!).

---

## 💻 4. Setup via Console, AWS CLI v2 & Terraform

### AWS Console Walkthrough
- **S3 Gateway Endpoint:** **VPC** → **Endpoints** → **Create endpoint** → Service: `com.amazonaws.<region>.s3` (Type: **Gateway**) → select VPC → check your **Private Route Tables** → **Create endpoint**.
- **VPC Flow Logs:** **VPC** → **Your VPCs** → select VPC → **Flow logs** tab → **Create flow log** → Filter: `All` → Destination: **Send to an Amazon S3 bucket** → Format: **Parquet** → **Create flow log**.

### AWS CLI v2 Commands
```bash
# 1. Create a FREE S3 Gateway Endpoint attached to Private Route Tables
aws ec2 create-vpc-endpoint \
  --vpc-id "$VPC_ID" \
  --vpc-endpoint-type Gateway \
  --service-name com.amazonaws.us-east-1.s3 \
  --route-table-ids "$PRIVATE_RT_A" "$PRIVATE_RT_B"

# 2. Create an Interface Endpoint for AWS Systems Manager (PrivateLink + Private DNS)
aws ec2 create-vpc-endpoint \
  --vpc-id "$VPC_ID" \
  --vpc-endpoint-type Interface \
  --service-name com.amazonaws.us-east-1.ssm \
  --subnet-ids "$PRIVATE_SUBNET_A" "$PRIVATE_SUBNET_B" \
  --security-group-ids "$VPCE_SG_ID" \
  --private-dns-enabled

# 3. Enable VPC Flow Logs exporting Parquet to S3
aws ec2 create-flow-logs \
  --resource-type VPC \
  --resource-ids "$VPC_ID" \
  --traffic-type ALL \
  --log-destination-type s3 \
  --log-destination "arn:aws:s3:::acme-vpc-flow-logs-bucket/vpc-prod/" \
  --destination-options FileFormat=parquet,HiveCompatiblePartitions=true,PerHourPartition=true
```

### Terraform HCL
```hcl
resource "aws_vpc_endpoint" "s3_gateway" {
  vpc_id            = aws_vpc.main.id
  service_name      = "com.amazonaws.${var.region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = [aws_route_table.private_az1.id, aws_route_table.private_az2.id]
  tags              = { Name = "s3-gateway-endpoint" }
}

resource "aws_vpc_endpoint" "secretsmanager" {
  vpc_id              = aws_vpc.main.id
  service_name        = "com.amazonaws.${var.region}.secretsmanager"
  vpc_endpoint_type   = "Interface"
  subnet_ids          = [aws_subnet.private_az1.id, aws_subnet.private_az2.id]
  security_group_ids  = [aws_security_group.vpce_https.id]
  private_dns_enabled = true
  tags                = { Name = "secretsmanager-interface-vpce" }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - VPC Peering and AWS Transit Gateway](./04-VPC-Peering-and-AWS-Transit-Gateway.md) | [Index](../../../README.md) | [06 - Hybrid Connectivity VPN and AWS Direct Connect →](./06-Hybrid-Connectivity-VPN-and-AWS-Direct-Connect.md) |
