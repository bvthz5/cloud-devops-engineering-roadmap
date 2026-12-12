# 02 — All DevOps Tools & Infrastructure Ports (Complete Master Reference)

Every DevOps outage involving `"Connection refused"` or `"Timeout"` comes down to either a service not listening on `0.0.0.0`, a Linux firewall (`ufw`/`nftables`), or a Cloud Security Group blocking one of these exact ports.

---

## 1. Core OS, Web, Proxy, Git & Remote Access Ports

| Port | Protocol | Tool / Service | Purpose & Notes |
|:---:|:---:|---|---|
| **22** | TCP | **SSH (`sshd`) / SFTP / Git over SSH** | Encrypted terminal, Ansible SSH push, `git clone git@github.com:...` |
| **53** | UDP / TCP | **DNS (`CoreDNS`, `systemd-resolved`, BIND)** | UDP for standard lookups (`<512B`); TCP for zone transfers & large DNSSEC responses |
| **67 / 68** | UDP | **DHCP** | Dynamic IP assignment (`67` server, `68` client) |
| **80** | TCP | **HTTP (Nginx, Apache, HAProxy, Traefik, ALB)** | Unencrypted web traffic; production setups 301-redirect `80 → 443` |
| **123** | UDP | **NTP (`chronyd`, `systemd-timesyncd`)** | Clock sync—critical for TLS validation, Raft/etcd, and distributed log timestamps |
| **443** | TCP (TLS) / UDP (QUIC) | **HTTPS / HTTP/3 / gRPC / REST APIs** | Encrypted web, container registry pulls, GitHub/GitLab APIs, cloud endpoints |
| **3389** | TCP / UDP | **RDP** | Windows Server remote desktop |

---

## 2. Docker & Container Engine Ports

| Port | Protocol | Tool / Component | Purpose & Notes |
|:---:|:---:|---|---|
| **2375** | TCP | **Docker Daemon (Unencrypted REST API)** | **NEVER expose publicly!** Instant unauthenticated root compromise |
| **2376** | TCP | **Docker Daemon (TLS Encrypted API)** | Mutual-TLS remote Docker daemon socket |
| **2377** | TCP | **Docker Swarm Manager** | Cluster management & Raft consensus between Swarm manager nodes |
| **7946** | TCP / UDP | **Docker Swarm Node Discovery** | Gossip protocol across Swarm worker/manager nodes |
| **4789** | UDP | **VXLAN Overlay Network** | Encapsulated multi-host container-to-container overlay packets |
| **5000** | TCP | **Docker Registry (`registry:2`)** | Default private OCI image registry port (often fronted by Nginx on `443`) |

---

## 3. Kubernetes Control Plane, Worker, CNI & NodePort Ports

### A. Control Plane Nodes (Master)
| Port | Protocol | Component | Who Needs Access |
|:---:|:---:|---|---|
| **6443** | TCP | **`kube-apiserver`** | `kubectl`, worker `kubelet`s, external CI/CD, load balancer |
| **2379 – 2380** | TCP | **`etcd` Client (`2379`) & Peer (`2380`)** | Strictly `kube-apiserver` (`2379`) and peer `etcd` nodes (`2380`) |
| **10257** | TCP | **`kube-controller-manager`** | Localhost / control plane health & metrics scraping |
| **10259** | TCP | **`kube-scheduler`** | Localhost / control plane health & metrics scraping |

### B. Worker Nodes & CNI Networking
| Port | Protocol | Component | Purpose |
|:---:|:---:|---|---|
| **10250** | TCP | **`kubelet` API** | Used by `kube-apiserver` for `kubectl logs`, `exec`, and metrics |
| **10256** | TCP | **`kube-proxy` Health Check** | Load balancer health probes for `kube-proxy` |
| **30000 – 32767** | TCP / UDP | **Kubernetes `NodePort` Range** | Default external port range exposed across all cluster nodes |
| **179** | TCP | **Calico BGP** | Inter-node BGP route exchange (no encapsulation) |
| **8472** | UDP | **Flannel / Cilium VXLAN** | Overlay VXLAN Pod-to-Pod cross-node encapsulation |
| **4240** | TCP | **Cilium Health** | Cilium node/endpoint health checks |
| **4244 / 4245** | TCP | **Cilium Hubble** | Hubble server (`4244`) & Hubble Relay (`4245`) eBPF observability |

---

## 4. CI/CD, GitOps, Artifact & DevSecOps Ports

| Port | Protocol | Tool | Purpose |
|:---:|:---:|---|---|
| **8080** | TCP | **Jenkins / ArgoCD / Harbor / Spring Boot** | Default Jenkins UI/controller & common app HTTP port |
| **50000** | TCP | **Jenkins JNLP Inbound Agents** | TCP connection from build agents back to Jenkins controller |
| **8081** | TCP | **Sonatype Nexus** | Artifact repository UI & Maven/npm/Docker proxy |
| **8082** | TCP | **JFrog Artifactory** | Router / UI gateway |
| **8200 / 8201** | TCP | **HashiCorp Vault** | `8200` Client API/UI; `8201` Vault cluster HA replication |
| **9000** | TCP | **SonarQube / MinIO / PHP-FPM** | SonarQube web UI (`9000`), MinIO S3 API (`9000`, console `9001`) |
| **3000** | TCP | **Gitea / Grafana / Node.js / React Dev** | Web UI / API |

---

## 5. Monitoring, Logging, Tracing & Service Mesh Ports

| Port | Protocol | Tool | Purpose |
|:---:|:---:|---|---|
| **9090** | TCP | **Prometheus Server** | Web UI, PromQL API, and scrape engine |
| **9093 / 9094** | TCP / UDP | **Alertmanager** | `9093` HTTP API/UI; `9094` HA cluster gossip |
| **9100** | TCP | **Prometheus Node Exporter** | Linux host CPU, RAM, Disk, Network `/metrics` |
| **8080** | TCP | **cAdvisor** | Container cgroup metrics (embedded inside `kubelet` on `10250`) |
| **9187 / 9121** | TCP | **Postgres Exporter (`9187`) / Redis Exporter (`9121`)** | Database metrics exporters |
| **3000** | TCP | **Grafana** | Dashboards & unified alerting UI |
| **3100** | TCP | **Grafana Loki** | Log aggregation push/query API (`9095` gRPC internal) |
| **9200 / 9300** | TCP | **Elasticsearch / OpenSearch** | `9200` HTTP REST API; `9300` inter-node cluster transport |
| **5601** | TCP | **Kibana / OpenSearch Dashboards** | Log visualization UI |
| **5044** | TCP | **Logstash Beats Input** | Filebeat / Metricbeat log shipping |
| **4317 / 4318** | TCP | **OpenTelemetry Collector (OTLP)** | `4317` gRPC receiver; `4318` HTTP/JSON receiver |
| **16686** | TCP | **Jaeger UI** | Distributed tracing query UI |
| **19999** | TCP | **Netdata** | Per-second real-time Linux monitoring dashboard |
| **15000 / 15001 / 15006 / 15021** | TCP | **Istio / Envoy Sidecar** | `15000` Envoy admin, `15001` outbound, `15006` inbound, `15021` health check |
| **15012 / 15014** | TCP | **Istiod Control Plane** | `15012` xDS/CA mTLS gRPC; `15014` Istiod monitoring |

---

## 6. Databases, Caches & Message Brokers

| Port | Protocol | Engine | Notes |
|:---:|:---:|---|---|
| **5432** | TCP | **PostgreSQL / PgBouncer (`6432`)** | Primary RDBMS port |
| **3306 / 33060** | TCP | **MySQL / MariaDB** | Classic SQL (`3306`) & X Protocol (`33060`) |
| **6379 / 26379** | TCP | **Redis / Valkey** | `6379` client; `26379` Redis Sentinel; `16379` Cluster bus |
| **27017** | TCP | **MongoDB** | Document DB client & replica set |
| **9092 / 9093** | TCP | **Apache Kafka** | `9092` Broker client (`9093` KRaft controller / TLS listener) |
| **5672 / 15672** | TCP | **RabbitMQ** | `5672` AMQP (`5671` TLS); `15672` Management UI |
| **11211** | TCP / UDP | **Memcached** | In-memory key-value cache |

---

## 7. Essential Port & Firewall Verification Commands

```bash
# List ALL listening TCP/UDP sockets and owning processes on Linux
sudo ss -tulpn

# Test remote port reachability (without telnet)
nc -zv 10.0.1.50 6443
timeout 3 bash -c '</dev/tcp/10.0.1.50/5432' && echo "OPEN" || echo "BLOCKED"

# UFW (Ubuntu) & firewalld (RHEL) examples
sudo ufw allow 443/tcp
sudo firewall-cmd --permanent --add-port=6443/tcp && sudo firewall-cmd --reload
```
