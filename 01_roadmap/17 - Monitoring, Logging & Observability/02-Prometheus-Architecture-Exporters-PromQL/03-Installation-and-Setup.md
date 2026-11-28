# 03 — Installation and Setup: Prometheus, Node Exporter, Grafana & Netdata

This production-ready guide walks through deploying a complete Linux observability stack: **Prometheus** (metrics TSDB + scraper), **`node_exporter`** (Linux host metrics), **Grafana** (dashboards), and **Netdata** (1-second real-time monitoring + Prometheus integration).

---

## 1. Installing & Configuring Prometheus Server (Linux Binary + `systemd`)

### Step 1: Create Dedicated System User & Directories
```bash
sudo useradd --no-create-home --shell /usr/sbin/nologin prometheus
sudo mkdir -p /etc/prometheus /var/lib/prometheus
```

### Step 2: Download Official Binary & Install
```bash
PROM_VER="2.54.1"
cd /tmp
curl -LO "https://github.com/prometheus/prometheus/releases/download/v${PROM_VER}/prometheus-${PROM_VER}.linux-amd64.tar.gz"
tar -xzf "prometheus-${PROM_VER}.linux-amd64.tar.gz"

sudo cp "prometheus-${PROM_VER}.linux-amd64/prometheus" /usr/local/bin/
sudo cp "prometheus-${PROM_VER}.linux-amd64/promtool"   /usr/local/bin/
sudo cp -r "prometheus-${PROM_VER}.linux-amd64/consoles" /etc/prometheus/
sudo cp -r "prometheus-${PROM_VER}.linux-amd64/console_libraries" /etc/prometheus/

sudo chown -R prometheus:prometheus /etc/prometheus /var/lib/prometheus
sudo chown prometheus:prometheus /usr/local/bin/prometheus /usr/local/bin/promtool
```

### Step 3: Create `/etc/prometheus/prometheus.yml` & Validate
```bash
sudo tee /etc/prometheus/prometheus.yml > /dev/null <<'EOF'
global:
  scrape_interval: 15s
  evaluation_interval: 15s

scrape_configs:
  - job_name: "prometheus"
    static_configs:
      - targets: ["localhost:9090"]

  - job_name: "linux_nodes"
    static_configs:
      - targets: ["localhost:9100"]
        labels:
          env: "production"
          role: "app-server"

  # Optional: Scrape Netdata's native Prometheus endpoint
  - job_name: "netdata"
    metrics_path: "/api/v1/allmetrics"
    params:
      format: ["prometheus"]
    static_configs:
      - targets: ["localhost:19999"]
EOF

# ALWAYS validate YAML syntax before restarting Prometheus!
sudo -u prometheus promtool check config /etc/prometheus/prometheus.yml
```

### Step 4: Create `systemd` Service & Start
```bash
sudo tee /etc/systemd/system/prometheus.service > /dev/null <<'EOF'
[Unit]
Description=Prometheus Monitoring Server
Wants=network-online.target
After=network-online.target

[Service]
User=prometheus
Group=prometheus
Type=simple
ExecStart=/usr/local/bin/prometheus \
  --config.file=/etc/prometheus/prometheus.yml \
  --storage.tsdb.path=/var/lib/prometheus/ \
  --storage.tsdb.retention.time=15d \
  --web.enable-lifecycle
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now prometheus
```
> **Pro Tip:** Enabling `--web.enable-lifecycle` lets you hot-reload `prometheus.yml` with zero downtime via `curl -X POST http://localhost:9090/-/reload`!

---

## 2. Deploying `node_exporter` on Monitored Linux Hosts

Install `node_exporter` on every Linux VM you want Prometheus to scrape (default port **`9100`**):

```bash
NODE_VER="1.8.2"
sudo useradd --no-create-home --shell /usr/sbin/nologin node_exporter

cd /tmp
curl -LO "https://github.com/prometheus/node_exporter/releases/download/v${NODE_VER}/node_exporter-${NODE_VER}.linux-amd64.tar.gz"
tar -xzf "node_exporter-${NODE_VER}.linux-amd64.tar.gz"
sudo cp "node_exporter-${NODE_VER}.linux-amd64/node_exporter" /usr/local/bin/
sudo chown node_exporter:node_exporter /usr/local/bin/node_exporter

sudo tee /etc/systemd/system/node_exporter.service > /dev/null <<'EOF'
[Unit]
Description=Prometheus Node Exporter
Wants=network-online.target
After=network-online.target

[Service]
User=node_exporter
Group=node_exporter
Type=simple
ExecStart=/usr/local/bin/node_exporter --collector.systemd
Restart=on-failure

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now node_exporter
```

---

## 3. Installing Grafana & Connecting Prometheus

```bash
# Ubuntu / Debian official Grafana APT repository
sudo apt-get update && sudo apt-get install -y apt-transport-https software-properties-common wget
sudo mkdir -p /etc/apt/keyrings/
wget -q -O - https://apt.grafana.com/gpg.key | gpg --dearmor | sudo tee /etc/apt/keyrings/grafana.gpg > /dev/null
echo "deb [signed-by=/etc/apt/keyrings/grafana.gpg] https://apt.grafana.com stable main" | sudo tee /etc/apt/sources.list.d/grafana.list

sudo apt-get update && sudo apt-get install -y grafana
sudo systemctl enable --now grafana-server
```

### Connecting Prometheus & Importing Linux Dashboards
1. Open **`http://<server-ip>:3000`** (default login `admin` / `admin`; immediately change password).
2. Navigate to **Connections → Data sources → Add data source → Prometheus**.
3. Set URL to `http://localhost:9090` and click **Save & test**.
4. Navigate to **Dashboards → New → Import**, enter official Dashboard ID **`1860`** (*Node Exporter Full*), select your Prometheus data source, and click **Import**.

---

## 4. Installing & Configuring Netdata Real-Time Monitoring (Port `19999`)

**Netdata** deploys in under 60 seconds with automatic hardware/service discovery and 1-second chart updates.

### Step 1: Official Installation
```bash
# Official kickstart installer (auto-detects Ubuntu/Debian/RHEL/Rocky and installs static or native packages)
curl -fsSL https://get.netdata.cloud/kickstart.sh -o /tmp/netdata-kickstart.sh
sudo sh /tmp/netdata-kickstart.sh --dont-wait --disable-telemetry

# Verify service is running and listening on TCP port 19999
sudo systemctl status netdata --no-pager
sudo ss -tulpn | grep 19999
```

### Step 2: Securely Accessing the Web Dashboard (`http://<host>:19999`)
> **Security Best Practice:** Never expose port `19999` (or Prometheus `9090` / `node_exporter` `9100`) to the open public internet! Restrict them via UFW/Security Groups strictly to your admin VPN, or tunnel securely over SSH:
```bash
# From your local laptop, tunnel remote Netdata safely to localhost:19999
ssh -L 19999:127.0.0.1:19999 user@your-linux-server
# Then open http://localhost:19999 in your browser!
```

### Step 3: Configuring Threshold Alerts (`health.d`)
Netdata stores alert definitions under `/etc/netdata/health.d/`. Always edit using Netdata's built-in helper script so upgrades preserve your overrides:
```bash
# Create or override a CPU threshold alert
sudo /etc/netdata/edit-config health.d/cpu_custom.conf
```
Example `/etc/netdata/health.d/cpu_custom.conf`:
```ini
 alarm: custom_high_cpu_usage
    on: system.cpu
lookup: average -1m unaligned of user,system,softirq,irq,guest
 units: %
 every: 10s
  warn: $this > 80
  crit: $this > 95
  info: Average CPU utilization over the last 1 minute exceeded threshold
```
Apply alert changes immediately without restarting Netdata:
```bash
sudo netdatacli reload-health
```

### Step 4: Prometheus Remote Write / Scrape Integration
- **Pull by Prometheus (Easiest):** Already shown in `prometheus.yml` above (`metrics_path: /api/v1/allmetrics`, `params: format: [prometheus]`).
- **Push via Prometheus Remote Write:** Run `sudo /etc/netdata/edit-config exporting.conf` and enable `[prometheus_remote_write:my_prom]` pointing to `http://<prometheus-or-mimir>:9090/api/v1/write` (with `--web.enable-remote-write-receiver` enabled on Prometheus).

---

## 5. Verification & Smoke Test Checklist

```bash
# 1. Verify Prometheus health & readiness endpoints
curl -sf http://localhost:9090/-/healthy && echo " -> Prometheus Healthy"
curl -sf http://localhost:9090/-/ready   && echo " -> Prometheus Ready"

# 2. Verify all configured Prometheus scrape targets are UP
curl -s http://localhost:9090/api/v1/targets | grep -oE '"job":"[^"]+"|"health":"[^"]+"'

# 3. Verify node_exporter is exposing Linux kernel metrics on :9100
curl -s http://localhost:9100/metrics | grep -E "^node_(load1|memory_MemAvailable_bytes)"

# 4. Verify Grafana API health on :3000
curl -s http://localhost:3000/api/health

# 5. Verify Netdata Prometheus export endpoint on :19999
curl -s "http://localhost:19999/api/v1/allmetrics?format=prometheus" | head -n 15
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 02 - Architecture and Design](./02-Architecture-and-Design.md) | [Index](../../../README.md) | [04 - Configuration and Rules →](./04-Configuration-and-Rules.md) |
