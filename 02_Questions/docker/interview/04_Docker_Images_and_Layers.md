<div align="center">

# 04. Docker Images and Layers — Interview Questions & Answers

**Docker Interview Preparation System • Beginner to Advanced • Layers, Digests & Image CLI**

[⬅️ Prev: 03. Installation, Daemon & Service Management](./03_Installation_Daemon_and_Service_Management.md) | [🏠 Master Index](./README.md) | [➡️ Next: 05. Containers & Lifecycle](./05_Docker_Containers_and_Lifecycle.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Image Internals & Layers** | What is a Docker image, immutable read-only layers, UnionFS (`overlay2`), content-addressable storage |
| **Identifiers & Pinning** | Image Tags (`:1.27`), Image IDs (config JSON SHA-256), Repo Digests (`@sha256:...` manifest hash), `:latest` anti-pattern |
| **Image Types & Bases** | Base (`scratch`) vs Parent images, Official vs Verified vs Custom, `alpine` (`musl`) vs `debian-slim` (`glibc`) vs `distroless` |
| **Caching, Multi-Arch & Security** | Build layer cache & invalidation cascade, multi-platform OCI Image Index (`amd64`/`arm64`), `docker scout` & Trivy concepts |
| **Image CLI & Archive Ops** | `image ls`, `pull`, `push`, `build`, `tag`, `rm`/`rmi`, `inspect`, `history`, `search`, `prune`, `save`/`load` vs `export`/`import` |

---

## 📊 Quick Comparison Tables

### 1. Image Tag vs Image ID vs Repository Digest

| Identifier | Example Format | Mutable or Immutable? | What It Cryptographically Represents |
|:---|:---|:---|:---|
| **Image Tag** | `nginx:1.27-alpine` or `:latest` | **Mutable** (can be overwritten anytime) | Human-readable pointer to an image manifest in a repository |
| **Image ID** | `sha256:9b2b...` (shown as `9b2b1a3c4d5e`) | **Immutable** (local config hash) | SHA-256 hash of the uncompressed **Image Configuration JSON** |
| **Repo Digest** | `nginx@sha256:4f8c...` | **Immutable** (global registry hash) | SHA-256 hash of the exact **Registry Manifest / OCI Index** |

### 2. `docker image save/load` vs `docker container export/import`

| Feature | `docker image save` & `load` | `docker container export` & `import` |
|:---|:---|:---|
| **Target Object** | Operates on **Docker Images** | Exports a **Container's** merged filesystem snapshot |
| **Layer History** | **Preserved** (all read-only layers & build history kept) | **Flattened** into a single squashed filesystem layer |
| **Metadata (`ENV`, `CMD`, `USER`)** | **Preserved** completely | **Lost** (must re-specify `--change 'CMD ...'` on import) |
| **Image Tags** | Preserves repository names and tags (multiple images per `.tar`) | No tags exported; assigned manually during `docker image import` |
| **Primary Use Case** | Air-gapped image transfers between offline Docker hosts | Inspecting or flattening a modified container rootfs |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is a Docker image?

**Difficulty:** Beginner | A **[Docker image](https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-an-image/)** is an immutable, read-only package containing an ordered stack of filesystem layers plus JSON execution metadata (`ENV`, `WORKDIR`, `ENTRYPOINT`, `CMD`, `USER`) needed to launch a container.

### Q2. Why are Docker image layers read-only and immutable?

**Difficulty:** Beginner | Immutability allows dozens of containers and child images on the same host to **safely share identical read-only layers** on disk and in kernel page cache without risking one workload corrupting another's binaries.

### Q3. What is a dangling Docker image (`<none>:<none>`)?

**Difficulty:** Beginner | A **dangling image** is an untagged image leaf layer (displayed as `<none>:<none>` in `docker image ls`) left behind when you rebuild or re-pull an existing tag (e.g., `myapp:v1`) so the tag moves to the new build while the old image loses its tag pointer.

### Q4. What is the `scratch` image in Docker?

**Difficulty:** Beginner | **[`scratch`](https://docs.docker.com/build/building/base-images/#create-a-simple-parent-image-using-scratch)** is Docker's reserved, zero-byte empty base indicator (`FROM scratch`) that creates no extra filesystem layer—ideal for self-contained, statically compiled Go, Rust, or C binaries that need no shell or OS libraries.

### Q5. What is the full syntax of a Docker image reference?

**Difficulty:** Beginner | A complete image reference follows **`[registry-host[:port]/][namespace/]repository[:tag][@digest]`**—when omitted, `registry-host` defaults to `docker.io`, `namespace` defaults to `library` for Official Images, and `tag` defaults to `:latest` (`nginx` = `docker.io/library/nginx:latest`).

### Q6. What information does `docker image inspect` reveal?

**Difficulty:** Beginner | **[`docker image inspect`](https://docs.docker.com/reference/cli/docker/image/inspect/)** outputs the complete low-level JSON metadata of an image, including its target OS/architecture (`amd64`/`arm64`), environment variables, `Entrypoint`/`Cmd`, exposed ports, and exact `RootFS.Layers` SHA-256 DiffIDs.

### Q7. What is the difference between `docker image prune` and `docker image prune -a`?

**Difficulty:** Beginner | **[`docker image prune`](https://docs.docker.com/reference/cli/docker/image/prune/)** deletes only untagged **dangling images** (`<none>:<none>`), whereas **`docker image prune -a`** (`--all`) deletes **every local image** not currently referenced by at least one running or stopped container!

---

## 🟢 Part 2: Beginner Interview Questions

### Q8. How are Docker images built from layers, and how do layers save disk and network bandwidth?

**Difficulty:** Beginner | **Answer:** Every filesystem-modifying instruction in a `Dockerfile` (`FROM`, `COPY`, `ADD`, `RUN`) generates a read-only **delta layer** capturing only the files added, changed, or whiteout-deleted compared to the layer below it, stacked together via **[OverlayFS (`overlay2`)](https://docs.docker.com/engine/storage/drivers/overlayfs-driver/)**.

- **Technical Explanation:** Metadata-only instructions (`ENV`, `EXPOSE`, `LABEL`, `WORKDIR`, `USER`, `CMD`, `ENTRYPOINT`) modify the image's JSON configuration with **zero-byte filesystem overhead**. When pulling or pushing images, Docker transfers layers in parallel and skips any layer SHA-256 blob already cached locally on the host.
- **Important Interview Points:** Distinguish filesystem-layer instructions (`FROM`, `RUN`, `COPY`, `ADD`) from zero-size metadata instructions (`ENV`, `CMD`, `EXPOSE`).

```bash
# View individual layer sizes and the instructions that created them
docker image history nginx:1.27-alpine
```

### Q9. What is the technical difference between a Base Image and a Parent Image?

**Difficulty:** Beginner | **Answer:** Strictly speaking, a **[Base Image](https://docs.docker.com/build/building/base-images/)** starts `FROM scratch` (having no parent image above it and importing its initial `rootfs` tarball directly, like `ubuntu` or `alpine` do), whereas a **Parent Image** is any existing image referenced in `FROM` (such as `FROM python:3.12-slim`) upon which your image builds.

- **Technical Explanation:** Every official OS distribution image (`debian`, `alpine`) is originally created `FROM scratch` + `ADD rootfs.tar.xz /`. When your application `Dockerfile` declares `FROM python:3.12-slim`, `python:3.12-slim` is your **Parent Image**, though in casual industry conversation engineers often call whatever sits in `FROM` the "base image."
- **Important Interview Points:** Mentioning both the strict documentation definition (`FROM scratch` vs `FROM <parent>`) and everyday usage impresses interviewers.

### Q10. How do Official Images, Verified Publisher Images, and Custom Images differ on Docker Hub?

**Difficulty:** Beginner | **Answer:** **[Docker Official Images](https://docs.docker.com/trusted-content/official-images/)** (like `nginx`, `postgres`, `python`, living under the implicit `library/` namespace) are curated, security-scanned, and maintained in partnership with Docker. **Verified Publisher** images come from vetted commercial vendors (`bitnami/...`), while **Custom Images** (`username/app`) are user-built repositories.

- **Technical Explanation:** Official Images omit the username prefix (`docker pull redis:7-alpine`), support multiple CPU architectures (`amd64`, `arm64`), follow best-practice layer minimization, and receive rapid automated rebuilds whenever underlying OS CVEs are patched.
- **Important Interview Points:** Warn against pulling random unverified `<randomuser>/app` images from `docker search` due to supply-chain malware and cryptominer risks!

```bash
# Search Docker Hub filtering strictly for trusted Official Images
docker search --filter is-official=true postgres
```

### Q11. Walk through the exact steps and commands to push a custom Docker image to Docker Hub.

**Difficulty:** Beginner | **Answer:** To push a custom image to **[Docker Hub](https://docs.docker.com/reference/cli/docker/image/push/)**, you must (1) authenticate via `docker login`, (2) build or **tag** the image with your exact Docker Hub namespace (`<username>/<repo>:<tag>`), and (3) upload layers with `docker image push`.

- **Technical Explanation:** If you build an image named `payments-api:1.0` without a namespace prefix and run `docker image push payments-api:1.0`, Docker assumes `docker.io/library/payments-api:1.0` (reserved for Official Images!) and fails with **`denied: requested access to the resource is denied`**. Retagging with `<your-dockerhub-id>/payments-api:1.0` routes it to your repository.
- **Important Interview Points:** Always highlight the `denied: requested access` error caused by forgetting the `<username>/` namespace prefix—and recommend using a Personal Access Token (PAT) via `--password-stdin` rather than raw passwords.

```bash
# Authenticate safely, namespace-tag the image, and push to Docker Hub
echo "$DOCKER_PAT" | docker login -u myuser --password-stdin
docker image tag payments-api:1.0.0 myuser/payments-api:1.0.0
docker image push myuser/payments-api:1.0.0
```

### Q12. How do core daily Docker image CLI commands (`ls`, `pull`, `build`, `tag`, `rm`) work together?

**Difficulty:** Beginner | **Answer:** Engineers build images with **`docker image build -t <name>:<tag> .`**, fetch remote images via **`docker image pull`**, inspect local inventory via **`docker image ls`**, alias references via **`docker image tag`**, and delete unused tags/images via **`docker image rm`** (legacy `docker rmi`).

- **Technical Explanation:** Modern CLI commands group all image operations cleanly under `docker image <subcommand>`. Useful flags include `docker image ls --digests` (to view `@sha256` digests) and `docker image ls --filter dangling=true` (to spot orphaned `<none>` build layers).
- **Important Interview Points:** Know both `docker image rm` / `docker image ls` (modern) and `docker rmi` / `docker images` (legacy).

```bash
# Build, list with digests, and clean up a tag
docker image build -t webapp:1.0.0 .
docker image ls --digests webapp
```

### Q13. Why does running `docker image tag app:1.0 app:stable` take zero milliseconds and zero extra disk space?

**Difficulty:** Beginner | **Answer:** **[`docker image tag`](https://docs.docker.com/reference/cli/docker/image/tag/)** does **not** duplicate image files or copy layers; it simply writes a tiny pointer entry in Docker's local tag store mapping the new name (`app:stable`) to the **exact same `IMAGE ID`**.

- **Technical Explanation:** Just like two Git tags pointing to the same commit SHA, `app:1.0` and `app:stable` display the identical 12-character `IMAGE ID` in `docker image ls`. Deleting one tag (`docker image rm app:stable`) merely unlinks that alias without deleting the underlying layers as long as `app:1.0` still references them.
- **Important Interview Points:** Tags are lightweight mutable aliases—never think of `docker tag` as copying gigabytes on disk.

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. Explain the exact difference between an Image Tag, an Image ID, and a Repository Digest (`@sha256:...`).

**Difficulty:** Intermediate | **Answer:** An **Image Tag** (`nginx:1.27`) is a mutable human-friendly label that maintainers can move to a new build tomorrow. An **Image ID** is the SHA-256 hash of the local uncompressed image configuration JSON. A **Repository Digest** (`nginx@sha256:4f8c...`) is the immutable cryptographic SHA-256 hash of the compressed registry manifest.

- **Technical Explanation:** Pulling `nginx:1.27` today and next month can yield two *different* binaries if upstream pushed a security rebuild to the `:1.27` tag. Pulling by **Repo Digest** (`docker image pull nginx@sha256:...`) guarantees bit-for-bit reproducibility across every server and blocks silent tag-mutation attacks because changing a single byte changes the manifest SHA-256.
- **Important Interview Points:** For strict production reproducibility or regulated environments, **pin images by `@sha256:...` digest** (often written `nginx:1.27.2@sha256:...` so both human version and immutable hash are visible!).

```bash
# Pull and run an image pinned to an immutable cryptographic Repo Digest
docker image ls --digests nginx
docker container run --rm nginx:1.27-alpine@sha256:4ff102c5d78d254a6f0da062b3cf39eaf07f01eec0927fd21e219d0af8bc0591 nginx -v
```

### Q15. Compare `scratch`, `alpine`, `debian-slim`, and `distroless` base images—especially `musl` vs `glibc`.

**Difficulty:** Intermediate | **Answer:** Choosing a base image balances **image size and CVE attack surface** against **C-library compatibility (`glibc` vs `musl`)** and **debugging tools**:
- **`scratch` (0 MB):** Empty; works *only* for static binaries (Go with `CGO_ENABLED=0`, Rust). No shell, no CA certs, no `/tmp`.
- **`distroless` (~2–20 MB):** Google's hardened images containing `glibc`/CA certs/tzdata—**no shell (`sh`/`bash`) or package manager**, thwarting shell-injection exploits.
- **`alpine` (~7–8 MB):** Tiny BusyBox + `apk` Linux using **`musl` libc** instead of GNU `glibc`.
- **`debian-slim` / `ubuntu` (~30–80 MB):** Stripped GNU **`glibc`** userland; best compatibility for Python C-extensions (`numpy`, `psycopg2`), Node native addons, and Java.

- **Important Interview Points:** Highlight the **`alpine` (`musl`) gotcha**: Python wheels (`manylinux`) rely on `glibc`, forcing `alpine` builds to compile C libraries from source (making builds *slower* and images *larger*!) and occasionally causing subtle DNS or thread-stack bugs compared to `python:3.12-slim` (`debian-slim`).

### Q16. How does Docker's build layer cache work, and what triggers a "cache invalidation cascade"?

**Difficulty:** Intermediate | **Answer:** During **[`docker build`](https://docs.docker.com/build/cache/)** (BuildKit), Docker walks the `Dockerfile` top-to-bottom checking whether each instruction—or the checksum of files copied by `COPY`/`ADD`—matches a previously cached layer. **Once a single layer's cache misses, every subsequent instruction below it is invalidated and re-executed!**

- **Technical Explanation:** For `RUN` instructions, Docker compares the literal command string (not remote internet state—so `RUN apt-get update` alone can serve stale cached package lists if separated from `apt-get install`!). For `COPY` and `ADD`, Docker hashes every copied file's content and metadata; changing 1 character in `app.py` invalidates `COPY . .` and every `RUN` step placed after it.
- **Important Interview Points:** Always order `Dockerfile` instructions from **least-frequently changing (OS packages, lockfiles)** at the top to **most-frequently changing (application source code)** at the bottom.

### Q17. What is the critical difference between `docker image save`/`load` and `docker container export`/`import`?

**Difficulty:** Intermediate | **Answer:** **[`docker image save`](https://docs.docker.com/reference/cli/docker/image/save/)** serializes one or more **images** into a tarball complete with all layers, tags, parent history, and runtime metadata (`ENV`, `CMD`, `ENTRYPOINT`, `WORKDIR`), restored identically via `docker image load`. **[`docker container export`](https://docs.docker.com/reference/cli/docker/container/export/)** dumps a **container's** merged filesystem into a flat tar archive, stripping all layer history and metadata when imported via `docker image import`.

- **Technical Explanation:** If you export a running database or web container and `docker image import` it on another machine, running that imported image immediately fails with `no command specified` unless you manually reconstruct `CMD`, `ENV`, and `USER` flags, because container export captures *files only*, not image configuration JSON.
- **Important Interview Points:** For moving images across air-gapped networks, **always use `docker image save -o imgs.tar` + `docker image load -i imgs.tar`**, never `export`/`import`.

```bash
# Save an image preserving all layers, tags, ENV, and CMD for offline transfer
docker image save -o payments-v1.tar myuser/payments-api:1.0.0
docker image load -i payments-v1.tar
```

### Q18. Why is using the `:latest` image tag an anti-pattern in production—and does `:latest` always point to the newest version?

**Difficulty:** Intermediate | **Answer:** Relying on `:latest` in production breaks **reproducibility, auditability, and deterministic rollbacks**. Furthermore, `:latest` is **NOT magical**—it is merely the default string Docker substitutes when no tag is typed, and it does *not* automatically update unless the image author explicitly pushes to `:latest`!

- **Technical Explanation:** Two serious production failures happen with `:latest`: (1) Host A pulls `myapp:latest` on Monday (getting v1) and Host B scales out on Friday (getting breaking v2) while both report running `myapp:latest`, causing silent fleet drift; and (2) `docker run myapp:latest` reuses a stale locally cached `:latest` on disk without checking the registry unless `--pull=always` is passed.
- **Important Interview Points:** Always enforce **immutable semantic tags (`1.4.2`) or Git commit SHAs (`sha-8f3a1b2`)**, ideally paired with `@sha256` digests in production.

### Q19. How do vulnerability scanners like `docker scout` (and Trivy) detect CVEs inside Docker images?

**Difficulty:** Intermediate | **Answer:** Tools like **[Docker Scout](https://docs.docker.com/scout/)** and Trivy inspect an image's layers and **Software Bill of Materials (SBOM)**—reading OS package databases (`/var/lib/dpkg/status`, `/lib/apk/db/installed`) and language lockfiles/metadata (`package.json`, `METADATA`, Go buildinfo, `.jar` manifests)—and correlate exact versions against advisory feeds.

- **Technical Explanation:** Scanning catches vulnerable transitive system libraries (such as `openssl`, `curl`, or `zlib` inside a parent OS layer) even if your own application code never imported them directly. `docker scout quickview` and `docker scout recommendations` also suggest minimal patched parent tags (e.g., upgrading `node:20.10-alpine3.18` to `20.18-alpine3.20`) to eliminate CVEs fast.
- **Important Interview Points:** Note that removing unnecessary OS packages and using `distroless` or `-slim` images dramatically cuts false-positive CVE noise because fewer binaries exist in the image!

```bash
# Scan a local image for Critical and High CVEs using Docker Scout CLI plugin
docker scout cves --only-severity critical,high nginx:1.27-alpine
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. How do multi-platform images (`linux/amd64` and `linux/arm64`) work under a single tag like `nginx:1.27`?

**Difficulty:** Advanced | **Answer:** Multi-platform images use an **[OCI Image Index](https://docs.docker.com/build/building/multi-platform/)** (also called a Docker **Manifest List**)—a top-level JSON document stored under `nginx:1.27` that lists separate platform-specific image manifests keyed by `os` and `architecture` (`linux/amd64`, `linux/arm64/v8`, `linux/s390x`).

- **Technical Explanation:** When you run `docker image pull nginx:1.27` on an ARM64 Linux server (or Apple Silicon laptop), `containerd` fetches the OCI Image Index first, matches the host's CPU architecture (`linux/arm64`), and automatically downloads only the ARM64 manifest and layers. Multi-arch images are built and pushed simultaneously using **`docker buildx build --platform linux/amd64,linux/arm64 --push`**.
- **Important Interview Points:** Mention **`docker buildx imagetools inspect <image>`** as the exact CLI command to inspect all architectures behind a single multi-arch tag!

```bash
# Inspect the OCI Image Index / Manifest List of a multi-architecture image
docker buildx imagetools inspect nginx:1.27-alpine
```

### Q21. How does Content-Addressable Storage differentiate an Image ID, a Layer DiffID, and a Registry Blob Digest?

**Difficulty:** Advanced | **Answer:** Since Docker 1.10, images are strictly **content-addressable**:
- **Layer DiffID:** SHA-256 of the **uncompressed** layer `.tar` archive (used locally inside the image config JSON's `rootfs.diff_ids`).
- **Blob Digest:** SHA-256 of the **compressed** (`.tar.gz` or `zstd`) layer transmitted over the network in the registry manifest.
- **Image ID:** SHA-256 of the **Image Configuration JSON** itself (which embeds the ordered array of Layer DiffIDs + `Env`/`Cmd`).

- **Technical Explanation:** Because `gzip` compression levels vary across machines, re-compressing the same layer can change its compressed **Blob Digest** without changing its uncompressed **DiffID** or **Image ID**, preserving cryptographic verification after extraction.
- **Important Interview Points:** Knowing why `Image ID != Repo Digest` (uncompressed config JSON hash vs compressed registry manifest hash) separates advanced candidates immediately.

### Q22. How does Docker deduplicate storage and network pulls when 15 microservices share the same `python:3.12-slim` parent image?

**Difficulty:** Advanced | **Answer:** Because layers are addressed by their immutable SHA-256 content hashes, **`containerd` and `overlay2` store only ONE physical copy** of all `python:3.12-slim` layers under `/var/lib/docker/overlay2`, regardless of how many child images or running containers reference them.

- **Technical Explanation:** Better still, Linux's unified **page cache** maps shared read-only shared libraries (`libc.so.6`, `libpython3.12.so`) from the same underlying host inodes into RAM once across all 15 microservice containers! Only each microservice's small custom code layer (`~5–20 MB`) consumes incremental disk, network transfer, and memory.
- **Important Interview Points:** Standardizing teams on **one shared corporate base image** (rather than mixing Ubuntu, Debian, Fedora, and Alpine across 15 services) maximizes layer deduplication and pull speed!

### Q23. Why does running `RUN rm -rf /tmp/huge.tar.gz` in a separate `Dockerfile` line fail to shrink the final image size?

**Difficulty:** Advanced | **Answer:** Because every previous `RUN` or `COPY` layer is **immutable and permanently sealed**. Deleting `/tmp/huge.tar.gz` in a *later* `RUN` instruction merely writes a tiny OverlayFS **whiteout marker** (`.wh.huge.tar.gz`) in the new layer hiding the file from the `merged` view, while the 500 MB blob remains trapped inside the lower layer!

- **Technical Explanation:** Anyone pulling the image still downloads all 500 MB (and worse, if a secret key was copied in Layer 3 and `rm`-ed in Layer 4, an attacker can trivially extract the secret from Layer 3's `.tar` via `docker image save`!). Cleanup (`apt-get clean && rm -rf /var/lib/apt/lists/*` or deleting temp archives) **must happen inside the exact same `RUN` instruction**—or be left behind in a discarded multi-stage build stage.
- **Important Interview Points:** Highlight both **image bloat** AND **secret leakage in lower layers**—never `COPY` secrets and `RUN rm` them!

---

## 🛠️ Part 5: Scenario-Based Questions

### Q24. Scenario: Your team's production image has bloated to 1.3 GB, slowing down deployments and wasting disk space. What concrete steps do you take to reduce its size?

**Difficulty:** Intermediate | **Answer:** Apply five proven Docker size-reduction techniques:
1. Use **[multi-stage builds](https://docs.docker.com/build/building/multi-stage/)** (`FROM golang:1.23 AS builder` -> `FROM gcr.io/distroless/static-debian12`) so compilers (`gcc`, `maven`, `npm` devDependencies) never enter the runtime image.
2. Switch full OS parent images (`ubuntu`, `python:3.12`) to minimal variants (`python:3.12-slim`, `alpine`, or `distroless`).
3. Add a strict **`.dockerignore`** file excluding `.git/`, `node_modules/`, test fixtures, and build artifacts from `COPY . .`.
4. Chain download, install, and cache cleanup (`--no-install-recommends` + `rm -rf /var/lib/apt/lists/*`) inside a **single `RUN` layer**.

- **Important Interview Points:** **Multi-stage builds + `.dockerignore` + `-slim`/`distroless` base** routinely cut 1.3 GB images down to 40–120 MB (~90% reduction).

### Q25. Scenario: Changing a single line of application code causes `docker build` to take 7 minutes reinstalling every `apt` and `pip`/`npm` dependency from scratch. How do you diagnose and fix this slow build?

**Difficulty:** Intermediate | **Answer:** Inspect the `Dockerfile` and build output for an early **cache invalidation cascade**—almost always caused by placing **`COPY . .` *before* dependency installation** (`RUN pip install -r requirements.txt` or `npm ci`), or missing a `.dockerignore` file so noisy local files invalidate the cache on every build.

- **Technical Explanation:** Fix the layer order by copying *only* the dependency manifest first (`COPY requirements.txt .`), running `RUN pip install --no-cache-dir -r requirements.txt`, and placing `COPY src/ ./src/` **last**. With BuildKit enabled (default since Docker 23.0), you can also attach `--mount=type=cache,target=/root/.cache/pip` to persist package manager caches across builds.
- **Important Interview Points:** Copying lockfiles (`package-lock.json` / `requirements.txt` / `go.sum`) separately before source code turns 7-minute rebuilds into 3-second cached builds!

### Q26. Scenario: You pulled a 900 MB internal image (`legacy-api:2.1`) without access to its `Dockerfile` and need to identify which exact step added 700 MB of bloat. How do you investigate?

**Difficulty:** Intermediate | **Answer:** Run **[`docker image history --human --no-trunc legacy-api:2.1`](https://docs.docker.com/reference/cli/docker/image/history/)** to list every layer's exact byte size alongside the full, untruncated `CREATED BY` shell command that generated it.

- **Technical Explanation:** Without `--no-trunc`, Docker truncates long `RUN` commands at ~45 characters with `...`, hiding the offending command. If you also need to see *which specific files* inside that 700 MB layer caused the spike, save and inspect the layer tar (`docker image save`) or run an interactive layer-explorer CLI like `dive legacy-api:2.1`.
- **Important Interview Points:** `docker image history --no-trunc` is the built-in zero-dependency command every engineer must know by heart.

```bash
# Pinpoint the exact instruction and size of every layer without text truncation
docker image history --human --no-trunc legacy-api:2.1
```

### Q27. Scenario: You run `docker image rm webapp:1.0` and get `Error response from daemon: conflict: unable to delete ... image is being used by stopped container a1b2c3d4`. Why does a *stopped* container block deletion, and how do you fix it safely?

**Difficulty:** Beginner | **Answer:** Even a **stopped (`Exited`) container** still retains its writable OverlayFS `upperdir` on disk, which depends directly on `webapp:1.0`'s read-only `lowerdir` image layers (so `docker container start a1b2c3d4` could resume anytime). Docker blocks deleting those shared `lowerdir` layers to prevent corrupting the stopped container.

- **Technical Explanation:** First inspect the stopped container (`docker container ls -a --filter ancestor=webapp:1.0`) to confirm you no longer need its logs or state, remove the stopped container cleanly with **`docker container rm a1b2c3d4`**, and then run **`docker image rm webapp:1.0`**. Avoid blindly passing `docker rmi -f`, which only untags the image if a running/stopped container still holds the layers on disk!
- **Important Interview Points:** Explain *why* stopped containers hold layer references (`docker start` capability) and remove the container first rather than reaching blindly for `-f`.

```bash
# Find all running or stopped containers referencing an image, remove them, then remove the image
docker container ls -a --filter ancestor=webapp:1.0
docker container rm a1b2c3d4 && docker image rm webapp:1.0
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q28. Does `docker container run myapp:1.2` automatically check Docker Hub if `myapp:1.2` already exists locally?

**Difficulty:** Beginner | **Answer:** **No.** By default (`--pull=missing`), if a tag already exists in the local `/var/lib/docker` cache, Docker starts the container immediately from the cached local image **without contacting the registry**—even if a newer image was pushed to that same tag upstream.

- **Technical Explanation:** To force Docker to query the registry manifest and pull any updated digest before starting the container, pass **`docker container run --pull=always myapp:1.2`** (or run an explicit `docker image pull myapp:1.2` first).
- **Important Interview Points:** Knowing the three `--pull` policies (`missing` [default], `always`, `never`) avoids stale-tag surprises during manual server deployments.

### Q29. What happens when you run `docker image rm` on an Image ID that has multiple tags (`v1.0` and `prod`)?

**Difficulty:** Intermediate | **Answer:** Running `docker image rm <IMAGE_ID>` when two different repository tags point to that ID fails with **`conflict: unable to delete <id> (must be forced) - image is referenced in multiple repositories`**. Instead, remove the unwanted **tag name** (`docker image rm myapp:prod`), which cleanly untags that alias while leaving `myapp:v1.0` and its layers intact.

- **Technical Explanation:** Docker only deletes actual layer blobs from `/var/lib/docker/overlay2` (`Deleted: sha256:...`) when the **very last tag and container reference** to those layers is removed; otherwise it prints `Untagged: myapp:prod` and exits cleanly.
- **Important Interview Points:** Always delete by `repo:tag` rather than raw `IMAGE_ID` when managing multi-tagged images.

### Q30. Can you completely reverse-engineer an original `Dockerfile` from a pulled Docker image?

**Difficulty:** Intermediate | **Answer:** **Partially, but not 100%.** Running `docker image history --no-trunc --format "{{.CreatedBy}}" <image> | tac` reconstructs the `RUN`, `ENV`, `CMD`, and `ENTRYPOINT` steps recorded in the final image's config JSON, **except** for discarded build stages in multi-stage builds, `ARG` secret values (if handled properly via BuildKit `--secret`), original comments, and exact local source paths before `COPY`.

- **Technical Explanation:** Notice that `COPY <checksum> in /app` only records the copied file hash and destination path, not the builder's original host filename—and anything compiled inside `AS builder` stages is completely absent from the final runtime image's history!
- **Important Interview Points:** Remind interviewers that plain `ARG` or `ENV` values *do* appear in `docker image history`, so credentials must never be passed via `ENV` or plain `ARG` at build time.

---

<div align="center">

[⬅️ Prev: 03. Installation, Daemon & Service Management](./03_Installation_Daemon_and_Service_Management.md) | [🏠 Master Index](./README.md) | [➡️ Next: 05. Containers & Lifecycle](./05_Docker_Containers_and_Lifecycle.md)

</div>

</div>
