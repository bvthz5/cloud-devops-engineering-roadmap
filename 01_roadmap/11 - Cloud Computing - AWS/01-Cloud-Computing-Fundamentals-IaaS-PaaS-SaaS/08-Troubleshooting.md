# 08 - Troubleshooting AWS Account Setup, CLI, Credentials & API Errors

> **Focus:** Diagnosing and resolving AWS SigV4 clock drift, expired STS/SSO tokens, IAM AccessDenied errors, wrong-region resource ghosts, Billing Alarm misconfigurations, and corporate proxy / TLS endpoint failures.

---

## 🩺 1. Top 8 AWS Foundation & API Errors with Root Causes & Fixes

### 1. `RequestTimeTooSkewed` / `SignatureDoesNotMatch`
- **Symptom:** AWS CLI or SDK calls suddenly fail with HTTP `403 Forbidden` and message: *"The difference between the request time and the current time is too large."*
- **Root Cause:** AWS Signature Version 4 (SigV4) embeds the client's UTC timestamp inside the cryptographic HMAC-SHA256 signature to prevent replay attacks. If the local OS clock (common inside WSL2, VirtualBox, or hibernated laptops) drifts by **> 5 minutes** from NTP time, AWS rejects every request.
- **Fix:**
  ```bash
  # Linux (chrony / systemd-timesyncd)
  sudo chronyd -q 'server pool.ntp.org iburst'
  # WSL2 (resync hardware clock from host)
  sudo hwclock -s
  # Windows PowerShell (Run as Administrator)
  w32tm /resync /force
  ```

### 2. `ExpiredTokenException: The security token included in the request is expired`
- **Symptom:** CLI commands that worked an hour ago start throwing `ExpiredTokenException` or `Error loading SSO Token`.
- **Root Cause:** Temporary STS credentials from `aws sso login`, `sts:AssumeRole`, or MFA sessions have a strict maximum lifetime (default **1 hour**, configurable up to 12 hours).
- **Fix:**
  ```bash
  # Refresh IAM Identity Center (SSO) session
  aws sso login --profile dev-admin

  # Check if stale environment variables are overriding your profile!
  env | grep -i AWS
  unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
  aws sts get-caller-identity --profile dev-admin
  ```

### 3. `AccessDeniedException` / `UnauthorizedOperation` (Encoded Authorization Failure)
- **Symptom:** EC2 or IAM API calls fail with `You are not authorized to perform this operation. Encoded authorization failure message: x89aBc...`
- **Root Cause:** Missing Allow statement in an Identity Policy, an **Explicit Deny** in an AWS Organizations SCP, a Permission Boundary cap, or a Resource Policy restriction (e.g., S3 Bucket Policy).
- **Fix:** Decode the exact failing action, principal, resource, and policy condition:
  ```bash
  aws sts decode-authorization-message \
    --encoded-message "<paste-encoded-string>" \
    --query DecodedMessage --output text | jq .
  ```

### 4. `Could not connect to the endpoint URL` / TLS Certificate Verification Failed
- **Symptom:** `ConnectTimeoutError` or `SSLError: [SSL: CERTIFICATE_VERIFY_FAILED]` when running any `aws` command from a corporate network or private EC2 subnet.
- **Root Cause:**
  1. Misspelled region name (e.g., `us-east1` instead of `us-east-1`).
  2. Private subnet has no NAT Gateway or VPC Interface Endpoint, or outbound Security Group blocks TCP `443`.
  3. Corporate SSL-inspecting proxy replaces AWS's TLS certificate with an internal enterprise CA.
- **Fix:**
  ```bash
  # 1. Verify DNS & TCP 443 reachability to the regional endpoint
  curl -v https://sts.us-east-1.amazonaws.com

  # 2. If behind a corporate TLS-inspection proxy, supply the corporate CA bundle
  export AWS_CA_BUNDLE=/path/to/corporate-root-ca.pem
  export HTTPS_PROXY=http://proxy.corp.local:8080
  ```

### 5. "My EC2 Instance / S3 Cost Disappeared!" (Wrong Region Syndrome)
- **Symptom:** You launched an instance or RDS database yesterday, see charges on your bill, yet the EC2 Console shows `0 running instances`.
- **Root Cause:** EC2, VPC, RDS, and Lambda consoles only display resources inside the **currently selected Region** in the top-right dropdown.
- **Fix:**
  - **Console:** Open **AWS Resource Groups → Tag Editor**, select **All regions** and **All supported resource types** → **Search resources**.
  - **CLI (Scan running EC2 instances across all regions):**
    ```bash
    for region in $(aws ec2 describe-regions --query 'Regions[].RegionName' --output text); do
      instances=$(aws ec2 describe-instances --region "$region" \
        --filters "Name=instance-state-name,Values=running" \
        --query 'Reservations[].Instances[].InstanceId' --output text)
      [ -n "$instances" ] && echo "$region: $instances"
    done
    ```

### 6. CloudWatch Billing Alarm Shows `Insufficient data` Forever
- **Symptom:** You created a CloudWatch Billing Alarm, but the metric never populates or the alarm remains stuck in `INSUFFICIENT_DATA`.
- **Root Cause:**
  1. Billing metrics are published **exclusively in `us-east-1` (N. Virginia)** regardless of where your servers run.
  2. **Receive Billing Alerts** was never checked in **Billing Preferences** (requires Root or Billing Admin activation).
- **Fix:** Switch Console to `us-east-1`, enable **Billing Preferences → Receive CloudWatch billing alerts**, and wait up to 4–6 hours for the first metric datapoint to appear.

### 7. `An error occurred (OptInRequired)` or `AuthFailure` on Newer Regions
- **Symptom:** Commands targeting newer regions (`me-central-1`, `ap-south-2`, `eu-south-2`) fail even with AdministratorAccess.
- **Root Cause:** Regions launched after March 20, 2019 are **opt-in regions** and disabled by default at the AWS Account level. Also, legacy global STS tokens (`sts.amazonaws.com`) are rejected by opt-in regions unless regional STS endpoints are enabled.
- **Fix:** Enable the region in **Account → AWS Regions**, and configure regional STS in `~/.aws/config`:
  ```ini
  [default]
  sts_regional_endpoints = regional
  ```

### 8. `ThrottlingException: Rate exceeded` (API Rate Limiting)
- **Symptom:** Bulk automation scripts or Terraform applies fail intermittently with HTTP `429` / `503` `ThrottlingException`.
- **Root Cause:** Every AWS service API enforces token-bucket rate limits per account per region (e.g., `ec2:Describe*`, `iam:Get*`).
- **Fix:** Enable **adaptive retry mode** in AWS CLI v2 / Boto3 so SDKs automatically apply exponential backoff with jitter:
  ```bash
  aws configure set retry_mode adaptive
  aws configure set max_attempts 8
  ```

---

## 🔍 2. Diagnostic Command Triage Cheatsheet

| What You Want to Verify | Exact Command |
| :--- | :--- |
| Which IAM user/role & account am I using right now? | `aws sts get-caller-identity` |
| Where did AWS CLI pull my credentials & region from? | `aws configure list` |
| Inspect full raw HTTP request/response & headers | `aws s3 ls --debug 2>&1 \| less` |
| Validate AWS CLI v2 installation & Python/botocore version | `aws --version` |
| Test permissions without mutating infrastructure | `aws ec2 run-instances ... --dry-run` |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
