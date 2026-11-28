# 06 - Container Observability: Container Insights, FireLens, AMP & VPC Lattice / App Mesh

> **Focus:** Full-stack observability and Layer-7 service networking for ECS and EKS — **CloudWatch Container Insights (Enhanced Observability)**, **AWS FireLens** (Fluent Bit log routing), **Amazon Managed Service for Prometheus (AMP)** & **Managed Grafana (AMG)**, and the service mesh evolution from **AWS App Mesh** to **Amazon VPC Lattice** and **ECS Service Connect**.

---

## 📊 1. CloudWatch Container Insights (Enhanced Observability)

**CloudWatch Container Insights** collects, aggregates, and summarizes granular compute metrics and diagnostic logs from **Amazon ECS**, **AWS Fargate**, and **Amazon EKS** using Embedded Metric Format (EMF) — giving SREs immediate visibility into container restarts, OOM kills, throttling, and persistent volume saturation.

### 1.1 Enhanced Observability Metrics (ECS & EKS)
| Telemetry Layer | Key Metrics Collected | Operational Insight |
| :--- | :--- | :--- |
| **Cluster & Node** | `node_cpu_utilization`, `node_memory_utilization`, `node_filesystem_utilization`, `node_network_total_bytes` | Detect node-level CPU/RAM starvation & disk pressure before pods get evicted. |
| **Pod / Task / Container** | `pod_cpu_utilization_over_pod_limit`, `pod_memory_utilization_over_pod_limit`, `pod_number_of_container_restarts`, `container_oom_kills` | Pinpoint containers hitting cgroup limits (`CrashLoopBackOff` / Exit Code `137`)! |
| **Kube-State & Control Plane** | `apiserver_request_total`, `etcd_request_duration_seconds`, `coredns_dns_requests_total`, NVIDIA **GPU** utilization | Monitor EKS API latency, CoreDNS bottlenecks, and AI/ML GPU utilization. |

### 1.2 Enabling Container Insights (Foundation Setup)
- **On Amazon EKS (1-Click Managed Add-on):**
  ```bash
  # Requires CloudWatchAgentServerPolicy on Node IAM Role or EKS Pod Identity!
  aws eks create-addon \
    --cluster-name prod-eks-cluster \
    --addon-name amazon-cloudwatch-observability
  ```
  *(Automatically deploys both the CloudWatch Agent DaemonSet for metrics/Application Signals AND Fluent Bit DaemonSet for container stdout/application/host/dataplane logs!)*
- **On Amazon ECS (Cluster Setting):**
  ```bash
  aws ecs update-cluster-settings \
    --cluster prod-core-cluster \
    --settings name=containerInsights,value=enhanced
  ```

---

## 🔥 2. Advanced Container Log Routing: AWS FireLens (Fluent Bit)

Sending every container log directly via `awslogs` to CloudWatch Logs Standard class can get expensive at scale or lock logs out of external SIEMs (Datadog, Splunk, OpenSearch, S3). **AWS FireLens** embeds an ultra-lightweight **Fluent Bit** sidecar (~20 MB RAM) inside your ECS Task Definition to filter, redact, and route logs dynamically!

```json
{
  "containerDefinitions": [
    {
      "name": "log_router",
      "image": "public.ecr.aws/aws-observability/aws-for-fluent-bit:stable",
      "essential": true,
      "firelensConfiguration": { "type": "fluentbit" },
      "memoryReservation": 50
    },
    {
      "name": "payments-app",
      "image": "123456789012.dkr.ecr.us-east-1.amazonaws.com/payments:v3",
      "logConfiguration": {
        "logDriver": "awsfirelens",
        "options": {
          "Name": "firehose",
          "region": "us-east-1",
          "delivery_stream": "prod-app-logs-to-s3-parquet"
        }
      }
    }
  ]
}
```

---

## 📈 3. Open-Source Cloud-Native Stack: ADOT + AMP + AMG

For Kubernetes teams standardized on **PromQL** and **OpenTelemetry**, AWS provides fully managed serverless backends so you never have to run HA Thanos/Cortex or Grafana servers:
- **ADOT (AWS Distro for OpenTelemetry):** Scrapes `/metrics` endpoints in EKS/ECS and sends Prometheus remote-write metrics to **AMP** and traces to **X-Ray**.
- **Amazon Managed Service for Prometheus (AMP):** Serverless, Prometheus-compatible TSDB with automatic multi-AZ scaling and IAM SigV4 authentication (also offers an **agentless EKS scraper**!).
- **Amazon Managed Grafana (AMG):** Enterprise visualization connecting AMP, CloudWatch, X-Ray, OpenSearch, and Athena in one dashboard with IAM Identity Center (SSO) RBAC.

---

## 🕸️ 4. Service Mesh Evolution: AWS App Mesh → Amazon VPC Lattice & ECS Service Connect

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│            EVOLUTION OF AWS CONTAINER SERVICE-TO-SERVICE NETWORKING                    │
│                                                                                        │
│  LEGACY: AWS App Mesh (Sidecar-Heavy Envoy)  ──►  MODERN: Amazon VPC Lattice           │
│  • Requires Envoy sidecar in every task/pod       • SIDECAR-LESS! Built into AWS VPC   │
│  • Complex VirtualNode/VirtualRouter CRDs           Hyperplane (zero CPU/RAM overhead) │
│  • Deprecated for new customers (EOL Sept 2026)   • Connects EKS + ECS + Lambda + EC2  │
│                                                     across DIFFERENT VPCs & ACCOUNTS   │
│  FOR ECS-ONLY WORKLOADS: ECS Service Connect      • Native IAM AuthZ Policies + TLS +  │
│  • Managed Envoy with 5 lines of JSON               Weighted Canary Routing (90/10)    │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 4.1 Architecture Comparison

| Feature | AWS App Mesh (Legacy / Retiring) | ECS Service Connect | Amazon VPC Lattice (Modern Cross-Compute Mesh) |
| :--- | :--- | :--- | :--- |
| **Data Plane Architecture** | Envoy proxy sidecar in every pod/task | AWS-managed Envoy sidecar (ECS only) | **Sidecar-less** (native AWS VPC network fabric!) |
| **Supported Compute** | ECS, EKS, EC2 | **ECS only** | **EKS, ECS, Lambda, EC2, Auto Scaling Groups** |
| **Cross-VPC / Overlapping CIDRs** | Requires VPC Peering / Transit Gateway | Single cluster / Cloud Map namespace | **Native cross-VPC & cross-account** even with overlapping `10.0.0.0/16` CIDRs! |
| **Zero-Trust AuthN/AuthZ** | mTLS via ACM Private CA | TLS encryption (ACM / KMS) | **Native IAM Auth Policies (SigV4)** + TLS at Layer 7 |
| **Traffic Management** | Virtual Routers (weighted/retries) | Client-side LB, retries, timeouts | Listener rules (path/header/weighted canary 95%/5%) |
| **Operational Status** | **Transitioning to EOL (Sept 2026)** — migrate new workloads to VPC Lattice / Service Connect! | Active AWS Standard for ECS | **Active AWS Standard for Multi-Compute / EKS** |

### 4.2 Terraform: Amazon VPC Lattice Service Connecting EKS + Lambda with Weighted Canary
```hcl
resource "aws_vpclattice_service_network" "prod_mesh" {
  name      = "prod-microservices-mesh"
  auth_type = "AWS_IAM"
}

resource "aws_vpclattice_service" "orders" {
  name      = "orders-service"
  auth_type = "AWS_IAM"
}

resource "aws_vpclattice_listener" "https" {
  name               = "https-canary"
  protocol           = "HTTPS"
  service_identifier = aws_vpclattice_service.orders.id

  default_action {
    forward {
      target_groups {
        target_group_identifier = aws_vpclattice_target_group.eks_v1.id
        weight                  = 90
      }
      target_groups {
        target_group_identifier = aws_vpclattice_target_group.lambda_v2.id
        weight                  = 10
      }
    }
  }
}
```
*(With the **AWS Gateway API Controller for EKS**, Kubernetes engineers define VPC Lattice routes natively using standard Kubernetes `Gateway` and `HTTPRoute` YAML manifests!)*

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - EKS Networking VPC CNI and IAM Roles for Service Accounts IRSA](./05-EKS-Networking-VPC-CNI-and-IAM-Roles-for-Service-Accounts-IRSA.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
