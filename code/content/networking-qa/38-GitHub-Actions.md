# Chapter 38 — GitHub Actions

---

## ⚡ Chapter 38: Core Questions & Answers

### Q1. What is GitHub Actions architecture?

**Difficulty:** Beginner | **Answer:** **GitHub Actions** is an event-driven automation and CI/CD platform built directly into GitHub. When a repository **event** occurs, GitHub's orchestrator matches **workflows** listening for that event, provisions **runners** (ephemeral VMs or self-hosted machines), and dispatches isolated **jobs** composed of sequential **steps** (shell commands or reusable **actions**).

- **Core Architectural Hierarchy:**
  - **Event:** Triggers execution (`push`, `pull_request`, `workflow_dispatch`, `schedule`).
  - **Workflow:** A YAML file inside `.github/workflows/*.yml` containing one or more jobs.
  - **Runner:** Execution host (GitHub-hosted VM or self-hosted machine) running the open-source `actions/runner` agent.
  - **Job:** Runs on a single runner instance; multiple jobs run in parallel by default unless linked with `needs`.
  - **Step:** Individual task inside a job (either `run:` shell script or `uses:` action). Steps within the same job share the runner filesystem.

```text
GitHub Event (push / PR)
        │
        ▼
Workflow (.github/workflows/ci.yml)
  ├── Job: lint-and-test  ──► Runner VM #1 (ubuntu-latest) ──► Steps 1..N
  ├── Job: security-scan  ──► Runner VM #2 (ubuntu-latest) ──► Steps 1..N  (Parallel)
  └── Job: deploy (needs both) ──► Runner VM #3 ──────────────► Steps 1..N
```

---

### Q2. How are GitHub Actions workflows structured (`.github/workflows/*.yml`)?

**Difficulty:** Beginner | **Answer:** Workflows are declarative YAML files placed strictly in the **`.github/workflows/`** directory of a repository, defining top-level metadata (`name`, `on`, `permissions`, `concurrency`, `env`) and a `jobs` map containing runner targets (`runs-on`) and `steps`.

```yaml
name: CI Pipeline

on:
  push:
    branches: ["main"]
  pull_request:
    branches: ["main"]

permissions:
  contents: read          # Least-privilege default for GITHUB_TOKEN

concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: true # Cancel stale runs when new commits arrive on a PR

jobs:
  build-test:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js with npm cache
        uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "npm"

      - name: Install and test
        run: |
          npm ci
          npm test
```

- **Key Top-Level Directives:**
  - **`permissions`:** Restricts the automatically generated `GITHUB_TOKEN` (always follow least privilege instead of repository-wide read/write defaults).
  - **`concurrency`:** Prevents race conditions on deployments (`cancel-in-progress: false` for prod deploys) or saves runner minutes on rapid PR pushes (`cancel-in-progress: true`).

---

### Q3. How do events and triggers (`push`, `pull_request`, `workflow_dispatch`, `schedule`) work?

**Difficulty:** Beginner | **Answer:** The **`on:`** key specifies which GitHub repository events, branch/tag/path filters, manual inputs, or cron schedules launch a workflow run.

- **Core Triggers & Filtering:**
  - **`push`:** Fires when commits or tags are pushed. Supports `branches`, `branches-ignore`, `tags`, and `paths` (e.g., skip CI if only `docs/**` changed).
  - **`pull_request`:** Runs against a merged preview ref (`refs/pull/<id>/merge`) when a PR is opened, synchronized, or reopened. For forked PRs, GitHub restricts secrets and gives `GITHUB_TOKEN` read-only permissions for security.
  - **`workflow_dispatch`:** Enables a **"Run workflow"** button in the GitHub UI and REST API with typed user inputs (`choice`, `boolean`, `string`, `environment`).
  - **`schedule`:** Uses POSIX **cron syntax in UTC** (minimum interval: every 5 minutes; subject to slight queuing delays during peak hours).

```yaml
on:
  push:
    branches: ["main"]
    paths-ignore: ["**.md", "docs/**"]
  pull_request:
    branches: ["main"]
  workflow_dispatch:
    inputs:
      environment:
        description: "Target environment"
        type: choice
        options: ["staging", "production"]
        default: "staging"
  schedule:
    - cron: "0 2 * * 1"   # Every Monday at 02:00 UTC
```

- **Security Note on `pull_request_target`:** Avoid `pull_request_target` unless strictly necessary—it runs in the context of the *base* branch with secret access, and checking out untrusted fork PR code inside it creates a critical remote code execution (pwn-request) vulnerability.

---

### Q4. How do jobs and steps (including `needs` dependencies) work?

**Difficulty:** Intermediate | **Answer:** **Jobs** are isolated units of execution that run concurrently on separate runners by default, whereas **steps** execute sequentially inside a single job sharing a local filesystem (`$GITHUB_WORKSPACE`). To enforce ordering across jobs or pass data between them, you use **`needs`**, **`outputs`**, and **artifacts**.

- **Sharing Data Across Jobs (Because Runners Are Isolated):**
  - **Small Strings (`outputs`):** Export via `$GITHUB_OUTPUT` in job A, declare in `jobs.A.outputs`, and reference via `${{ needs.A.outputs.version }}` in job B.
  - **Files / Binaries (`actions/upload-artifact` & `download-artifact`):** Upload build outputs in job A and download them in job B.
- **Conditional Execution (`if:`):**
  - By default, a job with `needs: [build]` only runs if `build` succeeds. Use `if: always()`, `if: failure()`, or `if: ${{ needs.build.result == 'success' && github.ref == 'refs/heads/main' }}` to customize flow.

```yaml
jobs:
  build:
    runs-on: ubuntu-latest
    outputs:
      image_tag: ${{ steps.meta.outputs.tag }}
    steps:
      - id: meta
        run: echo "tag=sha-${GITHUB_SHA::7}" >> "$GITHUB_OUTPUT"

  deploy:
    needs: build
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - run: echo "Deploying ${{ needs.build.outputs.image_tag }}"
```

---

### Q5. How do GitHub-hosted vs self-hosted runners compare?

**Difficulty:** Intermediate | **Answer:** **GitHub-hosted runners** are fully managed, ephemeral VMs maintained by GitHub (`ubuntu-latest`, `windows-latest`, `macos-latest`) that spin up fresh per job and are destroyed afterward, while **self-hosted runners** are customer-managed VMs, bare-metal servers, or Kubernetes pods (e.g., via Actions Runner Controller / ARC) inside your own network.

| Dimension | GitHub-Hosted Runners | Self-Hosted Runners |
| :--- | :--- | :--- |
| **Maintenance & Patching** | Zero maintenance (managed by GitHub) | You manage OS updates, runner agent, disk/Docker cleanup |
| **Isolation / Clean State** | Fresh ephemeral VM every job | Persistent state unless configured with `--ephemeral` / ARC |
| **Network Access** | Public Internet (unless using GitHub Private Networking/Azure VNet) | Direct private access to internal VPCs, private DBs, internal registries |
| **Hardware & Cost** | Standard & larger hosted specs; billed per minute | Custom GPUs, ARM64, high RAM; pay only your cloud/on-prem compute |
| **Security for Public Repos** | Safe for public PRs | **Unsafe for public forks** (untrusted code can persist/pivot inside your VPC) |

---

### Q6. How do secrets, variables, and OIDC authentication work in GitHub Actions?

**Difficulty:** Intermediate | **Answer:** **Variables** (`${{ vars.NAME }}`) store non-sensitive configuration in plaintext, **Secrets** (`${{ secrets.NAME }}`) store encrypted credentials masked in logs, and **OIDC (OpenID Connect) Federation** eliminates long-lived cloud keys entirely by letting workflows exchange a short-lived signed JWT from GitHub for temporary cloud IAM tokens.

- **Configuration Hierarchy (Most Specific Wins):**
  - **Environment** (highest priority, e.g., `production`) → **Repository** → **Organization**.
- **How OIDC Authentication Works (Zero Static Secrets):**
  1. Workflow sets `permissions: id-token: write`.
  2. Cloud provider (AWS IAM OIDC Provider, Azure Entra ID Federated Credential, GCP Workload Identity) validates the JWT `sub` claim (e.g., `repo:acme/infra:environment:production`).
  3. Cloud provider issues a short-lived (15–60 min) scoped access token—zero `AWS_SECRET_ACCESS_KEY` or Azure client secrets to rotate or leak.

```yaml
jobs:
  deploy-aws:
    runs-on: ubuntu-latest
    environment: production
    permissions:
      id-token: write   # Required to request OIDC JWT from GitHub
      contents: read
    steps:
      - uses: actions/checkout@v4
      - uses: aws-actions/configure-aws-credentials@v4
        with:
          role-to-assume: arn:aws:iam::123456789012:role/github-prod-deploy
          aws-region: us-east-1
      - run: aws sts get-caller-identity
```

---

### Q7. How do matrix builds (`strategy.matrix`) work?

**Difficulty:** Intermediate | **Answer:** **`strategy.matrix`** dynamically generates multiple parallel job instances from a Cartesian product of variable arrays—such as OS targets, language runtimes, or cloud regions—without duplicating YAML job definitions.

- **Key Matrix Controls:**
  - **`fail-fast` (default `true`):** Cancels all remaining matrix jobs immediately if any single combination fails (set to `false` when you want full visibility across all targets).
  - **`max-parallel`:** Caps simultaneous runners to avoid overwhelming shared test databases or APIs.
  - **`include` / `exclude`:** Adds custom per-cell variables or prunes invalid combinations.

```yaml
jobs:
  test:
    runs-on: ${{ matrix.os }}
    strategy:
      fail-fast: false
      max-parallel: 4
      matrix:
        os: [ubuntu-latest, macos-latest]
        python-version: ["3.11", "3.12", "3.13"]
        exclude:
          - os: macos-latest
            python-version: "3.11"
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: ${{ matrix.python-version }}
      - run: pytest
```

---

### Q8. How do reusable workflows (`workflow_call`) and composite actions work?

**Difficulty:** Intermediate | **Answer:** **Reusable workflows (`workflow_call`)** let you call an entire multi-job pipeline template from another workflow, whereas **composite actions (`action.yml` with `using: composite`)** bundle multiple reusable *steps* into a single action invoked inside an existing job.

| Dimension | Reusable Workflow (`workflow_call`) | Composite Action (`using: composite`) |
| :--- | :--- | :--- |
| **Granularity** | Entire **jobs** (can define multiple jobs, runners, `needs`, environments) | **Steps** inside a caller's job |
| **Invocation Syntax** | Job-level: `jobs.ci.uses: org/repo/.github/workflows/ci.yml@v1` | Step-level: `steps: - uses: org/repo/.github/actions/setup@v1` |
| **Secrets Handling** | Supports `secrets: inherit` or explicit `secrets:` block | Must pass secrets via `inputs` or `env` |
| **Best Use Case** | Standardizing org-wide CI/CD templates (build + scan + deploy) | Packaging shared setup steps (install tools, login, cache) |

```yaml
# Reusable workflow (.github/workflows/docker-reusable.yml)
on:
  workflow_call:
    inputs:
      image_name:
        required: true
        type: string
    secrets:
      REGISTRY_PASSWORD:
        required: false

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: echo "Building ${{ inputs.image_name }}"
```

---

### Q9. How do you build and push Docker images securely in GitHub Actions?

**Difficulty:** Intermediate | **Answer:** Secure Docker pipelines in GitHub Actions use **`docker/setup-buildx-action`**, **short-lived registry auth (OIDC or `GITHUB_TOKEN`)**, **BuildKit GHA caching**, **Trivy/Grype vulnerability scanning**, and **Sigstore Cosign signing**—pinning third-party actions to full commit SHAs in high-security environments.

```yaml
jobs:
  build-and-push:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write   # Push to ghcr.io using GITHUB_TOKEN
      id-token: write   # Keyless Cosign signing via OIDC
    steps:
      - uses: actions/checkout@v4

      - uses: docker/setup-buildx-action@v3

      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - id: meta
        uses: docker/metadata-action@v5
        with:
          images: ghcr.io/${{ github.repository }}
          tags: |
            type=sha,prefix=sha-
            type=semver,pattern={{version}}

      - id: build
        uses: docker/build-push-action@v6
        with:
          context: .
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max
          provenance: true
          sbom: true

      - name: Scan pushed image for critical CVEs
        uses: aquasecurity/trivy-action@0.28.0
        with:
          image-ref: ghcr.io/${{ github.repository }}@${{ steps.build.outputs.digest }}
          severity: CRITICAL,HIGH
          exit-code: "1"
```

---

### Q10. How do you automate deployments safely with environments and approvals in GitHub Actions?

**Difficulty:** Advanced | **Answer:** GitHub **Environments** (`staging`, `production`) enforce **deployment protection rules**—such as **required human reviewers**, **wait timers**, **branch deployment restrictions** (only `main` or `v*` tags), and **environment-scoped secrets/OIDC subjects**—ensuring production changes are gated, auditable, and serialized.

- **Key Safety Mechanisms:**
  1. **Protection Rules:** Configure 1–6 required reviewers on the `production` environment; the job pauses cleanly before acquiring `production` secrets or OIDC tokens until approved.
  2. **Deployment Branch Policies:** Restrict `production` to `main` or release tags so feature branches can *never* trigger a production deployment or access production secrets.
  3. **Serialized Concurrency (`cancel-in-progress: false`):** Ensures two concurrent merges to `main` queue cleanly instead of racing or cancelling an active deployment mid-rollout.
  4. **Post-Deploy Verification:** Run synthetic smoke checks (`curl -fsS`) right after rollout and trigger rollback/alerting on failure.

```yaml
jobs:
  deploy-staging:
    runs-on: ubuntu-latest
    environment:
      name: staging
      url: https://staging.example.com
    steps:
      - run: ./scripts/deploy.sh staging

  deploy-production:
    needs: deploy-staging
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    concurrency:
      group: prod-deployment
      cancel-in-progress: false
    environment:
      name: production
      url: https://api.example.com
    steps:
      - run: ./scripts/deploy.sh production
```
