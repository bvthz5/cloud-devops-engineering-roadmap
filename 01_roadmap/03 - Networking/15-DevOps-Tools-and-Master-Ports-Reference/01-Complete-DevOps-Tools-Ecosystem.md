# 01 — Complete DevOps Tools Ecosystem & Architecture Map

Modern Cloud & DevOps engineering spans **14 core tool domains**. Knowing what each tool does, why it exists, and which alternatives compete with it prevents architectural blind spots.

---

## Complete Tool Matrix Across the DevOps Lifecycle

| Domain / Stage | Primary Industry Tools | Core Purpose & Why Used | Key Alternatives |
|---|---|---|---|
| **1. Operating Systems & Shells** | Ubuntu LTS, RHEL, Rocky/AlmaLinux, Alpine, Debian, Bash, Zsh | Base compute runtime, minimal container images (`alpine`/`distroless`), shell automation | Fedora CoreOS, Flatcar, Bottlerocket |
| **2. Version Control (SCM)** | Git, GitHub, GitLab, Bitbucket | Distributed source tracking, PR code reviews, branch protection, audit history | Gitea, Forgejo, Azure Repos |
| **3. Networking & Proxies** | Nginx, HAProxy, Envoy, Traefik, CoreDNS, Cloudflare, iptables/nftables | Reverse proxy, TLS termination, L4/L7 load balancing, rate limiting, DNS | Caddy, Apache HTTPD, Cilium eBPF |
| **4. Containers & Runtimes** | Docker (`dockerd`), `containerd`, `runc`, Podman, Buildah, BuildKit | Packaging OCI images, running isolated Linux namespace/cgroup containers | CRI-O, Kaniko, ko, nerdctl |
| **5. Orchestration (Kubernetes)** | Kubernetes (`k8s`), `kubectl`, Helm, Kustomize, EKS, AKS, GKE, k3s, Kind | Multi-node scheduling, self-healing, autoscaling (`HPA`/`Karpenter`), templating | Nomad, Docker Swarm, ECS, Cloud Run |
| **6. Infrastructure as Code (IaC)** | Terraform, OpenTofu, Terragrunt, Pulumi, AWS CloudFormation, Azure Bicep | Declarative state-managed cloud provisioning (`plan` → `apply`), drift detection | Crossplane (K8s-native IaC), CDK |
| **7. Configuration Management** | Ansible, Packer (golden AMIs), cloud-init | Agentless SSH server bootstrapping, OS hardening, immutable image baking | Chef, Puppet, SaltStack |
| **8. CI/CD Automation** | GitHub Actions, GitLab CI, Jenkins, Buildkite, CircleCI, Azure DevOps | Automated build, lint, unit/integration testing, artifact publishing | Dagger, Tekton, Woodpecker |
| **9. GitOps & Progressive Delivery** | ArgoCD, FluxCD, Argo Rollouts, Flagger | Pull-based declarative cluster reconciliation from Git, Canary/Blue-Green rollouts | Spinnaker, Harness |
| **10. Artifact & Container Registries** | Docker Hub, AWS ECR, GHCR, Harbor, JFrog Artifactory, Sonatype Nexus | Hosting OCI container images, Helm charts, Maven/npm/PyPI packages, image signing | Quay.io, GAR (Google Artifact Registry) |
| **11. DevSecOps & Secrets** | HashiCorp Vault, AWS Secrets Manager, Trivy, SonarQube, Cosign, Kyverno, OPA | Secret rotation/dynamic creds, CVE image scanning, SAST/DAST, policy-as-code, SBOMs | Snyk, Falco (runtime eBPF), SOPS, External Secrets Operator |
| **12. Monitoring, Logs & Tracing** | Prometheus, Grafana, Alertmanager, Loki, ELK/OpenSearch, OpenTelemetry, Jaeger, Tempo, Netdata | Metrics scraping (PromQL), centralized logs, distributed traces, real-time host telemetry | Datadog, New Relic, Dynatrace, VictoriaMetrics |
| **13. Service Mesh** | Istio (Sidecar & Ambient), Linkerd, Envoy Gateway | Zero-trust strict mTLS, L7 traffic splitting, retries, circuit breaking, telemetry | Cilium Service Mesh, Consul Connect |
| **14. Databases, Cache & Messaging** | PostgreSQL, MySQL, Redis/Valkey, MongoDB, Apache Kafka, RabbitMQ, Flyway/Liquibase | Persistent ACID storage, sub-ms RAM caching, event streaming, schema migrations | CloudNativePG, Patroni, NATS, Vitess |
| **15. SRE, Chaos & AIOps / LLMOps** | PagerDuty, LitmusChaos, Chaos Mesh, k6/Locust, vLLM, Ollama, NVIDIA GPU Operator, K8sGPT | Error budgets, incident command, fault injection, load testing, GPU LLM serving | Gremlin, Langfuse, Kubeflow |
