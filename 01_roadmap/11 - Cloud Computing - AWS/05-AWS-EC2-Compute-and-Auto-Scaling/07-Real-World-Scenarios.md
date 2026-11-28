# 07 - Real-World Scenarios: Production EC2, ALB & Auto Scaling Architectures

> **Focus:** Four high-impact production compute designs: Resilient 70% Spot + 30% On-Demand Mixed ASG, Zero-Downtime Rolling Deployments with ASG Instance Refresh, Ultra-Fast Scale-Out with Warm Pools, and High-Availability Single-Node Legacy Stateful Apps.

---

## 💰 Scenario 1: Cutting Compute Bills by 65% with a Resilient Spot + On-Demand Mixed ASG

### The Problem
A SaaS analytics startup spends **`$24,000/month`** running 40 stateless `m6i.xlarge` On-Demand API instances behind an Application Load Balancer across 3 AZs. Leadership demands cutting compute spend in half without sacrificing 99.99% uptime.

### The Production Architecture (Mixed Instances Policy)
```text
                         [Application Load Balancer (ALB)]
                                         │
          ┌──────────────────────────────┴──────────────────────────────┐
          │          Auto Scaling Group (3 AZs, Min=6, Max=60)          │
          │                                                             │
          │  • Base On-Demand Capacity: 4 instances (Guaranteed floor!) │
          │  • Above Base Split: 30% On-Demand / 70% Spot Instances     │
          │  • Allocation Strategy: price-capacity-optimized            │
          │  • Instance Pool Diversity (6 pools across 3 AZs = 18 pools):
          │    [m7g.xlarge, m6g.xlarge, c7g.2xlarge, m6i.xlarge, m6a.xlarge]
          │  • Capacity Rebalancing: ENABLED (proactively replaces Spot │
          │    BEFORE the 2-minute interruption notice arrives!)        │
          └─────────────────────────────────────────────────────────────┘
```

### Why This Design Achieves 99.99% Availability on Spot
1. **Guaranteed On-Demand Floor (`on_demand_base_capacity = 4`):** Even in an unprecedented regional Spot crunch, baseline capacity never drops to zero.
2. **`price-capacity-optimized` Strategy:** AWS continuously picks the deepest Spot pools with the lowest interruption probability at the best price.
3. **Capacity Rebalancing:** When AWS detects a Spot instance is at elevated risk of reclamation, the ASG launches a fresh replacement *before* draining and terminating the threatened node—eliminating dropped requests!
4. **Result:** Monthly compute spend drops from `$24,000` to **`~$7,900/month` (67% savings)** with zero customer-facing downtime.

---

## 🔄 Scenario 2: Zero-Downtime Rolling AMI Upgrades via ASG Instance Refresh

### The Problem
Security publishes a critical Linux kernel patch every week. Baking a new Golden AMI via Packer is automated, but manually terminating old EC2 instances one-by-one across 20 Auto Scaling Groups is error-prone and risks outages.

### The Solution: ASG Instance Refresh + Canary Checkpoints
1. Update the **Launch Template** default version to the new Packer Golden AMI ID.
2. Trigger **Auto Scaling Instance Refresh**:
   - **`MinHealthyPercentage = 90` & `MaxHealthyPercentage = 110`** (launches new healthy nodes BEFORE terminating old nodes, maintaining full capacity!).
   - **Checkpoints (`[20, 50, 100]`):** Pauses for 10 minutes after upgrading 20% of the fleet while CloudWatch alarms monitor HTTP `5xx` error rates—if an alarm breaches, **Auto-Rollback** automatically reverts the fleet to the previous Launch Template version!

```bash
aws autoscaling start-instance-refresh \
  --auto-scaling-group-name prod-api-asg \
  --strategy Rolling \
  --preferences '{
    "MinHealthyPercentage": 90,
    "InstanceWarmup": 120,
    "AutoRollback": true,
    "AlarmSpecification": { "Alarms": ["prod-alb-5xx-alarm"] }
  }'
```

---

## ⚡ Scenario 3: Eliminating 8-Minute Cold-Start Lag with ASG Warm Pools

### The Problem
A Java/Spring Boot enterprise billing engine takes **7 minutes** to boot, download a 12 GB ML model artifact from S3, and warm JVM caches before passing ALB health checks. During sudden flash sales, standard Auto Scaling launches instances too slowly, causing HTTP `503` overload errors.

### The Solution: Auto Scaling Warm Pools (Pre-Initialized Stopped Instances!)
- Configure an **ASG Warm Pool** of 6 pre-initialized instances kept in the **`Stopped`** (or **`Hibernated`**) state.
- Because the OS boot, 12 GB S3 download, and initialization already ran once before stopping, you pay **only `$0.08/GB` for EBS storage (`$0` compute hourly fee!)**.
- When traffic spikes, ASG simply **starts** a Warm Pool instance—cutting scale-out readiness from **7 minutes down to ~35 seconds**!

---

## 🛡️ Scenario 4: High-Availability Single-Node Legacy Stateful Server (ASG Size = 1)

### The Problem
A legacy commercial licensing server cannot run Active-Active (strictly 1 node allowed at a time) and requires a fixed Elastic IP, yet must self-heal automatically if the underlying EC2 host or Availability Zone fails.

### The Solution: Self-Healing Auto Scaling Group (`Min=1, Desired=1, Max=1`)
1. Deploy the EC2 instance inside a Multi-AZ **Auto Scaling Group (`Min=1, Desired=1, Max=1`)**.
2. Store persistent state on **Amazon EFS** (Multi-AZ POSIX filesystem) or mount an EBS volume from the latest snapshot via User Data; re-associate the fixed **Elastic IP** on boot using an IAM Instance Profile (`ec2:AssociateAddress`).
3. If the host hardware fails, ASG automatically detects the failed status check and launches a fresh healthy replacement in another AZ within 2–3 minutes with zero manual pager wakeups!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Auto Scaling Groups ASG Target Tracking and Predictive Scaling](./06-Auto-Scaling-Groups-ASG-Target-Tracking-and-Predictive-Scaling.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
