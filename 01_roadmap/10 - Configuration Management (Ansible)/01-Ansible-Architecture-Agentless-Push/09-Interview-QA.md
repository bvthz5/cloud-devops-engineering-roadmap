# 09 - Interview Q&A: Ansible Architecture, Config, SSH & Escalation

These ten senior-level DevOps/SRE interview questions test deep operational knowledge of how Ansible works beneath the YAML layer.

---

### Q1: Walk through exactly what happens under the hood from the moment you run `ansible-playbook` until a single task completes on a Linux managed node.
**Answer:**
1. **Config & Inventory Load:** `ansible-core` resolves the active `ansible.cfg` (highest match of `ANSIBLE_CONFIG`, `./ansible.cfg`, `~/.ansible.cfg`, `/etc/ansible/ansible.cfg`), loads inventory sources, and builds the host/group variable graph.
2. **Process Forking:** The main controller spawns up to `forks` parallel worker subprocesses using POSIX `fork()`.
3. **AnsiballZ Packaging:** For each task, the worker compiles the target Python module, `module_utils` dependencies, and JSON task arguments into a single self-contained compressed Python script called an **AnsiballZ** payload.
4. **Transport:** Over OpenSSH (reusing a `ControlMaster` socket if enabled), Ansible either transfers the payload via SFTP/SCP to `~/.ansible/tmp/` (default) or pipes it directly to remote Python's `stdin` (when `pipelining = True`).
5. **Escalation & Execution:** If `become: true`, the payload runs inside `sudo -H -S -n -u <become_user>`. The Python script unpacks in memory, checks desired vs. actual state, mutates only if needed, and prints a structured JSON document (`changed`, `failed`, return values) to `stdout`.
6. **Cleanup & Callback:** Temporary remote files are deleted (unless `ANSIBLE_KEEP_REMOTE_FILES=1`), and the Control Node streams results through the configured stdout callback plugin.

---

### Q2: Why can't native Windows serve as an Ansible Control Node, and how can Windows engineers still run Ansible?
**Answer:**
`ansible-core`'s execution engine relies fundamentally on POSIX system calls (`os.fork()`, UNIX domain sockets for OpenSSH `ControlMaster`, POSIX file permissions, and process signal handling) that do not exist natively in Win32. Windows engineers run Ansible by:
1. Installing Linux inside **WSL2** (Windows Subsystem for Linux 2).
2. Running an official **Ansible Execution Environment** OCI container via Docker/Podman (`ansible-navigator`).
3. Using a centralized Linux Control Node, CI/CD runner, or AWX/AAP cluster.
*(Note: Windows **can** be a Managed Node seamlessly over WinRM HTTPS port 5986 or OpenSSH for Windows.)*

---

### Q3: What is the exact precedence order of `ansible.cfg`, and why would `./ansible.cfg` ever be silently ignored?
**Answer:**
First match wins (files are **not** merged):
1. `ANSIBLE_CONFIG` environment variable
2. `./ansible.cfg` in the current working directory
3. `~/.ansible.cfg` in the user's home directory
4. `/etc/ansible/ansible.cfg`

`./ansible.cfg` is intentionally **ignored** if the current working directory is **world-writable** (`chmod o+w`, e.g., `/tmp` or a `0777` mounted volume). This prevents a local attacker from planting a malicious `ansible.cfg` with custom `library` or `callback_plugins` paths that execute arbitrary code when an admin runs Ansible in that folder.

---

### Q4: How do SSH `pipelining` and `ControlMaster` accelerate Ansible, and what sudoers setting can break `pipelining`?
**Answer:**
- **`ControlMaster=auto` + `ControlPersist=300s`** opens one persistent SSH TCP connection per host and multiplexes subsequent tasks over a local UNIX socket, eliminating repeated TCP + key-exchange handshakes.
- **`pipelining = True`** eliminates SFTP file transfers by streaming the AnsiballZ Python module directly into remote Python's `stdin` over a single SSH exec channel, reducing round trips from 3 to 1 per task (often yielding **2x–4x speedups**).
- **The Breakage:** If target `/etc/sudoers` enforces `Defaults requiretty`, `sudo` refuses to run without a pseudo-terminal (`-t`), which breaks stdin pipelining. The fix is adding `Defaults:ansible_svc !requiretty` in `/etc/sudoers.d/ansible_svc`.

---

### Q5: You connect via SSH as `ansible_svc` and run a task with `become: true` and `become_user: postgres`. It fails with `Failed to set permissions on the temporary files`. Why, and what is the cleanest fix?
**Answer:**
When becoming an **unprivileged** (non-root) user without pipelining, Ansible stages the AnsiballZ script in `ansible_svc`'s private temp directory (`0700`). Because `postgres` is not `root`, it lacks permission to traverse or read `ansible_svc`'s temp file.
- **Best Fix:** Enable `pipelining = True` in `ansible.cfg` so modules stream via `stdin` without temp files.
- **Second Best Fix:** Install POSIX ACL tools (`acl` / `setfacl`) on the managed node so Ansible grants targeted ACL read/exec rights only to `postgres`.
- **Avoid:** `allow_world_readable_tmpfiles = True` exposes module arguments (potentially containing secrets) to every local user on the server.

---

### Q6: Explain the architectural split between `ansible-core` and the `ansible` community package. Which should you install in CI/CD?
**Answer:**
Since Ansible 2.10+, the monolithic repo split into:
- **`ansible-core`:** Lean execution engine, CLI tools, and ~70 `ansible.builtin` modules.
- **`ansible`:** A community meta-distribution bundling `ansible-core` plus ~100 community collections (AWS, Azure, GCP, Docker, POSIX, networking).

In **CI/CD and production**, install **`ansible-core`** at a pinned version (inside a `venv` or OCI Execution Environment) and explicitly declare only the collections you use in `collections/requirements.yml` with pinned SemVer constraints. This guarantees reproducible builds, smaller images, and a reduced supply-chain attack surface.

---

### Q7: How do you size Control Node RAM for a fleet of 500 servers?
**Answer:**
Each parallel worker process (`forks`) consumes roughly **35MB–60MB of RAM** (averaging ~50MB depending on inventory variable size and fact payload). Using the sizing formula:
$$\text{RAM} \approx 500\text{MB} + (\text{forks} \times 50\text{MB})$$
For 500 servers with `forks = 50` (10 waves of 50 hosts), allocate at least $500\text{MB} + 2500\text{MB} = 3\text{GB}$ of free RAM (4GB–8GB recommended for safety headroom, especially when using large Jinja2 templates or `ansible-vault`). Increasing `forks` beyond CPU/network saturation causes diminishing returns and SSH bastion throttling.

---

### Q8: How do you manage servers inside a private VPC with zero public IPs without storing SSH private keys on a Bastion Host?
**Answer:**
Use OpenSSH **`ProxyJump`** (`-o ProxyJump=bastion_user@bastion.corp.net`) via `ansible_ssh_common_args` in `group_vars`. The Control Node establishes an outer tunnel to the bastion and pipes a fresh end-to-end encrypted SSH connection straight to the private host—the bastion only forwards opaque encrypted TCP frames and never sees your private key or decrypted payload. Alternatively, on AWS, eliminate SSH and bastions entirely with the `community.aws.aws_ssm` connection plugin over outbound HTTPS.

---

### Q9: What happens if a target Linux server does not have Python installed at all? Can Ansible still configure it?
**Answer:**
Standard Ansible modules (even `ansible.builtin.ping` and `apt`) require Python on the target because they transfer and execute Python AnsiballZ payloads. However, **`ansible.builtin.raw`** executes raw shell commands directly over SSH without Python. You can write a bootstrap play with `gather_facts: false` that uses `raw` to install `python3-minimal`, followed by `ansible.builtin.setup` to resume normal Python-based orchestration.

---

### Q10: Why should you add `-o IdentitiesOnly=yes` to `ansible_ssh_common_args` when engineers use `ssh-agent`?
**Answer:**
By default, OpenSSH offers every key currently loaded in `ssh-agent` before trying the explicitly configured `private_key_file`. If an engineer has 6+ personal/GitHub/AWS keys in their agent, the managed node's `sshd` hits `MaxAuthTries` (default `6`) and disconnects with `Too many authentication failures` before Ansible's key is even offered. Setting `-o IdentitiesOnly=yes` forces OpenSSH to offer **only** the explicitly configured `private_key_file`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 08 - Troubleshooting](./08-Troubleshooting.md) | [Index](../../../README.md) | [10 - Hands On Practice →](./10-Hands-On-Practice.md) |
