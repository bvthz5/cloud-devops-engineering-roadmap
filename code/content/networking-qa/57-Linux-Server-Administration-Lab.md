# Chapter 57 — Linux Server Administration Lab

---

## ⚡ Chapter 57: Core Questions & Answers

### Q1. How do you provision and perform initial hardening on an Ubuntu production server?

**Difficulty:** Intermediate | **Answer:** Initial provisioning and hardening on an **Ubuntu LTS** server (`22.04` / `24.04`) establishes a minimal attack surface before exposing services: update all packages, set an accurate hostname and timezone (`UTC`), enable unattended security patches, harden kernel network parameters (`sysctl`), configure Fail2ban, and disable unused services.

- **Step 1 — System Update, Hostname & Time Sync:**
  ```bash
  # Update package index and apply all pending security patches
  sudo apt-get update && sudo apt-get -y upgrade && sudo apt-get -y dist-upgrade
  sudo apt-get -y autoremove --purge

  # Set deterministic FQDN hostname and UTC timezone (critical for log correlation)
  sudo hostnamectl set-hostname web-prod-01.example.internal
  sudo timedatectl set-timezone UTC
  sudo systemctl enable --now systemd-timesyncd
  ```

- **Step 2 — Enable Unattended Security Upgrades:**
  ```bash
  sudo apt-get install -y unattended-upgrades apt-listchanges
  sudo dpkg-reconfigure -plow unattended-upgrades
  ```
  Configure `/etc/apt/apt.conf.d/50unattended-upgrades` to auto-install security updates and clean unused kernels:
  ```text
  Unattended-Upgrade::Allowed-Origins {
      "${distro_id}:${distro_codename}-security";
  };
  Unattended-Upgrade::Remove-Unused-Kernel-Packages "true";
  Unattended-Upgrade::Automatic-Reboot "false";
  ```

- **Step 3 — Kernel Network Hardening (`/etc/sysctl.d/99-hardening.conf`):**
  ```ini
  # Disable IP source routing and ICMP redirects
  net.ipv4.conf.all.accept_source_route = 0
  net.ipv4.conf.all.accept_redirects = 0
  net.ipv4.conf.all.send_redirects = 0
  net.ipv6.conf.all.accept_redirects = 0

  # Enable SYN cookies against SYN flood attacks & reverse path filtering
  net.ipv4.tcp_syncookies = 1
  net.ipv4.conf.all.rp_filter = 1
  net.ipv4.conf.default.rp_filter = 1

  # Log martian packets (spoofed/impossible source IPs)
  net.ipv4.conf.all.log_martians = 1
  ```
  Apply immediately: `sudo sysctl --system`

- **Step 4 — Install Intrusion Prevention (`fail2ban`) & Audit Unused Listeners:**
  ```bash
  sudo apt-get install -y fail2ban
  sudo tee /etc/fail2ban/jail.local >/dev/null <<'EOF'
  [sshd]
  enabled  = true
  backend  = systemd
  maxretry = 5
  findtime = 10m
  bantime  = 1h
  EOF
  sudo systemctl enable --now fail2ban
  ```

- **Verification:**
  ```bash
  timedatectl status
  sudo unattended-upgrade --dry-run --debug
  sudo sysctl net.ipv4.tcp_syncookies net.ipv4.conf.all.rp_filter
  sudo fail2ban-client status sshd
  ss -tulpn   # Confirm only expected daemons are listening
  ```

---

### Q2. How do you configure non-root SSH users and harden SSH access?

**Difficulty:** Intermediate | **Answer:** Production servers must never allow direct `root` SSH logins or password-based authentication. Instead, create a dedicated administrative user with `sudo` privileges, authenticate exclusively using **Ed25519 SSH keys**, and lock down `sshd_config` using a drop-in file under `/etc/ssh/sshd_config.d/`.

- **Step 1 — Create Non-Root Admin User & Install Public Key:**
  ```bash
  # Create user and grant sudo access
  sudo adduser --disabled-password --gecos "Platform Admin" opsadmin
  sudo usermod -aG sudo opsadmin

  # Set up SSH directory with strict POSIX permissions (700 dir, 600 authorized_keys)
  sudo install -d -m 0700 -o opsadmin -g opsadmin /home/opsadmin/.ssh
  echo "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIExamplePublicKeyHere opsadmin@workstation" | \
    sudo tee /home/opsadmin/.ssh/authorized_keys >/dev/null
  sudo chmod 0600 /home/opsadmin/.ssh/authorized_keys
  sudo chown opsadmin:opsadmin /home/opsadmin/.ssh/authorized_keys
  ```

- **Step 2 — Configure SSH Daemon Hardening (`/etc/ssh/sshd_config.d/99-hardening.conf`):**
  ```text
  Port 2222
  PermitRootLogin no
  PasswordAuthentication no
  KbdInteractiveAuthentication no
  PubkeyAuthentication yes
  AuthenticationMethods publickey
  PermitEmptyPasswords no
  X11Forwarding no
  AllowAgentForwarding no
  AllowTcpForwarding no
  MaxAuthTries 3
  LoginGraceTime 30
  ClientAliveInterval 300
  ClientAliveCountMax 2
  AllowUsers opsadmin
  ```
  > **Rule of Thumb:** On Ubuntu 22.04+/24.04 with socket activation (`ssh.socket`), changing `Port` also requires updating the systemd socket override or switching to `ssh.service` directly; otherwise keep port `22` behind a security group/firewall allowlist.

- **Step 3 — Validate Syntax Before Reloading (Prevent Lockout):**
  ```bash
  sudo sshd -t
  sudo systemctl reload ssh
  ```

- **Verification (Keep Current Session Open While Testing!):**
  ```bash
  # From workstation in a NEW terminal
  ssh -i ~/.ssh/id_ed25519 -p 2222 opsadmin@<server-ip> "whoami && sudo -n true && echo OK"

  # Inspect effective server configuration
  sudo sshd -T | grep -E "permitrootlogin|passwordauthentication|allowusers|maxauthtries"
  ```

---

### Q3. How do you configure host networking and a UFW/nftables firewall?

**Difficulty:** Intermediate | **Answer:** Production Linux hosts use **Netplan** (on Ubuntu) for deterministic static IP/DNS configuration and a **default-deny inbound firewall** via **UFW** (which manages `nftables` rules under the hood) or native **`nftables`** so only explicitly required ports (SSH from bastion/VPN, HTTP/HTTPS) are reachable.

- **Step 1 — Configure Static Networking via Netplan (`/etc/netplan/01-netcfg.yaml`):**
  ```yaml
  network:
    version: 2
    renderer: networkd
    ethernets:
      ens3:
        dhcp4: false
        addresses:
          - 10.20.1.15/24
        routes:
          - to: default
            via: 10.20.1.1
        nameservers:
          addresses: [1.1.1.1, 9.9.9.9]
  ```
  Apply safely with automatic rollback if connectivity drops:
  ```bash
  sudo chmod 600 /etc/netplan/01-netcfg.yaml
  sudo netplan try --timeout 30
  ```

- **Step 2 — Configure UFW Default-Deny Policy (Ubuntu Standard):**
  ```bash
  sudo ufw default deny incoming
  sudo ufw default allow outgoing

  # Restrict SSH strictly to corporate/bastion CIDR and rate-limit attempts
  sudo ufw allow from 10.20.0.0/24 to any port 2222 proto tcp comment "Admin SSH from Bastion"
  sudo ufw allow 80/tcp comment "HTTP ACME/Redirect"
  sudo ufw allow 443/tcp comment "HTTPS Public Web"

  sudo ufw logging low
  sudo ufw --force enable
  ```

- **Alternative — Native `nftables` Ruleset (`/etc/nftables.conf`) for Fine-Grained Control:**
  ```text
  #!/usr/sbin/nft -f
  flush ruleset

  table inet filter {
    chain input {
      type filter hook input priority 0; policy drop;
      iif "lo" accept
      ct state established,related accept
      ct state invalid drop
      ip protocol icmp icmp type echo-request limit rate 5/second accept
      ip saddr 10.20.0.0/24 tcp dport 2222 accept
      tcp dport { 80, 443 } accept
    }
    chain forward {
      type filter hook forward priority 0; policy drop;
    }
    chain output {
      type filter hook output priority 0; policy accept;
    }
  }
  ```

- **Verification:**
  ```bash
  ip -br addr && ip route show
  sudo ufw status verbose
  sudo nft list ruleset
  # External scan check from another host:
  nmap -Pn -p 22,80,443,2222 <server-ip>
  ```

---

### Q4. How do you deploy and configure NGINX as a hardened web/reverse-proxy server?

**Difficulty:** Intermediate | **Answer:** **NGINX** serves as a hardened TLS-terminating reverse proxy in front of internal application servers (`127.0.0.1:8080`). Hardening involves hiding server version tokens, enforcing **TLS 1.2/1.3** with modern ciphers, adding HTTP security headers, configuring rate limiting, and forwarding real client headers.

- **Step 1 — Install NGINX & Obtain TLS Certificate (Certbot/ACME):**
  ```bash
  sudo apt-get install -y nginx certbot python3-certbot-nginx
  sudo certbot certonly --nginx -d app.example.com --non-interactive --agree-tos -m ops@example.com
  ```

- **Step 2 — Global Hardening & Rate-Limit Zone (`/etc/nginx/conf.d/security.conf`):**
  ```nginx
  server_tokens off;

  # Mitigate slowloris / oversized payload attacks
  client_body_buffer_size 16k;
  client_max_body_size 10m;
  client_body_timeout 12s;
  client_header_timeout 12s;
  send_timeout 10s;

  # Rate limit per client IP (10 requests/sec, burst 20)
  limit_req_zone $binary_remote_addr zone=api_limit:10m rate=10r/s;
  ```

- **Step 3 — Hardened TLS Virtual Host (`/etc/nginx/sites-available/app.example.com`):**
  ```nginx
  server {
      listen 80;
      listen [::]:80;
      server_name app.example.com;
      return 301 https://$host$request_uri;
  }

  server {
      listen 443 ssl http2;
      listen [::]:443 ssl http2;
      server_name app.example.com;

      ssl_certificate     /etc/letsencrypt/live/app.example.com/fullchain.pem;
      ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;
      ssl_protocols       TLSv1.2 TLSv1.3;
      ssl_ciphers         HIGH:!aNULL:!MD5:!RC4;
      ssl_prefer_server_ciphers off;
      ssl_session_timeout 1d;
      ssl_session_cache   shared:SSL:10m;

      # Security Headers
      add_header Strict-Transport-Security "max-age=63072000; includeSubDomains" always;
      add_header X-Content-Type-Options "nosniff" always;
      add_header X-Frame-Options "DENY" always;
      add_header Referrer-Policy "strict-origin-when-cross-origin" always;

      location / {
          limit_req zone=api_limit burst=20 nodelay;
          proxy_pass http://127.0.0.1:8080;
          proxy_http_version 1.1;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
          proxy_set_header X-Forwarded-Proto $scheme;
          proxy_read_timeout 30s;
      }
  }
  ```

- **Step 4 — Enable Site, Validate & Reload:**
  ```bash
  sudo ln -sf /etc/nginx/sites-available/app.example.com /etc/nginx/sites-enabled/
  sudo rm -f /etc/nginx/sites-enabled/default
  sudo nginx -t && sudo systemctl reload nginx
  ```

- **Verification:**
  ```bash
  curl -I https://app.example.com
  openssl s_client -connect app.example.com:443 -tls1_3 </dev/null 2>/dev/null | grep -E "Protocol|Cipher"
  ```

---

### Q5. How do you configure system logs, `journalctl`, log rotation, and basic monitoring?

**Difficulty:** Intermediate | **Answer:** Reliable production operations require persistent `systemd-journald` storage with bounded disk limits, structured **`logrotate`** policies for application/NGINX logs, and lightweight resource/service monitoring (`node_exporter` or `sysstat`/systemd timers) to prevent silent disk exhaustion or service crashes.

- **Step 1 — Configure Persistent & Bounded `journald` (`/etc/systemd/journald.conf.d/limits.conf`):**
  ```ini
  [Journal]
  Storage=persistent
  Compress=yes
  SystemMaxUse=1G
  SystemKeepFree=2G
  MaxRetentionSec=30day
  ```
  Apply: `sudo systemctl restart systemd-journald`

- **Step 2 — Configure Log Rotation (`/etc/logrotate.d/webapp`):**
  ```text
  /var/log/webapp/*.log {
      daily
      rotate 14
      compress
      delaycompress
      missingok
      notifempty
      create 0640 www-data adm
      sharedscripts
      postrotate
          systemctl reload nginx >/dev/null 2>&1 || true
      endscript
  }
  ```
  Test dry-run: `sudo logrotate -d /etc/logrotate.d/webapp`

- **Step 3 — Essential `journalctl` Operational Queries:**
  ```bash
  # Follow SSH authentication and firewall events in real time
  sudo journalctl -u ssh -u nginx -f

  # Inspect errors since last boot
  sudo journalctl -p err -b --no-pager

  # Check journal disk usage
  journalctl --disk-usage
  ```

- **Step 4 — Lightweight Host & Metric Monitoring (`prometheus-node-exporter` + `sysstat`):**
  ```bash
  sudo apt-get install -y prometheus-node-exporter sysstat
  sudo sed -i 's/ENABLED="false"/ENABLED="true"/' /etc/default/sysstat
  sudo systemctl enable --now prometheus-node-exporter sysstat
  ```
  Restrict `node_exporter` (`9100/tcp`) strictly to your monitoring server IP in UFW:
  ```bash
  sudo ufw allow from 10.20.2.50 to any port 9100 proto tcp comment "Prometheus scrape"
  ```

- **Verification:**
  ```bash
  curl -s http://localhost:9100/metrics | head -n 15
  sar -u 1 3
  df -h /var/log
  ```

---

### Q6. How do you automate verified scheduled backups on the Linux server?

**Difficulty:** Intermediate | **Answer:** Production backups are worthless unless they are **automated, encrypted, off-host, and periodically restore-tested**. Using **`restic`** (deduplicated, AES-256 encrypted snapshots) driven by a **`systemd` service and timer** gives atomic retries, logging in `journald`, and programmatic verification via `restic check`.

- **Step 1 — Install `restic` & Initialize Encrypted Repository:**
  ```bash
  sudo apt-get install -y restic
  sudo install -d -m 0700 /etc/restic
  echo "StrongRandomBackupPassphraseHere" | sudo tee /etc/restic/password >/dev/null
  sudo chmod 0600 /etc/restic/password

  # Example local-staging or S3/B2 off-site repository
  export RESTIC_REPOSITORY="s3:s3.amazonaws.com/prod-server-backups/web-prod-01"
  export RESTIC_PASSWORD_FILE="/etc/restic/password"
  sudo -E restic init
  ```

- **Step 2 — Create Backup & Retention Script (`/usr/local/sbin/run-backup.sh`):**
  ```bash
  #!/usr/bin/env bash
  set -euo pipefail
  source /etc/restic/env   # Contains RESTIC_REPOSITORY, AWS credentials, RESTIC_PASSWORD_FILE

  # Dump databases consistently before snapshotting files
  mkdir -p /var/backups/db
  pg_dumpall -U postgres | gzip > /var/backups/db/pg_all.sql.gz

  restic backup /etc /var/www /var/backups/db \
    --exclude="/var/www/*/cache" \
    --tag systemd-daily

  restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 6 --prune
  restic check --read-data-subset=5%
  ```
  `sudo chmod 0700 /usr/local/sbin/run-backup.sh`

- **Step 3 — Automate via `systemd` Service & Timer:**
  `/etc/systemd/system/restic-backup.service`:
  ```ini
  [Unit]
  Description=Automated Restic Encrypted Backup
  After=network-online.target

  [Service]
  Type=oneshot
  ExecStart=/usr/local/sbin/run-backup.sh
  ```
  `/etc/systemd/system/restic-backup.timer`:
  ```ini
  [Unit]
  Description=Run daily encrypted backup at 02:15 UTC

  [Timer]
  OnCalendar=*-*-* 02:15:00
  RandomizedDelaySec=10m
  Persistent=true

  [Install]
  WantedBy=timers.target
  ```
  Enable timer: `sudo systemctl daemon-reload && sudo systemctl enable --now restic-backup.timer`

- **Verification (Always Test an Actual Restore!):**
  ```bash
  sudo systemctl start restic-backup.service
  sudo journalctl -u restic-backup.service -n 50 --no-pager
  sudo systemctl list-timers restic-backup.timer

  # Restore drill into /tmp/restore-test and diff against live config
  sudo -E restic restore latest --target /tmp/restore-test --include /etc/nginx
  diff -r /etc/nginx /tmp/restore-test/etc/nginx && rm -rf /tmp/restore-test
  ```
