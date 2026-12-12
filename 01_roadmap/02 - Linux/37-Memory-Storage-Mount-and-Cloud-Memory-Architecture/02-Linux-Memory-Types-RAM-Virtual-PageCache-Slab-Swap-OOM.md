# 02 — All Types of Memory Used in Linux (Kernel, Process, Cache, Swap & OOM)

In Linux, **"memory" is never a single flat pool**. The kernel slices physical RAM and virtual address spaces into distinct layers so processes stay isolated while unused RAM accelerates disk I/O automatically.

---

## 1. Virtual Memory vs Physical RAM

Every process believes it owns a huge, contiguous private address space (e.g., 128 TB user-space on 64-bit Linux x86_64):
- **MMU (Memory Management Unit) & Page Tables:** The CPU translates Virtual Addresses → Physical RAM frames in **4 KB Pages** (or **2 MB / 1 GB HugePages** for databases like PostgreSQL/JVM to cut TLB misses).
- **Demand Paging (Lazy Allocation):** Calling `malloc(1 GB)` only reserves *virtual* address space (`VSS`). Physical RAM (`RSS`) is allocated page-by-page only when the process actually reads/writes to each 4 KB page!
- **Page Faults:**
  - **Minor (Soft) Page Fault:** Virtual page isn't mapped in the process's page table yet, OR is already sitting in RAM (e.g., shared library or Page Cache) — resolved in microseconds without disk I/O.
  - **Major (Hard) Page Fault:** Page must be fetched synchronously from **disk or Swap** — stalls execution for milliseconds!

---

## 2. User-Space Process Memory Layout (Low to High Address)

```text
High Address  ┌─────────────────────────────────────────┐
              │  Kernel Space (Protected — Ring 0)      │
              ├─────────────────────────────────────────┤
              │  Stack (grows DOWN; local vars, frames) │  ulimit -s (typically 8 MB)
              │    ▼                                    │
              │  ... unallocated virtual gap ...        │
              │    ▲                                    │
              │  Memory Mapping Segment (mmap)          │  Shared libs (.so), files, large mallocs
              │    ▲                                    │
              │  Heap (grows UP via brk / sbrk)         │  Dynamic allocations (malloc, new)
              ├─────────────────────────────────────────┤
              │  BSS Segment                            │  Uninitialized global/static vars (zeroed)
              │  Data Segment                           │  Initialized global/static vars
Low Address   │  Text Segment (Read-Only / Executable)  │  Compiled machine code
              └─────────────────────────────────────────┘
```

### Process Memory Metrics (`ps`, `top`, `smem`)
- **VSS / VSZ (Virtual Set Size):** Total virtual address space mapped (includes unallocated reservations + shared libraries). Almost never equals actual RAM used.
- **RSS (Resident Set Size):** Actual physical RAM frames currently mapped to the process (includes shared libraries counted in *every* process using them!).
- **PSS (Proportional Set Size):** Private RAM + shared pages divided equally among processes sharing them (best metric for summing total real RAM across processes!).
- **USS (Unique Set Size):** Private RAM owned *exclusively* by this process — exactly how much RAM returns immediately if you `kill -9` it.

---

## 3. All Kernel & System Memory Categories in Linux

When you run `free -h` or read `/proc/meminfo`, Linux tracks RAM in these core buckets:

| Linux Memory Type | `/proc/meminfo` Key | What It Is & Why It Exists |
|---|---|---|
| **Anonymous Memory (`AnonPages`)** | `AnonPages` | Process Heap & Stack data not backed by any file on disk; can only be evicted to **Swap**. |
| **Page Cache (`Cached`)** | `Cached` | Recently read/written file blocks cached in RAM by the kernel so repeat reads hit RAM instead of SSD/HDD. Automatically reclaimed when apps need memory! |
| **Dirty Pages** | `Dirty` | Modified pages in Page Cache not yet flushed to disk (`pdflush` / `flush` kernel threads write them asynchronously or on `fsync()`). |
| **Buffers** | `Buffers` | Raw block-device metadata cache (filesystem superblocks, partition tables, block bitmaps) before filesystem mapping. |
| **Slab / SLUB Allocator** | `Slab` (`SReclaimable` + `SUnreclaim`) | Kernel's internal object cache: **`dentry` cache** (directory paths) and **`inode` cache** (file metadata), plus sockets and task structs. |
| **Shared Memory (`shmem` / `tmpfs`)** | `Shmem` | IPC shared memory (`shmget`, `mmap(MAP_SHARED)`) AND files stored inside **`tmpfs` mounts** (`/dev/shm`, `/run`). Counts under `Cached` AND `shared`! |
| **Swap Space** | `SwapTotal` / `SwapFree` | Disk partition or swapfile acting as overflow for cold **Anonymous** pages (`vm.swappiness` controls tendency from `0` to `200`, default `60`). |
| **`zram` / `zswap`** | Compressed RAM | `zram` creates a compressed block device **inside RAM** as fast swap; `zswap` acts as a compressed RAM write-back cache in front of disk swap. |
| **HugePages** | `HugePages_Total` | Pre-reserved 2 MB or 1 GB contiguous non-swappable RAM pages reducing TLB pressure (widely used by databases & DPDK). |

---

## 4. Reading `free -h` Without Panicking

```text
               total        used        free      shared  buff/cache   available
Mem:            15Gi       4.2Gi       1.1Gi       240Mi       9.8Gi        10.5Gi
Swap:          2.0Gi          0B       2.0Gi
```

- **Why is `free` only `1.1 Gi`?!** That is **normal and healthy!** Linux treats completely idle RAM as wasted hardware and uses it for `buff/cache` (`9.8 Gi`).
- **Always look at `available` (`10.5 Gi`), NOT `free`!** `available` estimates how much RAM can be immediately given to new applications (by reclaiming clean `Page Cache` + `SReclaimable` slab) without swapping.
- **Warning Sign:** `available` near 0 + rising `si`/`so` (swap in/out) in `vmstat 1` + high `wa` (I/O wait) = real memory exhaustion (**thrashing**).

---

## 5. The Linux OOM Killer (Out-Of-Memory Killer)

When both physical RAM and Swap are exhausted and the kernel cannot allocate a critical page:
1. Linux invokes the **OOM Killer**, scoring every process via **`oom_score`** (`0` to `1000+`, driven primarily by RAM + Swap usage percentage) adjusted by **`/proc/<PID>/oom_score_adj`** (`-1000` = immune like `sshd`/`systemd`, `+1000` = kill first).
2. The highest-scoring process receives an immediate **`SIGKILL` (`Exit Code 137`)** (`128 + 9`).
3. Evidence is logged directly in kernel logs: `dmesg -T | grep -iE 'oom|killed process'`.
