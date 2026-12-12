# 11 — Multiple Choice Assessment: DevOps Tools & Ports

### Question 1
Which TCP port does `kube-apiserver` listen on by default?
- [ ] A) `2379`
- [x] B) `6443`
- [ ] C) `10250`
- [ ] D) `8080`

<details>
<summary>Explanation</summary>
The Kubernetes API server listens on port `6443` over HTTPS. Port `2379` is `etcd` client traffic, and `10250` is the worker `kubelet` API.
</details>

---

### Question 2
Which two ports are used by OpenTelemetry Collector (OTLP) for gRPC and HTTP ingestion respectively?
- [ ] A) `9090` and `9093`
- [ ] B) `3100` and `3000`
- [x] C) `4317` (gRPC) and `4318` (HTTP)
- [ ] D) `9200` and `9300`

<details>
<summary>Explanation</summary>
OTLP uses `4317` for gRPC telemetry streams and `4318` for HTTP/protobuf or HTTP/JSON payloads.
</details>

---

### Question 3
Which port pair is used by `etcd` for client API requests and peer-to-peer Raft consensus?
- [x] A) `2379` (client) and `2380` (peer)
- [ ] B) `2375` and `2376`
- [ ] C) `10257` and `10259`
- [ ] D) `5672` and `15672`

<details>
<summary>Explanation</summary>
`etcd` serves client gRPC traffic (`kube-apiserver`) on `2379` and peer Raft replication between `etcd` cluster members on `2380`.
</details>

---

### Question 4
Which port does Prometheus Node Exporter expose host-level Linux metrics on?
- [ ] A) `9090`
- [ ] B) `9093`
- [x] C) `9100`
- [ ] D) `19999`

<details>
<summary>Explanation</summary>
Prometheus Server runs on `9090`, Alertmanager on `9093`, Node Exporter on `9100`, and Netdata on `19999`.
</details>

---

### Question 5
Which command lists all active listening TCP/UDP sockets along with their owning PIDs and process names on modern Linux?
- [x] A) `sudo ss -tulpn`
- [ ] B) `lsblk -f`
- [ ] C) `findmnt`
- [ ] D) `df -hT`

<details>
<summary>Explanation</summary>
`ss -tulpn` (`-t` TCP, `-u` UDP, `-l` listening, `-p` process, `-n` numeric ports) is the modern `iproute2` replacement for `netstat`.
</details>
