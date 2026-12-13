# Web Servers, Messaging & Build Tools Scenarios: Architecture & Scaling Scenarios

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 4: Apache Kafka Consumer Group Rebalance Storm & Partition Skew Causing Multi-Hour Event Lag

### 🚨 The Production Scenario
An order-processing Kafka consumer group suddenly stops making forward progress. Consumer lag on a 12-partition topic climbs past 4 million messages over two hours. Application logs repeatedly print `Revoking previously assigned partitions`, `Attempt to heartbeat failed since group is rebalancing`, and `CommitFailedException`, while 11 of 12 consumer pods sit nearly idle and 1 pod runs at 100% CPU.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Two architectural failures are reinforcing each other:
1. **Consumer Group Rebalance Storm (`max.poll.interval.ms` breach):** A consumer thread calls `poll()` and receives up to `max.poll.records` (default `500`). If downstream processing (e.g., slow DB writes or synchronous HTTP calls) takes longer than `max.poll.interval.ms` (default 5 minutes), the consumer fails to invoke the next `poll()`. The Kafka Group Coordinator assumes the consumer is dead, evicts it, and triggers a Stop-The-World eager rebalance across the entire group—causing every other consumer to revoke partitions, lose uncommitted offsets (`CommitFailedException`), and reprocess the same poison/slow batch infinitely.
2. **Partition Key Skew:** Producers are keying messages by a low-cardinality or hot key (e.g., `tenant_id` where one enterprise tenant generates 85% of traffic). Because Kafka guarantees ordering per key via `hash(key) % num_partitions`, all traffic for that hot key lands on a single partition, starving 11 consumers while overloading 1 consumer pod.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Run `kafka-consumer-groups.sh --describe` to inspect `CURRENT-OFFSET`, `LOG-END-OFFSET`, `LAG` per partition, and consumer `HOST`/`CLIENT-ID` assignments to confirm skew and rebalance churn.
- Step 2: Check broker and consumer logs for `max.poll.interval.ms` timeouts, `session.timeout.ms` heartbeats, or `CommitFailedException` indicating slow batch processing.
- Step 3: Immediately stop the rebalance loop by lowering `max.poll.records` (e.g., `500` → `50`–`100`) and/or raising `max.poll.interval.ms`, ensuring `poll()` runs well within the deadline.
- Step 4: Switch `partition.assignment.strategy` from `RangeAssignor`/`RoundRobinAssignor` to `CooperativeStickyAssignor` (incremental cooperative rebalancing) and configure `group.instance.id` (static membership) so brief pod restarts don't trigger full-group rebalances.
- Step 5: Remediate partition skew at the producer by salting hot partition keys (e.g., `tenant_id + "-" + (seq % N)`) or increasing partition count and decoupling heavy work into async worker pools or Dead Letter Queues (DLQ).

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect consumer group lag per partition and verify skewed lag or missing consumers
kafka-consumer-groups.sh --bootstrap-server kafka-broker:9092 \
  --group order-processor-cg --describe

# 2. Inspect topic partition count, leader distribution, and ISR health
kafka-topics.sh --bootstrap-server kafka-broker:9092 \
  --describe --topic orders.events

# 3. Check per-partition message size / offset distribution (log-end-offset skew across partitions)
kafka-run-class.sh kafka.tools.GetOffsetShell \
  --broker-list kafka-broker:9092 --topic orders.events --time -1
```

```properties
# consumer.properties — Breaking the rebalance storm & enabling incremental rebalancing
max.poll.records=50
max.poll.interval.ms=600000
session.timeout.ms=30000
heartbeat.interval.ms=3000
partition.assignment.strategy=org.apache.kafka.clients.consumer.CooperativeStickyAssignor
# Enable static group membership in Kubernetes StatefulSets to prevent restart rebalances
group.instance.id=${POD_NAME}
```

```bash
# 4. If lag is blocked by corrupted/poison records, skip or reset offsets carefully (only when approved)
kafka-consumer-groups.sh --bootstrap-server kafka-broker:9092 \
  --group order-processor-cg --topic orders.events:3 \
  --reset-offsets --shift-by 1 --execute
```

### 🔍 Command & Flag Breakdown
- `kafka-consumer-groups.sh ... --describe`: Reports `CURRENT-OFFSET`, `LOG-END-OFFSET`, `LAG`, and assigned `HOST`/`CLIENT-ID` per partition for the specified `--group`.
- `kafka-topics.sh ... --describe --topic orders.events`: Displays partition count, replication factor, partition leaders, and in-sync replicas (`ISR`) to rule out under-replicated partitions.
- `kafka.tools.GetOffsetShell ... --time -1`: Fetches the latest (`-1`) log-end offset of every partition to quantify message distribution skew across partitions.
- `max.poll.records=50` / `max.poll.interval.ms=600000`: Shrinks batch size and widens the processing deadline so `poll()` completes before the coordinator evicts the consumer.
- `CooperativeStickyAssignor` / `group.instance.id`: Enables incremental rebalancing (only moving reassigned partitions) and static membership across pod restarts.
- `--reset-offsets --shift-by 1 --execute`: Advances the committed offset on partition `3` by 1 record (`--execute` applies the change rather than dry-run) to bypass a confirmed poison pill.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A Kafka rebalance storm paired with single-partition lag means we are hitting both `max.poll.interval.ms` timeouts and hot-key partition skew. When a single batch takes longer than `max.poll.interval.ms` to process, the coordinator evicts the consumer, triggering a stop-the-world rebalance where uncommitted offsets fail with `CommitFailedException` and messages get reprocessed endlessly. I diagnose this with `kafka-consumer-groups.sh --describe` to check per-partition lag and `GetOffsetShell` to prove partition skew. To stop the bleeding, I reduce `max.poll.records` so batches finish well inside `max.poll.interval.ms`, switch to `CooperativeStickyAssignor` with static membership (`group.instance.id`), and fix the root skew by salting the hot producer key or moving slow external calls to a bounded async worker pool with a DLQ."

---

## 📌 Scenario 5: RabbitMQ Unacked Message Pile-Up & Erlang Memory High Watermark Alarm Blocking All Producers

### 🚨 The Production Scenario
All microservices publishing events to a RabbitMQ cluster suddenly hang on `basic.publish`. Producer threads block indefinitely, and the RabbitMQ Management UI displays a red banner: `Memory alarm set on node rabbit@rmq-01` alongside 2.4 million `Unacked` messages in a single critical queue.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
RabbitMQ protects the Erlang VM from OOM crashes using flow-control alarms (`vm_memory_high_watermark`, defaulting to `0.4` or 40% of host RAM) and disk free space limits (`disk_free_limit`):
1. **Unbounded Prefetch (`basic.qos` = 0):** A consumer subscribed without a `prefetch_count` (default unlimited `0`). RabbitMQ eagerly pushed millions of messages over the TCP socket into the consumer's local memory buffer as `Unacked`. Because the consumer crashed, stalled on DB locks, or processed slowly without calling `basic.ack`, RabbitMQ had to keep tracking every `Unacked` delivery state in Erlang RAM.
2. **Memory Alarm Triggering Credit-Based Flow Control:** Once Erlang memory crossed `vm_memory_high_watermark` (and paging to disk couldn't keep up), RabbitMQ tripped the global memory alarm, revoking AMQP credit across all channels and **blocking every publisher cluster-wide** until memory drops below the watermark.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check cluster-wide alarms and node memory breakdown using `rabbitmq-diagnostics status` and `rabbitmq-diagnostics memory_breakdown`.
- Step 2: List queues ordered by `messages_unacknowledged` and `memory` using `rabbitmqctl list_queues` to identify the consumer/queue causing the memory bloat.
- Step 3: Check active consumers and their `prefetch_count` via `rabbitmqctl list_consumers`.
- Step 4: Relieve immediate producer blockage by restarting/killing the stalled consumer holding millions of `Unacked` deliveries (so RabbitMQ re-queues them to disk/lazy queue) or converting the queue policy to `queue-mode=lazy` / `Quorum Queue` and raising RAM/watermark temporarily only if safe.
- Step 5: Enforce bounded `basic.qos` (`prefetch_count` e.g., `10`–`50`) on all consumers, configure `consumer_timeout` (to auto-close stalled consumers), and migrate high-volume queues to Quorum Queues or Lazy Mode.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Check active RabbitMQ memory/disk alarms and Erlang VM memory breakdown
sudo rabbitmq-diagnostics status | grep -A 10 "Alarms"
sudo rabbitmq-diagnostics memory_breakdown

# 2. Identify top queues by unacked messages and RAM usage
sudo rabbitmqctl list_queues name messages_ready messages_unacknowledged memory state --formatter=table

# 3. Inspect active consumers and verify missing/unlimited prefetch_count (0 = unlimited)
sudo rabbitmqctl list_consumers queue_name channel_pid consumer_tag ack_required prefetch_count

# 4. Close the offending stalled consumer connection to release Unacked messages back to queue
sudo rabbitmqctl list_connections pid peer_host user state recv_oct send_oct
sudo rabbitmqctl close_connection "<rabbit@rmq-01.1.2345.0>" "Releasing unacked backlog"

# 5. Apply a policy enabling lazy queue mode (stores messages on disk rather than RAM)
sudo rabbitmqctl set_policy lazy-backlog "^orders\." '{"queue-mode":"lazy"}' --apply-to queues
```

```ini
# /etc/rabbitmq/rabbitmq.conf — Cluster guardrails against future memory lockups
vm_memory_high_watermark.relative = 0.6
vm_memory_high_watermark_paging_ratio = 0.5
disk_free_limit.absolute = 5GB
# Automatically close channels where consumers hold unacked messages > 30 mins
consumer_timeout = 1800000
```

### 🔍 Command & Flag Breakdown
- `rabbitmq-diagnostics status` / `memory_breakdown`: Displays active node alarms (`memory`, `disk`) and itemizes Erlang VM memory across queues, binaries, and connections.
- `rabbitmqctl list_queues name messages_ready messages_unacknowledged memory state --formatter=table`: Surfaces queues accumulating `Unacked` deliveries and RAM footprint in a readable table.
- `rabbitmqctl list_consumers ... prefetch_count`: Shows each consumer's channel PID, `ack_required` flag, and `prefetch_count` (`0` exposes unbounded prefetch).
- `rabbitmqctl list_connections` / `close_connection "<pid>" "<reason>"`: Identifies the stalled consumer connection PID and forcefully closes it so unacked messages re-enter the queue.
- `rabbitmqctl set_policy lazy-backlog "^orders\." '{"queue-mode":"lazy"}' --apply-to queues`: Forces matching queues to page messages directly to disk instead of holding payloads in Erlang RAM.
- `vm_memory_high_watermark` / `consumer_timeout`: Tunes memory flow-control thresholds and auto-closes channels holding unacked deliveries longer than 30 minutes (`1800000` ms).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When RabbitMQ blocks all producers globally, it has almost always tripped `vm_memory_high_watermark` or `disk_free_limit` flow control. A massive `Unacked` pile-up usually points to a consumer subscribing with unlimited prefetch (`basic.qos` = 0) that stalled or leaked acks, forcing RabbitMQ to track millions of unacknowledged messages in Erlang RAM. I triage with `rabbitmq-diagnostics memory_breakdown`, `list_queues` sorted by `messages_unacknowledged`, and `list_consumers` to spot `prefetch_count = 0`. To restore producers quickly, I close the stalled consumer connection with `rabbitmqctl close_connection` so messages return to the queue and page to disk, apply a `lazy` queue policy or Quorum Queue if needed, and enforce a bounded `prefetch_count` and `consumer_timeout` across all services."

---

## 📌 Scenario 6: Helm Chart Upgrade Deadlock (`another operation (install/upgrade/rollback) is in progress`) & Stuck Release Secrets

### 🚨 The Production Scenario
A CI/CD deployment pipeline fails during `helm upgrade --install payments-api` with `Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress`. Subsequent retries and `helm rollback` commands fail immediately with the exact same error, leaving production unable to deploy hotfixes.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Helm v3 stores release state and version history inside Kubernetes `Secret` (or `ConfigMap`) objects in the target namespace (`sh.helm.release.v1.<release>.v<revision>`), labeled with `status=pending-upgrade`, `status=pending-install`, `status=deployed`, etc.
When a `helm upgrade` runner (GitHub Actions, Jenkins, or a developer laptop) is killed mid-flight (`SIGKILL`, CI job timeout, OOM, or lost network connection to the kube-apiserver) *before* Helm updates the release Secret from `pending-upgrade` to `deployed` or `failed`, the release lock remains permanently stuck in `pending-upgrade`. Every subsequent `helm upgrade` or `helm rollback` inspects the latest revision Secret, sees a `pending-*` status, and aborts to prevent concurrent state corruption.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check the release history using `helm history <release> -n <namespace>` to identify which revision is stuck in `pending-upgrade`, `pending-install`, or `pending-rollback`.
- Step 2: Verify no active CI/CD pipeline or Helm client is genuinely running an upgrade right now to avoid split-brain mutations.
- Step 3: Inspect the Kubernetes release Secret (`sh.helm.release.v1.<release>.v<N>`) and check whether the underlying Pods/Deployments are healthy or partially broken.
- Step 4: If the stuck revision was incomplete, either patch the stuck Secret's `status` label from `pending-upgrade` to `failed` (or delete only the orphaned `pending-*` revision Secret if the previous revision is `deployed`), or run `helm rollback <release> <last-good-rev>` once unlocked.
- Step 5: Harden CI/CD pipelines by adding `--atomic` (auto-rollback on failure), `--cleanup-on-fail`, and `--timeout 5m` so interrupted deployments cannot wedge release state.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect Helm release revision history to find the stuck pending-* revision
helm history payments-api -n prod

# 2. List underlying Kubernetes Helm release Secrets and their status labels
kubectl get secrets -n prod -l owner=helm,name=payments-api --show-labels

# 3. Verify no active Helm/CI process is currently mutating workloads
kubectl get events -n prod --sort-by='.lastTimestamp' | tail -n 20

# 4. Option A (Safest): Patch the stuck pending revision label to "failed" so Helm unlocks
kubectl patch secret sh.helm.release.v1.payments-api.v42 -n prod \
  --type=merge -p '{"metadata":{"labels":{"status":"failed"}}}'

# 5. Option B: Delete only the incomplete pending revision secret (if v41 is still deployed)
# kubectl delete secret sh.helm.release.v1.payments-api.v42 -n prod

# 6. Roll back cleanly to last known good revision or re-run upgrade with --atomic
helm rollback payments-api 41 -n prod --wait --timeout 5m

# 7. Hardened CI/CD deploy command to prevent future stuck locks
helm upgrade --install payments-api ./charts/payments-api \
  --namespace prod \
  --atomic \
  --cleanup-on-fail \
  --timeout 5m
```

### 🔍 Command & Flag Breakdown
- `helm history payments-api -n prod`: Lists release revisions and statuses (`deployed`, `failed`, `pending-upgrade`) in the `prod` namespace (`-n`).
- `kubectl get secrets -n prod -l owner=helm,name=payments-api --show-labels`: Filters Kubernetes Secrets by Helm's label selectors (`-l`) and exposes the `status=...` label locking the release.
- `kubectl get events -n prod --sort-by='.lastTimestamp'`: Confirms whether any pods or controllers are actively mutating before unlocking release state.
- `kubectl patch secret ... --type=merge -p '{"metadata":{"labels":{"status":"failed"}}}'`: Performs a JSON merge patch on the stuck revision Secret to transition its lock label from `pending-upgrade` to `failed`.
- `helm rollback payments-api 41 -n prod --wait --timeout 5m`: Restores revision `41` and blocks (`--wait`) up to 5 minutes until pods become ready.
- `--atomic` / `--cleanup-on-fail`: Automatically rolls back failed upgrades (`--atomic`) and deletes newly created orphaned resources (`--cleanup-on-fail`) so locks cannot stay wedged.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Helm v3 tracks release state in Kubernetes Secrets named `sh.helm.release.v1.<release>.v<rev>` with a `status` label. If a CI runner times out or gets killed mid-deploy, that Secret stays stranded in `pending-upgrade` or `pending-install`, blocking all future upgrades and rollbacks. After confirming no live CI job is actively running, I check `helm history` and inspect the release Secrets in the namespace. I unlock the release either by patching the stuck Secret's `status` label to `failed` or deleting the orphaned pending Secret if the prior revision is intact, then execute `helm rollback` to the last `deployed` revision. Going forward, I add `--atomic`, `--cleanup-on-fail`, and explicit `--timeout` flags in CI/CD."
