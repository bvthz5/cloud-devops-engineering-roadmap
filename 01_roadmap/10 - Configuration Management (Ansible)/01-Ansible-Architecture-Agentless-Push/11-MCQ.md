# 11 - MCQ & Knowledge Check: Architecture, Config & Privilege Escalation

Test your mastery of Ansible's Control Node architecture, `ansible.cfg` resolution, SSH pipelining, `become` internals, and Collections packaging.

---

#### Q1. Which operating system CANNOT act as a native Ansible Control Node?
- [ ] A) Ubuntu Server 24.04 LTS
- [ ] B) macOS Sonoma
- [x] C) Windows Server 2022 (natively without WSL2 or containers)
- [ ] D) Red Hat Enterprise Linux 9

<details>
<summary>Explanation</summary>
`ansible-core` relies on POSIX process forking (`fork()`), UNIX domain sockets, and POSIX signal handling. Windows can be a **Managed Node** (via WinRM or OpenSSH), but cannot run as a native Control Node outside WSL2 or a Linux container.
</details>

---

#### Q2. What is the highest-priority configuration source for `ansible.cfg` file selection?
- [x] A) The path specified in the `ANSIBLE_CONFIG` environment variable
- [ ] B) `./ansible.cfg` in the current working directory
- [ ] C) `~/.ansible.cfg` in the user's home directory
- [ ] D) `/etc/ansible/ansible.cfg`

<details>
<summary>Explanation</summary>
Ansible checks in strict first-match-wins order: (1) `ANSIBLE_CONFIG`, (2) `./ansible.cfg`, (3) `~/.ansible.cfg`, (4) `/etc/ansible/ansible.cfg`. Multiple config files are never merged.
</details>

---

#### Q3. You run `ansible-playbook` in `/tmp/deploy` which contains a valid `ansible.cfg`, yet Ansible ignores it and uses `/etc/ansible/ansible.cfg`. What is the most likely reason?
- [ ] A) `ansible.cfg` files are forbidden inside directories named `deploy`
- [x] B) `/tmp/deploy` is world-writable (`o+w`), so Ansible refuses to load `./ansible.cfg` for security
- [ ] C) `/etc/ansible/ansible.cfg` always takes precedence over `./ansible.cfg`
- [ ] D) `ansible.cfg` must be named `.ansible.cfg` inside non-home directories

<details>
<summary>Explanation</summary>
To prevent untrusted users from injecting malicious plugin paths in shared directories, Ansible deliberately skips `./ansible.cfg` whenever the current working directory is world-writable (`chmod o+w`). Fix permissions (`chmod 755`) or explicitly export `ANSIBLE_CONFIG`.
</details>

---

#### Q4. Which setting in `/etc/sudoers` on a managed Linux host causes `pipelining = True` in `ansible.cfg` to fail?
- [ ] A) `Defaults env_reset`
- [ ] B) `Defaults secure_path="/usr/sbin:/usr/bin"`
- [x] C) `Defaults requiretty`
- [ ] D) `ansible ALL=(ALL) NOPASSWD: ALL`

<details>
<summary>Explanation</summary>
SSH pipelining streams Python module code directly over `stdin` without allocating a pseudo-terminal (PTY). If `sudo` enforces `requiretty`, escalated commands fail with `sudo: sorry, you must have a tty to run sudo`. Adding `Defaults:ansible !requiretty` resolves this cleanly.
</details>

---

#### Q5. How does Ansible package and execute a Python module on a Linux managed node?
- [ ] A) It invokes a persistent `ansible-agent` daemon listening on TCP port 5432
- [x] B) It bundles the module, `module_utils`, and arguments into an AnsiballZ Python zip payload, runs it over SSH, parses stdout JSON, and removes temp files
- [ ] C) It compiles the YAML playbook into a native ELF binary and uploads it via FTP
- [ ] D) It clones the playbook Git repo onto every managed node before execution

<details>
<summary>Explanation</summary>
Ansible constructs a self-contained Python wrapper called **AnsiballZ** on the Control Node, transfers or pipes it over SSH, executes it via the remote Python interpreter, reads structured JSON from stdout, and cleans up transient files.
</details>

---

#### Q6. You connect via SSH as `ansible_svc` and run a task with `become: true` and `become_user: postgres`. It fails with `Failed to set permissions on the temporary files`. Which is the MOST secure recommended fix?
- [ ] A) Set `allow_world_readable_tmpfiles = True` in `ansible.cfg`
- [ ] B) Enable `PermitRootLogin yes` and SSH directly as root
- [x] C) Enable `pipelining = True` in `ansible.cfg` (or install POSIX `acl`/`setfacl` on managed nodes)
- [ ] D) Run `chmod 777 /home/ansible_svc/.ansible/tmp`

<details>
<summary>Explanation</summary>
`pipelining = True` streams modules over stdin without writing temporary files on disk, and `setfacl` grants read/execute permissions strictly to `postgres` rather than making temp files world-readable to every local user.
</details>

---

#### Q7. Which OpenSSH token in `control_path` prevents `path too long for Unix domain socket` errors when managing hosts with long cloud FQDNs?
- [ ] A) `%%h-%%p-%%r`
- [x] B) `%%C`
- [ ] C) `%%u-%%n`
- [ ] D) `%%f-%%t`

<details>
<summary>Explanation</summary>
`%C` (escaped as `%%C` in INI `ansible.cfg`) instructs OpenSSH to expand a fixed-length 40-character SHA1 hash of `%l%h%p%r`, guaranteeing the UNIX socket filename stays safely below the 108-byte kernel limit.
</details>

---

#### Q8. What is the primary difference between installing `ansible-core` versus `ansible` via pip?
- [ ] A) `ansible-core` is commercial software while `ansible` is open source
- [x] B) `ansible-core` installs only the minimal CLI engine and `ansible.builtin` modules, whereas `ansible` bundles `ansible-core` plus ~100 curated community collections
- [ ] C) `ansible-core` cannot execute playbooks—only ad-hoc commands
- [ ] D) `ansible` does not include `ansible-vault`

<details>
<summary>Explanation</summary>
Since Ansible 2.10+, `ansible-core` provides the lean engine and `ansible.builtin` collection, while the `ansible` community package is a larger meta-package pulling in ~100 vendor and community collections.
</details>

---

#### Q9. Why is OpenSSH `ProxyJump` preferred over SSHing into a bastion host and storing the automation private key there?
- [ ] A) `ProxyJump` disables encryption for faster throughput
- [x] B) `ProxyJump` tunnels an end-to-end encrypted SSH session directly from the Control Node to the private target, keeping private keys strictly off the bastion host
- [ ] C) `ProxyJump` works without an OpenSSH server on the managed node
- [ ] D) `ProxyJump` automatically installs Python on private hosts

<details>
<summary>Explanation</summary>
With `ProxyJump`, the bastion only acts as a TCP forwarder for an opaque encrypted tunnel; the private key never leaves the Control Node, drastically reducing blast radius if a bastion is compromised.
</details>

---

#### Q10. Which command displays ONLY the `ansible.cfg` settings that differ from built-in defaults along with the exact file or environment variable that set them?
- [ ] A) `ansible-config view`
- [ ] B) `ansible --list-config`
- [x] C) `ansible-config dump --only-changed`
- [ ] D) `ansible-doc --config`

<details>
<summary>Explanation</summary>
`ansible-config dump --only-changed` prints every non-default configuration setting alongside its exact origin (for example `(/repo/ansible.cfg)` or `(env: ANSIBLE_FORKS)`), making configuration debugging instant.
</details>

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 10 - Hands On Practice](./10-Hands-On-Practice.md) | [Index](../../../README.md) | [12 - Quick Revision →](./12-Quick-Revision.md) |
