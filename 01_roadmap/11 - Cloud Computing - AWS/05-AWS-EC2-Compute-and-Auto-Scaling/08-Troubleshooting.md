# 08 - Troubleshooting EC2, EBS, ALB & Auto Scaling Issues

> **Focus:** Diagnosing ALB `502`/`503`/`504` errors, infinite ASG launch-terminate loops, EC2 1/2 Status Check failures, User Data script silent failures, full root EBS volume recovery, and T-series CPU credit throttling.

---

## 🩺 1. Decoding ALB HTTP 5xx Error Codes (Instant Triage Table)

| ALB HTTP Error | Exact Meaning | Top 3 Root Causes & Instant Fixes |
| :---: | :--- | :--- |
| **`502 Bad Gateway`** | ALB connected to EC2, but received an invalid/malformed HTTP response or premature TCP RST. | 1. App crashed mid-request (OOM killer).<br>2. **Keep-Alive Race Condition:** Backend app `keepalive_timeout` (e.g., Node.js default 5s!) is **shorter** than ALB idle timeout (60s) → **Set app keep-alive > 65 seconds!**<br>3. Response headers exceeded 16 KB. |
| **`503 Service Unavailable`** | Target Group has **ZERO healthy instances** (or targets overloaded). | 1. Target Group health check path (`/health`) returns `404`/`301`/`500` instead of `200`.<br>2. EC2 Security Group does not allow inbound app port from the **ALB Security Group**.<br>3. App listening on `127.0.0.1` instead of `0.0.0.0`. |
| **`504 Gateway Timeout`** | ALB waited longer than its **Idle Timeout (default 60s)** for EC2 to respond. | 1. Slow SQL query or backend deadlock (>60s).<br>2. **EC2 Security Group blocks ALB** (packets silently dropped → timeout!).<br>3. NACL blocks return ephemeral ports `1024–65535`. |

---

## 🔧 2. Top 6 EC2, EBS & Auto Scaling Operational Failures

### 1. Auto Scaling Group Infinite "Launch → Unhealthy → Terminate" Loop
- **Symptom:** ASG launches a brand-new EC2 instance, waits 3 minutes, marks it `Unhealthy`, terminates it, and repeats forever.
- **Root Cause:**
  1. **Health Check Grace Period too short:** App takes 4 minutes to boot (`cloud-init` / JVM startup), but ASG `HealthCheckGracePeriod` is set to 60 seconds—so ASG kills the instance before Nginx even starts!
  2. **Wrong Health Check Path/Code:** Health check pings `/` which redirects HTTP `301` to HTTPS, while Target Group strictly expects `200`.
  3. **Health Check Type Mismatch:** If `HealthCheckType = EC2` instead of `ELB`, ASG won't replace an instance whose Nginx crashed even though the Linux VM is still running!
- **Fix:** Inspect ASG Activity History (`aws autoscaling describe-scaling-activities --auto-scaling-group-name <asg>`), increase `HealthCheckGracePeriod` to `300s`, and expose a dedicated lightweight `/healthz` endpoint returning `200 OK`.

### 2. EC2 `1/2 Checks Passed` (System Status Check vs. Instance Status Check)
- **System Status Check Failed (Underlying AWS Physical Host Issue):** Hardware failure, host network loss, or power failure.
  - **Fix:** **Stop and Start** the EC2 instance (NOT Reboot!). Stopping and starting migrates your EC2 instance to a brand-new healthy physical host server (or enable **EC2 Auto Recovery** CloudWatch alarm).
- **Instance Status Check Failed (Your Guest OS / Kernel Issue):** Corrupted `/etc/fstab` mount, exhausted memory/CPU, bad kernel update, or misconfigured network interface inside Linux/Windows.
  - **Fix:** Inspect **EC2 Serial Console** or **Get System Log (`aws ec2 get-console-output --instance-id i-xxxx`)** to see the exact Linux kernel panic or `fstab` boot hang!

### 3. Locked Out of EC2 Due to Full Root EBS Volume (100% Disk Full) or Broken `/etc/fstab`
- **Symptom:** SSH fails, `sshd` crashes, or instance hangs at emergency boot prompt after editing `/etc/fstab`.
- **Rescue Playbook (Works Every Time!):**
  1. **Stop** the broken EC2 instance (`i-broken`).
  2. **Detach** its root EBS volume (`/dev/xvda`) and **Attach** it as a secondary data volume (`/dev/sdf`) to a healthy **Rescue EC2 instance in the SAME AZ**.
  3. Mount it on the Rescue instance (`sudo mount -o nouuid /dev/nvme1n1p1 /mnt/rescue`), delete runaway `/mnt/rescue/var/log/*` files or fix `/mnt/rescue/etc/fstab`!
  4. `sudo umount /mnt/rescue`, detach from Rescue, re-attach back to `i-broken` as `/dev/xvda`, and **Start** `i-broken`!

### 4. EC2 User Data Script Never Ran (or Silently Failed)
- **Symptom:** You launched an instance with a User Data Bash script to install Nginx, yet port 80 isn't listening.
- **Root Cause:** Syntax error, missing `#!/bin/bash` shebang on line 1, no outbound internet route (private subnet without NAT Gateway), or expecting User Data to rerun on Stop/Start (by default **User Data runs ONLY ONCE at initial instance launch!**).
- **Fix:** Inspect exact stdout/stderr of User Data inside the instance:
  ```bash
  sudo cat /var/log/cloud-init-output.log
  sudo cat /var/log/cloud-init.log
  ```

### 5. Sudden Severe CPU Slowdown on `t2` / `t3` Instances
- **Symptom:** App response time jumps from 40 ms to 3,000 ms at the exact same time every afternoon.
- **Root Cause:** CloudWatch metric **`CPUCreditBalance`** dropped to **`0`** on a `Standard`-mode burstable instance, throttling CPU down to 10–20% baseline (or accruing unexpected surplus credit charges in `Unlimited` mode!).
- **Fix:** Check `CPUCreditBalance` & `CPUSurplusCreditBalance` in CloudWatch; right-size to a fixed-performance **`m7g` / `c7g`** instance.

### 6. `Permission denied (publickey)` or `Unprotected private key file` on SSH
- **Symptom:** SSH rejects `.pem` key immediately.
- **Fix:**
  1. Fix key file permissions (`chmod 400 my-key.pem`).
  2. Verify the **correct OS default username**:
     - Amazon Linux 2 / 2023 / RHEL → **`ec2-user`**
     - Ubuntu → **`ubuntu`**
     - Debian → **`admin`**
     - CentOS → **`centos`**
  3. Better yet: use **AWS Systems Manager (SSM) Session Manager** (`aws ssm start-session --target i-xxxx`)—no SSH keys or port 22 needed!

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
