# Software Testing, QA & Release Verification Scenarios: Architecture & Scaling Scenarios

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 4: Breaking API Schema Change Slips Past Unit Tests (Solved via Pact Consumer-Driven Contract Testing)

### 🚨 The Production Scenario
The `orders-service` team renames `totalAmount` to `total_cents` and changes `currency` from a string (`"USD"`) to a nested object in a minor release. Unit tests in both `orders-service` (provider) and `billing-service` (consumer) pass 100% in their respective CI pipelines, yet production invoice generation fails with `$0.00` charges and deserialization exceptions.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Unit tests in microservices verify internal business logic against **isolated, self-authored mocks**. Because the consumer and provider live in separate repositories and release independently, nothing enforces that the provider's actual HTTP/event payload matches the mock assumptions baked into the consumer's unit tests. Without **Consumer-Driven Contract (CDC) testing** or schema registry compatibility checks, breaking schema mutations propagate silently into production until runtime deserialization fails.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Roll back `orders-service` (or restore backward-compatible dual-field serialization) to stop production billing failures immediately.
- Step 2: Introduce Pact Consumer-Driven Contract tests inside `billing-service` so every consumer unit test generates a deterministic JSON contract (`pact` file) capturing exact request/response expectations.
- Step 3: Publish versioned consumer pacts tagged with Git SHA and branch to a central **Pact Broker** on every consumer CI build.
- Step 4: Configure the `orders-service` provider CI pipeline to pull consumer pacts from the Pact Broker and replay them against the real provider HTTP handler (`pact-provider-verifier`).
- Step 5: Enforce `pact-broker can-i-deploy` as a mandatory CD deployment gate so neither service can promote to production if any cross-service contract is unverified.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Consumer CI: run Pact consumer unit tests to generate the contract JSON file
npx jest tests/contracts/orders-consumer.pact.test.ts

# 2. Consumer CI: publish generated pact files to the Pact Broker tagged with commit SHA
npx pact-broker publish ./pacts \
  --consumer-app-version="$GIT_SHA" \
  --branch="$GIT_BRANCH" \
  --broker-base-url="$PACT_BROKER_URL" \
  --broker-token="$PACT_BROKER_TOKEN"

# 3. Provider CI: verify orders-service against all registered consumer pacts in the broker
npx pact-provider-verifier \
  --provider="orders-service" \
  --provider-base-url="http://localhost:8080" \
  --pact-broker-base-url="$PACT_BROKER_URL" \
  --publish-verification-results \
  --provider-app-version="$GIT_SHA"

# 4. Deployment Gate: block CD promotion unless all consumer-provider contracts are verified
npx pact-broker can-i-deploy \
  --pacticipant="orders-service" \
  --version="$GIT_SHA" \
  --to-environment="production"

# 5. Complementary OpenAPI breaking-change check on PRs
oasdiff breaking openapi/orders-main.yaml openapi/orders-pr.yaml --fail-on ERR
```

### 🔍 Command & Flag Breakdown
- `npx jest tests/contracts/orders-consumer.pact.test.ts`: Executes consumer contract unit tests to verify mock interactions and emit the updated `.json` Pact contract artifact.
- `npx pact-broker publish ./pacts --consumer-app-version=... --branch=...`: Uploads generated Pact contracts to the central broker tagged with the exact Git SHA (`--consumer-app-version`) and branch (`--branch`) for traceability.
- `npx pact-provider-verifier --provider=... --provider-base-url=... --publish-verification-results`: Pulls registered consumer pacts from the broker, replays them against the running provider service, and publishes pass/fail verification matrices back to the broker.
- `npx pact-broker can-i-deploy --pacticipant=... --version=... --to-environment=production`: Queries the Pact Broker compatibility matrix to block deployment (non-zero exit code) if any consumer contract targeting `production` is unverified.
- `oasdiff breaking ... --fail-on ERR`: Diffs the base and PR OpenAPI specs and fails the CI step (`--fail-on ERR`) on backward-incompatible schema changes such as renamed fields or tightened types.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Unit tests pass during breaking API changes because each service tests against its own stale mocks. To catch contract drift before merge without spinning up brittle full-stack E2E environments, I implement Consumer-Driven Contract testing with Pact. Consumers generate and publish their exact request/response expectations to a Pact Broker, providers replay those pacts against their real service handlers on every PR, and our CD pipeline gates deployments with `pact-broker can-i-deploy`. That guarantees breaking schema changes are blocked at PR time rather than failing in production."

---

## 📌 Scenario 5: Terraform & Ansible Changes Breaking Ephemeral Staging (Solved via Terratest, Checkov & Molecule in Ephemeral PR Environments)

### 🚨 The Production Scenario
A pull request refactoring an AWS Security Group Terraform module and updating an Ansible Nginx role passes `terraform validate`, `terraform fmt`, and `ansible-playbook --syntax-check` in CI. Once merged, it drops port 443 ingress and breaks Nginx systemd startup on the shared staging cluster, blocking 30 engineers for 4 hours.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Syntax linters (`terraform validate`, `ansible --syntax-check`) only check HCL/YAML grammar; they cannot evaluate runtime cloud provider semantics, security group rule replacements, Jinja2 template rendering bugs, or OS-level systemd behavior. Testing infrastructure changes by merging directly into a **shared, long-lived staging environment** creates a single point of failure with high blast radius and accumulated configuration drift.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Revert the offending IaC commit and re-apply the last known-good Terraform state and Ansible tag to restore shared staging.
- Step 2: Add shift-left static analysis and policy-as-code checks (`tflint`, `checkov` / `tfsec`, `ansible-lint`) on every PR to catch deprecated attributes, insecure ingress rules, and Jinja errors before apply.
- Step 3: Introduce **Terratest** (Go) in isolated per-PR ephemeral namespaces/sandboxes to run real `terraform init/apply`, verify live AWS resources and HTTP endpoints, and guarantee cleanup with `defer terraform.Destroy`.
- Step 4: Test Ansible roles in isolated Docker/Podman containers using **Molecule** (`molecule test`), asserting both functional service health (`verify`) and `idempotence` (second run makes zero changes).
- Step 5: Promote IaC to shared staging only after ephemeral PR integration suites pass, and lock shared staging against unreviewed manual edits.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Run static analysis and security/compliance policy checks on Terraform code
tflint --init && tflint --recursive
checkov -d ./terraform/modules/ingress --framework terraform --compact

# 2. Execute Terratest in an isolated ephemeral workspace (real apply -> assert -> destroy)
cd tests/terratest
TF_VAR_env_id="pr-${PR_NUMBER}" go test -v -timeout 30m -run TestIngressSecurityGroupAndALB

# 3. Lint Ansible roles and run full Molecule test lifecycle in an ephemeral container
cd roles/nginx
ansible-lint .
molecule test -s default

# 4. Inspect Terraform plan diffs explicitly for destructive replacements (-/+) before merge
terraform plan -out=tfplan.binary -detailed-exitcode
terraform show -json tfplan.binary | jq '.resource_changes[] | select(.change.actions | index("delete")) | .address'
```

### 🔍 Command & Flag Breakdown
- `tflint --init && tflint --recursive` & `checkov -d ... --framework terraform --compact`: Initializes provider plugins, lints all nested HCL modules (`--recursive`), and runs Checkov security/compliance policy checks in concise output mode (`--compact`).
- `TF_VAR_env_id="pr-${PR_NUMBER}" go test -v -timeout 30m -run TestIngressSecurityGroupAndALB`: Runs the targeted Go Terratest suite (`-run`) in verbose mode (`-v`) with a 30-minute safety timeout (`-timeout`), injecting a unique PR namespace/ID so parallel PR builds never collide.
- `ansible-lint .` & `molecule test -s default`: Lints Ansible playbooks/roles for best practices and executes the full ephemeral Molecule lifecycle (`create`, `converge`, `idempotence`, `verify`, `destroy`) on the `default` scenario (`-s`).
- `terraform plan -out=tfplan.binary -detailed-exitcode` & `terraform show -json ... | jq ...`: Saves a binary execution plan (`-out`), distinguishes no-change (`0`) vs. diff (`2`) via `-detailed-exitcode`, and parses JSON plan output to flag any resources scheduled for deletion or replacement.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Tools like `terraform validate` and `ansible --syntax-check` only catch grammar errors—they miss runtime provider conflicts, unintended resource replacements, and broken systemd templates. To protect shared staging, I shift infrastructure verification into isolated per-PR pipelines: `tflint` and `Checkov` catch static misconfigurations, `Terratest` spins up ephemeral cloud resources to assert real connectivity before tearing them down, and `Molecule` validates Ansible roles in containers including idempotence and service verification. Nothing touches shared staging until ephemeral verification passes."

---

## 📌 Scenario 6: Synthetic Monitoring & Canary Test Transactions Polluting Production Billing & Analytics

### 🚨 The Production Scenario
Automated Playwright/Checkly synthetic monitors and post-deploy canary probes run every 5 minutes against production signup and checkout endpoints. Within two weeks, Finance reports 8,600+ phantom `$1.00` Stripe authorizations, inflated MRR and conversion funnel metrics in Amplitude/Mixpanel, and exhausted transactional email quotas.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Synthetic probes execute real mutating endpoints (`POST /api/v1/users`, `POST /api/v1/checkout`) in production without **tenant/traffic isolation** or **downstream side-effect routing**. Payment gateways, CRM webhooks, analytics SDKs, and warehouse ETL pipelines have no deterministic signal distinguishing synthetic test traffic from genuine customer transactions, resulting in real ledger entries, card-network fees, and corrupted business telemetry.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Pause the mutating synthetic check schedules immediately and quantify polluted records in billing, CRM, and analytics tables using synthetic user-agent/email patterns.
- Step 2: Introduce a cryptographically signed synthetic request marker (e.g., `X-Synthetic-Test: true` backed by a short-lived HMAC/JWT or dedicated `canary-synthetic` test org/tenant ID) enforced at the API gateway.
- Step 3: Route flagged synthetic transactions to **sandbox payment processors** (e.g., Stripe Test Mode keys), no-op email sinks, and flagged/dropped analytics events (`analytics_enabled = false`) while still exercising real app code and database paths.
- Step 4: Add explicit exclusion filters in warehouse/BI ingestion models (`dbt` staging models filtering `WHERE is_synthetic = FALSE`) and separate Prometheus SLO metrics by traffic class (`traffic_type="synthetic"` vs `"customer"`).
- Step 5: Verify end-to-end isolation by running a canary probe and confirming zero live charges, zero external emails, and clean analytics dashboards.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Audit production database for synthetic test records that leaked into billing tables
psql "$PROD_READ_REPLICA_URL" -c "
  SELECT date_trunc('day', created_at) AS day, COUNT(*), SUM(amount_cents)/100.0 AS usd
  FROM payments
  WHERE customer_email LIKE '%+synthetic@%' OR metadata->>'synthetic' = 'true'
  GROUP BY 1 ORDER BY 1 DESC LIMIT 14;
"

# 2. Verify API gateway / backend routes synthetic header to sandbox payment processor (not live Stripe)
curl -sS -X POST https://api.example.com/v1/checkout \
  -H "Content-Type: application/json" \
  -H "X-Synthetic-Test: true" \
  -H "X-Synthetic-Signature: $HMAC_SIG" \
  -d '{"sku":"canary-item","qty":1}' | jq '{status, processor_mode, is_synthetic}'

# 3. Run synthetic Playwright canary with isolated synthetic headers and test-tenant credentials
SYNTHETIC_MODE=true npx playwright test tests/synthetics/checkout-canary.spec.ts

# 4. Verify dbt / analytics exclusion test passes with zero leaked synthetic rows in prod marts
dbt test --select fct_orders+ --vars '{"exclude_synthetic": true}'
```

### 🔍 Command & Flag Breakdown
- `psql "$PROD_READ_REPLICA_URL" -c "..."`: Executes a read-only (`-c`) aggregation query against the production read replica (avoiding primary load) to quantify phantom synthetic payments by day.
- `curl -sS -X POST ... -H "X-Synthetic-Test: true" -H "X-Synthetic-Signature: $HMAC_SIG"`: Sends a signed synthetic checkout request (`-H` custom headers, `-d` JSON body) and filters the response via `jq` to confirm sandbox processor routing (`processor_mode`).
- `SYNTHETIC_MODE=true npx playwright test tests/synthetics/checkout-canary.spec.ts`: Runs the Playwright canary probe with `SYNTHETIC_MODE=true` enabled so the test suite attaches signed isolation headers and uses dedicated canary credentials.
- `dbt test --select fct_orders+ --vars '{"exclude_synthetic": true}'`: Runs data-quality assertions on `fct_orders` and its downstream models (`+`) while passing a runtime variable (`--vars`) to verify zero synthetic transactions leak into production analytics marts.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Running mutating synthetics in production without traffic isolation pollutes ledgers, conversion funnels, and email quotas. I solve this by tagging synthetic and canary requests with a signed header—such as `X-Synthetic-Test` verified at the gateway—and binding them to a dedicated test tenant. The application still exercises real routing, auth, and database writes, but switches payment calls to sandbox mode, suppresses external emails, and tags telemetry so analytics and dbt warehouse models exclude synthetic traffic automatically."
