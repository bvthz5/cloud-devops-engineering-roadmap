# 10 - Hands-On Practice Lab: Multi-Tier Public/Private VPC + NAT Gateway + Bastion Demo Project

> **Lab Objective:** Architect and deploy a complete **Production-Grade 2-AZ Multi-Tier VPC** (`10.20.0.0/16`) featuring Public Subnets, Private App Subnets, Internet Gateway, NAT Gateway, **FREE S3 Gateway Endpoint**, Bastion Host in Public Subnet, Private EC2 Instance (zero public IP!), and strict chained Security Groups—using **AWS Console**, **AWS CLI v2**, and **Terraform HCL**, followed by live connectivity testing and full cost cleanup!
> **Estimated Cost:** `~$0.05` total if cleaned up immediately after completing the 30-minute lab (NAT Gateway bills `~$0.045/hr` + Elastic IP `~$0.005/hr`—**ALWAYS run Part 5 Cleanup!**).

---

## 🏗️ Demo Project Topology

```text
┌────────────────────────────── VPC: 10.20.0.0/16 (us-east-1) ──────────────────────────────┐
│                                                                                           │
│  [Internet Gateway: lab-igw]                                                              │
│         ▲                                                                                 │
│         │ Route: 0.0.0.0/0 ──► lab-igw                                                    │
│  ┌──────┴────────────── AZ: us-east-1a ───────────────┐  ┌─────── AZ: us-east-1b ───────┐ │
│  │ Public Subnet A (10.20.1.0/24)                     │  │ Public Subnet B (10.20.2.0/24)│ │
│  │  • [Bastion EC2] (SG: SSH 22 from MY_IP only)      │  │  • Ready for Multi-AZ ALB    │ │
│  │  • [NAT Gateway] (EIP attached)                    │  └──────────────────────────────┘ │
│  └───────────────┬─────────────────▲──────────────────┘                                   │
│      SSH (22)    │                 │ Route: 0.0.0.0/0 ──► nat-gw                          │
│      from        │                 │        S3 Prefix ──► vpce-s3 (FREE!)                 │
│      Bastion-SG  ▼                 │                                                      │
│  ┌───────────────┴─────────────────┴──────────────────┐  ┌──────────────────────────────┐ │
│  │ Private Subnet A (10.20.11.0/24)                   │  │ Private Subnet B             │ │
│  │  • [Private App EC2] (NO Public IP!)               │  │ (10.20.12.0/24)              │ │
│  │    SG: Allow SSH 22 ONLY from Bastion-SG           │  └──────────────────────────────┘ │
│  └────────────────────────────────────────────────────┘                                   │
└───────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🖥️ Part 1: Fast Visual Build in AWS Management Console (VPC Wizard)

AWS's modern **VPC and more** wizard visualizes your entire subnet, route table, NAT, and endpoint topology in real time:
1. Open **VPC** → **Your VPCs** → **Create VPC**.
2. Select **VPC and more**:
   - **Name tag auto-generation:** `lab-prod`
   - **IPv4 CIDR block:** `10.20.0.0/16`
   - **Number of Availability Zones (AZs):** `2`
   - **Number of public subnets:** `2` (`10.20.1.0/24`, `10.20.2.0/24`)
   - **Number of private subnets:** `2` (`10.20.11.0/24`, `10.20.12.0/24`)
   - **NAT gateways:** `In 1 AZ` *(use `1 per AZ` in production; `1 AZ` saves cost in this lab)*
   - **VPC endpoints:** Select **S3 Gateway** (FREE!)
   - **DNS options:** Keep **Enable DNS hostnames** & **Enable DNS resolution** checked!
3. Review the visual preview diagram on the right → click **Create VPC** (~2 minutes).

---

## ⌨️ Part 2: Complete Build From Scratch via AWS CLI v2

Build every single networking primitive explicitly to master how VPC wiring works under the hood:

```bash
export AWS_DEFAULT_REGION="us-east-1"

# 1. Create VPC & enable DNS hostnames
VPC_ID=$(aws ec2 create-vpc --cidr-block 10.20.0.0/16 \
  --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=lab-vpc}]' \
  --query 'Vpc.VpcId' --output text)
aws ec2 modify-vpc-attribute --vpc-id "$VPC_ID" --enable-dns-support '{"Value":true}'
aws ec2 modify-vpc-attribute --vpc-id "$VPC_ID" --enable-dns-hostnames '{"Value":true}'

# 2. Create Public & Private Subnets across 2 AZs
PUB_A=$(aws ec2 create-subnet --vpc-id "$VPC_ID" --cidr-block 10.20.1.0/24 --availability-zone us-east-1a \
  --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=lab-public-a}]' --query 'Subnet.SubnetId' --output text)
PUB_B=$(aws ec2 create-subnet --vpc-id "$VPC_ID" --cidr-block 10.20.2.0/24 --availability-zone us-east-1b \
  --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=lab-public-b}]' --query 'Subnet.SubnetId' --output text)
PRIV_A=$(aws ec2 create-subnet --vpc-id "$VPC_ID" --cidr-block 10.20.11.0/24 --availability-zone us-east-1a \
  --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=lab-private-a}]' --query 'Subnet.SubnetId' --output text)
PRIV_B=$(aws ec2 create-subnet --vpc-id "$VPC_ID" --cidr-block 10.20.12.0/24 --availability-zone us-east-1b \
  --tag-specifications 'ResourceType=subnet,Tags=[{Key=Name,Value=lab-private-b}]' --query 'Subnet.SubnetId' --output text)

# Auto-assign Public IPs on Public Subnets
aws ec2 modify-subnet-attribute --subnet-id "$PUB_A" --map-public-ip-on-launch

# 3. Create & Attach Internet Gateway
IGW_ID=$(aws ec2 create-internet-gateway --query 'InternetGateway.InternetGatewayId' --output text)
aws ec2 attach-internet-gateway --vpc-id "$VPC_ID" --internet-gateway-id "$IGW_ID"

# 4. Create Public Route Table (0.0.0.0/0 -> IGW) & Associate Public Subnets
PUB_RT=$(aws ec2 create-route-table --vpc-id "$VPC_ID" --query 'RouteTable.RouteTableId' --output text)
aws ec2 create-route --route-table-id "$PUB_RT" --destination-cidr-block 0.0.0.0/0 --gateway-id "$IGW_ID"
aws ec2 associate-route-table --subnet-id "$PUB_A" --route-table-id "$PUB_RT"
aws ec2 associate-route-table --subnet-id "$PUB_B" --route-table-id "$PUB_RT"

# 5. Allocate Elastic IP & Deploy NAT Gateway in Public Subnet A
EIP_ID=$(aws ec2 allocate-address --domain vpc --query 'AllocationId' --output text)
NAT_ID=$(aws ec2 create-nat-gateway --subnet-id "$PUB_A" --allocation-id "$EIP_ID" \
  --query 'NatGateway.NatGatewayId' --output text)
echo "Waiting for NAT Gateway $NAT_ID to become available..."
aws ec2 wait nat-gateway-available --nat-gateway-ids "$NAT_ID"

# 6. Create Private Route Table (0.0.0.0/0 -> NAT Gateway) & Attach FREE S3 Gateway Endpoint
PRIV_RT=$(aws ec2 create-route-table --vpc-id "$VPC_ID" --query 'RouteTable.RouteTableId' --output text)
aws ec2 create-route --route-table-id "$PRIV_RT" --destination-cidr-block 0.0.0.0/0 --nat-gateway-id "$NAT_ID"
aws ec2 associate-route-table --subnet-id "$PRIV_A" --route-table-id "$PRIV_RT"
aws ec2 associate-route-table --subnet-id "$PRIV_B" --route-table-id "$PRIV_RT"

VPCE_S3=$(aws ec2 create-vpc-endpoint --vpc-id "$VPC_ID" --vpc-endpoint-type Gateway \
  --service-name com.amazonaws.us-east-1.s3 --route-table-ids "$PRIV_RT" \
  --query 'VpcEndpoint.VpcEndpointId' --output text)

# 7. Create Chained Security Groups (Bastion SG -> Private App SG)
MY_IP="$(curl -s https://checkip.amazonaws.com)/32"
BASTION_SG=$(aws ec2 create-security-group --group-name lab-bastion-sg --description "SSH from my IP only" --vpc-id "$VPC_ID" --query 'GroupId' --output text)
aws ec2 authorize-security-group-ingress --group-id "$BASTION_SG" --protocol tcp --port 22 --cidr "$MY_IP"

PRIVATE_SG=$(aws ec2 create-security-group --group-name lab-private-sg --description "SSH from Bastion SG ONLY" --vpc-id "$VPC_ID" --query 'GroupId' --output text)
aws ec2 authorize-security-group-ingress --group-id "$PRIVATE_SG" --protocol tcp --port 22 --source-group "$BASTION_SG"

echo "VPC Setup Complete! VPC=$VPC_ID NAT=$NAT_ID VPCE=$VPCE_S3"
```

---

## 🧪 Part 3: Launch Bastion + Private EC2 & Verify Private Egress Live

```bash
# Create key pair & fetch latest Amazon Linux 2023 AMI dynamically via SSM Parameter Store!
aws ec2 create-key-pair --key-name lab-vpc-key --query 'KeyMaterial' --output text > lab-vpc-key.pem
chmod 400 lab-vpc-key.pem

AL2023_AMI=$(aws ssm get-parameter \
  --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 \
  --query 'Parameter.Value' --output text)

# Launch Bastion in Public Subnet A
BASTION_ID=$(aws ec2 run-instances --image-id "$AL2023_AMI" --instance-type t3.micro \
  --key-name lab-vpc-key --subnet-id "$PUB_A" --security-group-ids "$BASTION_SG" \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=lab-bastion}]' \
  --query 'Instances[0].InstanceId' --output text)

# Launch Private App Server in Private Subnet A (ZERO Public IP!)
PRIVATE_ID=$(aws ec2 run-instances --image-id "$AL2023_AMI" --instance-type t3.micro \
  --key-name lab-vpc-key --subnet-id "$PRIV_A" --security-group-ids "$PRIVATE_SG" \
  --no-associate-public-ip-address \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=lab-private-app}]' \
  --query 'Instances[0].InstanceId' --output text)

aws ec2 wait instance-running --instance-ids "$BASTION_ID" "$PRIVATE_ID"

BASTION_PUB_IP=$(aws ec2 describe-instances --instance-ids "$BASTION_ID" --query 'Reservations[0].Instances[0].PublicIpAddress' --output text)
PRIVATE_IP=$(aws ec2 describe-instances --instance-ids "$PRIVATE_ID" --query 'Reservations[0].Instances[0].PrivateIpAddress' --output text)

echo "Jump into Private EC2 via SSH ProxyJump (never copy private keys onto the Bastion!):"
echo "ssh -i lab-vpc-key.pem -J ec2-user@${BASTION_PUB_IP} ec2-user@${PRIVATE_IP}"
```

### Verification Inside Private EC2
Once logged into `lab-private-app` via SSH ProxyJump (`ssh -J`):
```bash
# 1. Verify outbound internet works through NAT Gateway (shows your NAT Gateway Elastic IP!)
curl -s https://checkip.amazonaws.com

# 2. Verify private routing table & DNS resolution
ip route
nslookup s3.us-east-1.amazonaws.com
```
> **Production Security Upgrade:** In real enterprises, replace SSH Bastion hosts completely with **AWS Systems Manager (SSM) Session Manager**—zero open port 22, zero key pairs, zero public IP on Bastion, and full CloudTrail session auditing!

---

## 🏗️ Part 4: Production Terraform HCL Blueprint (`vpc.tf`)

```hcl
resource "aws_vpc" "lab" {
  cidr_block           = "10.20.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
  tags                 = { Name = "lab-vpc-tf" }
}

resource "aws_subnet" "public_a" {
  vpc_id                  = aws_vpc.lab.id
  cidr_block              = "10.20.1.0/24"
  availability_zone       = "us-east-1a"
  map_public_ip_on_launch = true
  tags                    = { Name = "lab-public-a" }
}

resource "aws_subnet" "private_a" {
  vpc_id            = aws_vpc.lab.id
  cidr_block        = "10.20.11.0/24"
  availability_zone = "us-east-1a"
  tags              = { Name = "lab-private-a" }
}

resource "aws_internet_gateway" "lab" {
  vpc_id = aws_vpc.lab.id
}

resource "aws_eip" "nat" {
  domain = "vpc"
}

resource "aws_nat_gateway" "lab" {
  allocation_id = aws_eip.nat.id
  subnet_id     = aws_subnet.public_a.id
  depends_on    = [aws_internet_gateway.lab]
}

resource "aws_vpc_endpoint" "s3" {
  vpc_id            = aws_vpc.lab.id
  service_name      = "com.amazonaws.us-east-1.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = [aws_route_table.private.id]
}
```

---

## 🧹 Part 5: Mandatory Cost Cleanup (Delete NAT Gateway & Release EIP!)

```bash
# 1. Terminate EC2 instances & wait until terminated
aws ec2 terminate-instances --instance-ids "$BASTION_ID" "$PRIVATE_ID"
aws ec2 wait instance-terminated --instance-ids "$BASTION_ID" "$PRIVATE_ID"

# 2. Delete NAT Gateway (WAIT until deleted before releasing EIP!)
aws ec2 delete-nat-gateway --nat-gateway-id "$NAT_ID"
aws ec2 wait nat-gateway-deleted --nat-gateway-ids "$NAT_ID"
aws ec2 release-address --allocation-id "$EIP_ID"

# 3. Delete VPC Endpoint, Security Groups, Subnets, Route Tables, IGW & VPC
aws ec2 delete-vpc-endpoints --vpc-endpoint-ids "$VPCE_S3"
aws ec2 delete-security-group --group-id "$PRIVATE_SG"
aws ec2 delete-security-group --group-id "$BASTION_SG"
aws ec2 delete-subnet --subnet-id "$PUB_A" && aws ec2 delete-subnet --subnet-id "$PUB_B"
aws ec2 delete-subnet --subnet-id "$PRIV_A" && aws ec2 delete-subnet --subnet-id "$PRIV_B"
aws ec2 delete-route-table --route-table-id "$PUB_RT"
aws ec2 delete-route-table --route-table-id "$PRIV_RT"
aws ec2 detach-internet-gateway --vpc-id "$VPC_ID" --internet-gateway-id "$IGW_ID"
aws ec2 delete-internet-gateway --internet-gateway-id "$IGW_ID"
aws ec2 delete-vpc --vpc-id "$VPC_ID"
aws ec2 delete-key-pair --key-name lab-vpc-key && rm -f lab-vpc-key.pem
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
