# 07 - Real-World Architecture Scenarios: Bastions, Air-Gapped & Zero-SSH Fleets

Real enterprise networks rarely place production database and application servers on public IP addresses with direct port 22 access from a developer laptop. Below are four battle-tested Ansible architectural patterns used in regulated cloud and hybrid-cloud organizations.

---

## Scenario 1: Private Subnet Fleet Behind a Hardened Bastion / Jump Host

### Architecture
Production database and application servers sit in isolated private VPC subnets (`10.20.0.0/16`) with zero public IP addresses and security groups permitting port 22 **only** from a hardened Bastion Host.

```text
┌────────────────────┐      SSH (22)      ┌────────────────────┐      SSH (22)      ┌────────────────────┐
│  Control Node / CI │ ═════════════════► │  Hardened Bastion  │ ═════════════════► │  Private DB Tier   │
│  (Corporate / VPC) │  (ControlMaster)   │  bastion.corp.net  │  (ProxyJump -W)    │  10.20.4.15, .16   │
└────────────────────┘                    └────────────────────┘                    └────────────────────┘
                                          *Zero private keys stored on Bastion!*
```

### Production Solution (Zero Keys on Bastion via `ProxyJump`)
Never copy your SSH private key onto the Bastion Host! OpenSSH `ProxyJump` (`-J`) tunnels an end-to-end encrypted SSH connection directly from the Control Node to the private target through the bastion's TCP forwarding socket (`-W %h:%p`).

**`inventories/production/group_vars/private_vpc.yml`:**
```yaml
---
ansible_user: ansible_svc
ansible_ssh_private_key_file: ~/.ssh/ansible_prod_ed25519
ansible_ssh_common_args: >-
  -o ProxyJump=bastion_user@bastion.prod.corp.net:2222
  -o StrictHostKeyChecking=accept-new
  -o ServerAliveInterval=30
```

**Matching `ansible.cfg` for high-speed multiplexed jumps:**
```ini
[ssh_connection]
ssh_args = -o ControlMaster=auto -o ControlPersist=300s
control_path = ~/.ansible/cp/%%C
pipelining = True
```

> **Bastion Hardening Requirement:** On the Bastion Host's `/etc/ssh/sshd_config`, ensure `AllowTcpForwarding yes` (specifically local forwarding for `ProxyJump`) is enabled for the `bastion_user` match block, while disabling interactive shell login (`ForceCommand /sbin/nologin` or `/bin/false` is fine for pure TCP jump users if `-W` is permitted via `PermitOpen 10.20.*:22`).

---

## Scenario 2: Zero-SSH AWS Private Fleet Using AWS Systems Manager (SSM)

### Architecture
Security compliance mandates **zero inbound port 22** on any EC2 security group and **no Bastion hosts to patch**. Instead, every EC2 instance runs the pre-installed AWS SSM Agent with an outbound-only HTTPS (port 443) channel to the AWS SSM control plane.

```text
┌────────────────────┐   HTTPS (443) IAM   ┌────────────────────┐   Outbound 443    ┌────────────────────┐
│  Control Node / CI │ ══════════════════► │   AWS SSM Service  │ ◄════════════════ │  Private EC2 Node  │
│  (aws_ssm plugin)  │  + S3 Staging Bkt   │   (Session Mgr)    │   (SSM Agent)     │  NO PORT 22 OPEN!  │
└────────────────────┘                     └────────────────────┘                   └────────────────────┘
```

### Production Solution (`community.aws.aws_ssm` Connection Plugin)
Install the collection and the AWS Session Manager CLI plugin (`session-manager-plugin`), then configure the inventory:

```yaml
# inventories/aws_ssm/group_vars/all.yml
---
ansible_connection: community.aws.aws_ssm
ansible_aws_ssm_region: us-east-1
# S3 bucket used transparently by aws_ssm to transfer module payloads > chunk limit
ansible_aws_ssm_bucket_name: corp-ansible-ssm-staging-us-east-1
ansible_aws_ssm_s3_addressing_style: virtual
ansible_python_interpreter: /usr/bin/python3
```

**Tradeoffs to Understand:**
- **Pros:** Zero open inbound SSH ports, full IAM RBAC + CloudTrail audit trail of every session, no SSH keys to rotate.
- **Cons:** Slower latency than SSH + `ControlMaster` + `pipelining` because module payloads transit via S3 and SSM Session Manager; requires an encrypted S3 bucket with a 1-day lifecycle auto-delete rule.

---

## Scenario 3: Air-Gapped / Dark-Site Enterprise Environments

### Architecture
Defense, banking, and telecom data centers often forbid outbound internet access from the Control Node (no access to PyPI, GitHub, or `galaxy.ansible.com`).

### Production Solution (Offline Artifact Bundle + Execution Environment)
On an **internet-connected staging build host** matching the target OS architecture:
```bash
# 1. Download all Python wheels for offline installation
mkdir -p offline_bundle/{wheels,collections}
pip download -r requirements.txt -d offline_bundle/wheels/

# 2. Download all pinned Ansible Collection tarballs (plus transitive dependencies)
ansible-galaxy collection download -r collections/requirements.yml -p offline_bundle/collections/

# 3. Package & verify SHA256 checksum before air-gap transfer
tar -czf ansible-offline-bundle-2026.tar.gz offline_bundle/
sha256sum ansible-offline-bundle-2026.tar.gz > ansible-offline-bundle-2026.tar.gz.sha256
```

Inside the **air-gapped Control Node**:
```bash
sha256sum -c ansible-offline-bundle-2026.tar.gz.sha256
tar -xzf ansible-offline-bundle-2026.tar.gz

# Install ansible-core purely from local wheels (zero network calls)
python3 -m venv /opt/ansible-venv
/opt/ansible-venv/bin/pip install --no-index --find-links=offline_bundle/wheels -r requirements.txt

# Install collections from offline manifest
/opt/ansible-venv/bin/ansible-galaxy collection install \
  -r offline_bundle/collections/requirements.yml \
  -p ./collections --offline
```

---

## Scenario 4: Single-Playbook Heterogeneous Hybrid Fleet (Linux + Windows + Containers)

### Architecture
A single release pipeline must verify a Linux Nginx proxy, configure a Windows IIS worker over WinRM HTTPS, and run a diagnostic command inside a Docker container—all orchestrated from one inventory and one playbook using per-group **Connection Plugins**.

```yaml
# inventory/hybrid_hosts.yml
---
all:
  children:
    linux_proxies:
      vars:
        ansible_connection: ssh
        ansible_user: ansible_svc
      hosts:
        proxy-01.corp.net:
          ansible_host: 10.10.1.10

    windows_workers:
      vars:
        ansible_connection: winrm
        ansible_port: 5986
        ansible_winrm_transport: ntlm
        ansible_winrm_server_cert_validation: validate
        ansible_user: svc_ansible
      hosts:
        win-app-01.corp.net:
          ansible_host: 10.10.2.20

    local_containers:
      vars:
        ansible_connection: community.docker.docker
        ansible_user: root
      hosts:
        redis_cache_container: {}
```

**Multi-Play Orchestration (`playbooks/hybrid_check.yml`):**
```yaml
---
- name: Verify Linux Edge Proxies
  hosts: linux_proxies
  tasks:
    - name: Confirm SSH + Python reachability
      ansible.builtin.ping:

- name: Verify Windows Application Workers
  hosts: windows_workers
  tasks:
    - name: Confirm WinRM + PowerShell reachability
      ansible.windows.win_ping:

- name: Verify Local Container Without SSH Daemon
  hosts: local_containers
  gather_facts: false
  tasks:
    - name: Ping Redis via docker exec
      ansible.builtin.raw: redis-cli ping
      register: redis_out
      changed_when: false
```

Because each play specifies its target group, Ansible automatically loads the exact transport plugin (`ssh`, `winrm`, or `docker`) without changing a single engine setting.

---

| Previous | Index | Next |
| :--- | :---: | ---: |
| [← 06 - Ansible Engine vs Core vs Collections Evolution](./06-Ansible-Engine-vs-Core-vs-Collections-Evolution.md) | [Index](../../../README.md) | [08 - Troubleshooting →](./08-Troubleshooting.md) |
