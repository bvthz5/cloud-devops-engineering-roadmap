# Chapter 61 — Complete DevSecOps Project

---

## ⚡ Chapter 61: Core Questions & Answers

### Q1. How do you set up the GitHub monorepo/multirepo structure with branch protection and pre-commit security?

**Difficulty:** Intermediate | **Answer:** A DevSecOps repository shifts security left before code even reaches CI. Use a clean directory layout separating app code, Terraform IaC, Ansible playbooks, and Kubernetes manifests, enforce **pre-commit secret/lint hooks** locally via `.pre-commit-config.yaml`, and require signed commits + status checks on `main`.

- **Recommended Monorepo Layout:**
  ```text
  devsecops-platform/
  ├── app/                   # Application source + Dockerfile
  ├── infra/terraform/       # Cloud VPC, EKS/AKS, Key Vault, KMS
  ├── infra/ansible/         # OS hardening roles
  ├── k8s/                   # Helm charts / Kustomize overlays
  ├── .github/workflows/     # CI/CD + Security gates
  ├── .pre-commit-config.yaml
  └── .gitleaks.toml
  ```

- **Shift-Left Secret & IaC Guardrails (`.pre-commit-config.yaml`):**
  ```yaml
  repos:
    - repo: https://github.com/gitleaks/gitleaks
      rev: v8.21.2
      hooks:
        - id: gitleaks
    - repo: https://github.com/antonbabenko/pre-commit-terraform
      rev: v1.96.1
      hooks:
        - id: terraform_fmt
        - id: terraform_validate
        - id: terraform_trivy
  ```

- **Verification:**
  ```bash
  pipx install pre-commit && pre-commit install
  pre-commit run --all-files
  ```

---

### Q2. How do you provision cloud infrastructure securely with Terraform (remote state, encryption, least privilege)?

**Difficulty:** Advanced | **Answer:** Terraform state contains sensitive infrastructure metadata, so store it in an **encrypted, versioned, locked remote backend** (e.g., S3 + KMS + DynamoDB or Azure Storage with RBAC), authenticate CI via **OIDC** (no static cloud keys), and statically scan IaC templates with `trivy config` / `checkov`.

- **Hardened AWS Remote State Backend (`backend.tf`):**
  ```hcl
  terraform {
    required_version = ">= 1.7.0"
    backend "s3" {
      bucket         = "org-prod-tfstate-us-east-1"
      key            = "devsecops/prod/terraform.tfstate"
      region         = "us-east-1"
      encrypt        = true
      kms_key_id     = "alias/tfstate-cmk"
      dynamodb_table = "terraform-state-locks"
    }
  }
  ```

- **Least-Privilege IAM & IaC Security Scan:**
  - Scope CI OIDC role strictly to `repo:org/devsecops-platform:ref:refs/heads/main`.
  - Block unencrypted EBS volumes, public S3 buckets, and `0.0.0.0/0` SSH rules before `apply`:
  ```bash
  trivy config --severity CRITICAL,HIGH --exit-code 1 ./infra/terraform
  ```

- **Verification:**
  ```bash
  terraform init -backend=true
  terraform plan -out=tfplan
  trivy config ./infra/terraform
  ```

---

### Q3. How do you configure and harden OS baselines with Ansible?

**Difficulty:** Intermediate | **Answer:** **Ansible** codifies repeatable **CIS Benchmark** OS hardening across bastion hosts and worker nodes—enforcing SSH lockdown, kernel `sysctl` parameters, `auditd` syscall auditing, firewall rules, and automatic security updates idempotently.

- **OS Hardening Playbook (`infra/ansible/hardening.yml`):**
  ```yaml
  - name: Harden Ubuntu Production Nodes
    hosts: all
    become: true
    tasks:
      - name: Ensure SSH hardening drop-in is present
        ansible.builtin.copy:
          dest: /etc/ssh/sshd_config.d/99-hardening.conf
          mode: "0644"
          content: |
            PermitRootLogin no
            PasswordAuthentication no
            X11Forwarding no
            MaxAuthTries 3
        notify: Reload SSH

      - name: Enforce hardened sysctl kernel parameters
        ansible.posix.sysctl:
          name: "{{ item.key }}"
          value: "{{ item.value }}"
          sysctl_file: /etc/sysctl.d/99-cis.conf
          reload: true
        loop:
          - { key: "net.ipv4.tcp_syncookies", value: "1" }
          - { key: "net.ipv4.conf.all.rp_filter", value: "1" }
          - { key: "net.ipv4.conf.all.accept_redirects", value: "0" }

      - name: Install and enable auditd & fail2ban
        ansible.builtin.apt:
          name: [auditd, fail2ban, unattended-upgrades]
          state: present
          update_cache: true

    handlers:
      - name: Reload SSH
        ansible.builtin.service:
          name: ssh
          state: reloaded
  ```

- **Verification:**
  ```bash
  ansible-playbook -i inventory.ini infra/ansible/hardening.yml --check --diff
  ansible-playbook -i inventory.ini infra/ansible/hardening.yml
  ```

---

### Q4. How do you containerize the application cleanly with distroless/non-root Docker builds?

**Difficulty:** Intermediate | **Answer:** **Distroless** runtime images contain only your application binary/runtime and CA certificates—no shell (`sh`/`bash`), no `curl`, no package manager (`apk`/`apt`)—drastically shrinking CVE exposure and preventing attackers from spawning interactive shells even if RCE occurs.

- **Distroless Multi-Stage `Dockerfile` (`app/Dockerfile`):**
  ```dockerfile
  FROM golang:1.23-alpine AS builder
  WORKDIR /src
  COPY go.mod go.sum ./
  RUN go mod download
  COPY . .
  RUN CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags="-s -w" -o /out/server ./cmd/server

  # Distroless nonroot runtime (UID 65532, zero shell/apk)
  FROM gcr.io/distroless/static-debian12:nonroot
  WORKDIR /
  COPY --from=builder /out/server /server
  USER nonroot:nonroot
  EXPOSE 8080
  ENTRYPOINT ["/server"]
  ```

- **Verification:**
  ```bash
  docker build -t app:distroless ./app
  docker inspect app:distroless --format '{{.Config.User}} {{.Size}}'
  # Confirm shell execution fails (no /bin/sh inside distroless)
  docker run --rm --entrypoint=/bin/sh app:distroless 2>&1 || true
  ```

---

### Q5. How do you deploy the workloads onto Kubernetes with RBAC and NetworkPolicies?

**Difficulty:** Advanced | **Answer:** Hardened Kubernetes deployments apply **defense-in-depth** inside the namespace: a **default-deny `NetworkPolicy`** blocking unauthorized lateral pod traffic, dedicated **least-privilege `ServiceAccount` + `Role`**, and **Pod Security Standards (`restricted`)** enforced at the namespace level.

- **Namespace Hardening + Default-Deny & Explicit Allow `NetworkPolicy`:**
  ```yaml
  apiVersion: v1
  kind: Namespace
  metadata:
    name: devsecops-prod
    labels:
      pod-security.kubernetes.io/enforce: restricted
      pod-security.kubernetes.io/warn: restricted
  ---
  apiVersion: networking.k8s.io/v1
  kind: NetworkPolicy
  metadata:
    name: default-deny-all
    namespace: devsecops-prod
  spec:
    podSelector: {}
    policyTypes: ["Ingress", "Egress"]
  ---
  apiVersion: networking.k8s.io/v1
  kind: NetworkPolicy
  metadata:
    name: allow-ingress-and-dns
    namespace: devsecops-prod
  spec:
    podSelector:
      matchLabels:
        app: secure-api
    policyTypes: ["Ingress", "Egress"]
    ingress:
      - from:
          - namespaceSelector:
              matchLabels:
                kubernetes.io/metadata.name: ingress-nginx
        ports:
          - protocol: TCP
            port: 8080
    egress:
      - to:
          - namespaceSelector:
              matchLabels:
                kubernetes.io/metadata.name: kube-system
            podSelector:
              matchLabels:
                k8s-app: kube-dns
        ports:
          - protocol: UDP
            port: 53
  ```

- **Verification:**
  ```bash
  kubectl apply -f k8s/network-policies.yaml
  kubectl -n devsecops-prod get networkpolicy
  kubectl auth can-i create secrets --as=system:serviceaccount:devsecops-prod:secure-api-sa -n devsecops-prod
  ```

---

### Q6. How do you orchestrate the end-to-end CI/CD pipeline with security gates?

**Difficulty:** Advanced | **Answer:** An end-to-end DevSecOps pipeline treats every security scanner as a **blocking quality gate** before artifacts reach production, uploads findings in **SARIF** format to GitHub Security tab, signs container images with **Cosign** (keyless OIDC), and deploys via GitOps.

- **Pipeline Gate Sequence:**
  ```text
  PR / Push ──► [1. Gitleaks Secret Scan]
                   │
                   ▼
                [2. Semgrep SAST + SCA]
                   │
                   ▼
                [3. Build Distroless Image] ──► [4. Trivy CVE + IaC Gate]
                                                       │ (0 CRITICAL/HIGH)
                                                       ▼
                                                [5. Cosign Sign & SBOM] ──► [6. GitOps Deploy]
  ```

- **Cosign Keyless Image Signing Snippet (GitHub Actions):**
  ```yaml
  - name: Install Cosign
    uses: sigstore/cosign-installer@v3

  - name: Sign container image with OIDC keyless identity
    run: |
      cosign sign --yes ghcr.io/${{ github.repository }}@${{ steps.build.outputs.digest }}
  ```

- **Verification:**
  ```bash
  cosign verify \
    --certificate-identity-regexp="https://github.com/<owner>/<repo>/.*" \
    --certificate-oidc-issuer="https://token.actions.githubusercontent.com" \
    ghcr.io/<owner>/<repo>@sha256:<digest>
  ```

---

### Q7. How do you integrate SAST, SCA, and container vulnerability scanning (Trivy / Semgrep)?

**Difficulty:** Intermediate | **Answer:** Combine **SAST** (**Semgrep**) to catch insecure code patterns (SQLi, hardcoded tokens, XSS), **SCA** (`trivy fs` / `npm audit`) to inspect third-party dependencies, and **Container + IaC scanning** (`trivy image`, `trivy config`) to block vulnerable base OS packages and cloud misconfigurations.

- **GitHub Actions Security Scanning Job (`.github/workflows/security.yml`):**
  ```yaml
  security-gates:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      security-events: write
    steps:
      - uses: actions/checkout@v4

      # 1. SAST with Semgrep
      - name: Run Semgrep SAST
        uses: semgrep/semgrep-action@v1
        with:
          config: p/security-audit p/owasp-top-ten

      # 2. SCA + IaC scan on repo
      - name: Run Trivy FS & Config Scan
        uses: aquasecurity/trivy-action@0.28.0
        with:
          scan-type: fs
          scan-ref: .
          scanners: vuln,secret,misconfig
          severity: CRITICAL,HIGH
          exit-code: "1"

      # 3. Container Image Scan + SARIF upload
      - name: Run Trivy Image Scan
        uses: aquasecurity/trivy-action@0.28.0
        with:
          image-ref: ghcr.io/${{ github.repository }}:sha-${{ github.sha }}
          format: sarif
          output: trivy-results.sarif
          severity: CRITICAL,HIGH
          exit-code: "1"

      - name: Upload SARIF to GitHub Security
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: trivy-results.sarif
  ```

- **Verification:**
  ```bash
  trivy fs --scanners vuln,secret,misconfig --severity CRITICAL,HIGH .
  ```

---

### Q8. How do you manage secrets securely across CI/CD and Kubernetes (Vault / Key Vault + External Secrets Operator)?

**Difficulty:** Advanced | **Answer:** Never commit Kubernetes `Secret` YAML manifests to Git. Store secrets centrally in **HashiCorp Vault** or **Azure Key Vault / AWS Secrets Manager**, authenticate workloads via **OIDC / Workload Identity**, and use **External Secrets Operator (ESO)** to sync secrets dynamically into cluster namespaces.

- **Step 1 — Install External Secrets Operator (ESO):**
  ```bash
  helm repo add external-secrets https://charts.external-secrets.io
  helm upgrade --install external-secrets external-secrets/external-secrets \
    -n external-secrets --create-namespace
  ```

- **Step 2 — Configure `SecretStore` (Vault/Azure Key Vault) & `ExternalSecret`:**
  ```yaml
  apiVersion: external-secrets.io/v1beta1
  kind: SecretStore
  metadata:
    name: vault-backend
    namespace: devsecops-prod
  spec:
    provider:
      vault:
        server: "https://vault.internal.example.com"
        path: "secret"
        version: "v2"
        auth:
          kubernetes:
            mountPath: "kubernetes"
            role: "devsecops-prod-role"
            serviceAccountRef:
              name: "secure-api-sa"
  ---
  apiVersion: external-secrets.io/v1beta1
  kind: ExternalSecret
  metadata:
    name: api-db-creds
    namespace: devsecops-prod
  spec:
    refreshInterval: 1h
    secretStoreRef:
      name: vault-backend
      kind: SecretStore
    target:
      name: api-db-secret
      creationPolicy: Owner
    data:
      - secretKey: DATABASE_URL
        remoteRef:
          key: prod/orders-api
          property: database_url
  ```

- **Verification:**
  ```bash
  kubectl -n devsecops-prod get externalsecret,secret
  kubectl -n devsecops-prod describe externalsecret api-db-creds | grep -A3 "Status:"
  ```

---

### Q9. How do you set up end-to-end monitoring, centralized logging, and Prometheus alerting?

**Difficulty:** Advanced | **Answer:** Full-stack observability pairs **Prometheus + Alertmanager** (golden signals: latency, traffic, errors, saturation) with **Fluent Bit / Promtail → Loki** (centralized pod & audit logs) and actionable **`PrometheusRule`** alerts routed to Slack/PagerDuty.

- **Alerting Rules (`prometheus-rules.yaml`):**
  ```yaml
  apiVersion: monitoring.coreos.com/v1
  kind: PrometheusRule
  metadata:
    name: devsecops-slo-alerts
    namespace: monitoring
    labels:
      release: monitoring
  spec:
    groups:
      - name: orders-api.rules
        rules:
          - alert: HighHttp5xxErrorRate
            expr: |
              sum(rate(http_requests_total{namespace="devsecops-prod",status=~"5.."}[5m]))
              / sum(rate(http_requests_total{namespace="devsecops-prod"}[5m])) > 0.05
            for: 5m
            labels:
              severity: critical
            annotations:
              summary: "5xx error rate > 5% on devsecops-prod"
          - alert: PodCrashLooping
            expr: rate(kube_pod_container_status_restarts_total{namespace="devsecops-prod"}[15m]) > 0
            for: 5m
            labels:
              severity: warning
            annotations:
              summary: "Pod {{ $labels.pod }} is restarting repeatedly"
  ```

- **Deploy Log Shipping (`loki-stack` / Promtail):**
  ```bash
  helm repo add grafana https://grafana.github.io/helm-charts
  helm upgrade --install loki grafana/loki-stack -n monitoring --set promtail.enabled=true
  ```

- **Verification:**
  ```bash
  kubectl -n monitoring get prometheusrules
  kubectl -n monitoring port-forward svc/monitoring-kube-prometheus-alertmanager 9093:9093
  ```

---

### Q10. How do you implement and test backup & disaster recovery for the DevSecOps platform?

**Difficulty:** Advanced | **Answer:** Cluster-level DR relies on **Velero** for Kubernetes resource + CSI volume snapshot backups to immutable off-site object storage, paired with **automated RDS/managed-DB point-in-time recovery** and scheduled **restore game-days** in an isolated recovery namespace/cluster to prove RPO/RTO targets.

- **Step 1 — Install Velero & Schedule Daily Backups:**
  ```bash
  velero install \
    --provider aws \
    --plugins velero/velero-plugin-for-aws:v1.10.0 \
    --bucket org-velero-k8s-backups \
    --backup-location-config region=us-east-1 \
    --snapshot-location-config region=us-east-1 \
    --use-node-agent

  # Daily backup at 01:00 UTC with 30-day retention
  velero schedule create prod-daily-backup \
    --schedule="0 1 * * *" \
    --include-namespaces devsecops-prod,monitoring \
    --ttl 720h
  ```

- **Step 2 — Run a Non-Destructive Disaster Recovery Restore Drill:**
  ```bash
  # Trigger immediate backup
  velero backup create pre-drill-backup --include-namespaces devsecops-prod --wait

  # Restore into an isolated verification namespace
  velero restore create drill-restore \
    --from-backup pre-drill-backup \
    --namespace-mappings devsecops-prod:devsecops-dr-test \
    --wait
  ```

- **Verification:**
  ```bash
  velero backup describe pre-drill-backup --details
  kubectl -n devsecops-dr-test get pods,pvc,secrets
  # Clean up test namespace after validation
  kubectl delete namespace devsecops-dr-test
  ```
