<div align="center">

# 🐳 Complete Docker Interview Questions & Answers

**A Structured, Readable & Classified Docker Interview Preparation System (Beginner to Advanced)**

[![Scope: Pure Docker](https://img.shields.io/badge/Scope-100%25_Pure_Docker-2496ED?style=for-the-badge&logo=docker&logoColor=white)](./README.md)
[![Questions: 480+ Unique Q&As](https://img.shields.io/badge/Questions-480%2B_Classified_Q%26As-0077B6?style=for-the-badge)](./18_Quick_Revision_Difficulty_Index_and_Mistakes.md)
[![Modules: 18 Guides](https://img.shields.io/badge/Modules-18_Structured_Guides-023E8A?style=for-the-badge)](./README.md)

</div>

---

<div align="justify">

## 🎯 1. Overview & Objective

Welcome to the **Complete Docker Interview Preparation Knowledge Base** — a cleanly organized, interview-ready system built for **Junior DevOps Engineers, Docker Administrators, Cloud & Infrastructure Engineers, and Software Developers** (Freshers to 2+ years experience).

Every guide in this folder is formatted to be **aligned, justified, clearly classified, and concise**—providing spoken interview answers, internal Linux/runtime mechanics (`dockerd`, `containerd`, `runc`, `overlay2`, namespaces, `cgroups`), current Docker CLI & Compose V2 syntax, comparison tables, and real-world production troubleshooting scenarios without bloated walls of text.

> **Strict Docker-Only Scope:** This knowledge base focuses **100% exclusively on Docker Engine, Docker CLI, Images, Containers, Dockerfiles, BuildKit, Volumes, Docker Networking, Docker Compose, Registries, Security, Internals, and Troubleshooting** (excluding external Kubernetes modules, Terraform, Ansible, CI/CD tools, cloud platforms, and practical lab assignments).

---

## 💡 2. Sample Quick-Read Interview Questions

Below is a preview of the concise, readable style used throughout this system:

- **What is the difference between a Docker Image and a Docker Container?**  
  A **[Docker Image](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-an-image/)** is an immutable, read-only layered template containing application code and dependencies, whereas a **Docker Container** is a live running (or stopped) process instance created by adding an isolated thin **writable layer** on top of that image.

- **What happens internally when you run `docker run`?**  
  The **`docker` CLI** sends a REST request over `/var/run/docker.sock` to **`dockerd`**, which pulls missing layers, mounts the `overlay2` rootfs, configures networking, and instructs **`containerd`** → **`containerd-shim`** → **`runc`** to clone Linux namespaces/cgroups and launch **PID 1**.

- **What is the difference between `CMD` and `ENTRYPOINT`?**  
  **[`ENTRYPOINT`](https://docs.docker.com/reference/dockerfile/#entrypoint)** sets the fixed main executable of the container, while **[`CMD`](https://docs.docker.com/reference/dockerfile/#cmd)** supplies default arguments to `ENTRYPOINT` (or a default command that gets overridden when arguments are passed after the image name in `docker run`).

- **Why is `EXPOSE 80` different from `-p 8080:80`?**  
  **`EXPOSE 80`** inside a Dockerfile is **documentation metadata only** and opens zero ports on the host; **`-p 8080:80`** at runtime programs host NAT/`iptables` rules to publish container port `80` onto host port `8080`.

---

## 📂 3. Complete 18-Module Classified Directory

Each topic guide (`01`–`15`) contains **6 structured parts**: *(1) Quick Revision Simple Q&As, (2) Beginner Questions, (3) Intermediate Questions, (4) Advanced Questions, (5) Category Scenarios, and (6) Frequently Asked Questions (FAQs)*.

| # | Interview Guide | Core Classified Subtopics Covered | Level |
|:---:|:---|:---|:---:|
| **01** | **[Docker Fundamentals](./01_Docker_Fundamentals.md)** | What is Docker, Containerization vs Virtualization, Containers vs VMs Table, Docker Objects, Desktop vs Engine/CE, Workflow, Docker vs Kubernetes, Pros/Cons | Beg → Adv |
| **02** | **[Architecture & Runtime](./02_Docker_Architecture_and_Runtime.md)** | Client-Server Architecture, `docker` CLI, `dockerd`, REST API, `containerd`, `shim`, `runc`, OCI Specs, Internal `docker run` Flow & `live-restore` | Beg → Adv |
| **03** | **[Installation, Daemon & Service Mgmt](./03_Installation_Daemon_and_Service_Management.md)** | `docker.service` & `docker.socket`, `systemctl` & `journalctl`, `/etc/docker/daemon.json`, `docker` Group Root Risk, Rootless Docker & `docker context` | Beg → Adv |
| **04** | **[Docker Images & Layers](./04_Docker_Images_and_Layers.md)** | Read-Only Layers, Tags vs IDs vs `@sha256` Digests, `:latest` Risks, Base/Distroless/Alpine Images, Layer Caching, Multi-Arch, Scanning & `save`/`load` | Beg → Adv |
| **05** | **[Docker Containers & Lifecycle](./05_Docker_Containers_and_Lifecycle.md)** | Container vs Image, States (`created`, `running`, `paused`, `exited`, `dead`), PID 1 & `--init`, `run` vs `start`, `exec` vs `attach`, `stop` vs `kill`, Exit Codes | Beg → Adv |
| **06** | **[`docker run` Command & Options](./06_Docker_Run_Command_and_Options.md)** | **Special Focus:** Complete 19-Option Matrix (`-d`, `-it`, `-p`/`-P`, `--name`, `--rm`, `-e`/`--env-file`, `-v`/`--mount`, `--network`, `--restart`, `--memory`/`--cpus`, `--entrypoint`, `--user`, `--read-only`) | Beg → Adv |
| **07** | **[Dockerfile & BuildKit Optimization](./07_Dockerfile_and_BuildKit_Optimization.md)** | **Special Focus:** All 17 Instructions (`FROM` to `ONBUILD`), Exec vs Shell Form, `CMD` vs `ENTRYPOINT`, `COPY` vs `ADD`, `ARG` vs `ENV`, Multi-Stage Builds, `.dockerignore` & BuildKit Secrets | Beg → Adv |
| **08** | **[Volumes & Persistent Storage](./08_Volumes_and_Persistent_Storage.md)** | Ephemeral Writable Layer, Named Volumes vs Bind Mounts vs `tmpfs`, Anonymous Volumes, `-v` vs `--mount`, Volume Sharing, DB Persistence & Backup/Restore | Beg → Adv |
| **09** | **[Docker Networking](./09_Docker_Networking.md)** | CNM Architecture, Default `bridge` vs User-Defined `bridge` (Embedded `127.0.0.11` DNS), `host`, `none`, `overlay`, `macvlan`, Aliases, `host.docker.internal` & `-p` | Beg → Adv |
| **10** | **[Docker Compose](./10_Docker_Compose.md)** | Compose V2 (`docker compose`) vs V1, `compose.yaml`, `depends_on` + `service_healthy`, `profiles`, `secrets`/`configs`, Scaling & All 15 Compose CLI Commands | Beg → Adv |
| **11** | **[Docker Registry & Docker Hub](./11_Docker_Registry_and_Docker_Hub.md)** | Registry vs Repository, Public vs Private Registries, Image Naming Anatomy, `docker login` Credential Helpers, Rate Limits, `tag`/`push`/`pull` & `manifest inspect` | Beg → Adv |
| **12** | **[Docker Resource Management](./12_Docker_Resource_Management.md)** | `cgroups` Quotas, `--memory` vs `--memory-reservation`, `--memory-swap`, OOM Killer (`Exit 137`), `--cpus` vs `--cpu-shares` vs `--cpuset-cpus`, `--pids-limit`, `stats` & `update` | Beg → Adv |
| **13** | **[Docker Security](./13_Docker_Security.md)** | Namespaces vs `cgroups`, Non-Root `USER`, `--privileged` Risks, Capabilities (`--cap-drop`), Seccomp, AppArmor & SELinux (`:z`/`:Z`), `/var/run/docker.sock` Risk & Secrets | Beg → Adv |
| **14** | **[Advanced Docker Internals](./14_Advanced_Docker_Internals.md)** | `overlay2` (`lowerdir`/`upperdir`/`merged`), Copy-on-Write (`copy_up`), OCI Runtime Bundle, BuildKit DAG, `buildx` Multi-Platform, `docker events`, Swarm Theory & Rootless | Advanced |
| **15** | **[Cleanup & Disk Management](./15_Cleanup_and_Disk_Management.md)** | `docker system df`, Dangling vs Unused Images, Unrotated JSON Log Bloat, `container`/`image`/`volume`/`builder prune` & `system prune` vs `prune -a --volumes` Risks | Beg → Adv |
| **16** | **[Docker Troubleshooting Scenarios](./16_Docker_Troubleshooting_Scenarios.md)** | **35 Production Incidents:** CrashLoops, Immediate Exit, Port Conflicts, `127.0.0.1` Loopback Trap, DNS Failure, `Permission denied`, OOMKills, `exec format error` & More | Real-World |
| **17** | **[Commands, Dockerfile & Compose Ref](./17_Important_Docker_Commands_and_Dockerfile_Reference.md)** | **Master Cheat Sheet:** All `docker` CLI Commands, `docker run` Flags, All 17 `Dockerfile` Instructions, Compose V2 CLI & Modern vs Deprecated Syntax | Cheat Sheet |
| **18** | **[Quick Revision, Difficulty Index & Mistakes](./18_Quick_Revision_Difficulty_Index_and_Mistakes.md)** | **Difficulty Navigator (480+ Q&As)**, **60 Rapid-Fire Review Drills**, **Side-by-Side Comparison Matrices**, and **Top 15 Common Candidate Mistakes** | Rapid Review |

---

## 🗺️ 4. Recommended 4-Stage Study Sequence

| Stage | Target Audience / Goal | Modules to Complete |
|:---:|:---|:---|
| **Stage 1: Core Docker Foundations** | Freshers & Developers mastering architecture, daemon, images, containers, and `docker run` flags | Modules **01 → 02 → 03 → 04 → 05 → 06** |
| **Stage 2: Building & Multi-Container Apps** | Junior DevOps mastering optimized Dockerfiles, Multi-Stage builds, Volumes, Networking, Compose & Hub | Modules **07 → 08 → 09 → 10 → 11** |
| **Stage 3: Production Ops, Security & Internals** | Infrastructure/DevOps candidates mastering cgroup limits, security hardening, `overlay2` internals & disk cleanup | Modules **12 → 13 → 14 → 15** |
| **Stage 4: Live Incident Triage & Final Polish** | Pre-interview troubleshooting drills (35 scenarios), CLI/Dockerfile flag lookup & rapid-fire revision | Modules **16 → 17 → 18** |

---

## ✅ 5. Interview Preparation Progress Tracker

Track your mastery across all 18 guides before your interview:

### Topic Mastery Checklist
- [ ] **01. Docker Fundamentals** — Can contrast Containers vs VMs and Docker vs Kubernetes crisply.
- [ ] **02. Architecture & Runtime** — Can trace `docker run` across `docker` CLI → `dockerd` → `containerd` → `shim` → `runc`.
- [ ] **03. Service & Daemon Mgmt** — Understand `daemon.json`, `/var/run/docker.sock` root risk, Rootless Docker, and `docker context`.
- [ ] **04. Docker Images & Layers** — Know immutable layers, Tag vs Digest (`@sha256`), `:latest` pitfalls, and `save` vs `export`.
- [ ] **05. Containers & Lifecycle** — Understand PID 1 signal handling, `run` vs `start`, `exec` vs `attach`, and exit codes (`0, 1, 137, 143`).
- [ ] **06. `docker run` Options** — Comfortable with all 19 key flags (`-d`, `-it`, `-p`, `--rm`, `--restart`, `--mount`, `--memory`, `--read-only`).
- [ ] **07. Dockerfile & BuildKit** — Mastered all 17 instructions, Exec vs Shell form, Multi-stage builds, `.dockerignore`, and BuildKit secrets.
- [ ] **08. Volumes & Storage** — Can compare Named Volumes, Bind Mounts, and `tmpfs`, plus safe DB volume backup/restore.
- [ ] **09. Docker Networking** — Know default `bridge` vs user-defined `bridge` (`127.0.0.11` DNS), `host`, `none`, `overlay`, and `0.0.0.0` binding.
- [ ] **10. Docker Compose** — Understand Compose V2 (`compose.yaml`), `depends_on` + `service_healthy`, `profiles`, scaling, and `down` vs `down -v`.
- [ ] **11. Registry & Docker Hub** — Know Registry vs Repository, `login` credential helpers, rate limits, and `manifest inspect`.
- [ ] **12. Resource Management** — Can configure `--memory`, `--memory-swap`, `--cpus`, `--pids-limit`, `docker update`, and diagnose OOMKills.
- [ ] **13. Docker Security** — Understand Namespaces, `cgroups`, non-root `USER`, `--cap-drop=ALL`, Seccomp, SELinux `:z`/`:Z`, and socket risks.
- [ ] **14. Advanced Internals** — Can explain `overlay2` (`lowerdir`/`upperdir`/`merged`), Copy-on-Write, `buildx` multi-arch, and Swarm concepts.
- [ ] **15. Cleanup & Disk Mgmt** — Know `docker system df`, dangling vs unused images, JSON log rotation, and `prune` vs `prune -a --volumes`.

### Final Readiness Milestones
- [ ] **16. Scenario Triage Mastery** — Practiced explaining all 35 real-world Docker troubleshooting scenarios out loud.
- [ ] **17. CLI & Dockerfile Reference Review** — Reviewed all 17 Dockerfile instructions and modern vs deprecated CLI syntax.
- [ ] **18. Rapid-Fire & Mistakes Check** — Completed the 60 quick-review drills and verified zero common misconceptions.

</div>
