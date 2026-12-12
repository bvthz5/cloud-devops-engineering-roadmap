# 08 — Memory, Storage, Mount & OOM Troubleshooting Runbook

---

## 1. Linux Memory Exhaustion & OOM Triage

```bash
# 1. Check real available memory (focus on 'available', NOT 'free')
free -h
cat /proc/meminfo | grep -E 'MemTotal|MemAvailable|Buffers|Cached|Dirty|Slab|SReclaimable|Swap'

# 2. Watch live swap thrashing (si/so > 0) and I/O wait (wa)
vmstat 1 5

# 3. Inspect per-process real RAM (RSS vs PSS vs USS)
ps aux --sort=-%mem | head -n 15
sudo smem -t -k -s pss | tail -n 15

# 4. Inspect kernel slab caches (e.g., runaway dentry/inode cache)
sudo slabtop -o -sc | head -n 20

# 5. Check whether the Linux OOM Killer terminated a process
sudo dmesg -T | grep -iE 'oom|killed process|out of memory'
```

---

## 2. Linux Disk, Storage & Mount Diagnostics

```bash
# 1. View full block-device tree, filesystems, UUIDs, and mount points
lsblk -f
sudo blkid

# 2. Check disk capacity AND inode exhaustion (100% inodes = "No space left" even with free GB!)
df -hT
df -i

# 3. Inspect active mounts and verify /etc/fstab before rebooting
findmnt
sudo findmnt --verify
sudo mount -a

# 4. Diagnose disk I/O saturation and NVMe/SSD/HDD latency (await in ms)
iostat -xz 1 5
sudo iotop -oPa

# 5. Fix "umount: target is busy" safely
sudo lsof +f -- /mnt/appdata
sudo fuser -vm /mnt/appdata
# Emergency hung NFS unmount:
sudo umount -f -l /mnt/nfs_share
```

---

## 3. Docker & Kubernetes Memory Diagnostics

```bash
# Docker live cgroup memory + OOM inspection
docker stats --no-stream
docker inspect -f 'OOMKilled={{.State.OOMKilled}} Exit={{.State.ExitCode}} MemLimit={{.HostConfig.Memory}}' <container>

# Inside a Linux container (cgroups v2)
cat /sys/fs/cgroup/memory.current
cat /sys/fs/cgroup/memory.max
cat /sys/fs/cgroup/memory.events   # Shows exact oom and oom_kill counters!

# Kubernetes Node & Pod memory diagnostics
kubectl describe node <node> | grep -A 8 -E 'Allocatable:|Allocated resources:|Conditions:'
kubectl top pod -A --sort-by=memory
kubectl describe pod <pod> | grep -A 10 -E 'Last State:|QoS Class:'
```
