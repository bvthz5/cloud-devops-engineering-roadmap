# 01 — Complete Site Reliability Engineering (SRE), Error Budgets & Chaos Mastery

**Site Reliability Engineering (SRE)** treats operations as a software engineering problem, balancing **feature velocity** against **production reliability** through quantitative Error Budgets.

---

## 1. SLI, SLO, SLA & Error Budget Math
- **SLI (Indicator):** Exact ratio (`Good Events / Total Valid Events × 100%`). Example: HTTP responses `< 300ms` with status `< 500`.
- **SLO (Objective):** Target reliability (e.g., `99.9%` over 30 days).
- **Error Budget:** `100% - SLO`. For `99.9%` over 30 days (`43,200` minutes), your error budget is **`43.2 minutes`** of downtime (or `0.1%` failed requests).
  - **`99.95%`** = `21.6 min/month`
  - **`99.99%`** = `4.32 min/month`
- **Multi-Window Burn-Rate Alerts:** Instead of paging on every transient spike, alert when the Error Budget is burning **14.4x faster than normal** over both a `1h` and `5m` window (meaning 2% of your monthly budget burns in 1 hour).

---

## 2. Incident Command System (ICS) & Blameless Post-Mortems
1. **Mitigate First, Debug Root Cause Second:** Roll back the bad release, scale replicas, or shift regional traffic *before* capturing heap dumps.
2. **Clear Roles:**
   - **Incident Commander (IC):** Coordinates response, owns decisions (does *not* type terminal commands).
   - **Operations Lead:** Executes mitigations and diagnostics.
   - **Communications Lead:** Updates internal stakeholders and external status pages on fixed intervals.
3. **Blameless Post-Mortem:** Focuses on *systemic gaps* (missing canary gate, missing timeout, missing validation) rather than blaming an engineer, producing tracked action items with owners and due dates.

---

## 3. Eliminating Toil & Chaos Engineering
- **Toil:** Manual, repetitive, interrupt-driven work that scales linearly with fleet size—capped below 50% so SREs build automation.
- **Chaos Engineering (`Chaos Mesh`, `LitmusChaos`, `AWS FIS`):** Inject controlled faults (Pod kills, 200ms network latency, DNS blackholes, AZ outage drills) during business hours under steady-state hypothesis verification.
