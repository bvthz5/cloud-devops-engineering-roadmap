# 04 - Amazon Machine Images (AMIs), Golden Image Pipelines, Packer & EC2 Image Builder

> **Focus:** AMI architecture & lifecycle, Mutable User-Data vs. Immutable Golden Images, Cross-Region & Cross-Account AMI sharing with KMS, HashiCorp Packer HCL2 baking pipelines, AWS EC2 Image Builder, and dynamic SSM Parameter Store AMI discovery.

---

## 📦 1. What Is an Amazon Machine Image (AMI)?

An **AMI** is a pre-configured, read-only regional template required to launch every EC2 instance. It contains:
1. **One or more EBS Snapshots** (root OS volume + optional data volume snapshots).
2. **Launch Permissions** (Public, Private to your account, or explicitly shared with target AWS Accounts / Organizations OUs).
3. **Block Device Mapping** specifying which EBS volumes to attach at boot time.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│              MUTABLE BOOTSTRAPPING vs. IMMUTABLE GOLDEN AMI PIPELINE                   │
│                                                                                        │
│  ❌ ANTI-PATTERN (Slow User-Data Bootstrapping on Every Auto-Scale Event):             │
│  Base OS AMI ──► Boot (30s) ──► dnf update (90s) ──► Install Nginx/Node (120s) ──► Up! │
│  • 4–6 minute scale-out time! Breaks if upstream repo/PyPI/npm has an outage!          │
│                                                                                        │
│  ✅ PRODUCTION STANDARD (Immutable Golden AMI Baked via Packer / EC2 Image Builder):   │
│  CI/CD Nightly Build: Base OS ──► Patch + Harden + Install App + Agents ──► Bake AMI   │
│  Auto-Scale Event:    Golden AMI ──► Boot (25s) ──► Fetch Secrets ──► Serving Traffic! │
│  • < 45 second scale-out! Identical, security-scanned, immutable binary across fleet!  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Critical AMI Architectural Rules (Exam Favorites!)
- **AMIs Are Strictly Regional:** An AMI ID (`ami-0abcdef1234567890`) in `us-east-1` does NOT exist in `eu-west-1`. You must **Copy AMI** across regions (`aws ec2 copy-image`) to deploy globally.
- **Sharing Encrypted AMIs Cross-Account:** You **cannot** share an AMI encrypted with the default AWS-managed `aws/ebs` key! You MUST encrypt the AMI snapshot with a **Customer Managed Key (CMK)** in KMS, share the CMK key policy with Account B, and grant Account B launch permissions on the AMI.
- **Deregistering an AMI Does NOT Delete Its EBS Snapshot (Cost Trap!):** Running `aws ec2 deregister-image` leaves the underlying EBS Snapshot billing monthly forever unless you explicitly delete the snapshot too (or pass `--delete-associated-snapshots` in newer AWS CLI!).

---

## 🏭 2. Baking Golden AMIs with HashiCorp Packer (HCL2)

**HashiCorp Packer** automates immutable AMI creation in CI/CD (GitHub Actions / GitLab CI) by launching a temporary builder EC2 instance, running shell/Ansible hardening provisioners, cleanly stopping it, snapshotting a hardened Golden AMI, and terminating the temporary builder automatically.

### Production Packer Template (`golden-web-al2023.pkr.hcl`)
```hcl
packer {
  required_plugins {
    amazon = {
      version = ">= 1.3.0"
      source  = "github.com/hashicorp/amazon"
    }
  }
}

variable "aws_region" {
  type    = string
  default = "us-east-1"
}

source "amazon-ebs" "al2023_web" {
  region        = var.aws_region
  instance_type = "t3.small"
  ssh_username  = "ec2-user"
  ami_name      = "acme-golden-nginx-al2023-{{timestamp}}"
  ami_description = "Hardened Amazon Linux 2023 with Nginx, SSM Agent, and CloudWatch Agent"

  # Dynamically pick the latest official Amazon Linux 2023 base AMI
  source_ami_filter {
    filters = {
      name                = "al2023-ami-2023.*-x86_64"
      root-device-type    = "ebs"
      virtualization-type = "hvm"
    }
    most_recent = true
    owners      = ["amazon"]
  }

  # Enforce EBS encryption + IMDSv2 on the baked Golden AMI
  encrypt_boot = true
  imds_support = "v2.0"

  # Distribute automatically to DR Region!
  ami_regions = ["us-east-1", "us-west-2"]

  tags = {
    Name        = "acme-golden-nginx-al2023"
    BaseOS      = "AmazonLinux2023"
    BuiltBy     = "Packer"
    Environment = "production"
  }
}

build {
  name    = "golden-web-image"
  sources = ["source.amazon-ebs.al2023_web"]

  provisioner "shell" {
    inline = [
      "sudo dnf update -y",
      "sudo dnf install -y nginx amazon-cloudwatch-agent amazon-ssm-agent",
      "sudo systemctl enable nginx amazon-ssm-agent",
      # Remove temporary SSH keys & bash history for clean immutable image
      "sudo rm -rf /tmp/* ~/.ssh/authorized_keys"
    ]
  }
}
```

### Running Packer Locally or in CI/CD
```bash
packer init golden-web-al2023.pkr.hcl
packer validate golden-web-al2023.pkr.hcl
packer build golden-web-al2023.pkr.hcl
```

---

## 🛠️ 3. AWS EC2 Image Builder vs. HashiCorp Packer

**AWS EC2 Image Builder** is AWS's **free** native managed service (you only pay for underlying EC2/EBS builder minutes) for building, CIS/STIG security-testing, and distributing AMIs and Docker container images on automated cron schedules.

| Feature | HashiCorp Packer | AWS EC2 Image Builder |
| :--- | :--- | :--- |
| **Cloud Portability** | **Multi-Cloud** (AWS, Azure, GCP, VMware, Docker) | AWS-only (AMIs & ECR containers) |
| **Scheduling & Governance** | Driven externally by GitHub Actions / Jenkins | **Built-in CRON schedules** + Organizations multi-account AMI sharing |
| **Built-in Compliance Tests** | Custom scripts / InSpec / Goss | **Pre-built AWS CIS / STIG / Inspector security hardening & test components** |
| **Best Fit** | DevOps teams already standardized on Terraform + GitOps CI | Enterprises wanting zero-CI-maintenance scheduled OS patching across AWS Orgs |

---

## 💻 4. Console Steps, CLI Management & Dynamic SSM AMI Lookups

### Manual AMI Creation in AWS Console (Quick Snapshot)
1. Open **EC2** → **Instances** → select your configured golden EC2 instance.
2. Click **Actions** → **Image and templates** → **Create image**.
3. Enter **Image name** (`web-v1.0`), check **Enable** next to **No reboot** *(only if filesystem consistency is paused; default reboot ensures clean disk flush!)* → **Create image**.
4. Track creation under **Images → AMIs** (status transitions `Pending` → `Available`).

### AWS CLI v2: Never Hardcode AMI IDs! Query AWS SSM Public Parameters
Hardcoding `ami-0123456789` breaks every month when OS patches release or when deploying to another Region! Always look up the latest AMI dynamically:

```bash
# 1. Fetch latest Amazon Linux 2023 AMI ID (x86_64 or arm64 Graviton!)
aws ssm get-parameter \
  --name /aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64 \
  --query "Parameter.Value" --output text

# 2. Fetch latest Canonical Ubuntu 24.04 LTS AMI ID dynamically
aws ssm get-parameter \
  --name /aws/service/canonical/ubuntu/server/24.04/stable/current/amd64/hvm/ebs-gp3/ami-id \
  --query "Parameter.Value" --output text

# 3. Copy an AMI to a Disaster Recovery region (with KMS encryption)
aws ec2 copy-image \
  --source-region us-east-1 \
  --source-image-id ami-0abcdef1234567890 \
  --region us-west-2 \
  --name "acme-golden-nginx-dr" \
  --encrypted

# 4. Properly Deregister AMI AND delete its backing EBS Snapshot (no orphan billing!)
aws ec2 deregister-image \
  --image-id ami-0abcdef1234567890 \
  --delete-associated-snapshots
```

### Dynamic AMI Lookup in Terraform HCL
```hcl
data "aws_ssm_parameter" "al2023_arm64" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
}

resource "aws_launch_template" "web" {
  name_prefix   = "prod-web-"
  image_id      = data.aws_ssm_parameter.al2023_arm64.value
  instance_type = "m7g.large"
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - EBS Volume Types Snapshots and Instance Store](./03-EBS-Volume-Types-Snapshots-and-Instance-Store.md) | [Index](../../../README.md) | [05 - Elastic Load Balancers ALB NLB GWLB →](./05-Elastic-Load-Balancers-ALB-NLB-GWLB.md) |
