# 02 - AWS Lambda: Packaging, Layers, Container Images, Runtimes & SnapStart

> **Focus:** Deep operational engineering of **AWS Lambda deployment artifacts, runtimes, and startup acceleration** — ZIP vs. 10 GB Container Images, Lambda Layers & Extensions, Managed vs. Custom (`provided.al2023`) runtimes, ARM64 Graviton2, **Lambda SnapStart**, **Provisioned vs. Reserved Concurrency**, Function URLs, and Response Streaming.

---

## 📦 1. Packaging Formats: ZIP Archives vs. Container Images (Up to 10 GB)

| Feature | `.zip` Deployment Package | Container Image (via Amazon ECR) |
| :--- | :--- | :--- |
| **Max Uncompressed Size** | **250 MB** (code + all Layers combined); 50 MB direct upload / >50 MB via S3 | **10 GB** (ideal for ML models, FFmpeg, LibreOffice, PyTorch, Playwright!) |
| **Base Runtime Management** | AWS automatically patches managed OS/runtime security updates | **You** own OS/base-image patching and rebuilds via CI/CD |
| **Lambda Layers Support** | ✅ Yes (up to 5 layers mounted in `/opt`) | ❌ No (bake dependencies directly into Dockerfile layers) |
| **Cold Start Profile** | Fastest (sub-100ms for Python/Node/Rust) | Optimized via AWS lazy-chunk caching, still slightly heavier for giant images |
| **Local Testing** | `sam local invoke` | Standard `docker run` using Lambda Runtime Interface Emulator (RIE) |

### Production Container Image `Dockerfile` (Python 3.12 + ARM64)
```dockerfile
FROM public.ecr.aws/lambda/python:3.12-arm64

COPY requirements.txt ${LAMBDA_TASK_ROOT}/
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py ${LAMBDA_TASK_ROOT}/
CMD ["app.handler"]
```
*(If using a custom non-AWS base image like Alpine/Debian, install the open-source **AWS Lambda Runtime Interface Client [RIC]** so your image speaks the Lambda Runtime API.)*

---

## 🧅 2. Lambda Layers & Lambda Extensions

### 2.1 Lambda Layers (`/opt` Directory Sharing)
A **Lambda Layer** is a versioned `.zip` archive extracted into **`/opt`** at runtime so multiple functions share common libraries (e.g., `psycopg2`, `pydantic`, `requests`, company auth SDKs, or `ffmpeg` binaries) without re-uploading 40 MB per function.
- **Hard Limits:** Max **5 layers** per function; total unzipped size of function + all layers ≤ **250 MB**.
- **Required Directory Structure:**
  - Python: `python/lib/python3.12/site-packages/` (or `python/`)
  - Node.js: `nodejs/node_modules/`
  - Binaries: `bin/` (automatically added to `$PATH`)

```bash
# Build & publish a reusable Python Layer via AWS CLI v2
mkdir -p layer/python
pip install requests aws-lambda-powertools -t layer/python
(cd layer && zip -r ../powertools-layer.zip python)

aws lambda publish-layer-version \
  --layer-name prod-python-powertools \
  --zip-file fileb://powertools-layer.zip \
  --compatible-runtimes python3.12 python3.13 \
  --compatible-architectures arm64 x86_64
```

### 2.2 Lambda Extensions (Sidecars for Serverless!)
**Extensions** run as parallel processes inside the Firecracker execution environment (packaged as a Layer or baked into a Container Image) to integrate monitoring/security/config tools cleanly:
- **AWS Parameters and Secrets Lambda Extension:** Caches SSM Parameter Store & Secrets Manager values locally on `http://localhost:2773` — eliminating repeated Secrets Manager API charges and cutting latency from 40 ms → <1 ms!
- **AWS Distro for OpenTelemetry (ADOT) / Datadog / Dynatrace Extensions:** Ship telemetry asynchronously after the handler returns.

---

## ⚙️ 3. Runtimes, CPU Architecture (ARM64) & Startup Acceleration

### 3.1 Managed vs. Custom Runtimes (`provided.al2023`)
- **Managed Runtimes:** `python3.13`, `nodejs22.x`, `java21`, `dotnet8`, `ruby3.3`. AWS patches the OS/runtime automatically, but deprecates old runtimes on a strict lifecycle schedule.
- **Custom Runtimes (`provided.al2023`):** Mandatory for **Go**, **Rust**, **C++**, or **PHP/Bref**. Compiled Go/Rust static binaries (`bootstrap`) deliver **15–40 ms cold starts** and tiny 128 MB memory footprints!
- **CPU Architecture (`arm64` Graviton2):** Delivers up to **34% better price-performance** (~20% lower per-ms cost + faster execution) than `x86_64` for interpreted and compiled workloads.

### 3.2 Cold Start Elimination: SnapStart vs. Provisioned Concurrency

| Feature | AWS Lambda SnapStart | Provisioned Concurrency (PC) | Reserved Concurrency |
| :--- | :--- | :--- | :--- |
| **How It Works** | Pre-initializes your function at publish time, snapshots the **Firecracker microVM RAM & disk state**, encrypts/caches it, and resumes from snapshot on cold start! | Keeps `N` pre-warmed execution environments alive 24×7 (or on Application Auto Scaling schedule). | Sets **both** a guaranteed concurrency ceiling AND dedicated reservation from the account's 1,000 pool (does **NOT** warm sandboxes!). |
| **Cold Start Reduction** | Up to **90% faster** (Java Spring Boot: 6s → 350ms!) | **Zero cold starts** (100% pre-warmed) | **0%** (does NOT reduce cold starts!) |
| **Supported Runtimes** | **Java 11+, Python 3.12+, .NET 8+** (Published Versions/Aliases only!) | All runtimes (ZIP & Container Images) | All runtimes |
| **Cost** | **Free** for Java; small snapshot cache/restore fee for Python & .NET | Hourly idle fee per provisioned GB-second (expensive if left idle 24×7!) | **Free** |
| **Critical Gotcha** | Must ensure uniqueness (random seeds, TLS sockets, DB connections) using **CRaC runtime hooks** (`beforeCheckpoint` / `afterRestore`)! | Only applies when invoking a **Published Version or Alias** (never `$LATEST`!). | Setting Reserved Concurrency to **`0`** is an instant **Emergency Kill Switch** to stop runaway billing! |

### 3.3 Function URLs & Response Streaming
- **Lambda Function URLs:** Dedicated HTTPS endpoint (`https://<id>.lambda-url.<region>.on.aws/`) with **zero API Gateway fee**, supporting `AWS_IAM` or `NONE` auth + CORS — great for webhooks or single-function APIs (no throttling plans/WAF/authorizers).
- **Response Streaming (`RESPONSE_STREAM`):** Streams payload chunks progressively back to clients (bypassing the 6 MB buffered response limit up to **20 MB** and slashing **Time to First Byte [TTFB]** for LLM/GenAI streaming responses!).

---

## 🛠️ 4. Terraform: ARM64 Lambda with SnapStart, Layer & Alias
```hcl
resource "aws_lambda_function" "checkout" {
  function_name = "prod-checkout-service"
  role          = aws_iam_role.lambda_exec.arn
  runtime       = "python3.12"
  handler       = "app.handler"
  architectures = ["arm64"]
  memory_size   = 1024
  timeout       = 15
  publish       = true # Mandatory for SnapStart & Provisioned Concurrency!

  filename         = "build/checkout.zip"
  source_code_hash = filebase64sha256("build/checkout.zip")

  layers = [
    aws_lambda_layer_version.powertools.arn,
    "arn:aws:lambda:us-east-1:177933569100:layer:AWS-Parameters-and-Secrets-Lambda-Extension-Arm64:12"
  ]

  snap_start {
    apply_on = "PublishedVersions"
  }

  tracing_config { mode = "Active" }
}

resource "aws_lambda_alias" "live" {
  name             = "live"
  function_name    = aws_lambda_function.checkout.function_name
  function_version = aws_lambda_function.checkout.version
}
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 01 - AWS Lambda Architecture and Execution Environment](./01-AWS-Lambda-Architecture-and-Execution-Environment.md) | [Index](../../../README.md) | [03 - Amazon API Gateway REST and HTTP APIs →](./03-Amazon-API-Gateway-REST-and-HTTP-APIs.md) |
