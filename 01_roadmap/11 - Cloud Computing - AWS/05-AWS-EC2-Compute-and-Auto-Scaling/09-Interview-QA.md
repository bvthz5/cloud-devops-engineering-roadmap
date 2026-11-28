# 09 - Amazon EC2, EBS, ELB & Auto Scaling: Real-Time Interview Q&A

> **Level:** Beginner → Advanced | **Focus:** ALB vs. NLB vs. GWLB, `gp3` vs. `gp2` vs. `io2`, Instance Store vs. EBS, IMDSv2 Security, Placement Groups, Stop vs. Reboot vs. Hibernate, ASG Scaling Policies & Warm Pools, and Spot Resilience.

---

### 🟢 Q1. When would you choose a Network Load Balancer (NLB) over an Application Load Balancer (ALB)? And when do you use Gateway Load Balancer (GWLB)?
**Answer:**
- **ALB (Layer 7 HTTP/HTTPS/gRPC/WebSockets):** Choose for modern web apps & microservices needing **path-based (`/api/*`), host-based (`admin.acme.com`), or header-based routing**, AWS WAF integration, Cognito/OIDC authentication, or routing to **AWS Lambda** targets.
- **NLB (Layer 4 TCP/UDP/TLS):** Choose for **extreme ultra-low latency** & millions of requests/sec, **non-HTTP protocols** (MQTT, gaming UDP, databases, FTP), **static Elastic IP addresses per AZ** (for client firewall whitelisting), preserving original client source IP natively, or backing **AWS PrivateLink** VPC Endpoint Services.
- **GWLB (Layer 3 IP / GENEVE Port 6081):** Choose exclusively for transparently scaling third-party inline **virtual network security appliances** (Palo Alto, Fortinet, Check Point IDS/IPS firewalls).

---

### 🟢 Q2. Why should almost every team migrate legacy `gp2` EBS volumes to `gp3` immediately?
**Answer:**
1. **20% Lower Storage Cost:** `gp3` costs `$0.08/GB-month` vs. `$0.10/GB-month` for `gp2`.
2. **Decoupled Baseline Performance:** `gp2` ties IOPS to volume size (`3 IOPS/GB`), forcing teams to over-provision huge 1 TB volumes just to get 3,000 IOPS. `gp3` gives **3,000 IOPS and 125 MB/s FREE** even on a tiny 20 GB volume, and lets you scale up to 16,000 IOPS / 1,000 MB/s independently!
3. **Zero Downtime:** You can convert `gp2` → `gp3` live online via `aws ec2 modify-volume` without detaching or rebooting!

---

### 🟡 Q3. What happens to data on an EBS Volume vs. an Instance Store Volume during a Reboot, Stop, and Terminate?
**Answer:**
- **Reboot:** Both **EBS** and **Instance Store** preserve all data (same physical host!).
- **Stop / Start:** **EBS** preserves all data (though any non-EIP Public IP changes!). **Instance Store is PERMANENTLY WIPED** because stopping releases the physical host server.
- **Terminate:** **Instance Store** is wiped. Root **EBS** volume is deleted by default (`DeleteOnTermination=true`), whereas secondary attached EBS volumes are **kept by default** (`DeleteOnTermination=false`) unless explicitly overridden!

---

### 🟡 Q4. How do you encrypt an existing unencrypted EBS root volume or share an encrypted AMI with another AWS Account?
**Answer:**
- **Encrypting an Unencrypted EBS Volume:** You cannot toggle encryption in-place. Instead: **Create Snapshot** → **Copy Snapshot with KMS Encryption Enabled** → **Create New Encrypted Volume from Copied Snapshot** → swap onto EC2.
- **Sharing an Encrypted AMI Cross-Account:** Re-encrypt the AMI using a **Customer Managed KMS Key (CMK)** (default `aws/ebs` keys CANNOT be shared!), add Account B to the **CMK Key Policy**, and share the AMI's launch permissions with Account B.

---

### 🟡 Q5. Explain the difference between IMDSv1 and IMDSv2. What attack does IMDSv2 defeat?
**Answer:** **IMDSv1** exposes EC2 instance metadata and temporary IAM Role credentials at `http://169.254.169.254` via simple stateless `GET` requests—making it a prime target for **SSRF (Server-Side Request Forgery)** vulnerabilities (famously exploited in major cloud breaches!). **IMDSv2** enforces a session-oriented two-step handshake requiring a **`PUT` request** with a TTL header to generate an ephemeral session token that cannot be passed through standard HTTP `GET` redirects or open reverse proxies—eliminating almost all SSRF credential theft vectors.

---

### 🟡 Q6. Compare the 3 EC2 Placement Groups and give an exact workload for each.
**Answer:**
1. **Cluster Placement Group:** Packs instances onto adjacent hardware inside **1 AZ** for non-blocking 100 Gbps+ networking and lowest latency → **HPC, ML training clusters**.
2. **Spread Placement Group:** Isolates every instance onto completely distinct physical racks/power (**max 7 instances per AZ**) → **Small critical quorum/primary-secondary nodes**.
3. **Partition Placement Group:** Groups hundreds of instances into up to **7 rack-isolated partitions per AZ**, exposing partition numbers via metadata → **Apache Kafka, Hadoop HDFS, Cassandra, HBase**.

---

### 🔴 Q7. Why does an ALB sometimes return intermittent `502 Bad Gateway` errors under heavy load even when backend Node.js/Nginx instances are completely healthy?
**Answer:** Classic **HTTP Keep-Alive Timeout Race Condition**! By default, an ALB's idle connection timeout is **60 seconds**, whereas Node.js defaults `server.keepAliveTimeout` to **5 seconds** (and Apache/Gunicorn often default to 5–15 seconds). If the backend closes an idle TCP connection at the exact millisecond the ALB reuses that pooled socket to forward a new client request, the backend replies with a TCP `RST` and the ALB immediately returns HTTP **`502 Bad Gateway`**.
- **Fix:** Always configure backend web server keep-alive timeouts **strictly higher** than the ALB idle timeout (e.g., `ALB = 60s`, `Backend keepAliveTimeout = 65s`, `headersTimeout = 66s`).

---

### 🟡 Q8. Compare Auto Scaling Group Dynamic Scaling (Target Tracking) vs. Predictive Scaling vs. Scheduled Scaling.
**Answer:**
- **Target Tracking (Default Best Practice):** Maintains a key metric (e.g., `ALBRequestCountPerTarget = 800` or `AvgCPU = 50%`) automatically—like a home thermostat.
- **Scheduled Scaling:** Pre-scales capacity ahead of strictly predictable events (e.g., scale to 20 nodes at 8:55 AM before the 9:00 AM stock market open).
- **Predictive Scaling:** Uses Machine Learning trained on up to 14 days of historical CloudWatch patterns to forecast recurring daily/weekly traffic surges and launch instances **proactively** before load hits (ideal when combined with Target Tracking!).

---

### 🔴 Q9. How do Auto Scaling Lifecycle Hooks and Connection Draining (Deregistration Delay) work together to guarantee zero dropped requests during scale-in?
**Answer:**
1. **ALB Deregistration Delay (default 300s):** When ASG selects an instance to terminate, ALB stops routing *new* requests to it while allowing *in-flight* HTTP requests to finish cleanly before closing sockets.
2. **ASG Lifecycle Hooks (`autoscaling:EC2_INSTANCE_TERMINATING`):** Pauses termination in a `Terminating:Wait` state (up to 48 hours) and emits an EventBridge event so a script/Lambda/SSM command can flush buffered logs to S3, gracefully drain long-running background queue workers, or deregister from Consul—before calling `complete-lifecycle-action` to allow termination.

---

### 🔴 Q10. Why is ALB Cross-Zone Load Balancing FREE while NLB Cross-Zone Load Balancing is disabled by default and billed?
**Answer:**
- **ALB:** Cross-Zone Load Balancing is **always ON** and **AWS waives inter-AZ data transfer fees** between ALB nodes and targets across AZs, ensuring even traffic distribution even if AZ-a has 2 targets and AZ-b has 8 targets.
- **NLB:** Cross-Zone Load Balancing is **OFF by default** to maximize ultra-low zonal latency and avoid cross-AZ transfer bills (`$0.01/GB` each way). If you enable it on NLB, standard regional inter-AZ transfer charges apply—so always keep equal numbers of targets per AZ behind an NLB!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
