# 10 - Hands-On Practice Lab: End-to-End EC2 Web App + EBS + ALB + Auto Scaling Demo Project

> **Lab Objective:** Build a complete, production-pattern **High-Availability EC2 Web Application** from scratch! You will:
> 1. Walk through the **AWS EC2 Console Launch Wizard** and launch a web server with **User Data** bootstrapping Nginx + dynamic **IMDSv2** HTML dashboard.
> 2. **Attach, format (`xfs`), and permanently mount** an extra **`gp3` EBS Data Volume** inside Linux.
> 3. Package the setup into a reusable **EC2 Launch Template** and deploy an **Application Load Balancer (ALB) + Target Group + Multi-AZ Auto Scaling Group (ASG)** via AWS CLI v2 & Terraform HCL.
> 4. Trigger a live **self-healing chaos test** (terminate an instance and watch ASG automatically replace it with zero downtime!), then execute complete cost cleanup.
> **Estimated Cost:** `~$0.05` total if cleaned up right after the lab (Free Tier covers `t3.micro` / `t2.micro` & 30 GB EBS; ALB bills `~$0.0225/hr`—**ALWAYS run Part 6 Cleanup!**).

---

## 🏗️ Demo Project Architecture

```text
                                 [Internet Users (HTTP :80)]
                                              │
                                              ▼
                       ┌────────────────────────────────────────────┐
                       │    Application Load Balancer (demo-alb)    │
                       │    SG: demo-alb-sg (Allow :80 from 0.0.0.0)│
                       └───────────┬────────────────────┬───────────┘
                                   │                    │
                     HTTP :80 from │ demo-alb-sg ONLY   │
                  ┌────────────────▼───────┐    ┌───────▼────────────────┐
                  │     AZ: us-east-1a     │    │     AZ: us-east-1b     │
                  │  ┌──────────────────┐  │    │  ┌──────────────────┐  │
                  │  │ EC2 Nginx Node 1 │  │    │  │ EC2 Nginx Node 2 │  │
                  │  │ (IMDSv2 Banner)  │  │    │  │ (IMDSv2 Banner)  │  │
                  │  │ + gp3 EBS Volume │  │    │  │ + gp3 EBS Volume │  │
                  │  └──────────────────┘  │    │  └──────────────────┘  │
                  └────────────────────────┘    └────────────────────────┘
                       ▲                                            ▲
                       └───── Auto Scaling Group (Min=2, Max=4) ────┘
                              Target Tracking: Avg CPU = 50%
```

---

## 🖥️ Part 1: Single EC2 Web Server via AWS Console Launch Wizard + Extra `gp3` EBS Volume

### Step 1.1: Launch EC2 via AWS Management Console
1. Sign in to the AWS Console (`us-east-1`) → search **EC2** → click **Launch instance**.
2. **Name and tags:** `demo-nginx-web-01`.
3. **Application and OS Images (AMI):** Select **Amazon Linux 2023 AMI** (64-bit x86, Free tier eligible).
4. **Instance type:** `t3.micro` (2 vCPU, 1 GiB RAM).
5. **Key pair:** Click **Create new key pair** → Name `ec2-demo-key` → Type `RSA` → `.pem` → download and secure (`chmod 400 ec2-demo-key.pem`).
6. **Network settings → Edit:**
   - Choose your Default VPC (or Module 04 Public Subnet) and enable **Auto-assign public IP**.
   - Create Security Group `demo-web-sg`: Allow **SSH (22)** from **My IP** AND **HTTP (80)** from **Anywhere (`0.0.0.0/0`)**.
7. **Configure storage:** Root volume `8 GiB` **`gp3`** (Encrypted). Click **Add new volume** → `10 GiB` **`gp3`** (3,000 IOPS, 125 MB/s) — this gives us a second data volume to format and mount!
8. **Advanced details → Scroll to bottom (User data):** Paste the Nginx + IMDSv2 bootstrap script below:
```bash
#!/bin/bash
set -euxo pipefail
dnf update -y
dnf install -y nginx

# Fetch Instance Metadata securely using IMDSv2!
TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")
INSTANCE_ID=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/instance-id)
AZ=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/placement/availability-zone)
PRIVATE_IP=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/local-ipv4)

cat <<HTML > /usr/share/nginx/html/index.html
<!DOCTYPE html>
<html>
<head><title>AWS EC2 Multi-AZ Demo</title></head>
<body style="font-family:sans-serif; background:#0f172a; color:#e2e8f0; text-align:center; padding:60px;">
  <h1>🚀 Hello from AWS EC2 + Nginx!</h1>
  <p><b>Instance ID:</b> ${INSTANCE_ID}</p>
  <p><b>Availability Zone:</b> ${AZ}</p>
  <p><b>Private IP:</b> ${PRIVATE_IP}</p>
</body>
</html>
HTML

# Lightweight health check endpoint for ALB Target Group
echo "OK" > /usr/share/nginx/html/healthz
systemctl enable --now nginx
```
9. Click **Launch instance**. After ~60 seconds, copy the **Public IPv4 address** and open `http://<PUBLIC_IP>` in your browser!

### Step 1.2: Format & Permanently Mount Your Extra 10 GiB `gp3` EBS Volume in Linux
SSH into your instance (`ssh -i ec2-demo-key.pem ec2-user@<PUBLIC_IP>`) and mount the secondary NVMe disk:
```bash
# 1. Identify the unformatted 10G gp3 volume (usually /dev/nvme1n1)
lsblk
sudo file -s /dev/nvme1n1    # Should report: "/dev/nvme1n1: data"

# 2. Format with XFS filesystem and mount to /var/www/uploads
sudo mkfs -t xfs /dev/nvme1n1
sudo mkdir -p /var/www/uploads
sudo mount /dev/nvme1n1 /var/www/uploads

# 3. Persist cleanly in /etc/fstab via UUID with nofail safety flag
DISK_UUID=$(sudo blkid -s UUID -o value /dev/nvme1n1)
echo "UUID=${DISK_UUID} /var/www/uploads xfs defaults,nofail 0 2" | sudo tee -a /etc/fstab
sudo mount -a && df -hT /var/www/uploads

# 4. Write a test file and confirm User Data execution logs
echo "Persistent EBS gp3 storage verified!" | sudo tee /var/www/uploads/test.txt
sudo tail -n 20 /var/log/cloud-init-output.log
```

---

## ⌨️ Part 2: Upgrade to Production HA — Launch Template + ALB + Multi-AZ Auto Scaling Group (AWS CLI v2)

Now let's transform this single server into a **self-healing Multi-AZ fleet behind an Application Load Balancer** using AWS CLI v2:

```bash
export AWS_DEFAULT_REGION="us-east-1"

# 1. Discover Default VPC and 2 Public Subnets across 2 AZs
VPC_ID=$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text)
SUBNETS=($(aws ec2 describe-subnets --filters Name=vpc-id,Values="$VPC_ID" --query 'Subnets[0:2].SubnetId' --output text))
SUBNET_A="${SUBNETS[0]}"
SUBNET_B="${SUBNETS[1]}"
AL2023_AMI=$(aws ssm get-parameter --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 --query 'Parameter.Value' --output text)

# 2. Create Chained Security Groups (Internet -> ALB-SG -> EC2-App-SG!)
ALB_SG=$(aws ec2 create-security-group --group-name demo-alb-sg --description "Allow HTTP from internet" --vpc-id "$VPC_ID" --query 'GroupId' --output text)
aws ec2 authorize-security-group-ingress --group-id "$ALB_SG" --protocol tcp --port 80 --cidr 0.0.0.0/0

APP_SG=$(aws ec2 create-security-group --group-name demo-app-sg --description "Allow HTTP ONLY from ALB" --vpc-id "$VPC_ID" --query 'GroupId' --output text)
aws ec2 authorize-security-group-ingress --group-id "$APP_SG" --protocol tcp --port 80 --source-group "$ALB_SG"

# 3. Base64-encode User Data script & create Launch Template (with IMDSv2 REQUIRED + gp3 encrypted root!)
cat <<'EOF' > userdata.sh
#!/bin/bash
dnf install -y nginx
TOKEN=$(curl -s -X PUT "http://169.254.169.254/latest/api/token" -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")
ID=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/instance-id)
AZ=$(curl -s -H "X-aws-ec2-metadata-token: $TOKEN" http://169.254.169.254/latest/meta-data/placement/availability-zone)
echo "<h1>Multi-AZ ALB Demo</h1><p>Instance: ${ID} | AZ: ${AZ}</p>" > /usr/share/nginx/html/index.html
echo "OK" > /usr/share/nginx/html/healthz
systemctl enable --now nginx
EOF

USERDATA_B64=$(base64 -w 0 userdata.sh)

aws ec2 create-launch-template \
  --launch-template-name demo-nginx-lt \
  --launch-template-data "{
    \"ImageId\": \"${AL2023_AMI}\",
    \"InstanceType\": \"t3.micro\",
    \"SecurityGroupIds\": [\"${APP_SG}\"],
    \"MetadataOptions\": {\"HttpTokens\": \"required\", \"HttpEndpoint\": \"enabled\"},
    \"BlockDeviceMappings\": [{
      \"DeviceName\": \"/dev/xvda\",
      \"Ebs\": {\"VolumeSize\": 8, \"VolumeType\": \"gp3\", \"Encrypted\": true, \"DeleteOnTermination\": true}
    }],
    \"UserData\": \"${USERDATA_B64}\"
  }"

# 4. Create Application Load Balancer, Target Group (/healthz), and HTTP Listener
ALB_ARN=$(aws elbv2 create-load-balancer \
  --name demo-web-alb \
  --subnets "$SUBNET_A" "$SUBNET_B" \
  --security-groups "$ALB_SG" \
  --scheme internet-facing \
  --type application \
  --query 'LoadBalancers[0].LoadBalancerArn' --output text)

ALB_DNS=$(aws elbv2 describe-load-balancers --load-balancer-arns "$ALB_ARN" --query 'LoadBalancers[0].DNSName' --output text)

TG_ARN=$(aws elbv2 create-target-group \
  --name demo-web-tg \
  --protocol HTTP --port 80 \
  --vpc-id "$VPC_ID" \
  --health-check-path /healthz \
  --health-check-interval-seconds 15 \
  --healthy-threshold-count 2 \
  --query 'TargetGroups[0].TargetGroupArn' --output text)

aws elbv2 create-listener \
  --load-balancer-arn "$ALB_ARN" \
  --protocol HTTP --port 80 \
  --default-actions "Type=forward,TargetGroupArn=${TG_ARN}"

# 5. Create Multi-AZ Auto Scaling Group (Min=2, Desired=2, Max=4) + CPU Target Tracking!
aws autoscaling create-auto-scaling-group \
  --auto-scaling-group-name demo-web-asg \
  --launch-template "LaunchTemplateName=demo-nginx-lt,Version=\$Latest" \
  --min-size 2 --max-size 4 --desired-capacity 2 \
  --vpc-zone-identifier "${SUBNET_A},${SUBNET_B}" \
  --target-group-arns "$TG_ARN" \
  --health-check-type ELB \
  --health-check-grace-period 180

aws autoscaling put-scaling-policy \
  --auto-scaling-group-name demo-web-asg \
  --policy-name cpu-50-target-tracking \
  --policy-type TargetTrackingScaling \
  --target-tracking-configuration '{
    "PredefinedMetricSpecification": {"PredefinedMetricType": "ASGAverageCPUUtilization"},
    "TargetValue": 50.0
  }'

echo "Wait ~2 minutes, then test your Multi-AZ ALB at: http://${ALB_DNS}"
```

---

## 🧪 Part 3: Live Multi-AZ Load-Balancing & Self-Healing Chaos Verification

```bash
# 1. Hit the ALB 6 times — watch Instance ID & Availability Zone alternate across BOTH AZs!
for i in {1..6}; do
  curl -s "http://${ALB_DNS}" && echo ""
done

# 2. Check Target Group health status
aws elbv2 describe-target-health --target-group-arn "$TG_ARN" \
  --query 'TargetHealthDescriptions[].[Target.Id,TargetHealth.State]' --output table

# 3. CHAOS TEST: Manually terminate 1 healthy EC2 instance!
VICTIM_ID=$(aws autoscaling describe-auto-scaling-groups --auto-scaling-group-names demo-web-asg \
  --query 'AutoScalingGroups[0].Instances[0].InstanceId' --output text)
aws ec2 terminate-instances --instance-ids "$VICTIM_ID"

# Watch ASG automatically detect the failure and spin up a fresh replacement in ~90 seconds!
aws autoscaling describe-scaling-activities --auto-scaling-group-name demo-web-asg --max-items 5 \
  --query 'Activities[].[StartTime,StatusCode,Description]' --output table
```

---

## 🏗️ Part 4: Production Terraform HCL Blueprint (Launch Template + ALB + ASG)

```hcl
resource "aws_launch_template" "web" {
  name_prefix   = "demo-web-"
  image_id      = data.aws_ssm_parameter.al2023.value
  instance_type = "t3.micro"
  user_data     = filebase64("${path.module}/userdata.sh")

  vpc_security_group_ids = [aws_security_group.app.id]

  metadata_options {
    http_endpoint = "enabled"
    http_tokens   = "required" # Enforces IMDSv2!
  }

  block_device_mappings {
    device_name = "/dev/xvda"
    ebs {
      volume_size           = 8
      volume_type           = "gp3"
      encrypted             = true
      delete_on_termination = true
    }
  }
}

resource "aws_autoscaling_group" "web" {
  name                      = "demo-web-asg-tf"
  min_size                  = 2
  max_size                  = 4
  desired_capacity          = 2
  vpc_zone_identifier       = [aws_subnet.public_a.id, aws_subnet.public_b.id]
  target_group_arns         = [aws_lb_target_group.web.arn]
  health_check_type         = "ELB"
  health_check_grace_period = 180

  launch_template {
    id      = aws_launch_template.web.id
    version = "$Latest"
  }
}
```

---

## 🧹 Part 5: Mandatory Cost Cleanup

```bash
# 1. Delete ASG (force-delete terminates all ASG instances cleanly)
aws autoscaling delete-auto-scaling-group --auto-scaling-group-name demo-web-asg --force-delete

# 2. Delete ALB, wait ~30s, then delete Target Group & Launch Template
aws elbv2 delete-load-balancer --load-balancer-arn "$ALB_ARN"
sleep 30
aws elbv2 delete-target-group --target-group-arn "$TG_ARN"
aws ec2 delete-launch-template --launch-template-name demo-nginx-lt

# 3. Terminate the standalone Part 1 Console EC2 instance (if created) & delete Security Groups
aws ec2 delete-security-group --group-id "$APP_SG"
aws ec2 delete-security-group --group-id "$ALB_SG"
rm -f userdata.sh
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
