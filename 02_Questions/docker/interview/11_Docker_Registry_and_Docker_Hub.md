<div align="center">

# 11. Docker Registry & Docker Hub — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 10. Docker Compose](./10_Docker_Compose.md) | [➡️ Next: 12. Resource Management](./12_Docker_Resource_Management.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Core Concepts & Hierarchy** | Registry vs Repository vs Image Tag vs `@sha256` Digest, Docker Hub default behavior, Official vs User images |
| **Image Reference Anatomy** | `[registry[:port]/][namespace/]repo[:tag\|@digest]`, implicit `docker.io/library/` & `:latest` expansion rules |
| **Auth & Credential Security** | `docker login --password-stdin`, `docker logout`, PATs, `~/.docker/config.json` Base64 pitfall, `credsStore` helpers |
| **Push, Pull & Multi-Arch Manifests** | `docker tag` + `docker push`, private image pulls, layer deduplication, `docker manifest inspect`, `buildx imagetools inspect` |
| **Self-Hosted, Mirrors & Offline** | Self-hosted `registry:2`, Docker Hub pull rate limits, `registry-mirrors`, TLS `/etc/docker/certs.d/`, air-gapped `save`/`load` |

---

## 📊 Registry vs Repository vs Tag vs Digest Breakdown Table

| Term | Exact Definition | Mutability | Example |
|:---|:---|:---:|:---|
| **Registry** | Stateless HTTP server/service storing and distributing repositories via the OCI Distribution API | Service Endpoint | `docker.io` (Docker Hub), `registry.local:5000` |
| **Repository** | Named collection of related container image versions belonging to one application/component | Growing Collection | `library/nginx`, `myorg/payment-api` |
| **Tag** | Human-readable pointer referencing a specific image manifest inside a repository | **Mutable** (can be overwritten!) | `:1.27-alpine`, `:v2.1.0`, `:latest` |
| **Digest** | Cryptographic SHA-256 content hash of the exact image manifest JSON | **Immutable** (tamper-proof) | `@sha256:4c0fdaa8b6341bfdeca5f...` |

---

## 📊 Image Reference Anatomy & Shorthand Expansion Table

| Typed Shorthand | Registry Host | Namespace | Repository | Tag / Identifier | Full Canonical Reference |
|:---|:---|:---|:---|:---|:---|
| `nginx` | `docker.io` | `library` | `nginx` | `latest` | `docker.io/library/nginx:latest` |
| `postgres:16-alpine` | `docker.io` | `library` | `postgres` | `16-alpine` | `docker.io/library/postgres:16-alpine` |
| `myuser/api:1.0` | `docker.io` | `myuser` | `api` | `1.0` | `docker.io/myuser/api:1.0` |
| `registry.local:5000/team/api:2.0` | `registry.local:5000` | `team` | `api` | `2.0` | `registry.local:5000/team/api:2.0` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is a Docker registry?

**Difficulty:** Beginner | **Answer:** A **[Docker registry](https://docs.docker.com/registry/)** is a centralized storage and distribution server implementing the OCI Distribution Specification (HTTP API v2) where users `docker push` and `docker pull` container image layers and manifests.

### Q2. What is Docker Hub, and why is it the default registry?

**Difficulty:** Beginner | **Answer:** **[Docker Hub](https://docs.docker.com/docker-hub/)** (`docker.io`) is Docker's official hosted public/private registry; Docker Engine is hardcoded to contact Docker Hub automatically whenever an image name omits an explicit registry hostname.

### Q3. What is the difference between a Docker registry and a Docker repository?

**Difficulty:** Beginner | **Answer:** A **registry** is the top-level server hosting thousands of applications (such as Docker Hub or a private `registry:2` server), whereas a **repository** lives *inside* a registry and stores all tagged versions of **one specific image** (such as `myorg/backend-api`).

### Q4. What full canonical reference does `docker pull ubuntu` expand to internally?

**Difficulty:** Beginner | **Answer:** Docker expands `ubuntu` to **`docker.io/library/ubuntu:latest`**—prepending the default registry `docker.io`, the Docker Official Images namespace `library`, and the default tag `:latest`.

### Q5. Does `docker tag app:1.0 myuser/app:1.0` copy or double disk usage locally?

**Difficulty:** Beginner | **Answer:** **No**—**[`docker tag`](https://docs.docker.com/reference/cli/docker/image/tag/)** creates a zero-byte metadata alias pointing to the exact same underlying `IMAGE ID` and read-only layers on disk so `docker push` knows which remote repository to upload to.

### Q6. Where does `docker login` save authentication details on Linux by default?

**Difficulty:** Beginner | **Answer:** By default (when no OS credential helper is configured), **[`docker login`](https://docs.docker.com/reference/cli/docker/login/)** writes a Base64-encoded `username:password` token into **`~/.docker/config.json`** under the `"auths"` map.

### Q7. How do you check which CPU architectures (`amd64`, `arm64`) a remote image supports without pulling it?

**Difficulty:** Beginner | **Answer:** Run **[`docker manifest inspect <image>`](https://docs.docker.com/reference/cli/docker/manifest/inspect/)** or **[`docker buildx imagetools inspect <image>`](https://docs.docker.com/reference/cli/docker/buildx/imagetools/inspect/)** to query the remote registry's manifest index directly without downloading a single layer.

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. Explain every segment of a full Docker image name: `[registry[:port]/][namespace/]repo[:tag|@digest]`.

**Difficulty:** Beginner | **Answer:** A Docker image reference encodes **where** to connect (`registry[:port]/`), **who** owns the repository (`namespace/`), **which** image repository to fetch (`repo`), and **which exact version** (`:tag` or `@sha256:digest`) to select.

- **Technical Explanation:** Docker distinguishes a `registry` hostname from a Docker Hub `namespace` by checking whether the first slash-separated segment contains a dot (`.`), a colon (`:`), or equals `localhost`. Thus `acme/web:1.0` routes to Docker Hub user `acme`, whereas `reg.acme.internal:5000/web:1.0` routes directly to `reg.acme.internal:5000`!
- **Important Interview Points:** Knowing the exact parser rule (`.` or `:` or `localhost` in the first segment = custom registry host; otherwise = Docker Hub namespace) answers tricky naming questions effortlessly.

```bash
# Docker Hub user namespace vs private registry host (contains '.' and ':5000')
docker pull myorg/auth-service:2.1.0
docker pull registry.corp.local:5000/platform/auth-service:2.1.0
```

### Q9. Distinguish between Docker Official Images, Verified Publisher/User Images, and Private Registry Images.

**Difficulty:** Beginner | **Answer:** **[Docker Official Images](https://docs.docker.com/trusted-content/official-images/)** (`nginx`, `python`, `alpine`) live under the root `library/` namespace on Docker Hub and are curated/patched by Docker and upstream maintainers; **User/Org Images** (`username/repo`) are prefixed by an account namespace; and **Private Registry Images** include a custom domain prefix.

- **Technical Explanation:** Official Images omit a visible username prefix in `docker pull postgres:16`, undergo regular vulnerability scanning, and publish multi-architecture (`amd64`/`arm64`) variants, including minimal `-slim` and `-alpine` tags. Always prefer Official Images or Docker Verified Publishers over unvetted random community uploads.
- **Important Interview Points:** Never pull arbitrary unknown user images in production due to embedded malware, cryptominers, or outdated libraries.

```bash
# Search Docker Hub from CLI filtering specifically for Official Images
docker search --filter is-official=true nginx
```

### Q10. Walk through the exact CLI workflow to tag and push a local image to Docker Hub.

**Difficulty:** Beginner | **Answer:** Authenticate with **`docker login`**, create a properly namespaced repository tag via **`docker tag <local_image> <dockerhub_user>/<repo>:<version>`**, and upload the layers using **[`docker push <dockerhub_user>/<repo>:<version>`](https://docs.docker.com/reference/cli/docker/image/push/)**.

- **Technical Explanation:** `docker push` parses the repository prefix to determine the target registry and namespace; there is no separate `--registry` flag on `docker push`. During upload, Docker compresses and transmits only the filesystem layers missing on the remote server, then uploads the signed JSON manifest last.
- **Important Interview Points:** Emphasize pushing an explicit semantic tag (`:1.4.2`) rather than relying solely on `:latest`, because `docker push user/app` without `--all-tags` (`-a`) pushes `:latest` only.

```bash
# Authenticate safely, namespace-tag local build, and push specific semantic version
docker login -u myusername
docker tag billing-api:1.4.2 myusername/billing-api:1.4.2
docker push myusername/billing-api:1.4.2
```

### Q11. Compare Image Tags (`:latest`, `:1.2`) and Image Digests (`@sha256:...`). Why is `:latest` risky?

**Difficulty:** Beginner | **Answer:** **Tags** are mutable pointers—`:latest` neither means "newest version ever built" automatically nor guarantees immutability, because maintainers can overwrite `:1.2` or `:latest` anytime—whereas a **Digest (`@sha256:...`)** is an immutable cryptographic hash guaranteeing the exact same bits every pull.

- **Technical Explanation:** Even if you build a new `app:2.0` image, `:latest` is **not** updated automatically unless someone explicitly tags and pushes `:latest`. Worse, relying on `FROM node:latest` or `docker run app:latest` breaks reproducibility when upstream pushes a breaking major release overnight.
- **Important Interview Points:** Two `:latest` myths interviewers test: (1) `:latest` is just a default string string-matched when no tag is given, not magic "most recent"; (2) even version tags like `:1.2` are mutable unless pinned by `@sha256:` digest.

```bash
# List local image digests and pull an image pinned strictly by immutable SHA-256 digest
docker images --digests alpine
docker pull alpine@sha256:beefdbd8a1da6d2915566fde36db9db0b524eb737fc57cd1367effd16dc0d06d
```

### Q12. Compare Public and Private Docker Registries, and explain how pulling private images works.

**Difficulty:** Beginner | **Answer:** **Public registries/repositories** allow anyone to `docker pull` anonymously (subject to rate limits) while restricting `push` to authorized owners, whereas **private repositories/registries** require valid authentication (`docker login`) for **both** `pull` and `push` to protect proprietary source code and internal configurations.

- **Technical Explanation:** To pull a private image on a Linux host, run `docker login <registry>` first so `dockerd` sends a Bearer/Basic auth token obtained from `~/.docker/config.json` during `docker pull`. Without valid credentials, Docker intentionally returns a generic `pull access denied ... repository does not exist or may require 'docker login'` error to avoid leaking private repo names!
- **Important Interview Points:** Pointing out *why* Docker says "repository does not exist or may require `docker login`" (preventing unauthenticated enumeration of private repo names) shows sharp security awareness.

```bash
# Authenticate to private registry, pull proprietary image, and remove stored session when done
docker login registry.corp.local:5000
docker pull registry.corp.local:5000/finance/ledger:3.0.1
```

### Q13. Why is `docker login -u user -p mypassword` insecure, and what is the correct CLI practice?

**Difficulty:** Beginner | **Answer:** Passing `-p <password>` directly on the command line exposes the secret in shell history (`~/.bash_history`) and the Linux host process table (`ps aux`) visible to other local users; always pipe credentials via **`--password-stdin`** and use a scoped **Personal Access Token (PAT)**.

- **Technical Explanation:** Docker explicitly prints `WARNING! Using --password via the CLI is insecure. Use --password-stdin.` Reading the token over standard input keeps it completely out of `/proc/<pid>/cmdline`. When finished on shared bastion hosts, run **`docker logout <registry>`** to purge cached credentials.
- **Important Interview Points:** Always pair `--password-stdin` with revocable, least-privilege PATs rather than master account passwords.

```bash
# Secure non-interactive login via stdin and clean logout
printf '%s\n' "$DOCKER_PAT" | docker login -u myusername --password-stdin
docker logout
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. Why is default `~/.docker/config.json` storage insecure on Linux, and how do `credsStore` helpers solve it?

**Difficulty:** Intermediate | **Answer:** Without a credential helper, `docker login` stores `username:password` inside `~/.docker/config.json` as **plain Base64** (trivial one-command decoding, **not** encryption!); configuring **`credsStore`** (`pass` or `secretservice`) offloads tokens into an encrypted OS keyring.

- **Technical Explanation:** Docker even prints a warning on Linux when writing plaintext Base64 to `~/.docker/config.json`. Installing `docker-credential-pass` (backed by GPG) or `docker-credential-secretservice` updates `config.json` to `"credsStore": "pass"`, leaving `"auths"` completely empty of secret strings while `credHelpers` can target individual registries separately.
- **Important Interview Points:** Stating clearly that Base64 is encoding (`base64 -d`), **not** encryption, is a guaranteed bonus point in security-conscious interviews.

```json
{
  "credsStore": "pass",
  "auths": {
    "https://index.docker.io/v1/": {}
  }
}
```

### Q15. Explain Docker Hub pull rate limits and how to check remaining quota without guessing.

**Difficulty:** Intermediate | **Answer:** **[Docker Hub enforces pull rate limits](https://docs.docker.com/docker-hub/usage/pulls/)** over a 6-hour rolling window—throttling **unauthenticated (anonymous) pulls per public IPv4 address** far more strictly (for example, `100` pulls/6h per IP, or hourly caps) than **authenticated `docker login` accounts** (`200`+ pulls/6h for free Personal accounts and higher/unlimited on paid tiers).

- **Technical Explanation:** Notice that a *pull request* is counted whenever Docker fetches or verifies a manifest (`GET` / `HEAD` manifest challenges depending on caching), **not** per layer, though multi-node servers behind one office/cloud NAT gateway share a single anonymous IP quota and hit `429 Too Many Requests` (`toomanyrequests`) rapidly! You can inspect exact live headers (`ratelimit-limit` and `ratelimit-remaining`) via Registry API v2 token calls.
- **Important Interview Points:** Emphasize why shared NAT IPs trigger anonymous rate limits fastest, and the two immediate fixes: `docker login` (shifts limit from IP to user account) and a local pull-through registry mirror.

```bash
# Authenticate so pulls count against your account quota instead of shared NAT public IP
docker login -u myusername
```

### Q16. How do content-addressable blobs and cross-repository layer sharing optimize `docker push` and `pull`?

**Difficulty:** Intermediate | **Answer:** OCI registries store every compressed image layer (`tar+gzip` or `zstd`) in a content-addressable blob store indexed by its **SHA-256 digest**, skipping uploads (`Layer already exists`) or mounts (`Mounted from other/repo`) whenever an identical base layer already resides on the registry.

- **Technical Explanation:** If 20 microservices in `myorg/*` all start with `FROM python:3.12-slim`, pushing a new service mounts the existing Python base layers on the registry server in milliseconds via HTTP `POST /v2/<target>/blobs/uploads/?mount=<digest>&from=<source>` without re-transmitting hundreds of megabytes over the network! Likewise, `docker pull` downloads missing layers concurrently and skips layers already cached in `/var/lib/docker/overlay2`.
- **Important Interview Points:** Ordering `Dockerfile` instructions from least-frequently changed (base OS + dependencies) to most-frequently changed (app code) maximizes registry push/pull blob reuse.

```bash
# Typical docker push output showing layer deduplication and cross-repo mounting
# 8a4903b6a5f0: Mounted from library/python
# c12f9b33e89a: Pushed
```

### Q17. How do you run a self-hosted private Docker registry using the official `registry:2` image?

**Difficulty:** Intermediate | **Answer:** Launch the official CNCF Distribution **[`registry:2`](https://docs.docker.com/registry/deploying/)** container publishing port **`5000`**, mount a persistent Docker volume at **`/var/lib/registry`** so pushed images survive container recreation, and secure access with TLS + `htpasswd` authentication.

- **Technical Explanation:** Without mounting `/var/lib/registry`, every pushed layer lands inside the registry container's ephemeral writable layer and vanishes if the registry container is replaced! For production single-host setups, enable TLS (`REGISTRY_HTTP_TLS_CERTIFICATE` / `KEY`) and generate bcrypt basic-auth credentials via `htpasswd -Bbn`.
- **Important Interview Points:** Always include `-v registry-data:/var/lib/registry` and `--restart=unless-stopped` when demonstrating a self-hosted `registry:2` deployment.

```bash
# Start persistent self-hosted OCI registry on port 5000, then tag & push a local image
docker run -d --name local-registry --restart=unless-stopped \
  -p 5000:5000 -v registry-data:/var/lib/registry registry:2
docker tag app:1.0 localhost:5000/app:1.0
docker push localhost:5000/app:1.0
```

### Q18. How does Docker Engine trust custom CA certificates for private registries (`/etc/docker/certs.d/` vs `insecure-registries`)?

**Difficulty:** Intermediate | **Answer:** Docker Engine mandates **HTTPS** for all non-`localhost` registries; in production, place your internal CA certificate at **`/etc/docker/certs.d/<registry_host:port>/ca.crt`**, whereas `"insecure-registries"` in `/etc/docker/daemon.json` disables TLS verification and should **only** be used in isolated throwaway labs.

- **Technical Explanation:** A huge operational advantage on Linux is that `dockerd` reads `/etc/docker/certs.d/<host:port>/ca.crt` dynamically on every push/pull—meaning you **do not even have to restart `dockerd`** (avoiding container disruption) when adding a private registry's root CA! By contrast, editing `"insecure-registries"` transmits credentials and image layers unencrypted or vulnerable to MITM attacks and requires `systemctl restart docker`.
- **Important Interview Points:** Knowing `/etc/docker/certs.d/<host:port>/ca.crt` works **without restarting `dockerd`** while preserving TLS encryption separates experienced Linux engineers from beginners who suggest `insecure-registries`.

```bash
# Trust an internal enterprise CA for registry.corp.local:5000 with zero daemon downtime
sudo mkdir -p /etc/docker/certs.d/registry.corp.local:5000
sudo cp corp-root-ca.crt /etc/docker/certs.d/registry.corp.local:5000/ca.crt
```

### Q19. How do you transfer Docker images to air-gapped (offline) servers without any registry (`docker save` / `load`)?

**Difficulty:** Intermediate | **Answer:** Export the complete image archive (including all layers, history, `ENV`, `ENTRYPOINT`, and tags) on a connected machine using **[`docker save`](https://docs.docker.com/reference/cli/docker/image/save/)** piped through `gzip`, copy the `.tar.gz` over SCP/USB, and restore it on the air-gapped host via **[`docker load`](https://docs.docker.com/reference/cli/docker/image/load/)**.

- **Technical Explanation:** Never confuse `docker save`/`load` (**image** archive preserving full layer hierarchy and `Dockerfile` runtime config like `CMD`/`USER`/`ENV`) with `docker export`/`import` (**container** flattened filesystem snapshot that strips all layers, `ENV`, `EXPOSE`, and `ENTRYPOINT` metadata!). You can bundle multiple images into one archive in a single `docker save` command.
- **Important Interview Points:** Contrast `save`/`load` (images, keeps layers + metadata) vs `export`/`import` (containers, flattens filesystem, loses metadata).

```bash
# Compress image archive for offline transfer, then load intact on air-gapped Linux host
docker save myorg/api:1.2.0 postgres:16-alpine | gzip > release-bundle.tar.gz
docker load -i release-bundle.tar.gz
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. What is an OCI Image Index / Manifest List, and how do multi-architecture images work under a single tag?

**Difficulty:** Advanced | **Answer:** A **[multi-arch tag](https://docs.docker.com/build/building/multi-platform/)** (`alpine:3.20`) points not to a single OS/CPU manifest, but to a top-level **Manifest List (OCI Image Index)** mapping each platform (`linux/amd64`, `linux/arm64/v8`) to its corresponding platform-specific manifest digest.

- **Technical Explanation:** When `docker pull alpine:3.20` runs on an ARM64 server (or Apple Silicon laptop), Docker downloads the tiny JSON Image Index first, matches `"architecture": "arm64", "os": "linux"`, and seamlessly pulls only the ARM64 layers (`--platform linux/amd64` overrides selection explicitly). You build and push multi-arch manifest lists in a single step using `docker buildx build --platform linux/amd64,linux/arm64 -t myorg/app:1.0 --push .`.
- **Important Interview Points:** Explain why `buildx` multi-platform builds push directly to a registry (`--push`) because classic single-platform local image stores historically held one platform variant per tag unless containerd image store is enabled.

```bash
# Inspect multi-architecture manifest digests on registry without downloading image layers
docker buildx imagetools inspect alpine:3.20
```

### Q21. How do you configure a Pull-Through Registry Mirror Cache (`registry-mirrors`) to avoid Docker Hub rate limits?

**Difficulty:** Advanced | **Answer:** Run `registry:2` configured with a `proxy.remoteurl: https://registry-1.docker.io` section (plus Docker Hub credentials), and point Linux hosts to it via **`"registry-mirrors"`** inside `/etc/docker/daemon.json`.

- **Technical Explanation:** When any host runs `docker pull nginx:1.27-alpine`, `dockerd` transparently queries the internal mirror first; on a cache miss, the mirror fetches and caches the layers once from Docker Hub, serving all subsequent pulls across your internal fleet at LAN speed while consuming zero extra Docker Hub pulls! Note that `registry-mirrors` caches **Docker Hub (`docker.io`)** pulls specifically, and pull-through caches reject `docker push`.
- **Important Interview Points:** Mention both benefits: eliminating `429 Too Many Requests` across NAT fleets and dramatically speeding up local image pulls.

```json
{
  "registry-mirrors": ["https://mirror.corp.local:5000"]
}
```

### Q22. Why doesn't deleting an image tag via the `registry:2` HTTP API immediately free disk space, and how does garbage collection work?

**Difficulty:** Advanced | **Answer:** Deleting a manifest in `registry:2` (`DELETE /v2/<name>/manifests/<digest>`, enabled via `REGISTRY_STORAGE_DELETE_ENABLED=true`) only removes the **manifest reference link** while leaving unreferenced layer blobs on disk until you execute **`registry garbage-collect`**.

- **Technical Explanation:** Because multiple tags and repositories inside a registry can share the exact same underlying layer blobs, immediate deletion during an active push could corrupt concurrent uploads (`race condition`). Administrators put the registry into read-only maintenance mode (or brief stop window) and run `bin/registry garbage-collect --delete-untagged /etc/docker/registry/config.yml` to mark-and-sweep orphaned blobs safely.
- **Important Interview Points:** Remember you must pass the **manifest `@sha256` digest** (from `Docker-Content-Digest` header), not the tag name, to the Registry v2 `DELETE` endpoint, followed by `garbage-collect`.

```bash
# Run mark-and-sweep garbage collection inside a self-hosted registry:2 container
docker exec local-registry bin/registry garbage-collect --dry-run /etc/docker/registry/config.yml
```

### Q23. What is image signing / Docker Content Trust (`DOCKER_CONTENT_TRUST=1`), and what threat does it mitigate?

**Difficulty:** Advanced | **Answer:** **Image signing** (historically **[Docker Content Trust](https://docs.docker.com/engine/security/trust/)** via Notary/TUF with `DOCKER_CONTENT_TRUST=1`, and modern OCI artifact signatures attached in registries) cryptographically verifies **publisher authenticity and tag-to-digest integrity** so tampered registry images are rejected before running.

- **Technical Explanation:** Even over HTTPS, if an attacker compromises a registry storage bucket or an account token without signing keys, they could overwrite `myorg/api:1.2` with a backdoored image. With `export DOCKER_CONTENT_TRUST=1`, the Docker CLI refuses `docker pull` or `docker run` on unsigned or invalidly signed tags, translating verified signed tags directly into trusted `@sha256` digests.
- **Important Interview Points:** Distinguish **TLS** (protects transport in flight) vs **Digests** (verifies content hasn't changed if you already know the right hash) vs **Cryptographic Signing** (proves *who* built and approved that digest).

```bash
# Enforce cryptographic signature verification for docker pull/run in current shell
export DOCKER_CONTENT_TRUST=1
docker pull docker.io/library/alpine:3.20
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q24. Scenario: A developer logs into Docker Hub (`Login Succeeded`), builds `docker build -t order-svc:1.0 .`, runs `docker push order-svc:1.0`, and gets `denied: requested access to the resource is denied`. Why?

**Difficulty:** Beginner | **Answer:** Because `order-svc:1.0` lacks a `<username>/` namespace prefix, Docker expands it to **`docker.io/library/order-svc:1.0`**—attempting to push into Docker's restricted Official Images `library/` namespace, where regular users have zero write permission!

- **Technical Explanation:** `docker login` succeeded for the developer's own namespace (for example, `devjohn/*`), not `library/*`. Retagging the image to include the exact Docker Hub username or organization (`docker tag order-svc:1.0 devjohn/order-svc:1.0`) and pushing `devjohn/order-svc:1.0` fixes the error immediately without rebuilding.
- **Important Interview Points:** Hands-down the #1 practical Docker Hub question asked of Freshers and Junior DevOps candidates!

```bash
# Fix 'denied: requested access to the resource is denied' by adding namespace prefix
docker tag order-svc:1.0 devjohn/order-svc:1.0
docker push devjohn/order-svc:1.0
```

### Q25. Scenario: Office build servers suddenly start failing intermittently with `ERROR: toomanyrequests: You have reached your pull rate limit`. How do you resolve this fast and prevent recurrence?

**Difficulty:** Intermediate | **Answer:** Immediately authenticate all Docker daemons using **`docker login`** with a Personal Access Token so pulls count against an authenticated account limit rather than the shared office NAT IP, and deploy a local **`registry:2` pull-through mirror** (`registry-mirrors`) for permanent caching.

- **Technical Explanation:** Every developer laptop and build runner sitting behind a single corporate egress IP shares one tiny anonymous `100 pulls / 6 hours` bucket on Docker Hub. Adding a read-only PAT login raises the quota immediately, while mirroring base images (`alpine`, `node`, `postgres`) locally eliminates repeated external pulls altogether.
- **Important Interview Points:** Recommend a **Read-Only PAT** specifically on build runners so compromised build scripts cannot push malicious updates back over production repositories.

### Q26. Scenario: Your Dockerfile starts with `FROM python:3.12-slim`, and an untouched codebase suddenly fails to run after a fresh image build on Monday morning. Why did a pinned `3.12-slim` tag change, and how do you lock it?

**Difficulty:** Intermediate | **Answer:** Minor/OS base tags like `python:3.12-slim` are **rolling mutable tags** rebuilt regularly by maintainers whenever Debian security updates or Python patch releases (`3.12.6` -> `3.12.7`) ship; pin the `FROM` line using **`python:3.12.6-slim-bookworm@sha256:<digest>`** for 100% deterministic builds.

- **Technical Explanation:** Combining the human-readable tag *plus* `@sha256:<digest>` in `Dockerfile` (`FROM repo:tag@sha256:...`) gives engineers readability during code review while instructing BuildKit to resolve strictly by the immutable digest! You can then bump digests deliberately on a controlled patching schedule.
- **Important Interview Points:** Show the combined `tag@sha256:digest` syntax—Docker ignores the mutable tag portion at pull time when `@sha256:` is present while keeping the `Dockerfile` self-documenting.

```dockerfile
# Self-documenting AND cryptographically immutable base image reference
FROM python:3.12.7-slim-bookworm@sha256:2f4e9a2c4f6d8b9e1a0c3d5f7e9b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b
```

### Q27. Scenario: Pulling from a newly deployed internal registry `registry.lab.local:5000` fails with `http: server gave HTTP response to HTTPS client`. What is the root cause and proper fix?

**Difficulty:** Intermediate | **Answer:** `dockerd` connects using **HTTPS by default** for every remote registry (except `127.0.0.1` / `localhost`), whereas `registry.lab.local:5000` is serving unencrypted plain HTTP; the proper fix is configuring TLS certificates on `registry:2` and placing the CA cert in `/etc/docker/certs.d/registry.lab.local:5000/ca.crt`.

- **Technical Explanation:** Only if this is a disposable isolated local sandbox without sensitive credentials, you can add `"insecure-registries": ["registry.lab.local:5000"]` to `/etc/docker/daemon.json` and run `sudo systemctl restart docker` so `dockerd` falls back to HTTP. In interviews, always lead with the TLS + `certs.d` solution first and mention `insecure-registries` strictly as a local-dev fallback with security caveats.
- **Important Interview Points:** Mentioning why `localhost:5000` worked during testing on the registry box itself (Docker exempts loopback from mandatory HTTPS) yet failed from a second machine explains *why* teams get surprised by this error!

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q28. When you pull a new tag (`app:1.1`) of an image where `app:1.0` already exists locally, does Docker re-download everything?

**Difficulty:** Beginner | **Answer:** **No**—`docker pull` compares the SHA-256 digests in `app:1.1`'s manifest against layers already stored in `/var/lib/docker/overlay2`, printing `Already exists` for unchanged base/dependency layers and downloading **only** the modified layers.

- **Technical Explanation:** If only a 2 MB application binary changed in the final `COPY` layer of a 300 MB image, `docker pull` downloads just that 2 MB compressed delta.
- **Important Interview Points:** Ties directly back to `Dockerfile` layer caching best practices—keep `COPY . .` near the bottom so upgrades stay tiny over the network.

### Q29. Does running `docker rmi myuser/app:1.0` delete the image from Docker Hub?

**Difficulty:** Beginner | **Answer:** **No**—`docker rmi` (`docker image rm`) operates **strictly on the local Docker Engine host's image store** and never deletes anything from Docker Hub or a remote registry.

- **Technical Explanation:** Anyone with read access can immediately `docker pull myuser/app:1.0` right back onto the host. Deleting remote tags or repositories requires using the Docker Hub web UI / Hub REST API or the OCI Registry HTTP API v2 (`DELETE /v2/<name>/manifests/<digest>`).
- **Important Interview Points:** Clear up beginner confusion between local storage cleanup (`docker rmi`, `docker image prune`) and remote registry lifecycle policies.

### Q30. Why should you authenticate with a Docker Hub Personal Access Token (PAT) instead of your account password?

**Difficulty:** Beginner | **Answer:** **[Personal Access Tokens (PATs)](https://docs.docker.com/security/for-developers/access-tokens/)** support **granular permission scopes** (`Public Repo Read-Only`, `Read-Only`, `Read & Write`, `Read, Write & Delete`), work seamlessly when Two-Factor Authentication (2FA) is enabled, track last-used audit timestamps, and can be revoked individually without resetting your master password.

- **Technical Explanation:** If a laptop or build server token is leaked, you revoke that single PAT in seconds and see whether it only had `Read-Only` access, whereas leaking an account password grants full administrative control including deleting entire repositories.
- **Important Interview Points:** Always specify `Read-Only` PATs for deployment hosts that only `docker pull`, reserving `Read & Write` strictly for dedicated image-publishing workflows.

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 10. Docker Compose](./10_Docker_Compose.md) | [➡️ Next: 12. Resource Management](./12_Docker_Resource_Management.md)

</div>

</div>
