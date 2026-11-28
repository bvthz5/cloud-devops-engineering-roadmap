# 08 - Troubleshooting Architecture, `ansible.cfg`, SSH & Privilege Escalation

When an Ansible run fails at the transport, configuration, or privilege-escalation layer, guessing wastes hours. Always isolate the exact layer—**Config -> Inventory -> SSH Transport -> Become -> Remote Python Execution**—using systematic verbosity flags.

---

## 1. The 4-Level Diagnostic Toolkit

| Command / Env Var | What It Reveals | When to Use |
| :--- | :--- | :--- |
| `ansible-config dump --only-changed` | Active `ansible.cfg` path, overridden settings, and env var leaks | Wrong user, wrong inventory, or ignored `ansible.cfg` |
| `ansible host -m ping -vvv` | Exact OpenSSH command line, ControlMaster socket path, `become` command | SSH key rejection, host key failures, ProxyJump drops |
| `ansible host -m ping -vvvv` | Full OpenSSH wire-level debug (`ssh -vvv`) including key offers and auth order | `Permission denied (publickey)`, Bastion auth, agent issues |
| `ANSIBLE_KEEP_REMOTE_FILES=1 ansible-playbook ... -vvv` | Preserves the AnsiballZ Python payload in `~/.ansible/tmp/` on target host | Deep module crashes, Python import errors on managed node |
| `ANSIBLE_DEBUG=1` | Internal `ansible-core` task queue, plugin loading, and fork timings | Hanging plays, plugin discovery issues |

---

## 2. Comprehensive Error & Resolution Matrix

| Error Message | Layer | Root Cause | Production Fix |
| :--- | :--- | :--- | :--- |
| `[WARNING]: Ansible is being run in a world writable directory, ignoring it as an ansible.cfg source` | Config | Current folder has `chmod o+w` (`0777`), e.g. `/tmp` or WSL `/mnt/c/`. | `chmod 755 .` on Linux/WSL, or `export ANSIBLE_CONFIG=$(pwd)/ansible.cfg`. |
| `UNREACHABLE! => Host key verification failed.` | SSH | Target host's SSH fingerprint is absent or changed in `~/.ssh/known_hosts`. | Run `ssh-keyscan -H <ip> >> ~/.ssh/known_hosts` (or set `host_key_checking = False` strictly for ephemeral cloud labs). |
| `UNREACHABLE! => Permission denied (publickey).` | SSH | Wrong `ansible_user`, wrong key file, key mode != `0600`, or remote `~/.ssh/authorized_keys` mode != `0600`. | Run with `-vvvv` to inspect offered key paths; fix `chmod 600 ~/.ssh/key` locally and `chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys` on target. |
| `UNREACHABLE! => unix_listener: cannot bind to path ... too long for Unix domain socket` | SSH | `control_path` exceeded Linux's 108-byte UNIX socket path limit on long cloud FQDNs. | Set `control_path = %(directory)s/%%C` in `ansible.cfg` (`%C` uses a fixed 40-char hash). |
| `Missing sudo password` | Become | Target user lacks `NOPASSWD` in sudoers and `-K` / `ansible_become_password` was not provided. | Add `ansible_svc ALL=(ALL) NOPASSWD: ALL` to `/etc/sudoers.d/ansible_svc` or pass `-K`. |
| `sudo: sorry, you must have a tty to run sudo` | Become + Pipelining | `pipelining = True` is active, but target `/etc/sudoers` enforces `Defaults requiretty`. | Add `Defaults:ansible_svc !requiretty` to `/etc/sudoers.d/ansible_svc` (or disable `pipelining`). |
| `Timeout (12s) waiting for privilege escalation prompt` | Become | Non-standard sudo prompt, slow DNS reverse lookup in `sudo` (missing hostname in `/etc/hosts`), or hung PAM module. | Ensure target hostname resolves in `/etc/hosts`; increase `timeout = 30` in `ansible.cfg`. |
| `Failed to set permissions on the temporary files Ansible needs to create when becoming an unprivileged user` | Become | Connecting as non-root `ansible_svc` and using `become_user: postgres` without pipelining or ACLs. | Enable `pipelining = True` in `ansible.cfg` or install `acl` (`setfacl`) on the managed node. |
| `/bin/sh: 1: /usr/bin/python: not found` | Remote Python | Minimal Ubuntu/Debian/container target has Python 3 only, or no Python installed at all. | Set `ansible_python_interpreter: /usr/bin/python3` (or bootstrap Python via `ansible.builtin.raw` with `gather_facts: false`). |
| `Too many authentication failures` | SSH | `ssh-agent` has 6+ keys loaded and tries all of them before reaching the right key, hitting `MaxAuthTries`. | Add `-o IdentitiesOnly=yes` to `ansible_ssh_common_args` and explicitly set `private_key_file`. |

---

## 3. Deep-Dive Walkthroughs of Tricky Production Outages

### Deep Dive A: Debugging `Permission denied (publickey)` in 60 Seconds
Run a single targeted `-vvvv` probe and inspect three specific lines in the OpenSSH trace:
```bash
ansible web01 -m ansible.builtin.ping -vvvv 2>&1 | grep -E "Offering|Authentications|Trying|debug1: Connecting|identity file"
```
1. **`debug1: Connecting to ...`**: Confirms IP/port and whether `ProxyJump` is used.
2. **`debug1: identity file ... type -1`**: Means the private key path in `ansible.cfg` or inventory **does not exist**.
3. **`debug1: Offering public key: ...` followed by no `Server accepts key`**: Check target `/var/log/auth.log` (Debian/Ubuntu) or `/var/log/secure` (RHEL) — OpenSSH logs exact permission/ownership rejections there (`Authentication refused: bad ownership or modes for directory /home/ansible_svc`).

### Deep Dive B: Bootstrapping Minimal Nodes Missing Python 3
Standard Ansible modules (including `ping` and `apt`) require Python on the managed node. If you launch a barebones Ubuntu minimal image or Alpine container lacking Python:

```yaml
---
- name: Bootstrap Python 3 on Barebones Managed Nodes
  hosts: minimal_nodes
  gather_facts: false  # MUST disable fact gathering before Python exists!
  become: true

  tasks:
    - name: Install python3 via raw SSH command (no Python needed)
      ansible.builtin.raw: |
        test -e /usr/bin/python3 || (apt-get update && apt-get install -y python3-minimal)
      register: bootstrap_out
      changed_when: "'Setting up python3' in bootstrap_out.stdout"

    - name: Now gather facts normally using Python 3
      ansible.builtin.setup:
```

### Deep Dive C: Inspecting a Failing AnsiballZ Payload Live
When a module throws an opaque Python traceback on a single server:
```bash
# 1. Re-run keeping the remote Python wrapper file intact
ANSIBLE_KEEP_REMOTE_FILES=1 ansible web01 -m ansible.builtin.setup -vvv

# 2. Note the printed remote path, e.g. /home/ansible_svc/.ansible/tmp/ansible-tmp-1732.../AnsiballZ_setup.py
# 3. SSH to web01 and explode the zip archive to inspect exact module code and run under pdb
ssh ansible_svc@web01 "python3 /home/ansible_svc/.ansible/tmp/ansible-tmp-.../AnsiballZ_setup.py explode"
ssh ansible_svc@web01 "python3 /home/ansible_svc/.ansible/tmp/ansible-tmp-.../AnsiballZ_setup.py execute"
```
Remember to clean up `~/.ansible/tmp/` afterward and unset `ANSIBLE_KEEP_REMOTE_FILES`.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 07 - Real World Scenarios](./07-Real-World-Scenarios.md) | [Index](../../../README.md) | [09 - Interview QA →](./09-Interview-QA.md) |
