<div align="center">

# 09. Docker Networking — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 08. Volumes & Storage](./08_Volumes_and_Persistent_Storage.md) | [➡️ Next: 10. Docker Compose](./10_Docker_Compose.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **CNM Architecture** | Container Network Model (`Sandbox` / network namespace, `Endpoint` / `veth` pair, `Network` / `docker0` Linux bridge) |
| **Bridge Networking & DNS** | Default `bridge` (`docker0`) vs User-Defined `bridge`, embedded DNS (`127.0.0.11`), `--network-alias`, deprecated `--link` |
| **Specialized Network Drivers** | `host` (shared host stack, zero NAT), `none` (loopback `lo` isolation), `overlay` (VXLAN multi-host), `macvlan` & `ipvlan` |
| **Port Publishing & Host Access** | `EXPOSE` vs `-p` / `-P`, `127.0.0.1` loopback binding trap, `iptables` NAT, `--add-host=host.docker.internal:host-gateway` |
| **Network CLI & Multi-Homing** | `docker network ls\|create\|inspect\|connect\|disconnect\|rm\|prune`, `--internal`, cross-network proxy isolation |

---

## 📊 Docker Network Drivers Comparison Table

| Network Driver | Scope | Built-in DNS (`127.0.0.11`) | Isolation & NAT | Primary Docker Use Case |
|:---|:---:|:---:|:---|:---|
| **`bridge` (default `docker0`)** | Single Host | ❌ No (IP only) | Shared default bridge + `iptables` NAT | Quick ad-hoc single-container runs when `--network` is omitted |
| **`bridge` (user-defined)** | Single Host | ✅ Yes (Name & Alias) | Dedicated Linux bridge per stack + NAT | **Recommended default** for multi-container apps on one host |
| **`host`** | Single Host | Uses Host `/etc/resolv.conf` | ❌ Zero isolation; shares host netns | Ultra-low-latency workloads or services binding many dynamic ports |
| **`none`** | Single Host | ❌ None | Complete isolation (`lo` loopback only) | Offline batch data processing, cryptographic jobs, security sandboxes |
| **`overlay`** | Multi-Host | ✅ Yes (Name & Alias) | VXLAN UDP `4789` tunnel (+ optional IPsec) | Multi-host container communication across Docker Swarm nodes |
| **`macvlan` / `ipvlan`** | Physical LAN | External LAN DNS | Direct L2 MAC (`macvlan`) or L3 IP (`ipvlan`) | Legacy apps needing routable physical LAN IPs without port NAT |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is the Container Network Model (CNM) in Docker?

**Difficulty:** Beginner | **Answer:** The **[Container Network Model (CNM)](https://docs.docker.com/engine/network/)** is Docker's networking architecture built via `libnetwork` around three core abstractions: **Sandbox** (isolated container network stack), **Endpoint** (virtual network interface), and **Network** (virtual switch connecting endpoints).

### Q2. Which network driver does Docker assign by default if `--network` is omitted?

**Difficulty:** Beginner | **Answer:** Docker attaches the container to the default **[`bridge`](https://docs.docker.com/engine/network/drivers/bridge/)** network (backed on Linux by the virtual bridge interface **`docker0`**, typically on `172.17.0.0/16`), unless overridden with `--network`.

### Q3. What is the IP address of Docker's embedded DNS server on user-defined networks?

**Difficulty:** Beginner | **Answer:** Docker runs an **[embedded DNS resolver](https://docs.docker.com/engine/network/#dns-services)** listening at **`127.0.0.11`** inside every container attached to a user-defined network, automatically resolving container names and network aliases to container IPs.

### Q4. What is the difference between `EXPOSE` in a `Dockerfile` and `-p` (`--publish`) in `docker run`?

**Difficulty:** Beginner | **Answer:** **[`EXPOSE`](https://docs.docker.com/reference/dockerfile/#expose)** is metadata documenting which port the containerized app listens on without opening any host port, whereas **[`-p HOST:CONTAINER`](https://docs.docker.com/engine/network/#published-ports)** creates actual host `iptables`/socket rules exposing that port externally.

### Q5. What does the `none` network driver do, and when should you use it?

**Difficulty:** Beginner | **Answer:** Running `--network none` assigns the container its own network namespace containing **only** the local loopback interface (`lo` / `127.0.0.1`) with **[zero external or inter-container connectivity](https://docs.docker.com/engine/network/drivers/none/)**, ideal for offline file conversion or high-security batch jobs.

### Q6. Why is the `--link` flag deprecated in modern Docker?

**Difficulty:** Beginner | **Answer:** Legacy **[`--link`](https://docs.docker.com/engine/network/links/)** injected static `/etc/hosts` entries and leaked environment variables that broke whenever a target container restarted with a new IP; **user-defined bridge networks** replace it cleanly with dynamic DNS resolution.

### Q7. Which command removes all unused custom Docker networks at once?

**Difficulty:** Beginner | **Answer:** Run **[`docker network prune`](https://docs.docker.com/reference/cli/docker/network/prune/)** (add `-f` to skip confirmation) to delete all user-defined networks not currently referenced by any running or stopped container, while leaving built-in `bridge`, `host`, and `none` intact.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. Explain the three building blocks of Docker's Container Network Model (CNM) on Linux.

**Difficulty:** Beginner | **Answer:** Docker implements the **[Container Network Model](https://docs.docker.com/engine/network/)** using three components: a **Sandbox** (Linux network namespace isolating interfaces, routing tables, and `iptables`), an **Endpoint** (one half of a Linux `veth` virtual ethernet pair), and a **Network** (a Linux bridge such as `docker0` or VXLAN switch).

- **Technical Explanation:** When a bridged container starts, Docker creates an isolated network namespace, places one end of a `veth` cable inside the container as `eth0`, and plugs the peer `vethxxxxxx` end into the host's Linux bridge. Traffic between sibling containers crosses this virtual switch in kernel memory without leaving the host.
- **Important Interview Points:** Map each CNM term directly to its Linux primitive (`Sandbox` = `netns`, `Endpoint` = `veth` pair, `Network` = Linux `bridge`); avoid confusing CNM (Docker) with CNI.

```bash
# Inspect Linux bridge and host-side veth endpoints attached to containers
ip addr show docker0
```

### Q9. How do two containers on the same Docker host communicate with each other?

**Difficulty:** Beginner | **Answer:** Create a **[user-defined bridge network](https://docs.docker.com/engine/network/tutorials/standalone/#use-user-defined-bridge-networks)** (`docker network create app-net`), attach both containers with `--network app-net`, and connect using the target **container name** and its **internal container port** (for example, `http://redis:6379`).

- **Technical Explanation:** Containers on the same user-defined bridge sit in the same Layer 2 broadcast domain and query Docker's embedded DNS (`127.0.0.11`) to resolve container names to current private IPs. Neither container needs `-p` port publishing on the host simply to talk to a sibling container on the same bridge.
- **Important Interview Points:** Emphasize using container names over ephemeral container IPs, and highlight that inter-container traffic uses the *container port*, never a mapped host port.

```bash
# Create custom bridge and connect api -> redis by container name
docker network create app-net
docker run -d --name redis --network app-net redis:7-alpine
docker run --rm --network app-net curlimages/curl -s telnet://redis:6379
```

### Q10. How do you expose a container service externally to clients outside the Docker host?

**Difficulty:** Beginner | **Answer:** Publish the container's listening port to the Docker host using **[`-p <host_port>:<container_port>`](https://docs.docker.com/engine/network/#published-ports)** (explicit mapping) or **`-P`** (`--publish-all`, mapping every `EXPOSE`-d port to an ephemeral host port).

- **Technical Explanation:** By default, `-p 8080:80` binds `0.0.0.0:8080` on **all** host network interfaces (`eth0`, Wi-Fi, `lo`), forwarding incoming TCP packets to port `80` inside the container. To restrict access strictly to the host machine itself (for example, behind a host Nginx proxy), bind explicitly to loopback: `-p 127.0.0.1:8080:80`.
- **Important Interview Points:** Always note the security risk of bare `-p 5432:5432` exposing databases on `0.0.0.0` (bypassing `ufw` via Docker's `iptables` NAT rules) when `127.0.0.1:5432:5432` was intended.

```bash
# Expose port 80 publicly on 8080, vs binding Postgres strictly to host loopback
docker run -d --name web -p 8080:80 nginx:1.27-alpine
docker run -d --name db -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=secret postgres:16
```

### Q11. Compare the `bridge` network driver and the `host` network driver.

**Difficulty:** Beginner | **Answer:** A **[`bridge`](https://docs.docker.com/engine/network/drivers/bridge/)** network isolates each container inside its own network namespace with a private IP and NAT port mapping, whereas the **[`host`](https://docs.docker.com/engine/network/drivers/host/)** driver (`--network host`) removes network isolation so the container shares the Linux host's network namespace directly.

- **Technical Explanation:** On `--network host`, an app listening on port `80` inside the container immediately binds port `80` on the host's physical IP with zero `veth` or `iptables` NAT translation overhead. Consequently, two `--network host` containers cannot both listen on port `80`, and any `-p` flags are ignored.
- **Important Interview Points:** Use `bridge` by default for port isolation and multi-container DNS; reserve `host` on Linux for ultra-high-throughput packet workloads or monitoring agents inspecting host interfaces.

```bash
# Run Nginx sharing the Linux host's network stack directly on port 80
docker run -d --name host-web --network host nginx:1.27-alpine
```

### Q12. Explain the essential `docker network` CLI commands for managing Docker networks.

**Difficulty:** Beginner | **Answer:** The **[`docker network`](https://docs.docker.com/reference/cli/docker/network/)** subcommands handle the complete network lifecycle: **`ls`** lists networks, **`create`** defines custom networks, **`inspect`** dumps subnet/gateway/attached container JSON, **`connect`/`disconnect`** attach or detach containers live, and **`rm`/`prune`** clean up unused networks.

- **Technical Explanation:** `docker network inspect <net>` is the primary diagnostic command in interviews because its `"Containers"` map shows every attached container's name, MAC address, and IPv4/IPv6 assignment in one place. Docker refuses `docker network rm` if any active endpoint is still connected.
- **Important Interview Points:** Know that built-in networks (`bridge`, `host`, `none`) cannot be removed with `rm` or `prune`.

```bash
# Lifecycle: list, create with custom CIDR, inspect endpoints, and remove
docker network ls
docker network create --driver bridge --subnet 172.28.0.0/16 backend-net
docker network inspect backend-net
docker network rm backend-net
```

### Q13. How do you connect an already running container to an existing network without restarting it?

**Difficulty:** Beginner | **Answer:** Run **[`docker network connect <network> <container>`](https://docs.docker.com/reference/cli/docker/network/connect/)** to hot-plug a new virtual network interface (`eth1`, `eth2`, etc.) into the running container immediately with zero downtime.

- **Technical Explanation:** Docker dynamically creates a new `veth` pair, injects one endpoint into the live container's network namespace, and registers its container name (plus any `--alias`) in the target network's embedded DNS. Conversely, `docker network disconnect <network> <container>` detaches it cleanly on the fly (applicable to user-defined networks).
- **Important Interview Points:** Highlight that live hot-plugging without recreating the container works cleanly on user-defined networks, whereas the legacy default `bridge` lacks DNS updates.

```bash
# Attach running container 'api' to 'monitoring-net' with a custom alias, then detach
docker network connect --alias metrics-target monitoring-net api
docker network disconnect monitoring-net api
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. What are the exact differences between the default `bridge` (`docker0`) and a user-defined `bridge` network?

**Difficulty:** Intermediate | **Answer:** Unlike the default `bridge` (`docker0`), a **[user-defined bridge](https://docs.docker.com/engine/network/drivers/bridge/#differences-between-user-defined-bridges-and-the-default-bridge)** provides **automatic DNS resolution** by container name/alias (`127.0.0.11`), **network-level isolation** per application stack, **live `connect`/`disconnect`** without container recreation, and customizable subnet/MTU settings.

- **Technical Explanation:** Every container run without `--network` lands together on `docker0`, allowing unrelated containers to probe each other by IP while ironically lacking built-in name resolution. Creating `docker network create payment-net` builds a dedicated Linux bridge (`br-<id>`) blocked from other custom bridges by kernel `iptables` isolation rules.
- **Important Interview Points:** This is one of the top 3 Docker networking questions—always list automatic DNS (`127.0.0.11`), stack isolation, and live hot-attach (`docker network connect`).

```bash
# Default bridge fails hostname lookup; user-defined bridge resolves names automatically
docker network create demo-net
docker run -d --name cache --network demo-net redis:7-alpine
docker run --rm --network demo-net alpine ping -c 2 cache
```

### Q15. How does Docker's embedded DNS server (`127.0.0.11`) resolve container names and external domains?

**Difficulty:** Intermediate | **Answer:** On user-defined networks, Docker mounts a container `/etc/resolv.conf` pointing `nameserver` to **`127.0.0.11`**, where container-namespace `iptables` NAT rules transparently redirect port `53` queries to `dockerd`'s **[embedded DNS engine](https://docs.docker.com/engine/network/#dns-services)**.

- **Technical Explanation:** When an application queries `db`, the embedded DNS checks the calling container's attached custom networks; if `db` shares a network, Docker immediately returns `db`'s private IP. If the domain is external (such as `registry-1.docker.io`), `dockerd` forwards the query upstream to the DNS servers configured on the Linux host (or `--dns`).
- **Important Interview Points:** Explain why `/etc/resolv.conf` always shows `127.0.0.11` on custom networks even when `--dns 8.8.8.8` is passed (`8.8.8.8` becomes `dockerd`'s upstream forwarder).

```bash
# Inspect /etc/resolv.conf and NAT port-53 redirection inside a custom-network container
docker run --rm --network demo-net alpine cat /etc/resolv.conf
# nameserver 127.0.0.11
# options ndots:0
```

### Q16. What are network aliases (`--network-alias`), and how are they used in Docker?

**Difficulty:** Intermediate | **Answer:** **[`--network-alias`](https://docs.docker.com/reference/cli/docker/container/run/#network-alias)** registers one or more additional DNS hostnames for a container scoped strictly to a specific user-defined network, decoupling how client containers address a service from its unique `--name`.

- **Technical Explanation:** Because container `--name` must be globally unique on a Docker host (`api-v1`, `api-v2`), both containers can join `app-net` with `--network-alias api`. Queries to `api` on `127.0.0.11` return DNS A-records for all healthy matching containers (enabling basic client-side DNS round-robin or seamless blue/green swaps).
- **Important Interview Points:** Note that aliases are *network-scoped*: the same container can answer as `db-primary` on `app-net` and `postgres-target` on `backup-net`.

```bash
# Register two uniquely named containers under one shared DNS alias 'search-svc'
docker run -d --name search-1 --network demo-net --network-alias search-svc nginx:1.27-alpine
docker run -d --name search-2 --network demo-net --network-alias search-svc nginx:1.27-alpine
```

### Q17. How can a container reach a database or service running directly on the Linux Docker host?

**Difficulty:** Intermediate | **Answer:** Pass **`--add-host=host.docker.internal:host-gateway`** in `docker run` so the container resolves `host.docker.internal` to the Docker bridge gateway IP on Linux, and ensure the host service listens on `0.0.0.0` or the `docker0` interface IP (not solely `127.0.0.1`).

- **Technical Explanation:** Inside a bridged container, `localhost` (`127.0.0.1`) refers strictly to the **container's own isolated network namespace**, never the host OS. Docker Engine (`20.10+`) supports the special `host-gateway` token on Linux to inject `/etc/hosts` dynamically with the host's internal bridge gateway IP (`172.17.0.1`), matching Docker Desktop's built-in `host.docker.internal`.
- **Important Interview Points:** Mention both halves of the solution: `--add-host=host.docker.internal:host-gateway` on the container **and** checking host service bind address + host firewall (`ufw`/`iptables`) rules allowing traffic from the bridge subnet.

```bash
# Allow a Linux container to reach a service listening on port 9200 of the Docker host
docker run --rm --add-host=host.docker.internal:host-gateway \
  curlimages/curl -s http://host.docker.internal:9200
```

### Q18. How should containers on two separate custom networks communicate securely when required?

**Difficulty:** Intermediate | **Answer:** Docker blocks direct routing between separate user-defined bridges by design; to bridge only an authorized tier, **multi-home** the intermediary container (such as a reverse proxy or API server) onto **both** networks using `docker network connect`.

- **Technical Explanation:** In a 3-tier setup (`nginx` -> `api` -> `postgres`), attach `nginx` to `frontend-net`, `postgres` to `backend-net`, and `api` to **both** `frontend-net` and `backend-net` (giving `api` both `eth0` and `eth1`). `nginx` can reach `api`, and `api` can reach `postgres`, while `nginx` remains completely isolated from `postgres` at Layer 3.
- **Important Interview Points:** Never bridge all tiers onto one flat network when least-privilege multi-homing isolates the database cleanly.

```bash
# Multi-home 'api' across frontend-net and backend-net while keeping 'db' isolated
docker network create frontend-net && docker network create backend-net
docker run -d --name db --network backend-net -e POSTGRES_PASSWORD=pw postgres:16
docker run -d --name api --network frontend-net my-api:1.0
docker network connect backend-net api
```

### Q19. What happens under the hood on Linux (`iptables` and `docker-proxy`) when you publish `-p 8080:80`?

**Difficulty:** Intermediate | **Answer:** When `-p 8080:80` is published, `dockerd` programs **`iptables` `PREROUTING`/`OUTPUT` `DNAT` rules** in the `DOCKER` chain to rewrite destination `host:8080` packets to `<container_ip>:80`, supplemented by a userland `docker-proxy` listener when hair-pin/loopback routing requires it.

- **Technical Explanation:** External packets arriving on the Linux host hit kernel netfilter `DNAT` directly at wire speed without copying bytes through user space. For outbound internet connections initiated *from* the container, Docker adds a `POSTROUTING` `MASQUERADE` (SNAT) rule so return packets route back to the host and into the container's `eth0`.
- **Important Interview Points:** Knowing `DNAT` (inbound `-p`) vs `MASQUERADE` (outbound internet access) sets strong candidates apart immediately.

```bash
# View Docker's NAT port-forwarding and MASQUERADE rules on a Linux host
sudo iptables -t nat -L DOCKER -n -v
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. Explain the `overlay` network driver and how VXLAN enables multi-host Docker networking.

**Difficulty:** Advanced | **Answer:** The **[`overlay`](https://docs.docker.com/engine/network/drivers/overlay/)** driver creates a distributed virtual Layer 2 network spanning multiple Docker hosts (in Swarm mode or via `--attachable` standalone containers) by encapsulating container Ethernet frames inside **VXLAN UDP packets (port `4789`)**.

- **Technical Explanation:** Participating Docker daemons exchange control-plane membership and service discovery state over TCP/UDP **`7946`**, while actual container-to-container data packets are wrapped in VXLAN headers and sent across the physical host underlay network (`UDP 4789`). Passing `--opt encrypted` adds kernel IPsec (`ESP`) encryption to all VXLAN data traffic between hosts.
- **Important Interview Points:** Memorize the three ports required between Docker hosts for overlay networking: `TCP 2377` (cluster management), `TCP/UDP 7946` (node gossip), and `UDP 4789` (VXLAN data plane), plus `--attachable` for `docker run` containers.

```bash
# Create an encrypted multi-host overlay network allowing standalone containers to attach
docker network create --driver overlay --attachable --opt encrypted prod-overlay
```

### Q21. Compare `macvlan` and `ipvlan` drivers, including the Linux host-to-container communication caveat.

**Difficulty:** Advanced | **Answer:** **[`macvlan`](https://docs.docker.com/engine/network/drivers/macvlan/)** assigns each container a distinct **MAC address** and routable LAN IP on a physical host NIC (`eth0`), whereas **[`ipvlan`](https://docs.docker.com/engine/network/drivers/ipvlan/)** shares the parent host NIC's single MAC address across containers while assigning distinct IPs.

- **Technical Explanation:** `macvlan` makes containers appear as physical bare-metal hosts on the upstream switch, avoiding NAT completely, though switch port-security or cloud virtual NICs often drop unknown MACs—making `ipvlan` (`l2` or `l3` mode) safer in restricted environments. Crucially, the Linux kernel intentionally blocks a `macvlan` child container from talking directly to its own parent host `eth0` IP unless you create a dedicated `macvlan` shim subinterface on the host.
- **Important Interview Points:** Mentioning both switch promiscuous/MAC-limit constraints (favoring `ipvlan`) and the parent-host communication restriction on `macvlan` proves deep Linux Docker mastery.

```bash
# Create a macvlan network bound to physical interface eth0 on the corporate VLAN
docker network create -d macvlan \
  --subnet=192.168.10.0/24 --gateway=192.168.10.1 \
  -o parent=eth0 corp-lan
```

### Q22. How do `--internal` networks and the `DOCKER-USER` `iptables` chain harden Docker network security?

**Difficulty:** Advanced | **Answer:** Creating a network with **`docker network create --internal`** omits the default gateway/NAT `MASQUERADE` rules so attached containers have **zero outbound internet or host access**, while the **[`DOCKER-USER`](https://docs.docker.com/engine/network/packet-filtering-firewalls/#restrict-connections-to-the-docker-host)** `iptables` chain lets administrators enforce custom packet filters that `dockerd` never overwrites.

- **Technical Explanation:** Standard Linux host firewalls (`ufw`/`INPUT` chain) are frequently bypassed by `-p` published ports because Docker routes forwarded container packets through the `FORWARD` chain before `INPUT`. Kernel netfilter evaluates `DOCKER-USER` *first* inside `FORWARD`, making it the authoritative place on Linux to whitelist source IPs allowed to reach published container ports.
- **Important Interview Points:** Combine `--internal` for backend database/cache networks (preventing data exfiltration even if compromised) with `DOCKER-USER` for ingress IP filtering.

```bash
# Create an air-gapped internal bridge network with zero outbound internet routing
docker network create --internal isolated-db-net
```

### Q23. Why can Docker's default subnet (`172.17.0.0/16`) break corporate VPN routing, and how do you fix it in `daemon.json`?

**Difficulty:** Advanced | **Answer:** When `docker0` (`172.17.0.0/16`) or auto-allocated custom bridges (`172.18.0.0/16`+) overlap with private corporate intranet or VPN CIDRs, the Linux host's local routing table hijacks corporate traffic into the Docker bridge; configuring **`bip`** and **`default-address-pools`** in `/etc/docker/daemon.json` relocates Docker to non-conflicting CIDRs.

- **Technical Explanation:** `"bip"` sets the exact bridge IP/prefix for `docker0` (for example, `"198.18.0.1/24"` or `"10.250.0.1/24"`), while `"default-address-pools"` defines the global CIDR range and slice size (`"size": 24`) carved out whenever `docker network create` or `docker compose up` creates new bridges. Restarting `dockerd` and recreating stale bridges resolves the route collision permanently.
- **Important Interview Points:** Remember `"bip"` affects **only** `docker0`, whereas `"default-address-pools"` governs all newly created user-defined and Compose networks.

```json
{
  "bip": "10.250.0.1/24",
  "default-address-pools": [
    { "base": "10.251.0.0/16", "size": 24 }
  ]
}
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q24. Scenario: `docker exec web curl localhost:3000` returns `200 OK` and `-p 3000:3000` is mapped, yet `curl localhost:3000` from the host fails with `Connection reset by peer` or `Empty reply`. Why?

**Difficulty:** Intermediate | **Answer:** The application inside the container is bound strictly to **`127.0.0.1:3000` (loopback)** instead of **`0.0.0.0:3000` (all container interfaces)**, so packets forwarded by Docker's `DNAT` onto the container's `eth0` (`172.x.x.x:3000`) are rejected.

- **Technical Explanation:** Dev servers (Vite, Flask, Gunicorn, FastAPI/Uvicorn, Node/Express) commonly default to binding `127.0.0.1` for local laptop safety. Inside `docker exec`, `curl localhost:3000` hits the container's `lo` interface and succeeds, misleading engineers into blaming Docker port mapping when `ss -tlnp` inside the container shows `127.0.0.1:3000` instead of `0.0.0.0:3000`.
- **Important Interview Points:** Classic real-world Docker interview trap—always verify the app listens on `0.0.0.0` inside the container while optionally restricting host exposure on the *outside* via `-p 127.0.0.1:3000:3000`.

```bash
# Confirm bind address inside container (127.0.0.1 = broken externally; 0.0.0.0 / * = reachable)
docker exec web ss -tlnp
# Fix app startup flag, e.g.: uvicorn main:app --host 0.0.0.0 --port 3000
```

### Q25. Scenario: Two running containers (`api` and `db`) on the same Linux host cannot communicate. Walk through your step-by-step troubleshooting checklist.

**Difficulty:** Intermediate | **Answer:** Inspect both containers' network attachments (`docker inspect`), verify they share a **user-defined bridge** (not just default `bridge` when using hostnames), confirm `api` targets `db`'s **internal container port**, and check container bind addresses and Linux `iptables` (`icc`) rules.

- **Technical Explanation:** Four root causes account for nearly all inter-container failures: (1) `Temporary failure in name resolution` because both sit on default `docker0` where embedded DNS (`127.0.0.11`) is disabled; (2) they sit on two separate custom networks (`app_default` vs `db_default`); (3) `api` connects to `db:5433` (published host port) instead of `db:5432` (internal port); or (4) `"icc": false` disabled inter-container communication on the bridge.
- **Important Interview Points:** Structure your answer clearly from DNS resolution -> shared network membership -> port/bind verification -> firewall/daemon flags.

```bash
# Compare attached networks and private IPs of both containers side by side
docker inspect -f '{{.Name}} -> {{range $k,$v := .NetworkSettings.Networks}}{{$k}} ({{$v.IPAddress}}) {{end}}' api db
```

### Q26. Scenario: A Postgres container runs with `-p 5433:5432` on `app-net`, and a sibling `backend` container on `app-net` fails with `Connection refused` to `db:5433`. Why?

**Difficulty:** Beginner | **Answer:** Port mapping `-p 5433:5432` applies **only** to traffic entering through the **Docker host's network interfaces**; container-to-container traffic inside `app-net` travels directly to the `db` container's `eth0` interface, where Postgres listens on **`5432`**, not `5433`.

- **Technical Explanation:** Sibling containers on a bridge communicate directly over the virtual switch without traversing host `PREROUTING` NAT rules. In fact, if no external client outside Docker needs database access, you should omit `-p 5433:5432` completely and still connect `backend` to `postgres://db:5432/mydb`.
- **Important Interview Points:** Clearly separate *external north-south traffic* (uses host IP + host port `5433`) from *internal east-west bridge traffic* (uses container DNS name `db` + container port `5432`).

```bash
# Correct internal connection string from sibling container on app-net (uses 5432, NOT 5433)
docker run --rm --network app-net postgres:16 pg_isready -h db -p 5432
```

### Q27. Scenario: Containers resolve sibling container names fine, but outbound internet lookups (`curl https://pypi.org`) fail inside every container with `Could not resolve host`. Why?

**Difficulty:** Advanced | **Answer:** Either the Linux host's `/etc/resolv.conf` points only to `127.0.0.53` (`systemd-resolved` stub) without reachable upstream resolvers for `dockerd`, IPv4 kernel forwarding (`net.ipv4.ip_forward=1`) is disabled on the host, or corporate firewall rules block UDP `53` from `docker0`.

- **Technical Explanation:** When `dockerd` sees only loopback nameservers in `/etc/resolv.conf` that cannot be reached from container namespaces, it falls back or fails unless real upstream resolvers exist in `/run/systemd/resolve/resolv.conf` or `"dns"` in `/etc/docker/daemon.json`. Additionally, if `sysctl net.ipv4.ip_forward` equals `0`, Linux drops all NAT-forwarded container packets leaving custom bridges.
- **Important Interview Points:** Always check both `sysctl net.ipv4.ip_forward` (`1`) and upstream DNS configuration (`daemon.json` `"dns": ["1.1.1.1", "8.8.8.8"]` or internal corporate DNS).

```bash
# Verify Linux kernel IPv4 forwarding and test direct IP reachability vs DNS resolution
sysctl net.ipv4.ip_forward
docker run --rm alpine sh -c 'ping -c 1 1.1.1.1 && nslookup pypi.org'
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q28. Why does Docker print `WARNING: Published ports are discarded when using host network mode` with `--network host -p 8080:80`?

**Difficulty:** Beginner | **Answer:** Because **[`--network host`](https://docs.docker.com/engine/network/drivers/host/)** places the container directly inside the Linux host's network namespace without an isolated `eth0` or NAT layer, Docker cannot remap port `8080` to `80`—the container binds directly to whatever port (`80`) the application itself opens.

- **Technical Explanation:** To change the listening port under `--network host`, you must configure the application inside the container itself (for example, changing Nginx's `listen 8080;` directive or setting `PORT=8080`), not `-p`.
- **Important Interview Points:** Mention also that on macOS/Windows Docker Desktop, `--network host` originally shared the hidden Linux VM's stack rather than the host OS unless explicitly enabled in Desktop settings, unlike native Linux Docker Engine.

### Q29. Should you ever hardcode container IP addresses (`172.18.0.3`) in application configs? Why or why not?

**Difficulty:** Beginner | **Answer:** **Never** hardcode dynamic container IP addresses; Docker assigns bridge IPs sequentially at container startup, so stopping, restarting, or recreating containers frequently flips their IPs and breaks hardcoded configs.

- **Technical Explanation:** Relying on **user-defined bridge DNS** (`container_name` or `--network-alias`) lets Docker's embedded DNS (`127.0.0.11`) update IP mappings instantaneously whenever a container is replaced. Static `--ip` assignments are only valid on user-defined networks configured with an explicit `--subnet` for rare legacy software that refuses DNS hostnames.
- **Important Interview Points:** State clearly that even `--ip` is rejected by Docker unless the custom network was created with a user-specified `--subnet`.

### Q30. Summarize the difference between `EXPOSE 80`, `-p 8080:80`, `-p 127.0.0.1:8080:80`, and `-P`.

**Difficulty:** Beginner | **Answer:** **`EXPOSE 80`** documents port `80` in image metadata only; **`-p 8080:80`** publishes container port `80` on **all** host interfaces (`0.0.0.0:8080`); **`-p 127.0.0.1:8080:80`** restricts access strictly to the local host machine; and **`-P`** publishes every `EXPOSE`-d image port onto high-numbered ephemeral host ports.

- **Technical Explanation:** You can inspect active port bindings anytime using `docker port <container>` or the `PORTS` column of `docker ps` (`80/tcp` means exposed internally only, whereas `0.0.0.0:8080->80/tcp` means published externally).
- **Important Interview Points:** Reading `docker ps` port notation (`80/tcp` vs `0.0.0.0:8080->80/tcp` vs `127.0.0.1:8080->80/tcp`) accurately is a classic hands-on screening check.

```bash
# Inspect exact live host-to-container port mappings for a running container
docker port web
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 08. Volumes & Storage](./08_Volumes_and_Persistent_Storage.md) | [➡️ Next: 10. Docker Compose](./10_Docker_Compose.md)

</div>

</div>
