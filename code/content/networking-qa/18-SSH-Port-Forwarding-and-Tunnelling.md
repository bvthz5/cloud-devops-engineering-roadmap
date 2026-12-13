# Chapter 18 — SSH Port Forwarding and Tunnelling

---

## ⚡ Chapter 18: Core Questions & Answers

### Q1. What is SSH tunnelling?

**Difficulty:** Beginner | **Answer:** **SSH tunnelling (SSH port forwarding)** uses an authenticated, encrypted SSH connection as a **secure transport pipe** to wrap arbitrary TCP traffic (such as database queries, internal admin dashboards, Redis, or web traffic) so it can safely cross firewalls, NATs, and untrusted networks without exposing internal ports publicly.

- **Three Modes of SSH Port Forwarding:**
  1. **Local (`-L`):** Forwards a port on your **local laptop** to a destination reachable from the **SSH server**.
  2. **Remote (`-R`):** Forwards a port on the **remote SSH server** back to a service on your **local network**.
  3. **Dynamic (`-D`):** Turns your local SSH client into a **SOCKS5 proxy** routing arbitrary destinations through the SSH server.

---

### Q2. How does local port forwarding (`ssh -L`) work?

**Difficulty:** Beginner | **Answer:** **Local port forwarding (`ssh -L`)** opens a listening TCP port on your **local workstation** and securely forwards all connections sent to that local port through the SSH tunnel to a specified **target host and port** reachable from the remote SSH server.

- **Syntax:** `ssh -L [bind_addr:]local_port:target_host:target_port user@ssh_server`
- **Example (Access a Remote Internal Service Locally):**
  ```bash
  # Forward localhost:8080 -> internal Grafana (10.0.2.30:3000) via bastion
  ssh -N -L 8080:10.0.2.30:3000 ops@bastion.example.com
  ```
  - Now opening `http://localhost:8080` in your browser routes encrypted through `bastion.example.com` straight to `10.0.2.30:3000`!
  - `-N` tells SSH not to open an interactive shell (tunnel only).

```text
[Browser → localhost:8080] ═══(Encrypted SSH Tunnel)═══► [Bastion] ──► [10.0.2.30:3000]
```

---

### Q3. How does remote port forwarding (`ssh -R`) work?

**Difficulty:** Intermediate | **Answer:** **Remote port forwarding (`ssh -R`)** does the inverse of `-L`: it opens a listening TCP port on the **remote SSH server** and tunnels incoming traffic on that port *backward* across the SSH connection to a service running on your **local machine** (or local LAN).

- **Syntax:** `ssh -R [bind_addr:]remote_port:local_target_host:local_target_port user@ssh_server`
- **Example (Expose Local Webhook/Dev Server via Public Cloud VM):**
  ```bash
  # Remote server port 9000 forwards back to your local app on localhost:3000
  ssh -N -R 9000:localhost:3000 ubuntu@public-vm.example.com
  ```
- **Important `sshd_config` Note:** By default, `-R` binds *only* to `127.0.0.1` on the remote server. To allow external clients to connect to `public-vm.example.com:9000`, set **`GatewayPorts clientspecified`** (or `yes`) in the remote server's `/etc/ssh/sshd_config` and open port `9000` in its firewall.

---

### Q4. How does dynamic port forwarding (`ssh -D`) work?

**Difficulty:** Intermediate | **Answer:** **Dynamic port forwarding (`ssh -D`)** creates a local **SOCKS proxy** listener (e.g., `localhost:1080`) that dynamically routes TCP connections for *any* destination IP/port—and optionally DNS lookups—through the remote SSH server without hardcoding a single destination host/port per tunnel.

- **Command:**
  ```bash
  # Start SOCKS5 proxy on local port 1080
  ssh -N -D 1080 ops@bastion.example.com
  ```
- **Example Usage:** Configure your browser or `curl` to use `socks5h://127.0.0.1:1080` so you can browse multiple internal VPC dashboards (`10.0.1.5`, `10.0.2.12`, `internal.corp`) through one single SSH connection.

---

### Q5. What is an SSH SOCKS proxy and how do you use it?

**Difficulty:** Beginner | **Answer:** A **SOCKS proxy** (specifically **SOCKS5** via `ssh -D`) is a Layer 5 session-level proxy that forwards arbitrary TCP traffic—and, when using **`socks5h://`**, remote DNS resolution—through an SSH bastion, acting like a lightweight per-app VPN for browsers, `curl`, and CLI tools.

- **Using Your SSH SOCKS5 Proxy:**
  ```bash
  # Start the SOCKS5 tunnel on port 1080
  ssh -N -D 127.0.0.1:1080 ops@bastion.example.com

  # Query an internal web/API endpoint (socks5h resolves DNS on the remote side!)
  curl --proxy socks5h://127.0.0.1:1080 http://internal-service.vpc.local:8080/health
  ```
- **`socks5://` vs `socks5h://`:** Always prefer **`socks5h://`** (or enable *"Proxy DNS when using SOCKS v5"* in Firefox) when accessing private internal domains so DNS queries resolve inside the remote private network rather than failing on your local laptop!

---

### Q6. What is reverse SSH tunnelling and when is it used?

**Difficulty:** Intermediate | **Answer:** **Reverse SSH tunnelling** uses **`ssh -R`** so a device sitting behind a strict **corporate NAT, CGNAT, or stateful firewall** (with zero inbound ports allowed) initiates an **outbound** SSH connection to a publicly reachable relay server and exposes its own local SSH port (`22`) back through that tunnel—allowing admins on the relay server to SSH *back into* the firewalled device.

- **Real-World Use Case:** Remote IoT edge gateways, field Raspberry Pis on cellular networks, or support diagnostics behind customer NATs.
- **Example:**
  ```bash
  # Run on the firewalled internal device (exposes its port 22 on relay's localhost:2222)
  ssh -N -R 2222:localhost:22 relayuser@public-relay.example.com

  # From the relay server, connect back into the firewalled device:
  ssh -p 2222 localuser@127.0.0.1
  ```
- *(In production, pair reverse tunnels with `autossh` or `systemd` restart policies and restricted SSH keys, as attackers also abuse unauthorized reverse tunnels for C2 bypass—monitor outbound port 22 and disable `AllowTcpForwarding` on sensitive hosts.)*

---

### Q7. How do you use SSH tunnels for secure database access?

**Difficulty:** Beginner | **Answer:** Production databases (**PostgreSQL `:5432`, MySQL `:3306`, Redis `:6379`**) should never be exposed to the public Internet. Using **local SSH port forwarding (`ssh -L`)**, engineers temporarily map a local port on their laptop through a hardened bastion directly to the private database endpoint so tools like `psql`, DBeaver, or `pgAdmin` connect securely over encrypted SSH.

```bash
# Forward local port 15432 -> private RDS Postgres endpoint (5432) via bastion
ssh -N -L 15432:prod-rds.internal.rds.amazonaws.com:5432 ops@bastion.example.com

# Connect locally in a second terminal (client sees localhost:15432)
psql -h 127.0.0.1 -p 15432 -U app_readonly -d prod_db
```

- **Why Use a Different Local Port (`15432`)?** Avoids conflicting with a local PostgreSQL instance already running on `localhost:5432`, and visually reminds you that you are connected to production!

---

### Q8. How do you troubleshoot SSH tunnel issues?

**Difficulty:** Intermediate | **Answer:** SSH tunnel failures typically stem from **`AllowTcpForwarding` disabled on the server**, **local port already in use**, **target host/port unreachable from the SSH server**, or **binding to `127.0.0.1` instead of `0.0.0.0`**.

- **5-Step Tunnel Diagnostic Checklist:**
  1. **Check Verbose SSH Logs (`-v`):** Look for `channel X: open failed: administratively prohibited` (server has `AllowTcpForwarding no`) or `Connection refused` (target service down).
     ```bash
     ssh -v -N -L 15432:10.0.2.50:5432 ops@bastion
     ```
  2. **Verify Local Port Binding:** Confirm your laptop's forwarded port is actually listening and not blocked by another process (`Address already in use`).
     ```bash
     ss -tulnp | grep 15432
     ```
  3. **Test Target Reachability Directly From the SSH Server:** Remember `-L` target addresses are resolved and connected *from the SSH server's perspective*!
     ```bash
     ssh ops@bastion "nc -vz 10.0.2.50 5432"
     ```
  4. **Check `GatewayPorts` for Remote `-R` Tunnels:** If external hosts cannot reach a `-R` port, confirm `GatewayPorts yes` (or `clientspecified`) is enabled on the remote `sshd_config` and allowed in its firewall.
  5. **Keep Idle Tunnels Alive:** Add `-o ServerAliveInterval=60 -o ExitOnForwardFailure=yes` so broken tunnels fail loudly instead of hanging silently.
