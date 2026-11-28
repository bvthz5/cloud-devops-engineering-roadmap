# 04 — Disk I/O Analysis, Storage Bottlenecks & Benchmarking

Storage I/O latency is orders of magnitude slower than CPU or RAM. A slow disk will cause application threads to block in `D` state, spiking load average and grinding services to a halt.

---

## 1. Deep Dive: `iostat -xz 1`

```bash
iostat -xz 1
```
**Key Metrics to Monitor:**
- **`r/s` and `w/s`:** Read and write IOPS (I/O requests per second).
- **`rMB/s` and `wMB/s`:** Throughput in Megabytes per second.
- **`await`:** The average time (in milliseconds) that I/O requests spent waiting in queue plus being serviced by the hardware.
  - On enterprise NVMe SSDs: `< 1.0 ms`.
  - On cloud SSDs (EBS gp3): `< 5.0 ms`.
  - **If `await > 20 ms`, storage is saturated!**
- **`aqu-sz` (Average Queue Size):** Number of I/O requests queued waiting for service.
- **`%util`:** Percentage of time during which I/O requests were issued to the device. On single-queue spinning HDDs, `%util` near 100% means saturation; on parallel NVMe SSDs, focus on **`await` and `aqu-sz`** because NVMe can serve dozens of concurrent queues even at 100% `%util`.

---

## 2. Identifying Which Process is Saturating Disk (`iotop`)

```bash
# Live display of top I/O consumers (-o = active only, -P = processes, -a = accumulated I/O)
sudo iotop -oPa
```

---

## 3. Storage Benchmarking with `fio` (Flexible I/O Tester)

Never benchmark disks with `dd` alone—`dd` only tests single-threaded sequential writes and often measures **Linux RAM PageCache** instead of real storage! **`fio`** is the industry-standard benchmark used by cloud vendors (AWS EBS, GCP PD, NVMe manufacturers) to measure true **IOPS, throughput (MB/s), and tail latency (`p99` / `p99.9`)**.

```bash
sudo apt-get install -y fio
```

### Critical `fio` Parameters
- `--direct=1`: **Mandatory for accurate disk benchmarks!** Bypasses OS PageCache (`O_DIRECT`) so I/O hits actual storage media.
- `--ioengine=libaio` (or `io_uring` on modern Linux 5.10+): Issues asynchronous parallel I/O requests.
- `--iodepth=32`: Queue depth (number of in-flight I/O operations simultaneously queued per job).
- `--bs=4k` vs `--bs=1m`: `4k` tests database/OLTP **IOPS**; `1m` tests analytics/backup **sequential throughput**.

### Production Benchmark Profiles
```bash
# 1. Random 4K Mixed Read/Write (70% Read / 30% Write — Simulates PostgreSQL/MySQL OLTP!)
fio --name=randrw-4k \
    --filename=/tmp/fio-testfile --size=2G \
    --rw=randrw --rwmixread=70 \
    --bs=4k --direct=1 --ioengine=libaio \
    --iodepth=32 --numjobs=4 --runtime=30 --time_based --group_reporting

# 2. Sequential 1MB Read Throughput (Simulates log scans, backups, video/object streaming)
fio --name=seq-read-1m \
    --filename=/tmp/fio-testfile --size=2G \
    --rw=read --bs=1m --direct=1 --ioengine=libaio \
    --iodepth=16 --numjobs=1 --runtime=30 --time_based --group_reporting

# 3. Synchronous Random 4K Writes (Simulates fsync-heavy WAL / etcd disk latency!)
fio --name=etcd-wal-sync \
    --filename=/tmp/fio-testfile --size=512M \
    --rw=write --bs=4k --direct=1 --fdatasync=1 \
    --iodepth=1 --numjobs=1 --runtime=30 --time_based --group_reporting

# ALWAYS delete the temporary test file afterward!
rm -f /tmp/fio-testfile
```

### Reading `fio` Output (Focus on Tail Latency!)
```text
read: IOPS=12.4k, BW=48.5MiB/s (50.9MB/s)
  clat (usec): min=142, max=18420, avg=785.20, stdev=412.10
  clat percentiles (usec):
   | 50.00th=[  685], 95.00th=[ 1320], 99.00th=[ 2480], 99.90th=[ 8192]
```
- For **Kubernetes `etcd`**, `99.00th` fsync completion latency (`clat`) MUST stay **under `10 ms` (`10,000 usec`)**—otherwise Raft leader elections fail and the cluster destabilizes!

---

## 4. Real-Time Disk Latency Probing with `ioping`

**`ioping`** works exactly like `ping`, except it sends tiny 4 KB I/O requests to a filesystem or block device and prints real-time per-request latency—ideal for quickly verifying whether cloud storage or NFS is lagging right now.

```bash
sudo apt-get install -y ioping

# 1. Measure real uncached random read latency (-D = Direct I/O bypassing PageCache, -c 10 = 10 requests)
sudo ioping -D -c 10 /var/lib/postgresql

# 2. Measure cached (PageCache) latency for comparison
ioping -c 10 /tmp

# 3. Measure sequential disk throughput (-S 64m total size, -L sequential)
sudo ioping -D -L -c 10 /var/lib/postgresql
```

---

## 5. Linux I/O Schedulers Quick Tuning

Check and tune the block-layer scheduler per device:
```bash
cat /sys/block/nvme0n1/queue/scheduler
# [none] mq-deadline kyber bfq
```
- **`none`:** Best for **NVMe SSDs and Cloud EBS/PD** (avoids unnecessary CPU sorting overhead; the NVMe controller/cloud hypervisor schedules natively).
- **`mq-deadline`:** Best for traditional SATA SSDs and enterprise databases on spinning RAID arrays (prevents read starvation).
- **`bfq`:** Best for interactive desktop/workstation disks to keep UI responsive under heavy background writes.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 03 - Memory Tuning Swap PageCache and OOM](./03-Memory-Tuning-Swap-PageCache-and-OOM.md) | [Index](../../../README.md) | [05 - Historical System Activity Monitoring sysstat sar →](./05-Historical-System-Activity-Monitoring-sysstat-sar.md) |
