# Chapter 31 — Git and GitHub

---

## ⚡ Chapter 31: Core Questions & Answers

### Q1. What are version control fundamentals?

**Difficulty:** Beginner | **Answer:** **Version Control Systems (VCS)** track every change made to source code and configuration over time in a repository, enabling teams to audit who changed what and why, collaborate concurrently without overwriting work, branch safely for new features, and roll back instantaneously to any known-good state.

- **Centralized (CVCS) vs Distributed (DVCS — Git):**
  - **Centralized (e.g., SVN, Perforce):** A single central server holds the full history; clients check out only the latest snapshot and cannot commit offline.
  - **Distributed (e.g., Git, Mercurial):** Every developer and CI runner has a **full local clone** containing the entire commit history and all branches—making commits, diffs, branching, and reverts fast and offline-capable.
- **Why Git is Foundational in DevOps (GitOps & IaC):**
  - Infrastructure as Code (Terraform), Kubernetes manifests, CI/CD pipelines, and application code all live in Git as the **single source of truth**, giving every infrastructure change peer review, auditability, and automated rollback.

---

### Q2. How does Git architecture (working tree, staging index, `.git` object store) work?

**Difficulty:** Intermediate | **Answer:** Git is a **content-addressable filesystem** organized around three core local areas—the **Working Tree**, the **Staging Area (Index)**, and the **Local Repository (`.git` object store)**—storing immutable snapshots identified by cryptographic **SHA-1/SHA-256 hashes**.

```text
┌──────────────────┐   git add    ┌──────────────────┐  git commit  ┌──────────────────────┐
│   Working Tree   │ ───────────► │  Staging Index   │ ───────────► │  .git Object Store   │
│  (Edited Files)  │              │  (.git/index)    │              │  (Commits/Trees/Blobs)│
└──────────────────┘              └──────────────────┘              └──────────────────────┘
```

- **The Four Core Git Object Types inside `.git/objects/`:**
  1. **Blob:** Stores compressed file contents (no filename—identical files share one blob).
  2. **Tree:** Represents a directory; maps filenames and permissions to blob hashes and sub-trees.
  3. **Commit:** Points to a root **Tree** snapshot, parent commit hash(es), author/committer metadata, and commit message.
  4. **Annotated Tag:** A signed/message-bearing pointer to a specific commit.
- **Why Snapshots Matter:** Unlike older VCS tools that store line-by-line diffs per file, Git conceptually stores a **snapshot of the project** at each commit (deduplicating unchanged files by reusing existing tree/blob pointers).

---

### Q3. How do `git init` and `git clone` work?

**Difficulty:** Beginner | **Answer:** **`git init`** creates a brand-new empty Git repository in the current directory by initializing the `.git/` metadata directory, whereas **`git clone`** copies an existing remote repository (including its full commit history, branches, and tags) to your local machine and configures the `origin` remote automatically.

- **Key Differences & Options:**
  - `git init -b main` — Initializes a new repo locally with `main` as the initial branch; requires `git remote add origin <url>` before pushing.
  - `git clone <url>` — Downloads all objects, checks out the default branch, and creates remote-tracking branches (`origin/main`).
  - `git clone --depth 1 <url>` (**Shallow Clone**) — Downloads only the latest commit snapshot without full history; widely used in CI/CD pipelines to speed up builds and save bandwidth.
  - **Clone Protocols:** `HTTPS` (port `443`, uses PAT/GitHub App tokens) vs `SSH` (`git@github.com:org/repo.git`, port `22`, uses SSH key pairs).

---

### Q4. How do `git add`, `git commit`, and `git push` work?

**Difficulty:** Beginner | **Answer:** **`git add`**, **`git commit`**, and **`git push`** move changes progressively from your local disk to a permanent local snapshot and finally onto a shared remote repository.

- **Step-by-Step Workflow:**
  1. **`git add <path>` (Stage):** Snapshots modified/new files from the Working Tree into the **Staging Index** (`.git/index`), creating blob objects. Use `git add -p` to stage specific hunks selectively.
  2. **`git commit -m "..."` (Record Snapshot):** Packages the Staging Index into a **Tree**, creates a **Commit** object pointing to that tree and its parent commit, and advances the current branch pointer (`HEAD`).
  3. **`git push origin <branch>` (Upload):** Sends any local commits (and their tree/blob objects) missing from the remote server and updates the remote branch pointer (`origin/<branch>`).
- **Essential Supporting Commands:**
  - `git status` — Shows modified, staged, and untracked files.
  - `git diff` (unstaged vs index) and `git diff --staged` (index vs `HEAD`).
  - `git push -u origin feature/login` — Sets the upstream tracking branch on first push so future pushes only need `git push`.

---

### Q5. How does Git branching work internally?

**Difficulty:** Intermediate | **Answer:** In Git, a **branch is simply a lightweight, movable 41-byte file** inside `.git/refs/heads/` containing the 40-character SHA-1 hash of a single commit. Creating or switching branches takes milliseconds because Git only updates pointers—it never copies the codebase directory.

- **Pointers You Must Understand:**
  - **Branch Pointer (`refs/heads/main`):** Automatically moves forward whenever you create a new commit while on that branch.
  - **`HEAD` (`.git/HEAD`):** A symbolic reference pointing to your currently checked-out branch (e.g., `ref: refs/heads/main`).
  - **Detached `HEAD`:** Occurs when you check out a raw commit SHA or tag (`git checkout v1.2.0`) instead of a branch. New commits in detached `HEAD` state are unreachable unless you attach a branch (`git switch -c fix-branch`).
- **Modern Commands:**
  - `git switch -c feat/auth` (create & switch) and `git switch main` (preferred modern alternative to overloaded `git checkout`).
  - `git branch -d feat/auth` (safe delete if merged) vs `-D` (force delete).

---

### Q6. How do merging and rebasing compare?

**Difficulty:** Intermediate | **Answer:** Both **`git merge`** and **`git rebase`** integrate commits from one branch into another, but **merging preserves exact branching history** via a merge commit (or fast-forward), while **rebasing replays your commits sequentially** onto the tip of the target branch to produce a clean, linear history.

| Dimension | `git merge` | `git rebase` |
| :--- | :--- | :--- |
| **History Shape** | Non-linear; preserves true parallel timeline & merge commits | Linear, clean commit sequence without merge commits |
| **Commit Hashes** | Existing commits are untouched | Replayed commits get **brand-new SHA hashes** |
| **Safety on Shared Branches** | Safe anytime (append-only) | **Dangerous** on shared/public branches (rewrites history) |
| **Conflict Resolution** | Resolved once in the merge commit | Resolved per replayed commit (can repeat across commits) |
| **Best Use Case** | Integrating PRs into `main` (`merge` / `squash`) | Updating your private local feature branch with latest `main` |

- **Golden Rule of Rebasing:** Never rebase commits that have already been pushed to a shared branch other teammates work on. For your own PR branch, `git push --force-with-lease` safely updates the remote after rebasing without overwriting someone else's unexpected push.

---

### Q7. How do you resolve Git merge conflicts cleanly?

**Difficulty:** Beginner | **Answer:** A **merge conflict** occurs when two branches modify the **same lines of the same file** (or one modifies a file the other deleted) and Git cannot auto-merge safely. Resolving it requires editing the conflicted files to keep the intended code, removing conflict markers, staging, and completing the merge or rebase.

- **Conflict Markers & Resolution Steps:**
  ```text
  <<<<<<< HEAD
  replicas: 3
  =======
  replicas: 5
  >>>>>>> feature/scale-up
  ```
  1. **Identify conflicted files:** `git status` (listed under *Unmerged paths*).
  2. **Edit & verify:** Choose one side or combine both, and delete all `<<<<<<<`, `=======`, `>>>>>>>` markers. Run tests/linters to ensure valid syntax.
  3. **Stage & finish:**
     - During a merge: `git add <file>` then `git commit` (or `git merge --abort` to cancel).
     - During a rebase: `git add <file>` then `git rebase --continue` (or `git rebase --abort` to cancel).
- **Pro Tip:** Enable `git config --global rerere.enabled true` (*Reuse Recorded Resolution*) so Git remembers how you resolved a conflict if it appears again during rebases.

---

### Q8. How do Git tags (lightweight vs annotated) work?

**Difficulty:** Beginner | **Answer:** A **Git tag** is an immovable reference pointing to a specific commit, most commonly used to mark software **release versions** (`v1.4.2`) using Semantic Versioning (`MAJOR.MINOR.PATCH`). Git supports **lightweight** and **annotated** tags.

| Feature | Lightweight Tag (`git tag v1.0.0`) | Annotated Tag (`git tag -a v1.0.0 -m "..."`) |
| :--- | :--- | :--- |
| **Internal Object** | Just a plain ref pointer to a commit | Full Git object stored in `.git/objects` |
| **Metadata** | None | Stores tagger name, email, date, and release message |
| **GPG/SSH Signing** | Not supported | Supports cryptographic signing (`git tag -s`) |
| **Recommended For** | Temporary local bookmarks | **Production releases & CI/CD triggers** |

- **Pushing Tags:** `git push` does **not** push tags by default. Push a specific release tag with `git push origin v1.4.2` (or all tags with `git push --tags`).

---

### Q9. What are the main Git branching workflows (GitHub Flow, Trunk-Based, GitFlow)?

**Difficulty:** Intermediate | **Answer:** Branching workflows define how teams create branches, integrate code, and ship releases. Modern DevOps teams overwhelmingly favor **GitHub Flow** or **Trunk-Based Development** for Continuous Delivery, reserving **GitFlow** for versioned, multi-release packaged software.

| Workflow | Branch Structure | Release Cadence | Pros & Cons |
| :--- | :--- | :--- | :--- |
| **GitHub Flow** | `main` (always deployable) + short-lived feature branches merged via PR | Continuous / daily web & microservice deploys | Simple, fast feedback; requires strong automated CI tests |
| **Trunk-Based Development** | All devs commit to `main` (or <1–2 day branches) behind **feature flags** | High-velocity SaaS, DORA elite teams | Eliminates merge hell; requires mature CI, tests, and feature toggles |
| **GitFlow** | `main`, `develop`, `feature/*`, `release/*`, `hotfix/*` | Scheduled / versioned software (mobile apps, SDKs, on-prem) | Supports parallel release versions; high merge overhead, slows CI/CD |

---

### Q10. How do Pull Requests and code reviews improve code quality?

**Difficulty:** Beginner | **Answer:** A **Pull Request (PR)** (or Merge Request) is a formal proposal to merge a feature branch into a protected target branch (`main`), acting as the central **human + automated quality gate** before code reaches production.

- **How PRs & Branch Protection Strengthen Engineering:**
  1. **Automated Status Checks:** Blocking merge until CI builds, unit/integration tests, linters, and security/SAST scans pass.
  2. **Peer Review & Knowledge Sharing:** Catches logic bugs, security flaws, missing edge cases, and architectural drift while spreading codebase ownership across the team.
  3. **Branch Protection Rules:** Enforcing `CODEOWNERS` approvals, disallowing force-pushes, requiring signed commits, and preventing direct pushes to `main`.
- **Best Practice:** Keep PRs small (<300–400 lines) with clear descriptions, test evidence, and links to issues—large PRs receive superficial reviews.

---

### Q11. What is GitHub Actions and how does it integrate with GitHub repositories?

**Difficulty:** Intermediate | **Answer:** **GitHub Actions** is GitHub's native **CI/CD and workflow automation platform**. Workflows are defined declaratively as YAML files inside **`.github/workflows/`**, triggered automatically by repository events (`push`, `pull_request`, `release`, `schedule`), and executed on GitHub-hosted or self-hosted runners.

- **Core Architecture (`Workflow → Jobs → Steps`):**
  - **Triggers (`on:`):** Events like `pull_request` on `main`, `push` on tags (`v*`), or `workflow_dispatch` (manual trigger).
  - **Jobs:** Independent units running in parallel (by default) on fresh VMs (`ubuntu-latest`) or containers.
  - **Steps:** Sequential shell commands (`run:`) or reusable marketplace modules (`uses: actions/checkout@v4`).
  - **Secrets & Environments:** Encrypted secrets (`${{ secrets.AWS_ROLE_ARN }}`), OIDC keyless cloud auth, and environment protection rules (manual approval before `production` deploy).

```yaml
# .github/workflows/ci.yml
name: CI Pipeline
on:
  pull_request:
    branches: [main]

jobs:
  test-and-lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: "3.12"
      - run: pip install -r requirements.txt && pytest
```