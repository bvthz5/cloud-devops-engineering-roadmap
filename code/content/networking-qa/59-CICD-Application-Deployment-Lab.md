# Chapter 59 — CI/CD Application Deployment Lab

---

## ⚡ Chapter 59: Core Questions & Answers

### Q1. How do you structure a production-ready sample web application (with `/healthz` and env config)?

**Difficulty:** Intermediate | **Answer:** A production-ready microservice adheres to **Twelve-Factor App** principles: configuration via environment variables (never hardcoded secrets), structured JSON logging to `stdout`, graceful `SIGTERM` shutdown, and distinct **`/healthz`** (liveness) and **`/readyz`** (readiness) endpoints for container orchestrators and load balancers.

- **Directory Layout:**
  ```text
  app/
  ├── src/
  │   └── server.js
  ├── tests/
  │   └── server.test.js
  ├── package.json
  ├── package-lock.json
  ├── Dockerfile
  └── .dockerignore
  ```

- **Minimal Node.js / Express Service (`src/server.js`):**
  ```javascript
  const express = require("express");
  const app = express();

  const PORT = Number(process.env.PORT || 8080);
  const APP_ENV = process.env.APP_ENV || "development";
  const APP_VERSION = process.env.APP_VERSION || "0.1.0";

  let isReady = true;

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ status: "alive", version: APP_VERSION });
  });

  app.get("/readyz", (_req, res) => {
    if (!isReady) return res.status(503).json({ status: "draining" });
    res.status(200).json({ status: "ready", env: APP_ENV });
  });

  app.get("/api/info", (_req, res) => {
    res.json({ service: "orders-api", env: APP_ENV, version: APP_VERSION });
  });

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(JSON.stringify({ level: "info", msg: "server_started", port: PORT }));
  });

  // Graceful shutdown for zero-downtime rolling updates
  process.on("SIGTERM", () => {
    isReady = false;
    server.close(() => process.exit(0));
  });
  ```

- **Verification:**
  ```bash
  PORT=8080 APP_ENV=local node src/server.js &
  curl -sf http://localhost:8080/healthz
  curl -sf http://localhost:8080/readyz
  ```

---

### Q2. How do you configure the GitHub repository (branch protection, `.gitignore`, codeowners)?

**Difficulty:** Intermediate | **Answer:** Repository governance prevents accidental secret leaks, unreviewed code merges, and broken builds on `main`. Configure a strict **`.gitignore`**, enforce peer review via **`.github/CODEOWNERS`**, and enable **Branch Protection / Rulesets** requiring passing CI status checks before merging.

- **Step 1 — `.gitignore` (Exclude Secrets, Build Artifacts & Local State):**
  ```gitignore
  node_modules/
  dist/
  coverage/
  .env
  .env.*
  !.env.example
  *.pem
  *.key
  .terraform/
  *.tfstate
  *.tfstate.*
  ```

- **Step 2 — `.github/CODEOWNERS` (Require Domain Owner Approvals):**
  ```text
  # Default reviewer for all files
  *                     @org/backend-team

  # Security-critical pipelines & infra require DevSecOps sign-off
  /.github/workflows/   @org/platform-sec
  /Dockerfile           @org/platform-sec
  /infra/               @org/cloud-infra
  ```

- **Step 3 — Enforce Branch Protection on `main` via GitHub CLI:**
  ```bash
  gh api -X PUT repos/<owner>/<repo>/branches/main/protection \
    --input - <<'EOF'
  {
    "required_status_checks": {
      "strict": true,
      "contexts": ["lint-and-test", "container-scan"]
    },
    "enforce_admins": true,
    "required_pull_request_reviews": {
      "dismiss_stale_reviews": true,
      "require_code_owner_reviews": true,
      "required_approving_review_count": 1
    },
    "restrictions": null,
    "allow_force_pushes": false,
    "allow_deletions": false
  }
  EOF
  ```

- **Verification:**
  ```bash
  gh api repos/<owner>/<repo>/branches/main/protection --jq '{enforce_admins: .enforce_admins.enabled, checks: .required_status_checks.contexts}'
  git status --ignored
  ```

---

### Q3. How do you write a secure multi-stage `Dockerfile` for the application?

**Difficulty:** Intermediate | **Answer:** A **multi-stage `Dockerfile`** separates build tools (compilers, dev dependencies) from the minimal runtime image, reducing image size and CVE count. Always pin base image versions, use `.dockerignore`, run as a **non-root user**, and avoid embedding secrets in `ENV` or `ARG`.

- **`.dockerignore`:**
  ```text
  .git
  .github
  node_modules
  tests
  *.md
  .env*
  ```

- **Production Multi-Stage `Dockerfile`:**
  ```dockerfile
  # Stage 1: Install production dependencies cleanly
  FROM node:20.18-alpine3.20 AS deps
  WORKDIR /app
  COPY package.json package-lock.json ./
  RUN npm ci --omit=dev && npm cache clean --force

  # Stage 2: Minimal non-root runtime
  FROM node:20.18-alpine3.20 AS runtime
  WORKDIR /app
  ENV NODE_ENV=production \
      PORT=8080

  # Create dedicated non-root user
  RUN addgroup -S appgroup && adduser -S appuser -G appgroup

  COPY --from=deps --chown=appuser:appgroup /app/node_modules ./node_modules
  COPY --chown=appuser:appgroup src ./src
  COPY --chown=appuser:appgroup package.json ./

  USER appuser
  EXPOSE 8080

  HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

  CMD ["node", "src/server.js"]
  ```

- **Verification:**
  ```bash
  docker build -t orders-api:local .
  docker run -d --name test-api -p 8080:8080 --read-only --cap-drop=ALL orders-api:local
  docker exec test-api id          # Confirm uid != 0 (non-root)
  curl -sf http://localhost:8080/healthz
  docker rm -f test-api
  ```

---

### Q4. How do you automate container image builds, tagging, and registry pushes (GHCR/ACR/ECR)?

**Difficulty:** Intermediate | **Answer:** Automated builds should use **immutable tags** (like the short Git SHA `sha-a1b2c3d` or SemVer `v1.2.3`) rather than relying solely on mutable `:latest`, authenticate using short-lived **OIDC** or `GITHUB_TOKEN` (no static passwords), and push via `docker/build-push-action` with registry layer caching.

- **Tagging & Authentication Best Practices:**
  - **GHCR (`ghcr.io`):** Authenticates natively inside GitHub Actions using `GITHUB_TOKEN` (`packages: write`).
  - **ACR (`<registry>.azurecr.io`):** Authenticates via Azure OIDC (`azure/login@v2`) + `az acr login` or `docker/login-action`.
  - **ECR (`<acct>.dkr.ecr.<region>.amazonaws.com`):** Authenticates via AWS OIDC (`aws-actions/configure-aws-credentials@v4`) + `aws-actions/amazon-ecr-login@v2`.

- **GitHub Actions Build & Push Job Snippet (GHCR):**
  ```yaml
  permissions:
    contents: read
    packages: write

  steps:
    - uses: actions/checkout@v4

    - name: Log in to GHCR
      uses: docker/login-action@v3
      with:
        registry: ghcr.io
        username: ${{ github.actor }}
        password: ${{ secrets.GITHUB_TOKEN }}

    - name: Extract immutable tags & OCI labels
      id: meta
      uses: docker/metadata-action@v5
      with:
        images: ghcr.io/${{ github.repository }}
        tags: |
          type=sha,prefix=sha-
          type=ref,event=tag

    - name: Build and push image
      uses: docker/build-push-action@v6
      with:
        context: .
        push: true
        tags: ${{ steps.meta.outputs.tags }}
        labels: ${{ steps.meta.outputs.labels }}
        cache-from: type=gha
        cache-to: type=gha,mode=max
  ```

- **Verification:**
  ```bash
  # Inspect pushed manifest digest and multi-arch metadata
  docker buildx imagetools inspect ghcr.io/<owner>/<repo>:sha-<commit>
  ```

---

### Q5. How do you build a complete CI/CD pipeline (lint, test, build, scan, deploy)?

**Difficulty:** Advanced | **Answer:** A complete CI/CD pipeline enforces progressive quality and security gates across stages: **Lint & Unit Tests** run on every PR; **Build & Trivy Vulnerability Scan** fail on `CRITICAL`/`HIGH` CVEs; and **Deploy** runs only on `main` pushes using OIDC cloud credentials and GitHub Environment approvals.

- **Complete Pipeline (`.github/workflows/cicd.yml`):**
  ```yaml
  name: CI/CD Production Pipeline
  on:
    pull_request:
      branches: [main]
    push:
      branches: [main]

  permissions:
    contents: read
    packages: write
    id-token: write      # Required for passwordless OIDC cloud auth
    security-events: write

  jobs:
    lint-and-test:
      runs-on: ubuntu-latest
      steps:
        - uses: actions/checkout@v4
        - uses: actions/setup-node@v4
          with:
            node-version: "20"
            cache: "npm"
        - run: npm ci
        - run: npm run lint
        - run: npm test

    build-and-scan:
      needs: lint-and-test
      runs-on: ubuntu-latest
      outputs:
        image_tag: ${{ steps.meta.outputs.version }}
      steps:
        - uses: actions/checkout@v4
        - id: meta
          uses: docker/metadata-action@v5
          with:
            images: ghcr.io/${{ github.repository }}
            tags: type=sha,prefix=sha-
        - uses: docker/login-action@v3
          with:
            registry: ghcr.io
            username: ${{ github.actor }}
            password: ${{ secrets.GITHUB_TOKEN }}
        - uses: docker/build-push-action@v6
          with:
            context: .
            push: ${{ github.event_name == 'push' }}
            load: ${{ github.event_name == 'pull_request' }}
            tags: ${{ steps.meta.outputs.tags }}

        - name: Scan image with Trivy
          uses: aquasecurity/trivy-action@0.28.0
          with:
            image-ref: ghcr.io/${{ github.repository }}:sha-${{ github.sha }}
            format: table
            exit-code: "1"
            ignore-unfixed: true
            severity: CRITICAL,HIGH

    deploy-prod:
      if: github.ref == 'refs/heads/main' && github.event_name == 'push'
      needs: build-and-scan
      environment: production
      runs-on: ubuntu-latest
      steps:
        - uses: azure/login@v2
          with:
            client-id: ${{ secrets.AZURE_CLIENT_ID }}
            tenant-id: ${{ secrets.AZURE_TENANT_ID }}
            subscription-id: ${{ secrets.AZURE_SUBSCRIPTION_ID }}
        - name: Deploy new revision to Azure Container Apps
          run: |
            az containerapp update \
              --name ca-orders-api \
              --resource-group rg-prod-apps \
              --image ghcr.io/${{ github.repository }}:sha-${{ github.sha }}
  ```

- **Verification:**
  ```bash
  gh workflow view "CI/CD Production Pipeline"
  gh run list --workflow=cicd.yml --limit 5
  ```

---

### Q6. How do you deploy the containerized application to Azure or AWS (Container Apps / App Service / ECS / EKS)?

**Difficulty:** Intermediate | **Answer:** Managed serverless container platforms like **Azure Container Apps (ACA)** or **AWS ECS Fargate** remove VM patching overhead while providing HTTPS ingress, autoscaling, health probes, and zero-downtime revision rollouts out of the box.

- **Option A — Deploy to Azure Container Apps (ACA):**
  ```bash
  # 1. Create Container Apps Environment (backed by Log Analytics)
  az containerapp env create \
    --name cae-prod-eastus --resource-group rg-prod-apps --location eastus

  # 2. Deploy container with external HTTPS ingress & CPU/memory limits
  az containerapp create \
    --name ca-orders-api \
    --resource-group rg-prod-apps \
    --environment cae-prod-eastus \
    --image ghcr.io/<owner>/orders-api:sha-a1b2c3d \
    --target-port 8080 \
    --ingress external \
    --min-replicas 2 --max-replicas 10 \
    --cpu 0.5 --memory 1.0Gi \
    --env-vars APP_ENV=production
  ```

- **Option B — Deploy Update to AWS ECS Fargate:**
  ```bash
  # Register updated task definition with new immutable image tag & trigger rolling update
  aws ecs update-service \
    --cluster prod-ecs-cluster \
    --service orders-api-svc \
    --force-new-deployment
  ```

- **Verification (Post-Deployment Smoke Test):**
  ```bash
  FQDN=$(az containerapp show -g rg-prod-apps -n ca-orders-api --query "properties.configuration.ingress.fqdn" -o tsv)
  curl -sf "https://${FQDN}/healthz"
  curl -sf "https://${FQDN}/readyz"
  ```

---

### Q7. How do you configure application monitoring, logs, and uptime alerts?

**Difficulty:** Intermediate | **Answer:** After deployment, connect stdout/stderr container logs to a centralized sink (**Azure Log Analytics** or **AWS CloudWatch Logs**), configure **synthetic uptime checks** polling `/healthz` from multiple regions, and define **alert rules** on HTTP `5xx` error spikes and high latency (`P95 > 500ms`).

- **Step 1 — Query Container Logs & Configure Metrics Alert (Azure Monitor):**
  ```bash
  # Stream live logs during rollout verification
  az containerapp logs show -n ca-orders-api -g rg-prod-apps --follow

  # Create action group for email/Slack/PagerDuty notifications
  az monitor action-group create -g rg-prod-apps -n ag-oncall \
    --email-receivers name=oncall email=oncall@example.com

  # Alert when HTTP 5xx responses exceed 5 in 5 minutes
  APP_ID=$(az containerapp show -g rg-prod-apps -n ca-orders-api --query id -o tsv)
  az monitor metrics alert create \
    -n "orders-api-5xx-spike" -g rg-prod-apps \
    --scopes "$APP_ID" \
    --condition "total Requests > 5 where ResultType includes 5xx" \
    --window-size 5m --evaluation-frequency 1m \
    --severity 1 --action ag-oncall
  ```

- **Step 2 — Synthetic Availability Test (Log Analytics / Application Insights):**
  - Poll `https://<fqdn>/healthz` every **60 seconds** from 3+ geo-locations.
  - Alert if HTTP status `!= 200` from **>= 2 locations** consecutively (eliminates single-probe transient noise).

- **Verification:**
  ```bash
  az monitor metrics alert list -g rg-prod-apps -o table
  # Trigger synthetic check or verify recent metric datapoints
  az monitor metrics list --resource "$APP_ID" --metric Requests --interval PT1M -o table
  ```
