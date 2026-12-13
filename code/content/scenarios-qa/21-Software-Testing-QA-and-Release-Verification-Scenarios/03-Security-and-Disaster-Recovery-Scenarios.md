# Software Testing, QA & Release Verification Scenarios: Security & Disaster Recovery Scenarios

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 7: SonarQube Quality Gate & OWASP ZAP DAST Scan Blocking Critical Hotfix on False Positives & Legacy Code

### 🚨 The Production Scenario
A P0 availability hotfix (a 6-line null-check patch) is blocked from merging in CI because the **SonarQube Quality Gate** fails on 120 pre-existing code smells in an untouched legacy module, and the **OWASP ZAP DAST** baseline/active scan fails on 14 alerts—including `Missing Anti-CSRF Tokens` on a stateless JWT API and `Server Leaks Version Information` from a shared CDN header.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Two pipeline design flaws cause this false-positive blockade:
1. **Overall Code vs. New Code gating:** SonarQube is configured to evaluate Quality Gate thresholds against the entire legacy repository (`Overall Code`) rather than the **New Code** period (`Clean as You Code`), causing unrelated historical debt to block urgent hotfixes.
2. **Untuned DAST rulesets:** OWASP ZAP runs default browser-oriented rules against stateless JSON APIs (triggering anti-CSRF false positives where `Authorization: Bearer` headers already prevent CSRF) without a version-controlled rule configuration (`rules.tsv`) or a time-boxed, audited break-glass hotfix policy.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Triage every blocking ZAP and SonarQube alert to separate genuine exploitable risks from false positives—verify DAST findings manually with `curl` before dismissing anything.
- Step 2: Reconfigure the SonarQube Quality Gate to evaluate conditions strictly on **New Code** (`new_bugs == 0`, `new_vulnerabilities == 0`, `new_coverage >= 80%`) using `sonar.newCode.referenceBranch=main`.
- Step 3: Tune OWASP ZAP using a repository-tracked configuration file (`.zap/rules.tsv`) to set verified false positives to `IGNORE` with inline ticket/justification comments, while keeping true high-risk rules at `FAIL`.
- Step 4: If a P0 incident requires immediate deployment while non-critical warnings are being triaged, invoke an audited **break-glass override** requiring dual approval (Engineering Lead + Security) with an automated 24-hour SLA remediation ticket.
- Step 5: Track legacy debt separately in scheduled sprint backlogs rather than blocking emergency hotfix pipelines.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect exact SonarQube Quality Gate failure conditions via REST API
curl -sS -u "$SONAR_TOKEN:" \
  "https://sonarqube.internal/api/qualitygates/project_status?projectKey=checkout-api&pullRequest=$PR_NUMBER" \
  | jq '.projectStatus | {status, conditions: [.conditions[] | select(.status=="ERROR")]}'

# 2. Run SonarScanner scoped to New Code against the main reference branch
sonar-scanner \
  -Dsonar.projectKey=checkout-api \
  -Dsonar.pullRequest.key="$PR_NUMBER" \
  -Dsonar.newCode.referenceBranch=main

# 3. Inspect OWASP ZAP JSON/SARIF report to group alerts by risk and plugin ID
jq '[.site[].alerts[] | {pluginid, name, riskdesc, count}] | unique_by(.pluginid)' zap_report.json

# 4. Apply version-controlled ZAP suppression ruleset (IGNORE verified false positives only)
cat << 'EOF' > .zap/rules.tsv
10202	IGNORE	(Absence of Anti-CSRF Tokens - stateless Bearer JWT API, verified in SEC-412)
10036	WARN	(Server Leaks Version Info - tracked in INFRA-889 for CDN header strip)
EOF

# 5. Re-run ZAP API scan using OpenAPI spec and tuned rules.tsv
docker run --rm -v "$(pwd):/zap/wrk:rw" ghcr.io/zaproxy/zaproxy:stable \
  zap-api-scan.py -t https://staging.example.com/openapi.json -f openapi -c .zap/rules.tsv -J zap_report.json
```

### 🔍 Command & Flag Breakdown
- `curl -sS -u "$SONAR_TOKEN:" ".../api/qualitygates/project_status?..." | jq ...`: Authenticates with HTTP Basic auth (`-u "$SONAR_TOKEN:"`) to SonarQube's REST API and extracts only the failing Quality Gate condition metrics (`status == "ERROR"`).
- `sonar-scanner -Dsonar.projectKey=... -Dsonar.pullRequest.key=... -Dsonar.newCode.referenceBranch=main`: Passes analysis properties (`-D`) scoping the PR scan's New Code differential baseline against `main` so legacy debt does not trigger Quality Gate failures.
- `jq '[.site[].alerts[] | ...] | unique_by(.pluginid)' zap_report.json`: Deduplicates OWASP ZAP JSON findings by `pluginid` to quickly triage alert categories, risk levels, and occurrence counts.
- `.zap/rules.tsv` (`10202 IGNORE ...`, `10036 WARN ...`): Maps specific ZAP rule IDs to `IGNORE` (documented false positives) or `WARN` (non-blocking tracked warnings) instead of failing the build.
- `docker run --rm -v "$(pwd):/zap/wrk:rw" ... zap-api-scan.py -t ... -f openapi -c .zap/rules.tsv -J zap_report.json`: Runs an ephemeral (`--rm`) containerized ZAP OpenAPI scan (`-f openapi`) targeting `-t`, enforcing the versioned suppression config (`-c`), and writing JSON output (`-J`) to the mounted workspace (`-v`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Security gates should protect production without paralyzing P0 hotfixes on legacy debt or false positives. First, I manually verify the ZAP alerts to confirm none are real vulnerabilities—for example, Anti-CSRF alerts on stateless Bearer-token APIs are classic false positives. Next, I configure SonarQube's Quality Gate on **New Code** only (`Clean as You Code`) so untouched legacy code doesn't block a 6-line patch, and codify ZAP rule suppressions in a peer-reviewed `.zap/rules.tsv` file. For true P0 emergencies, I rely on an audited break-glass approval workflow with a mandatory post-incident remediation ticket."

---

## 📌 Scenario 8: Packer + Goss / InSpec Golden Image Compliance Test Failure in CI Pipeline

### 🚨 The Production Scenario
The nightly Golden AMI / VM image build pipeline (`Packer` + CIS hardening Ansible role + `Goss` / `Chef InSpec` verification) fails during the compliance stage. `inspec exec` and `goss validate` report failures on `cis-5.2.4` (`sshd` service inactive/port check) and `cis-1.1.2` (`/tmp` missing `noexec,nosuid,nodev` mount options), blocking all downstream Kubernetes node AMI rollouts.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Golden image compliance tests fail after OS base-image refreshes when **systemd service models, mount ordering, or provisioner cleanup steps drift**:
1. Newer Linux base images (e.g., Ubuntu 24.04 / AL2023) use **systemd socket activation** (`ssh.socket` instead of an always-running `ssh.service`) or rename the unit (`ssh` vs `sshd`), causing traditional service checks to fail.
2. Hardening scripts edit `/etc/fstab` for `/tmp` (`noexec,nosuid,nodev`) without executing `systemctl daemon-reload && mount -o remount /tmp` before Goss/InSpec runs—or `cloud-init` / cleanup scripts overwrite SSH/mount configs at the wrong provisioner stage.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Re-run the Packer build with `-on-error=ask` (or `-debug`) so the builder instance remains alive instead of terminating immediately on test failure.
- Step 2: Execute `goss validate --format documentation` or `inspec exec --controls <id>` directly against the paused builder to inspect exact expected vs. actual output.
- Step 3: Check active mount flags (`findmnt /tmp`) and systemd SSH unit vs. socket status (`systemctl list-units '*ssh*'`) inside the builder VM.
- Step 4: Fix provisioner ordering in the Packer/Ansible pipeline: apply hardening, run `systemctl daemon-reload && mount -o remount /tmp`, validate `sshd -t`, and run Goss/InSpec **before** final image sealing (`cloud-init clean`) or test against the post-boot state via a validation instance.
- Step 5: Pin base AMI/container digests and update InSpec/Goss profiles when upgrading OS major versions so compliance assertions match modern systemd semantics.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Run Packer with -on-error=ask to pause and inspect the builder instance on compliance failure
packer build -on-error=ask -var-file=envs/prod.pkrvars.hcl packer/golden-ubuntu.pkr.hcl

# 2. Run Goss compliance tests with verbose per-check output inside the builder
goss -g tests/goss-cis.yaml validate --format documentation

# 3. Run targeted Chef InSpec control over SSH to debug the exact failing expectation
inspec exec profiles/cis-linux-baseline -t ssh://packer@10.0.1.45 -i ~/.ssh/packer_tmp.pem \
  --controls cis-1.1.2 cis-5.2.4

# 4. Inspect actual mount options on /tmp and systemd SSH socket vs service status
findmnt -n -o TARGET,SOURCE,FSTYPE,OPTIONS /tmp
systemctl list-units --all '*ssh*' --no-pager

# 5. Remediate mount & SSH configuration before Goss/InSpec verification step
sudo systemctl daemon-reload
sudo mount -o remount,noexec,nosuid,nodev /tmp
sudo sshd -t && sudo systemctl enable --now ssh.service
```

### 🔍 Command & Flag Breakdown
- `packer build -on-error=ask -var-file=... packer/golden-ubuntu.pkr.hcl`: Builds the image using environment variables (`-var-file`) and pauses on error (`-on-error=ask`) instead of deleting the temporary VM so engineers can SSH in and debug live.
- `goss -g tests/goss-cis.yaml validate --format documentation`: Runs Goss against the specified spec file (`-g`) and prints human-readable pass/fail details per assertion (`--format documentation`).
- `inspec exec ... -t ssh://... -i ... --controls cis-1.1.2 cis-5.2.4`: Connects remotely over SSH (`-t`, identity key `-i`) and runs only the failing CIS controls (`--controls`) for rapid iteration.
- `findmnt -n -o TARGET,SOURCE,FSTYPE,OPTIONS /tmp` & `systemctl list-units --all '*ssh*' --no-pager`: Prints exact kernel mount flags (`-n` no header, `-o` custom columns) for `/tmp` and lists both active and inactive SSH services/sockets (`--all`).
- `sudo systemctl daemon-reload` & `sudo mount -o remount,noexec,nosuid,nodev /tmp` & `sudo sshd -t`: Reloads updated unit/fstab generators, applies hardened `/tmp` mount flags live (`-o remount`), and validates `sshd_config` syntax (`-t`) before restarting SSH.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a Packer + Goss or InSpec golden image pipeline fails compliance, I keep the builder alive with `packer build -on-error=ask` and run the failing controls interactively to compare expected versus actual OS state. Most often, a base OS update switched SSH to `ssh.socket` activation or a hardening step updated `/etc/fstab` for `/tmp` without remounting before the audit ran. I fix the provisioner ordering—reloading systemd, remounting `/tmp`, and running `sshd -t` prior to verification—and pin base image digests so upstream OS shifts don't break builds unexpectedly."

---

## 📌 Scenario 9: Database Performance Regression Missed in Staging Due to Missing Production-Scale Cardinality & Anonymized Data

### 🚨 The Production Scenario
A new multi-tenant order search endpoint and ORM migration pass all functional tests and sub-20ms latency assertions in staging. Five minutes after deploying to production, PostgreSQL primary CPU spikes to 99%, `pg_stat_activity` saturates with 12-second queries, and API connection pools exhaust across every replica.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Staging held only 5,000 uniformly distributed synthetic rows, allowing PostgreSQL's query planner to use a sub-millisecond sequential scan entirely inside `shared_buffers`. In production (180 million rows with **heavy tenant cardinality skew** where a single enterprise tenant owns 40% of rows), the new query introduced a non-indexed predicate / implicit type cast (`VARCHAR` vs `UUID` preventing index usage) or missing composite index. With production statistics, the cost-based optimizer flipped from an Index Scan to a catastrophic **Parallel Sequential Scan / Nested Loop** thrashing disk I/O and buffer locks.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Query `pg_stat_activity` and `pg_stat_statements` on production to identify the top offending query, lock waits, and mean execution time.
- Step 2: Run `EXPLAIN (ANALYZE, BUFFERS)` on a production read-replica (never blindly on a saturated primary for mutating queries) to inspect actual vs. estimated rows, `Seq Scan` nodes, and `Buffers: shared read`.
- Step 3: Mitigate immediately by rolling back the endpoint/feature flag or building the missing composite index online using `CREATE INDEX CONCURRENTLY` (avoiding table write locks).
- Step 4: Fix staging parity by building an automated pipeline that snapshots production, strips PII with **PostgreSQL Anonymizer (`anon`)**, and restores production-scale cardinality and skew into a pre-prod performance environment.
- Step 5: Add an automated SQL regression gate in CI (`EXPLAIN` plan assertions + `hypopg` / `pg_stat_statements` budget checks) on PRs modifying migrations or ORM queries.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Identify active long-running queries and lock waits on PostgreSQL
psql "$PROD_REPLICA_URL" -c "
  SELECT pid, now() - query_start AS duration, state, wait_event_type, left(query, 120) AS query
  FROM pg_stat_activity
  WHERE state <> 'idle' AND now() - query_start > interval '2 seconds'
  ORDER BY duration DESC;
"

# 2. Inspect actual query execution plan and disk buffer reads on the read replica
psql "$PROD_REPLICA_URL" -c "
  EXPLAIN (ANALYZE, BUFFERS)
  SELECT id, status, created_at FROM orders
  WHERE tenant_id = '9f1c2b34-...' AND status = 'PENDING'
  ORDER BY created_at DESC LIMIT 50;
"

# 3. Apply non-blocking online index remediation on primary (never block writes in prod)
psql "$PROD_PRIMARY_URL" -c "
  CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_orders_tenant_status_created
  ON orders (tenant_id, status, created_at DESC);
  ANALYZE orders;
"

# 4. Generate an anonymized, production-scale dataset dump for staging parity testing
pg_dump_anon -h prod-replica.internal -U anon_dumper -d appdb > /tmp/staging_masked.sql
psql "$STAGING_URL" -f /tmp/staging_masked.sql && psql "$STAGING_URL" -c "ANALYZE VERBOSE;"
```

### 🔍 Command & Flag Breakdown
- `psql "$PROD_REPLICA_URL" -c "SELECT ... FROM pg_stat_activity ..."`: Queries live PostgreSQL worker backends via `-c` to expose queries running longer than 2 seconds and inspect `wait_event_type` bottlenecks.
- `psql "$PROD_REPLICA_URL" -c "EXPLAIN (ANALYZE, BUFFERS) SELECT ..."`: Executes the query on the read replica with `ANALYZE` (real row counts/timings) and `BUFFERS` (shared cache hits vs. physical disk reads) to detect `Seq Scan` planner regressions.
- `CREATE INDEX CONCURRENTLY IF NOT EXISTS ...; ANALYZE orders;`: Builds the composite index online (`CONCURRENTLY`) without acquiring `SHARE` write locks that would stall production inserts/updates, then refreshes planner histograms (`ANALYZE`).
- `pg_dump_anon -h ... -U ... -d appdb` & `psql -f ...` & `ANALYZE VERBOSE;`: Exports a masked, PII-free production-scale snapshot (`pg_dump_anon`), restores it from file (`-f`) into staging, and logs table statistics regeneration (`ANALYZE VERBOSE`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Query regressions pass staging when synthetic test tables have a few thousand rows that fit in memory, hiding missing indexes or implicit casts until production cardinality skew triggers a sequential scan. During the incident, I check `pg_stat_activity` and run `EXPLAIN (ANALYZE, BUFFERS)` on a read replica to confirm whether the planner dropped an index scan, then remediate online with `CREATE INDEX CONCURRENTLY` or a feature-flag rollback. Long-term, I seed performance staging from anonymized production snapshots using `pg_dump_anon` and add automated `EXPLAIN` plan checks in CI."
