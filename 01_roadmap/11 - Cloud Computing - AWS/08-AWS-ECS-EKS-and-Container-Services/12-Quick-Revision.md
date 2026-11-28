# 12 - Quick Revision: AWS Container Services Cheat Sheet

> **Focus:** Rapid-review reference table for Amazon ECR, ECS, Fargate, EKS, VPC CNI, IRSA/Pod Identity, Container Insights, FireLens, Karpenter, and VPC Lattice.

---

## 🧭 1. Container Service Decision Matrix

| Service | Best For | Control Plane Cost |
| :--- | :--- | :--- |
| **Amazon ECR** | Private OCI/Docker/Helm registry, immutable tags, Inspector CVE scanning, pull-through cache | Storage + transfer only |
| **Amazon ECS (Fargate)** | AWS-native serverless containers, zero node patching, fastest time-to-prod, Spot up to 70% off | **\$0 / month** |
| **Amazon ECS (EC2)** | Steady-state fleets, GPU/Inf2, custom kernels, high-density Savings Plans | **\$0 / month** (EC2 only) |
| **Amazon EKS** | Multi-cloud Kubernetes portability, Helm/ArgoCD/CNCF operators, Karpenter autoscaling | **\$0.10/hr** (~\$73/mo) |
| **AWS App Runner** | Ultra-simple web apps/APIs straight from GitHub/ECR with auto-TLS & scale-to-active | Per provisioned vCPU/RAM |

---

## 🔐 2. IAM & Security Must-Knows

| Platform | Mechanism | Key Detail |
| :--- | :--- | :--- |
| **ECS Infrastructure** | `executionRoleArn` | Pull ECR images, write `awslogs`, inject Secrets Manager/SSM at startup |
| **ECS App Code** | `taskRoleArn` | Least-privilege AWS SDK permissions (S3, DynamoDB, SQS) inside container |
| **EKS Pod IAM (Modern)** | **EKS Pod Identity** | `eks-pod-identity-agent` + Trust `pods.eks.amazonaws.com` (`sts:AssumeRole`, `sts:TagSession`) |
| **EKS Pod IAM (Classic)** | **IRSA** | Cluster OIDC Provider + `ServiceAccount` annotation `eks.amazonaws.com/role-arn` |
| **EKS Cluster Auth** | **EKS Access Entries** | Replaces manual editing of `aws-auth` ConfigMap! |
| **Block Node Role Theft** | **IMDSv2 Hop Limit = 1** | Prevents pods from curling `169.254.169.254` to steal EC2 Node IAM credentials |

---

## 🌐 3. Networking & Mesh Cheat Sheet

- **ECS Networking:** Always use **`awsvpc`** (dedicated ENI + SG per task; required for Fargate; ALB Target Group must be **`target-type: ip`**).
- **Private Subnet ECR Pull (Zero NAT):** Requires **`ecr.api`** + **`ecr.dkr`** Interface Endpoints + **S3 Gateway Endpoint** (+ `logs` / `secretsmanager` endpoints).
- **EKS VPC CNI Density:** Enable **`ENABLE_PREFIX_DELEGATION=true`** (`/28` = 16 IPs per ENI slot) + Custom Networking (`100.64.0.0/16`) or IPv6 to kill subnet IP exhaustion!
- **Service-to-Service Mesh:**
  - **ECS-only:** **ECS Service Connect** (managed Envoy, zero internal ALBs).
  - **Multi-Compute / Cross-VPC / Overlapping CIDRs:** **Amazon VPC Lattice** (sidecar-less L7 mesh with IAM AuthZ).
  - **Legacy:** AWS App Mesh (retiring Sept 2026 — do not use for new greenfield designs).

---

## 🛠️ 4. Essential CLI One-Liners

```bash
# Authenticate Docker to ECR
aws ecr get-login-password --region us-east-1 | docker login --username AWS --password-stdin 123456789012.dkr.ecr.us-east-1.amazonaws.com

# Interactive shell into a live ECS container (Zero SSH!)
aws ecs execute-command --cluster prod-cluster --task <task-id> --container app --interactive --command "/bin/sh"

# Update kubeconfig for Amazon EKS
aws eks update-kubeconfig --region us-east-1 --name prod-eks-cluster

# Enable VPC CNI Prefix Delegation on EKS
kubectl set env daemonset aws-node -n kube-system ENABLE_PREFIX_DELEGATION=true WARM_PREFIX_TARGET=1

# Enable Container Insights Enhanced Observability on EKS & ECS
aws eks create-addon --cluster-name prod-eks-cluster --addon-name amazon-cloudwatch-observability
aws ecs update-cluster-settings --cluster prod-cluster --settings name=containerInsights,value=enhanced
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 11 - MCQ](./11-MCQ.md) | [Index](../../../README.md) | [Next Module (09-AWS-Lambda-and-Serverless) →](../09-AWS-Lambda-and-Serverless/01-AWS-Lambda-Architecture-and-Execution-Environment.md) |
