# 07 — Real-World Memory, Storage & Mount Scenarios

---

## Scenario 1: Production Server Shows Only 200 MB `free` RAM Out of 64 GB — Team Panics

### The Situation
An engineer runs `free -h` on a PostgreSQL server and sees `total: 62Gi`, `used: 18Gi`, `free: 210Mi`, `buff/cache: 44Gi`, `available: 43Gi`. They consider restarting the database to "free up memory."

### Root Cause & Engineering Explanation
Linux aggressively puts unused physical RAM to work as **Page Cache (`buff/cache`)** so disk reads hit RAM (`~100 ns`) instead of NVMe/SSD (`~50 µs`). Because clean Page Cache is immediately reclaimable whenever an application calls `malloc()`, **`available` (`43 Gi`)**—not `free` (`210 Mi`)—is the true indicator of remaining usable RAM.

### Resolution
- Never restart a healthy service based on `free` column alone.
- Verify true pressure via `vmstat 1 5` (check `si`/`so` swap columns are `0`) and `cat /proc/meminfo | grep -E 'MemAvailable|Cached|Dirty|Slab'`.
- Only drop caches (`echo 3 > /proc/sys/vm/drop_caches`) during controlled I/O benchmarking, never as a production cron job.

---

## Scenario 2: Server Fails to Boot Into SSH After Attaching a Cloud EBS Disk in `/etc/fstab`

### The Situation
After attaching a secondary NVMe data volume, formatting it, and adding `/dev/nvme1n1p1 /mnt/data ext4 defaults 0 2` to `/etc/fstab`, the team detaches the volume later or reboots the instance, and the VM drops into `Emergency Mode` with no SSH access.

### Root Cause
1. Using a raw device path (`/dev/nvme1n1p1`) instead of persistent **`UUID=`** risks device-order shifts on reboot.
2. Omitting the **`nofail`** mount option makes `systemd` halt the entire boot sequence if that secondary disk is missing or slow to attach.
3. Skipping `sudo mount -a` before reboot left syntax/mount errors undetected.

### Resolution
1. Boot into rescue/serial console, comment out the broken line, or update `/etc/fstab` using `blkid` UUID + `nofail`:
   ```text
   UUID=<uuid-from-blkid>  /mnt/data  ext4  defaults,noatime,nofail  0  2
   ```
2. Always validate with `sudo mount -a && sudo findmnt --verify` before any reboot.

---

## Scenario 3: Docker Container Crashes with `Exit Code 137` Despite Node Having 30 GB Free RAM

### The Situation
A Java/Python service runs in Docker with `--memory=1g --memory-swap=1g` on a 64 GB host. Suddenly it dies with `OOMKilled: true` and `Exit Code 137` even though the app heap is configured to `-Xmx768m`.

### Root Cause
1. Total container cgroup memory = **App Heap + Native/Metaspace/Thread Stacks + Container Page Cache + `/dev/shm` (`tmpfs`)**.
2. Even with a 768 MB JVM heap, Metaspace + native buffers + file writes pushed `memory.current` past `1 GB`.
3. Setting `--memory-swap=1g` equal to `--memory=1g` gave **0 MB of swap**, leaving no overflow buffer before the cgroup OOM killer fired.

### Resolution
- Account for non-heap + page cache + `tmpfs` (`-XX:MaxRAMPercentage=70.0` instead of hardcoded `-Xmx` near 100%).
- Inspect live cgroup accounting via `docker stats` and `cat /sys/fs/cgroup/memory.stat`.

---

## Scenario 4: Kubernetes Pod Using `emptyDir: { medium: Memory }` Keeps Getting `OOMKilled`

### The Situation
A Pod has `limits.memory: 512Mi` and writes 350 MB of temporary ETL files into an `emptyDir` configured with `medium: Memory`. The app only uses 200 MB of heap, yet Kubernetes kills the Pod with `OOMKilled`.

### Root Cause
`emptyDir: { medium: Memory }` mounts a Linux **`tmpfs`** backed by RAM, and **all files stored inside `tmpfs` are charged directly against the Pod's cgroup `memory.limit` (`512Mi`)** (`200 MB app + 350 MB tmpfs = 550 MB > 512 MB`).

### Resolution
- Remove `medium: Memory` if the scratch files don't require RAM speed (using node disk `ephemeral-storage` instead), OR set `emptyDir.sizeLimit` and increase `limits.memory` to cover `App RAM + sizeLimit`.

---

## Scenario 5: Database Stored on AWS Instance Store (`/dev/nvme1n1`) Vanishes After EC2 Stop/Start

### The Situation
An engineer mounts an ultra-fast local NVMe **Instance Store** volume on an AWS `i3en` / `c5d` EC2 instance, runs a database on it, then stops and starts the EC2 instance for vertical resizing. When it boots back up, the filesystem and all data are completely gone.

### Root Cause
Cloud **Instance Store** (AWS) / **Temp Disk** (Azure) / **Local SSD** (GCP) is physically tied to the underlying hypervisor blade. Stopping an instance releases the physical host—permanently wiping ephemeral NVMe drives (unlike OS `reboot`).

### Resolution
- Store persistent databases strictly on **network-attached block storage** (`AWS EBS gp3/io2`, `Azure Managed Disks`, `GCP Persistent Disk / Hyperdisk`) with automated snapshots.
- Reserve local ephemeral NVMe strictly for Swap, read-only caches, or replicated scratch space.
