# 05 — Enterprise Backup Strategies, Replication, and Disaster Recovery

**RAID is not a backup. Synchronous replication is not a backup.** If an engineer runs `DROP TABLE users;` or ransomware encrypts `/var/lib/postgresql`, RAID and real-time replication faithfully copy that destruction to every mirror and standby within milliseconds. True business continuity combines **High Availability (replication)** with **immutable, point-in-time backups** and **tested Disaster Recovery (DR) drills**.

---

## 1. Backup Types Compared: Full vs Incremental vs Differential

| Strategy | What Is Copied | Backup Speed | Storage Footprint | Restore Process & Speed |
| :--- | :--- | :--- | :--- | :--- |
| **Full Backup** | Entire dataset every run | Slowest | Highest | **Fastest** — restore single latest archive |
| **Incremental Backup** | Only data changed since the **last backup (any type)** | **Fastest** | Lowest | **Slowest & Fragile** — must replay Full + Inc1 + Inc2 + ... + IncN (1 corrupt link breaks the chain) |
| **Differential Backup** | All data changed since the **last Full backup** | Moderate (grows daily) | Moderate | **Fast** — restore last Full + latest Differential (2 pieces max) |
| **Deduplicated Content-Defined Chunking** (`borg` / `restic`) | Only unique changed chunks across all snapshots | **Very Fast** (after first run) | **Lowest** (dedup + compression) | **Fast & Independent** — every snapshot behaves like a self-contained full backup |

---

## 2. The Modern 3-2-1-1-0 Backup Rule

The classic 3-2-1 rule was upgraded to **3-2-1-1-0** to defeat modern ransomware and silent backup rot:

```text
  [ 3 ] Three total copies of your data (1 Primary Production + 2 Backups)
    |
  [ 2 ] Stored on at least TWO different storage media/platforms (e.g., Local NAS + Object Storage)
    |
  [ 1 ] At least ONE copy stored OFFSITE (separate cloud region, AWS account, or remote datacenter)
    |
  [ 1 ] At least ONE copy OFFLINE, AIR-GAPPED, or IMMUTABLE (S3 Object Lock WORM / append-only repo)
    |
  [ 0 ] ZERO errors verified through automated, scheduled RESTORE TESTS
```

> **Why Separate Credentials / Immutable Storage Matters**: If an attacker compromises root on your Linux server or steals your AWS production admin role, they will immediately delete your backups before deploying ransomware. Protect offsite buckets using **S3 Object Lock (Compliance Mode)**, **separate isolated backup AWS/GCP accounts**, or **Borg append-only SSH keys** (`command="borg serve --append-only --restrict-to-path /repos/prod"`).

---

## 3. RPO vs RTO Mathematics and Enterprise Tiers

Every backup and DR design starts from two business-driven metrics agreed upon with stakeholders:

```text
Last Successful Backup          DISASTER STRIKES              Service Fully Restored
          |                            |                                 |
          |<---------- RPO ----------->|<------------- RTO ------------->|
          |  (Max Tolerable Data Loss) |   (Max Tolerable Downtime)      |
          +----------------------------+---------------------------------+
                         Timeline (Time Flows Left -> Right)
```

* **RPO (Recovery Point Objective)**: Maximum age of files/transactions the business can afford to lose (measured backwards from the disaster). Dictates **backup frequency or replication mode**.
* **RTO (Recovery Time Objective)**: Maximum elapsed time from incident declaration until systems are restored and serving users. Dictates **restore automation, bandwidth, and warm/hot standby infrastructure**.

### Enterprise DR Tiering Matrix

| DR Tier | Target RPO | Target RTO | Architecture Pattern | Example Workloads |
| :--- | :--- | :--- | :--- | :--- |
| **Tier 0 (Mission Critical)** | `0` (Zero data loss) | `< 5 min` | Multi-Region Active-Active or Synchronous Replication + Auto Failover | Payment processing, core identity/auth |
| **Tier 1 (Business Critical)** | `< 15 min` | `< 1 hour` | Warm Standby DR region + continuous WAL archiving (`pgBackRest`) | Primary SaaS API, customer ERP |
| **Tier 2 (Operational)** | `< 4 hours` | `< 4 hours` | Pilot Light infrastructure (Terraform IaC) + frequent `restic`/`borg` snapshots | Internal analytics, CRM, CI/CD |
| **Tier 3 (Standard / Archive)** | `24 hours` | `24–72 hours` | Nightly encrypted backups to cold offsite Object Storage (S3 Glacier) | Dev/staging, compliance logs, archival docs |

---

## 4. Backup Automation: `restic`, `borgbackup`, `rsync`, and `systemd` Timers

Modern Linux backups favor **`restic`** (native S3/GCS/Azure/SFTP support, Go single binary, AES-256 + Poly1305 encryption) and **`borgbackup`** (ultra-fast SSH/local deduplication with `zstd` compression and `append-only` ransomware protection).

### Option A: Encrypted Offsite Backups with `restic` (S3-Compatible Backend)

```bash
# 1. Create a locked-down environment file (/etc/restic/prod.env, chmod 0600)
cat <<'EOF' | sudo tee /etc/restic/prod.env
AWS_ACCESS_KEY_ID=AKIAEXAMPLEBACKUPONLY
AWS_SECRET_ACCESS_KEY=SuperSecretBackupKey
RESTIC_REPOSITORY=s3:https://s3.us-west-2.amazonaws.com/corp-dr-backups-immutable/prod-app-01
RESTIC_PASSWORD_FILE=/etc/restic/repo.pass
EOF
sudo chmod 0600 /etc/restic/prod.env /etc/restic/repo.pass

# 2. Initialize the encrypted repository (once)
set -a && source /etc/restic/prod.env && set +a
restic init

# 3. Production backup script (/usr/local/sbin/run-restic-backup.sh)
cat <<'EOF' | sudo tee /usr/local/sbin/run-restic-backup.sh
#!/usr/bin/env bash
set -euo pipefail

source /etc/restic/prod.env
export AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY RESTIC_REPOSITORY RESTIC_PASSWORD_FILE

# Create consistent DB dump before file backup
sudo -u postgres pg_dumpall --clean | gzip > /var/backups/postgres/all_dbs.sql.gz

# Run deduplicated, encrypted backup with low CPU/IO priority
nice -n 19 ionice -c 3 restic backup \
  /etc \
  /var/www \
  /var/backups/postgres \
  --exclude-caches \
  --exclude='*.tmp' \
  --tag scheduled-daily

# Enforce Grandfather-Father-Son (GFS) retention policy and reclaim space
restic forget --prune \
  --keep-daily 7 \
  --keep-weekly 4 \
  --keep-monthly 12 \
  --keep-yearly 3

# Verify metadata integrity + random 5% pack data read-back check
restic check --read-data-subset=5%
EOF
sudo chmod 0750 /usr/local/sbin/run-restic-backup.sh
```

### Option B: Fast Deduplicated SSH Backups with `borgbackup`

```bash
# Initialize encrypted repository over SSH (repokey-blake2)
export BORG_REPO="ssh://borg@backup-vault.internal:22/srv/repos/prod-web-01"
borg init --encryption=repokey-blake2

# Export the encryption key IMMEDIATELY and store in enterprise password vault / KMS!
borg key export "$BORG_REPO" /root/borg-prod-web-01.key

# Create compressed zstd archive with stats
borg create --stats --compression auto,zstd,6 \
  "$BORG_REPO::prod-{now:%Y-%m-%d_%H%M}" \
  /etc /srv/app /var/backups/db

# Prune old archives and compact repository segments
borg prune --list --keep-daily=7 --keep-weekly=4 --keep-monthly=6 "$BORG_REPO"
borg compact "$BORG_REPO"
```

### Option C: Incremental Hard-Link Snapshots with `rsync`

```bash
# --link-dest hard-links unchanged files to the previous snapshot (zero extra disk usage)
TODAY=$(date +%F)
LATEST="/mnt/backup/latest"

rsync -aHAX --numeric-ids --delete \
  --link-dest="$LATEST" \
  /srv/data/ "/mnt/backup/$TODAY/"

ln -snf "/mnt/backup/$TODAY" "$LATEST"
```

### Scheduling Safely with `systemd` Service + Timer (Better than `cron`)

`systemd` timers provide randomized jitter (preventing backup thundering herds across 500 VMs), automatic `journald` logging, memory/CPU caps, and missed-run catchup (`Persistent=true`).

```ini
# /etc/systemd/system/restic-backup.service
[Unit]
Description=Encrypted Offsite Restic Backup
After=network-online.target
Wants=network-online.target
OnFailure=notify-backup-failure@%n.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/run-restic-backup.sh
Nice=19
IOSchedulingClass=idle
MemoryMax=1G
```

```ini
# /etc/systemd/system/restic-backup.timer
[Unit]
Description=Daily Restic Backup Schedule

[Timer]
OnCalendar=*-*-* 02:00:00 UTC
RandomizedDelaySec=30m
Persistent=true

[Install]
WantedBy=timers.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now restic-backup.timer
systemctl list-timers --all | grep restic
```

---

## 5. Block, Filesystem, and Database Replication

| Layer | Technology | Replication Mode | Primary Use Case |
| :--- | :--- | :--- | :--- |
| **Block Device** | **DRBD** (Distributed Replicated Block Device) | Protocol A (Async), B (Mem-Sync), **C (Full Disk-Sync)** | Networked RAID-1 across two servers under Pacemaker (shared-nothing HA NFS/DB) |
| **Filesystem** | **ZFS `send \| recv`** / `rsync` / `lsyncd` | Snapshot-based async stream | Atomic, bit-rot-verified block-level filesystem replication to DR site |
| **Database** | **PostgreSQL Streaming Replication** (`WAL`) + **Patroni** | Async or `synchronous_commit = on` | Sub-second RPO database HA & read replicas |

### DRBD Protocol Modes (Block Replication)
* **Protocol C (Synchronous — HA Standard)**: Local write completes *only after* both local disk AND remote node disk confirm write. Zero data loss (`RPO = 0`), requires low-latency LAN (`< 2 ms`).
* **Protocol B (Semi-Synchronous)**: Completes once remote node receives write into RAM buffer.
* **Protocol A (Asynchronous — WAN DR)**: Completes as soon as written locally and placed in TCP send buffer. High throughput over WAN, non-zero RPO.

### PostgreSQL Physical Streaming Replication (Quick Architecture)

```text
[ Primary DB ] --(Write-Ahead Log / WAL Stream over TCP 5432)--> [ Hot Standby DB ]
      |                                                                 ^
      +---(archive_command / pgBackRest)---> [ S3 WAL Archive ] --------+ (PITR Recovery)
```

```bash
# Primary postgresql.conf essentials
wal_level = replica
max_wal_senders = 10
wal_keep_size = 2048MB
archive_mode = on
archive_command = 'pgbackrest --stanza=prod archive-push %p'
# For RPO=0 synchronous standby:
# synchronous_standby_names = 'FIRST 1 (standby01)'

# Bootstrap Hot Standby from Primary using pg_basebackup
sudo -u postgres pg_basebackup \
  -h 10.10.40.11 -U replicator -D /var/lib/postgresql/16/main \
  -Fp -Xs -P -R

# Verify streaming replication lag on Primary
sudo -u postgres psql -c \
  "SELECT client_addr, state, sync_state, pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS lag_bytes FROM pg_stat_replication;"
```

---

## 6. Disaster Recovery Planning & Scheduled Restore Verification Drills

> **Axiom of Operations**: *An untested backup is Schrodinger's backup—you don't know if it exists until you try to restore it during an outage.*

### Components of an Enterprise DR Plan
1. **System Dependency Map & Recovery Priority Order**: You cannot restore an app before its DNS, identity provider (AD/LDAP), secrets vault, and database are online.
2. **Offline Out-of-Band Access**: Store DR runbooks, encryption recovery keys (split via Shamir's Secret Sharing or hardware HSM/vault escrow), and break-glass root credentials **outside** the primary infrastructure being recovered.
3. **Automated Weekly Check + Quarterly Live Restore Drills (GameDays)**:
   * Spin up an isolated sandbox VM/namespace.
   * Pull the latest offsite encrypted snapshot using *only* the DR runbook and escrow keys.
   * Start the restored database/application and run automated data integrity queries (row counts, checksums, synthetic login test).
   * Measure actual **Elapsed RTO** and **Actual RPO** against SLA targets; file remediation tickets for any gap.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Linux HA Clustering: Keepalived, Pacemaker, and Corosync](./04-Linux-HA-Clustering-Keepalived-Pacemaker-and-Corosync.md) | [Index](../../../README.md) | [06 - Operational Runbooks, SOPs, and Enterprise Change Management →](./06-Operational-Runbooks-SOPs-and-Enterprise-Change-Management.md) |
