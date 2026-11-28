# 02 - Internet Gateways (IGW), NAT Gateways & Egress-Only Gateways

> **Focus:** Internet Gateway architecture, Public vs. Private NAT Gateways, Elastic IPv4 billing, Multi-AZ NAT resiliency, NAT Gateway vs. NAT Instances, IPv6 Egress-Only IGWs, and Console + CLI + Terraform provisioning.

---

## 🚪 1. Internet Gateway (IGW) vs. NAT Gateway vs. Egress-Only IGW

```text
┌───────────────────────────────────────┐       ┌───────────────────────────────────────┐
│        Internet Gateway (IGW)         │       │        NAT Gateway (IPv4)             │
│                                       │       │                                       │
│  • Regional, horizontally scaled,     │       │  • Zonal (deployed in 1 PUBLIC subnet)│
│    AWS-managed, highly available      │       │  • Public NAT requires Elastic IP     │
│  • Performs 1:1 NAT for Public IPs    │       │  • Translates private IP → EIP        │
│  • Bidirectional: Inbound & Outbound  │       │  • ONE-WAY: Outbound initiated ONLY   │
│  • Zero bandwidth bottleneck ($0/hr)  │       │  • Scales 5 Gbps → 100 Gbps auto      │
│  • Limit: 1 IGW attached per VPC      │       │  • Billed ~$0.045/hr + $0.045/GB      │
└───────────────────────────────────────┘       └───────────────────────────────────────┘
```

### Complete Gateway Comparison Matrix

| Feature | Internet Gateway (IGW) | Public NAT Gateway | Private NAT Gateway | Egress-Only IGW (`eigw`) |
| :--- | :--- | :--- | :--- | :--- |
| **Protocol** | IPv4 & IPv6 | IPv4 only | IPv4 only | **IPv6 ONLY** |
| **Direction** | Inbound + Outbound | Outbound initiated only | Outbound to overlapping VPC / On-Prem | Outbound initiated only |
| **Availability Scope** | **Region-wide (Multi-AZ)** | **Single AZ** (deploy 1/AZ for HA!) | **Single AZ** | **Region-wide (Multi-AZ)** |
| **Elastic IP Required?** | No (EC2 needs Public IP/EIP) | **Yes (1 EIP minimum)** | No (uses private subnet IP) | No (IPv6 addresses are globally unique) |
| **Hourly + Data Cost** | **`$0.00`** (standard egress only) | **`~$0.045/hr` + `$0.045/GB`** | **`~$0.045/hr` + `$0.045/GB`** | **`$0.00`** (standard egress only) |
| **Security Groups?** | Not applicable | Not supported (use NACL) | Not supported (use NACL) | Not applicable |

> **Why Does AWS Have an Egress-Only IGW for IPv6?**
> Unlike RFC 1918 private IPv4 ranges (`10.0.0.0/8`), **every IPv6 address in AWS is globally routable**. If you attach a regular IGW route (`::/0 → igw`) to a private subnet, anyone on the internet could initiate inbound connections to your IPv6 instances. An **Egress-Only Internet Gateway (`::/0 → eigw`)** acts as a stateful IPv6 one-way valve: instances can reach the IPv6 internet outbound, while unsolicited inbound internet connections are silently dropped—at **$0 cost**!

---

## 🛡️ 2. High Availability Multi-AZ NAT Gateway Architecture

Because a NAT Gateway lives inside a **single Availability Zone**, putting only ONE NAT Gateway in `us-east-1a` creates two severe production flaws:
1. **Single Point of Failure:** If AZ `us-east-1a` suffers an outage, private workloads in `us-east-1b` and `us-east-1c` immediately lose outbound internet access (cannot call Stripe APIs, download patches, or pull Docker images).
2. **Hidden Cross-AZ Transfer Charges:** Every GB routed from Private Subnet B to NAT Gateway A incurs **`$0.01/GB` in + `$0.01/GB` out (`$0.02/GB`)** cross-AZ data transfer fees on top of NAT Gateway processing fees!

```text
┌───────────────────────────────── VPC (10.0.0.0/16) ─────────────────────────────────┐
│                                                                                     │
│  ┌─────────── AZ: us-east-1a ───────────┐  ┌─────────── AZ: us-east-1b ───────────┐ │
│  │ Public Subnet A (10.0.1.0/24)        │  │ Public Subnet B (10.0.2.0/24)        │ │
│  │  Route: 0.0.0.0/0 ──► IGW            │  │  Route: 0.0.0.0/0 ──► IGW            │ │
│  │  [ NAT Gateway A (EIP-1) ]           │  │  [ NAT Gateway B (EIP-2) ]           │ │
│  └──────────────────▲───────────────────┘  └──────────────────▲───────────────────┘ │
│                     │ 0.0.0.0/0 ──► nat-a                     │ 0.0.0.0/0 ──► nat-b │
│  ┌──────────────────┴───────────────────┐  ┌──────────────────┴───────────────────┐ │
│  │ Private Subnet A (10.0.11.0/24)      │  │ Private Subnet B (10.0.12.0/24)      │ │
│  │  (App Servers / EKS Nodes / Lambda)  │  │  (App Servers / EKS Nodes / Lambda)  │ │
│  └──────────────────────────────────────┘  └──────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

### NAT Gateway vs. Legacy NAT Instance (EC2)
- **NAT Gateway (Production Standard):** Fully managed, zero OS patching, auto-scales from 5 Gbps up to 100 Gbps, supports 55,000 simultaneous connections per destination per EIP (up to 8 EIPs = 440k connections).
- **Self-Managed NAT Instance (e.g., `fck-nat` on `t4g.nano`):** Used strictly in low-cost dev/sandbox labs (`~$3/mo` vs `$32+/mo` for a NAT Gateway). **Mandatory Configuration Trap:** You MUST **disable `Source/Destination Check`** on the NAT Instance's ENI, otherwise AWS drops forwarded packets whose source/destination IP doesn't match the EC2 instance itself!

> **IPv4 Pricing Update (Effective Feb 2024):** AWS charges **`$0.005/hour` (~`$3.60/month`)** for **every** public IPv4 address (attached OR unattached Elastic IPs, public EC2 IPs, ALB nodes, NAT Gateway EIPs). Eliminate unneeded public IPs on backend EC2s and keep workloads private behind ALBs & SSM Session Manager!

---

## 💻 3. Provisioning IGW & NAT Gateway (Console, CLI v2 & Terraform)

### AWS Management Console Steps
1. **Internet Gateway:** Open **VPC** → **Internet gateways** → **Create internet gateway** → Name `prod-igw` → **Actions → Attach to VPC** → select your VPC.
2. **Public Route Table:** Go to **Route tables** → select your Public Route Table → **Routes → Edit routes** → add `0.0.0.0/0` → Target: `Internet Gateway (prod-igw)`.
3. **NAT Gateway:** Go to **VPC** → **NAT gateways** → **Create NAT gateway**:
   - **Subnet:** Select your **Public Subnet** (critical! Never place a Public NAT Gateway in a private subnet!).
   - **Connectivity type:** `Public`
   - **Elastic IP allocation ID:** Click **Allocate Elastic IP** → **Create NAT gateway**.
4. **Private Route Table:** Edit your Private Subnet's Route Table → add `0.0.0.0/0` → Target: `NAT Gateway (nat-xxxx)`.

### AWS CLI v2 Commands
```bash
# 1. Create and attach an Internet Gateway
IGW_ID=$(aws ec2 create-internet-gateway --query 'InternetGateway.InternetGatewayId' --output text)
aws ec2 attach-internet-gateway --vpc-id "$VPC_ID" --internet-gateway-id "$IGW_ID"

# 2. Allocate an Elastic IP and deploy a Public NAT Gateway inside Public Subnet A
EIP_ALLOC=$(aws ec2 allocate-address --domain vpc --query 'AllocationId' --output text)
NAT_ID=$(aws ec2 create-nat-gateway \
  --subnet-id "$PUBLIC_SUBNET_A" \
  --allocation-id "$EIP_ALLOC" \
  --connectivity-type public \
  --query 'NatGateway.NatGatewayId' --output text)

# Wait for NAT Gateway to become available (takes ~1-2 minutes)
aws ec2 wait nat-gateway-available --nat-gateway-ids "$NAT_ID"

# 3. Route Private Subnet A outbound traffic through NAT Gateway
aws ec2 create-route \
  --route-table-id "$PRIVATE_RT_A" \
  --destination-cidr-block 0.0.0.0/0 \
  --nat-gateway-id "$NAT_ID"
```

### Terraform HCL
```hcl
resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "prod-igw" }
}

resource "aws_eip" "nat_az1" {
  domain = "vpc"
  tags   = { Name = "prod-nat-eip-az1" }
}

resource "aws_nat_gateway" "az1" {
  allocation_id = aws_eip.nat_az1.id
  subnet_id     = aws_subnet.public_az1.id
  tags          = { Name = "prod-nat-az1" }
  depends_on    = [aws_internet_gateway.main]
}

resource "aws_egress_only_internet_gateway" "ipv6_egress" {
  vpc_id = aws_vpc.main.id
  tags   = { Name = "prod-ipv6-eigw" }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - VPC Architecture CIDR Blocks and Subnetting](./01-VPC-Architecture-CIDR-Blocks-and-Subnetting.md) | [Index](../../../README.md) | [03 - Route Tables Security Groups and Network ACLs NACLs →](./03-Route-Tables-Security-Groups-and-Network-ACLs-NACLs.md) |
