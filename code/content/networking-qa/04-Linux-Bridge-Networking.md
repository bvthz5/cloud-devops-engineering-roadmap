# Chapter 04 — Linux Bridge Networking

---

## ⚡ Chapter 04: Core Questions & Answers

### Q1. What is a network bridge?

**Difficulty:** Beginner | **Answer:** A **network bridge** is a **Layer 2 (Data Link)** networking component—implemented either in hardware or inside an OS kernel—that joins two or more network interfaces (physical NICs, virtual `veth` pairs, or `tap` interfaces) into a **single shared Layer 2 broadcast domain** and forwards Ethernet frames between them based on MAC addresses.

- **How It Works:**
  - A bridge operates transparently at Layer 2 without requiring IP addresses on the bridged member ports.
  - It inspects Ethernet **Source MAC** addresses to learn which member port hosts which device, and forwards frames to the destination port (or floods unknown/broadcast frames to all other bridged ports).
- **Primary Use Cases:** Connecting Virtual Machines (KVM/QEMU), Linux containers (Docker `bridge`, Podman, LXC), and Kubernetes pod `veth` interfaces to each other and to the host's physical network.

---

### Q2. What is the difference between a bridge and a switch?

**Difficulty:** Beginner | **Answer:** Functionally, both a **network bridge** and a **Layer 2 switch** forward Ethernet frames using MAC address tables within the same Layer 2 broadcast domain. The difference lies in **implementation, port density, and performance**: traditional bridges are software-based with few ports, whereas switches are dedicated multi-port ASIC hardware appliances.

| Dimension | Network Bridge (e.g., Linux Bridge) | Layer 2 Network Switch |
| :--- | :--- | :--- |
| **OSI Layer** | Layer 2 (Data Link) | Layer 2 (Data Link; L3 on managed L3 switches) |
| **Implementation** | Software in OS kernel (CPU-processed) | Dedicated hardware **ASICs** (wire-speed) |
| **Port Count** | Typically 2 to dozens of virtual/physical ports | 8, 24, 48, or 100+ physical ports |
| **Forwarding Speed** | Bound by host CPU & kernel packet path | Hardware line rate (microsecond latency) |
| **Primary Use Case** | Connecting VMs (`tap`) and containers (`veth`) inside a Linux host | Connecting physical servers, racks, and access endpoints in a LAN/DC |

---

### Q3. How does Linux bridge architecture work internally?

**Difficulty:** Intermediate | **Answer:** A **Linux bridge** (`bridge` kernel module) acts as a **virtual Layer 2 switch inside the Linux kernel**. Virtual interfaces (`veth`, `tap`) and/or physical NICs (`eth0`) are enslaved (attached) as bridge ports, while the bridge device itself (`br0` or `docker0`) can also hold a host IP address acting as the local gateway.

- **Key Architectural Mechanics:**
  1. **Master–Port Relationship:** Enslaved interfaces (`veth0`, `vnet0`, `eth0`) lose their independent Layer 3 role and become Layer 2 switch ports under the master bridge (`br0`).
  2. **FDB (Forwarding Database):** The kernel maintains a dynamic MAC learning table (`bridge fdb show`) mapping MAC addresses to specific bridge ports.
  3. **STP & Netfilter Integration:** Supports Spanning Tree Protocol (`stp_state`) to prevent switching loops, VLAN filtering (`vlan_filtering`), and optional `iptables`/`nftables` inspection via `br_netfilter`.
  4. **Local Host Gateway Role:** When the bridge interface `br0` is assigned an IP (e.g., `172.17.0.1/16`), packets from containers addressed to external networks arrive at `br0`, enter the Linux host IP routing stack (`Layer 3`), and get NATed (`MASQUERADE`) out `eth0`.

```text
[Container 1] ──(veth1)──┐
                         ├──► [ Linux Bridge: br0 (172.17.0.1) ] ──► Host IP Routing / NAT ──► [eth0]
[Container 2] ──(veth2)──┘        (Kernel L2 Switch + FDB)
```

---

### Q4. How do you create a Linux bridge?

**Difficulty:** Beginner | **Answer:** On modern Linux distributions, you create and manage a Linux bridge using the **`iproute2`** (`ip link`) suite (replacing the deprecated `bridge-utils` / `brctl` command), or persistently via **Netplan**, **NetworkManager (`nmcli`)**, or **systemd-networkd**.

- **Imperative Creation with `ip link`:**
  ```bash
  # 1. Create a new bridge interface named br0
  sudo ip link add name br0 type bridge

  # 2. (Optional) Assign a gateway IP address to the bridge
  sudo ip addr add 192.168.100.1/24 dev br0

  # 3. Bring the bridge interface UP
  sudo ip link set dev br0 up

  # 4. Verify bridge status
  ip link show type bridge
  ```
- **Persistent Creation with NetworkManager (`nmcli`):**
  ```bash
  sudo nmcli connection add type bridge con-name br0 ifname br0 ipv4.addresses 192.168.100.1/24 ipv4.method manual
  sudo nmcli connection up br0
  ```

---

### Q5. How do you connect interfaces to a Linux bridge?

**Difficulty:** Beginner | **Answer:** You attach physical NICs, virtual `veth` endpoints, or VM `tap` devices to a Linux bridge by setting the bridge as their **`master`** via `ip link set <iface> master <bridge>`, then bringing both the port and bridge `UP`.

- **Connecting a `veth` Pair (Container/Namespace Example):**
  ```bash
  # Create a veth pair (veth-ns inside namespace, veth-host on host)
  sudo ip link add veth-host type veth peer name veth-ns

  # Attach the host-side veth endpoint to bridge br0 and bring it UP
  sudo ip link set veth-host master br0
  sudo ip link set veth-host up

  # Verify all ports attached to br0
  bridge link show dev br0
  ```
- **Connecting a Physical NIC (Caution on Remote SSH!):**
  - If you attach a physical NIC (`eth0`) to `br0`, move any host IP address from `eth0` onto `br0` inside a single atomic script or `nmcli`/Netplan config—otherwise removing `eth0`'s IP directly over SSH drops your session immediately.
  ```bash
  # Detach an interface from a bridge
  sudo ip link set veth-host nomaster
  ```

---

### Q6. How does bridge mode work in virtual machines?

**Difficulty:** Intermediate | **Answer:** In hypervisors like **KVM/QEMU (`libvirt`)**, **VMware**, and **VirtualBox**, **bridge mode** connects each VM's virtual NIC (`tap`/`vnet` device) directly to a Linux bridge enslaved to the host's physical NIC, making the VM appear as a **first-class physical peer on the external LAN**.

- **Key Characteristics of VM Bridged Mode:**
  1. **Direct LAN Identity:** The VM receives its own IP address from the *external LAN router/DHCP server* (on the same subnet as the host, e.g., `192.168.1.x`), and exposes its own unique MAC address.
  2. **No Double NAT:** External hosts on the LAN can reach the VM directly by its LAN IP without port-forwarding rules.
  3. **Contrast with VM NAT Mode:** In NAT mode (`virbr0`), VMs sit on a private host-only subnet (e.g., `192.168.122.0/24`) hidden behind host IP masquerading, so external machines cannot initiate direct connections to VMs without port forwarding.

```text
Physical LAN Router (192.168.1.1)
        │
  [Host NIC: eth0] ◄──(No IP; bridged)──► [ Linux Bridge: br0 (192.168.1.10) ]
                                              ├── vnet0 ──► [ VM 1 (192.168.1.11) ]
                                              └── vnet1 ──► [ VM 2 (192.168.1.12) ]
```

---

### Q7. How does bridge networking work in Docker?

**Difficulty:** Intermediate | **Answer:** By default, Docker creates a Linux kernel bridge named **`docker0`** (typically `172.17.0.1/16`) or custom **user-defined bridge networks** (`docker network create`). Each container gets an isolated network namespace with an `eth0` interface linked to a host-side **`veth*` pair** plugged into that bridge.

- **How Packet Flow Works:**
  - **Container-to-Container (Same Bridge):** Traffic flows directly at Layer 2 across the Linux bridge (`docker0` or custom bridge) between `veth` pairs without leaving the host.
  - **DNS Resolution:** On **user-defined bridges**, Docker runs an embedded DNS server at **`127.0.0.11`** so containers can resolve each other by container name (the legacy default `docker0` bridge does *not* provide automatic name DNS).
  - **Container-to-Internet (Outbound):** Traffic exits the container to the bridge gateway IP, where Linux `iptables`/`nftables` **`MASQUERADE` (SNAT)** rewrites the source IP to the host's external IP.
  - **External-to-Container (Inbound `-p 8080:80`):** Docker adds `DNAT` rules forwarding host port `8080` to the container's bridge IP port `80`.

```bash
# Inspect Docker bridge interfaces and veth bindings on the host
docker network ls
ip link show master docker0
```

---

### Q8. How do you troubleshoot Linux bridge networking issues?

**Difficulty:** Intermediate | **Answer:** Troubleshooting a Linux bridge requires checking **Layer 1/2 interface link state**, **MAC learning (`bridge fdb`)**, **kernel IP forwarding & firewall (`iptables`/`nftables`)**, and **live packet flow (`tcpdump`)** step by step.

- **Systematic 5-Step Bridge Diagnostic Checklist:**
  1. **Check Bridge & Port Link States:** Ensure both the bridge (`br0`) and every enslaved `veth`/`tap` port are `UP` (state `UNKNOWN` or `UP`, not `DOWN`).
     ```bash
     ip -br link show type bridge
     bridge link show
     ```
  2. **Inspect the Forwarding Database (FDB):** Verify the bridge has learned the expected MAC addresses on the expected ports.
     ```bash
     bridge fdb show br br0
     ```
  3. **Verify IP Forwarding & NAT (If Acting as Gateway):** Ensure `net.ipv4.ip_forward = 1` and `MASQUERADE` rules exist for outbound traffic.
     ```bash
     sysctl net.ipv4.ip_forward
     sudo iptables -t nat -L POSTROUTING -n -v
     ```
  4. **Check `br_netfilter` / Firewall Drops:** If `br_netfilter` is loaded, bridged Layer 2 frames pass through host `iptables`/`nftables` `FORWARD` chains—ensure `FORWARD` policy isn't silently dropping bridged packets!
     ```bash
     sudo iptables -L FORWARD -n -v
     ```
  5. **Trace Live Packets Across Ports:** Run `tcpdump` simultaneously on the member `veth`, the bridge `br0`, and the uplink `eth0` to pinpoint where ARP or IP packets stop.
     ```bash
     sudo tcpdump -i br0 -n -e arp or icmp
     ```
