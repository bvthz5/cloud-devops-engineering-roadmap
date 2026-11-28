# 11 - MCQ: AWS Container Services (ECR, ECS, Fargate & EKS)

> **Instructions:** Test your production architecture knowledge of Amazon ECR, ECS, Fargate, EKS VPC CNI, IRSA/Pod Identity, and VPC Lattice. Check answers and explanations below.

---

### Questions

**1. An ECS Fargate task fails to start with `ResourceInitializationError: unable to pull secrets or registry auth` when attempting to inject a secret from AWS Secrets Manager and pull an image from private ECR. Which IAM role is missing permissions?**
- A) Task Role (`taskRoleArn`)
- B) Task Execution Role (`executionRoleArn`)
- C) ECS Service-Linked Role
- D) EC2 Instance Profile Role

**2. You deploy ECS Fargate tasks in completely private subnets with NO NAT Gateway. You created Interface VPC Endpoints for `ecr.api`, `ecr.dkr`, and `logs`, yet image pulls still time out. What critical VPC Endpoint is missing?**
- A) `ec2.amazonaws.com` Interface Endpoint
- B) **Amazon S3 Gateway VPC Endpoint** (ECR stores Docker image layers in S3)
- C) `sts.amazonaws.com` Interface Endpoint
- D) Route 53 Resolver Endpoint

**3. Which ECS container networking mode is mandatory for AWS Fargate and assigns every Task its own dedicated VPC ENI, private IP, and Security Group?**
- A) `bridge`
- B) `host`
- C) `awsvpc`
- D) `none`

**4. An EKS cluster using the Amazon VPC CNI on `m6i.large` nodes is hitting the 29-pod-per-node limit even though CPU utilization is only 25%. What is the AWS-recommended way to increase pod density up to 110 pods per node?**
- A) Switch to `hostNetwork: true` for all pods.
- B) Enable **VPC CNI Prefix Delegation** (`ENABLE_PREFIX_DELEGATION=true`) to allocate `/28` IP blocks per ENI slot.
- C) Attach 10 Application Load Balancers to each node.
- D) Disable `kube-proxy` on all worker nodes.

**5. Why is **Amazon EKS Pod Identity** generally preferred over legacy **IRSA** for new multi-cluster EKS deployments?**
- A) EKS Pod Identity eliminates the need to create cluster-specific OIDC providers and lets one IAM Role Trust Policy (`pods.eks.amazonaws.com`) work across multiple clusters with zero ServiceAccount YAML annotations.
- B) EKS Pod Identity attaches IAM permissions directly to the EC2 worker node so all pods share them.
- C) IRSA cannot access Amazon S3 or DynamoDB.
- D) EKS Pod Identity automatically replaces Kubernetes RBAC.

**6. A container running on an Amazon EKS EC2 worker node must be blocked from querying EC2 Instance Metadata (`169.254.169.254`) to steal the Worker Node's IAM Role credentials. Which Launch Template setting enforces this?**
- A) Disable IMDSv2 and enable IMDSv1.
- B) Require IMDSv2 (`HttpTokens = required`) AND set **`HttpPutResponseHopLimit = 1`**.
- C) Set `HttpPutResponseHopLimit = 2`.
- D) Enable Security Group egress blocking on port 443.

**7. An ECS Fargate container built on an Apple Silicon (M3) laptop crashes immediately on launch with `standard_init_linux.go: exec user process caused: exec format error`. What is the cause?**
- A) Missing `healthCheck` in the Task Definition.
- B) CPU architecture mismatch — an `ARM64` container image was deployed to an `X86_64` Fargate Task Definition.
- C) Container exceeded 512 MB memory (`OOMKilled`).
- D) The ECR repository has Tag Immutability enabled.

**8. Which ECS Service feature automatically halts a failing rolling deployment and reverts to the previous stable Task Definition revision when new tasks repeatedly fail or trigger a CloudWatch Alarm?**
- A) ECS Service Connect
- B) ECS Deployment Circuit Breaker (`rollback = true`) + Deployment Alarms
- C) ECS Capacity Provider Managed Draining
- D) AWS FireLens

**9. You need a sidecar-less Layer-7 service mesh to connect microservices running across **Amazon EKS**, **Amazon ECS**, and **AWS Lambda** located in **three different AWS accounts and VPCs with overlapping `10.0.0.0/16` CIDRs**, enforced by native IAM policies. Which service fits best?**
- A) AWS Cloud Map
- B) ECS Service Connect
- C) Amazon VPC Lattice
- D) Network Load Balancer (NLB)

**10. An ECS container exits unexpectedly with Exit Code `137` (`SIGKILL`). What does this indicate?**
- A) Application exited cleanly via `SIGTERM`.
- B) Container was killed by the Linux OOM Killer for exceeding its configured hard memory limit.
- C) IAM `AccessDenied` calling DynamoDB.
- D) ALB health check returned HTTP `404`.

**11. Which EKS cluster autoscaling tool talks directly to the EC2 Fleet API without Auto Scaling Groups, provisions right-sized Spot/Graviton nodes in under 45 seconds, and continuously consolidates underutilized nodes?**
- A) Horizontal Pod Autoscaler (HPA)
- B) Vertical Pod Autoscaler (VPA)
- C) Karpenter
- D) AWS App Runner

**12. How do you route Amazon ECS container logs dynamically to Amazon Data Firehose, OpenSearch, or Datadog without building custom log-shipping daemons inside your app container?**
- A) Enable `awslogs` with Infrequent Access.
- B) Use **AWS FireLens** (`logDriver: awsfirelens`) with an AWS for Fluent Bit sidecar container.
- C) Enable CloudTrail Data Events on the ECS cluster.
- D) Attach an EFS volume to `/var/log`.

---

### ✅ Answer Key & Explanations

1. **B** — The **Task Execution Role (`executionRoleArn`)** authorizes ECS/Fargate infrastructure to pull ECR images, fetch startup secrets, and push logs to CloudWatch.
2. **B** — ECR stores image layers in Amazon S3, so private VPCs without NAT require an **S3 Gateway VPC Endpoint** in addition to `ecr.api` and `ecr.dkr`.
3. **C** — `awsvpc` gives each task a dedicated ENI and Security Group and is the sole supported network mode on AWS Fargate.
4. **B** — **Prefix Delegation** assigns `/28` blocks (16 IPs) per ENI slot on Nitro instances, increasing pod density up to 16×.
5. **A** — **EKS Pod Identity** uses the universal `pods.eks.amazonaws.com` trust principal, eliminates per-cluster OIDC management and YAML annotations, and injects ABAC Session Tags.
6. **B** — Requiring IMDSv2 with `HttpPutResponseHopLimit = 1` prevents packets originating inside container namespaces (1 hop away) from obtaining an IMDSv2 session token.
7. **B** — `exec format error` indicates an `arm64` vs. `amd64` (`x86_64`) binary mismatch; match `runtimePlatform.cpuArchitecture` or build multi-arch images via `docker buildx`.
8. **B** — **ECS Deployment Circuit Breaker** with `rollback = true` and Deployment Alarms automates safe rollbacks on broken rollouts.
9. **C** — **Amazon VPC Lattice** provides sidecar-less L7 discovery, IAM AuthZ, and canary routing across EKS, ECS, Lambda, and EC2 across VPCs/accounts — even with overlapping CIDRs.
10. **B** — Exit code `137` (`128 + 9 = SIGKILL`) on Linux containers almost always signifies an **OOM Kill** due to exceeding the container/task memory limit.
11. **C** — **Karpenter** bypasses ASGs to provision right-sized nodes directly via EC2 Fleet APIs and continuously consolidates idle compute.
12. **B** — **AWS FireLens** uses a lightweight Fluent Bit sidecar (`awsfirelens`) to filter and route ECS logs to S3, Firehose, OpenSearch, Splunk, or Datadog.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
