# 10 - Hands-On Practice: End-to-End AWS CloudWatch & Observability Foundation Lab

> **Project Goal:** Build a complete, production-grade **AWS CloudWatch & Automated Operations Foundation** from scratch using both the AWS Management Console and AWS CLI v2. You will configure IAM roles, install the **Unified CloudWatch Agent** on EC2 for OS RAM/Disk telemetry and log shipping, emit **Custom Metrics**, query live logs with **CloudWatch Logs Insights**, build a **Composite Alarm** wired to **SNS**, create an **EventBridge Auto-Remediation Rule** reacting to CloudTrail/Alarm events, and construct a live **CloudWatch Operations Dashboard**!

---

## 🏗️ Lab Architecture Blueprint

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│            HANDS-ON LAB: COMPLETE CLOUDWATCH FOUNDATION & AUTO-REMEDIATION             │
│                                                                                        │
│  [ Amazon Linux 2023 EC2 Instance ]  (IAM Role: CWAgent + SSM)                         │
│     ├── Unified CloudWatch Agent ──► CWAgent Metrics (mem_used_percent, disk_used_%)   │
│     ├── Unified CloudWatch Agent ──► CloudWatch Log Group (/lab/app/orders, 14d ret.)  │
│     └── Custom CLI/App Script    ──► Custom Namespace (LabOrders/App: CheckoutLatency) │
│                                                    │                                   │
│                                                    ▼                                   │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │  • CloudWatch Metric Filter (/lab/app/orders ──► Order5xxErrors metric)          │  │
│  │  • CloudWatch Logs Insights (Query p99 latency & error counts interactively)     │  │
│  │  • Child Alarm 1 (High Memory > 75%)  +  Child Alarm 2 (Order5xxErrors >= 3)     │  │
│  │  • Composite Alarm (Sev1-OrderService-Critical) ──► SNS Email Notification       │  │
│  │  • EventBridge Rule (CloudTrail: Unauthorized SG Change) ──► SNS Formatted Alert │  │
│  │  • CloudWatch Dashboard (Live Single Pane of Glass)                              │  │
│  └──────────────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

**Estimated Cost:** < \$0.15 (uses AWS Free Tier `t3.micro`, <10 custom metrics, 1 SNS topic; includes full teardown script at the end!).

---

## 📋 Prerequisites
- An AWS Account with AWS CLI v2 configured (`aws sts get-caller-identity` succeeds).
- Set shell variables for clean repeatable execution:
```bash
export AWS_REGION="us-east-1"
export ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
export ALERT_EMAIL="your-email@example.com"   # <-- REPLACE WITH YOUR REAL EMAIL
```

---

## 🚀 Phase 1: Create SNS Alerting Topic & Confirm Subscription

### Console Steps
1. Open **Amazon SNS → Topics → Create topic** → Type: **Standard** → Name: `lab-cw-ops-alerts` → **Create topic**.
2. Click **Create subscription** → Protocol: **Email** → Endpoint: your email → **Create subscription**.
3. Open your email inbox and click **Confirm subscription**!

### AWS CLI v2 Equivalent
```bash
export SNS_TOPIC_ARN=$(aws sns create-topic \
  --name lab-cw-ops-alerts \
  --region "$AWS_REGION" \
  --query TopicArn --output text)

aws sns subscribe \
  --topic-arn "$SNS_TOPIC_ARN" \
  --protocol email \
  --notification-endpoint "$ALERT_EMAIL" \
  --region "$AWS_REGION"

echo ">>> CHECK YOUR EMAIL AND CLICK 'Confirm subscription' BEFORE PROCEEDING! <<<"
```

---

## 🔐 Phase 2: Provision IAM Role & Launch EC2 with Unified CloudWatch Agent

### Step 2.1 Create IAM Role & Instance Profile
```bash
cat <<'EOF' > trust-ec2.json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "ec2.amazonaws.com" },
    "Action": "sts:AssumeRole"
  }]
}
EOF

aws iam create-role \
  --role-name LabCWAgentRole \
  --assume-role-policy-document file://trust-ec2.json

aws iam attach-role-policy \
  --role-name LabCWAgentRole \
  --policy-arn arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy

aws iam attach-role-policy \
  --role-name LabCWAgentRole \
  --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore

aws iam create-instance-profile --instance-profile-name LabCWAgentProfile
aws iam add-role-to-instance-profile \
  --instance-profile-name LabCWAgentProfile \
  --role-name LabCWAgentRole
sleep 10
```

### Step 2.2 Store Unified Agent Config in SSM Parameter Store
```bash
cat <<'EOF' > cw-agent-config.json
{
  "agent": { "metrics_collection_interval": 30, "run_as_user": "root" },
  "metrics": {
    "namespace": "CWAgent",
    "append_dimensions": { "InstanceId": "${aws:InstanceId}" },
    "aggregation_dimensions": [["InstanceId"]],
    "metrics_collected": {
      "mem":  { "measurement": ["mem_used_percent"] },
      "disk": {
        "measurement": ["disk_used_percent"],
        "resources": ["/"],
        "ignore_file_system_types": ["sysfs", "devtmpfs", "tmpfs"]
      }
    }
  },
  "logs": {
    "logs_collected": {
      "files": {
        "collect_list": [{
          "file_path": "/var/log/orders-app.json.log",
          "log_group_name": "/lab/app/orders",
          "log_stream_name": "{instance_id}",
          "retention_in_days": 14
        }]
      }
    }
  }
}
EOF

aws ssm put-parameter \
  --name "AmazonCloudWatch-lab-foundation" \
  --type "String" \
  --value file://cw-agent-config.json \
  --overwrite \
  --region "$AWS_REGION"
```

### Step 2.3 Launch Amazon Linux 2023 EC2 Instance with Bootstrap User Data
```bash
AMI_ID=$(aws ssm get-parameter \
  --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64 \
  --query Parameter.Value --output text --region "$AWS_REGION")

cat <<'EOF' > userdata.sh
#!/bin/bash
dnf install -y amazon-cloudwatch-agent stress-ng
touch /var/log/orders-app.json.log
chmod 644 /var/log/orders-app.json.log

# Start Unified CloudWatch Agent pulling config from SSM Parameter Store
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config -m ec2 -s -c ssm:AmazonCloudWatch-lab-foundation

# Emit sample structured JSON application logs every 10 seconds
cat <<'SCRIPT' > /usr/local/bin/emit-logs.sh
#!/bin/bash
for i in $(seq 1 20); do
  TS=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
  LAT=$((RANDOM % 450 + 50))
  echo "{\"timestamp\":\"$TS\",\"service\":\"orders-api\",\"level\":\"INFO\",\"statusCode\":200,\"durationMs\":$LAT,\"orderId\":\"ord-$RANDOM\"}" >> /var/log/orders-app.json.log
  sleep 2
done
SCRIPT
chmod +x /usr/local/bin/emit-logs.sh
nohup /usr/local/bin/emit-logs.sh &
EOF

export INSTANCE_ID=$(aws ec2 run-instances \
  --image-id "$AMI_ID" \
  --instance-type t3.micro \
  --iam-instance-profile Name=LabCWAgentProfile \
  --user-data file://userdata.sh \
  --tag-specifications 'ResourceType=instance,Tags=[{Key=Name,Value=lab-cw-foundation-ec2}]' \
  --region "$AWS_REGION" \
  --query 'Instances[0].InstanceId' --output text)

echo "Launched Instance: $INSTANCE_ID — wait ~90s for agent bootstrap!"
```

---

## 📊 Phase 3: Emit Custom Metric, Create Metric Filter & Run Logs Insights

### Step 3.1 Push a High-Resolution Custom Business Metric
```bash
for val in 115 140 198 420 890; do
  aws cloudwatch put-metric-data \
    --namespace "LabOrders/App" \
    --metric-name "CheckoutLatencyMs" \
    --dimensions Environment=Lab,Service=CheckoutAPI \
    --value "$val" \
    --unit Milliseconds \
    --storage-resolution 1 \
    --region "$AWS_REGION"
  sleep 2
done
```

### Step 3.2 Create a CloudWatch Logs Metric Filter on `/lab/app/orders`
```bash
# Ensure log group exists with explicit 14-day retention
aws logs create-log-group --log-group-name "/lab/app/orders" --region "$AWS_REGION" 2>/dev/null || true
aws logs put-retention-policy --log-group-name "/lab/app/orders" --retention-in-days 14 --region "$AWS_REGION"

aws logs put-metric-filter \
  --log-group-name "/lab/app/orders" \
  --filter-name "OrderApi5xxFilter" \
  --filter-pattern '{ $.level = "ERROR" && $.statusCode >= 500 }' \
  --metric-transformations \
    metricName=Order5xxCount,metricNamespace=LabOrders/Logs,metricValue=1,defaultValue=0 \
  --region "$AWS_REGION"
```

### Step 3.3 Query Live Structured Logs in CloudWatch Logs Insights
1. Open **CloudWatch → Logs → Logs Insights** → select `/lab/app/orders`.
2. Run this production query:
```sql
fields @timestamp, service, statusCode, durationMs, orderId
| stats count() as totalRequests,
        avg(durationMs) as avgLatencyMs,
        pct(durationMs, 95) as p95LatencyMs,
        pct(durationMs, 99) as p99LatencyMs
  by statusCode
```

---

## 🚨 Phase 4: Create Child Alarms, Composite Alarm & Test Live Paging!

```bash
# Child Alarm 1: Memory usage from Unified CloudWatch Agent (> 75%)
aws cloudwatch put-metric-alarm \
  --alarm-name "lab-ec2-high-memory" \
  --namespace "CWAgent" \
  --metric-name "mem_used_percent" \
  --dimensions Name=InstanceId,Value="$INSTANCE_ID" \
  --statistic Average \
  --period 60 \
  --evaluation-periods 2 \
  --threshold 75 \
  --comparison-operator GreaterThanThreshold \
  --treat-missing-data breaching \
  --region "$AWS_REGION"

# Child Alarm 2: Application 5xx Errors from Metric Filter (>= 3 errors in 1 minute)
aws cloudwatch put-metric-alarm \
  --alarm-name "lab-orders-5xx-spike" \
  --namespace "LabOrders/Logs" \
  --metric-name "Order5xxCount" \
  --statistic Sum \
  --period 60 \
  --evaluation-periods 1 \
  --threshold 3 \
  --comparison-operator GreaterThanOrEqualToThreshold \
  --treat-missing-data notBreaching \
  --region "$AWS_REGION"

# Parent Composite Alarm: Page SNS ONLY when EITHER critical signal fires (zero alert storms!)
aws cloudwatch put-composite-alarm \
  --alarm-name "lab-sev1-order-service-composite" \
  --alarm-description "SEV-1: Memory exhaustion or 5xx error spike detected on Orders Service" \
  --alarm-rule 'ALARM("lab-ec2-high-memory") OR ALARM("lab-orders-5xx-spike")' \
  --alarm-actions "$SNS_TOPIC_ARN" \
  --ok-actions "$SNS_TOPIC_ARN" \
  --region "$AWS_REGION"
```

### Simulate a Live 5xx Incident via SSM Run Command (Zero SSH!)
```bash
aws ssm send-command \
  --instance-ids "$INSTANCE_ID" \
  --document-name "AWS-RunShellScript" \
  --parameters 'commands=[
    "for i in 1 2 3 4 5; do echo \"{\\\"level\\\":\\\"ERROR\\\",\\\"statusCode\\\":503,\\\"durationMs\\\":1240,\\\"msg\\\":\\\"DB pool exhausted\\\"}\" >> /var/log/orders-app.json.log; done"
  ]' \
  --region "$AWS_REGION"
```
Within **60–90 seconds**, `lab-orders-5xx-spike` → `lab-sev1-order-service-composite` will flip to **`ALARM`** and deliver a real email alert to your inbox!

---

## ⚡ Phase 5: EventBridge Rule + CloudWatch Operations Dashboard

### Step 5.1 EventBridge Security Rule (Human-Readable Input Transformer on SG Changes)
```bash
aws events put-rule \
  --name "lab-detect-sg-ingress-changes" \
  --event-pattern '{
    "source": ["aws.ec2"],
    "detail-type": ["AWS API Call via CloudTrail"],
    "detail": { "eventName": ["AuthorizeSecurityGroupIngress"] }
  }' \
  --state ENABLED \
  --region "$AWS_REGION"

# Allow EventBridge to publish to our SNS topic
aws sns set-topic-attributes \
  --topic-arn "$SNS_TOPIC_ARN" \
  --attribute-name Policy \
  --attribute-value "{
    \"Version\":\"2012-10-17\",
    \"Statement\":[{
      \"Sid\":\"AllowEventBridgePublish\",
      \"Effect\":\"Allow\",
      \"Principal\":{\"Service\":\"events.amazonaws.com\"},
      \"Action\":\"sns:Publish\",
      \"Resource\":\"$SNS_TOPIC_ARN\"
    }]
  }" \
  --region "$AWS_REGION"

aws events put-targets \
  --rule "lab-detect-sg-ingress-changes" \
  --targets "[{
    \"Id\": \"AlertSecuritySNS\",
    \"Arn\": \"$SNS_TOPIC_ARN\",
    \"InputTransformer\": {
      \"InputPathsMap\": {
        \"actor\": \"$.detail.userIdentity.arn\",
        \"sg\": \"$.detail.requestParameters.groupId\",
        \"ip\": \"$.detail.sourceIPAddress\"
      },
      \"InputTemplate\": \"\\\"[SECURITY ALERT] Security Group <sg> modified by <actor> from IP <ip>!\\\"\"
    }
  }]" \
  --region "$AWS_REGION"
```

### Step 5.2 Create a Live Operations Dashboard via CLI
```bash
aws cloudwatch put-dashboard \
  --dashboard-name "Lab-Orders-Observability-Hub" \
  --dashboard-body "{
    \"widgets\": [
      {
        \"type\": \"metric\", \"x\": 0, \"y\": 0, \"width\": 12, \"height\": 6,
        \"properties\": {
          \"title\": \"EC2 OS Memory & Disk % (CWAgent)\",
          \"region\": \"$AWS_REGION\",
          \"metrics\": [
            [\"CWAgent\", \"mem_used_percent\", \"InstanceId\", \"$INSTANCE_ID\"],
            [\"CWAgent\", \"disk_used_percent\", \"InstanceId\", \"$INSTANCE_ID\"]
          ],
          \"period\": 60
        }
      },
      {
        \"type\": \"metric\", \"x\": 12, \"y\": 0, \"width\": 12, \"height\": 6,
        \"properties\": {
          \"title\": \"Order API 5xx Errors & Checkout Latency\",
          \"region\": \"$AWS_REGION\",
          \"metrics\": [
            [\"LabOrders/Logs\", \"Order5xxCount\", {\"stat\": \"Sum\"}],
            [\"LabOrders/App\", \"CheckoutLatencyMs\", \"Environment\", \"Lab\", \"Service\", \"CheckoutAPI\", {\"stat\": \"p99\"}]
          ],
          \"period\": 60
        }
      }
    ]
  }" \
  --region "$AWS_REGION"
```
Open **CloudWatch → Dashboards → `Lab-Orders-Observability-Hub`** to inspect your live unified telemetry!

---

## 🧹 Phase 6: Complete Resource Cleanup (Zero Ongoing Cost!)
```bash
aws ec2 terminate-instances --instance-ids "$INSTANCE_ID" --region "$AWS_REGION"
aws cloudwatch delete-dashboards --dashboard-names "Lab-Orders-Observability-Hub" --region "$AWS_REGION"
aws cloudwatch delete-alarms --alarm-names "lab-sev1-order-service-composite" "lab-ec2-high-memory" "lab-orders-5xx-spike" --region "$AWS_REGION"
aws events remove-targets --rule "lab-detect-sg-ingress-changes" --ids "AlertSecuritySNS" --region "$AWS_REGION"
aws events delete-rule --name "lab-detect-sg-ingress-changes" --region "$AWS_REGION"
aws logs delete-log-group --log-group-name "/lab/app/orders" --region "$AWS_REGION"
aws ssm delete-parameter --name "AmazonCloudWatch-lab-foundation" --region "$AWS_REGION"
aws sns delete-topic --topic-arn "$SNS_TOPIC_ARN" --region "$AWS_REGION"
aws iam remove-role-from-instance-profile --instance-profile-name LabCWAgentProfile --role-name LabCWAgentRole
aws iam delete-instance-profile --instance-profile-name LabCWAgentProfile
aws iam detach-role-policy --role-name LabCWAgentRole --policy-arn arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy
aws iam detach-role-policy --role-name LabCWAgentRole --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore
aws iam delete-role --role-name LabCWAgentRole
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
