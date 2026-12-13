# Chapter 40 — Infrastructure as Code and Terraform

---

## ⚡ Chapter 40: Core Questions & Answers

### Q1. What is Infrastructure as Code (IaC)?

**Difficulty:** Beginner | **Answer:** **Infrastructure as Code (IaC)** is the practice of defining, provisioning, and managing cloud networks, compute instances, databases, and IAM policies using machine-readable configuration files stored in version control (Git), rather than manually clicking through cloud web consoles or running ad-hoc CLI scripts.

- **Key Benefits of IaC:**
  - **Repeatability & Consistency:** Spin up identical Dev, Staging, and Production environments from the exact same codebase, eliminating "snowflake servers."
  - **Version Control & Auditability:** Every infrastructure change goes through Git history, pull requests, peer reviews, and automated CI checks.
  - **Speed & Self-Service:** Reusable modules allow teams to provision compliant VPCs, clusters, and databases in minutes instead of waiting days for ticket-driven ops.
  - **Safe Teardown & Cost Control:** Ephemeral test environments can be provisioned for a PR and destroyed cleanly afterward (`terraform destroy`).

---

### Q2. How do declarative and imperative infrastructure tools compare?

**Difficulty:** Beginner | **Answer:** **Declarative IaC** defines *what* the desired end state of the infrastructure should look like and lets the engine compute the steps to reach it, whereas **imperative IaC** explicitly scripts *how* (step-by-step commands in exact order) to create or modify resources.

| Dimension | Declarative IaC | Imperative IaC |
| :--- | :--- | :--- |
| **Core Philosophy** | Describe the **desired end state** | Specify **exact ordered commands** |
| **Idempotency** | Built-in (re-running converges to desired state) | Must be manually coded (`if exists ... else create`) |
| **State Tracking** | Usually tracks current state vs config (DAG dependency graph) | Typically stateless; assumes starting from a known baseline |
| **Maintenance at Scale** | High—easy to reason about current architecture from code | Low—scripts become brittle when partial failures occur |
| **Examples** | **Terraform**, **OpenTofu**, AWS CloudFormation, Azure Bicep, Kubernetes YAML | Bash + `aws`/`az` CLI scripts, AWS CDK/Pulumi (imperative language compiling to declarative graph) |

---

### Q3. What is Terraform architecture (Core, Providers, State)?

**Difficulty:** Intermediate | **Answer:** Terraform uses a **plugin-based architecture** where **Terraform Core** parses HCL configs, builds a dependency **Directed Acyclic Graph (DAG)**, compares desired state against the **State File (`terraform.tfstate`)**, and communicates over local **gRPC** with **Provider plugins** that translate resource CRUD calls into cloud API requests.

```text
┌─────────────────────┐      reads       ┌────────────────────────┐
│  HCL Config (*.tf)  │ ───────────────► │                        │
└─────────────────────┘                  │     Terraform Core     │
┌─────────────────────┐   reads/writes   │  (Graph / Plan Engine) │
│  State Backend      │ ◄──────────────► │                        │
│  (S3 / Blob / GCS)  │                  └───────────┬────────────┘
└─────────────────────┘                              │ gRPC over local IPC
                                                     ▼
                                         ┌────────────────────────┐
                                         │   Provider Plugins     │
                                         │ (aws, azurerm, google) │
                                         └───────────┬────────────┘
                                                     │ HTTPS REST APIs
                                                     ▼
                                            Cloud Control Planes
```

- **How Terraform Determines Execution Order:**
  - Terraform builds a resource graph automatically from implicit references (e.g., `subnet.vpc_id = aws_vpc.main.id`) so independent resources run in parallel while dependent resources wait.

---

### Q4. What are HCL fundamentals (blocks, expressions, functions, `for_each` vs `count`)?

**Difficulty:** Intermediate | **Answer:** **HCL (HashiCorp Configuration Language)** is a declarative configuration syntax built around **blocks** (`resource`, `variable`, `locals`, `module`, `output`), **arguments** (`key = value`), **expressions** (string interpolation, conditionals, `for` expressions), and built-in **functions** (`merge()`, `cidrsubnet()`, `lookup()`, `toset()`).

- **`count` vs. `for_each` (Critical Best Practice):**
  - **`count`** indexes instances numerically (`[0]`, `[1]`, `[2]`). Removing an element from the middle of a list shifts every subsequent index, causing Terraform to **destroy and recreate** innocent downstream resources!
  - **`for_each`** keys instances by stable map keys or set strings (`["app-a"]`, `["app-b"]`). Removing one key deletes *only* that specific resource. **Always prefer `for_each` over `count` for multiple named resources** (reserve `count` mostly for boolean toggles like `count = var.enable_bastion ? 1 : 0`).

```hcl
variable "buckets" {
  type    = set(string)
  default = ["logs", "backups", "assets"]
}

resource "aws_s3_bucket" "data" {
  for_each = var.buckets
  bucket   = "acme-${each.key}-prod"

  tags = {
    Name = each.value
    Env  = upper("prod")
  }
}
```

---

### Q5. How do Terraform providers work?

**Difficulty:** Beginner | **Answer:** **Terraform Providers** are standalone Go binaries downloaded during `terraform init` from the Terraform Registry (or private mirror) that implement the schema and CRUD lifecycle (`Create`, `Read`, `Update`, `Delete`, `Import`) for a specific platform—such as `hashicorp/aws`, `hashicorp/azurerm`, `hashicorp/google`, or `hashicorp/kubernetes`.

- **Version Pinning & Lock File:**
  - Always declare `required_providers` with pessimistic version constraints (`~> 5.0`) inside `terraform {}` to avoid unexpected breaking changes.
  - Commit **`.terraform.lock.hcl`** to Git so every developer and CI runner downloads the exact same verified provider versions and cryptographic checksums.

```hcl
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
}

provider "aws" {
  region = "us-east-1"
}
```

---

### Q6. What is the difference between `resource` and `data` blocks?

**Difficulty:** Beginner | **Answer:** A **`resource` block** declares infrastructure that Terraform **creates, owns, modifies, and destroys**, whereas a **`data` block** performs a **read-only query** to fetch attributes of existing external infrastructure (created by another workspace, team, or cloud provider) without managing its lifecycle.

```hcl
# Read-only lookup: find the latest official Ubuntu 24.04 AMI ID
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-noble-24.04-amd64-server-*"]
  }
}

# Managed resource: Terraform creates & owns this EC2 instance
resource "aws_instance" "web" {
  ami           = data.aws_ami.ubuntu.id
  instance_type = "t3.micro"
}
```

---

### Q7. How do input variables, locals, and outputs work?

**Difficulty:** Beginner | **Answer:** **Input variables (`variable`)** act as external parameterized inputs to a configuration or module, **local values (`locals`)** compute internal derived expressions to keep code DRY, and **outputs (`output`)** expose selected resource attributes to the CLI, parent modules, or remote-state consumers.

- **Variable Precedence (Lowest → Highest):**
  1. `default` value in `variable` block
  2. Environment variables (`TF_VAR_<name>`)
  3. `terraform.tfvars` / `terraform.tfvars.json`
  4. `*.auto.tfvars` (alphabetical order)
  5. `-var-file="prod.tfvars"` or `-var="key=val"` CLI flags (highest)

```hcl
variable "environment" {
  type        = string
  description = "Deployment environment"
  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "Must be dev, staging, or prod."
  }
}

locals {
  name_prefix = "acme-${var.environment}"
  common_tags = {
    Environment = var.environment
    ManagedBy   = "terraform"
  }
}

output "vpc_id" {
  description = "Provisioned VPC ID"
  value       = aws_vpc.main.id
}
```

---

### Q8. What is Terraform state (`terraform.tfstate`) and why is it critical?

**Difficulty:** Intermediate | **Answer:** **Terraform state (`terraform.tfstate`)** is a JSON snapshot mapping every resource address in your HCL code (e.g., `aws_vpc.main`) to its real-world cloud resource ID (`vpc-0abc123...`), storing attributes, metadata, and resource dependencies.

- **Why State Is Critical:**
  1. **Mapping Code to Reality:** Without state, Terraform cannot tell whether `aws_instance.web` already exists or needs to be created/updated/deleted.
  2. **Deletion Tracking:** If you delete a `resource` block from `.tf` files, only the state file still remembers the resource exists so Terraform knows to destroy it.
  3. **Performance & Dependency Graph:** Caches attributes and records implicit dependencies (like knowing a NAT gateway must be destroyed before its VPC).
- **Security Warning:** `terraform.tfstate` often stores sensitive values (initial DB passwords, TLS keys, connection strings) in **cleartext JSON**. **Never commit `terraform.tfstate` to Git**—store it in an encrypted remote backend with strict IAM access.

---

### Q9. How do remote state backends and state locking work (S3/Azure Blob/GCS)?

**Difficulty:** Intermediate | **Answer:** A **remote state backend** stores `terraform.tfstate` in shared, encrypted cloud object storage instead of a developer's local laptop, and uses **state locking** to prevent two engineers or CI pipelines from running `terraform apply` simultaneously and corrupting state.

| Cloud | Backend Block | Encryption & Versioning | State Locking Mechanism |
| :--- | :--- | :--- | :--- |
| **AWS** | `backend "s3"` | SSE-KMS/AES256 + S3 Bucket Versioning | Native S3 conditional writes (`use_lockfile = true` in TF >= 1.10) or legacy DynamoDB lock table |
| **Azure** | `backend "azurerm"` | Azure Storage SSE + Blob Versioning | Native **Azure Blob Lease** (built-in—no extra DB needed) |
| **GCP** | `backend "gcs"` | Google-managed / CMEK + Object Versioning | Native **GCS Object Generation / Lock** (built-in) |

```hcl
terraform {
  backend "s3" {
    bucket       = "acme-tfstate-prod"
    key          = "network/vpc/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
```

---

### Q10. How do Terraform modules promote reusable infrastructure?

**Difficulty:** Intermediate | **Answer:** A **Terraform module** is a self-contained directory of `.tf` files (packaging related resources like a VPC + subnets + route tables + NAT gateways) that exposes clean `variable` inputs and `output` values so teams can stamp out standardized, security-compliant infrastructure repeatedly without copy-pasting boilerplate.

- **Standard Module Structure:**
  - `main.tf` (resources), `variables.tf` (inputs), `outputs.tf` (outputs), `versions.tf` (provider constraints), `README.md`.
- **Root Module vs. Child Module:**
  - The directory where you run `terraform apply` is the **root module**; any directory or registry package invoked via a `module "vpc" { source = ... }` block is a **child module**.
  - Version private/public modules using Git tags (`git::https://github.com/acme/tf-modules.git//vpc?ref=v1.4.0`) or a Private Module Registry so production environments pin tested versions.

```hcl
module "network" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.16"

  name            = "prod-vpc"
  cidr            = "10.10.0.0/16"
  azs             = ["us-east-1a", "us-east-1b"]
  private_subnets = ["10.10.1.0/24", "10.10.2.0/24"]
  public_subnets  = ["10.10.101.0/24", "10.10.102.0/24"]
  enable_nat_gateway = true
}
```

---

### Q11. How do Terraform workspaces work (and when to use separate state files instead)?

**Difficulty:** Intermediate | **Answer:** **Terraform CLI workspaces** allow one configuration directory to maintain multiple isolated state files (e.g., `default`, `dev`, `staging`) inside the same backend, whereas **separate state files / directories** give each environment distinct backend buckets, IAM credentials, and explicit `.tfvars` separation.

- **When to Use CLI Workspaces vs. Separate Directories/State Files:**
  - **Use CLI Workspaces** for **identical, short-lived, or low-risk** clones (e.g., ephemeral feature-branch test environments using the same AWS/Azure account).
  - **Use Separate Directories / State Backends (Recommended for Prod)** when Dev, Staging, and Production live in **different cloud accounts/subscriptions**, require **different IAM roles/RBAC**, or may diverge slightly in topology or provider versions—preventing accidental `terraform workspace select prod` mistakes.

```bash
terraform workspace new dev
terraform workspace select dev
terraform apply -var-file="dev.tfvars"
```

---

### Q12. What is the Terraform lifecycle (`init`, `plan`, `apply`, `destroy`, `lifecycle` meta-arguments)?

**Difficulty:** Intermediate | **Answer:** Terraform executes infrastructure changes through a predictable 4-command workflow—**`init` → `plan` → `apply` → `destroy`**—with fine-grained control over resource replacement behavior via the **`lifecycle`** meta-argument block.

- **Core CLI Workflow:**
  1. **`terraform init`:** Initializes backend, downloads providers/modules, and verifies `.terraform.lock.hcl`.
  2. **`terraform plan -out=tfplan`:** Refreshes state, computes the diff, and saves a deterministic execution plan without modifying cloud resources.
  3. **`terraform apply tfplan`:** Executes the exact saved plan (in CI/CD, always apply the reviewed `tfplan` file so nothing changes between plan and apply).
  4. **`terraform destroy`:** Tears down all resources tracked in state in reverse dependency order.
- **`lifecycle` Meta-Arguments:**
  - **`create_before_destroy = true`:** Provisions the replacement resource *first* before deleting the old one (vital for zero-downtime Launch Templates, TLS certs, or Load Balancers).
  - **`prevent_destroy = true`:** Fails the plan with an error if any change would destroy a critical resource (production RDS DB, state bucket).
  - **`ignore_changes = [tags, desired_count]`:** Prevents Terraform from reverting attributes managed externally (e.g., ECS/ASG autoscaling counts or external compliance tags).

---

### Q13. How do `terraform import` and drift detection work?

**Difficulty:** Intermediate | **Answer:** **`terraform import`** brings existing manually created cloud resources under Terraform state management without recreating them, while **drift detection** runs `terraform plan` (or `plan -refresh-only`) to compare actual live cloud attributes against `terraform.tfstate` and identify out-of-band console edits.

- **Modern Declarative Import (`import {}` Block in TF >= 1.5):**
  - Instead of running imperative `terraform import` CLI commands locally, declare an **`import {}` block** in HCL and run `terraform plan -generate-config-out=generated.tf` to auto-generate matching HCL and safely import via GitOps PRs.

```hcl
import {
  to = aws_s3_bucket.legacy
  id = "acme-legacy-billing-bucket"
}
```

- **Handling Drift:**
  - Run scheduled `terraform plan -detailed-exitcode` in CI (exit code `0` = no changes, `1` = error, `2` = drift/changes detected).
  - Either run `terraform apply` to revert unauthorized manual console changes back to Git truth, or `terraform apply -refresh-only` if the out-of-band change was intentional and you have updated your `.tf` code to match.

---

### Q14. How do you provision infrastructure on Azure with Terraform (`azurerm`)?

**Difficulty:** Intermediate | **Answer:** Provisioning Azure infrastructure uses the **`azurerm` provider** (authenticating via Entra ID OIDC/Managed Identity or Azure CLI), organizing every workload inside an **`azurerm_resource_group`** alongside virtual networks, subnets, NSGs, storage, and compute/AKS resources.

```hcl
provider "azurerm" {
  features {}
  subscription_id = var.subscription_id
}

resource "azurerm_resource_group" "app" {
  name     = "rg-webapp-prod-eastus"
  location = "East US"
}

resource "azurerm_virtual_network" "main" {
  name                = "vnet-webapp-prod"
  address_space       = ["10.20.0.0/16"]
  location            = azurerm_resource_group.app.location
  resource_group_name = azurerm_resource_group.app.name
}

resource "azurerm_subnet" "app" {
  name                 = "snet-app"
  resource_group_name  = azurerm_resource_group.app.name
  virtual_network_name = azurerm_virtual_network.main.name
  address_prefixes     = ["10.20.1.0/24"]
}
```

- **Azure-Specific Tip:** Always pass `features {}` in the `azurerm` provider block (required even when empty) and use `use_oidc = true` in CI/CD so Terraform authenticates via GitHub Actions or Azure DevOps Workload Identity Federation.

---

### Q15. How do you provision infrastructure on AWS with Terraform (`aws`)?

**Difficulty:** Intermediate | **Answer:** Provisioning AWS infrastructure uses the **`aws` provider** (authenticating via IAM OIDC roles, SSO profiles, or instance profiles) to declare region-scoped resources like `aws_vpc`, `aws_subnet`, `aws_security_group`, `aws_eks_cluster`, and `aws_iam_role`, applying global **`default_tags`** at the provider level.

```hcl
provider "aws" {
  region = "us-east-1"

  default_tags {
    tags = {
      Environment = "prod"
      ManagedBy   = "terraform"
    }
  }
}

resource "aws_vpc" "main" {
  cidr_block           = "10.30.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true
}

resource "aws_subnet" "private" {
  vpc_id            = aws_vpc.main.id
  cidr_block        = "10.30.1.0/24"
  availability_zone = "us-east-1a"
}

resource "aws_security_group" "api" {
  name   = "sg-api-prod"
  vpc_id = aws_vpc.main.id

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["10.30.0.0/16"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
```
