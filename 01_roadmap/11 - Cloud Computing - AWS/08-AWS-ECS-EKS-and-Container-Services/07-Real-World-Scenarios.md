# 07 - Real-World Scenarios: Enterprise ECS & EKS Container Architectures

> **Focus:** Four real-world production engineering case studies solving VPC IP exhaustion in EKS, zero-downtime Fargate rollbacks, least-privilege multi-tenant IAM migrations, and massive container FinOps reductions with Fargate Spot and Karpenter.

---

## 🚨 Scenario 1: Rescuing a 250-Node EKS Cluster from VPC Subnet IP Exhaustion

### The Crisis
During a holiday traffic surge, a retail company's EKS Horizontal Pod Autoscaler (HPA) tried to scale checkout pods from 80 to 400. Suddenly, hundreds of pods froze in `ContainerCreating` with `FailedCreatePodSandBox: failed to assign an IP address to container`. Even though worker nodes had 70% free CPU, their 3 private `/24` subnets (753 usable IPs total) were 100% exhausted by ENI warm IP pools!

### Production Engineering Solution
1. **Immediate Relief (10 minutes):** Tuned VPC CNI environment variables (`WARM_IP_TARGET=5`, `MINIMUM_IP_TARGET=10`) to stop idle nodes from pre-allocating unused `/32` secondary IPs.
2. **Short-Term Density Fix:** Enabled **VPC CNI Prefix Delegation (`ENABLE_PREFIX_DELEGATION=true`)** on Nitro worker nodes, boosting `m6i.large` pod capacity from **29 → 110 pods** and cutting total node count in half.
3. **Permanent Architectural Fix:** Attached a non-routable **CGNAT secondary CIDR (`100.64.0.0/16` = 65,536 IPs)** to the VPC and enabled **VPC CNI Custom Networking (`ENIConfig`)** so Pods pull IPs exclusively from `100.64.0.0/16` while Nodes and ALBs remain in corporate RFC 1918 subnets.

### Result
Zero IP exhaustion incidents during subsequent 5× Black Friday peaks; EC2 cluster node count dropped 38% thanks to higher pod packing density.

---

## 🔄 Scenario 2: Eliminating Bad Deployments on ECS Fargate with Circuit Breakers & Service Connect

### The Crisis
A FinTech startup ran 14 microservices on ECS Fargate connected through 14 separate Internal ALBs (costing ~\$380/month in idle LCU/ALB fees + extra hop latency). Worse, when a developer pushed a broken environment variable to `billing-api`, ECS kept infinitely launching and killing crashing tasks for 4 hours until someone noticed!

### Production Engineering Solution
1. **Enabled ECS Deployment Circuit Breaker (`enable = true, rollback = true`)** paired with **Deployment CloudWatch Alarms** (`Target5XXCount > 5`). Now, if newly deployed tasks fail health checks or spike 5xx errors, ECS halts the rollout and **automatically restores the previous stable Task Definition in < 90 seconds**.
2. **Migrated Internal Service-to-Service Traffic to ECS Service Connect:** Decommissioned 12 internal ALBs (keeping only 2 internet-facing ALBs). Microservices now call `http://billing-api:8080` directly over Service Connect with automatic Envoy retries, TLS, and per-route latency dashboards.
3. **Switched Fargate Runtime to `ARM64` (AWS Graviton) + Mixed Capacity Providers** (`base = 2` on Fargate On-Demand, `weight = 4` on Fargate Spot for stateless burst workers).

### Result
- Deployment MTTR plummeted from **4 hours → 75 seconds (fully automated)**.
- Monthly container + load balancer costs dropped **54%**.

---

## 🔐 Scenario 3: Multi-Tenant EKS Least-Privilege Migration (Node Role → EKS Pod Identity)

### The Crisis
An external security audit flagged a critical finding: a shared multi-tenant EKS cluster had `AmazonS3FullAccess` and `AmazonDynamoDBFullAccess` attached directly to the **Worker Node IAM Role** so pods could reach AWS APIs. Any compromised frontend container could read HR payroll S3 buckets via `curl http://169.254.169.254/latest/meta-data/iam/security-credentials/`.

### Production Engineering Solution
1. **Blocked Pod Access to EC2 Instance Metadata Service (IMDS):** Enforced **IMDSv2** with `HttpPutResponseHopLimit = 1` on the EKS node Launch Template so containers (which sit 1 network hop behind the EC2 host) can **never** steal the Node IAM Role credentials!
2. **Deployed `eks-pod-identity-agent` Add-on** across dev, staging, and prod clusters.
3. **Created Microservice-Scoped IAM Roles** trusting `pods.eks.amazonaws.com` (reused identically across all 3 clusters!) using IAM Session Tags (`aws:PrincipalTag/kubernetes-namespace`) for ABAC isolation, and mapped each `(cluster, namespace, service-account)` via `aws_eks_pod_identity_association`.
4. Stripped all business-data permissions from the Node IAM Role (leaving only `AmazonEKSWorkerNodePolicy`, `AmazonEKS_CNI_Policy`, and `AmazonEC2ContainerRegistryReadOnly`).

---

## 💸 Scenario 4: Slashing EKS Compute Spend 62% with Karpenter + Spot Diversification

### The Crisis
An AI analytics SaaS ran EKS with static Managed Node Groups (`m5.2xlarge` On-Demand) scaled by the legacy Kubernetes Cluster Autoscaler. Batch ML/ETL jobs waited **4–6 minutes** for ASG nodes to boot, and heterogeneous GPU/memory-heavy pods suffered massive bin-packing waste.

### Production Engineering Solution
Replaced Cluster Autoscaler with **Karpenter** (running in consolidation mode `WhenEmptyOrUnderutilized`):
- Configured a single `NodePool` allowing **25+ diversified Spot & Graviton instance families** (`c6i`, `c7g`, `m6i`, `m7g`, `r6i`) using `price-capacity-optimized` allocation.
- Enabled **Spot Interruption Handling** (EventBridge → SQS queue watched by Karpenter) so nodes gracefully cordon and drain pods during the 2-minute AWS Spot warning window.
- Configured automatic **consolidation**, right-sizing underutilized `4xlarge` nodes down to `xlarge` nodes continuously during off-peak hours.

### Result
- Pod scale-out time dropped from **5 minutes → 42 seconds**.
- Monthly EKS EC2 spend plunged **62%** with 99.98% batch job reliability.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Container Observability Container Insights and App Mesh](./06-Container-Observability-Container-Insights-and-App-Mesh.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
