# 10 - Hands-On Demo Project: Control Node + 2 Managed Ubuntu Nodes + SSH Trust & Hardened `ansible.cfg`

## Demo Project Goal
Build a complete, production-style 3-node Ansible architecture (**1 Control Node + 2 Managed Ubuntu 24.04 Nodes**), establish Ed25519 SSH key trust, configure least-privilege passwordless `sudo` with `!requiretty`, deploy a production-hardened `ansible.cfg`, and benchmark SSH pipelining performance end-to-end.

> **Flexible Execution:** You can run this demo on **3 real Ubuntu VMs / EC2 instances** OR spin up the included **Docker Compose 2-Node Ubuntu SSH Lab** directly on your laptop/WSL2 in 60 seconds!

---

## Architecture Topology

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                    HANDS-ON LAB ARCHITECTURE                            │
│                                                                         │
│   [Control Node: Local Linux / WSL2]                                    │
│   ├── Python venv (~/.venvs/ansible-lab) with ansible-core              │
│   ├── SSH Key: ~/.ssh/ansible_lab_ed25519 (0600)                        │
│   └── Project: ~/ansible-foundation-demo/                               │
│         ├── ansible.cfg          (pipelining=True, ControlMaster)       │
│         └── inventory/hosts.yml  (web01, web02)                         │
│                    │                                  │                 │
│        SSH :2221   │                                  │  SSH :2222      │
│                    ▼                                  ▼                 │
│   ┌────────────────────────────┐      ┌────────────────────────────┐    │
│   │ Managed Node 1 (web01)     │      │ Managed Node 2 (web02)     │    │
│   │ Ubuntu 24.04 + OpenSSH     │      │ Ubuntu 24.04 + OpenSSH     │    │
│   │ Python 3 + ansible_svc     │      │ Python 3 + ansible_svc     │    │
│   │ /etc/sudoers.d/ansible_svc │      │ /etc/sudoers.d/ansible_svc │    │
│   └────────────────────────────┘      └────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Step 1: Install `ansible-core` Cleanly in a Python Virtual Environment

On your **Control Node** (Ubuntu/Debian/WSL2/macOS):
```bash
# Install system prerequisites (Ubuntu/Debian)
sudo apt update && sudo apt install -y python3-venv python3-pip openssh-client

# Create dedicated project workspace and isolated Python venv
mkdir -p ~/ansible-foundation-demo/{inventory,lab-docker}
cd ~/ansible-foundation-demo

python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip
pip install "ansible-core>=2.17,<2.18"

# Verify installation
ansible --version
```

---

## Step 2: Provision 2 Managed Ubuntu Nodes

### Option A: Instant Local 2-Node Ubuntu Lab via Docker Compose
Create `lab-docker/Dockerfile`:
```dockerfile
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y \
    openssh-server sudo python3 acl iproute2 curl \
    && rm -rf /var/lib/apt/lists/* \
    && mkdir -p /run/sshd

# Create dedicated Ansible automation user with temporary bootstrap password
RUN useradd -m -s /bin/bash ansible_svc \
    && echo "ansible_svc:LabBootstrapPass!" | chpasswd

# Configure passwordless sudo with !requiretty (required for SSH pipelining)
RUN echo 'Defaults:ansible_svc !requiretty' > /etc/sudoers.d/ansible_svc \
    && echo 'ansible_svc ALL=(ALL) NOPASSWD: ALL' >> /etc/sudoers.d/ansible_svc \
    && chmod 0440 /etc/sudoers.d/ansible_svc \
    && visudo -cf /etc/sudoers.d/ansible_svc

# Disable direct root SSH login (security best practice)
RUN sed -i 's/^#*PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config

EXPOSE 22
CMD ["/usr/sbin/sshd", "-D"]
```

Create `lab-docker/docker-compose.yml`:
```yaml
services:
  web01:
    build: .
    container_name: ansible-web01
    hostname: web01
    ports:
      - "127.0.0.1:2221:22"
  web02:
    build: .
    container_name: ansible-web02
    hostname: web02
    ports:
      - "127.0.0.1:2222:22"
```

Launch both managed nodes:
```bash
cd ~/ansible-foundation-demo/lab-docker
docker compose up -d --build
docker compose ps
cd ~/ansible-foundation-demo
```

*(Option B — Real VMs / EC2: Simply create `ansible_svc` and `/etc/sudoers.d/ansible_svc` on 2 Ubuntu VMs, and replace `127.0.0.1` + ports `2221`/`2222` in Step 4 with your VMs' real IPs and port `22`.)*

---

## Step 3: Establish Ed25519 SSH Trust & Known Hosts

```bash
# 1. Generate a dedicated Ed25519 key pair (no passphrase for automated lab; use passphrase + ssh-agent in prod)
ssh-keygen -t ed25519 -a 100 -C "ansible-control@foundation-lab" -f ~/.ssh/ansible_lab_ed25519 -N ""
chmod 600 ~/.ssh/ansible_lab_ed25519

# 2. Copy public key to both managed nodes (enter password: LabBootstrapPass!)
ssh-copy-id -i ~/.ssh/ansible_lab_ed25519.pub -p 2221 ansible_svc@127.0.0.1
ssh-copy-id -i ~/.ssh/ansible_lab_ed25519.pub -p 2222 ansible_svc@127.0.0.1

# 3. Verify passwordless non-interactive SSH login works on both nodes
ssh -i ~/.ssh/ansible_lab_ed25519 -o BatchMode=yes -p 2221 ansible_svc@127.0.0.1 "hostname && sudo whoami"
ssh -i ~/.ssh/ansible_lab_ed25519 -o BatchMode=yes -p 2222 ansible_svc@127.0.0.1 "hostname && sudo whoami"
```

Expected output for each command:
```text
web01
root
```

---

## Step 4: Create Production `ansible.cfg` & YAML Inventory

Create `~/ansible-foundation-demo/ansible.cfg`:
```ini
[defaults]
inventory               = ./inventory/hosts.yml
remote_user             = ansible_svc
private_key_file        = ~/.ssh/ansible_lab_ed25519
host_key_checking       = True
forks                   = 10
interpreter_python      = auto_silent
retry_files_enabled     = False
stdout_callback         = ansible.builtin.default
result_format           = yaml

[inventory]
unparsed_is_failed      = True

[privilege_escalation]
become                  = False
become_method           = sudo
become_user             = root
become_ask_pass         = False

[ssh_connection]
ssh_args                = -o ControlMaster=auto -o ControlPersist=120s -o IdentitiesOnly=yes
control_path            = ~/.ansible/cp/%%C
pipelining              = True
```

Create `~/ansible-foundation-demo/inventory/hosts.yml`:
```yaml
---
all:
  children:
    webservers:
      hosts:
        web01:
          ansible_host: 127.0.0.1
          ansible_port: 2221
        web02:
          ansible_host: 127.0.0.1
          ansible_port: 2222
```

---

## Step 5: Verify Config Hierarchy, Ping, Escalation & Pipelining Benchmark

### 5.1 Audit Active Configuration Source
```bash
ansible --version
ansible-config dump --only-changed
```
Confirm `config file = .../ansible-foundation-demo/ansible.cfg` (and NOT ignored due to world-writable directory!).

### 5.2 Validate Agentless SSH + Python Connectivity (`ping`)
```bash
ansible all -m ansible.builtin.ping
```
Expected Output:
```yaml
web01 | SUCCESS => {
    "changed": false,
    "ping": "pong"
}
web02 | SUCCESS => {
    "changed": false,
    "ping": "pong"
}
```

### 5.3 Validate Privilege Escalation (`become`) & Least-Privilege Separation
```bash
# Unprivileged run (executes as ansible_svc)
ansible webservers -m ansible.builtin.command -a "id -un"

# Escalated run (executes as root via sudo -H -S -n)
ansible webservers -b -m ansible.builtin.command -a "id -un"
```

### 5.4 Benchmark SSH Pipelining Speed Difference
Run a 5-task mini-playbook with `ANSIBLE_PIPELINING=False` vs `ANSIBLE_PIPELINING=True` and observe the wall-clock difference:
```bash
cat <<'EOF' > verify_foundation.yml
---
- name: Verify Agentless Push, Facts & Privilege Escalation
  hosts: webservers
  become: true
  tasks:
    - name: Confirm OS version from gathered facts
      ansible.builtin.debug:
        msg: "{{ inventory_hostname }} runs {{ ansible_facts['distribution'] }} {{ ansible_facts['distribution_version'] }} (Python {{ ansible_facts['python_version'] }})"

    - name: Disable SSH PasswordAuthentication now that Ed25519 trust is verified
      ansible.builtin.lineinfile:
        path: /etc/ssh/sshd_config
        regexp: '^#?PasswordAuthentication'
        line: 'PasswordAuthentication no'
        validate: '/usr/sbin/sshd -t -f %s'

    - name: Verify effective UID inside escalated task
      ansible.builtin.command: whoami
      register: whoami_out
      changed_when: false

    - name: Assert root escalation succeeded
      ansible.builtin.assert:
        that:
          - whoami_out.stdout == 'root'
EOF

# Compare execution speed: Pipelining OFF vs ON
time ANSIBLE_PIPELINING=False ansible-playbook verify_foundation.yml
time ANSIBLE_PIPELINING=True  ansible-playbook verify_foundation.yml
```

### 5.5 Lab Teardown
```bash
cd ~/ansible-foundation-demo/lab-docker && docker compose down -v
```

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 09 - Interview QA](./09-Interview-QA.md) | [Index](../../../README.md) | [11 - MCQ →](./11-MCQ.md) |
