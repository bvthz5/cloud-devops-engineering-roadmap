# 08 - Troubleshooting AWS VPC Connectivity, Routing & Firewall Failures

> **Focus:** Systematic packet-path debugging: Private subnet egress failures, Public EC2 timeouts, the NACL Ephemeral Port trap, Security Group vs. NACL conflicts, VPC Reachability Analyzer, Peering DNS resolution, and Flow Logs forensics.

---

## 🩺 1. Top 7 Real-World VPC Connectivity Failures & Exact Fixes

### 1. Private Subnet EC2 Cannot Download OS Patches (`yum`/`apt` Hangs)
- **Symptom:** Running `curl https://google.com` or `dnf update` inside a private EC2 instance hangs until timeout.
- **Root Cause Checklist (Check in Order):**
  1. **Private Route Table** is missing `0.0.0.0/0 → nat-xxxx` (or points to a deleted `blackhole` NAT Gateway).
  2. **NAT Gateway Placement Mistake:** Someone mistakenly placed the NAT Gateway inside the **Private Subnet** instead of a **Public Subnet** with an `0.0.0.0/0 → igw-xxxx` route!
  3. **Outbound Security Group** on EC2 removed the default `0.0.0.0/0 All Traffic` egress rule (blocking port 443/80).
  4. **NACL Outbound/Inbound** blocks return ephemeral TCP ports (`1024–65535`).

### 2. Public Subnet EC2 Cannot Be Reached via HTTP/SSH (`Connection Timed Out`)
- **Symptom:** Instance is in a "public" subnet, yet browser/SSH times out (`Connection timed out`, NOT `Connection refused`).
- **Root Cause Checklist:** *(Remember: `Timeout` = Firewall/Routing drop; `Connection refused` = Packet reached EC2, but nginx/sshd isn't listening!)*
  1. **No Public IPv4 / Elastic IP** assigned to the EC2 instance's ENI.
  2. **Subnet Route Table** lacks `0.0.0.0/0 → igw-xxxx` (a subnet is only truly "public" if its route table routes to an IGW!).
  3. **Security Group Inbound** missing TCP `443`/`80` or `22` from your current public IP (`curl checkip.amazonaws.com`).
  4. **VPC has no IGW attached** or OS-level firewall (`ufw` / `firewalld`) is blocking traffic inside Linux.

### 3. The Classic NACL Ephemeral Port Trap (Stateless Return Traffic Dropped!)
- **Symptom:** Engineer creates a custom Network ACL allowing Inbound TCP `443` and Outbound TCP `443`, and suddenly ALL HTTPS traffic breaks completely!
- **Root Cause:** Unlike Security Groups (stateful), **NACLs are stateless**. When a browser connects to port `443`, its client socket uses a random **ephemeral source port (`1024–65535`)**. The server sends return packets *back* to that ephemeral port—which the custom NACL drops unless explicitly allowed outbound!
- **Fix:** Allow Outbound TCP **`1024–65535`** (and Inbound TCP `1024–65535` if the subnet initiates outbound calls like `apt update` or API calls).

### 4. VPC Peering Is `Active`, Yet Ping/Connections Fail Between VPC A & VPC B
- **Symptom:** Peering status says `Active`, Security Groups allow traffic, yet pings time out.
- **Root Cause:**
  1. **Missing Return Route (Asymmetric Routing):** VPC A's route table has `10.2.0.0/16 → pcx-xxxx`, but VPC B's route table forgot `10.1.0.0/16 → pcx-xxxx`!
  2. **Transitive Routing Attempt:** VPC A is peered to VPC B, and VPC B is peered to VPC C, so an engineer tries routing A → C via B. **VPC Peering is strictly non-transitive!** (Use **AWS Transit Gateway** instead.)
  3. **Private DNS Resolution Disabled:** Resolving an RDS or EC2 hostname across peered VPCs returns a public IP instead of private IP until **`AllowDnsResolutionFromRemoteVpc`** is enabled on BOTH sides of the peering connection.

### 5. Subnet Exhausted: `InsufficientFreeAddressesInSubnet`
- **Symptom:** EKS pods fail to schedule or Auto Scaling cannot launch EC2 instances with `InsufficientFreeAddressesInSubnet`.
- **Root Cause:** Subnet CIDR was sized too small (e.g., `/26` = only 59 usable IPs after AWS's 5 reserved IPs), or EKS VPC CNI warm-IP pools consumed all available IPs.
- **Fix:** You **cannot resize an existing subnet**. Either add a **Secondary CIDR block** (`100.64.0.0/16` RFC 6598 CGNAT space is popular for EKS Pods!) to the VPC and create larger new subnets, or enable **VPC CNI Prefix Delegation** + IPv6.

### 6. Custom Firewall / NAT Instance Drops Forwarded Packets
- **Symptom:** Packets arrive at a Palo Alto / Fortinet / NAT EC2 appliance, appear in `tcpdump`, but never exit to the destination subnet.
- **Root Cause:** EC2's default **`Source/Destination Check`** is enabled, causing the AWS Nitro hypervisor to silently drop any packet where the EC2 instance's own IP is neither the source nor final destination.
- **Fix:**
  ```bash
  aws ec2 modify-instance-attribute --instance-id i-0123456789abcdef0 --no-source-dest-check
  ```

### 7. Cross-AZ Asymmetric Inspection Drop on Transit Gateway + Network Firewall
- **Symptom:** 50% of connections routed through an Inspection VPC via Transit Gateway fail randomly.
- **Root Cause:** Outbound packet enters Firewall in AZ-1, but return packet routes to Firewall in AZ-2 (which has no TCP state for the connection and drops it!).
- **Fix:** Enable **Appliance Mode** on the Inspection VPC's Transit Gateway Attachment (`aws ec2 modify-transit-gateway-vpc-attachment --options ApplianceModeSupport=enable`).

---

## 🔍 2. AWS VPC Reachability Analyzer (Your Secret Weapon!)

Never guess which Route Table, SG, or NACL is dropping packets! **AWS VPC Reachability Analyzer** statically traces the exact virtual network path hop-by-hop (without even sending live packets) and pinpoints the exact blocking rule ID in seconds:

```bash
# 1. Create a reachability path from an EC2 instance to an Internet Gateway (or another EC2/RDS ENI)
PATH_ID=$(aws ec2 create-network-insights-path \
  --source i-0123456789abcdef0 \
  --destination igw-0abcdef1234567890 \
  --protocol tcp \
  --destination-port 443 \
  --query 'NetworkInsightsPath.NetworkInsightsPathId' --output text)

# 2. Run the analysis
ANALYSIS_ID=$(aws ec2 start-network-insights-analysis \
  --network-insights-path-id "$PATH_ID" \
  --query 'NetworkInsightsAnalysis.NetworkInsightsAnalysisId' --output text)

# 3. Inspect exact hop-by-hop result (Reachable = true/false + exact blocking SG/NACL/Route!)
aws ec2 describe-network-insights-analyses \
  --network-insights-analysis-ids "$ANALYSIS_ID" \
  --query 'NetworkInsightsAnalyses[0].{Reachable:NetworkPathFound, Explanations:Explanations[].ExplanationCode}'
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
