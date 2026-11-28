# 10 - Hands-On Practice: End-to-End Serverless CRUD API (API Gateway + Lambda + DynamoDB)

> **Project Goal:** Build and deploy a complete, production-ready **Serverless Tasks CRUD REST API** using **Amazon API Gateway (HTTP API v2)**, **AWS Lambda (Python 3.12 on ARM64 Graviton2)**, **Amazon DynamoDB (On-Demand)**, and **CloudWatch Logs (14-day retention)** — tested live with `curl` (`POST`, `GET`, `DELETE`) and completely cleaned up at the end!

---

## 🏗️ Demo Project Architecture

```text
[ Client / curl ]
       │ HTTPS (POST /tasks, GET /tasks, GET /tasks/{id}, DELETE /tasks/{id})
       ▼
[ Amazon API Gateway (HTTP API v2) ] ──► Auto-Deploy $default Stage
       │ Lambda Proxy Integration (Payload Format 2.0)
       ▼
[ AWS Lambda (Python 3.12 / ARM64) ] ──► CloudWatch Logs (/aws/lambda/lab-tasks-api, 14d)
       │ Least-Privilege IAM Role (DynamoDB CRUD on lab-tasks ONLY!)
       ▼
[ Amazon DynamoDB Table: lab-tasks ] (PAY_PER_REQUEST | PK: taskId)
```

**Estimated Cost:** **\$0.00** (100% covered inside AWS Always-Free Tier for Lambda, DynamoDB, and HTTP API!).

---

## 🛠️ Phase 1: Create DynamoDB Table & Least-Privilege IAM Role

```bash
export AWS_REGION="us-east-1"
export ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)

# 1. Create DynamoDB Table (On-Demand Serverless Billing)
aws dynamodb create-table \
  --table-name lab-tasks \
  --attribute-definitions AttributeName=taskId,AttributeType=S \
  --key-schema AttributeName=taskId,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST \
  --region "$AWS_REGION"

aws dynamodb wait table-exists --table-name lab-tasks --region "$AWS_REGION"

# 2. Create Lambda Execution Role with Least-Privilege DynamoDB Access
cat <<'EOF' > lambda-trust.json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": { "Service": "lambda.amazonaws.com" },
    "Action": "sts:AssumeRole"
  }]
}
EOF

aws iam create-role --role-name LabTasksLambdaRole --assume-role-policy-document file://lambda-trust.json

aws iam attach-role-policy \
  --role-name LabTasksLambdaRole \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole

cat <<EOF > ddb-policy.json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": ["dynamodb:PutItem", "dynamodb:GetItem", "dynamodb:Scan", "dynamodb:DeleteItem"],
    "Resource": "arn:aws:dynamodb:${AWS_REGION}:${ACCOUNT_ID}:table/lab-tasks"
  }]
}
EOF

aws iam put-role-policy \
  --role-name LabTasksLambdaRole \
  --policy-name LabTasksDynamoDBCrud \
  --policy-document file://ddb-policy.json

sleep 10
```

---

## 🐍 Phase 2: Write Production Python 3.12 Lambda Handler & Deploy

```bash
mkdir -p serverless-tasks-demo && cd serverless-tasks-demo

cat <<'EOF' > app.py
import json
import os
import uuid
import datetime
import boto3

# Initialize SDK client OUTSIDE handler for warm sandbox connection reuse!
dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(os.environ["TABLE_NAME"])

def _resp(status, body):
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(body),
    }

def handler(event, context):
    route_key = event.get("routeKey", "")
    path_params = event.get("pathParameters") or {}
    print(json.dumps({"level": "INFO", "route": route_key, "requestId": context.aws_request_id}))

    try:
        if route_key == "POST /tasks":
            payload = json.loads(event.get("body") or "{}")
            if not payload.get("title"):
                return _resp(400, {"error": "Field 'title' is required"})
            item = {
                "taskId": str(uuid.uuid4())[:8],
                "title": payload["title"],
                "status": payload.get("status", "OPEN"),
                "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
            }
            table.put_item(Item=item)
            return _resp(201, item)

        if route_key == "GET /tasks":
            items = table.scan(Limit=50).get("Items", [])
            return _resp(200, {"count": len(items), "tasks": items})

        if route_key == "GET /tasks/{id}":
            res = table.get_item(Key={"taskId": path_params["id"]})
            if "Item" not in res:
                return _resp(404, {"error": "Task not found"})
            return _resp(200, res["Item"])

        if route_key == "DELETE /tasks/{id}":
            table.delete_item(Key={"taskId": path_params["id"]})
            return _resp(200, {"deleted": path_params["id"]})

        return _resp(404, {"error": f"Unsupported route: {route_key}"})
    except Exception as exc:
        print(json.dumps({"level": "ERROR", "error": str(exc)}))
        return _resp(500, {"error": "Internal server error"})
EOF

zip -q function.zip app.py

# Pre-create Log Group with explicit 14-day retention (never leave "Never Expire"!)
aws logs create-log-group --log-group-name "/aws/lambda/lab-tasks-api" --region "$AWS_REGION"
aws logs put-retention-policy --log-group-name "/aws/lambda/lab-tasks-api" --retention-in-days 14 --region "$AWS_REGION"

# Create ARM64 Graviton2 Lambda Function with Active X-Ray Tracing
export LAMBDA_ARN=$(aws lambda create-function \
  --function-name lab-tasks-api \
  --runtime python3.12 \
  --architectures arm64 \
  --role "arn:aws:iam::${ACCOUNT_ID}:role/LabTasksLambdaRole" \
  --handler app.handler \
  --memory-size 256 \
  --timeout 10 \
  --tracing-config Mode=Active \
  --environment "Variables={TABLE_NAME=lab-tasks}" \
  --zip-file fileb://function.zip \
  --region "$AWS_REGION" \
  --query FunctionArn --output text)
```

---

## 🚪 Phase 3: Wire Up Amazon API Gateway HTTP API (v2)

```bash
# 1. Create HTTP API
export API_ID=$(aws apigatewayv2 create-api \
  --name lab-tasks-http-api \
  --protocol-type HTTP \
  --region "$AWS_REGION" \
  --query ApiId --output text)

# 2. Create Lambda Proxy Integration (Payload Format 2.0)
export INTEGRATION_ID=$(aws apigatewayv2 create-integration \
  --api-id "$API_ID" \
  --integration-type AWS_PROXY \
  --integration-uri "$LAMBDA_ARN" \
  --payload-format-version 2.0 \
  --region "$AWS_REGION" \
  --query IntegrationId --output text)

# 3. Create CRUD Routes
for ROUTE in "POST /tasks" "GET /tasks" "GET /tasks/{id}" "DELETE /tasks/{id}"; do
  aws apigatewayv2 create-route \
    --api-id "$API_ID" \
    --route-key "$ROUTE" \
    --target "integrations/$INTEGRATION_ID" \
    --region "$AWS_REGION" >/dev/null
done

# 4. Deploy $default Stage with Auto-Deploy
aws apigatewayv2 create-stage \
  --api-id "$API_ID" \
  --stage-name '$default' \
  --auto-deploy \
  --region "$AWS_REGION" >/dev/null

# 5. Grant API Gateway Permission to Invoke Lambda
aws lambda add-permission \
  --function-name lab-tasks-api \
  --statement-id AllowHttpApiInvoke \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:${AWS_REGION}:${ACCOUNT_ID}:${API_ID}/*/*" \
  --region "$AWS_REGION" >/dev/null

export API_URL="https://${API_ID}.execute-api.${AWS_REGION}.amazonaws.com"
echo "LIVE API ENDPOINT: ${API_URL}"
```

---

## ✅ Phase 4: Live End-to-End Verification (`curl` + CloudWatch Logs)

```bash
# 1. CREATE a new task (POST /tasks)
TASK_ID=$(curl -s -X POST "${API_URL}/tasks" \
  -H "Content-Type: application/json" \
  -d '{"title":"Master AWS Serverless & CloudWatch","status":"IN_PROGRESS"}' | tee /dev/stderr | python3 -c "import sys,json; print(json.load(sys.stdin)['taskId'])")

# 2. LIST all tasks (GET /tasks)
curl -s "${API_URL}/tasks" && echo ""

# 3. GET single task (GET /tasks/{id})
curl -s "${API_URL}/tasks/${TASK_ID}" && echo ""

# 4. DELETE task (DELETE /tasks/{id})
curl -s -X DELETE "${API_URL}/tasks/${TASK_ID}" && echo ""

# 5. Stream Live Structured JSON Logs from CloudWatch!
aws logs tail "/aws/lambda/lab-tasks-api" --since 5m --region "$AWS_REGION"
```

---

## 🧹 Phase 5: Complete Cleanup
```bash
aws apigatewayv2 delete-api --api-id "$API_ID" --region "$AWS_REGION"
aws lambda delete-function --function-name lab-tasks-api --region "$AWS_REGION"
aws dynamodb delete-table --table-name lab-tasks --region "$AWS_REGION"
aws logs delete-log-group --log-group-name "/aws/lambda/lab-tasks-api" --region "$AWS_REGION"
aws iam delete-role-policy --role-name LabTasksLambdaRole --policy-name LabTasksDynamoDBCrud
aws iam detach-role-policy --role-name LabTasksLambdaRole --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
aws iam delete-role --role-name LabTasksLambdaRole
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
