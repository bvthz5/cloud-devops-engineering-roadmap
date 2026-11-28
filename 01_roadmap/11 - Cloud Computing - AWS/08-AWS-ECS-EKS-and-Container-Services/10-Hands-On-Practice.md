# 10 - Hands-On Practice: End-to-End ECS Fargate + ECR + ALB Deployment Project

> **Project Goal:** Containerize a production-style Node.js/Python web API, push an immutable Docker image to **Amazon ECR**, configure least-privilege **IAM Task Execution & Task Roles**, create a **CloudWatch Log Group**, provision an **Application Load Balancer**, and deploy an **Amazon ECS Fargate Service** with **Deployment Circuit Breaker Auto-Rollback** and **Target Tracking Auto Scaling** — verified live via HTTPS/HTTP and cleanly torn down!

---

## 🏗️ Demo Project Architecture

```text
[ Developer / Docker CLI ] ──► [ Amazon ECR Private Repo (Immutable Tags + Scan) ]
                                                    │ (Image Pull via Execution Role)
                                                    ▼
[ Internet ] ──► [ Application Load Balancer (:80) ] ──► [ Target Group (IP Mode, /health) ]
                                                                     │
                                            ┌────────────────────────┴───────────────────────┐
                                            ▼                                                ▼
                               [ Fargate Task 1 (AZ-a) ]                        [ Fargate Task 2 (AZ-b) ]
                                 • Container: :8080                               • Container: :8080
                                 • Logs ──► CloudWatch (/ecs/lab-fargate-api)     • Circuit Breaker: ON
```

---

## 🛠️ Phase 1: Build Local Container & Push to Amazon ECR

### Step 1.1 Create Sample App + Production Multi-Stage `Dockerfile`
```bash
mkdir ecs-fargate-demo && cd ecs-fargate-demo

cat <<'EOF' > server.js
const http = require('http');
const os = require('os');
const PORT = process.env.PORT || 8080;

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'healthy', host: os.hostname() }));
  }
  console.log(JSON.stringify({ level: 'INFO', path: req.url, host: os.hostname(), ts: new Date().toISOString() }));
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ message: 'Hello from Amazon ECS Fargate!', container: os.hostname(), version: 'v1.0.0' }));
});

server.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
EOF

cat <<'EOF' > Dockerfile
FROM node:20-alpine
WORKDIR /app
COPY server.js .
USER node
EXPOSE 8080
CMD ["node", "server.js"]
EOF
```

### Step 1.2 Create Private ECR Repository (Immutable Tags) & Push Image
```bash
export AWS_REGION="us-east-1"
export ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
export ECR_URI="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/lab-fargate-api"

aws ecr create-repository \
  --repository-name lab-fargate-api \
  --image-tag-mutability IMMUTABLE \
  --image-scanning-configuration scanOnPush=true \
  --region "$AWS_REGION"

aws ecr get-login-password --region "$AWS_REGION" | \
  docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"

docker build --platform linux/amd64 -t "${ECR_URI}:v1.0.0" .
docker push "${ECR_URI}:v1.0.0"
```

---

## 🔐 Phase 2: Create CloudWatch Log Group, IAM Execution Role & Networking

```bash
# 1. Create CloudWatch Log Group with 14-day retention
aws logs create-log-group --log-group-name "/ecs/lab-fargate-api" --region "$AWS_REGION"
aws logs put-retention-policy --log-group-name "/ecs/lab-fargate-api" --retention-in-days 14 --region "$AWS_REGION"

# 2. Create ECS Task Execution Role
cat <<'EOF' > ecs-trust.json
{
  "Version": "2012-10-17",
  "Statement": [{ "Effect": "Allow", "Principal": { "Service": "ecs-tasks.amazonaws.com" }, "Action": "sts:AssumeRole" }]
}
EOF

aws iam create-role --role-name LabEcsTaskExecutionRole --assume-role-policy-document file://ecs-trust.json
aws iam attach-role-policy \
  --role-name LabEcsTaskExecutionRole \
  --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy

# 3. Discover Default VPC & Subnets for quick lab launch
export VPC_ID=$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text --region "$AWS_REGION")
read -r SUBNET_1 SUBNET_2 <<< $(aws ec2 describe-subnets --filters Name=vpc-id,Values="$VPC_ID" --query 'Subnets[0:2].SubnetId' --output text --region "$AWS_REGION")

# 4. Create ALB Security Group (Port 80 from Internet) & Task Security Group (Port 8080 ONLY from ALB!)
export ALB_SG=$(aws ec2 create-security-group --group-name lab-ecs-alb-sg --description "ALB HTTP" --vpc-id "$VPC_ID" --query GroupId --output text --region "$AWS_REGION")
aws ec2 authorize-security-group-ingress --group-id "$ALB_SG" --protocol tcp --port 80 --cidr 0.0.0.0/0 --region "$AWS_REGION"

export TASK_SG=$(aws ec2 create-security-group --group-name lab-ecs-task-sg --description "Fargate Tasks" --vpc-id "$VPC_ID" --query GroupId --output text --region "$AWS_REGION")
aws ec2 authorize-security-group-ingress --group-id "$TASK_SG" --protocol tcp --port 8080 --source-group "$ALB_SG" --region "$AWS_REGION"
```

---

## ⚖️ Phase 3: Provision ALB & Target Group (`target-type ip`)

```bash
export ALB_ARN=$(aws elbv2 create-load-balancer \
  --name lab-fargate-alb \
  --subnets "$SUBNET_1" "$SUBNET_2" \
  --security-groups "$ALB_SG" \
  --scheme internet-facing \
  --type application \
  --region "$AWS_REGION" \
  --query 'LoadBalancers[0].LoadBalancerArn' --output text)

export ALB_DNS=$(aws elbv2 describe-load-balancers --load-balancer-arns "$ALB_ARN" --query 'LoadBalancers[0].DNSName' --output text --region "$AWS_REGION")

export TG_ARN=$(aws elbv2 create-target-group \
  --name lab-fargate-tg \
  --protocol HTTP \
  --port 8080 \
  --vpc-id "$VPC_ID" \
  --target-type ip \
  --health-check-path "/health" \
  --health-check-interval-seconds 15 \
  --healthy-threshold-count 2 \
  --region "$AWS_REGION" \
  --query 'TargetGroups[0].TargetGroupArn' --output text)

aws elbv2 create-listener \
  --load-balancer-arn "$ALB_ARN" \
  --protocol HTTP \
  --port 80 \
  --default-actions Type=forward,TargetGroupArn="$TG_ARN" \
  --region "$AWS_REGION"
```

---

## 🚀 Phase 4: Create ECS Cluster, Register Task Definition & Deploy Fargate Service

```bash
# 1. Create ECS Cluster with Container Insights enabled
aws ecs create-cluster \
  --cluster-name lab-fargate-cluster \
  --settings name=containerInsights,value=enabled \
  --capacity-providers FARGATE FARGATE_SPOT \
  --region "$AWS_REGION"

# 2. Register Task Definition
cat <<EOF > task-def.json
{
  "family": "lab-fargate-api",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "arn:aws:iam::${ACCOUNT_ID}:role/LabEcsTaskExecutionRole",
  "containerDefinitions": [{
    "name": "api",
    "image": "${ECR_URI}:v1.0.0",
    "essential": true,
    "portMappings": [{ "containerPort": 8080, "protocol": "tcp" }],
    "logConfiguration": {
      "logDriver": "awslogs",
      "options": {
        "awslogs-group": "/ecs/lab-fargate-api",
        "awslogs-region": "${AWS_REGION}",
        "awslogs-stream-prefix": "ecs"
      }
    }
  }]
}
EOF

aws ecs register-task-definition --cli-input-json file://task-def.json --region "$AWS_REGION"

# 3. Create ECS Service (2 tasks across 2 AZs + Circuit Breaker Auto-Rollback!)
aws ecs create-service \
  --cluster lab-fargate-cluster \
  --service-name lab-fargate-api-svc \
  --task-definition lab-fargate-api \
  --desired-count 2 \
  --launch-type FARGATE \
  --deployment-configuration "deploymentCircuitBreaker={enable=true,rollback=true},maximumPercent=200,minimumHealthyPercent=100" \
  --network-configuration "awsvpcConfiguration={subnets=[$SUBNET_1,$SUBNET_2],securityGroups=[$TASK_SG],assignPublicIp=ENABLED}" \
  --load-balancers "targetGroupArn=$TG_ARN,containerName=api,containerPort=8080" \
  --region "$AWS_REGION"
```

### Verify Live Deployment & Load Balancing!
Wait ~60 seconds for both Fargate tasks to pass ALB `/health` checks, then curl your live ALB endpoint repeatedly — watch the `container` hostname alternate across both AZ tasks!
```bash
for i in 1 2 3 4; do curl -s "http://${ALB_DNS}/" && echo ""; done

# Verify live JSON logs streaming into CloudWatch Logs!
aws logs tail "/ecs/lab-fargate-api" --since 5m --region "$AWS_REGION"
```

---

## 🧹 Phase 5: Complete Teardown (Stop All Charges!)
```bash
aws ecs update-service --cluster lab-fargate-cluster --service lab-fargate-api-svc --desired-count 0 --region "$AWS_REGION"
aws ecs delete-service --cluster lab-fargate-cluster --service lab-fargate-api-svc --force --region "$AWS_REGION"
aws ecs delete-cluster --cluster lab-fargate-cluster --region "$AWS_REGION"
aws elbv2 delete-load-balancer --load-balancer-arn "$ALB_ARN" --region "$AWS_REGION"
sleep 15
aws elbv2 delete-target-group --target-group-arn "$TG_ARN" --region "$AWS_REGION"
aws ec2 delete-security-group --group-id "$TASK_SG" --region "$AWS_REGION"
aws ec2 delete-security-group --group-id "$ALB_SG" --region "$AWS_REGION"
aws ecr delete-repository --repository-name lab-fargate-api --force --region "$AWS_REGION"
aws logs delete-log-group --log-group-name "/ecs/lab-fargate-api" --region "$AWS_REGION"
aws iam detach-role-policy --role-name LabEcsTaskExecutionRole --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy
aws iam delete-role --role-name LabEcsTaskExecutionRole
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
