# Software Testing, QA & Release Verification Scenarios: Production Incidents & Triage Scenarios

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 1: Smoke Tests Pass in CI While Production Checkout Fails with HTTP 500 (Mock Drift & Environment Parity Gap)

### 🚨 The Production Scenario
A release passes 100% of unit, integration, and post-deploy smoke tests in CI against WireMock/MSW and LocalStack stubs. Within 10 minutes of rolling out to production, `/api/v1/checkout` fails with `HTTP 500 Internal Server Error` (`KeyError` / `NullPointerException` accessing `tax_breakdown.jurisdiction_code`) for 18% of customer orders.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
This failure is caused by **mock drift** compounded by an **environment parity gap**. Over time, the upstream tax/payment gateway updated its live API contract (omitting `tax_breakdown` on tax-exempt or international orders and enforcing stricter TLS/header rules), while CI stubs continued serving stale, hand-crafted JSON fixtures that always populated `tax_breakdown`. Additionally, configuration drift (`STRICT_TAX_VALIDATION=false` in CI/staging vs `true` in production) and synthetic smoke tests that only tested a single domestic happy-path SKU masked the unhandled null-dereference bug until live production traffic arrived.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Inspect failing production application logs and distributed traces to pinpoint the exact stack trace, failing field, and affected order segment.
- Step 2: Capture a sanitized live upstream response payload (or sandbox response) and diff it against the CI WireMock/MSW stub fixture using `jq` and `diff`.
- Step 3: Validate both the live response and CI stub against the official OpenAPI / JSON Schema specification using `ajv` or `schemathesis` to expose schema drift.
- Step 4: Mitigate production immediately by rolling back the deployment or toggling the feature flag, then ship a null-safe deserialization hotfix.
- Step 5: Eliminate recurring mock drift by replacing hand-maintained mocks with contract-verified stubs (Pact / OpenAPI-driven Prism mocks), automated VCR cassette expiration, and config parity checks across CI and prod.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect production pod logs for the exact HTTP 500 exception and payload context
kubectl logs -n prod -l app=checkout-service --since=15m | grep -iE '500|NullPointer|KeyError|tax_breakdown'

# 2. Fetch live upstream sandbox response and diff keys against the stale CI WireMock fixture
curl -sS https://api.taxprovider.example/v2/calculate -H "Authorization: Bearer $SANDBOX_KEY" -d @tests/fixtures/intl_order.json | jq -S 'keys_unsorted' > /tmp/live_keys.txt
jq -S '.response.jsonBody | keys_unsorted' tests/mocks/wiremock/tax_calculate_200.json > /tmp/mock_keys.txt
diff -u /tmp/mock_keys.txt /tmp/live_keys.txt

# 3. Run OpenAPI schema validation against CI mock fixtures to detect stale contracts
npx ajv validate -s schemas/tax-provider-openapi.json -d tests/mocks/wiremock/tax_calculate_200.json

# 4. Roll back the broken production rollout immediately to restore checkout availability
kubectl rollout undo deployment/checkout-service -n prod && kubectl rollout status deployment/checkout-service -n prod

# 5. Diff environment variables / config maps between staging-ci and production for parity gaps
diff -u <(kubectl get cm checkout-config -n ci -o jsonpath='{.data}' | jq -S .) <(kubectl get cm checkout-config -n prod -o jsonpath='{.data}' | jq -S .)
```

### 🔍 Command & Flag Breakdown
- `kubectl logs -n prod -l app=checkout-service --since=15m | grep -iE ...`: Streams logs from the last 15 minutes (`--since=15m`) for pods matching label `-l` in namespace `-n prod`, using case-insensitive extended regex (`-iE`) to isolate 500 errors and `tax_breakdown` exceptions.
- `curl -sS ... | jq -S 'keys_unsorted'` & `diff -u`: Fetches the live sandbox payload silently (`-sS` shows errors only), sorts JSON keys (`-S`) for deterministic comparison, and generates a unified diff (`-u`) against the CI mock fixture.
- `npx ajv validate -s ... -d ...`: Validates the WireMock JSON data file (`-d`) against the formal OpenAPI/JSON Schema (`-s`) to catch schema drift before deployment.
- `kubectl rollout undo ... && kubectl rollout status ...`: Reverts `checkout-service` to the previous healthy ReplicaSet and blocks until the rollback completes cleanly.
- `diff -u <(kubectl get cm ... -n ci ...) <(kubectl get cm ... -n prod ...)`: Uses process substitution (`<(...)`) with JSON key sorting (`jq -S`) to expose missing or mismatched ConfigMap keys between CI and production.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When smoke tests pass in CI but production fails with HTTP 500, the first suspects are mock drift and environment parity gaps. I start by pulling the failing production trace and diffing the live upstream response payload against our CI WireMock fixtures and OpenAPI schema. After immediately rolling back or applying a null-safe hotfix to restore checkout, I prevent recurrence by validating mock fixtures against the provider's OpenAPI spec or Pact contracts in CI, adding international/edge-case SKUs to smoke checks, and auditing config parity between CI and production."

---

## 📌 Scenario 2: Flaky Playwright & Cypress E2E Tests Blocking 40% of Pull Requests (Async Race Conditions & Shared Mutable Test State)

### 🚨 The Production Scenario
Merge velocity grinds to a halt because the Playwright and Cypress E2E suite fails intermittently on 40% of pull requests with `TimeoutError: locator.click: Timeout 30000ms exceeded`, `Element is detached from the DOM`, or `409 Conflict` during account signup—yet manually re-running the failed CI job passes on the second attempt.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Flaky E2E suites almost always stem from two compounding causes:
1. **Asynchronous UI/network race conditions:** Tests rely on brittle fixed sleeps (`waitForTimeout(2000)` / `cy.wait(1000)`), click elements before client-side hydration attaches event listeners, or assert before an async XHR/GraphQL mutation completes and re-renders the DOM (causing detached element errors).
2. **Shared mutable test state:** Parallel CI workers (`--workers=4`) execute tests concurrently against a shared staging database or pre-seeded user (`qa-user@example.com`), causing one worker to mutate cart items, permissions, or delete records while another worker asserts against them.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Enable full diagnostics (`trace: 'on-first-retry'`, screenshots, and HAR network capture) and reproduce flakiness locally under parallel stress using `--repeat-each=20`.
- Step 2: Inspect the failed Playwright Trace Viewer timeline (`show-trace`) to correlate DOM snapshots, console errors, and pending network requests at the exact millisecond of failure.
- Step 3: Audit test specs for anti-patterns like arbitrary static sleeps (`waitForTimeout`) and non-retrying assertions, replacing them with web-first auto-waiting locators and explicit network response waits (`page.waitForResponse`).
- Step 4: Eliminate shared mutable state by provisioning isolated per-worker/per-test identities (UUID-suffixed users created via fast API fixtures) and isolated database schemas or transactions.
- Step 5: Quarantine genuinely non-deterministic external dependencies with deterministic API stubs and track flake rate metrics per spec in CI so new flakiness fails early.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Stress-test a suspected flaky Playwright spec locally with full trace capture
npx playwright test tests/e2e/checkout.spec.ts --repeat-each=20 --workers=4 --trace=on --retries=0

# 2. Open the interactive Trace Viewer on a failed run to inspect DOM snapshots & network waterfall
npx playwright show-trace test-results/checkout-chromium/trace.zip

# 3. Reproduce a flaky Cypress spec in headless mode with retries disabled
npx cypress run --spec "cypress/e2e/signup.cy.js" --config retries=0,video=true

# 4. Scan the test codebase for brittle static sleep anti-patterns
rg -n "waitForTimeout|cy\.wait\(\s*[0-9]+|setTimeout\(" tests/ cypress/

# 5. Deterministic Playwright pattern: wait for network mutation + auto-retrying web-first assertion
cat << 'EOF' > /tmp/deterministic_example.ts
const [response] = await Promise.all([
  page.waitForResponse((res) => res.url().includes('/api/v1/cart') && res.status() === 200),
  page.getByRole('button', { name: 'Add to Cart' }).click(),
]);
await expect(page.getByTestId('cart-count')).toHaveText('1');
EOF
```

### 🔍 Command & Flag Breakdown
- `npx playwright test ... --repeat-each=20 --workers=4 --trace=on --retries=0`: Executes a single spec 20 times (`--repeat-each=20`) across 4 parallel workers (`--workers=4`) with retries disabled (`--retries=0`) and full trace recording (`--trace=on`) to reliably reproduce and capture intermittent flakes.
- `npx playwright show-trace .../trace.zip`: Launches the local Playwright Trace Viewer UI to inspect step-by-step DOM snapshots, console logs, and network waterfalls at the failure timestamp.
- `npx cypress run --spec ... --config retries=0,video=true`: Runs the targeted Cypress spec headlessly without masking flakes via retries (`retries=0`) while recording video evidence (`video=true`).
- `rg -n "waitForTimeout|cy\.wait\(\s*[0-9]+|setTimeout\(" tests/ cypress/`: Uses ripgrep with line numbers (`-n`) to locate brittle static sleep anti-patterns across Playwright and Cypress suites.
- `Promise.all([page.waitForResponse(...), ...click()])` & `expect(...).toHaveText('1')`: Registers the network listener before triggering the click to prevent race conditions, then uses Playwright's auto-retrying web-first assertion (`toHaveText`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A 40% E2E failure rate that passes on retry indicates async race conditions or shared mutable state rather than product bugs. I reproduce the flake locally with `playwright test --repeat-each=20 --workers=4 --trace=on` and inspect the Trace Viewer to see whether a click happened mid-hydration, during an in-flight API call, or because another worker mutated a shared test account. I fix this permanently by replacing hardcoded `waitForTimeout` sleeps with `waitForResponse` and auto-retrying web-first assertions, and by isolating every test with freshly seeded per-worker API users."

---

## 📌 Scenario 3: k6 & JMeter Load Test Hits Artificial Ceiling at 500 RPS Due to Load Generator & Ephemeral Port Saturation

### 🚨 The Production Scenario
During a pre-launch capacity test, a k6/JMeter load test targeting an auto-scaling API cluster hits a flat ceiling at 500 RPS while emitting `dial tcp: bind: cannot assign requested address` and `java.net.BindException` errors—even though the target backend pods sit at 18% CPU and 25% memory.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
The bottleneck is **client-side load generator exhaustion**, not the System Under Test (SUT). When k6 (`noConnectionReuse: true`) or JMeter (HTTP Keep-Alive disabled) opens a new TCP connection per request, each closed socket enters `TIME_WAIT` for 60 seconds (`2 * MSL`). Linux's default ephemeral port range (`net.ipv4.ip_local_port_range = 32768 60999`) provides only 28,232 outbound ports; `28,232 / 60s ≈ 470 RPS`—matching the 500 RPS ceiling. Additional saturation points include low file descriptor limits (`ulimit -n 1024`), single-node NAT gateway SNAT port exhaustion (`nf_conntrack` full), or JMeter JVM heap GC pauses on a single generator node.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Compare SUT metrics against the load generator's socket state distribution using `ss -s` and `ss -tan` to confirm a spike in `TIME_WAIT` sockets.
- Step 2: Check load generator OS limits: ephemeral port range (`net.ipv4.ip_local_port_range`), file descriptors (`ulimit -n`), and `nf_conntrack_count` vs `nf_conntrack_max`.
- Step 3: Enable HTTP Keep-Alive connection pooling in the load script (`noConnectionReuse: false` in k6; `Use KeepAlive` checked in JMeter) unless specifically benchmarking raw TLS/TCP handshakes.
- Step 4: Tune kernel TCP parameters on dedicated load generator VMs (`ip_local_port_range="1024 65535"`, `tcp_tw_reuse=1`, `ulimit -n 1048576`).
- Step 5: Distribute load generation horizontally across multiple pods/nodes (e.g., `k6-operator` in Kubernetes or JMeter Master-Worker) so each generator has its own IP and 64k port space.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect TCP socket states on the load generator (look for ~28k sockets stuck in TIME-WAIT)
ss -s
ss -tan | awk 'NR>1 {print $1}' | sort | uniq -c | sort -nr

# 2. Check ephemeral port range, TIME_WAIT reuse, conntrack saturation, and open file limits
sysctl net.ipv4.ip_local_port_range net.ipv4.tcp_tw_reuse net.netfilter.nf_conntrack_count net.netfilter.nf_conntrack_max
ulimit -n

# 3. Expand ephemeral port range and enable TIME_WAIT socket reuse on the load generator host
sudo sysctl -w net.ipv4.ip_local_port_range="1024 65535"
sudo sysctl -w net.ipv4.tcp_tw_reuse=1
ulimit -n 1048576

# 4. Run k6 with connection reuse enabled (default) and inspect client vs server latency breakdown
k6 run --vus 500 --duration 5m -e NO_CONNECTION_REUSE=false scripts/checkout_load.js

# 5. Scale load horizontally across 4 distributed k6 runners using k6-operator on Kubernetes
kubectl apply -f k8s/k6-distributed-testrun.yaml
kubectl get testruns.k6.io -n loadtest -w
```

### 🔍 Command & Flag Breakdown
- `ss -s` & `ss -tan | awk 'NR>1 {print $1}' | sort | uniq -c | sort -nr`: Prints kernel socket summaries (`-s`) and counts all TCP sockets (`-t -a`) numerically (`-n`) by state (`ESTABLISHED`, `TIME-WAIT`, `SYN-SENT`) in descending order to confirm ephemeral port exhaustion.
- `sysctl net.ipv4.ip_local_port_range ...` & `ulimit -n`: Inspects the outbound ephemeral port pool, `TIME_WAIT` socket reuse setting, conntrack table saturation, and per-process open file descriptor cap (`-n`).
- `sudo sysctl -w net.ipv4.ip_local_port_range="1024 65535"` & `tcp_tw_reuse=1` & `ulimit -n 1048576`: Temporarily widens (`-w`) the usable outbound port pool to ~64k ports, allows safe reuse of `TIME_WAIT` sockets for outbound connections, and raises the file descriptor limit.
- `k6 run --vus 500 --duration 5m -e NO_CONNECTION_REUSE=false ...`: Drives 500 virtual users (`--vus`) for 5 minutes (`--duration`) while passing an environment variable (`-e`) ensuring HTTP keep-alive connection pooling remains active.
- `kubectl apply -f ...` & `kubectl get testruns.k6.io -n loadtest -w`: Deploys a distributed k6 `TestRun` custom resource across multiple Kubernetes pods and watches (`-w`) runner status in real time.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a load test plateaus at ~500 RPS with `cannot assign requested address` while backend CPU is idle, the load generator has exhausted its ephemeral ports. With Linux's default 28k ephemeral port range and a 60-second `TIME_WAIT` state, disabling HTTP keep-alive caps outbound connections at roughly 470 per second. I verify this immediately with `ss -tan` and `sysctl net.ipv4.ip_local_port_range`, enable HTTP keep-alive connection pooling, widen the ephemeral port range and `ulimit -n`, and shard the load across multiple generator nodes using `k6-operator` or distributed JMeter."
