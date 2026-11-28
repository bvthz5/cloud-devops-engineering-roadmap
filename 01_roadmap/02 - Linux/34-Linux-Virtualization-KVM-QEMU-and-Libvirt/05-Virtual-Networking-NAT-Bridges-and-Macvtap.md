# 05 — Virtual Networking: NAT, Bridges, and Macvtap

Virtual networking determines how guest VMs communicate with each other, with the KVM host, and with external corporate or internet networks. Libvirt and the Linux kernel provide five major virtual networking models, ranging from zero-config local NAT to wire-speed hardware SR-IOV.

---

## 1. The Five KVM Virtual Networking Models

```text
  [1] NAT (virbr0)                  [2] Linux Bridge (br0)             [3] Macvtap / SR-IOV
+-------+  +-------+              +-------+  +-------+               +-------+  +-------+
| VM 1  |  | VM 2  |              | VM 1  |  | VM 2  |               | VM 1  |  | VM 2  |
+---+---+  +---+---+              +---+---+  +---+---+               +---+---+  +---+---+
    | vnet0    | vnet1                | vnet0    | vnet1                 |macvtap0  |VF 0 (PCI)
+---v----------v---+              +---v----------v---+               +---v----------v---+
| virbr0 (192.168. |              |  br0 (L2 Switch) |               | Physical NIC     |
| 122.1) + dnsmasq |              +--------+---------+               | (eth0 / PF)      |
+--------+---------+                       |                         +--------+---------+
         | iptables/nftables               |                                  |
         | MASQUERADE (L3)        +--------v---------+                        v
+--------v---------+              | Physical NIC     |                 External Switch
| Physical NIC     |              | (eth0 - no IP!)  |               (Note: macvtap VEPA/
| (eth0: 10.0.1.5) |              +--------+---------+                Bridge blocks host
+--------+---------+                       v                          <-> guest traffic!)
         v                          External Switch
  External Network               (VMs get LAN IPs directly)
```

### Architecture Comparison

| Model | OSI Layer | External Inbound Access? | Host <-> VM Traffic? | Performance | Best Fit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Default NAT (`virbr0`)** | L3 (NAT + `dnsmasq`) | Only via port forwarding | Yes | Good | Developer workstations, isolated test labs |
| **Linux Bridge (`br0`)** | L2 (Software Switch) | Yes (VMs sit directly on LAN) | Yes | Very Good | Production on-prem KVM servers, homelabs, VLAN trunking |
| **Macvtap (`bridge`/`vepa`)** | L2 (Kernel Sub-interface) | Yes | **No** (without external hairpin switch) | Higher (bypasses bridge) | Simple bare-metal exposure when host doesn't talk to VMs |
| **Open vSwitch (OVS)** | L2/L3 + SDN (VXLAN/Geneve) | Yes | Yes | Very Good (DPDK = extreme) | OpenStack Neutron, multi-tenant SDN overlays, QoS/sFlow |
| **SR-IOV (PCIe VFs)** | Hardware L2 (NIC Silicon) | Yes | Via switch/hairpin | **Line Rate (10–100 Gbps)** | Telco NFV, HFT, high-throughput packet processing |

---

## 2. Default NAT Network (`virbr0`) & `virsh net-*` Management

Out of the box, libvirt creates a virtual bridge named `virbr0` (`192.168.122.0/24`), launches a dedicated `dnsmasq` instance for DHCP/DNS, and inserts `iptables`/`nftables` `MASQUERADE` rules so VMs can reach the internet through the host's IP.

### Managing Virtual Networks with `virsh`

```bash
# List all libvirt networks (active and inactive)
virsh net-list --all

# Inspect the XML configuration of the default NAT network
virsh net-dumpxml default

# View active DHCP leases handed out by virbr0's dnsmasq
virsh net-dhcp-leases default

# Edit network XML (e.g., to add static DHCP host reservations)
virsh net-edit default

# Start / Autostart / Destroy a libvirt network
virsh net-start default
virsh net-autostart default
```

### Static DHCP Reservation on `virbr0` (Live Update Without Restarting VMs!)

You can pin a VM's MAC address to a fixed IP dynamically using `virsh net-update`:

```bash
# Find the VM's MAC address
virsh domiflist app-node-01

# Bind MAC -> IP immediately (--live) and persistently (--config)
virsh net-update default add ip-dhcp-host \
  "<host mac='52:54:00:aa:bb:cc' name='app-node-01' ip='192.168.122.50'/>" \
  --live --config
```

### Port Forwarding into a NATed VM

Because `virbr0` hides VMs behind NAT, external machines cannot directly reach `192.168.122.50:8080`. You can expose a port via a libvirt QEMU hook (`/etc/libvirt/hooks/qemu`) or `nftables`/`iptables` DNAT:

```bash
# Example iptables DNAT forwarding Host :8080 -> VM 192.168.122.50:80
sudo iptables -I FORWARD -o virbr0 -p tcp -d 192.168.122.50 --dport 80 -j ACCEPT
sudo iptables -t nat -I PREROUTING -p tcp --dport 8080 -j DNAT --to 192.168.122.50:80
```

*(In production, prefer a **Linux Bridge (`br0`)** instead of maintaining brittle NAT port-forwarding rules.)*

---

## 3. Production Bridged Networking (Linux Bridge `br0`)

With a Linux bridge, the host's physical NIC (`enp1s0` / `eth0`) is enslaved into `br0` (the IP moves from `eth0` onto `br0`), and every VM's virtual TAP interface (`vnet0`, `vnet1`) plugs into `br0` like ports on a physical L2 switch. VMs pull IPs directly from your corporate router/DHCP server or use static LAN IPs.

### Configuring `br0` on Ubuntu (Netplan)

```yaml
# /etc/netplan/01-kvm-bridge.yaml
network:
  version: 2
  renderer: networkd
  ethernets:
    enp1s0:
      dhcp4: no
  bridges:
    br0:
      interfaces: [enp1s0]
      addresses: [10.0.10.20/24]
      routes:
        - to: default
          via: 10.0.10.1
      nameservers:
        addresses: [1.1.1.1, 8.8.8.8]
      parameters:
        stp: false
        forward-delay: 0
```
Apply safely with `sudo netplan try` (rolls back automatically in 120s if you lose SSH!).

### Configuring `br0` on RHEL / Rocky / AlmaLinux (`nmcli`)

```bash
# 1. Create the bridge interface
sudo nmcli connection add type bridge con-name br0 ifname br0 \
  ipv4.method manual ipv4.addresses 10.0.10.20/24 ipv4.gateway 10.0.10.1 \
  ipv4.dns "1.1.1.1 8.8.8.8" bridge.stp no

# 2. Attach physical NIC enp1s0 as a bridge slave
sudo nmcli connection add type bridge-slave con-name br0-slave-enp1s0 \
  ifname enp1s0 master br0

# 3. Switch connections cleanly in one command (avoid locking yourself out of SSH!)
sudo nmcli connection down enp1s0; sudo nmcli connection up br0
```

### Registering `br0` as a Named Libvirt Network

```xml
<!-- host-bridge.xml -->
<network>
  <name>host-bridge</name>
  <forward mode="bridge"/>
  <bridge name="br0"/>
</network>
```

```bash
virsh net-define host-bridge.xml
virsh net-start host-bridge
virsh net-autostart host-bridge

# Now attach VMs cleanly via: --network network=host-bridge,model=virtio
```

> **Firewall Caveat (`br_netfilter`):** If Docker or Kubernetes runs on the same KVM host, `net.bridge.bridge-nf-call-iptables = 1` forces bridged VM frames through the host's `iptables` `FORWARD` chain, silently dropping VM packets! Either set `net.bridge.bridge-nf-call-iptables = 0` or explicitly allow traffic on `br0`.

---

## 4. Macvtap, Open vSwitch (OVS), and SR-IOV

### Macvtap (Direct Attachment)
Macvtap attaches a VM's virtual NIC directly to a physical host NIC (`eth0`) without creating a Linux bridge.
- **Modes:** `bridge` (VMs on the same NIC can talk directly), `vepa` (all traffic goes out to the physical switch), `private` (full VM isolation).
- **Classic Gotcha:** By kernel design, the **host cannot ping or SSH into macvtap VMs** attached to the same physical NIC (and vice versa), unless the upstream switch supports reflective relay (hairpin mode) or you add a second management NIC.

### Open vSwitch (OVS)
Open vSwitch replaces standard Linux bridges with a programmable, OpenFlow-capable virtual switch supporting:
- **VLAN tagging per VM port** (`<vlan><tag id='100'/></vlan>`).
- **Overlay tunnels** (VXLAN, Geneve, GRE) for spanning L2 networks across dozens of KVM hosts (used by OpenStack Neutron and OVN).
- **OVS-DPDK** with `vhost-user` for kernel-bypass packet forwarding.

### SR-IOV (Single Root I/O Virtualization)
Supported by enterprise NICs (Intel E810/X710, NVIDIA Mellanox ConnectX-6/7), SR-IOV slices one physical NIC (**Physical Function / PF**) into up to 64–256 independent hardware PCIe **Virtual Functions (VFs)**. Each VF is passed straight to a VM via **VFIO + IOMMU (VT-d/AMD-Vi)**, bypassing QEMU, Linux bridges, and `vhost-net` entirely.

```bash
# Create 4 SR-IOV Virtual Functions on physical NIC ens1f0
echo 4 | sudo tee /sys/class/net/ens1f0/device/sriov_numvfs
lspci | grep -i "Virtual Function"
```
**Trade-off:** Near-zero latency and 100 Gbps line-rate throughput, but **live migration becomes complex** (requires bonding a VirtIO failover NIC alongside the VF).

---

## 5. Multi-Queue `virtio-net` Tuning for High Throughput

For standard VirtIO NICs on high-bandwidth VMs (>10 Gbps), enable **multi-queue `vhost-net`** so packet processing scales across multiple vCPUs instead of bottlenecking on a single CPU core:

```xml
<interface type='bridge'>
  <source bridge='br0'/>
  <model type='virtio'/>
  <driver name='vhost' queues='4'/>
</interface>
```
Inside the guest, activate all 4 queues:
```bash
sudo ethtool -L eth0 combined 4
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 04 - Libvirt, virsh, and VM Lifecycle Management](./04-Libvirt-virsh-and-VM-Lifecycle-Management.md) | [Index](../../../README.md) | [06 - VM Storage Pools, Snapshots, and Live Migration →](./06-VM-Storage-Pools-Snapshots-and-Live-Migration.md) |
