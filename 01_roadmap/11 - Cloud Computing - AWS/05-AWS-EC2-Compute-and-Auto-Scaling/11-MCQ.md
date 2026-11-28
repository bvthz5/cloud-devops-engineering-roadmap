# 11 - Multiple Choice Practice Questions: EC2, EBS, ELB & Auto Scaling

> **Exam Alignment:** AWS Certified Solutions Architect – Associate (SAA-C03) & AWS Certified SysOps Administrator (SOA-C02).

---

### Q1. What happens to data stored on an EC2 Instance Store (NVMe) volume when the EC2 instance is STOPPED?
- [x] A) Data is lost permanently
- [ ] B) Data is automatically backed up to Amazon S3
- [ ] C) Data is persisted until the instance is started again
- [ ] D) Data is automatically migrated to an EBS volume
> **Explanation:** Instance Store storage is physically attached ephemeral storage. Data survives a normal OS **Reboot**, but **Stopping, Hibernating, or Terminating** the instance permanently erases all Instance Store data.

---

### Q2. A database running on a 500 GB `gp2` EBS volume needs to double its IOPS to 6,000 IOPS without increasing disk size and while reducing storage costs. What is the BEST action?
- [ ] A) Resize `gp2` to 2,000 GB
- [x] B) Modify the volume online from `gp2` to **`gp3`** and provision 6,000 IOPS independently of size
- [ ] C) Migrate to `st1` Throughput Optimized HDD
- [ ] D) Copy the database to an Instance Store volume
> **Explanation:** `gp3` decouples IOPS (up to 16,000) and throughput (up to 1,000 MB/s) from storage size, costs 20% less per GB than `gp2`, and supports zero-downtime live modification.

---

### Q3. An enterprise requires a single shared EBS volume to be simultaneously mounted read/write by 6 Nitro EC2 instances running a clustered filesystem (GFS2) inside `us-east-1a`. Which EBS volume type supports EBS Multi-Attach?
- [ ] A) `gp3`
- [ ] B) `st1`
- [x] C) `io2` (Provisioned IOPS SSD)
- [ ] D) `sc1`
> **Explanation:** **EBS Multi-Attach** is supported exclusively on **Provisioned IOPS SSD (`io2` / `io1`)** volumes attached to up to 16 Nitro instances in the **same Availability Zone** using a cluster-aware filesystem.

---

### Q4. An Auto Scaling Group launches a new EC2 instance with a 4-minute User Data bootstrap script, but immediately marks the instance unhealthy and terminates it after 60 seconds in an endless loop. Which setting should be increased?
- [ ] A) ALB Deregistration Delay
- [x] B) Auto Scaling Group **Health Check Grace Period**
- [ ] C) EBS Volume IOPS
- [ ] D) EC2 Instance Metadata Hop Limit
> **Explanation:** The ASG **Health Check Grace Period** pauses health-check terminations while new instances finish booting and running User Data. If the app takes 4 minutes to boot, set Grace Period ≥ 300 seconds.

---

### Q5. Which AWS Load Balancer operates at Layer 4 (TCP/UDP), handles millions of requests per second with ultra-low latency, and provides a static IP address per Availability Zone?
- [ ] A) Application Load Balancer (ALB)
- [x] B) Network Load Balancer (NLB)
- [ ] C) Gateway Load Balancer (GWLB)
- [ ] D) Classic Load Balancer (CLB)
> **Explanation:** **NLB** operates at Layer 4 (TCP/UDP/TLS), supports static Elastic IPs per AZ, preserves source client IP, and scales to millions of requests per second with microsecond overhead.

---

### Q6. A security audit discovers that a web application has an SSRF vulnerability that could allow attackers to query `http://169.254.169.254/latest/meta-data/iam/security-credentials/` and steal IAM Role tokens. What is the FASTEST AWS configuration to neutralize this attack?
- [ ] A) Delete the EC2 Security Group outbound rules
- [x] B) Enforce **IMDSv2 (`HttpTokens = required`)** on the EC2 instances and Launch Templates
- [ ] C) Switch from `gp3` to `io2` storage
- [ ] D) Move the EC2 instance to a Cluster Placement Group
> **Explanation:** **IMDSv2** requires a session-oriented `PUT` request with custom headers to obtain a token before any metadata `GET` works—blocking standard SSRF `GET` exploits completely.

---

### Q7. Which EC2 Placement Group should be used for a 60-node Apache Kafka / HDFS cluster so large groups of brokers sit on isolated hardware racks across Availability Zones?
- [ ] A) Cluster Placement Group
- [ ] B) Spread Placement Group
- [x] C) Partition Placement Group
- [ ] D) Dedicated Host Group
> **Explanation:** **Spread** is limited to max 7 instances per AZ, and **Cluster** puts nodes on the same rack. **Partition Placement Groups** support hundreds of instances spread across up to 7 hardware-isolated rack partitions per AZ—built specifically for Kafka, HDFS, and Cassandra.

---

### Q8. An EC2 instance in `us-east-1a` fails its **System Status Check** (`1/2 checks passed`), indicating an underlying AWS physical host hardware issue. What is the fastest manual recovery step?
- [ ] A) Reboot the instance inside Linux (`sudo reboot`)
- [x] B) **Stop and Start** the EC2 instance so AWS migrates it onto healthy physical host hardware
- [ ] C) Detach and reattach the Internet Gateway
- [ ] D) Create a new Security Group
> **Explanation:** Rebooting keeps the instance on the **same impaired physical host**. **Stopping and Starting** (or EC2 Auto Recovery) migrates the instance to a fresh healthy host server!

---

### Q9. Which EBS volume type CANNOT be used as a boot (root OS) volume for an EC2 instance?
- [ ] A) `gp3`
- [ ] B) `gp2`
- [ ] C) `io2`
- [x] D) `st1` (Throughput Optimized HDD) and `sc1` (Cold HDD)
> **Explanation:** Only SSD-backed volumes (`gp3`, `gp2`, `io1`, `io2`) and legacy `standard` magnetic volumes can be boot volumes. **`st1` and `sc1` HDD volumes are strictly non-bootable data volumes**.

---

### Q10. A company wants to eliminate 6-minute cold-start scaling delays on an Auto Scaling Group running heavy Java microservices without paying full 24/7 EC2 compute costs for idle standby instances. Which ASG feature solves this?
- [ ] A) Spot Fleet Allocation
- [x] B) **EC2 Auto Scaling Warm Pools** (pre-initialized instances kept in `Stopped` state)
- [ ] C) Cluster Placement Groups
- [ ] D) EBS Snapshot Archive
> **Explanation:** **Auto Scaling Warm Pools** pre-boot and initialize instances, then keep them in a **`Stopped`** state (paying only for EBS storage, `$0` compute!). When scale-out triggers, starting a pre-warmed instance takes ~30–45 seconds instead of 6 minutes.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
