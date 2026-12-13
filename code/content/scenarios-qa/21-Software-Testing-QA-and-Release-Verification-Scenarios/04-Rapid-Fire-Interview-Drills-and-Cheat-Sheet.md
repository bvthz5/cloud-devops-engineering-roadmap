# Software Testing, QA & Release Verification Scenarios: Rapid-Fire Drills & Master Cheat Sheet

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 10: Pre-Launch Chaos & Resilience Test Reveals Unconfigured Circuit Breakers & Missing Timeouts Under Dependency Outage

### 🚨 The Production Scenario
During a pre-launch GameDay chaos exercise using Toxiproxy / Chaos Mesh to inject 5 seconds of network latency into the downstream `inventory-service`, the upstream `checkout-service` and `api-gateway` suffer cascading thread-pool exhaustion, throwing `OutOfMemoryError` and `504 Gateway Timeout` across completely unrelated endpoints like `/health` and `/login`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
This cascading failure occurs because downstream clients lack **bounded timeouts, circuit breakers, and bulkhead isolation**:
1. **Unbounded or overly long HTTP/gRPC timeouts** cause incoming request worker threads/connections to hang open for 30–60+ seconds waiting on the degraded dependency.
2. **Retry amplification** without jitter or retry budgets multiplies incoming traffic by 3x–5x against the struggling dependency while holding even more upstream threads hostage.
3. Without a **circuit breaker** (fast-failing once error/latency thresholds trip) and **bulkheads** (isolating dependency thread/connection pools), slow inventory calls consume 100% of global server threads, starving unrelated endpoints like `/health` and triggering Kubernetes liveness-probe kill loops.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Reproduce the degradation in a controlled pre-prod chaos run by injecting 5,000ms latency via Toxiproxy or Chaos Mesh `NetworkChaos`.
- Step 2: Inspect thread pool, goroutine, and upstream connection pool saturation metrics (`http_client_requests_seconds`, Envoy `upstream_rq_pending_overflow`, or JVM thread dumps).
- Step 3: Enforce strict per-hop connect and read timeouts (`connectTimeout <= 500ms`, `readTimeout <= 2000ms`) aligned under an overall end-to-end deadline budget, and cap retries with exponential backoff + jitter.
- Step 4: Configure **circuit breakers** (`OutlierDetection` / `ConnectionPool` in Istio Envoy or Resilience4j) and **bulkhead isolation** so degraded dependency calls fail fast in `<50ms` (`503` or cached fallback) without exhausting shared worker pools.
- Step 5: Re-run the chaos experiment and verify steady-state invariants: `/login` and `/health` maintain `200 OK` and `<100ms` p99 latency throughout the entire downstream outage.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inject 5000ms latency (+500ms jitter) into inventory-service via Toxiproxy
toxiproxy-cli toxic add -n slow_inventory -t latency -a latency=5000 -a jitter=500 inventory_proxy

# 2. Or apply a Kubernetes Chaos Mesh NetworkChaos delay experiment in staging
kubectl apply -f chaos/inventory-5s-delay.yaml
kubectl get networkchaos -n staging

# 3. Inspect Envoy/Istio circuit-breaker & connection-pool overflow stats on checkout-service
kubectl exec -n staging deploy/checkout-service -c istio-proxy -- \
  pilot-agent request GET stats | grep -E 'inventory|upstream_rq_pending_overflow|outlier_detection'

# 4. Apply Istio DestinationRule enforcing strict outlier detection (circuit breaking) & connection pool bounds
cat << 'EOF' | kubectl apply -f -
apiVersion: networking.istio.io/v1beta1
kind: DestinationRule
metadata:
  name: inventory-circuit-breaker
  namespace: staging
spec:
  host: inventory-service
  trafficPolicy:
    connectionPool:
      tcp: { maxConnections: 100, connectTimeout: 500ms }
      http: { http1MaxPendingRequests: 50, maxRequestsPerConnection: 10, maxRetries: 2 }
    outlierDetection:
      consecutive5xxErrors: 5
      interval: 10s
      baseEjectionTime: 30s
      maxEjectionPercent: 50
EOF

# 5. Verify steady-state invariant: /health and /login remain fast & 200 OK while inventory fails fast
hey -n 500 -c 50 https://staging.example.com/health
```

### 🔍 Command & Flag Breakdown
- `toxiproxy-cli toxic add -n slow_inventory -t latency -a latency=5000 -a jitter=500 inventory_proxy`: Attaches a named (`-n`) latency fault (`-t latency`) with attributes (`-a`) adding 5,000ms ± 500ms delay to the `inventory_proxy` TCP stream.
- `kubectl apply -f chaos/inventory-5s-delay.yaml` & `kubectl get networkchaos -n staging`: Applies a declarative Chaos Mesh `NetworkChaos` CRD manifest (`-f`) and verifies active fault injection status in the `staging` namespace.
- `kubectl exec -n staging deploy/checkout-service -c istio-proxy -- pilot-agent request GET stats | grep -E ...`: Executes into the Envoy sidecar container (`-c istio-proxy`) to read live connection-pool overflow and circuit-breaker ejection counters.
- `kubectl apply -f -` (`DestinationRule` with `connectionPool` & `outlierDetection`): Reads inline YAML from stdin (`-f -`) to bound max TCP connections/pending requests and automatically eject failing upstream hosts (`consecutive5xxErrors: 5` for `30s`).
- `hey -n 500 -c 50 https://staging.example.com/health`: Sends 500 total HTTP requests (`-n 500`) at 50 concurrency (`-c 50`) during the chaos experiment to verify `/health` stays `200 OK` with low latency.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A chaos test that crashes unrelated endpoints during a single dependency slowdown proves we have missing timeouts, retry storms, and no bulkhead or circuit-breaker isolation. I inspect client thread/connection pools during the Toxiproxy or Chaos Mesh fault injection, then enforce strict connect and read timeouts, cap retries with jitter, and add circuit breakers plus bulkheads via Resilience4j or Istio `DestinationRule` (`connectionPool` + `outlierDetection`). Re-running the GameDay verifies that the broken dependency fails fast in milliseconds while core routes like `/health` and `/login` stay completely unaffected."

---

## ⚡ Rapid-Fire Diagnostic Cheat Sheet

| Symptom/Scenario | First Command/Tool to Run | Root Cause Hypothesis |
| :--- | :--- | :--- |
| **Scenario 1: Smoke Tests Pass in CI While Production Checkout Fails with HTTP 500 (Mock Drift & Environment Parity Gap)** | `kubectl logs -n prod -l app=checkout-service --since=15m \| grep -iE '500\|NullPointer\|KeyError'` | CI WireMock/MSW stubs returned stale hardcoded JSON while live upstream API responses and production config flags diverged. |
| **Scenario 2: Flaky Playwright & Cypress E2E Tests Blocking 40% of Pull Requests (Async Race Conditions & Shared Mutable Test State)** | `npx playwright test --repeat-each=20 --workers=4 --trace=on` | Brittle `waitForTimeout` sleeps race against hydration/XHR completion, and parallel workers mutate shared seeded test users/DB state. |
| **Scenario 3: k6 & JMeter Load Test Hits Artificial Ceiling at 500 RPS Due to Load Generator & Ephemeral Port Saturation** | `ss -tan \| awk 'NR>1 {print $1}' \| sort \| uniq -c \| sort -nr` | Disabled HTTP keep-alive exhausts Linux's ~28k ephemeral port range in `TIME_WAIT` (`28k / 60s ≈ 470 RPS`), bottlenecking the load generator itself. |
| **Scenario 4: Breaking API Schema Change Slips Past Unit Tests (Solved via Pact Consumer-Driven Contract Testing)** | `npx pact-broker can-i-deploy --pacticipant orders-service --version $GIT_SHA --to-environment production` | Consumer and provider unit tests each validate against self-authored mocks; without CDC contracts, wire-format changes slip through unverified. |
| **Scenario 5: Terraform & Ansible Changes Breaking Ephemeral Staging (Solved via Terratest, Checkov & Molecule in Ephemeral PR Environments)** | `checkov -d ./terraform && go test -v ./test/terratest/... && molecule test` | Syntax checks only parse HCL/YAML grammar; without isolated Terratest/Molecule runs, breaking SG/systemd changes hit shared staging. |
| **Scenario 6: Synthetic Monitoring & Canary Test Transactions Polluting Production Billing & Analytics** | `psql "$PROD_REPLICA_URL" -c "SELECT COUNT(*) FROM payments WHERE metadata->>'synthetic' = 'true';"` | Mutating synthetic probes execute against prod endpoints without signed isolation headers, test-tenant routing, or analytics/billing exclusions. |
| **Scenario 7: SonarQube Quality Gate & OWASP ZAP DAST Scan Blocking Critical Hotfix on False Positives & Legacy Code** | `curl -sS -u "$SONAR_TOKEN:" ".../api/qualitygates/project_status?pullRequest=$PR"` | SonarQube gates on Overall Code instead of New Code, and untuned ZAP rulesets flag stateless API false positives without a tuned `rules.tsv`. |
| **Scenario 8: Packer + Goss / InSpec Golden Image Compliance Test Failure in CI Pipeline** | `packer build -on-error=ask image.pkr.hcl` & `goss validate --format documentation` | Base OS refreshes alter systemd socket activation (`ssh.socket`) or `/tmp` isn't remounted (`noexec`) before compliance audits execute. |
| **Scenario 9: Database Performance Regression Missed in Staging Due to Missing Production-Scale Cardinality & Anonymized Data** | `EXPLAIN (ANALYZE, BUFFERS) SELECT ...` on read replica | Small uniform staging datasets fit in memory via Seq Scan, masking missing composite indexes or skew that cripple production cardinality. |
| **Scenario 10: Pre-Launch Chaos & Resilience Test Reveals Unconfigured Circuit Breakers & Missing Timeouts Under Dependency Outage** | `toxiproxy-cli toxic add -t latency -a latency=5000 ...` & Envoy/thread-pool metrics | Unbounded timeouts, retry storms, and missing bulkheads/circuit breakers allow one slow dependency to exhaust global server threads. |
