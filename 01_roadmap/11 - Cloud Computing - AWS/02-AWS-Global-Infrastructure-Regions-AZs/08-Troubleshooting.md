# 08 - Troubleshooting Cross-Region Latency, AZ Degradation & Global Infrastructure Issues

> **Focus:** Diagnosing cross-region network latency spikes, single-AZ gray failures (Zonal Shift), AZ ID mismatches across accounts, Direct Connect MTU black-holing, Route 53 routing loops, and opt-in region errors.

---

## 🩺 1. Top 6 Global Infrastructure Issues & Production Resolutions

### 1. High Cross-Region Latency & Packet Loss Spikes
- **Symptom:** Inter-service RPC latency between `us-east-1` and `eu-west-1` jumps erratically from ~75 ms to 240+ ms with TCP retransmissions.
- **Root Cause:** Workloads are communicating over **public IP addresses across the public internet** (subject to ISP BGP detours and peering congestion) rather than AWS's private global fiber backbone.
- **Fix:**
  - Establish **Inter-Region VPC Peering** or **AWS Transit Gateway Inter-Region Peering**—all traffic traverses AWS's encrypted private fiber backbone with deterministic latency.
  - For external end-user TCP/UDP traffic entering AWS, place **AWS Global Accelerator** in front of ALBs/NLBs to pull users onto the AWS backbone at the closest Edge PoP.

### 2. Single Availability Zone "Gray Failure" (Partial 504 Timeouts)
- **Symptom:** Exactly ~33% of requests to a 3-AZ Application Load Balancer return HTTP `504 Gateway Timeout` or elevated P99 latency while EC2 status checks still appear green ("gray failure").
- **Root Cause:** Localized power, packet-loss, or underlying storage degradation inside one Availability Zone (e.g., `us-east-1a`).
- **Fix:** Evacuate traffic from the impaired AZ immediately using **Amazon Route 53 Application Recovery Controller (ARC) Zonal Shift** (preferred) or remove the degraded AZ subnet from the ALB:
  ```bash
  # Option A (Recommended): Trigger ARC Zonal Shift away from impaired AZ ID (use1-az1)
  aws arc-zonal-shift start-zonal-shift \
    --resource-identifier arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/prod-alb/abcdef123456 \
    --away-from use1-az1 \
    --expires-in 1h \
    --comment "Evacuating elevated 504s in use1-az1"

  # Option B (Manual Fallback): Detach impaired AZ subnet from ALB directly
  aws elbv2 set-subnets \
    --load-balancer-arn arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/prod-alb/abcdef123456 \
    --subnets subnet-az-1b subnet-az-1c
  ```

### 3. Unexpected Cross-AZ Data Transfer Bills (`$0.02/GB` Round-Trip) in Multi-Account VPC Sharing
- **Symptom:** Two microservices deployed in separate AWS accounts were both placed in `us-east-1a`, yet latency is higher than expected and Cost Explorer shows massive `RegionalDataTransfer-In/Out-Bytes` charges.
- **Root Cause:** AWS randomizes **AZ Names** (`us-east-1a`) independently per AWS Account! Account A's `us-east-1a` might physically map to `use1-az2`, whereas Account B's `us-east-1a` maps to `use1-az4`.
- **Fix:** Always align cross-account deployments using the **immutable AZ ID (`ZoneId`)**:
  ```bash
  aws ec2 describe-availability-zones --region us-east-1 \
    --query "AvailabilityZones[].[ZoneName,ZoneId]" --output table
  ```

### 4. MTU Mismatch Across AWS Direct Connect or VPN (Black-Hole Packet Drops)
- **Symptom:** Small ICMP `ping` packets and SSH handshakes succeed, but TLS handshakes, large HTTP payloads, or database syncs hang indefinitely.
- **Root Cause:** EC2 interfaces default to **Jumbo Frames (`MTU 9001`)** inside a VPC, whereas standard internet VPN tunnels (`MTU 1420`–`1436`) or standard Direct Connect VIFs (`MTU 1500`) drop oversized frames silently if Path MTU Discovery (PMTUD) ICMP "Fragmentation Needed" messages are blocked by firewalls.
- **Fix:**
  ```bash
  # Test maximum non-fragmented payload size (Linux: -M do sets DF bit; 1472 + 28 IP/ICMP = 1500 MTU)
  ping -c 4 -M do -s 1472 <destination-ip>

  # Standardize MTU or configure TCP MSS clamping on router / host
  sudo ip link set dev eth0 mtu 1500
  ```

### 5. `InsufficientInstanceCapacity` When Launching EC2 in a Specific AZ
- **Symptom:** Auto Scaling Group or `aws ec2 run-instances` fails with `InsufficientInstanceCapacity: We currently do not have sufficient m6i.xlarge capacity in the Availability Zone you requested`.
- **Root Cause:** Temporary physical hardware exhaustion for that specific instance family in that single AZ.
- **Fix:**
  - Distribute Auto Scaling Groups across **at least 3 AZs** using **Mixed Instance Policies** (`m6i.xlarge`, `m6a.xlarge`, `m7i.xlarge`) with `capacity-optimized` allocation.
  - For guaranteed mission-critical events (e.g., Black Friday), reserve capacity upfront with **On-Demand Capacity Reservations (ODCR)**.

### 6. Route 53 Failover Does Not Trigger During a Regional Outage
- **Symptom:** Primary region (`us-east-1`) fails, but DNS continues returning the dead endpoint for hours.
- **Root Cause:**
  1. No **Route 53 Health Check** attached to the Primary Failover record, or `Evaluate Target Health` was left disabled on an Alias record.
  2. DNS **TTL** was set too high (e.g., `86400` seconds), causing recursive ISP resolvers to cache the dead IP.
- **Fix:** Set Failover record TTL to **60 seconds**, enable **Evaluate Target Health** on ALB/CloudFront Aliases, and test failover regularly during Game Days.

---

## 🔍 2. Global Health & Diagnostic Tools

| Tool / Command | Purpose |
| :--- | :--- |
| **AWS Health Dashboard** (`health.aws.amazon.com`) | Account-specific & global real-time service outage notifications. |
| **Amazon CloudWatch Network Monitor / Internet Monitor** | Visualizes ISP-level latency and packet loss between global end-user cities and your AWS Regions/CloudFront. |
| `mtr --report --tcp -P 443 <endpoint>` | Combined traceroute + continuous packet-loss profiler per network hop. |
| `aws ec2 describe-availability-zones --all-availability-zones` | Lists standard AZs, Local Zones, Wavelength Zones, and opt-in states. |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
