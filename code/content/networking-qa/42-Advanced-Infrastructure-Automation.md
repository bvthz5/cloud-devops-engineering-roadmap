# Chapter 42 — Advanced Infrastructure Automation

---

## ⚡ Chapter 42: Core Questions & Answers

### Q1. How do Terraform and Ansible integrate cleanly in CI/CD pipelines?

**Difficulty:** Intermediate | **Answer:** Clean CI/CD integration **decouples Terraform and Ansible into separate pipeline stages** rather than invoking Ansible from Terraform `local-exec` provisioners—letting Terraform manage cloud state cleanly via OIDC while Ansible targets newly tagged VMs via dynamic inventory or SSM/Bastion connectivity.

- **Why Avoid Terraform `local-exec` / `remote-exec`:**
  - HashiCorp explicitly marks provisioners as a *last resort*: if an Ansible run fails partway, Terraform marks the VM **"tainted"** and destroys/recreates it on the next apply, and Terraform state cannot track OS-level changes.
- **Recommended Pipeline Architecture:**
  1. **Job 1 (`terraform`):** Runs `fmt`, `validate`, `tflint`, `checkov`, `plan`, and `apply`—tagging VMs (`Environment = prod`, `Role = api`) and outputting target metadata.
  2. **Job 2 (`wait-ready`):** Polls `aws ec2 wait instance-status-ok` / SSH / SSM readiness so `cloud-init` finishes first.
  3. **Job 3 (`ansible`):** Runs `ansible-playbook -i inventory/aws_ec2.yml site.yml --check` (dry-run on PRs) or live apply on `main`, pulling secrets from Vault/Cloud Secret Managers instead of static SSH keys where possible (e.g., **AWS SSM Session Manager** connection plugin).

---

### Q2. How do dynamic inventories (AWS EC2 / Azure RM plugins) work?

**Difficulty:** Intermediate | **Answer:** **Dynamic inventory plugins** query cloud provider APIs (`ec2:DescribeInstances`, Azure Resource Graph/Compute API) at Ansible startup, automatically constructing host groups from cloud **tags**, **regions**, **VPCs**, and **private/public IPs** using `keyed_groups` and `filters`.

```yaml
# inventory/aws_ec2.yml (requires amazon.aws collection)
plugin: amazon.aws.aws_ec2
regions:
  - us-east-1
filters:
  instance-state-name: running
  "tag:ManagedBy": terraform
keyed_groups:
  - key: tags.Environment
    prefix: env
  - key: tags.Role
    prefix: role
compose:
  ansible_host: private_ip_address   # Connect over private VPC / VPN / SSM
```

```yaml
# inventory/azure_rm.yml (requires azure.azcollection)
plugin: azure.azcollection.azure_rm
include_vm_resource_groups:
  - rg-webapp-prod-eastus
keyed_groups:
  - key: tags.role | default('unassigned')
    prefix: role
plain_host_names: true
```

- **Verification Command:** Run `ansible-inventory -i inventory/aws_ec2.yml --graph` to preview exact generated groups and host variables before running a playbook.

---

### Q3. How does `cloud-init` bootstrap cloud VMs on first boot?

**Difficulty:** Intermediate | **Answer:** **`cloud-init`** is the industry-standard multi-distribution Linux bootstrap agent pre-installed on cloud images (AWS, Azure, GCP) that reads **instance metadata and `user-data`** on **first boot** to configure hostnames, SSH keys, disk partitioning, package installation, and startup scripts automatically.

```yaml
#cloud-config
package_update: true
package_upgrade: true
packages:
  - curl
  - jq
  - docker.io

users:
  - name: deploy
    groups: [sudo, docker]
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    ssh_authorized_keys:
      - ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI... ops@acme.com

write_files:
  - path: /etc/sysctl.d/99-hardening.conf
    permissions: "0644"
    content: |
      net.ipv4.conf.all.rp_filter = 1

runcmd:
  - systemctl enable --now docker
  - sysctl --system
```

- **Troubleshooting `cloud-init`:** Inspect `/var/log/cloud-init-output.log` and run `cloud-init status --wait` in automation before starting services or Ansible plays so you don't hit `apt`/`dpkg` lock races.

---

### Q4. How does HashiCorp Packer build golden VM/container images?

**Difficulty:** Intermediate | **Answer:** **HashiCorp Packer** automates creating **identical, pre-baked "golden" machine images** (AWS AMIs, Azure Managed Images, GCP Images, Docker images) from HCL2 templates—spinning up a temporary builder VM, running provisioners (**Shell** or **Ansible**), hardening/patching the OS, capturing the snapshot, and terminating the builder VM.

```hcl
# golden-web.pkr.hcl
packer {
  required_plugins {
    amazon = {
      source  = "github.com/hashicorp/amazon"
      version = "~> 1.3"
    }
    ansible = {
      source  = "github.com/hashicorp/ansible"
      version = "~> 1.1"
    }
  }
}

source "amazon-ebs" "ubuntu" {
  region        = "us-east-1"
  instance_type = "t3.small"
  ssh_username  = "ubuntu"
  ami_name      = "acme-web-{{timestamp}}"

  source_ami_filter {
    filters = {
      name                = "ubuntu/images/hvm-ssd-noble-24.04-amd64-server-*"
      virtualization-type = "hvm"
    }
    owners      = ["099720109477"]
    most_recent = true
  }
}

build {
  sources = ["source.amazon-ebs.ubuntu"]

  provisioner "ansible" {
    playbook_file = "./ansible/harden-and-install.yml"
  }
}
```

- **Why Teams Bake Golden Images:** Auto-scaling events boot in **seconds** instead of spending 5–10 minutes running `apt-get` and Ansible, and every new instance is guaranteed to boot even if external package repos go down.

---

### Q5. What is immutable infrastructure vs mutable infrastructure?

**Difficulty:** Intermediate | **Answer:** In **mutable infrastructure**, existing long-lived servers are modified in place via SSH or configuration management updates, whereas in **immutable infrastructure**, running servers are **never modified after deployment**—any code, config, or OS patch builds a brand-new golden image or container that replaces old instances cleanly.

```text
Mutable Infrastructure (In-Place Updates):
  [VM v1] ──(SSH / Ansible patch)──► [VM v1.1] ──(hotfix)──► [VM v1.2 (drifted state)]

Immutable Infrastructure (Replace, Never Mutate):
  [Packer / Docker Build v2] ──► [Launch VM/Pod v2] ──► [Health Check OK] ──► [Terminate v1]
```

| Dimension | Mutable Infrastructure | Immutable Infrastructure |
| :--- | :--- | :--- |
| **Update Mechanism** | In-place patching (`apt upgrade`, Ansible push) | Build new AMI/Container → Blue-Green/Rolling replace |
| **Configuration Drift** | Accumulates over months/years | Zero drift (identical image everywhere) |
| **Rollback Speed** | Hard/risky (downgrading packages is error-prone) | Instant (redeploy previous AMI/image tag) |
| **Best Fit** | Stateful legacy VMs, bare-metal hosts, databases | Containers (K8s), Auto-Scaling VMs, serverless |

---

### Q6. How does enterprise secrets management (Vault, Cloud Secret Managers) work in automation?

**Difficulty:** Advanced | **Answer:** Enterprise secrets management centralizes credentials in **HashiCorp Vault**, **AWS Secrets Manager**, **Azure Key Vault**, or **GCP Secret Manager**—authenticating CI runners and workloads via **OIDC / IAM / Managed Identities** to fetch **short-lived dynamic secrets** or rotated API keys at runtime without ever storing static secrets in Git, `.tfvars`, or Ansible files.

- **Key Enterprise Capabilities:**
  1. **Dynamic Secrets (Vault):** Instead of sharing one static PostgreSQL password across 10 servers, Vault generates unique, time-limited database credentials (`TTL = 1h`) per workload and revokes them automatically on expiry.
  2. **Automatic Rotation:** Cloud Secret Managers rotate RDS/SQL passwords automatically on a 30-day schedule without human intervention.
  3. **Audit Logging:** Every secret read is logged with caller identity, timestamp, and IP for compliance (SOC 2, PCI-DSS, HIPAA).
  4. **Terraform & Ansible Integration:** Look up secrets dynamically at apply/run time (`ephemeral` resources in Terraform >= 1.10 or `amazon.aws.aws_secret` / `community.hashi_vault.hashi_vault` lookups in Ansible) rather than persisting plaintext into `terraform.tfstate`.

---

### Q7. How does infrastructure testing (Terratest, `tflint`, Molecule) work?

**Difficulty:** Advanced | **Answer:** Infrastructure testing applies software testing rigor to IaC and CM across three tiers: **static linting (`tflint`, `ansible-lint`)**, **isolated role testing (Ansible Molecule)**, and **real-cloud integration testing (Terratest)**.

| Tool | Target | What It Tests | Execution Speed |
| :--- | :--- | :--- | :--- |
| **`terraform validate` / `tflint`** | Terraform HCL | Syntax, unused vars, invalid AWS/Azure instance types, naming rules | Milliseconds–Seconds |
| **`ansible-lint`** | Ansible Playbooks/Roles | Deprecated modules, missing `changed_when`, FQCNs, YAML style | Seconds |
| **Molecule** | Ansible Roles | Spins up ephemeral Docker/Podman/VM instances, runs role twice (to assert **idempotency**), runs `Testinfra`/`Goss` assertions, destroys | 1–3 minutes |
| **Terratest (Go)** | Terraform Modules | Runs `terraform init && apply` in a sandbox cloud account, sends HTTP/SSH/DB checks against real resources, runs `defer terraform.Destroy` | 5–15 minutes |

```go
// Minimal Terratest snippet validating an HTTP endpoint provisioned by Terraform
func TestWebAppModule(t *testing.T) {
    opts := &terraform.Options{TerraformDir: "../examples/basic"}
    defer terraform.Destroy(t, opts)
    terraform.InitAndApply(t, opts)

    url := terraform.Output(t, opts, "app_url")
    http_helper.HttpGetWithRetry(t, url, nil, 200, "OK", 15, 5*time.Second)
}
```

---

### Q8. What is Policy as Code (OPA / Conftest / Checkov)?

**Difficulty:** Advanced | **Answer:** **Policy as Code (PaC)** encodes security, compliance, and cost guardrails as version-controlled rules executed automatically in CI/CD pipelines—blocking insecure Terraform plans, Kubernetes manifests, or Dockerfiles *before* they reach the cloud.

- **Leading Policy as Code Tools:**
  1. **Open Policy Agent (OPA) & Rego:** General-purpose CNCF policy engine evaluating structured JSON (such as `terraform show -json tfplan` or Kubernetes admission requests).
  2. **Conftest:** CLI wrapper around OPA designed specifically for CI checks against HCL, YAML, JSON, and Dockerfiles.
  3. **Checkov / Trivy (tfsec):** Batteries-included static scanners shipping with 1,000+ prebuilt CIS/SOC2 checks (e.g., blocking public S3 buckets, unencrypted EBS volumes, or `0.0.0.0/0` SSH ingress).

```rego
# policy/s3.rego (OPA / Conftest evaluating `terraform show -json tfplan`)
package terraform.security

deny contains msg if {
  resource := input.resource_changes[_]
  resource.type == "aws_s3_bucket_public_access_block"
  resource.change.after.block_public_acls != true
  msg := sprintf("S3 bucket '%s' must set block_public_acls = true", [resource.address])
}
```

---

### Q9. How do you detect and remediate infrastructure drift?

**Difficulty:** Intermediate | **Answer:** **Infrastructure drift** occurs when live cloud resources diverge from the Git-defined IaC baseline due to emergency console edits, manual CLI fixes, or external autoscalers. Detection relies on **scheduled read-only `terraform plan` / `ansible-playbook --check` runs**, and remediation reconciles code and reality via GitOps PRs.

- **Drift Detection & Remediation Loop:**
  1. **Detect:** Schedule a nightly/hourly CI job (or Terraform Cloud / Spacelift / Env0 drift check) running `terraform plan -detailed-exitcode` (`exit 2` = drift detected) and `ansible-playbook --check --diff`.
  2. **Alert:** Post the exact resource diff to Slack/Teams or open a tracking issue—never auto-apply blind changes in production without review (an auto-apply could accidentally wipe an emergency firewall block!).
  3. **Remediate (Two Paths):**
     - **Unauthorized/Accidental Change:** Run `terraform apply` or `ansible-playbook` to overwrite the manual change back to Git truth.
     - **Valid Emergency Hotfix:** Codify the fix in HCL/Ansible via a PR so Git matches production, then run `plan` to confirm zero remaining diff.
  4. **Prevent:** Restrict production console IAM permissions to **Read-Only** for humans; only the CI/CD OIDC role holds write permissions.

---

### Q10. How do you design automated infrastructure recovery?

**Difficulty:** Advanced | **Answer:** **Automated infrastructure recovery** designs systems to **self-heal automatically** on node, zone, or region failures through declarative health checks, stateless compute replacement, automated backups, and deterministic IaC/GitOps rebuilds—minimizing **RTO (Recovery Time Objective)** and **RPO (Recovery Point Objective)**.

- **Four Layers of Automated Recovery:**
  1. **Node & Process Self-Healing (Seconds):** Auto Scaling Groups (AWS ASG), Azure VMSS, and Kubernetes liveness probes replace unhealthy instances automatically from golden images without human paging.
  2. **Multi-AZ High Availability (Seconds–Minutes):** Spread stateless compute across 3 Availability Zones behind load balancers and use Multi-AZ managed databases with automatic failover.
  3. **Automated Backup & Point-in-Time Recovery (PITR):** Continuous WAL/transaction-log backups, cross-region snapshots, and **automated restore drills** in CI/sandbox environments (untested backups are not backups).
  4. **Full-Region / Catastrophic IaC Rebuild:** Store Terraform state, Packer pipelines, DNS/Traffic Manager configs, and encrypted backups in a **secondary region**, enabling a single GitOps pipeline run to stand up a clean replica stack in minutes.
