# Chapter 33 — Web Servers and Reverse Proxies

---

## ⚡ Chapter 33: Core Questions & Answers

### Q1. What is a web server?

**Difficulty:** Beginner | **Answer:** A **web server** is software (or a host running it) that listens on network ports (`80` for HTTP, `443` for HTTPS), accepts incoming client connections, parses HTTP requests, and returns static files (HTML, CSS, JS, images) or forwards dynamic requests to backend application processes.

- **Core Responsibilities of a Web Server:**
  1. **Connection & Protocol Handling:** Managing TCP sockets, TLS encryption, keep-alive connections, and HTTP/1.1, HTTP/2, or HTTP/3 framing.
  2. **Static Content Delivery:** Serving files directly from disk with OS-level optimizations (`sendfile`, caching headers, gzip/Brotli compression).
  3. **Routing & Proxying:** Mapping hostnames and URL paths to local directories or upstream backend services.
  4. **Access Control & Observability:** Enforcing rate limits, IP rules, and writing structured access/error logs.
- **Popular Web Servers:** **NGINX**, **Apache HTTP Server (`httpd`)**, **Caddy** (automatic HTTPS), and **Envoy** (cloud-native service proxy).

---

### Q2. How does Apache HTTP Server work (MPMs, `.htaccess`, virtual hosts)?

**Difficulty:** Intermediate | **Answer:** **Apache HTTP Server (`httpd` / `apache2`)** uses a modular architecture where **Multi-Processing Modules (MPMs)** control how connections are handled across processes and threads, and supports **Virtual Hosts** plus per-directory **`.htaccess`** overrides.

- **Apache MPMs (How Concurrency Works):**
  - **`prefork`:** Spawns one process per connection (thread-safe for legacy `mod_php`, but high RAM usage under load).
  - **`worker`:** Hybrid multi-process, multi-threaded model (lower memory than `prefork`).
  - **`event` (Default in modern Apache):** Separates listening/keep-alive connections onto event threads so idle keep-alive clients don't tie up worker threads.
- **`.htaccess` & Virtual Hosts:**
  - **Virtual Hosts (`<VirtualHost *:443>`):** Host multiple domains (`app1.com`, `app2.com`) on one Apache server.
  - **`.htaccess`:** Directory-level config files evaluated on *every request* (`AllowOverride All`). Convenient for shared hosting, but hurts performance and central governance—disabled (`AllowOverride None`) in high-scale production.

---

### Q3. How does NGINX event-driven architecture work?

**Difficulty:** Intermediate | **Answer:** Unlike process-per-connection models, **NGINX** uses a **master-worker, asynchronous, event-driven, non-blocking architecture**. A single worker process can handle **tens of thousands of concurrent connections** using an OS event loop (`epoll` on Linux, `kqueue` on BSD) with minimal memory overhead.

```text
               ┌────────────────────────┐
               │  Master Process (root) │  Reads config, binds ports, manages workers
               └───────────┬────────────┘
            ┌──────────────┼──────────────┐
            ▼              ▼              ▼
     [ Worker 1 ]   [ Worker 2 ]   [ Worker N ]   (Non-blocking epoll loop;
       10k+ conns     10k+ conns     10k+ conns    1 worker per CPU core)
```

- **Why NGINX Excels Under High Concurrency (Solving the C10K Problem):**
  - **Fixed Worker Pool:** Typically `worker_processes auto;` (one worker per CPU core), avoiding expensive OS context switching.
  - **Non-Blocking I/O:** While waiting for slow clients or upstream backends, a worker immediately services other ready sockets rather than blocking a thread.
  - **Graceful Reloads:** Sending `SIGHUP` (`nginx -s reload`) spawns new workers with the updated config while old workers finish active requests before exiting—**zero dropped connections**.

---

### Q4. How do you install, validate, and manage NGINX on Linux?

**Difficulty:** Beginner | **Answer:** On Linux, NGINX is installed via the OS package manager (`apt` or `dnf`), managed through **`systemd`**, and—crucially—always validated with **`nginx -t`** before reloading so syntax typos never take down production traffic.

- **Essential NGINX Lifecycle Commands:**
  - **Install (Ubuntu/Debian):** `sudo apt update && sudo apt install -y nginx`
  - **Enable & Start:** `sudo systemctl enable --now nginx`
  - **Syntax & Config Test (Always run first!):** `sudo nginx -t`
  - **Zero-Downtime Reload:** `sudo systemctl reload nginx` (or `sudo nginx -s reload`)
  - **Inspect Active Compiled Config:** `sudo nginx -T` (dumps all included files—great for debugging)
- **Standard Directory Layout:**
  - `/etc/nginx/nginx.conf` — Global settings (`worker_processes`, `events`, `http`).
  - `/etc/nginx/sites-available/` & `sites-enabled/` (Debian/Ubuntu) or `/etc/nginx/conf.d/*.conf` (RHEL/Docker).
  - `/var/log/nginx/access.log` & `error.log`.

---

### Q5. How do NGINX server blocks and Apache virtual hosts work?

**Difficulty:** Beginner | **Answer:** Both **NGINX `server` blocks** and **Apache `<VirtualHost>` blocks** allow a single web server listening on ports `80`/`443` to serve **multiple independent websites or APIs** by inspecting the incoming HTTP **`Host` header** (and **TLS SNI** during the TLS handshake).

- **How Request Matching Works:**
  1. Client connects to the server's IP on port `443` and sends `SNI` (`api.example.com`) + HTTP `Host: api.example.com`.
  2. NGINX matches `listen` IP/port and selects the best `server_name` (exact match → wildcard → regex → `default_server`).
  3. Inside the matched `server` block, `location` blocks route specific URI paths (`/api/`, `/static/`, `/`) to files or upstream proxies.

```nginx
server {
    listen 443 ssl http2;
    server_name api.example.com;

    ssl_certificate     /etc/letsencrypt/live/api.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

---

### Q6. What is a reverse proxy and why is it placed in front of backend apps?

**Difficulty:** Beginner | **Answer:** A **reverse proxy** sits in front of one or more backend application servers, accepts client connections on their behalf, forwards requests to internal upstreams, and returns responses—hiding internal topology while centralizing security, TLS, caching, and load balancing.

- **Forward Proxy vs Reverse Proxy:**
  - **Forward Proxy:** Sits in front of *clients* (outbound internet control, corporate filtering, anonymity).
  - **Reverse Proxy:** Sits in front of *servers* (inbound traffic entry point—NGINX, HAProxy, Envoy, AWS ALB).
- **Why Place a Reverse Proxy in Front of Apps (Gunicorn, Node, Go)?**
  1. **TLS Termination & Cert Management:** Offloads encryption from app workers.
  2. **Slow-Client Buffering:** Protects limited app workers from slow mobile clients (Slowloris attacks) by buffering requests/responses in NGINX's event loop.
  3. **Load Balancing & Zero-Downtime Deploys:** Distributes traffic and drains unhealthy instances.
  4. **Compression, Static Assets & Rate Limiting:** Serves CSS/JS, applies gzip/Brotli, and enforces `limit_req` before traffic hits expensive app code.

---

### Q7. How does SSL/TLS termination work at a reverse proxy?

**Difficulty:** Intermediate | **Answer:** **TLS termination** (or SSL offloading) means the reverse proxy decrypts incoming HTTPS traffic from clients using the server's TLS certificate, inspects/routes the HTTP request (adding `X-Forwarded-Proto: https`), and forwards plain HTTP—or re-encrypted HTTPS (**TLS re-encryption / end-to-end TLS**) in zero-trust environments—to backend servers.

- **How Apps Know the Original Protocol (`X-Forwarded-*` Headers):**
  - Because the backend receives HTTP from the proxy, it must trust headers like `X-Forwarded-Proto: https` and `X-Forwarded-For: <client_ip>` (or standard `Forwarded`) so redirect URLs and secure cookies work properly.
- **Termination vs Passthrough vs Re-Encryption:**
  - **TLS Termination:** Decrypt at proxy, plain HTTP inside private VPC/localhost (simplest cert management, lowest backend CPU).
  - **TLS Re-Encryption (Bridging):** Decrypt at proxy to inspect L7 routes/WAF, then open a new TLS connection to backends (required for strict PCI/HIPAA or mTLS service meshes).
  - **TLS Passthrough (L4):** Proxy forwards raw TCP encrypted stream untouched via SNI; backend handles TLS directly.

---

### Q8. How do web servers handle static vs dynamic content?

**Difficulty:** Beginner | **Answer:** Web servers serve **static content** (HTML, images, compiled JS/CSS bundles) directly from disk or memory cache in microseconds using kernel zero-copy I/O (`sendfile`), whereas **dynamic content** (personalized API JSON, database-driven pages) is proxied to an upstream application runtime (Python, Node.js, Go, PHP-FPM).

- **Static vs Dynamic Routing Pattern in NGINX:**
  - Match static paths (`location /static/` or `~* \.(css|js|png|woff2)$`) with `root` + `expires 30d; add_header Cache-Control "public, immutable";` so requests never touch Python/Node workers.
  - Use `try_files $uri $uri/ =404;` (or `try_files $uri /index.html;` for Single-Page Apps) before falling back to `@backend` (`proxy_pass`).
  - Offload heavy static traffic further to a **CDN** (Cloudflare, CloudFront) in front of the origin web server.

---

### Q9. How does NGINX load balancing (`round-robin`, `least_conn`, `ip_hash`, health checks) work?

**Difficulty:** Intermediate | **Answer:** NGINX load balances across multiple backend instances defined in an **`upstream`** block, distributing requests according to a scheduling algorithm and marking failing nodes unavailable via passive (or commercial active) health checks.

- **Core Load-Balancing Algorithms:**
  - **Round-Robin (Default):** Cycles requests sequentially across servers; supports `weight=3` for heterogeneous hardware.
  - **`least_conn`:** Sends each new request to the upstream with the fewest active connections—ideal when request latencies vary widely.
  - **`ip_hash`:** Hashes client IP so the same client consistently hits the same backend (session stickiness; prefer stateless Redis sessions when possible).
- **Passive Health Checks (OSS NGINX):** Parameters like `max_fails=3 fail_timeout=30s` temporarily remove an upstream if it fails 3 consecutive connection/read attempts, and `backup` designates a standby server.

```nginx
upstream app_backends {
    least_conn;
    server 10.0.1.11:8000 max_fails=3 fail_timeout=30s;
    server 10.0.1.12:8000 max_fails=3 fail_timeout=30s;
    keepalive 32;
}
```

---

### Q10. How do you troubleshoot web server & reverse proxy issues (`502`, `504`, `413`, TLS errors)?

**Difficulty:** Intermediate | **Answer:** Reverse proxy failures show clear error codes reflecting *where* the failure occurred in the request chain; checking **`/var/log/nginx/error.log`**, upstream socket/service status, and TLS certificates pinpoints the root cause quickly.

| Symptom / Status | Exact Meaning | Common Root Cause & Fix |
| :--- | :--- | :--- |
| **`502 Bad Gateway`** | Proxy could not get a valid response from upstream | Backend app crashed/stopped, wrong `proxy_pass` port/socket, or SELinux blocking `httpd_can_network_connect` |
| **`504 Gateway Timeout`** | Upstream accepted connection but took too long to reply | Slow DB query or hung worker; fix slow query or raise `proxy_read_timeout` (default `60s`) |
| **`413 Content Too Large`** | Client upload exceeded proxy body limit | Default NGINX `client_max_body_size` is `1m`; increase it (e.g., `client_max_body_size 50m;`) |
| **`403 Forbidden`** | File permissions or missing index file | `www-data`/`nginx` user lacks `+x` traverse permission on parent dirs, or missing `index.html` |
| **TLS Handshake / Untrusted Error** | Client rejects server certificate | Expired cert, missing intermediate chain (`fullchain.pem` vs `cert.pem`), or wrong SAN hostname |

- **Fast Triage Commands:** `sudo nginx -t`, `tail -f /var/log/nginx/error.log`, `ss -tulpn | grep 8000`, and `openssl s_client -connect domain:443 -servername domain`.