# Chapter 62 — End-to-End Cloud Platform Engineering Project

---

## ⚡ Chapter 62: Core Questions & Answers

### Q1. How do you architect and build an Internal Developer Platform (IDP) end-to-end?

**Difficulty:** Advanced | **Answer:** An **Internal Developer Platform (IDP)** turns cloud, Kubernetes, CI/CD, observability, and security standards into **self-service Golden Paths** so product teams deploy safely without filing infrastructure tickets. It separates the **Developer Control Plane** (Backstage) from the **Orchestration & Runtime Planes** (Crossplane/Terraform, Argo CD, multi-tenant Kubernetes, Prometheus/Loki/OTel, Kyverno).

- **End-to-End IDP Reference Architecture:**
  ```text
  ┌─────────────────────────────────────────────────────────────────────┐
  │ 1. Developer Portal (Backstage: Software Templates + TechDocs)      │
  └───────────────────────────────┬─────────────────────────────────────┘
                                  │ Scaffolds App + GitOps + Crossplane PR
                                  ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ 2. GitOps & CI/CD Plane (GitHub Actions + Trivy + Argo CD AppSets)  │
  └───────────────────────────────┬─────────────────────────────────────┘
                                  │ Reconciles Desired State
                                  ▼
  ┌─────────────────────────────────────────────────────────────────────┐
  │ 3. Platform Control & Runtime Plane (Multi-Tenant EKS/AKS)          │
  │  ├── Crossplane / Terraform (Self-service RDS, S3, Redis, DNS)      │
  │  ├── Policy & Secrets (Kyverno Guardrails + Vault/ESO + SBOMs)      │
  │  └── Observability (Prometheus + Loki + OTel + Grafana Dashboards)  │
  └─────────────────────────────────────────────────────────────────────┘
  ```

- **Core Design Principles:**
  1. **Golden Paths, Not Golden Cages:** Paved templates satisfy 90% of use cases with security/SLO defaults built in, while remaining extensible.
  2. **API-Driven Everything:** Infrastructure and app environments are declarative CRDs/Git commits, never manual ClickOps.
  3. **Guardrails Over Gatekeepers:** Replace slow CAB/ticket reviews with automated admission policies (`Kyverno`) and CI gates.

- **Verification:**
  ```bash
  # Confirm core platform control-plane namespaces are healthy
  kubectl get pods -n argocd -n crossplane-system -n kyverno -n monitoring
  ```

---

### Q2. How do you automate self-service infrastructure provisioning (Terraform/Crossplane modules behind Golden Paths)?

**Difficulty:** Advanced | **Answer:** **Crossplane** (Kubernetes-native control plane) or versioned **Terraform modules** let platform teams wrap complex cloud resources (VPCs, RDS Postgres, S3 buckets, IAM roles) into simple developer-facing abstractions (`CompositeResourceDefinition` / `XRD` + `Composition`) with enforced encryption, tagging, and sizing guardrails.

- **Crossplane `XRD` & `Claim` Pattern (Self-Service PostgreSQL):**
  1. Platform engineers publish a `CompositePostgreSQL` `XRD` + `Composition` (hiding KMS keys, subnets, and security groups).
  2. Application teams request a database using a 15-line `Claim` committed to their GitOps repo:
  ```yaml
  apiVersion: platform.example.org/v1alpha1
  kind: PostgreSQLInstance
  metadata:
    name: orders-db
    namespace: team-orders-prod
  spec:
    parameters:
      size: medium          # Maps to db.m6i.large + Multi-AZ in Composition
      storageGB: 100
      engineVersion: "16"
    writeConnectionSecretToRef:
      name: orders-db-conn
  ```

- **Install Crossplane & Provider via Helm:**
  ```bash
  helm repo add crossplane-stable https://charts.crossplane.io/stable
  helm upgrade --install crossplane crossplane-stable/crossplane \
    -n crossplane-system --create-namespace
  ```

- **Verification:**
  ```bash
  kubectl get xrd,compositions
  kubectl -n team-orders-prod get postgresqlinstances,managed
  ```

---

### Q3. How do you standardize automated application deployments across dev/staging/prod?

**Difficulty:** Intermediate | **Answer:** Standardize deployments using a **single shared Platform Helm Chart** paired with **Kustomize or per-environment values files** (`values-dev.yaml`, `values-staging.yaml`, `values-prod.yaml`) and **immutable image digests**. Promotion across environments happens by advancing the Git tag/commit—never rebuilding binaries between staging and prod.

- **Standardized Environment Matrix:**
  | Setting | `dev` | `staging` | `prod` |
  | :--- | :--- | :--- | :--- |
  | **Replicas / HPA** | `1` (no HPA) | `2–4` | `3–20` + `PDB (minAvailable: 2)` |
  | **Sync Mode** | Auto-sync on PR/main | Auto-sync on `main` | Auto-sync + Promotion PR approval |
  | **Resource Tier** | `100m` / `128Mi` | `250m` / `256Mi` | `500m` / `512Mi` |
  | **Ingress Domain** | `*.dev.internal` | `*.staging.internal` | `*.example.com` (WAF + TLS) |

- **Reusable GitHub Actions Promotion Workflow Snippet:**
  ```yaml
  promote-env:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          repository: org/platform-gitops
      - name: Update target environment image tag & open PR
        run: |
          yq -i '.image.tag = "${{ inputs.image_tag }}"' apps/${{ inputs.app }}/envs/${{ inputs.env }}/values.yaml
        # Followed by peter-evans/create-pull-request for staging -> prod audit trail
  ```

- **Verification:**
  ```bash
  helm template orders-api ./charts/platform-service -f apps/orders-api/envs/prod/values.yaml | kubectl apply --dry-run=client -f -
  ```

---

### Q4. How do you run multi-tenant Kubernetes orchestration safely (namespaces, quotas, NetworkPolicies)?

**Difficulty:** Advanced | **Answer:** Safe soft multi-tenancy isolates each product team into dedicated **namespaces** governed by **`ResourceQuota`** (caps aggregate CPU/RAM/storage), **`LimitRange`** (injects default container limits), **RBAC `RoleBinding`** (namespace-scoped permissions only), and **default-deny `NetworkPolicy`** rules.

- **Tenant Onboarding Bundle (`tenant-orders.yaml`):**
  ```yaml
  apiVersion: v1
  kind: Namespace
  metadata:
    name: team-orders-prod
    labels:
      tenant: team-orders
      pod-security.kubernetes.io/enforce: restricted
  ---
  apiVersion: v1
  kind: ResourceQuota
  metadata:
    name: tenant-quota
    namespace: team-orders-prod
  spec:
    hard:
      requests.cpu: "8"
      requests.memory: 16Gi
      limits.cpu: "16"
      limits.memory: 32Gi
      pods: "40"
      persistentvolumeclaims: "10"
  ---
  apiVersion: v1
  kind: LimitRange
  metadata:
    name: default-container-limits
    namespace: team-orders-prod
  spec:
    limits:
      - type: Container
        defaultRequest: { cpu: "100m", memory: "128Mi" }
        default: { cpu: "500m", memory: "512Mi" }
  ```

- **Verification:**
  ```bash
  kubectl -n team-orders-prod describe resourcequota tenant-quota
  kubectl -n team-orders-prod get limitrange,rolebindings,networkpolicy
  ```

---

### Q5. How do you drive all platform & app state via GitOps workflows (Argo CD ApplicationSets)?

**Difficulty:** Advanced | **Answer:** **Argo CD `ApplicationSet`** dynamically generates and manages dozens of `Application` CRs across environments or clusters from a single declarative template (using Git directory generators or cluster labels), enabling zero-touch onboarding whenever a team adds a new service directory to Git.

- **Argo CD `ApplicationSet` (Git File/Matrix Generator):**
  ```yaml
  apiVersion: argoproj.io/v1alpha1
  kind: ApplicationSet
  metadata:
    name: platform-apps
    namespace: argocd
  spec:
    generators:
      - git:
          repoURL: https://github.com/org/platform-gitops.git
          revision: main
          directories:
            - path: apps/*/envs/*
    template:
      metadata:
        name: "{{path[1]}}-{{path[3]}}"
      spec:
        project: "{{path[1]}}"
        source:
          repoURL: https://github.com/org/platform-gitops.git
          targetRevision: main
          path: "{{path}}"
        destination:
          server: https://kubernetes.default.svc
          namespace: "{{path[1]}}-{{path[3]}}"
        syncPolicy:
          automated:
            prune: true
            selfHeal: true
          syncOptions:
            - CreateNamespace=true
  ```

- **Verification:**
  ```bash
  kubectl -n argocd get applicationsets,applications
  argocd appset get platform-apps
  ```

---

### Q6. How do you build centralized observability (Prometheus, Loki/OpenSearch, OpenTelemetry, Grafana) for platform teams and developers?

**Difficulty:** Advanced | **Answer:** A unified observability stack correlates **Metrics** (Prometheus), **Logs** (Loki/OpenSearch), and **Distributed Traces** (**OpenTelemetry Collector** → Tempo/Jaeger) inside **Grafana** using shared trace IDs and Kubernetes labels (`namespace`, `app`, `pod`), giving developers one-click root-cause drilldowns.

- **Deploy OpenTelemetry Collector Gateway (`otel-collector.yaml`):**
  ```yaml
  apiVersion: opentelemetry.io/v1beta1
  kind: OpenTelemetryCollector
  metadata:
    name: platform-otel
    namespace: observability
  spec:
    mode: deployment
    config:
      receivers:
        otlp:
          protocols:
            grpc: { endpoint: 0.0.0.0:4317 }
            http: { endpoint: 0.0.0.0:4318 }
      processors:
        batch: {}
        k8sattributes: {}
      exporters:
        otlp/tempo:
          endpoint: tempo.observability.svc:4317
          tls: { insecure: true }
        prometheusremotewrite:
          endpoint: http://monitoring-kube-prometheus-prometheus.monitoring.svc:9090/api/v1/write
      service:
        pipelines:
          traces:
            receivers: [otlp]
            processors: [k8sattributes, batch]
            exporters: [otlp/tempo]
  ```

- **Verification:**
  ```bash
  kubectl -n observability get pods,svc
  # Confirm Grafana datasources (Prometheus, Loki, Tempo) return healthy checks
  ```

---

### Q7. How do you embed security and compliance guardrails (Kyverno/OPA, Trivy, Vault, SBOMs) into the platform?

**Difficulty:** Advanced | **Answer:** Platform guardrails enforce security continuously at both **build time** (Trivy CVE scans + **Syft/Trivy SBOM** generation + Cosign signatures) and **admission time** (**Kyverno** `ClusterPolicy` rejecting `:latest` tags, privileged containers, or unsigned images before etcd persistence).

- **Kyverno Admission Policy (`disallow-latest-and-root.yaml`):**
  ```yaml
  apiVersion: kyverno.io/v1
  kind: ClusterPolicy
  metadata:
    name: require-immutable-tag-and-nonroot
  spec:
    validationFailureAction: Enforce
    background: true
    rules:
      - name: disallow-latest-tag
        match:
          any:
            - resources:
                kinds: ["Pod"]
        validate:
          message: "Container images must use an immutable tag (not :latest)."
          pattern:
            spec:
              containers:
                - image: "!*:latest"
      - name: require-run-as-nonroot
        match:
          any:
            - resources:
                kinds: ["Pod"]
        validate:
          message: "Containers must set securityContext.runAsNonRoot=true."
          pattern:
            spec:
              containers:
                - securityContext:
                    runAsNonRoot: true
  ```

- **Generate CycloneDX SBOM & Scan in CI:**
  ```bash
  trivy image --format cyclonedx --output sbom.cdx.json ghcr.io/org/orders-api:sha-a1b2c3d
  ```

- **Verification:**
  ```bash
  kubectl get clusterpolicy
  # Test policy enforcement (expected to be rejected by Kyverno):
  kubectl run bad-pod --image=nginx:latest --dry-run=server 2>&1 || true
  ```

---

### Q8. How do you expose everything through a self-service developer portal (Backstage Software Templates & TechDocs)?

**Difficulty:** Advanced | **Answer:** **Backstage** serves as the single pane of glass for developers: **Software Templates** (`template.yaml`) scaffold a new microservice repo pre-loaded with a hardened `Dockerfile`, CI/CD workflow, Argo CD/Crossplane manifests, and **TechDocs** (`mkdocs.yml`), while the **Kubernetes & Grafana plugins** surface live pod health and SLOs inside the service catalog.

- **Backstage Software Template (`templates/go-microservice/template.yaml`):**
  ```yaml
  apiVersion: scaffolder.backstage.io/v1beta3
  kind: Template
  metadata:
    name: golden-path-microservice
    title: Production Microservice (Golden Path)
    description: Scaffolds service code, distroless Dockerfile, CI/CD, GitOps & Crossplane DB claim
  spec:
    owner: group:platform-engineering
    type: service
    parameters:
      - title: Service Metadata
        required: [name, owner]
        properties:
          name:
            type: string
            title: Service Name
          owner:
            type: string
            ui:field: OwnerPicker
          enableDatabase:
            type: boolean
            default: false
    steps:
      - id: fetch-base
        name: Fetch Golden Path Skeleton
        action: fetch:template
        input:
          url: ./skeleton
          values:
            name: ${{ parameters.name }}
            owner: ${{ parameters.owner }}
      - id: publish-repo
        name: Create GitHub Repository
        action: publish:github
        input:
          repoUrl: github.com?owner=org&repo=${{ parameters.name }}
      - id: register-catalog
        name: Register in Backstage Catalog
        action: catalog:register
        input:
          repoContentsUrl: ${{ steps['publish-repo'].output.repoContentsUrl }}
          catalogInfoPath: /catalog-info.yaml
  ```

- **Service Catalog & TechDocs Descriptor (`catalog-info.yaml`):**
  ```yaml
  apiVersion: backstage.io/v1alpha1
  kind: Component
  metadata:
    name: orders-api
    annotations:
      backstage.io/techdocs-ref: dir:.
      argocd/app-name: orders-api-prod
  spec:
    type: service
    lifecycle: production
    owner: team-orders
  ```

- **Verification:**
  ```bash
  # Validate Backstage catalog entity & TechDocs build locally
  npx @backstage/techdocs-cli generate --source-dir . --output-dir ./site
  curl -sf http://localhost:7007/api/catalog/entities?filter=kind=Template | jq '.[].metadata.name'
  ```
