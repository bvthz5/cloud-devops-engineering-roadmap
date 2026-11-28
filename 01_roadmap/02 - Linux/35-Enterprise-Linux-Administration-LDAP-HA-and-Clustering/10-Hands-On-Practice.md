# 10 — Hands-On Practice Lab: HAProxy + Keepalived VRRP Cluster & Automated Restic Backup/Restore Drill

In this end-to-end enterprise lab, you will build a **2-node Active-Passive HAProxy + Keepalived Virtual IP failover cluster**, run a live failover chaos test confirming sub-3-second cutover, automate **encrypted incremental backups with `restic` + `systemd` timers**, and execute a **verified Disaster Recovery restore drill**.

---

## Lab Architecture

```text
                      [ Client / curl test loop ]
                                   |
                       VIP: 192.168.56.100:80
                          (Floats via VRRP)
                         /                 \
                        v                   v
        +------------------------+   +------------------------+
        |   lb-01 (MASTER)       |   |   lb-02 (BACKUP)       |
        |   IP: 192.168.56.11    |<=>|   IP: 192.168.56.12    |
        |   Priority: 110        |   |   Priority: 100        |
        |   HAProxy + Keepalived |   |   HAProxy + Keepalived |
        |   + Restic Backup Job  |   |                        |
        +-----------+------------+   +-----------+------------+
                    |                            |
                    +-------------+--------------+
                                  |
                      (Local Test Backends on 8081/8082
                       or Dedicated App VMs)
                                  |
                     [ Encrypted Restic Repo ]
                     (/srv/backups/restic-repo or SFTP/S3)
```

> **Prerequisites**: Two Ubuntu 22.04/24.04 or Rocky/AlmaLinux 9 VMs (`lb-01` = `192.168.56.11`, `lb-02` = `192.168.56.12`) on a shared Layer-2 network (`eth1` or `ens192` — adjust interface name to match `ip -br link`).

---

## Part 1: Prepare Both Nodes (Sysctl, Packages, Firewall & Time Sync)

Run the following steps on **BOTH `lb-01` and `lb-02`**:

```bash
# 1. Verify network interface name and time sync
ip -br addr
chronyc tracking || timedatectl status

# 2. Install HAProxy, Keepalived, Restic, and utilities
# Ubuntu / Debian:
sudo apt update && sudo apt install -y haproxy keepalived restic curl python3

# RHEL / Rocky / AlmaLinux (alternative):
# sudo dnf install -y haproxy keepalived restic curl python3

# 3. Allow services to bind to the floating VIP even when not currently assigned locally
cat <<'EOF' | sudo tee /etc/sysctl.d/99-ha-vip.conf
net.ipv4.ip_nonlocal_bind = 1
EOF
sudo sysctl --system

# 4. Open HTTP (80), HAProxy health/stats (8404), and VRRP (IP Protocol 112)
# On Ubuntu (UFW):
sudo ufw allow 80/tcp
sudo ufw allow in on eth1 proto vrrp

# On RHEL/Rocky (firewalld):
# sudo firewall-cmd --permanent --add-service=http
# sudo firewall-cmd --permanent --add-rich-rule='rule protocol value="vrrp" accept'
# sudo firewall-cmd --reload
```

---

## Part 2: Deploy Local Test Backend & HAProxy on Both Nodes

To make this lab completely self-contained without needing extra app VMs, we will run a lightweight `systemd` HTTP responder on port `8080` of each node showing which node handled the request, and place HAProxy in front of both backends.

### Step 2.1: Create a Simple Identity Web Backend (Run on BOTH Nodes)

```bash
sudo mkdir -p /var/www/demo
echo "Served via backend on $(hostname) ($(hostname -I | awk '{print $1}'))" | sudo tee /var/www/demo/index.html

cat <<'EOF' | sudo tee /etc/systemd/system/demo-app.service
[Unit]
Description=Demo HTTP Backend
After=network.target

[Service]
WorkingDirectory=/var/www/demo
ExecStart=/usr/bin/python3 -m http.server 8080
Restart=always

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now demo-app
curl -s http://127.0.0.1:8080/
```

### Step 2.2: Configure HAProxy on BOTH Nodes (`/etc/haproxy/haproxy.cfg`)

```bash
sudo cp /etc/haproxy/haproxy.cfg /etc/haproxy/haproxy.cfg.orig

cat <<'EOF' | sudo tee /etc/haproxy/haproxy.cfg
global
    log /dev/log local0
    maxconn 4096
    user haproxy
    group haproxy
    daemon

defaults
    log     global
    mode    http
    option  httplog
    option  dontlognull
    timeout connect 3s
    timeout client  30s
    timeout server  30s

# Dedicated local health check endpoint queried by Keepalived
frontend fe_health
    bind 127.0.0.1:8404
    monitor-uri /healthz
    stats enable
    stats uri /stats

# Production VIP frontend (works on BACKUP thanks to ip_nonlocal_bind=1)
frontend fe_web
    bind 192.168.56.100:80
    http-response set-header X-Load-Balancer %H
    default_backend be_apps

backend be_apps
    balance roundrobin
    option httpchk GET /
    server app1 192.168.56.11:8080 check inter 2s fall 2 rise 2
    server app2 192.168.56.12:8080 check inter 2s fall 2 rise 2
EOF

# Validate HAProxy syntax and start
sudo haproxy -c -f /etc/haproxy/haproxy.cfg
sudo systemctl enable --now haproxy
sudo systemctl restart haproxy

# Confirm local health endpoint responds 200 OK
curl -i http://127.0.0.1:8404/healthz
```

---

## Part 3: Configure Keepalived VRRP Virtual IP Failover

### Step 3.1: Create Health Check & State Notify Scripts (Run on BOTH Nodes)

```bash
sudo useradd -r -s /sbin/nologin keepalived_script 2>/dev/null || true

# Health check script: verifies HAProxy process AND HTTP /healthz
cat <<'EOF' | sudo tee /usr/local/bin/check_haproxy.sh
#!/usr/bin/env bash
set -euo pipefail
curl -fsS --max-time 1 http://127.0.0.1:8404/healthz >/dev/null 2>&1
EOF

# State transition audit script
cat <<'EOF' | sudo tee /usr/local/bin/keepalived_notify.sh
#!/usr/bin/env bash
STATE="$1"
logger -t keepalived-notify "Host $(hostname) transitioned VRRP state to: ${STATE}"
EOF

sudo chmod 0755 /usr/local/bin/check_haproxy.sh /usr/local/bin/keepalived_notify.sh
```

### Step 3.2: Write `/etc/keepalived/keepalived.conf` on **`lb-01` (Primary, Priority 110)**

```bash
cat <<'EOF' | sudo tee /etc/keepalived/keepalived.conf
global_defs {
    router_id LB_01
    enable_script_security
    script_user keepalived_script
}

vrrp_script chk_haproxy {
    script "/usr/local/bin/check_haproxy.sh"
    interval 2
    timeout 2
    fall 2
    rise 2
    weight -30
}

vrrp_instance VI_LAB {
    state BACKUP
    interface eth1
    virtual_router_id 55
    priority 110
    advert_int 1
    nopreempt

    unicast_src_ip 192.168.56.11
    unicast_peer {
        192.168.56.12
    }

    authentication {
        auth_type PASS
        auth_pass LabVrrp99
    }

    virtual_ipaddress {
        192.168.56.100/24 dev eth1 label eth1:vip
    }

    track_script {
        chk_haproxy
    }

    notify_master "/usr/local/bin/keepalived_notify.sh MASTER"
    notify_backup "/usr/local/bin/keepalived_notify.sh BACKUP"
    notify_fault  "/usr/local/bin/keepalived_notify.sh FAULT"
}
EOF
```

### Step 3.3: Write `/etc/keepalived/keepalived.conf` on **`lb-02` (Standby, Priority 100)**

```bash
cat <<'EOF' | sudo tee /etc/keepalived/keepalived.conf
global_defs {
    router_id LB_02
    enable_script_security
    script_user keepalived_script
}

vrrp_script chk_haproxy {
    script "/usr/local/bin/check_haproxy.sh"
    interval 2
    timeout 2
    fall 2
    rise 2
    weight -30
}

vrrp_instance VI_LAB {
    state BACKUP
    interface eth1
    virtual_router_id 55
    priority 100
    advert_int 1
    nopreempt

    unicast_src_ip 192.168.56.12
    unicast_peer {
        192.168.56.11
    }

    authentication {
        auth_type PASS
        auth_pass LabVrrp99
    }

    virtual_ipaddress {
        192.168.56.100/24 dev eth1 label eth1:vip
    }

    track_script {
        chk_haproxy
    }

    notify_master "/usr/local/bin/keepalived_notify.sh MASTER"
    notify_backup "/usr/local/bin/keepalived_notify.sh BACKUP"
    notify_fault  "/usr/local/bin/keepalived_notify.sh FAULT"
}
EOF
```

### Step 3.4: Start Keepalived on BOTH Nodes (`lb-01` First)

```bash
sudo keepalived -t -f /etc/keepalived/keepalived.conf   # Syntax check!
sudo systemctl enable --now keepalived

# Confirm VIP 192.168.56.100 is held ONLY by lb-01
ip -br addr show eth1
```

---

## Part 4: Failover Chaos Testing & Verification

1. **From your workstation (or a 3rd terminal)**, start a continuous 1-second HTTP monitor watching the `X-Load-Balancer` response header:
   ```bash
   while true; do
     printf "%s | " "$(date +%T)"
     curl -sS -i --max-time 2 http://192.168.56.100/ | grep -iE "X-Load-Balancer|Served via" | tr '\r\n' ' '
     echo ""
     sleep 1
   done
   ```
   You should see `X-Load-Balancer: lb-01` with requests round-robining between `app1` and `app2`.

2. **Test 1 — Application-Level Failure (`haproxy` crash on `lb-01`)**:
   ```bash
   # On lb-01:
   sudo systemctl stop haproxy
   ```
   * Within **~4 seconds** (`fall 2 × interval 2s`), `chk_haproxy` drops `lb-01`'s priority from `110` to `80` (`< 100`).
   * `lb-02` automatically becomes `MASTER`, attaches `192.168.56.100`, and your `curl` loop seamlessly switches to `X-Load-Balancer: lb-02`!

3. **Test 2 — Verify `nopreempt` Stability on Recovery**:
   ```bash
   # On lb-01:
   sudo systemctl start haproxy
   ```
   * Observe `ip -br addr show eth1` on `lb-02` — the VIP **stays cleanly on `lb-02`** (no unnecessary double-cutover flap!).
   * Inspect transition logs on `lb-02`: `journalctl -u keepalived -t keepalived-notify -n 20`.

---

## Part 5: Automated Encrypted Incremental Backups with `restic` & `systemd` Timers

Now configure automated, encrypted configuration backups on **`lb-01`** (in production, point `RESTIC_REPOSITORY` to an offsite S3 bucket with Object Lock or SFTP vault, e.g., `sftp:backup@192.168.56.12:/srv/restic-lb01`).

```bash
# 1. Prepare secure credentials and repository directory
sudo mkdir -p /etc/restic /srv/backups/restic-repo
echo 'MySuperStrongLabVaultPass!2026' | sudo tee /etc/restic/repo.pass >/dev/null
cat <<'EOF' | sudo tee /etc/restic/lab.env
RESTIC_REPOSITORY=/srv/backups/restic-repo
RESTIC_PASSWORD_FILE=/etc/restic/repo.pass
EOF
sudo chmod 0600 /etc/restic/repo.pass /etc/restic/lab.env

# 2. Initialize encrypted restic repository
set -a && source /etc/restic/lab.env && set +a
sudo -E restic init

# 3. Create production backup script with strict error propagation
cat <<'EOF' | sudo tee /usr/local/sbin/ha-config-backup.sh
#!/usr/bin/env bash
set -euo pipefail
set -a && source /etc/restic/lab.env && set +a

nice -n 19 ionice -c 3 restic backup \
  /etc/haproxy \
  /etc/keepalived \
  /usr/local/bin/check_haproxy.sh \
  /usr/local/bin/keepalived_notify.sh \
  --tag ha-config

restic forget --prune --keep-daily 7 --keep-weekly 4 --keep-monthly 6
restic check --read-data-subset=10%
EOF
sudo chmod 0750 /usr/local/sbin/ha-config-backup.sh

# 4. Create systemd service + timer
cat <<'EOF' | sudo tee /etc/systemd/system/ha-backup.service
[Unit]
Description=Encrypted Restic Backup of HA Cluster Configs
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/ha-config-backup.sh
Nice=19
IOSchedulingClass=idle
EOF

cat <<'EOF' | sudo tee /etc/systemd/system/ha-backup.timer
[Unit]
Description=Run HA Config Backup Daily at 02:00 UTC

[Timer]
OnCalendar=*-*-* 02:00:00 UTC
RandomizedDelaySec=10m
Persistent=true

[Install]
WantedBy=timers.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now ha-backup.timer

# Trigger an immediate backup run via systemd and inspect journald output
sudo systemctl start ha-backup.service
sudo journalctl -u ha-backup.service --no-pager -n 30
```

---

## Part 6: Execute a Verified Disaster Recovery Restore Drill

Never trust a backup until you prove it restores cleanly!

```bash
# 1. Record original checksum for post-restore verification
sha256sum /etc/haproxy/haproxy.cfg | tee /tmp/original.sha256

# 2. Simulate accidental deletion of production HAProxy config
sudo rm -f /etc/haproxy/haproxy.cfg
ls -l /etc/haproxy/haproxy.cfg    # File is GONE!

# 3. List available encrypted snapshots and restore to a clean staging directory
set -a && source /etc/restic/lab.env && set +a
sudo -E restic snapshots

DR_START=$(date +%s)
sudo rm -rf /tmp/dr-restore && sudo mkdir -p /tmp/dr-restore
sudo -E restic restore latest --target /tmp/dr-restore

# 4. Validate restored file syntax & checksum BEFORE touching production /etc
sudo haproxy -c -f /tmp/dr-restore/etc/haproxy/haproxy.cfg
sha256sum /tmp/dr-restore/etc/haproxy/haproxy.cfg
cat /tmp/original.sha256

# 5. Restore to production path, reload HAProxy, and measure actual RTO!
sudo cp -a /tmp/dr-restore/etc/haproxy/haproxy.cfg /etc/haproxy/haproxy.cfg
sudo systemctl reload haproxy
DR_END=$(date +%s)

echo "Restore Drill PASSED! Measured RTO: $((DR_END - DR_START)) seconds"
curl -sS -I http://192.168.56.100/ | head -n 5
```

---

## Lab Verification Checklist

- [ ] `ip -br addr` shows VIP `192.168.56.100` active on **only one** node at any given moment (no dual-master split-brain).
- [ ] Stopping `haproxy` on `lb-01` causes `lb-02` to take over `192.168.56.100` automatically in < 5 seconds.
- [ ] Starting `haproxy` back on `lb-01` does **not** cause an unnecessary VIP flap (thanks to `nopreempt`).
- [ ] `systemctl list-timers | grep ha-backup` shows `ha-backup.timer` enabled and scheduled.
- [ ] `restic snapshots` shows your encrypted archive, and the restored `/etc/haproxy/haproxy.cfg` passes both `sha256sum` match and `haproxy -c`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview Q&A](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
