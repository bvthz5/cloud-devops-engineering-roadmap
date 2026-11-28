# 03 - Amazon API Gateway: REST vs. HTTP vs. WebSocket APIs, Authorizers & Throttling

> **Focus:** Production design of **Amazon API Gateway** — choosing between **HTTP API**, **REST API**, and **WebSocket API**, endpoint types (Edge, Regional, Private VPC), authentication & authorizers (JWT, Cognito, IAM, Lambda Authorizers), token-bucket throttling & usage plans, caching, canary stages, and Terraform/CLI setup.

---

## 🏗️ 1. Amazon API Gateway Architecture

**Amazon API Gateway** is a fully managed Layer-7 API front door handling TLS termination, authentication, rate limiting, request transformation, caching, and observability before forwarding traffic to **AWS Lambda**, **ECS/EKS (via VPC Link)**, **Step Functions**, **SQS/DynamoDB (direct AWS service integration)**, or external HTTP backends.

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                           AMAZON API GATEWAY REQUEST LIFECYCLE                         │
│                                                                                        │
│  [ Mobile / SPA / Partner Client ] ──► HTTPS + Custom Domain (ACM + Route 53 Alias)    │
│                                              │                                         │
│                                              ▼                                         │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │  1. AWS WAF (REST API only, or via CloudFront for HTTP API)                      │  │
│  │  2. AUTHORIZER: IAM SigV4 │ Native OIDC/JWT │ Cognito │ Lambda Authorizer (Cache)│  │
│  │  3. THROTTLING: Account Limit (10k RPS / 5k Burst) │ Stage │ Route │ Usage Plan  │  │
│  │  4. API CACHE (REST API optional encrypted cache: 0.5 GB – 237 GB)               │  │
│  │  5. REQUEST VALIDATION & VTL MAPPING (REST API) / Direct Proxy (HTTP API)        │  │
│  └──────────────────────────┬─────────────────────────────┬─────────────────────────┘  │
│                             ▼                             ▼                            │
│              [ AWS Lambda / Step Functions ]   [ VPC Link ──► Private ALB / NLB / ECS ]│
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## ⚖️ 2. REST API vs. HTTP API vs. WebSocket API (Critical Decision Matrix!)

Choosing **HTTP API** instead of **REST API** when you don't need advanced enterprise API management cuts costs by **~71%** and drops gateway latency by **~50%**:

| Feature | HTTP API (v2) | REST API (v1) | WebSocket API (v2) |
| :--- | :--- | :--- | :--- |
| **Pricing (us-east-1)** | **~\$1.00 / million requests** | **~\$3.50 / million requests** | \$1.00 / million messages + connection minutes |
| **Latency Overhead** | Ultra-low (~10 ms) | Standard (~20–30 ms) | Persistent bi-directional stateful TCP |
| **Native OIDC / OAuth2 JWT Authorizer** | ✅ **Built-in** (Auth0, Okta, Cognito, Entra ID — zero Lambda!) | ❌ Requires Lambda Authorizer (or Cognito) | ❌ Lambda / IAM Authorizer on `$connect` |
| **API Keys & Usage Plans (Quotas)** | ❌ Not supported | ✅ **Supported** (monetize / throttle per partner) | ❌ Not supported |
| **Direct AWS WAF Attachment** | ❌ (Must place **CloudFront + WAF** in front!) | ✅ **Direct native attachment** | ❌ |
| **Private VPC Endpoint (`execute-api`)** | ❌ (Public Regional only) | ✅ **Private REST API** (100% inside VPC!) | ❌ |
| **Response Caching (Per-Stage)** | ❌ Not built-in | ✅ Built-in encrypted cache (TTL 0–3600s) | ❌ |
| **Request Validation & VTL Templates** | ❌ Lightweight proxy only | ✅ JSON Schema validation + VTL transformation + Direct SQS/DynamoDB proxy! | Route selection expressions (`$connect`, `$disconnect`, `$default`) |
| **Canary Stage Deployments** | ❌ Manual stage routing | ✅ Native percentage canary (`95% / 5%`) | ❌ |
| **Hard Integration Timeout** | **30 seconds** (non-adjustable) | **29 seconds** default (now **raisable via quota request**!) | 29 seconds per route |
| **Best Fit** | Modern serverless Lambda/ECS proxy APIs with JWT/Cognito auth (default choice!). | Enterprise B2B APIs needing API Keys/Usage Plans, native WAF, Private VPC-only APIs, or Direct AWS Service integration. | Real-time chat apps, live trading tickers, multiplayer dashboards. |

---

## 🌐 3. REST API Endpoint Types

| Endpoint Type | Routing Behavior | Use Case |
| :--- | :--- | :--- |
| **Edge-Optimized** | Routed through an AWS-managed CloudFront distribution (TLS terminates at nearest Edge POP). | Geographically distributed global clients (note: you don't control the managed CloudFront settings). |
| **Regional** | Terminates directly in your API's AWS Region. | Clients in the same region, OR when attaching **your own CloudFront distribution** (gives you full WAF/caching control!). |
| **Private** | Accessible **only** from inside your VPC (or Direct Connect/VPN) via an **`execute-api` Interface VPC Endpoint** + Resource Policy. | Internal enterprise microservices that must **never** be exposed to the public internet! |

---

## 🔐 4. Authentication & Authorization Mechanisms

1. **Native JWT Authorizer (HTTP API):** Validates OAuth2/OIDC JWTs (Auth0, Okta, Cognito, Google, Entra ID) natively at the gateway edge — **zero Lambda invocation cost or cold start!**
2. **Amazon Cognito User Pool Authorizer (REST API):** Validates Cognito ID/Access tokens directly with scope-based authorization.
3. **IAM (`AWS_IAM` SigV4):** Ideal for service-to-service or cross-account internal APIs where callers sign requests with temporary STS IAM credentials.
4. **Lambda Authorizer (Custom Authorizer):** Runs your Lambda function to validate custom tokens/API keys/session cookies and returns an IAM Policy (REST) or Simple Boolean (`{ "isAuthorized": true, "context": {...} }` for HTTP API).
   - **CRITICAL PRODUCTION TIP:** Always enable **Authorizer Result Caching** (e.g., `TTL = 300s`) so a 5,000 RPS spike doesn't invoke your authorizer Lambda 5,000 times/second!
   - **Caching Gotcha:** On REST APIs with a **TOKEN** authorizer cached across multiple routes, return a wildcard resource (`arn:aws:execute-api:region:acct:apiId/stage/*/*`) instead of the single `methodArn`, otherwise Route B gets `403` from Route A's cached policy!

---

## 🚦 5. Throttling, Mutual TLS & Terraform Foundation Setup

### Token-Bucket Throttling Hierarchy
API Gateway enforces a **Token Bucket** algorithm at 4 layers (most restrictive wins):
1. **Account-level default:** **10,000 RPS** steady-state, **5,000 concurrent burst** (soft quota — request increase before load tests!).
2. **Usage Plan / API Key (REST only):** Per-customer throttle (e.g., Free Tier = 10 RPS / 10k req/month; Enterprise = 500 RPS).
3. **Stage-level** → **Method/Route-level** (protect expensive endpoints like `POST /reports/export` at 5 RPS so one endpoint can't starve `/health` or `/login`!).

### Terraform: Production HTTP API v2 with JWT Authorizer, Access Logs & Throttling
```hcl
resource "aws_apigatewayv2_api" "orders" {
  name          = "prod-orders-http-api"
  protocol_type = "HTTP"

  cors_configuration {
    allow_origins = ["https://app.example.com"]
    allow_methods = ["GET", "POST", "PUT", "DELETE", "OPTIONS"]
    allow_headers = ["Authorization", "Content-Type"]
    max_age       = 3600
  }
}

resource "aws_apigatewayv2_authorizer" "jwt" {
  api_id           = aws_apigatewayv2_api.orders.id
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]
  name             = "cognito-jwt-auth"

  jwt_configuration {
    audience = [aws_cognito_user_pool_client.web.id]
    issuer   = "https://cognito-idp.us-east-1.amazonaws.com/${aws_cognito_user_pool.main.id}"
  }
}

resource "aws_apigatewayv2_stage" "prod" {
  api_id      = aws_apigatewayv2_api.orders.id
  name        = "$default"
  auto_deploy = true

  default_route_settings {
    throttling_burst_limit = 500
    throttling_rate_limit  = 1000
    detailed_metrics_enabled = true
  }

  access_log_settings {
    destination_arn = aws_cloudwatch_log_group.api_access.arn
    format = jsonencode({
      requestId      = "$context.requestId"
      ip             = "$context.identity.sourceIp"
      routeKey       = "$context.routeKey"
      status         = "$context.status"
      latencyMs      = "$context.responseLatency"
      integrationErr = "$context.integrationErrorMessage"
    })
  }
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Lambda Layers Container Images and Runtimes](./02-Lambda-Layers-Container-Images-and-Runtimes.md) | [Index](../../../README.md) | [04 - Event Driven Integration EventBridge SQS and SNS →](./04-Event-Driven-Integration-EventBridge-SQS-and-SNS.md) |
