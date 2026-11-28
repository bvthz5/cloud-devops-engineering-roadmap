# 05 - EKS Networking: VPC CNI Prefix Delegation, IRSA & EKS Pod Identity

> **Focus:** Deep architecture of **Amazon EKS networking and pod-level IAM** — Amazon VPC CNI native VPC IP allocation, solving IP exhaustion via **Prefix Delegation (`/28`)** and **Custom Networking (`100.64.0.0/16`)**, **Security Groups for Pods**, **AWS Load Balancer Controller (IP mode)**, and comparing **IRSA (OIDC)** vs. modern **EKS Pod Identity**.

---

## 🌐 1. Amazon VPC CNI Architecture & The IP Exhaustion Crisis

By default, Amazon EKS runs the **Amazon VPC CNI plugin (`aws-node` DaemonSet)**. Unlike overlay networks (Calico VXLAN/Flannel) that encapsulate pod packets, VPC CNI assigns **every Kubernetes Pod a real, routable VPC private IP address** directly from secondary IPs attached to the worker node's Elastic Network Interfaces (ENIs).

### Why VPC CNI Is Fast — and Its Classic Bottleneck
- **Advantage:** Native VPC wire speed (zero overlay encapsulation overhead), full VPC Flow Logs visibility per Pod IP, and direct ALB-to-Pod IP routing!
- **Bottleneck (Legacy Secondary IP Mode):** Every EC2 instance type has hard hardware limits on `Max ENIs` and `IPs per ENI`.
  - Formula: `Max Pods = (Max ENIs × (IPs per ENI - 1)) + 2`
  - Example: An `m5.large` supports `3 ENIs × (10 - 1) + 2 = 29 Pods max` — leaving 60% of CPU/RAM wasted if running small microservices!
  - Even worse: A 50-node cluster in a `/24` subnet (251 usable IPs) instantly runs out of VPC IPs!

### 1.1 Solution A: VPC CNI Prefix Delegation (16× Higher Pod Density!)
Instead of attaching single `/32` secondary IPs to an ENI, **Prefix Delegation** attaches entire **`/28` CIDR blocks (16 IPs per slot)** to each Nitro EC2 ENI!
- An `m5.large` jumps from **29 pods → 110 pods** (Kubernetes ceiling) using just **1–2 ENIs**!
- **Enable via AWS CLI / `kubectl`:**
```bash
kubectl set env daemonset aws-node -n kube-system ENABLE_PREFIX_DELEGATION=true
kubectl set env daemonset aws-node -n kube-system WARM_PREFIX_TARGET=1
```
*(Caveat: Subnets need contiguous `/28` free blocks; use `WARM_PREFIX_TARGET=1` on small subnets so CNI doesn't hoard unused prefixes!)*

### 1.2 Solution B: Custom Networking (CGNAT Secondary CIDR) & IPv6 Clusters
When corporate RFC 1918 IP space (`10.x.x.x`) is scarce:
1. **Custom Networking:** Associate a non-routable **CGNAT secondary CIDR (`100.64.0.0/16`)** with the VPC for Pods while worker nodes stay in small `10.0.x.x` subnets (`AWS_VPC_K8S_CNI_CUSTOM_NETWORK_CFG=true` + `ENIConfig` CRD).
2. **IPv6 EKS Clusters (Modern Best Practice):** Pods receive globally unique `/128` IPv6 addresses (from a `/56` VPC allocation = trillions of IPs!), completely eliminating IPv4 exhaustion forever while still communicating with IPv4 endpoints via NAT64/DNS64.

### 1.3 Security Groups for Pods & AWS Load Balancer Controller
- **Security Groups for Pods:** Attaches branch ENIs (`ENABLE_POD_ENI=true`) and `SecurityGroupPolicy` CRDs so a specific Payment Pod gets its own dedicated SG allowed into RDS port `5432`, while other pods on the **exact same EC2 node** are blocked!
- **AWS Load Balancer Controller (`alb.ingress.kubernetes.io/target-type: ip`):** Routes traffic straight from the ALB to Pod IPs (skipping `kube-proxy` and extra NodePort hops, preserving client source IP and reducing latency!).

---

## 🔐 2. Pod-Level IAM: IRSA vs. Amazon EKS Pod Identity

**Never attach application IAM permissions (S3, DynamoDB, Secrets Manager) to the EKS Worker Node IAM Role!** If one container on a node is compromised, the attacker inherits every permission of every other pod sharing that EC2 node via IMDS (`169.254.169.254`). Instead, bind least-privilege IAM Roles directly to **Kubernetes ServiceAccounts**.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│               IRSA (OIDC)  vs.  EKS POD IDENTITY (MODERN STANDARD)                     │
│                                                                                        │
│  [1] LEGACY / CLASSIC: IRSA (IAM Roles for Service Accounts)                           │
│  Pod SA Annotation ──► Projected JWT Token ──► STS AssumeRoleWithWebIdentity           │
│                                                  ▲ (Validates Cluster OIDC Issuer URL) │
│  Limitation: Every new cluster needs a new OIDC Provider + updated IAM Trust Policy!   │
│                                                                                        │
│  [2] MODERN AWS STANDARD: EKS POD IDENTITY                                             │
│  Pod (kubelet token) ──► EKS Pod Identity Agent DaemonSet ──► EKS Auth API ──► STS     │
│                                                                ▲                       │
│  IAM Role Trust Policy: Principal = "pods.eks.amazonaws.com" (1 Role works across ALL  │
│  clusters without editing trust policies! Supports IAM Session Tags for ABAC!)         │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Feature Comparison: IRSA vs. EKS Pod Identity

| Capability | IRSA (OIDC Web Identity) | EKS Pod Identity (Recommended) |
| :--- | :--- | :--- |
| **OIDC Identity Provider Required?** | ✅ Yes (must create per EKS cluster) | ❌ **No!** Managed natively by EKS API |
| **IAM Role Reuse Across Clusters** | Hard — must edit Role Trust Policy for every new cluster OIDC ID | **Effortless** — single trust policy (`pods.eks.amazonaws.com`) works across 100 clusters! |
| **IAM Session Tags (ABAC)** | ❌ Not natively injected | ✅ Automatically injects `eks-cluster-name`, `kubernetes-namespace`, `kubernetes-service-account`! |
| **Kubernetes Manifest Changes** | Must annotate every `ServiceAccount` with `eks.amazonaws.com/role-arn` | **Zero manifest annotations needed** — mapped via AWS API (`PodIdentityAssociation`)! |
| **Prerequisites** | OIDC Provider + Mutating Webhook (built-in) | Install `eks-pod-identity-agent` EKS Add-on + modern AWS SDK |
| **Cross-Account / Fargate Support** | Supported on EC2 & EKS Fargate | Supported on EC2 nodes & EKS Auto Mode (use IRSA for EKS Fargate until parity) |

---

## 🛠️ 3. Complete Foundation Setup: EKS Pod Identity & IRSA

### 3.1 Setting Up EKS Pod Identity (Console, CLI & Terraform)
**AWS CLI v2:**
```bash
# 1. Install the EKS Pod Identity Agent add-on on your cluster
aws eks create-addon \
  --cluster-name prod-eks-cluster \
  --addon-name eks-pod-identity-agent

# 2. Create IAM Role trusting pods.eks.amazonaws.com (reusable across ALL clusters!)
cat <<'EOF' > pod-identity-trust.json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "pods.eks.amazonaws.com" },
    "Action": ["sts:AssumeRole", "sts:TagSession"]
  }]
}
EOF

aws iam create-role \
  --role-name prod-orders-s3-reader \
  --assume-role-policy-document file://pod-identity-trust.json

aws iam attach-role-policy \
  --role-name prod-orders-s3-reader \
  --policy-arn arn:aws:iam::123456789012:policy/OrdersS3ReadOnlyPolicy

# 3. Map the IAM Role directly to Namespace + Kubernetes ServiceAccount!
aws eks create-pod-identity-association \
  --cluster-name prod-eks-cluster \
  --namespace payments \
  --service-account orders-sa \
  --role-arn arn:aws:iam::123456789012:role/prod-orders-s3-reader
```

**Terraform:**
```hcl
resource "aws_eks_addon" "pod_identity" {
  cluster_name = aws_eks_cluster.main.name
  addon_name   = "eks-pod-identity-agent"
}

resource "aws_eks_pod_identity_association" "orders" {
  cluster_name    = aws_eks_cluster.main.name
  namespace       = "payments"
  service_account = "orders-sa"
  role_arn        = aws_iam_role.orders_s3_reader.arn
}
```

### 3.2 Setting Up IRSA (Still Required for EKS Fargate & Legacy Tooling)
```bash
# 1. Associate OIDC provider via eksctl
eksctl utils associate-iam-oidc-provider --cluster prod-eks-cluster --approve

# 2. Create IAM Role + Annotated Kubernetes ServiceAccount in one command
eksctl create iamserviceaccount \
  --cluster prod-eks-cluster \
  --namespace payments \
  --name orders-irsa-sa \
  --attach-policy-arn arn:aws:iam::123456789012:policy/OrdersS3ReadOnlyPolicy \
  --approve
```

**Resulting Kubernetes ServiceAccount YAML (IRSA):**
```yaml
apiVersion: v1
kind: ServiceAccount
metadata:
  name: orders-irsa-sa
  namespace: payments
  annotations:
    eks.amazonaws.com/role-arn: arn:aws:iam::123456789012:role/eksctl-prod-orders-irsa-role
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Amazon Elastic Kubernetes Service EKS Architecture](./04-Amazon-Elastic-Kubernetes-Service-EKS-Architecture.md) | [Index](../../../README.md) | [06 - Container Observability Container Insights and App Mesh →](./06-Container-Observability-Container-Insights-and-App-Mesh.md) |
