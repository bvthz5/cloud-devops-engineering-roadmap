# 09 - Interview Q&A: AWS Container Services (ECR, ECS, Fargate & EKS)

> **Focus:** 12 senior-level DevOps and Cloud Architect interview questions covering ECS vs. EKS trade-offs, Task vs. Execution IAM Roles, Fargate vs. EC2, VPC CNI Prefix Delegation, IRSA vs. EKS Pod Identity, Karpenter, Service Connect, and VPC Lattice.

---

### Q1: When should an organization choose Amazon ECS over Amazon EKS (and vice versa)?
**Answer:**
- **Choose Amazon ECS (especially with Fargate)** when your organization is AWS-native, wants **zero control plane fee** (\$0/month vs. \$73/cluster/month on EKS), zero Kubernetes version upgrade overhead (EKS releases every ~4 months with Extended Support costing \$0.60/hr!), and rapid time-to-production with native IAM/ALB/CloudWatch integration.
- **Choose Amazon EKS** when you need cloud-portable Kubernetes manifests/Helm charts, rich CNCF ecosystem operators (ArgoCD, Istio, Kubeflow, Spark on K8s, Crossplane), advanced custom scheduling (Karpenter GPU bin-packing), or already have a skilled Kubernetes platform engineering team.

---

### Q2: Explain the exact difference between an ECS Task Execution Role (`executionRoleArn`) and an ECS Task Role (`taskRoleArn`).
**Answer:**
- **`executionRoleArn`** is assumed by the **ECS Agent / Fargate infrastructure** during task startup to pull container images from **ECR**, emit logs to **CloudWatch Logs**, and inject secrets from **Secrets Manager / SSM Parameter Store**.
- **`taskRoleArn`** is assumed by **your application process running inside the container** to make runtime AWS SDK calls (e.g., reading S3 objects, querying DynamoDB, publishing to SQS). Always separate them to enforce least privilege!

---

### Q3: Why does an ECS Fargate task running in a private subnet with NO NAT Gateway fail to pull an image from Amazon ECR even after creating `ecr.api` and `ecr.dkr` Interface VPC Endpoints?
**Answer:** Because **Amazon ECR stores the actual Docker image layers in Amazon S3!** `ecr.api` handles control plane APIs (`GetAuthorizationToken`), `ecr.dkr` handles Docker registry manifest calls, and the actual layer downloads redirect to S3. Therefore, private Fargate subnets without a NAT Gateway **must also have a free S3 Gateway VPC Endpoint** (plus `logs` endpoint if writing to CloudWatch Logs!).

---

### Q4: How does Amazon VPC CNI Prefix Delegation solve EKS pod density limits?
**Answer:** In legacy secondary IP mode, each EC2 ENI attaches individual `/32` IPs (e.g., `m5.large`: `3 ENIs × 9 IPs + 2 = 29 pods max`). With **Prefix Delegation** on AWS Nitro instances, VPC CNI allocates whole **`/28` CIDR prefixes (16 IPs per slot)** to each ENI — multiplying pod density up to **16×** (jumping `m5.large` from 29 to the Kubernetes 110-pod ceiling) using fewer ENIs and faster pod startup times!

---

### Q5: Compare IRSA (IAM Roles for Service Accounts) vs. Amazon EKS Pod Identity. Why is Pod Identity now preferred?
**Answer:**
- **IRSA** requires creating a cluster-specific IAM OIDC Identity Provider, embedding that cluster's unique OIDC URL inside every IAM Role Trust Policy, and annotating every Kubernetes `ServiceAccount`. Managing 50 clusters meant editing 50 trust policies per role!
- **EKS Pod Identity** uses a lightweight `eks-pod-identity-agent` DaemonSet and a single universal Trust Policy principal (`pods.eks.amazonaws.com` with `sts:AssumeRole` and `sts:TagSession`). One IAM role works seamlessly across 100 clusters, needs **zero Kubernetes YAML annotations**, and natively injects **IAM Session Tags** (`eks-cluster-name`, `kubernetes-namespace`, `kubernetes-service-account`) for ABAC!

---

### Q6: How do you prevent a compromised container in EKS from stealing the Worker Node's IAM Role credentials via EC2 IMDS?
**Answer:** Enforce **IMDSv2** (`HttpTokens = required`) AND set **`HttpPutResponseHopLimit = 1`** on the EKS worker node Launch Template. Because Pod network namespaces sit one routing hop away from the EC2 host interface, an IMDSv2 token PUT request (`TTL = 1`) expires before reaching `169.254.169.254` — blocking containers from accessing Node credentials while allowing host agents (`kubelet`, `aws-node`) to work normally.

---

### Q7: When is AWS Fargate cheaper or more expensive than ECS/EKS on EC2?
**Answer:** Per vCPU-hour, Fargate On-Demand is roughly ~15–20% higher than raw EC2 On-Demand, **but** Fargate eliminates idle cluster headroom waste (EC2 clusters typically average only 35–55% bin-packing utilization!), OS patching labor, and AMI lifecycle costs.
- **Fargate wins** for bursty, spiky, intermittent, small-to-medium microservices and **Fargate Spot** (up to 70% off!).
- **EC2 (with Compute Savings Plans + Karpenter/Spot)** wins for steady-state, 24×7 massive fleets, GPU/Inf2 AI workloads, DaemonSets, or workloads requiring privileged kernel access / NVMe local instance storage.

---

### Q8: Compare Karpenter vs. Kubernetes Cluster Autoscaler on EKS.
**Answer:**
- **Cluster Autoscaler** is tied to pre-configured EC2 **Auto Scaling Groups (ASGs)** with uniform instance types per group — resulting in slow scaling (3–5 min), rigid bin-packing, and sprawling ASG management.
- **Karpenter** talks directly to the **EC2 Fleet API** (`CreateFleet`) without ASGs. It inspects exact unschedulable pod CPU/RAM/GPU/AZ/Spot requirements and provisions the **optimal right-sized instance in ~30–45 seconds**, then continuously **consolidates** underutilized nodes to slash costs!

---

### Q9: Compare ECS Service Connect vs. Amazon VPC Lattice vs. AWS App Mesh.
**Answer:**
- **AWS App Mesh** is the legacy Envoy sidecar mesh (transitioning to EOL in Sept 2026) requiring complex virtual node/router configuration.
- **ECS Service Connect** is AWS's built-in managed Envoy proxy specifically for **ECS-to-ECS** communication (zero internal ALBs, automatic retries, client-side LB, CloudWatch L7 metrics).
- **Amazon VPC Lattice** is a modern **sidecar-less** application networking layer built into the VPC fabric that connects **EKS, ECS, Lambda, and EC2 across different VPCs and accounts** (even with overlapping CIDRs!) using native IAM SigV4 auth policies and weighted canary routing.

---

### Q10: How does the ECS Deployment Circuit Breaker work, and why should you combine it with CloudWatch Deployment Alarms?
**Answer:** By default, if a broken container crashes on startup, ECS retries indefinitely. Enabling **Deployment Circuit Breaker (`rollback = true`)** monitors consecutive task launch failures and automatically rolls back to the previous healthy Task Definition revision once a failure threshold is crossed. Pairing it with **CloudWatch Deployment Alarms** catches subtler bugs where containers pass `/health` checks (stay `RUNNING`) yet throw HTTP `500` errors on business APIs — triggering an automatic rollback before all users are affected!

---

### Q11: What is the difference between ALB Ingress `instance` mode vs. `ip` mode in Amazon EKS?
**Answer:**
- **`instance` mode:** ALB sends traffic to EC2 NodePorts (`30000–32767`), then `kube-proxy` NATs/routes it (often across an extra network hop to another node!).
- **`ip` mode (Recommended):** Leveraging **Amazon VPC CNI**, ALB routes packets **directly to the Pod's VPC IP address** — eliminating extra hops, preserving true client source IP, enabling **EKS Fargate** support (Fargate doesn't support NodePorts!), and accelerating pod readiness.

---

### Q12: How do you protect Amazon ECR container images against accidental overwrite and supply-chain vulnerabilities?
**Answer:**
1. Enable **Tag Immutability (`IMMUTABLE`)** so nobody can silently overwrite `:v1.4.2` with a compromised build (always deploy by immutable SHA-256 digest `@sha256:...` or unique Git commit SHA!).
2. Enable **Amazon Inspector Enhanced Scanning** on ECR for continuous CVE monitoring (on push + re-scanning when new CVEs drop).
3. Enforce **ECR Lifecycle Policies** to purge untagged/old images automatically and use **Pull-Through Cache Rules** for Docker Hub/Quay/GHCR to avoid rate limits and cache upstream base images securely inside your VPC.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
