# Web Servers, Messaging & Build Tools Scenarios: Production Incidents & Triage Scenarios

> **Interview Focus:** Real-world incident response, root-cause analysis (RCA), diagnostic toolchains, and articulate candidate verbal pitches.

---

## 📌 Scenario 1: NGINX Reverse Proxy Returning `413 Request Entity Too Large` & `502 Bad Gateway` from Upstream Socket & Keepalive Exhaustion

### 🚨 The Production Scenario
Following a deployment of a document upload microservice behind an NGINX reverse proxy, users report `413 Request Entity Too Large` errors on 5 MB PDF uploads, while concurrent API traffic intermittently fails with `502 Bad Gateway` (`upstream prematurely closed connection while reading response header from upstream`) and `no live upstreams` in NGINX error logs.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Two distinct NGINX proxy mechanics are colliding:
1. **`413 Request Entity Too Large`:** NGINX enforces a default `client_max_body_size` of `1m` (1 MB) at the `http`, `server`, or `location` context. Any request with a `Content-Length` header exceeding `1m` is rejected at the edge before reaching the upstream application.
2. **`502 Bad Gateway` & Keepalive Race / Socket Exhaustion:** By default, NGINX uses `HTTP/1.0` with `Connection: close` toward upstream backends, causing ephemeral port exhaustion (`TIME_WAIT` sockets) under load. Conversely, when `keepalive` is enabled in the `upstream` block without tuning `proxy_http_version 1.1` and `proxy_set_header Connection ""`, or when the upstream server's idle keepalive timeout (`keepalive_timeout` / Node.js 5s default) is *shorter* than NGINX's upstream idle connection reuse window, the upstream closes the TCP socket (`FIN`) at the exact millisecond NGINX dispatches a new request over that pooled socket—resulting in `upstream prematurely closed connection` and `502 Bad Gateway`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Inspect `/var/log/nginx/error.log` for exact upstream error strings (`client intended to send too large body`, `upstream prematurely closed connection`, `connect() failed (99: Cannot assign requested address)`).
- Step 2: Validate effective NGINX configuration across all included files using `nginx -T` to check `client_max_body_size`, `proxy_http_version`, and `upstream` `keepalive` directives.
- Step 3: Check TCP socket states (`ESTABLISHED`, `TIME_WAIT`, `CLOSE_WAIT`) and ephemeral port utilization using `ss -tan` and `sysctl net.ipv4.ip_local_port_range`.
- Step 4: Compare NGINX upstream keepalive timeout against the backend application's server keepalive timeout (ensuring backend timeout > NGINX timeout, e.g., 65s vs. 60s).
- Step 5: Apply updated `client_max_body_size`, `proxy_http_version 1.1`, `proxy_set_header Connection ""`, and upstream `keepalive` tuning, validate syntax with `nginx -t`, and zero-downtime reload with `nginx -s reload`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect NGINX error logs for 413 body limit and 502 upstream premature close signatures
sudo tail -n 100 /var/log/nginx/error.log | grep -E "too large body|prematurely closed|Cannot assign requested address"

# 2. Dump full compiled NGINX configuration and grep relevant proxy directives
sudo nginx -T 2>/dev/null | grep -E "client_max_body_size|keepalive|proxy_http_version|proxy_read_timeout"

# 3. Check TCP socket state counts (detect TIME_WAIT / ephemeral port exhaustion)
ss -tan | awk 'NR>1 {print $1}' | sort | uniq -c | sort -nr

# 4. Check kernel ephemeral port range and TCP keepalive / reuse settings
sysctl net.ipv4.ip_local_port_range net.ipv4.tcp_tw_reuse net.core.somaxconn
```

```nginx
# /etc/nginx/conf.d/api-gateway.conf — Remediated upstream & proxy configuration
upstream api_backend {
    server 10.0.2.15:8080 max_fails=3 fail_timeout=10s;
    server 10.0.2.16:8080 max_fails=3 fail_timeout=10s;
    keepalive 64;             # Maintain pool of idle keepalive sockets per worker
    keepalive_timeout 60s;    # Must be LOWER than backend app's keepalive timeout (e.g. 65s)
    keepalive_requests 1000;
}

server {
    listen 443 ssl http2;
    server_name api.example.com;

    client_max_body_size 25m;          # Allow up to 25 MB uploads instead of default 1m
    client_body_buffer_size 128k;

    location / {
        proxy_pass http://api_backend;
        proxy_http_version 1.1;        # Required for upstream HTTP/1.1 keepalive
        proxy_set_header Connection ""; # Clear "close" header to reuse pooled sockets
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_next_upstream error timeout http_502 non_idempotent;
    }
}
```

```bash
# 5. Validate syntax and perform graceful reload without dropping active connections
sudo nginx -t && sudo systemctl reload nginx
```

### 🔍 Command & Flag Breakdown
- `tail -n 100 /var/log/nginx/error.log | grep -E "..."`: Inspects the last 100 error log lines using extended regex (`-E`) for body-size rejections, premature socket closes, and ephemeral port exhaustion (`99`).
- `nginx -T`: Compiles and dumps the full active NGINX configuration across all `include` files (`2>/dev/null` suppresses syntax banners) to verify effective `client_max_body_size` and `keepalive` settings.
- `ss -tan`: Lists all TCP sockets (`-t`), both listening and established (`-a`), with numeric ports/IPs (`-n`) so `TIME_WAIT` buildup is immediately countable.
- `sysctl net.ipv4.ip_local_port_range ...`: Reads kernel ephemeral port boundaries, `TIME_WAIT` socket reuse (`tcp_tw_reuse`), and listen queue cap (`somaxconn`).
- `keepalive 64` / `proxy_http_version 1.1` / `proxy_set_header Connection ""`: Maintains up to 64 idle HTTP/1.1 connections per NGINX worker and strips `Connection: close` so sockets are reused instead of torn down.
- `nginx -t && sudo systemctl reload nginx`: Verifies configuration syntax (`-t`) before issuing a zero-downtime worker reload (`reload`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "The `413` error happens because NGINX defaults `client_max_body_size` to 1 MB, rejecting larger payloads before proxying. For the intermittent `502 Bad Gateway`, I immediately check `/var/log/nginx/error.log` and `ss -tan`. If I see `Cannot assign requested address` with thousands of `TIME_WAIT` sockets, NGINX is opening and closing new TCP connections per request because `proxy_http_version 1.1` and `Connection ""` aren't configured with an `upstream` `keepalive` pool. If I see `upstream prematurely closed connection`, it is a classic keepalive race condition where the backend closes an idle socket just as NGINX tries to reuse it. I fix both by raising `client_max_body_size` at the target `location` or `server` block, enabling HTTP/1.1 upstream keepalives with `Connection ""`, and ensuring the backend's idle keepalive timeout exceeds NGINX's `keepalive_timeout`."

---

## 📌 Scenario 2: Apache HTTP Server (`prefork` MPM) Exhausting `MaxRequestWorkers` & Triggering OOM Under Traffic Spike

### 🚨 The Production Scenario
During a marketing flash sale, an Apache HTTP Server (`httpd` / `apache2`) running legacy `mod_php` stops accepting new connections. Existing connections hang indefinitely, `curl` times out at TCP connect, and within two minutes the Linux kernel OOM killer terminates `apache2` child processes.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Apache's `prefork` Multi-Processing Module (MPM) spawns one non-threaded, single-process worker per concurrent HTTP request, embedding the entire `mod_php` runtime inside every worker process (~60–120 MB RSS per process).
1. **Default/Misconfigured `MaxRequestWorkers`:** If `MaxRequestWorkers` is set too high relative to physical RAM (e.g., `256` workers × 100 MB = 25.6 GB on an 8 GB host), a traffic burst spawns workers until RAM and swap are exhausted, triggering the Linux OOM killer.
2. **Thread/Worker Starvation & KeepAlive Holding:** Conversely, if `MaxRequestWorkers` is capped low to protect RAM while `KeepAlive On` has a long `KeepAliveTimeout` (e.g., 15s), idle client browsers pin `prefork` processes solely waiting for subsequent requests, exhausting `MaxRequestWorkers` (`server reached MaxRequestWorkers setting`) and queuing new connections into the OS `ListenBacklog` until they time out.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check Apache error logs for `AH00161: server reached MaxRequestWorkers setting` and `dmesg -T` for OOM killer events.
- Step 2: Inspect live Apache worker states and memory footprint per process using `apachectl status` (`mod_status`) and `ps` / `smem`.
- Step 3: Compute the safe `MaxRequestWorkers` ceiling using actual RSS per worker (`(Total RAM - OS/DB Reserve) / Avg Worker RSS`).
- Step 4: Reduce `KeepAliveTimeout` to `2`–`3` seconds so idle clients do not monopolize single-request `prefork` workers, and configure `MaxConnectionsPerChild` (e.g., `1000`) to reclaim PHP memory leaks.
- Step 5: Plan the architectural migration off `prefork` + `mod_php` to `event` MPM + `PHP-FPM` (decoupling static/keepalive I/O from heavy PHP execution).

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Check Apache error log for MaxRequestWorkers saturation and OOM kill traces in kernel ring buffer
sudo grep -i "MaxRequestWorkers" /var/log/apache2/error.log /var/log/httpd/error_log 2>/dev/null
dmesg -T | grep -iE "oom-killer|killed process"

# 2. Verify active MPM module and loaded configuration
apache2ctl -M | grep -E "mpm_|php"
apache2ctl -V | grep -i "Server MPM"

# 3. Calculate average RSS memory (in MB) per Apache worker process
ps -ylC apache2 --sort:rss | awk 'NR>1 {sum+=$8; count++} END {printf "Workers: %d | Avg RSS: %.1f MB | Total RSS: %.1f MB\n", count, (sum/count)/1024, sum/1024}'

# 4. Inspect real-time Apache worker scoreboard (Waiting, Reading, Sending, Keepalive)
apache2ctl fullstatus
```

```apache
# /etc/apache2/mods-available/mpm_prefork.conf — Safe memory-bounded tuning (8 GB host, ~80 MB/worker)
<IfModule mpm_prefork_module>
    StartServers            10
    MinSpareServers         10
    MaxSpareServers         20
    ServerLimit             75
    MaxRequestWorkers       75      # 75 * 80 MB = 6 GB max, leaving 2 GB for OS/buffers
    MaxConnectionsPerChild  1000    # Recycle workers periodically to prevent memory bloat
</IfModule>

# /etc/apache2/apache2.conf — Prevent idle browsers from pinning prefork workers
KeepAlive On
MaxKeepAliveRequests 100
KeepAliveTimeout 2
Timeout 30
```

```bash
# 5. Validate Apache config syntax and gracefully reload (or migrate to event MPM + PHP-FPM)
sudo apache2ctl configtest && sudo systemctl reload apache2
```

### 🔍 Command & Flag Breakdown
- `dmesg -T | grep -iE "oom-killer|killed process"`: Prints kernel ring-buffer OOM events with human-readable timestamps (`-T`) to confirm memory exhaustion kills.
- `apache2ctl -M` / `apache2ctl -V`: Lists loaded modules (`-M`) and compiled server parameters (`-V`) to confirm whether `mpm_prefork` and `mod_php` are active.
- `ps -ylC apache2 --sort:rss`: Outputs long format (`-y` omits flags, `-l` includes `RSS` in column 8) for all `apache2` processes (`-C`), sorted by resident memory (`--sort:rss`).
- `apache2ctl fullstatus`: Queries `mod_status` to show live per-worker states (`W` sending, `K` keepalive, `_` waiting).
- `ServerLimit` / `MaxRequestWorkers` / `MaxConnectionsPerChild`: Caps maximum concurrent processes within available RAM and recycles each worker after 1,000 requests to mitigate PHP memory leaks.
- `KeepAliveTimeout 2`: Cuts idle socket retention to 2 seconds so browsers do not pin `prefork` workers between page loads.
- `apache2ctl configtest`: Validates Apache directives before applying a graceful reload (`systemctl reload apache2`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "With `prefork` MPM and `mod_php`, every single concurrent connection—even an idle KeepAlive socket or static image fetch—locks an entire heavy Apache+PHP process in memory. Under a spike, either `KeepAliveTimeout` causes workers to saturate `MaxRequestWorkers` and drop traffic, or `MaxRequestWorkers` is sized above physical RAM and triggers the Linux OOM killer. I triage this by checking the Apache error log for `MaxRequestWorkers` warnings, running `dmesg -T` for OOM events, and measuring actual average worker RSS with `ps` to cap `MaxRequestWorkers` safely within available RAM. Short-term, I lower `KeepAliveTimeout` to 2 seconds and set `MaxConnectionsPerChild`; long-term, I migrate to the `event` MPM paired with `PHP-FPM` so Apache handles thousands of async connections with minimal RAM while PHP-FPM isolates application workers."

---

## 📌 Scenario 3: HAProxy Health-Check Flapping & Sticky Session Imbalance Dropping Live WebSocket / API Traffic

### 🚨 The Production Scenario
An HAProxy Layer-7 load balancer fronting a stateful WebSocket and REST API tier begins marking backend nodes `DOWN` and `UP` every 15 seconds. Clients experience abrupt WebSocket disconnects (`1006 Abnormal Closure`), and a subset of backend servers hits 95% CPU while sibling nodes sit at 15% CPU.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Three interacting HAProxy misconfigurations explain the failure cascade:
1. **Health-Check Flapping & Timeout Coupling:** When `option httpchk` targets an expensive deep health endpoint (e.g., querying a database) with a tight `timeout check` or default `inter 2s`, minor GC pauses or CPU spikes delay the check response beyond `timeout check`. With `fall 3` / `rise 2`, servers oscillate rapidly between `UP` and `DOWN`, tearing down active WebSocket connections or shifting load violently.
2. **Missing `timeout tunnel` for WebSockets:** HAProxy defaults `timeout client` and `timeout server` (often 30s–50s). Without an explicit `timeout tunnel` (e.g., `1h`), idle long-lived WebSocket connections are forcefully terminated by HAProxy once `timeout server` or `timeout client` expires.
3. **Sticky Session Imbalance (`source` / Cookie Persistence) & `maxconn`:** Using `balance source` (client IP hashing) behind corporate NAT gateways or mobile proxies funnels thousands of users onto a single backend node, creating hot spots. Furthermore, when a flapping server recovers, existing sticky clients remain pinned or newly distributed unevenly if `slowstart` and `leastconn` are missing.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Query the HAProxy Runtime Admin Socket (`echo "show stat"` / `show servers state`) to inspect exact health-check failure reasons (`L7TOUT`, `L7STS`, `L4CON`), queue depth, and per-server session distribution.
- Step 2: Inspect `/var/log/haproxy.log` for termination state flags (`sD--`, `cD--`, `SD--`, `SH--`) to distinguish client timeouts, server timeouts, and health-check drops.
- Step 3: Separate lightweight liveness checks (`/healthz` returning `200 OK` immediately) from heavy dependency checks, increase `inter`/`fall`/`rise` thresholds, and add `timeout tunnel 1h` for WebSockets.
- Step 4: Replace IP-based `balance source` with `balance leastconn` + cookie-based persistence (for stateful HTTP) or stateless JWT/Redis pub-sub (for WebSockets), and configure `slowstart` on recovering backends.
- Step 5: Perform a hitless HAProxy reload (`systemctl reload haproxy`) and verify session equilibrium across backends via the stats socket.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Query HAProxy admin stats socket for server health status, check codes, and active sessions
echo "show stat" | sudo socat stdio /run/haproxy/admin.sock | cut -d',' -f1,2,18,37,58,61 | column -t -s','

# 2. Inspect HAProxy logs for exact session termination flags (e.g., cD = client timeout, sD = server timeout)
sudo grep -E "DOWN|UP|sD|cD|503" /var/log/haproxy.log | tail -n 50

# 3. Dynamically inspect or temporarily drain/set weight on a hot backend via runtime socket without reload
echo "show servers state" | sudo socat stdio /run/haproxy/admin.sock
echo "set server ws_backend/app01 weight 50%" | sudo socat stdio /run/haproxy/admin.sock
```

```haproxy
# /etc/haproxy/haproxy.cfg — Stabilized WebSocket & API load balancing
defaults
    mode http
    timeout connect 5s
    timeout client  30s
    timeout server  30s
    timeout tunnel  3600s          # Crucial: prevents HAProxy from killing idle WebSocket connections
    timeout check   3s
    option httplog
    option redispatch              # Reroute to healthy server if target connection fails

backend ws_api_backend
    balance leastconn              # Avoid IP-hash NAT hotspots; balance by active connections
    cookie SERVERID insert indirect nocache
    option httpchk GET /healthz    # Fast shallow liveness check (no heavy DB queries)
    http-check expect status 200
    default-server inter 5s fall 3 rise 3 slowstart 30s maxconn 1000
    server app01 10.0.3.11:8080 check cookie app01
    server app02 10.0.3.12:8080 check cookie app02
    server app03 10.0.3.13:8080 check cookie app03
```

```bash
# 4. Validate HAProxy configuration and reload gracefully (preserving existing sockets)
sudo haproxy -c -f /etc/haproxy/haproxy.cfg && sudo systemctl reload haproxy
```

### 🔍 Command & Flag Breakdown
- `echo "show stat" | sudo socat stdio /run/haproxy/admin.sock`: Queries the HAProxy runtime stats socket via `socat`; `cut -d',' -f1,2,18,37,58,61` extracts proxy name, server, status, last check result, check duration, and active sessions.
- `grep -E "DOWN|UP|sD|cD|503" /var/log/haproxy.log`: Filters HAProxy logs for health transitions and termination flags (`sD` = server timeout, `cD` = client timeout).
- `show servers state` / `set server ... weight 50%`: Inspects live backend state and dynamically adjusts traffic weight over the admin socket with zero reload.
- `timeout tunnel 3600s`: Overrides `timeout client`/`server` after protocol upgrade (`101 Switching Protocols`) so idle WebSockets remain open up to 1 hour.
- `balance leastconn` / `slowstart 30s` / `maxconn 1000`: Routes to the least-loaded node, ramps traffic gradually over 30s after recovery, and queues excess requests safely.
- `haproxy -c -f /etc/haproxy/haproxy.cfg`: Checks configuration file (`-f`) syntax (`-c`) before graceful reload (`systemctl reload haproxy`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "HAProxy health-check flapping and uneven WebSocket load usually stem from coupling heavy dependency checks into `option httpchk`, omitting `timeout tunnel`, and relying on `balance source` behind NAT gateways. I start by querying the HAProxy stats socket with `socat` (`show stat`) to inspect exact L4/L7 check failure codes and checking logs for termination flags like `cD` or `sD`. To stabilize the tier, I switch `httpchk` to a fast shallow `/healthz` endpoint with realistic `inter`, `fall`, and `rise` values, configure `timeout tunnel 3600s` so long-lived WebSockets aren't severed at `timeout server`, move from `balance source` to `leastconn` with `slowstart`, and enforce `maxconn` per backend."
