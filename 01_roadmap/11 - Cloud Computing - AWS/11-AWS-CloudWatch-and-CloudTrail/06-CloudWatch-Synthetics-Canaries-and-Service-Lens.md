# 06 - CloudWatch Synthetics Canaries, X-Ray, Application Signals & RUM

> **Focus:** End-to-end Application Performance Monitoring (APM) in AWS — outside-in proactive testing with **CloudWatch Synthetics Canaries**, distributed request tracing with **AWS X-Ray** and **ADOT**, unified **CloudWatch Application Signals / ServiceLens** service maps & SLOs, **CloudWatch RUM** (Real User Monitoring), and **Internet Monitor**.

---

## 🏗️ 1. The Complete Full-Stack Observability Picture

Infrastructure metrics (CPU/RAM) tell you if servers are healthy, **not** whether customers can actually log in and complete checkout. AWS combines four APM capabilities into a single correlated glass:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                   AWS FULL-STACK APM & DISTRIBUTED OBSERVABILITY                       │
│                                                                                        │
│   OUTSIDE-IN PROBING                     REAL END-USER BROWSERS                        │
│  ┌──────────────────────────────┐       ┌────────────────────────────────────────────┐ │
│  │ CloudWatch Synthetics Canary │       │ CloudWatch RUM (Real User Monitoring)      │ │
│  │ Headless Chrome (Playwright/ │       │ Tiny JS snippet in browser: Core Web Vitals│ │
│  │ Puppeteer / Selenium) runs   │       │ (LCP, FID, CLS), JS errors, geo latency    │ │
│  │ every 1–5 min even at 3 AM!  │       └─────────────────────┬──────────────────────┘ │
│  └──────────────┬───────────────┘                             │                        │
│                 │ X-Amzn-Trace-Id Header                      │                        │
│                 ▼                                             ▼                        │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │     API Gateway / ALB  ──►  ECS / EKS / Lambda  ──►  RDS / DynamoDB / SQS        │  │
│  │      (Auto-Instrumented via AWS Distro for OpenTelemetry [ADOT] / X-Ray SDK)     │  │
│  └──────────────────────────────────────┬───────────────────────────────────────────┘  │
│                                         ▼                                              │
│  ┌──────────────────────────────────────────────────────────────────────────────────┐  │
│  │            CLOUDWATCH APPLICATION SIGNALS & SERVICELENS                          │  │
│  │  • Auto-Discovered Topology Service Map (Red/Amber/Green health per edge)        │  │
│  │  • Golden Signals (RED: Rate, Errors, Duration p99) + Built-in SLO Tracking      │  │
│  │  • 1-Click Correlation: Slow Trace Span ──► Exact CloudWatch Logs ──► Metrics    │  │
│  └──────────────────────────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 🐤 2. Amazon CloudWatch Synthetics Canaries

**Canaries** are configurable, headless Chromium/Python scripts packaged as managed Lambda functions that continuously verify your endpoints, APIs, login flows, and checkout journeys — **even when you have zero real user traffic** (e.g., right after a 2 AM deployment!).

### 2.1 The 6 Built-In Canary Blueprints

| Blueprint | What It Tests | Captures |
| :--- | :--- | :--- |
| **Heartbeat Monitoring** | Loads URL(s), verifies HTTP 200 status & TLS certificate validity. | Full-page PNG screenshot, HAR waterfall file, console logs. |
| **API Canary** | Executes multi-step REST/GraphQL calls (`POST /login` → extract JWT → `GET /orders`) and asserts JSON body. | Request/response headers, payload assertions, latency breakdown. |
| **Broken Link Checker** | Crawls your website up to `N` links checking for `404`/`500` dead links. | Detailed broken-link inventory report in S3. |
| **Visual Monitoring** | Compares rendered screenshots pixel-by-pixel against a golden baseline image. | Fails if CSS breaks or UI elements disappear above a % threshold! |
| **Canary Recorder (Chrome Ext)** | Records real clicks/form inputs in Chrome and exports executable Puppeteer/Playwright script. | End-to-end SaaS login & shopping cart checkout verification. |
| **VPC Internal Canary** | Attached to private subnets inside your VPC to test internal ALBs/APIs not exposed to the internet. | Private network reachability & internal DNS resolution checks. |

### 2.2 Production Playwright API + Heartbeat Canary (Node.js `syn-nodejs-playwright`)
```javascript
const { synthetics } = require('@aws/synthetics-playwright');
const log = require('SyntheticsLogger');

exports.handler = async () => {
    const browser = await synthetics.launch();
    const context = await browser.newContext();
    const page = await synthetics.newPage(context);

    // Step 1: Load Home Page & Verify HTTP 200
    const response = await page.goto('https://shop.example.com', { waitUntil: 'networkidle', timeout: 15000 });
    if (!response || response.status() !== 200) {
        throw new Error(`Homepage returned HTTP ${response ? response.status() : 'NO_RESPONSE'}`);
    }
    await synthetics.takeScreenshot('01-homepage', 'loaded');

    // Step 2: Verify Critical Checkout Health API
    const apiRes = await page.request.get('https://api.example.com/v1/health');
    const body = await apiRes.json();
    if (apiRes.status() !== 200 || body.database !== 'connected') {
        throw new Error(`Health API degraded: ${JSON.stringify(body)}`);
    }

    log.info('Synthetic check passed successfully.');
    await synthetics.close();
};
```

### 2.3 Creating a Canary via Console & Terraform
- **Console:** Open **CloudWatch → Application Monitoring → Synthetics Canaries → Create canary** → Choose *Use a blueprint* (e.g., Heartbeat or API) → Enter URL → Schedule (`Run continuously every 5 minutes`) → Enable **Active X-Ray Tracing** → Configure **CloudWatch Alarm** (`SuccessPercent < 90` over 2 datapoints) → **Create canary**.
- **Cost Tip:** Canaries cost \$0.0012 per run (~$52/month if run every 1 minute 24×7, vs. ~$10.50/month every 5 minutes). Always configure an **S3 Lifecycle Rule** on the canary artifact bucket (`cw-syn-results-*`) to delete screenshots/HAR files after 14–30 days!

```hcl
resource "aws_synthetics_canary" "checkout_probe" {
  name                 = "prod-checkout-probe"
  artifact_s3_location = "s3://${aws_s3_bucket.canary_artifacts.bucket}/checkout/"
  execution_role_arn   = aws_iam_role.canary_role.arn
  handler              = "canary.handler"
  zip_file             = "${path.module}/canary.zip"
  runtime_version      = "syn-nodejs-playwright-1.0"
  start_canary         = true

  run_config {
    timeout_in_seconds = 60
    memory_in_mb       = 1024
    active_tracing     = true # Links canary runs directly to X-Ray Service Map!
  }

  schedule {
    expression = "rate(5 minutes)"
  }
}
```

---

## 🔬 3. Distributed Tracing: AWS X-Ray & OpenTelemetry (ADOT)

When a single checkout request hops across **API Gateway → Auth Lambda → Order ECS Service → SQS → Inventory Service → RDS PostgreSQL**, traditional logs cannot tell you **which hop** added 3.8 seconds of latency. **AWS X-Ray** solves this via distributed trace propagation.

### 3.1 Core X-Ray Concepts
| Concept | Description |
| :--- | :--- |
| **Trace ID (`X-Amzn-Trace-Id`)** | Unique HTTP header injected at the edge (ALB / API GW / Canary) and propagated across every downstream microservice (`Root=1-6748b2a1-24a6f8...`). |
| **Segment** | Work performed by a single compute service (start time, end time, HTTP status, fault/error flags). |
| **Subsegment** | Granular timing inside a segment (e.g., an individual DynamoDB `Query`, SQL statement, or Stripe API call). |
| **Annotations vs. Metadata** | **Annotations** are **indexed** key-value pairs (filterable in X-Ray search, e.g., `tenantId="acme"`). **Metadata** is **unindexed** arbitrary JSON (payload snapshots for debugging). |
| **Sampling Rules** | Control ingestion cost: default records **1st request/second (reservoir)** + **5% of additional traffic**. Customize rules to sample **100% of `/checkout` or `POST /pay`** while sampling 1% of `/health`! |
| **ADOT (AWS Distro for OpenTelemetry)** | Vendor-neutral OpenTelemetry collector replacing legacy X-Ray Daemon — lets you instrument code once with OpenTelemetry SDKs and export traces to **X-Ray**, Jaeger, or Datadog simultaneously! |

### 3.2 Enabling X-Ray Tracing Across AWS Services
- **AWS Lambda:** Toggle **Monitoring and operations tools → Active tracing = Enabled** (CLI: `aws lambda update-function-configuration --function-name checkout --tracing-config Mode=Active`). Requires `AWSXRayDaemonWriteAccess` on the execution role.
- **API Gateway:** Enable **X-Ray Tracing** on the Stage settings.
- **ECS / EKS:** Run the **ADOT Collector** sidecar container (`public.ecr.aws/aws-observability/aws-otel-collector:latest`) listening on UDP 2000 / gRPC 4317 (OTLP).

---

## 🗺️ 4. CloudWatch Application Signals, ServiceLens, RUM & Internet Monitor

### 4.1 CloudWatch Application Signals (Modern Evolution of ServiceLens)
**Application Signals** automatically discovers services across **EKS, ECS, EC2, and Lambda** (zero manual code changes via auto-instrumentation agents), generating:
1. **Live Dependency Service Map:** Visualizes every service, database, S3 bucket, and third-party API edge with color-coded health (**Green** OK, **Orange** 4xx Error, **Red** 5xx Fault, **Purple** Throttled).
2. **Pre-Built RED Metrics (Golden Signals):** Volume (Requests/sec), Availability (%), Faults/Errors, and Latency (`p50/p90/p99`).
3. **Native Service Level Objectives (SLOs):** Define business SLAs (e.g., *"99.9% of `/v1/checkout` requests return HTTP 2xx with latency < 400ms over a rolling 28-day window"*) and track real-time **Error Budget Burn Rate**!
4. **Trace-to-Log Correlation:** Click any red spike on the latency graph → inspect the exact X-Ray waterfall trace → jump directly to the correlated **CloudWatch Logs** filtered by that exact `TraceId`!

### 4.2 CloudWatch RUM & CloudWatch Internet Monitor
| Service | What It Solves | How It Works |
| :--- | :--- | :--- |
| **CloudWatch RUM** | *"Why are Safari mobile users in Germany seeing 6-second page loads while our servers are at 10% CPU?"* | Injects a lightweight JS web client into your SPA (React/Next.js/Angular) collecting real browser **Core Web Vitals** (`LCP`, `INP`, `CLS`), JS exceptions, and slow third-party script loads. |
| **CloudWatch Internet Monitor** | *"Is our latency spike caused by our app, AWS, or a fiber cut at Comcast in Chicago?"* | Uses AWS's global internet telemetry across ISPs and ASNs to pinpoint regional ISP outages impacting your VPC, CloudFront, WorkSpaces, or NLB users — and suggests whether rerouting to another AWS Region fixes it! |

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 05 - Amazon EventBridge Rules and Automated Operations](./05-Amazon-EventBridge-Rules-and-Automated-Operations.md) | [Index](../../../README.md) | [07 - Real World Scenarios →](./07-Real-World-Scenarios.md) |
