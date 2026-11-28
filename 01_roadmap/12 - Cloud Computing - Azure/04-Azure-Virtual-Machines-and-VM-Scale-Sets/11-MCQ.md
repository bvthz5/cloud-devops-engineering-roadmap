# 11 - MCQ: Azure Virtual Machines, Managed Disks, VMSS & Load Balancing

> **Focus:** AZ-104 & AZ-305 exam-grade questions testing VM SKUs, compute lifecycle billing, Managed Disks & caching, Availability Sets vs. Availability Zones, VMSS Flexible Orchestration, Load Balancer, and Application Gateway WAF v2.

---

### Question 1
An engineer logs into an Ubuntu Azure VM via SSH and runs `sudo poweroff`. The VM status in Azure Portal changes to **`Stopped`**. What happens to hourly compute billing?
- A) Compute billing drops to \$0 immediately
- B) Compute billing **continues** because the VM is still allocated on the physical host; you must run `az vm deallocate` or click **Stop** in Azure Portal to stop compute charges
- C) Compute billing drops by 50%
- D) Azure automatically deletes the VM after 30 minutes

### Question 2
Which Azure VM size includes BOTH **Premium SSD support** AND a **local ephemeral Temporary Disk** on the physical host?
- A) `Standard_D4_v5`
- B) `Standard_D4s_v5`
- C) `Standard_D4ds_v5`
- D) `Standard_A4_v2`

### Question 3
You are designing a high-IOPS PostgreSQL database on an Azure VM. What is the **recommended Azure Host Caching** configuration for the **Data Disk** vs. the **Transaction Log (WAL) Disk**?
- A) `ReadWrite` for Data Disk; `ReadWrite` for Log Disk
- B) `ReadOnly` for Data Disk; `None` for Log Disk
- C) `None` for Data Disk; `ReadWrite` for Log Disk
- D) Host Caching cannot be configured on Managed Disks

### Question 4
You need a 256 GB database data disk requiring **20,000 IOPS** and **500 MB/s throughput**, with the ability to dynamically adjust IOPS during month-end batch runs without detaching the disk or paying for 4 TB of unused capacity. Which disk tier should you choose?
- A) Standard SSD (`E15`)
- B) Premium SSD v1 (`P15`)
- C) **Premium SSD v2** (decouples capacity, IOPS, and throughput!)
- D) Ephemeral OS Disk

### Question 5
What is the Azure uptime SLA for **2 or more VMs deployed across different Availability Zones** within the same region?
- A) `99.9%`
- B) `99.95%`
- C) `99.99%`
- D) `99.999%`

### Question 6
You attempt to add an existing running production VM into an **Availability Set** to protect against rack failures. What happens?
- A) You can move the VM into an Availability Set online with zero downtime
- B) You must simply restart the VM inside the Portal
- C) You **cannot** move an existing VM into an Availability Set; you must delete the VM resource (retaining its Managed Disks) and recreate it inside the Availability Set (or migrate to VMSS Flexible)
- D) Availability Sets are only supported for Windows VMs

### Question 7
A stateless web tier running on VMSS needs **fastest possible scale-out boot times**, **sub-millisecond OS read latency**, and **\$0 OS disk storage costs**. Which disk feature satisfies all three requirements?
- A) Ultra Disk as OS Disk
- B) **Ephemeral OS Disk**
- C) Standard HDD LRS
- D) Azure Files SMB Mount

### Question 8
After attaching a new 64 GB Managed Data Disk to a Linux VM, what is the safest `/etc/fstab` practice to guarantee the VM still boots even if the disk is detached or SCSI letters shift?
- A) Mount by `/dev/sdc1` with `defaults`
- B) Mount by **`UUID=<blkid-uuid>`** with **`defaults,nofail`**
- C) Mount onto `/mnt` (temporary disk mount point)
- D) Avoid `/etc/fstab` and remount manually after every reboot

### Question 9
Your web application requires **TLS termination**, **URL path-based routing** (`/images/*` → Pool A, `/api/*` → Pool B), and **OWASP Top 10 Web Application Firewall (WAF)** protection within a single Azure Region. Which service should you deploy?
- A) Azure Standard Load Balancer
- B) **Azure Application Gateway (`WAF_v2`)**
- C) Azure Traffic Manager
- D) Azure NAT Gateway

### Question 10
A team deploys 4 Linux VMs behind an **Internal Standard Load Balancer** (`10.10.2.10`). Immediately afterward, `apt update` fails on all 4 VMs with network timeouts. Why?
- A) Standard Load Balancers block all inbound traffic on port 22
- B) Standard Load Balancer is **Secure-by-Default** — backend VMs have no implicit outbound internet access unless you attach an **Azure NAT Gateway**, Public LB outbound rule, or UDR to Azure Firewall
- C) `apt update` requires Application Gateway v2
- D) Ubuntu blocks outbound traffic behind Load Balancers

### Question 11
Which two hardware-enforced security capabilities are enabled automatically by **Trusted Launch** on Generation 2 Azure VMs?
- A) Azure Bastion and DDoS Protection Standard
- B) **Secure Boot** and **vTPM (Virtual Trusted Platform Module 2.0)**
- C) Disk Striping and Accelerated Networking
- D) Just-In-Time VM Access and Key Vault Soft Delete

### Question 12
Your fault-tolerant batch transcoding pipeline uses **Azure Spot VMs** to save 80% on compute costs. How much advance notice does Azure provide before evicting a Spot VM, and where does your app listen for it?
- A) 5 minutes via Email only
- B) **30 seconds** via the **Azure IMDS Scheduled Events endpoint** (`169.254.169.254/metadata/scheduledevents`)
- C) 24 hours via Azure Advisor
- D) Zero notice; Spot VMs power off with no API signal

---

<details>
<summary><strong>✅ Click to Reveal Answer Key & Explanations</strong></summary>

1. **B) Compute billing continues because the VM is still allocated on the physical host** — OS-level shutdown leaves the VM `Stopped (Allocated)`; always `Deallocate` to halt compute billing.
2. **C) `Standard_D4ds_v5`** — `d` = local ephemeral temporary disk; `s` = Premium SSD capable. (`D4s_v5` lacks a local temp disk!)
3. **B) `ReadOnly` for Data Disk; `None` for Log Disk** — Never use `ReadWrite` caching on transactional databases due to write-back data corruption risk on host crash.
4. **C) Premium SSD v2** — Independently provisions size, IOPS (up to 80,000), and throughput (up to 1,200 MB/s) with online scaling and lower cost than over-provisioning Premium v1.
5. **C) `99.99%`** — Single Premium SSD VM = `99.9%`; Availability Set = `99.95%`; Multi-AZ = `99.99%`.
6. **C) You cannot move an existing VM into an Availability Set** — Availability Set membership is immutable at creation time (recreate VM from existing disks, or adopt modern VMSS Flexible Orchestration).
7. **B) Ephemeral OS Disk** — Stored on local hypervisor SSD cache/temp disk at \$0 storage cost with rapid scale-out/reimage (cannot be deallocated; stateless workloads only).
8. **B) Mount by `UUID=<blkid-uuid>` with `defaults,nofail`** — Prevents Linux emergency-mode boot failures if SCSI device names change or disks are detached.
9. **B) Azure Application Gateway (`WAF_v2`)** — Regional Layer 7 reverse proxy providing SSL offload, URL path/host routing, cookie affinity, and OWASP WAF.
10. **B) Standard Load Balancer is Secure-by-Default** — Attach an **Azure NAT Gateway** to the backend subnet for deterministic, scalable outbound SNAT.
11. **B) Secure Boot and vTPM 2.0** — Protects Gen2 VMs against bootkits, rootkits, and kernel tampering at zero extra cost.
12. **B) 30 seconds via the Azure IMDS Scheduled Events endpoint** — Polling `metadata/scheduledevents` lets workers checkpoint state cleanly before Spot eviction.

</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
