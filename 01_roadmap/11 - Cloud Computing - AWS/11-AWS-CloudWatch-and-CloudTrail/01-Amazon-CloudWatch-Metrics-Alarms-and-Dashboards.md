# 01 - Amazon CloudWatch: Metrics, Unified Agent, Alarms & Dashboards

> **Focus:** End-to-end foundation setup of Amazon CloudWatch — core architecture, namespaces/dimensions/resolution/retention, Basic vs. Detailed monitoring, Custom Metrics & Embedded Metric Format (EMF), full **Unified CloudWatch Agent** installation and configuration for OS-level RAM/Disk telemetry, Metric/Anomaly/Composite Alarms, and Cross-Account Dashboards via Console, AWS CLI v2, and Terraform.

---

## 🏗️ 1. Amazon CloudWatch Architecture

**Amazon CloudWatch** is the native telemetry backbone of AWS. It ingests time-series metrics, structured/unstructured logs, traces, and synthetic probe data across every AWS service and on-premises/hybrid server, feeding real-time dashboards, automated alarms, and self-healing actions.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           AMAZON CLOUDWATCH ARCHITECTURE                               │
│                                                                                        │
│  DATA PRODUCERS (Sources)                                                              │
│  ┌─────────────────────┐  ┌─────────────────────────┐  ┌────────────────────────────┐ │
│  │ AWS Managed Services│  │ Unified CloudWatch Agent│  │ Custom Apps / Lambda / SDK │ │
│  │ EC2, RDS, ALB, EBS, │  │ (EC2 / On-Prem / K8s)   │  │ PutMetricData API or       │ │
│  │ S3, DynamoDB, SQS   │  │ RAM, Disk, Swap, Logs   │  │ Embedded Metric Format(EMF)│ │
│  └──────────┬──────────┘  └────────────┬────────────┘  └─────────────┬──────────────┘ │
│             │                          │                             │                │
│             └──────────────────────────┼─────────────────────────────┘                │
│                                        ▼                                              │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐ │
│  │                    CLOUDWATCH METRICS STORAGE ENGINE                             │ │
│  │   Namespace (e.g., AWS/EC2, CWAgent, MyApp/Prod)                                 │ │
│  │   └─► Metric Name (e.g., CPUUtilization, mem_used_percent, OrderCheckoutLatency) │ │
│  │       └─► Dimensions (up to 30 Key=Value pairs: InstanceId, AutoScalingGroup)    │ │
│  │           └─► Time-Series Datapoints: (Timestamp, Value, Unit, Resolution)       │ │
│  └──────────────────────────┬──────────────────────────────┬────────────────────────┘ │
│                             │                              │                          │
│                             ▼                              ▼                          │
│  ┌────────────────────────────────────┐   ┌─────────────────────────────────────────┐ │
│  │      CLOUDWATCH ALARMS ENGINE      │   │  VISUALIZATION & QUERY ENGINE           │ │
│  │ • Static Threshold Alarms          │   │  • CloudWatch Dashboards (Cross-Region) │ │
│  │ • Anomaly Detection (ML Bands)     │   │  • Metric Math (e.g., 5xx / Total * 100)│ │
│  │ • Metric Math Alarms               │   │  • Metrics Insights (SQL on metrics)    │ │
│  │ • Composite Alarms (AND / OR / NOT)│   │  • Cross-Account OAM (Monitoring Acct)  │ │
│  └─────────────────┬──────────────────┘   └─────────────────────────────────────────┘ │
│                    │                                                                  │
│                    ▼ AUTOMATED REMEDIATION & NOTIFICATION ACTIONS                     │
│  [ Amazon SNS ]   [ Auto Scaling Policy ]   [ EC2 Recover/Reboot ]   [ SSM OpsItem ]  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 📊 2. Core Data Model: Namespaces, Dimensions, Resolution & Retention

### 2.1 Anatomy of a Metric
Every metric in CloudWatch is uniquely identified by the tuple `(Namespace, MetricName, Dimensions[])`. Changing **even one dimension** creates a brand-new, separately billed metric stream.

| Concept | Definition | Production Example | Key Rules & Gotchas |
| :--- | :--- | :--- | :--- |
| **Namespace** | Top-level logical container isolating metrics by service or app. | `AWS/EC2`, `AWS/ApplicationELB`, `CWAgent`, `Payments/Checkout` | Never prefix custom namespaces with `AWS/`. |
| **Metric Name** | The variable being measured over time. | `CPUUtilization`, `mem_used_percent`, `HTTPCode_Target_5XX_Count` | Case-sensitive; max 255 characters. |
| **Dimensions** | Key-value metadata tags scoping the metric. | `InstanceId=i-0a1b2c3d`, `Environment=prod`, `mount_point=/` | Up to **30 dimensions** per metric. **High-cardinality trap:** Never put `UserId` or `RequestId` as a dimension — each unique combination costs \$0.30/month! |
| **Period** | Aggregation window (in seconds) evaluated by graphs/alarms. | `1`, `5`, `10`, `30`, `60`, `300`, `3600` | Must be a multiple of 60s for Standard metrics; 1/5/10/30s for High-Resolution metrics. |
| **Statistics** | Mathematical aggregation over datapoints within a Period. | `Average`, `Sum`, `Minimum`, `Maximum`, `SampleCount`, `p50`, `p95`, `p99`, `TM(10%:90%)` | Always use **percentiles (`p95`, `p99`)** for latency — `Average` hides tail-latency outages! |

### 2.2 Standard vs. High-Resolution Metrics & Data Retention Tiers

CloudWatch automatically rolls up (aggregates) raw datapoints into coarser intervals over time. You **cannot** delete metrics manually; they expire automatically after **15 months (455 days)**.

| Storage Resolution | Granularity | Retention Duration | Typical Use Case |
| :--- | :--- | :--- | :--- |
| **High-Resolution (Custom)** | `< 60 seconds` (1s, 5s, 10s, 30s) | **3 hours** | Sub-minute microservice latency spikes, real-time trading/gaming telemetry. |
| **Standard Resolution** | `60 seconds` (1 minute) | **15 days** | Detailed EC2 monitoring, production alarms, short-term incident RCA. |
| **5-Minute Rollup** | `300 seconds` (5 minutes) | **63 days** | Basic EC2 monitoring, bi-monthly capacity reviews. |
| **1-Hour Rollup** | `3600 seconds` (1 hour) | **455 days (15 months)** | Year-over-year seasonality comparison (e.g., Black Friday vs. prior year). |

---

## ⚖️ 3. Basic Monitoring vs. Detailed Monitoring (and the Hypervisor Blind Spot)

| Feature | Basic Monitoring | Detailed Monitoring | Unified CloudWatch Agent |
| :--- | :--- | :--- | :--- |
| **Polling Interval** | **5 minutes** (300s) | **1 minute** (60s) | Configurable: **1s to 60s+** |
| **Cost** | **Free** (included with EC2) | ~\$2.10/instance/month (first 7 metrics) | Custom metric pricing (\$0.30/metric/mo for first 10k) |
| **Metrics Collected** | Hypervisor only: `CPUUtilization`, `NetworkIn/Out`, `StatusCheckFailed`, `EBSReadOps` | Same hypervisor metrics at 5× faster resolution | **OS-level metrics**: RAM (`mem_used_percent`), Disk (`disk_used_percent`), Swap, Inodes, TCP states, Process CPU, System/App Logs |
| **Auto Scaling Speed** | Slow reaction (5–10 min lag) | Fast reaction (1–2 min) | Can trigger ASG scaling on **Memory utilization**! |

> [!IMPORTANT]
> **Why AWS Cannot See Your EC2 Memory or Disk Usage by Default:** Under the AWS Shared Responsibility Model, the AWS Nitro hypervisor only observes hardware virtualization boundaries (vCPU time, NIC packets, virtual block device IOPS). The OS kernel manages RAM page caches and mounted filesystems internally. To monitor **RAM** and **Disk Free Space**, you **must** install the **Unified CloudWatch Agent** inside the guest OS.

---

## 🛠️ 4. Complete Foundation Setup: Unified CloudWatch Agent on EC2

Follow this production-ready 5-step blueprint to install and configure the Unified CloudWatch Agent on Amazon Linux 2023 / Ubuntu / Windows instances.

### Step 1: Create & Attach the IAM Role (Console & CLI)
Never store static IAM access keys on EC2 instances. Attach an IAM Instance Profile with two AWS-managed policies:
- `CloudWatchAgentServerPolicy` — allows pushing metrics (`cloudwatch:PutMetricData`), writing logs (`logs:PutLogEvents`), and fetching agent config from SSM Parameter Store (`ssm:GetParameter`).
- `AmazonSSMManagedInstanceCore` — enables fleet-wide agent deployment via Systems Manager Run Command and keyless SSH via Session Manager.

**AWS Management Console:**
1. Open **IAM → Roles → Create role**.
2. Select **AWS service** → Use case: **EC2** → Next.
3. Search and attach **`CloudWatchAgentServerPolicy`** and **`AmazonSSMManagedInstanceCore`**.
4. Name the role `EC2-CloudWatch-Unified-Agent-Role` → **Create role**.
5. Open **EC2 → Instances** → select your instance → **Actions → Security → Modify IAM role** → attach `EC2-CloudWatch-Unified-Agent-Role`.

**AWS CLI v2:**
```bash
cat <<'EOF' > ec2-trust-policy.json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "ec2.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF

aws iam create-role \
  --role-name EC2-CloudWatch-Unified-Agent-Role \
  --assume-role-policy-document file://ec2-trust-policy.json

aws iam attach-role-policy \
  --role-name EC2-CloudWatch-Unified-Agent-Role \
  --policy-arn arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy

aws iam attach-role-policy \
  --role-name EC2-CloudWatch-Unified-Agent-Role \
  --policy-arn arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore

aws iam create-instance-profile --instance-profile-name EC2-CloudWatch-Unified-Agent-Profile
aws iam add-role-to-instance-profile \
  --instance-profile-name EC2-CloudWatch-Unified-Agent-Profile \
  --role-name EC2-CloudWatch-Unified-Agent-Role

aws ec2 associate-iam-instance-profile \
  --instance-id i-0123456789abcdef0 \
  --iam-instance-profile Name=EC2-CloudWatch-Unified-Agent-Profile
```

### Step 2: Install the Unified CloudWatch Agent
```bash
# Amazon Linux 2023 / AL2
sudo dnf install -y amazon-cloudwatch-agent

# Ubuntu / Debian
wget https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/amd64/latest/amazon-cloudwatch-agent.deb
sudo dpkg -i -E ./amazon-cloudwatch-agent.deb

# Fleet-wide installation across 100s of EC2 instances via SSM Distributor (Zero SSH!)
aws ssm send-command \
  --document-name "AWS-ConfigureAWSPackage" \
  --targets "Key=tag:Environment,Values=production" \
  --parameters '{"action":["Install"],"name":["AmazonCloudWatchAgent"]}'
```

### Step 3: Create the Agent Configuration (`amazon-cloudwatch-agent.json`)
You can generate a config interactively via:
```bash
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-config-wizard
```
Or deploy a standardized, version-controlled production JSON configuration (recommended for IaC and SSM Parameter Store):

```json
{
  "agent": {
    "metrics_collection_interval": 60,
    "run_as_user": "cwagent"
  },
  "metrics": {
    "namespace": "CWAgent",
    "append_dimensions": {
      "AutoScalingGroupName": "${aws:AutoScalingGroupName}",
      "InstanceId": "${aws:InstanceId}",
      "InstanceType": "${aws:InstanceType}"
    },
    "aggregation_dimensions": [
      ["AutoScalingGroupName"],
      ["InstanceId"]
    ],
    "metrics_collected": {
      "mem": {
        "measurement": ["mem_used_percent", "mem_available_percent"],
        "metrics_collection_interval": 60
      },
      "disk": {
        "measurement": ["disk_used_percent", "disk_inodes_free"],
        "metrics_collection_interval": 60,
        "resources": ["/", "/var", "/data"],
        "ignore_file_system_types": ["sysfs", "devtmpfs", "tmpfs", "squashfs"]
      },
      "swap": {
        "measurement": ["swap_used_percent"],
        "metrics_collection_interval": 60
      },
      "netstat": {
        "measurement": ["tcp_established", "tcp_time_wait"],
        "metrics_collection_interval": 60
      }
    }
  },
  "logs": {
    "logs_collected": {
      "files": {
        "collect_list": [
          {
            "file_path": "/var/log/nginx/error.log",
            "log_group_name": "/prod/web/nginx-error",
            "log_stream_name": "{instance_id}",
            "retention_in_days": 30
          },
          {
            "file_path": "/var/log/messages",
            "log_group_name": "/prod/os/syslog",
            "log_stream_name": "{instance_id}",
            "retention_in_days": 14
          }
        ]
      }
    }
  }
}
```

> [!TIP]
> Notice `"aggregation_dimensions": [["AutoScalingGroupName"], ["InstanceId"]]`! Without `aggregation_dimensions`, CloudWatch creates separate metrics per unique `(ASG, InstanceId, InstanceType, device, fstype, path)` combination — making it impossible to create a single alarm across an entire Auto Scaling Group!

### Step 4: Store in SSM Parameter Store & Start the Agent
```bash
# 1. Push centralized config to SSM Parameter Store (prefix AmazonCloudWatch- is required by default IAM policy)
aws ssm put-parameter \
  --name "AmazonCloudWatch-linux-prod-baseline" \
  --type "String" \
  --value file://amazon-cloudwatch-agent.json \
  --overwrite

# 2. Fetch config & start agent locally on an EC2 host
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config \
  -m ec2 \
  -s \
  -c ssm:AmazonCloudWatch-linux-prod-baseline

# 3. Verify running status
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status

# 4. Or roll out to an entire fleet via SSM Run Command (Zero SSH)
aws ssm send-command \
  --document-name "AmazonCloudWatch-ManageAgent" \
  --targets "Key=tag:Environment,Values=production" \
  --parameters '{"action":["configure"],"mode":["ec2"],"optionalConfigurationSource":["ssm"],"optionalConfigurationLocation":["AmazonCloudWatch-linux-prod-baseline"],"optionalRestart":["yes"]}'
```

### Step 5: Verify Metrics in Console
Navigate to **CloudWatch → All metrics → Custom namespaces → `CWAgent`** → select `AutoScalingGroupName` or `InstanceId` → graph `mem_used_percent` and `disk_used_percent`.

---

## 📡 5. Custom Application Metrics: `PutMetricData` vs. Embedded Metric Format (EMF)

### Method A: Direct `PutMetricData` API (Good for Cron/Scripts/Low Volume)
```bash
aws cloudwatch put-metric-data \
  --namespace "Payments/Production" \
  --metric-name "CheckoutLatencyMs" \
  --dimensions Service=CheckoutAPI,Region=us-east-1 \
  --value 142.5 \
  --unit Milliseconds \
  --storage-resolution 1
```
*(Limits: max 1,000 metric values or 1 MB payload per API call; synchronous network call adds latency to app requests.)*

### Method B: CloudWatch Embedded Metric Format (EMF) — Production Gold Standard
Instead of making blocking HTTP calls to CloudWatch APIs from Lambda or ECS, print a **specially formatted JSON object to `stdout`**. CloudWatch Logs automatically parses it asynchronously and extracts metrics with **zero added application latency** and **zero `PutMetricData` API costs**!

```json
{
  "_aws": {
    "Timestamp": 1730000000000,
    "CloudWatchMetrics": [
      {
        "Namespace": "Payments/Production",
        "Dimensions": [["Service", "PaymentProvider"]],
        "Metrics": [
          { "Name": "CheckoutLatency", "Unit": "Milliseconds", "StorageResolution": 60 },
          { "Name": "PaymentFailures", "Unit": "Count" }
        ]
      }
    ]
  },
  "Service": "CheckoutAPI",
  "PaymentProvider": "Stripe",
  "CheckoutLatency": 118,
  "PaymentFailures": 0,
  "orderId": "ord-998123",
  "customerTier": "enterprise"
}
```
Notice how high-cardinality fields (`orderId`, `customerTier`) remain searchable in **CloudWatch Logs Insights** without exploding metric dimension costs!

---

## 🚨 6. CloudWatch Alarms: States, Missing Data, Anomaly Detection & Composite Alarms

### 6.1 Alarm States & Evaluation Logic
An alarm exists in one of three states:
- **`OK`**: Metric is within the defined threshold.
- **`ALARM`**: Metric breached the threshold for `M` out of `N` consecutive evaluation periods (`DatapointsToAlarm` / `EvaluationPeriods`).
- **`INSUFFICIENT_DATA`**: Alarm just started, metric is not yet available, or too few datapoints exist to evaluate.

**Flapping Prevention (`M out of N`):** Setting `EvaluationPeriods = 5` and `DatapointsToAlarm = 3` (at 1-minute period) fires only if 3 out of the last 5 minutes breach the threshold — eliminating false pages from brief GC pauses.

### 6.2 Missing Data Treatment (Critical Production Choice!)

| Setting | Behavior When Datapoints Are Missing | When to Use |
| :--- | :--- | :--- |
| **`missing`** (Default) | Does not consider missing datapoints when evaluating; if all datapoints in window are missing, transitions to `INSUFFICIENT_DATA`. | Standard continuous metrics (CPU, RDS connections). |
| **`notBreaching`** | Treats missing datapoints as **good (`OK`)**. | **Sparse error metrics** (e.g., `5xxErrors` or Lambda `Errors` that only emit when an error occurs!). Prevents stuck alarms! |
| **`breaching`** | Treats missing datapoints as **bad (`ALARM`)**. | **Dead-man's switch / Heartbeat metrics** (if an agent crashes or host freezes and stops sending metrics, page immediately!). |
| **`ignore`** | Maintains the current alarm state until data resumes. | Maintenance windows or intermittent batch pipelines. |

### 6.3 Alarm Types Compared

| Alarm Type | How It Works | Ideal Production Use Case |
| :--- | :--- | :--- |
| **Static Metric Alarm** | Compares single metric against a fixed number (e.g., `disk_used_percent > 85`). | Hard resource ceilings (disk, memory, queue age, error counts). |
| **Metric Math Alarm** | Evaluates an expression combining up to 10 metrics (e.g., `(m5xx / mTotal) * 100 > 1.0`). | Error-rate percentages (SLIs/SLOs) rather than raw error counts. |
| **Anomaly Detection Alarm** | AWS ML model trains on 2 weeks of historical data to build a dynamic seasonal band (e.g., `2` standard deviations). | Traffic-dependent workloads with daily/weekly peaks (e.g., e-commerce traffic drops at 3 AM shouldn't page, but drops at 2 PM should!). |
| **Composite Alarm** | Combines multiple child alarms using Boolean expressions: `ALARM(HighCPU) AND ALARM(High5xx) AND NOT ALARM(DeploymentInProgress)`. | **Eliminating alert fatigue** — suppresses 50 noisy downstream alerts when a single root-cause outage occurs! |

### 6.4 Production Terraform: Metric Alarm + Composite Alarm + Dashboard
```hcl
resource "aws_sns_topic" "ops_alerts" {
  name              = "prod-critical-alerts"
  kms_master_key_id = "alias/aws/sns"
}

resource "aws_cloudwatch_metric_alarm" "high_disk" {
  alarm_name          = "prod-web-disk-critical"
  alarm_description   = "Root volume disk usage exceeded 85% for 3 of 5 minutes"
  namespace           = "CWAgent"
  metric_name         = "disk_used_percent"
  statistic           = "Average"
  period              = 60
  evaluation_periods  = 5
  datapoints_to_alarm = 3
  threshold           = 85
  comparison_operator = "GreaterThanThreshold"
  treat_missing_data  = "breaching"

  dimensions = {
    AutoScalingGroupName = "prod-web-asg"
    path                 = "/"
  }

  alarm_actions = [aws_sns_topic.ops_alerts.arn]
  ok_actions    = [aws_sns_topic.ops_alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "alb_error_rate" {
  alarm_name          = "prod-alb-5xx-error-rate-high"
  alarm_description   = "ALB 5xx error rate exceeded 1% of total requests"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 3
  datapoints_to_alarm = 2
  threshold           = 1.0
  treat_missing_data  = "notBreaching"

  metric_query {
    id          = "error_rate"
    expression  = "(m_5xx / FILL(m_req, 1)) * 100"
    label       = "5xx Error Rate (%)"
    return_data = true
  }

  metric_query {
    id = "m_5xx"
    metric {
      namespace   = "AWS/ApplicationELB"
      metric_name = "HTTPCode_Target_5XX_Count"
      period      = 60
      stat        = "Sum"
      dimensions  = { LoadBalancer = "app/prod-web-alb/50dc6c495c0c9188" }
    }
  }

  metric_query {
    id = "m_req"
    metric {
      namespace   = "AWS/ApplicationELB"
      metric_name = "RequestCount"
      period      = 60
      stat        = "Sum"
      dimensions  = { LoadBalancer = "app/prod-web-alb/50dc6c495c0c9188" }
    }
  }
}

resource "aws_cloudwatch_composite_alarm" "service_degraded" {
  alarm_name        = "prod-web-service-sev1"
  alarm_description = "SEV-1: Both ALB 5xx rate and disk pressure detected"
  alarm_rule        = "ALARM(\"${aws_cloudwatch_metric_alarm.high_disk.alarm_name}\") AND ALARM(\"${aws_cloudwatch_metric_alarm.alb_error_rate.alarm_name}\")"
  alarm_actions     = [aws_sns_topic.ops_alerts.arn]
}
```

---

## 🖥️ 7. Dashboards, Metrics Insights & Cross-Account Observability (OAM)

### 7.1 CloudWatch Metrics Insights (SQL on Real-Time Metrics)
Query dynamic fleets (like ephemeral Auto Scaling instances) without hardcoding instance IDs:
```sql
SELECT MAX(CPUUtilization)
FROM SCHEMA("AWS/EC2", InstanceId)
GROUP BY InstanceId
ORDER BY MAX() DESC
LIMIT 10
```

### 7.2 Cross-Account Observability Setup (Monitoring Account Pattern)
In multi-account AWS Organizations (Dev, Staging, Prod, Shared Services), SRE teams centralize telemetry into a dedicated **Observability / Monitoring Account** using **CloudWatch Observability Access Manager (OAM)**:

1. **In the Monitoring Account (Console):** Open **CloudWatch → Settings → Monitoring account configuration → Configure**. Define which telemetry to ingest (**Metrics, Logs, Traces, Application Insights**) and authorize your AWS Organization ID (`o-xxxxxxxxxx`).
2. **In each Source Account (or via CloudFormation StackSets):** Open **CloudWatch → Settings → Manage source account configuration → Configure**, paste the Monitoring Account Sink ARN, and select shared resource types.
3. **Result:** Dashboards, Alarms, Logs Insights queries, and X-Ray service maps in the Monitoring Account query all workload accounts seamlessly with **zero extra data duplication cost**!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← Prev Module (10-AWS-Route53-and-CloudFront)](../10-AWS-Route53-and-CloudFront/12-Quick-Revision.md) | [Index](../../../README.md) | [02 - CloudWatch Logs Log Groups Log Streams and Insights →](./02-CloudWatch-Logs-Log-Groups-Log-Streams-and-Insights.md) |
