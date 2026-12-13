# Chapter 52 — Site Reliability Engineering

---

## ⚡ Chapter 52: Core Questions & Answers

### Q1. What is Site Reliability Engineering (SRE)?

**Difficulty:** Beginner | **Answer:** **Site Reliability Engineering (SRE)** is a software engineering discipline—pioneered at Google—that applies software engineering principles, automation, and quantitative reliability targets to operations problems in order to run scalable, highly reliable production systems while keeping manual operational toil low.

- **Core Tenets of SRE:**
  1. **Embrace Risk via Error Budgets:** 100% reliability is almost never the right target; SRE balances feature velocity against reliability using agreed-upon SLOs and error budgets.
  2. **Eliminate Toil Through Automation:** **Toil** is repetitive, manual, interrupt-driven operational work that scales linearly with service growth. SRE caps toil (traditionally <50% of time) so engineers invest the rest in building automation and reliability improvements.
  3. **Release Engineering & Progressive Delivery:** Canary rollouts, automated rollbacks, and CI/CD eliminate fragile manual deployments.
  4. **Blameless Postmortems:** Treat incidents as systemic design flaws rather than individual human failures.

| Dimension | Traditional SysAdmin / Ops | Site Reliability Engineering (SRE) |
| :--- | :--- | :--- |
| **Primary Approach** | Manual runbooks, ticket queues, reactive firefighting | Software automation, IaC, SLO-driven engineering |
| **View of Change** | Change is risky → freeze releases to protect stability | Change is normal → use error budgets & canaries to ship safely |
| **Reliability Target** | Maximize uptime at all costs ("five nines" everywhere) | Right-sized SLOs matched to user expectations |
| **Toil Handling** | Accepted as part of the job | Treated as a bug to be engineered away |

---

### Q2. What are SLIs, SLOs, and SLAs?

**Difficulty:** Beginner | **Answer:** **SLIs** (Service Level Indicators) are the quantitative measurements of service behavior, **SLOs** (Service Level Objectives) are the internal reliability targets set on those indicators over a time window, and **SLAs** (Service Level Agreements) are external legal/business contracts with customers specifying penalties if reliability drops below a stricter threshold.

- **How They Connect:**
  1. **SLI (The Metric):** A well-defined ratio, typically `good events / valid events` (e.g., percentage of valid HTTP requests returning non-5xx responses within 300 ms).
  2. **SLO (The Internal Target):** The target value + rolling window for an SLI (e.g., *99.9% of API requests succeed in <300 ms over a rolling 30-day window*).
  3. **SLA (The External Contract):** Usually looser than the SLO (e.g., *99.5% monthly availability*), giving engineering an internal safety buffer to detect and fix issues before triggering customer refunds or service credits.

```text
  SLI (Measured Ratio)          SLO (Internal Goal)            SLA (Legal Contract)
  "Good requests / Total"  ──►  "99.9% over 30 days"      ──►  "99.5% or pay 10% credit"
                                 ▲                              ▲
                           Engineering acts here          Customer penalty here
```

| Term | Audience | Example | Consequence if Missed |
| :--- | :--- | :--- | :--- |
| **SLI** | Engineering & Observability | `successful_requests / total_requests` | N/A (it is just the measurement) |
| **SLO** | Product, Dev & SRE teams | `99.9%` availability over 30 days (`43.2 min` budget) | Freeze risky releases; prioritize reliability work |
| **SLA** | Customers, Legal & Sales | `99.5%` monthly uptime guarantee | Financial penalties, service credits, contract breach |

---

### Q3. What are error budgets and burn-rate alerts?

**Difficulty:** Intermediate | **Answer:** An **error budget** is the permissible amount of unreliability implied by an SLO (`100% − SLO`), and **burn-rate alerts** trigger notifications based on *how fast* a service is consuming that budget—catching both sudden severe outages and slow-bleeding degradations accurately without noisy false alarms.

- **Calculating an Error Budget (30-Day Window):**
  - If availability SLO = **99.9%** over 30 days (`43,200 minutes`), the error budget is **0.1%**, which equals **43.2 minutes** of complete downtime (or e.g. `1,000` failed requests out of `1,000,000`).
  - **How Error Budgets Align Teams:** While budget remains, product teams ship features freely. When the budget is exhausted, feature launches pause until reliability stabilizes—resolving the classic Dev-vs-Ops conflict objectively.
- **Understanding Burn Rate:**
  - **Burn Rate = 1:** Consuming the 30-day error budget evenly over exactly 30 days (exhausted at day 30).
  - **Burn Rate = 14.4:** Consuming the entire 30-day budget in **~50 hours** (`2%` of the budget consumed in just **1 hour**) — demands an immediate page!
  - **Multi-Window, Multi-Burn-Rate Alerting:** Checks both a *long window* (e.g., `1h`) and a *short window* (e.g., `5m`) so alerts fire fast during real outages and resolve immediately once fixed.

```promql
# Example Prometheus multi-window burn-rate alert (Page if burning >14.4x over both 1h and 5m)
(
  job:slo_errors_per_request:ratio_rate1h{job="checkout-api"} > (14.4 * 0.001)
  and
  job:slo_errors_per_request:ratio_rate5m{job="checkout-api"} > (14.4 * 0.001)
)
```

---

### Q4. How does structured incident management (ICS, Incident Commander, severity levels) work?

**Difficulty:** Intermediate | **Answer:** Structured incident management adapts the **Incident Command System (ICS)**—originally built for emergency responders—into clear, pre-assigned roles (**Incident Commander**, **Operations Lead**, **Communications Lead**, **Scribe**) and standardized **severity levels (SEV1–SEV4)** so teams coordinate calmly under pressure without duplicate work or chaos.

- **Key ICS Roles During a Major Incident:**
  1. **Incident Commander (IC):** Owns overall coordination, delegates tasks, resolves blockers, and decides when to escalate or declare all-clear. Does *not* run terminal commands directly.
  2. **Operations / Technical Lead:** Directs engineers investigating logs/metrics and executes mitigations (rollbacks, failovers, scaling).
  3. **Communications Lead:** Updates internal stakeholders, executives, and the public status page on a fixed cadence (e.g., every 15–30 minutes).
  4. **Scribe:** Records timeline events, hypotheses tested, decisions made, and timestamps in the incident channel for the postmortem.

| Severity | Impact Definition | Response Expectation | Typical Notification |
| :--- | :--- | :--- | :--- |
| **SEV1 (Critical)** | Complete outage or severe data/security breach affecting all/most users | Immediate page (<5 min); full ICS bridge opened | On-call, Execs, Status Page |
| **SEV2 (High)** | Major feature degraded or partial regional outage; workaround may exist | Urgent page (<15 min); dedicated incident channel | On-call, Engineering Managers |
| **SEV3 (Medium)** | Minor non-critical degradation or single-tenant bug | Business hours or next-day response | Team Slack / Issue Tracker |
| **SEV4 (Low)** | Cosmetic issue or trivial alert with zero customer impact | Normal sprint backlog triage | Jira / GitHub Issue |

- **Golden Rule of Mitigation:** During SEV1/SEV2, **restore service first, investigate root cause second** (e.g., roll back a bad release or fail over traffic immediately rather than debugging in live production for an hour).

---

### Q5. How do you conduct Root Cause Analysis (RCA)?

**Difficulty:** Intermediate | **Answer:** **Root Cause Analysis (RCA)** is a structured investigative process conducted *after* service restoration to uncover the chain of technical, architectural, and organizational contributing factors behind an incident—rather than stopping at the first superficial symptom.

- **Common RCA Frameworks:**
  1. **The 5 Whys:** Iteratively asking *"Why?"* to trace a proximate trigger back to systemic gaps (e.g., Why did checkout fail? → DB pool exhausted → Why? → Retry loop amplified latency → Why? → No circuit breaker or max-retry cap in client library).
  2. **Fishbone (Ishikawa) Diagram:** Categorizes contributing causes across *Code/Deploy*, *Infrastructure*, *Monitoring/Alerting*, *Dependencies*, and *Process*.
  3. **Fault Tree Analysis (FTA):** Models logical combinations (`AND`/`OR` gates) of component failures that led to the top-level outage.
- **Avoid the "Single Root Cause" Trap:** Complex distributed outages almost always result from **multiple contributing factors** aligning simultaneously (a latent config bug + traffic spike + missing alert + slow rollback script). Effective RCAs address every link in that chain.

---

### Q6. What makes an effective blameless postmortem?

**Difficulty:** Beginner | **Answer:** A **blameless postmortem** is a written incident review founded on the assumption that engineers acted in good faith with the information and tools available at the time—focusing on *systemic fixes* (better guardrails, automated tests, circuit breakers, clearer runbooks) rather than punishing individuals.

- **Why Blamelessness Is Essential:** If engineers fear punishment for triggering an outage, they hide mistakes, delay escalation, and avoid deploying changes—destroying both psychological safety and system reliability.
- **Anatomy of a High-Quality Postmortem Document:**
  1. **Incident Summary & Impact:** Severity, duration, affected services, user impact, and error budget consumed.
  2. **Timeline (UTC):** Objective sequence from initial trigger → detection → mitigation → full resolution.
  3. **Contributing Factors (5 Whys):** What happened, why detection took as long as it did, and what made recovery hard.
  4. **What Went Well / What Got Lucky:** Highlights effective alerts, teamwork, or safeguards that prevented worse damage.
  5. **Action Items (SMART):** Concrete engineering tickets with **owners, priorities (P0/P1), and due dates**—tracked to completion so the same outage never repeats.

---

### Q7. What is disaster recovery (Backup/Restore, Pilot Light, Warm Standby, Multi-Site Active-Active)?

**Difficulty:** Intermediate | **Answer:** **Disaster Recovery (DR)** defines the architectural strategies and failover procedures used to restore critical applications and data after a catastrophic regional outage, ransomware event, or data center loss—trading off **infrastructure cost** against **recovery speed (RTO/RPO)**.

- **The Four Classic Cloud DR Patterns (Lowest to Highest Cost & Availability):**
  1. **Backup and Restore:** Data is backed up periodically to cross-region object storage (S3/GCS), while compute infrastructure is provisioned from scratch via Terraform/IaC only when a disaster strikes. *Cheapest, slowest recovery (hours).*
  2. **Pilot Light:** Core persistent data stores (e.g., cross-region read-replica DB) run continuously at minimal capacity in the DR region, while stateless app servers remain turned off until failover scales them up.
  3. **Warm Standby:** A scaled-down, fully functional copy of the entire production stack runs continuously in the DR region (handling synthetic or small canary traffic) and auto-scales up during DNS/LB failover.
  4. **Multi-Site Active-Active:** Identical full-capacity stacks run simultaneously across multiple regions behind global DNS/Anycast routing (Route 53, Cloudflare, Global LB), serving live user traffic from both with multi-region data replication. *Near-zero downtime, highest cost & complexity.*

```text
  Lower Cost / Higher RTO                                        Higher Cost / Near-Zero RTO
  ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────┐
  │ Backup & Restore │──►│   Pilot Light    │──►│   Warm Standby   │──►│ Active-Active    │
  │ (Cold Backups)   │   │ (DB Replicated)  │   │ (Scaled-Down App)│   │ (Full Multi-Reg) │
  └──────────────────┘   └──────────────────┘   └──────────────────┘   └──────────────────┘
```

| Strategy | Typical RTO | Typical RPO | Cost Profile | Best For |
| :--- | :--- | :--- | :--- | :--- |
| **Backup & Restore** | Hours to Days | Hours | Lowest ($) | Dev/test, batch analytics, non-critical internal tools |
| **Pilot Light** | Tens of minutes | Seconds–Minutes | Low–Moderate ($$) | Standard enterprise workloads tolerating brief outage |
| **Warm Standby** | Minutes | Seconds | Moderate–High ($$$) | Business-critical SaaS & customer portals |
| **Multi-Site Active-Active** | Seconds (or <1 min) | Near-zero / Seconds | Highest ($$$$) | Payments, global APIs, mission-critical tier-0 platforms |

---

### Q8. What is the difference between RTO and RPO?

**Difficulty:** Beginner | **Answer:** **RTO (Recovery Time Objective)** is the maximum acceptable *duration of downtime* after a disaster before a service must be restored, whereas **RPO (Recovery Point Objective)** is the maximum acceptable *age of data loss* measured backward in time from the moment of failure.

- **Mental Model on a Timeline:**
  - **RPO looks backward** (`How much data can we afford to lose?`): If backups run every 1 hour, your worst-case data loss (RPO) is 1 hour. Continuous synchronous replication yields RPO ≈ 0.
  - **RTO looks forward** (`How fast must we be back online?`): Includes detection, decision-making, infra provisioning/failover, DNS TTL propagation, and verification.

```text
   Last Backup / Replica        Disaster Strikes!              Service Restored
  ─────────●───────────────────────────✖─────────────────────────────●──────────► Time
           ◄─────────── RPO ───────────►◄─────────── RTO ────────────►
            (Max Tolerable Data Loss)    (Max Tolerable Downtime)
```

---

### Q9. How does capacity planning prevent resource exhaustion?

**Difficulty:** Intermediate | **Answer:** **Capacity planning** forecasts future compute, memory, storage, network, and quota demand based on organic growth trends, upcoming product launches, and seasonal traffic peaks—ensuring systems maintain safe headroom (`N+1` or `N+2` redundancy) without sudden resource exhaustion or runaway cloud spend.

- **Key Steps in SRE Capacity Planning:**
  1. **Establish Baselines & Saturation Limits:** Measure requests-per-second (RPS) capacity per pod/node before latency breaches SLOs (e.g., one API pod saturates at 250 RPS or 70% CPU).
  2. **Account for N+1 / Zone Failure Headroom:** Never run a 3-AZ cluster above ~60%–65% utilization; if one Availability Zone fails, the remaining two zones must absorb 100% of traffic without cascading OOMs.
  3. **Check Cloud & System Quotas:** Track soft limits often forgotten until outages hit—VPC IP address exhaustion, NAT Gateway port limits, cloud vCPU quotas, RDS `max_connections`, and API rate limits.
  4. **Combine Auto-Scaling with Load Forecasts:** Pair reactive HPA/Cluster Autoscaler policies with pre-warmed capacity ahead of predictable spikes (Black Friday, marketing launches).

---

### Q10. What is chaos engineering?

**Difficulty:** Intermediate | **Answer:** **Chaos engineering** is the disciplined practice of intentionally injecting controlled failures (such as pod kills, packet loss, DNS timeouts, or zone blackouts) into staging or production systems to proactively expose hidden weaknesses and verify resilience before real incidents occur.

- **Scientific Method of Chaos Engineering:**
  1. **Define Steady State:** Establish measurable healthy baseline metrics (e.g., checkout success rate ≥ 99.9%, `p99` < 300 ms).
  2. **Form a Hypothesis:** Predict how the system *should* behave when a failure occurs (e.g., *"If 1 of 3 Redis nodes terminates, failover completes within 5s with zero user errors"*).
  3. **Minimize Blast Radius:** Start in staging, target a single canary pod/namespace, and keep an automated **abort switch** ready if SLOs drop past a safety threshold.
  4. **Inject Fault & Observe:** Use tools like **Chaos Mesh**, **LitmusChaos**, or **AWS Fault Injection Service (FIS)** to inject latency, CPU pressure, or network partitions.
  5. **Verify or Remediate:** If steady state holds, confidence grows; if it breaks, fix the gap (timeouts, retries, replication config) before customers ever discover it.

```yaml
# Example Chaos Mesh NetworkChaos experiment (inject 250ms latency to payment-service)
apiVersion: chaos-mesh.org/v1alpha1
kind: NetworkChaos
metadata:
  name: payment-latency-test
  namespace: staging
spec:
  action: delay
  mode: one
  selector:
    namespaces: [staging]
    labelSelectors:
      app: payment-service
  delay:
    latency: "250ms"
    jitter: "50ms"
  duration: "2m"
```

---

### Q11. How do load testing and reliability testing (k6, Locust, GameDays) validate production readiness?

**Difficulty:** Intermediate | **Answer:** **Load testing** tools (**k6**, **Locust**) validate scalability, latency curves, and auto-scaling thresholds under synthetic traffic before launch, while **GameDays** test people, runbooks, and failover automation under simulated live-incident pressure.

- **Types of Synthetic Load Tests:**
  - **Load / Baseline Test:** Simulates expected peak production RPS to verify latency and resource usage stay within SLOs.
  - **Stress & Breakpoint Test:** Ramps load beyond expected limits until the system degrades, revealing the exact bottleneck (DB connection pool, CPU throttling, thread pool).
  - **Spike Test:** Sends sudden traffic bursts (e.g., 10x in 30 seconds) to test HPA/autoscaler responsiveness and cold-start behavior.
  - **Soak (Endurance) Test:** Sustains high load for hours to catch slow memory leaks, file-descriptor leaks, or disk/log exhaustion.
- **Example k6 Load Test Script:**

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '1m', target: 100 }, // Ramp up to 100 virtual users
    { duration: '3m', target: 100 }, // Hold steady peak
    { duration: '30s', target: 0 },  // Ramp down
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],   // <1% errors
    http_req_duration: ['p(95)<300'], // 95% under 300ms
  },
};

export default function () {
  const res = http.get('https://staging.example.com/api/products');
  check(res, { 'status is 200': (r) => r.status === 200 });
  sleep(1);
}
```

- **GameDays (Operational Readiness Validation):**
  - Cross-functional live simulations where teams practice executing real DR failovers, database restores, or SEV1 incident command drills against staging (or controlled prod windows), ensuring runbooks aren't stale and on-call engineers build muscle memory.
