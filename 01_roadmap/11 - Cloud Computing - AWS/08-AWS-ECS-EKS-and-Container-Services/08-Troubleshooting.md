# 08 - Troubleshooting Amazon ECS & Amazon EKS

> **Focus:** Systematic production runbooks for diagnosing the top failure modes across ECS Fargate/EC2 (image pulls, IAM execution roles, OOM Exit 137, ALB deregistration loops) and EKS (VPC CNI IP exhaustion, IRSA/Pod Identity auth errors, `ImagePullBackOff`, `CrashLoopBackOff`, ALB Ingress failures).

---

## 🐳 1. Amazon ECS Troubleshooting Runbook

### 1.1 `ResourceInitializationError: unable to pull secrets or registry auth`
This is the **#1 ECS Fargate startup failure** in private subnets. Check these 4 causes in order:

| Cause | Diagnostic Check | Fix |
| :--- | :--- | :--- |
| **No Outbound Internet / Missing VPC Endpoints** | Private subnet has no NAT Gateway AND no VPC Endpoints. | Add either a NAT Gateway OR 4 VPC Endpoints: `com.amazonaws.<region>.ecr.api`, `ecr.dkr`, `logs`, and **S3 Gateway Endpoint** (ECR stores image layers in S3!). Add `secretsmanager` / `ssm` endpoint if injecting secrets. |
| **Public Subnet with `assignPublicIp = DISABLED`** | Task runs in a public subnet (IGW route) without a public IP. | Set `assignPublicIp = ENABLED` (or better: move tasks to private subnets behind NAT/VPC Endpoints!). |
| **Missing `executionRoleArn` Permissions** | Check stopped task reason in ECS Console → **Tasks → Stopped**. | Ensure `executionRoleArn` has `AmazonECSTaskExecutionRolePolicy` + `secretsmanager:GetSecretValue` + `kms:Decrypt` (if secret uses a CMK!). |
| **Outbound Security Group Blocked** | Task SG removed default `0.0.0.0/0` egress. | Allow outbound TCP `443` to VPC CIDR / `0.0.0.0/0` / S3 Prefix List. |

### 1.2 `CannotPullContainerError` / Architecture Mismatch (`exec format error`)
- **Symptom:** Container starts and exits immediately with `standard_init_linux.go: exec user process caused: exec format error`.
- **Cause:** Docker image was built on an Apple Silicon Mac (`linux/arm64`) and deployed to an `X86_64` Fargate task (or vice versa!).
- **Fix:** Match `runtimePlatform.cpuArchitecture` in Task Definition (`ARM64` vs `X86_64`) OR build multi-arch images:
  ```bash
  docker buildx build --platform linux/amd64,linux/arm64 -t 123456789012.dkr.ecr.us-east-1.amazonaws.com/app:v1 --push .
  ```

### 1.3 Task Killed Repeatedly (`OutOfMemoryError` — Exit Code `137`)
- **Symptom:** Stopped Task shows `Essential container in task exited` with `exitCode: 137` (`SIGKILL`).
- **Cause:** Container exceeded its Task/Container hard `memory` limit (e.g., JVM heap not configured with `-XX:MaxRAMPercentage=75.0` or Node.js memory leak).
- **Fix:** Inspect `MemoryUtilized` in **Container Insights**, raise Task Definition `memory`, and tune runtime GC/heap limits below the container ceiling.

### 1.4 Endless ALB Health Check Deregistration Loop
- **Symptom:** Service events say: `service X deregistered 1 targets in target-group Y` → tasks stop and respawn forever.
- **Checklist:**
  1. **Security Group:** Does the Task SG allow inbound traffic on `containerPort` (e.g., `8080`) **from the ALB's Security Group**?
  2. **Health Check Path & Status:** Does `/health` return HTTP `200` (not `301`/`302` redirect or `401` auth failure)?
  3. **Slow App Startup:** Set `healthCheckGracePeriodSeconds` on the ECS Service (e.g., `90` seconds) so ECS ignores ALB failures while Spring Boot / Django initializes!

---

## ☸️ 2. Amazon EKS Troubleshooting Runbook

### 2.1 Rapid Triage Commands
```bash
# 1. Inspect pod events, image pull errors, and scheduling failures
kubectl describe pod <pod-name> -n <namespace>

# 2. Read logs from the PREVIOUS crashed container instance (crucial for CrashLoopBackOff!)
kubectl logs <pod-name> -n <namespace> --previous

# 3. Check VPC CNI (aws-node) & CoreDNS health
kubectl logs -n kube-system -l k8s-app=aws-node --tail=100
kubectl logs -n kube-system -l k8s-app=kube-dns --tail=100

# 4. Inspect AWS Load Balancer Controller Ingress reconciliation errors
kubectl logs -n kube-system -l app.kubernetes.io/name=aws-load-balancer-controller --tail=100
```

### 2.2 Common EKS Failure Modes & Fixes

| Symptom / Event | Root Cause | Resolution |
| :--- | :--- | :--- |
| **`FailedCreatePodSandBox: failed to assign IP`** | Subnet IP exhaustion OR node hit max ENI/IP limit (`aws-node` error). | Enable **VPC CNI Prefix Delegation**, lower `WARM_IP_TARGET`, or attach a secondary CGNAT CIDR (`100.64.0.0/16`) with Custom Networking. |
| **`ImagePullBackOff` from Private ECR** | Node IAM Role missing `AmazonEC2ContainerRegistryReadOnly`, OR private subnet missing ECR/S3 VPC endpoints, OR ECR Repository Policy blocks cross-account pull. | Verify Node Role policy, ECR repo resource policy, and VPC endpoints (`ecr.api`, `ecr.dkr`, S3 Gateway). |
| **Pod Gets `AccessDenied` Calling S3/DynamoDB (IRSA / Pod Identity)** | 1) Wrong `ServiceAccount` name in Pod spec.<br>2) **IRSA:** OIDC `sub` condition mismatch (`system:serviceaccount:<ns>:<sa>`).<br>3) **Pod Identity:** `eks-pod-identity-agent` not running, outdated AWS SDK in image, or missing `sts:TagSession` in Role Trust Policy! | Exec into pod and inspect `env \| grep AWS` (`AWS_CONTAINER_CREDENTIALS_FULL_URI` for Pod Identity; `AWS_WEB_IDENTITY_TOKEN_FILE` for IRSA) and run `aws sts get-caller-identity`! |
| **ALB Not Provisioned for Kubernetes `Ingress`** | Subnets missing mandatory tags! | Tag public subnets with `kubernetes.io/role/elb = 1`, private subnets with `kubernetes.io/role/internal-elb = 1`, and cluster tag `kubernetes.io/cluster/<cluster-name> = shared`. |
| **`kubectl` Returns `You must be logged in to the server (Unauthorized)`** | IAM principal not mapped in **EKS Access Entries** (or legacy `aws-auth` ConfigMap). | Run `aws eks create-access-entry` + `aws eks associate-access-policy` (modern replacement for editing `aws-auth`!), and confirm `aws sts get-caller-identity`. |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
