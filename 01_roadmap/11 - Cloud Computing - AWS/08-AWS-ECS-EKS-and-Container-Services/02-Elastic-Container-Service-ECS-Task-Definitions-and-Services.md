# 02 - Amazon ECS: Clusters, Task Definitions, Services, Circuit Breakers & Service Connect

> **Focus:** Deep operational architecture of **Amazon Elastic Container Service (ECS)** — Clusters & Capacity Providers, Task Definition anatomy (`executionRoleArn` vs. `taskRoleArn`), networking modes (`awsvpc` vs. `bridge`), ECS Services, Deployment Circuit Breakers, **ECS Service Connect** (built-in service mesh), Auto Scaling, and **ECS Exec**, with Console, CLI, and Terraform setups.

---

## 🏗️ 1. Amazon ECS Core Architecture

**Amazon ECS** is AWS's fully managed, zero-control-plane-cost container orchestrator. Unlike Kubernetes (EKS), ECS requires no control plane upgrades, no etcd management, and integrates natively with IAM, ALB/NLB, CloudWatch, Secrets Manager, and Auto Scaling out of the box.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           AMAZON ECS ARCHITECTURE                                      │
│                                                                                        │
│  [ Application Load Balancer ] ──► Target Group (IP mode for awsvpc)                   │
│                                          │                                             │
│  ┌───────────────────────────────────────▼──────────────────────────────────────────┐  │
│  │  ECS CLUSTER (Logical boundary + Capacity Providers)                             │  │
│  │  Capacity Providers: FARGATE (base=1, weight=1) + FARGATE_SPOT (weight=4)        │  │
│  │                                                                                  │  │
│  │  ┌────────────────────────────────────────────────────────────────────────────┐  │  │
│  │  │  ECS SERVICE (Desired Count = 3 | Rolling + Circuit Breaker | Service Connect)│ │
│  │  │                                                                            │  │  │
│  │  │   ┌───────────────────┐  ┌───────────────────┐  ┌───────────────────┐     │  │  │
│  │  │   │ Task 1 (AZ-a)     │  │ Task 2 (AZ-b)     │  │ Task 3 (AZ-c)     │     │  │  │
│  │  │   │ [App] [Envoy SC]  │  │ [App] [Envoy SC]  │  │ [App] [Envoy SC]  │     │  │  │
│  │  │   │ ENI: 10.0.1.14    │  │ ENI: 10.0.2.27    │  │ ENI: 10.0.3.41    │     │  │  │
│  │  │   └───────────────────┘  └───────────────────┘  └───────────────────┘     │  │  │
│  │  └────────────────────────────────────────────────────────────────────────────┘  │  │
│  └──────────────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### Core Building Blocks
1. **Cluster:** Regional logical grouping of tasks and services backed by **Capacity Providers** (`FARGATE`, `FARGATE_SPOT`, or an **EC2 Auto Scaling Group** with Managed Scaling).
2. **Task Definition:** Immutable, versioned JSON blueprint (`my-api:1`, `my-api:2`) defining containers, images, CPU/memory limits, IAM roles, port mappings, secrets, storage volumes, and log drivers.
3. **Task:** A single running instantiation of a Task Definition (analogous to a Kubernetes **Pod** — all containers inside one Task share the same lifecycle and localhost network when using `awsvpc`).
4. **Service:** Maintains a desired count of identical Tasks across Availability Zones, registers them with ALB/NLB Target Groups, performs zero-downtime rolling or Blue/Green deployments, and auto-scales on CPU/RAM/ALB RequestCountPerTarget.

---

## 🔐 2. The #1 Most Tested ECS Concept: `executionRoleArn` vs. `taskRoleArn`

Mixing up these two IAM roles causes 60% of production ECS deployment failures:

| Attribute | Task Execution Role (`executionRoleArn`) | Task Role (`taskRoleArn`) |
| :--- | :--- | :--- |
| **Who Assumes It?** | **The ECS Control Plane / Container Agent** (before your app starts). | **Your Application Code** inside the running container (via AWS SDK). |
| **What It Authorizes** | Pulling images from **ECR**, sending container logs to **CloudWatch Logs**, injecting secrets from **Secrets Manager / SSM Parameter Store** at startup. | Business logic AWS calls: `s3:PutObject`, `dynamodb:Query`, `sqs:SendMessage`, `kms:Decrypt`, `bedrock:InvokeModel`. |
| **Typical Managed Policy** | `AmazonECSTaskExecutionRolePolicy` + targeted `secretsmanager:GetSecretValue` | Custom least-privilege IAM policy scoped ONLY to that microservice's tables/buckets! |
| **Failure Symptom if Missing** | Task fails before `RUNNING` with `ResourceInitializationError` or `CannotPullContainerError`. | Container starts fine, then app logs `AccessDeniedException` at runtime. |

---

## 📋 3. Production Task Definition JSON & Networking Modes

### 3.1 Networking Modes Compared
| Mode | How It Works | Supported On | Production Recommendation |
| :--- | :--- | :--- | :--- |
| **`awsvpc`** | Every Task receives its own dedicated **VPC ENI**, private IP, and dedicated **Security Group**. | Fargate (mandatory) & EC2 | **Gold Standard** — true pod-level network isolation and zero port conflicts. |
| **`bridge`** | Docker default bridge (`docker0`) with dynamic host port mapping (`hostPort: 0`). | EC2 only | Legacy; shares host Security Group across all tasks on the EC2 node. |
| **`host`** | Container shares the EC2 host's network namespace directly (lowest overhead). | EC2 only | Specialized daemon/monitoring agents; cannot run two copies on same port. |

### 3.2 Production Task Definition Blueprint (Fargate + Secrets + HealthCheck + CloudWatch Logs)
```json
{
  "family": "prod-checkout-api",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "runtimePlatform": {
    "cpuArchitecture": "ARM64",
    "operatingSystemFamily": "LINUX"
  },
  "executionRoleArn": "arn:aws:iam::123456789012:role/ecsTaskExecutionRole",
  "taskRoleArn": "arn:aws:iam::123456789012:role/checkoutApiTaskRole",
  "containerDefinitions": [
    {
      "name": "checkout-api",
      "image": "123456789012.dkr.ecr.us-east-1.amazonaws.com/checkout-api:v2.4.1",
      "essential": true,
      "portMappings": [
        { "name": "http-8080", "containerPort": 8080, "protocol": "tcp", "appProtocol": "http" }
      ],
      "secrets": [
        {
          "name": "DB_PASSWORD",
          "valueFrom": "arn:aws:secretsmanager:us-east-1:123456789012:secret:prod/checkout/db:password::"
        }
      ],
      "healthCheck": {
        "command": ["CMD-SHELL", "curl -f http://localhost:8080/health || exit 1"],
        "interval": 30, "timeout": 5, "retries": 3, "startPeriod": 45
      },
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/prod-checkout-api",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      },
      "readonlyRootFilesystem": true
    }
  ]
}
```
*(Notice `"cpuArchitecture": "ARM64"` — AWS Graviton on Fargate saves ~20% instantly!)*

---

## 🔄 4. ECS Services: Deployment Strategies, Circuit Breaker & Service Connect

### 4.1 Deployment Controllers & Circuit Breaker Auto-Rollback
| Controller | How Deployments Work | Rollback Mechanism |
| :--- | :--- | :--- |
| **ECS Rolling Update + Circuit Breaker** | Launches new tasks (`maximumPercent: 200`), drains old tasks (`minimumHealthyPercent: 100`). | **Deployment Circuit Breaker (`rollback = true`)** detects repeated task crashes or CloudWatch Alarm breaches and **automatically rolls back** to the last known-good Task Definition revision! |
| **AWS CodeDeploy (Blue/Green)** | Provisions full Green fleet on a second ALB Target Group, shifts traffic (`Canary10Percent5Minutes` / `Linear`), keeps Blue warm for instant cutback. | Instant ALB listener switch back to Blue Target Group on CloudWatch Alarm failure. |

### 4.2 ECS Service Connect vs. Legacy Service Discovery (Cloud Map)
- **Legacy Cloud Map:** DNS-only (`orders.prod.local`). Clients cache stale DNS IPs when tasks die, causing transient connection errors and zero Layer-7 retries/metrics.
- **Amazon ECS Service Connect (Recommended):** Injects a lightweight AWS-managed Envoy proxy sidecar automatically into tasks — giving you **client-side Layer-7 load balancing, automatic retries, TLS encryption, graceful connection draining, and per-route latency/error CloudWatch metrics** with zero ALB hops between internal microservices!

### 4.3 Debugging Live Containers Securely with ECS Exec (Zero Bastions/SSH!)
Instead of opening port 22 or installing SSH daemons inside containers, enable **`enableExecuteCommand = true`** on your ECS Service (uses AWS Systems Manager Session Manager over encrypted TLS and audits every command to CloudTrail/CloudWatch Logs!):
```bash
aws ecs execute-command \
  --cluster prod-core-cluster \
  --task 7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d \
  --container checkout-api \
  --interactive \
  --command "/bin/sh"
```

---

## 🛠️ 5. Foundation Setup: Terraform ECS Service with Circuit Breaker, Capacity Providers & Service Connect

```hcl
resource "aws_ecs_cluster" "prod" {
  name = "prod-core-cluster"
  setting {
    name  = "containerInsights"
    value = "enhanced"
  }
}

resource "aws_ecs_cluster_capacity_providers" "prod" {
  cluster_name       = aws_ecs_cluster.prod.name
  capacity_providers = ["FARGATE", "FARGATE_SPOT"]

  default_capacity_provider_strategy {
    capacity_provider = "FARGATE"
    base              = 2 # Always keep 2 baseline tasks on On-Demand Fargate
    weight            = 1
  }
  default_capacity_provider_strategy {
    capacity_provider = "FARGATE_SPOT"
    weight            = 3 # Scale bursts 75% onto Fargate Spot (up to 70% cheaper!)
  }
}

resource "aws_ecs_service" "checkout" {
  name                   = "checkout-api"
  cluster                = aws_ecs_cluster.prod.id
  task_definition        = aws_ecs_task_definition.checkout.arn
  desired_count          = 3
  enable_execute_command = true

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  deployment_alarms {
    alarm_names = ["prod-checkout-5xx-alarm"]
    enable      = true
    rollback    = true
  }

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = [aws_security_group.checkout_tasks.id]
    assign_public_ip = false
  }

  service_connect_configuration {
    enabled   = true
    namespace = aws_service_discovery_http_namespace.prod.arn
    service {
      port_name      = "http-8080"
      discovery_name = "checkout-api"
      client_alias {
        port     = 8080
        dns_name = "checkout-api"
      }
    }
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - Amazon Elastic Container Registry ECR](./01-Amazon-Elastic-Container-Registry-ECR.md) | [Index](../../../README.md) | [03 - AWS Fargate Serverless Container Compute →](./03-AWS-Fargate-Serverless-Container-Compute.md) |
