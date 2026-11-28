# 10 — Hands-On Practice Labs: Performance Profiling & Load Benchmarking

> **Safety Rule:** Always run stress and load-generation labs (`stress-ng`, `fio`, `iperf3`, `sysbench`) on **staging or lab VMs**, never against live production databases or customer-facing nodes.

---

## Lab 1: Simulating Workloads with `stress-ng` and Profiling Bottlenecks

### Objective
Generate controlled CPU, memory, and disk stress and use Linux observability tools to identify which resource is saturated.

```bash
# 1. Install stress-ng and sysstat
sudo apt-get install -y stress-ng sysstat

# 2. Simulate 100% CPU saturation on 4 cores for 30 seconds
stress-ng --cpu 4 --timeout 30s &

# Observe per-core %usr/%sys saturation in real time:
mpstat -P ALL 1 5

# 3. Simulate heavy memory pressure (2 workers allocating 512 MB each with continuous page faults)
stress-ng --vm 2 --vm-bytes 512M --timeout 30s &
vmstat 1 5

# 4. Simulate heavy disk I/O saturation
stress-ng --hdd 2 --timeout 30s &

# Observe await, aqu-sz, and %util with iostat:
iostat -xz 1 5
```

---

## Lab 2: Storage IOPS & Tail-Latency Benchmarking (`fio` & `ioping`)

### Objective
Measure real uncached (`--direct=1`) disk IOPS, sequential throughput, and `p99` completion latency on your lab volume, then compare against PageCache-backed reads.

```bash
sudo apt-get install -y fio ioping

# 1. Baseline per-request uncached storage latency
sudo ioping -D -c 10 /tmp

# 2. Benchmark 4K Random Mixed Read/Write IOPS & p99 latency (Database OLTP simulation)
fio --name=lab-oltp-4k \
    --filename=/tmp/fio-lab.dat --size=1G \
    --rw=randrw --rwmixread=70 \
    --bs=4k --direct=1 --ioengine=libaio \
    --iodepth=32 --numjobs=2 --runtime=20 --time_based --group_reporting

# 3. Benchmark 1MB Sequential Write Throughput (MB/s)
fio --name=lab-seq-1m \
    --filename=/tmp/fio-lab.dat --size=1G \
    --rw=write --bs=1m --direct=1 --ioengine=libaio \
    --iodepth=8 --numjobs=1 --runtime=20 --time_based --group_reporting

# 4. Clean up test file
rm -f /tmp/fio-lab.dat
```

**Verification Questions:**
- Compare `IOPS` and `BW` between the `4k` random run and the `1m` sequential run.
- Check the `99.00th` percentile `clat`—would this disk meet `etcd`'s `< 10 ms` latency requirement?

---

## Lab 3: Network Bandwidth, Jitter & Packet Loss Benchmarking (`iperf3`)

### Objective
Measure maximum TCP throughput and UDP packet loss/jitter between two Linux VMs (or across loopback `127.0.0.1` for single-host testing).

```bash
sudo apt-get install -y iperf3

# On Server VM (listening on TCP/UDP port 5201):
iperf3 -s

# On Client VM (replace SERVER_IP with Server VM IP or 127.0.0.1):
# 1. Multi-stream TCP throughput test (4 parallel streams for 15 seconds)
iperf3 -c SERVER_IP -P 4 -t 15

# 2. Reverse-mode test (measures download speed FROM server TO client)
iperf3 -c SERVER_IP -P 4 -t 15 -R

# 3. UDP jitter & packet-loss test at 100 Mbit/s target bitrate
iperf3 -c SERVER_IP -u -b 100M -t 10
```

---

## Lab 4: CPU, Memory & File I/O Benchmarking with `sysbench`

### Objective
Run standardized, repeatable synthetic benchmarks using `sysbench` to compare two cloud VM instance families (e.g., AWS `t3.medium` vs `c7g.large`).

```bash
sudo apt-get install -y sysbench

# 1. CPU prime-number benchmark across 4 threads (higher events/sec & lower p95 latency = faster CPU)
sysbench cpu --cpu-max-prime=20000 --threads=4 --time=15 run

# 2. Memory sequential write throughput benchmark (MiB/sec)
sysbench memory --memory-block-size=1M --memory-total-size=10G --threads=4 run

# 3. File I/O benchmark (prepare -> run -> cleanup)
mkdir -p /tmp/sb-test && cd /tmp/sb-test
sysbench fileio --file-total-size=1G prepare
sysbench fileio --file-total-size=1G --file-test-mode=rndrw --time=15 --threads=4 run
sysbench fileio --file-total-size=1G cleanup
cd - && rmdir /tmp/sb-test
```

---

## Lab 5: Live CPU Hotspot & Hardware Counter Profiling with `perf`

### Objective
Profile a live compute-intensive workload with `perf stat` and `perf record -g` to inspect Instructions Per Cycle (IPC), cache misses, and the exact top-consuming C/kernel functions.

```bash
# Install perf for your running kernel
sudo apt-get install -y linux-tools-common linux-tools-$(uname -r)

# 1. Measure hardware CPU counters (cycles, instructions, IPC, branch misses) while running matrix math
sudo perf stat -d stress-ng --matrix 2 --timeout 10s

# 2. Record call-graph stack samples at 99 Hz during a 15-second workload
stress-ng --matrix 2 --timeout 15s &
WORK_PID=$!
sudo perf record -F 99 -p "$WORK_PID" -g -- sleep 12

# 3. Inspect top CPU-consuming functions from perf.data
sudo perf report --stdio --no-children | head -n 40

# Clean up profiling data
rm -f perf.data
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
