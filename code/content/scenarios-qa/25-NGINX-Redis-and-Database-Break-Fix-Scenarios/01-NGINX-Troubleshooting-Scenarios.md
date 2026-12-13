# NGINX Troubleshooting Scenarios: Production Break-Fix & Triage

> **Interview Focus:** Real-world NGINX break-fix response, deep HTTP/socket/TLS/SELinux mechanics, exact CLI diagnostics, and crisp candidate verbal pitches.

---

## 📌 Scenario 1: NGINX Fails to Start or Reload After Configuration Change

### 🚨 The Production Scenario
After a developer pushes a new virtual host file to `/etc/nginx/conf.d/` and runs a deployment script, NGINX refuses to reload (`Job for nginx.service failed`). On a secondary node where NGINX was stopped for maintenance, `systemctl start nginx` fails immediately with `nginx: [emerg] bind() to 0.0.0.0:80 failed (98: Address already in use)`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
NGINX enforces a strict two-phase validation and master-worker lifecycle:
1. **Configuration Syntax / Semantic Failures:** Before spawning or signaling worker processes, the NGINX master process parses `/etc/nginx/nginx.conf` and all `include`d files. Missing semicolons, unknown directives, duplicate `upstream` names, or nonexistent SSL certificate paths cause `nginx -t` to exit non-zero and abort `systemctl reload nginx` (preserving the old running workers, whereas `restart` leaves the server down).
2. **Port Contention (`EADDRINUSE`, errno 98):** Only one socket can bind to the same `(IP, port)` tuple without `SO_REUSEPORT`. If Apache (`httpd`), Caddy, a Node.js process, or an orphaned NGINX master process already holds `0.0.0.0:80` or `0.0.0.0:443`, the kernel rejects NGINX's `bind()` syscall.
3. **Reload Signal Semantics:** `nginx -s reload` sends `SIGHUP` to the master PID in `/run/nginx.pid`, instructing it to validate the new config, fork new workers bound to the existing listening sockets, and gracefully drain old workers (`SIGQUIT`). If the PID file is missing or stale, `nginx -s reload` fails even when the config is valid.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Validate syntax and file paths without touching the live process using `nginx -t`.
- **Step 2:** Inspect `systemctl status nginx` and `journalctl -xeu nginx` to capture the exact `[emerg]` line, file path, line number, or OS errno (`98: Address already in use`, `13: Permission denied`).
- **Step 3:** If a port conflict exists, enumerate listening TCP sockets and owning PIDs on ports `80` and `443` with `ss -tlnp`.
- **Step 4:** Stop or reconfigure the conflicting daemon (or clean up a rogue process), fix any config errors, re-run `nginx -t`, and apply changes cleanly with `nginx -s reload` (or `systemctl start nginx` if stopped).

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Test NGINX configuration syntax and referenced file paths
sudo nginx -t

# 2. Check systemd service status and detailed journal logs for startup errors
sudo systemctl status nginx --no-pager
sudo journalctl -xeu nginx -n 50 --no-pager

# 3. Identify any process already bound to port 80 or 443
sudo ss -tlnp '( sport = :80 or sport = :443 )'

# 4. Stop conflicting service (e.g., Apache httpd) and prevent boot conflict
sudo systemctl stop httpd && sudo systemctl disable httpd

# 5. Re-validate configuration and gracefully reload (or start) NGINX
sudo nginx -t && sudo nginx -s reload
```

### 🔍 Command & Flag Breakdown
- `sudo nginx -t`: Tests the NGINX configuration file for syntax errors and verifies referenced paths (such as SSL certificates) without modifying the running daemon.
- `sudo systemctl status nginx --no-pager`: Displays current unit state, main PID, and recent log lines; `--no-pager` prints output directly to stdout without invoking `less`.
- `sudo journalctl -xeu nginx -n 50 --no-pager`: Queries systemd logs; `-x` adds explanatory catalog text, `-e` jumps to the end of the journal, `-u nginx` filters to the `nginx` unit, `-n 50` limits to the last 50 lines, and `--no-pager` disables paging.
- `sudo ss -tlnp '( sport = :80 or sport = :443 )'`: Lists listening sockets; `-t` filters TCP sockets, `-l` shows only listening sockets, `-n` disables DNS/service name resolution (faster, shows numeric ports), `-p` shows the owning process name and PID, and the filter restricts output to source ports `80` or `443`.
- `sudo systemctl stop httpd && sudo systemctl disable httpd`: Stops the conflicting `httpd` service immediately (`stop`) and removes its boot symlinks (`disable`) only if `stop` succeeds (`&&`).
- `sudo nginx -t && sudo nginx -s reload`: Re-runs config validation (`-t`) and, only on exit code `0`, sends `-s reload` (`SIGHUP`) to the NGINX master process to gracefully spawn new workers and drain old ones.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When NGINX fails to start or reload, I never blindly run `systemctl restart` because a broken config will take down a live server that might still be serving traffic on old workers. First, I run `nginx -t` to catch syntax errors, missing semicolons, or bad cert paths, and check `journalctl -xeu nginx` for the exact `[emerg]` message. If the error is `Address already in use` on port 80 or 443, I run `ss -tlnp` to find the conflicting PID—often an accidentally enabled `httpd` or orphaned process—stop and disable it, re-verify with `nginx -t`, and finish with a graceful `nginx -s reload`."

---

## 📌 Scenario 2: NGINX Returns `502 Bad Gateway` or `504 Gateway Timeout`

### 🚨 The Production Scenario
Users hitting `https://api.example.com/reports/export` intermittently receive `502 Bad Gateway`, while heavy report exports consistently fail after exactly 60 seconds with `504 Gateway Timeout`. On a newly provisioned RHEL/Rocky Linux host, *every* proxied request immediately returns `502 Bad Gateway` even though the backend app is running locally on `127.0.0.1:8000`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
`502` and `504` look similar to end users, but represent distinct failure phases in NGINX's upstream state machine:
1. **`502 Bad Gateway` (Connection Refused / Reset / SELinux Block):** NGINX failed to establish a TCP connection or received an invalid/prematurely closed HTTP response from the upstream (`Connection refused` when the app crashed or listens on the wrong interface; `upstream prematurely closed connection` on keepalive race). On RHEL/Rocky/CentOS hosts with SELinux in `Enforcing` mode, the `httpd_t` context is denied outbound network connections by default (`Permission denied`), triggering immediate `502`s unless the `httpd_can_network_connect` boolean is enabled.
2. **`504 Gateway Timeout` (Response Read Stall):** NGINX connected to the upstream and transmitted the request, but the upstream did not send response headers or body chunks within `proxy_read_timeout` (default: `60s`), or failed to accept the connection within `proxy_connect_timeout` (default: `60s`).

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Tail `/var/log/nginx/error.log` to distinguish `connect() failed (111: Connection refused)`, `connect() failed (13: Permission denied)` (SELinux), and `upstream timed out (110: Connection timed out)`.
- **Step 2:** Verify the upstream application service is active (`systemctl status app`) and listening on the expected IP/port (`ss -ltnp`).
- **Step 3:** Test direct connectivity to the backend with `curl` from the NGINX host to isolate backend slowness/failure from NGINX proxy rules.
- **Step 4:** On SELinux-enabled hosts, check `getsebool httpd_can_network_connect` and enable it persistently if `Permission denied` appears.
- **Step 5:** Tune `proxy_connect_timeout`, `proxy_send_timeout`, and `proxy_read_timeout` for legitimately slow endpoints, then validate and reload NGINX.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect the last 50 NGINX error log lines for upstream failure reasons
sudo tail -n 50 /var/log/nginx/error.log

# 2. Verify backend service health and confirm its listening IP/port
sudo systemctl status app --no-pager
sudo ss -ltnp | grep 8000

# 3. Check SELinux boolean blocking NGINX outbound proxy connections
getsebool httpd_can_network_connect
sudo setsebool -P httpd_can_network_connect 1
```

```nginx
# /etc/nginx/conf.d/app.conf — Tune proxy timeouts for slow upstream endpoints
location /reports/ {
    proxy_pass http://127.0.0.1:8000;
    proxy_connect_timeout 10s;
    proxy_send_timeout 120s;
    proxy_read_timeout 180s;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

```bash
# 4. Validate updated NGINX timeouts and reload
sudo nginx -t && sudo systemctl reload nginx
```

### 🔍 Command & Flag Breakdown
- `sudo tail -n 50 /var/log/nginx/error.log`: Prints the last 50 lines (`-n 50`) of NGINX's error log to reveal exact upstream errno codes (`111`, `13`, `110`).
- `sudo systemctl status app --no-pager`: Confirms whether the upstream application unit (`app`) is active, crashed, or restarting without paging output.
- `sudo ss -ltnp | grep 8000`: Lists listening (`-l`) TCP (`-t`) sockets with numeric ports (`-n`) and owning PIDs (`-p`), filtered to port `8000` to confirm the app is bound to `127.0.0.1` or `0.0.0.0`.
- `getsebool httpd_can_network_connect`: Reads the current runtime value (`on`/`off`) of the SELinux boolean controlling whether NGINX (`httpd_t`) can open outbound TCP sockets.
- `sudo setsebool -P httpd_can_network_connect 1`: Enables outbound network connections for NGINX (`1`); `-P` writes the change to SELinux policy so it persists across reboots.
- `proxy_connect_timeout 10s;` / `proxy_send_timeout 120s;` / `proxy_read_timeout 180s;`: NGINX directives bounding how long NGINX waits to establish an upstream TCP connection (`10s`), transmit a request write (`120s`), and wait between two successive read operations from the upstream (`180s`, overriding the `60s` default).
- `sudo nginx -t && sudo systemctl reload nginx`: Validates the new timeout configuration (`-t`) and gracefully reloads NGINX workers via systemd.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "I separate `502` and `504` immediately by reading `tail -n 50 /var/log/nginx/error.log`. A `502` means the upstream refused, reset, or dropped the connection—so I verify the app with `systemctl status app` and `ss -ltnp`. On RHEL-based hosts, a `Permission denied` errno 13 in the error log is a classic SELinux trap where `httpd_can_network_connect` is off, which I fix persistently with `setsebool -P httpd_can_network_connect 1`. A `504`, by contrast, means the TCP connection succeeded, but the backend stalled past NGINX's default 60-second `proxy_read_timeout`—so I inspect backend latency or slow DB queries first, and only raise `proxy_read_timeout` on specific endpoints like report exports where long processing is expected."

---

## 📌 Scenario 3: NGINX Returns `403 Forbidden` on Static Assets or SPA Routes

### 🚨 The Production Scenario
After deploying a React Single Page Application (SPA) to `/var/www/frontend/dist`, every request to `https://app.example.com/` or `https://app.example.com/dashboard` returns `403 Forbidden` (`directory index of "/var/www/frontend/dist/" is forbidden` or `Permission denied` in the error log).

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
NGINX returns `403 Forbidden` for three distinct reasons during static file and directory resolution:
1. **Filesystem / Parent Directory Traversal Permissions:** Even if `index.html` is readable (`644`), the NGINX worker user (`www-data` on Debian/Ubuntu, `nginx` on RHEL) must have execute (`+x`) traversal permission on **every** parent directory from `/` down to the web root. If a deploy pipeline created files under `/home/deploy/` (`700`) or set directories to `700`/`644`, `stat()` fails with `EACCES` (`Permission denied`).
2. **Missing Index File with `autoindex off`:** When a request hits a directory `/` and none of the files listed in the `index` directive (e.g., `index.html`) exist—or `index.html` is unreadable—NGINX attempts directory listing; because `autoindex` defaults to `off`, NGINX returns `403 Forbidden`.
3. **Missing `try_files` SPA Fallback:** On client-side routed SPAs (`/dashboard`), if `try_files $uri $uri/ /index.html;` is missing or misconfigured (e.g., ending in `$uri/` when a physical directory matches without an index file), NGINX rejects the directory access with `403` instead of serving `/index.html`.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Check `/var/log/nginx/error.log` for `Permission denied` vs. `directory index of "..." is forbidden`.
- **Step 2:** Trace permissions and ownership of every directory component in the path using `namei -l`.
- **Step 3:** Confirm `index.html` exists in the `root` directory and fix directory (`755`) and file (`644`) permissions and ownership (`www-data:www-data` or `nginx:nginx`).
- **Step 4:** Configure `index index.html;` and `try_files $uri $uri/ /index.html;` in the `location /` block, then validate and reload NGINX.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect every path component's permissions and ownership from / down to index.html
namei -l /var/www/frontend/dist/index.html

# 2. Check the active NGINX worker user in nginx.conf
grep -E "^user\s" /etc/nginx/nginx.conf

# 3. Fix ownership and apply safe directory (755) and file (644) permissions
sudo chown -R www-data:www-data /var/www/frontend/dist
sudo find /var/www/frontend/dist -type d -exec chmod 755 {} +
sudo find /var/www/frontend/dist -type f -exec chmod 644 {} +
```

```nginx
# /etc/nginx/conf.d/spa.conf — Static SPA routing with autoindex disabled
server {
    listen 80;
    server_name app.example.com;
    root /var/www/frontend/dist;
    index index.html;
    autoindex off;

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

```bash
# 4. Test configuration and reload NGINX
sudo nginx -t && sudo nginx -s reload
```

### 🔍 Command & Flag Breakdown
- `namei -l /var/www/frontend/dist/index.html`: Walks every path segment from `/` to `index.html`; `-l` prints long-listing mode (`rwx` permissions, owner, and group) for each parent directory so missing `+x` traversal bits stand out immediately.
- `grep -E "^user\s" /etc/nginx/nginx.conf`: Uses extended regex (`-E`) to print the `user` directive line, confirming whether workers run as `www-data` or `nginx`.
- `sudo chown -R www-data:www-data /var/www/frontend/dist`: Recursively (`-R`) sets user and group ownership of the build directory to the NGINX worker account.
- `sudo find /var/www/frontend/dist -type d -exec chmod 755 {} +`: Finds all directories (`-type d`) and executes (`-exec ... +` in batched calls) `chmod 755` so NGINX workers can traverse (`x`) and list (`r`) directories without granting write access.
- `sudo find /var/www/frontend/dist -type f -exec chmod 644 {} +`: Finds all regular files (`-type f`) and sets `chmod 644` so NGINX workers can read files without making static assets executable.
- `autoindex off;` / `try_files $uri $uri/ /index.html;`: Keeps directory listings disabled (`autoindex off`) and instructs NGINX to try the exact file (`$uri`), then directory (`$uri/`), and fall back internally to `/index.html` for SPA routes.
- `sudo nginx -t && sudo nginx -s reload`: Validates config syntax (`-t`) and gracefully reloads workers (`-s reload`).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "A `403 Forbidden` on static assets or SPAs usually comes down to either filesystem traversal permissions or missing index/fallback routing. I check `/var/log/nginx/error.log` first, then run `namei -l` on the full file path—because even if `index.html` is `644`, a single parent directory without `+x` for `www-data` or `nginx` blocks traversal. After verifying `755` on directories and `644` on files via `chown` and `chmod`, I make sure `index index.html` exists (since `autoindex off` returns `403` when no index file is found) and configure `try_files $uri $uri/ /index.html;` so client-side SPA routes resolve cleanly to `index.html`."

---

## 📌 Scenario 4: NGINX Rejects File Uploads With `413 Request Entity Too Large`

### 🚨 The Production Scenario
After deploying a profile-photo and PDF attachment upload endpoint (`/api/v1/uploads`), mobile and web users report `413 Request Entity Too Large` for any file larger than 1 MB. Even after a developer adds `client_max_body_size 50m;` to `/etc/nginx/nginx.conf`, 10 MB uploads still fail with `413` on `/api/v1/uploads`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
NGINX evaluates request body limits before proxying payloads upstream:
1. **Default 1 MB Cap:** `client_max_body_size` defaults to `1m`. If `Content-Length` (or streamed chunked size) exceeds this threshold, NGINX short-circuits the request with `413` and logs `client intended to send too large body`.
2. **Directive Inheritance & Override Trap:** `client_max_body_size` can be set in `http`, `server`, or `location` blocks. A more specific `server` or `location` block (often in `/etc/nginx/conf.d/*.conf` or `sites-enabled/*`) overrides an outer `http` block—or another reverse proxy/Ingress in front of NGINX still enforces `1m`.
3. **Disk Buffering Spill (`client_body_buffer_size`):** Request bodies exceeding `client_body_buffer_size` (default `8k` or `16k` depending on platform) are buffered to temporary files on disk (`/var/lib/nginx/body` or `client_body_temp_path`), adding disk I/O latency or failing with `500` if `/var` is full or unwriteable by the worker user.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Confirm the `413` root cause in `/var/log/nginx/error.log` (`client intended to send too large body: X bytes`).
- **Step 2:** Dump the full compiled NGINX configuration across all `include`d files using `nginx -T` to spot conflicting `client_max_body_size` directives in specific `server` or `location` blocks.
- **Step 3:** Set `client_max_body_size` explicitly in the target `location /api/v1/uploads` (or `server`) block—rather than opening a massive limit globally across all routes—and size `client_body_buffer_size` (e.g., `128k` or `1m`) appropriately.
- **Step 4:** Verify `nginx -t`, reload NGINX, and test an upload payload > 1 MB with `curl`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Confirm 413 body-limit errors in the NGINX error log
sudo grep "too large body" /var/log/nginx/error.log | tail -n 20

# 2. Dump the full effective NGINX config and find all client_max_body_size overrides
sudo nginx -T 2>/dev/null | grep -n -E "server_name|location |client_max_body_size|client_body_buffer_size"
```

```nginx
# /etc/nginx/conf.d/uploads.conf — Scoped upload limit and buffer tuning
server {
    listen 443 ssl;
    server_name api.example.com;

    # Keep global limit strict to protect non-upload endpoints
    client_max_body_size 2m;

    location /api/v1/uploads {
        client_max_body_size 50m;       # Override limit only on the upload route
        client_body_buffer_size 512k;   # Buffer larger headers/small files in RAM before spilling to disk
        proxy_pass http://127.0.0.1:8080;
    }
}
```

```bash
# 3. Validate syntax, reload NGINX, and verify with a 5 MB test payload
sudo nginx -t && sudo nginx -s reload
dd if=/dev/zero bs=1M count=5 | curl -i -X POST --data-binary @- https://api.example.com/api/v1/uploads
```

### 🔍 Command & Flag Breakdown
- `sudo grep "too large body" /var/log/nginx/error.log | tail -n 20`: Searches NGINX error logs for body-size rejection entries and prints the 20 most recent occurrences (`-n 20`).
- `sudo nginx -T 2>/dev/null | grep -n -E "server_name|location |client_max_body_size|client_body_buffer_size"`: `-T` tests and dumps the entire resolved NGINX configuration across all `include`d files; `2>/dev/null` suppresses stderr status lines; `grep -n -E` prints line numbers (`-n`) matching any of the extended regex (`-E`) block/body directives.
- `client_max_body_size 50m;` / `client_body_buffer_size 512k;`: Allows up to 50 MB request bodies solely on `/api/v1/uploads` while holding up to 512 KB in worker memory before writing temporary files to `client_body_temp_path`.
- `sudo nginx -t && sudo nginx -s reload`: Checks configuration validity (`-t`) and gracefully reloads (`-s reload`) NGINX workers.
- `dd if=/dev/zero bs=1M count=5 | curl -i -X POST --data-binary @- https://api.example.com/api/v1/uploads`: Generates a 5 MB stream (`bs=1M count=5`) from `/dev/zero` and pipes it via stdin (`@-`) as raw binary (`--data-binary`) in a `POST` (`-X POST`) request while printing response headers (`-i`) to confirm `413` is resolved.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "NGINX defaults `client_max_body_size` to `1m`, so any larger upload triggers `413 Request Entity Too Large` before touching the backend. When a change appears ignored, I run `nginx -T` to inspect the full merged configuration—often a more specific `server` or `location` block (or a downstream Ingress) is overriding the `http`-level setting. Instead of raising `client_max_body_size` globally, which increases DoS exposure, I scope `client_max_body_size 50m` to the specific upload `location`, tune `client_body_buffer_size` to reduce unnecessary disk temp-file spills, validate with `nginx -t`, and reload gracefully."

---

## 📌 Scenario 5: NGINX HTTPS Fails With Certificate Chain Error (`ERR_CERT_AUTHORITY_INVALID` / Expired TLS)

### 🚨 The Production Scenario
Following a manual TLS certificate renewal, `curl` and Chrome reject `https://portal.example.com` with `ERR_CERT_AUTHORITY_INVALID` (`unable to verify the first certificate` in OpenSSL), even though the browser shows the leaf certificate is valid for another 89 days. Meanwhile, another subdomain fails with `ERR_CERT_DATE_INVALID` because Let's Encrypt's automated renewal silently failed.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
TLS handshakes fail on two common NGINX certificate lifecycle issues:
1. **Incomplete Certificate Chain (`cert.pem` vs. `fullchain.pem`):** Modern browsers and CLI clients (`curl`, Go, Python) trust root CAs, not intermediate CAs, unless sent by the server during the TLS handshake (or cached via AIA). Configuring `ssl_certificate` with `cert.pem` (only the leaf certificate) instead of `fullchain.pem` (leaf + intermediate CA chain) causes non-browser clients and fresh browsers to fail with `unable to verify the first certificate` / `ERR_CERT_AUTHORITY_INVALID`.
2. **Stale Reload or Broken Auto-Renewal (`certbot renew`):** Even when `certbot` renews certs on disk, NGINX caches TLS certificates in worker memory at startup/reload; without a `--deploy-hook "systemctl reload nginx"`, NGINX keeps serving the expired certificate. Additionally, firewall changes blocking port `80` (`HTTP-01` challenge) or misconfigured `webroot` paths cause `certbot renew` to fail silently.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- **Step 1:** Probe the live TLS handshake and inspect the returned certificate chain and expiry dates using `openssl s_client`.
- **Step 2:** Inspect `ssl_certificate` and `ssl_certificate_key` directives via `nginx -T` to check whether `cert.pem` was referenced instead of `fullchain.pem`.
- **Step 3:** Verify local certificate files and expiry dates with `certbot certificates` (or `openssl x509 -noout -dates`).
- **Step 4:** Point `ssl_certificate` to `fullchain.pem`, test renewal with `certbot renew --dry-run` (or run live renewal with a reload hook), and reload NGINX.

### 💻 Exact Diagnostic & Remediation Commands
```bash
# 1. Inspect the live TLS certificate chain, subject/issuer, and validity dates
openssl s_client -connect portal.example.com:443 -servername portal.example.com -showcerts </dev/null 2>/dev/null | openssl x509 -noout -subject -issuer -dates

# 2. Verify active ssl_certificate directives across all NGINX configs
sudo nginx -T 2>/dev/null | grep -E "server_name|ssl_certificate"

# 3. Inspect Certbot-managed certificate paths and expiration status
sudo certbot certificates
```

```nginx
# /etc/nginx/conf.d/portal-ssl.conf — Use fullchain.pem (leaf + intermediates), NOT cert.pem
server {
    listen 443 ssl http2;
    server_name portal.example.com;

    ssl_certificate     /etc/letsencrypt/live/portal.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/portal.example.com/privkey.pem;
}
```

```bash
# 4. Dry-run renewal, then renew with NGINX reload hook and verify chain depth
sudo certbot renew --dry-run
sudo certbot renew --deploy-hook "nginx -t && systemctl reload nginx"
```

### 🔍 Command & Flag Breakdown
- `openssl s_client -connect portal.example.com:443 -servername portal.example.com -showcerts </dev/null 2>/dev/null`: Opens a TLS connection (`-connect`) using SNI (`-servername`) so the right virtual host cert is returned, prints all certificates in the chain (`-showcerts`), and closes immediately (`</dev/null`).
- `openssl x509 -noout -subject -issuer -dates`: Parses the returned X.509 certificate, suppresses PEM output (`-noout`), and prints the leaf `-subject`, signing `-issuer`, and `notBefore`/`notAfter` `-dates`.
- `sudo nginx -T 2>/dev/null | grep -E "server_name|ssl_certificate"`: Dumps the active NGINX configuration (`-T`) and filters for `server_name` and `ssl_certificate` lines to catch `cert.pem` misconfigurations.
- `sudo certbot certificates`: Lists all Certbot-managed certificates, domains covered, expiry countdown, and exact `fullchain.pem`/`privkey.pem` paths.
- `sudo certbot renew --dry-run`: Simulates renewal against Let's Encrypt staging servers without modifying live certs to verify `HTTP-01`/`DNS-01` challenge health.
- `sudo certbot renew --deploy-hook "nginx -t && systemctl reload nginx"`: Renews expiring certificates and executes `--deploy-hook` only when a certificate is actually renewed, ensuring NGINX loads the updated cert into memory gracefully.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a site throws `ERR_CERT_AUTHORITY_INVALID` despite a newly issued leaf cert, it is almost always a missing intermediate chain—someone pointed `ssl_certificate` at `cert.pem` instead of `fullchain.pem`. I run `openssl s_client -connect host:443 -servername host -showcerts` to inspect the actual chain and dates served over the wire, then check `nginx -T` for the `ssl_certificate` path. If it's an expired cert, I check `certbot certificates`, run `certbot renew --dry-run` to catch blocked port-80 ACME challenges, and always pair renewal with a `--deploy-hook` that runs `nginx -t && systemctl reload nginx` so NGINX workers don't keep serving the old certificate from memory."
