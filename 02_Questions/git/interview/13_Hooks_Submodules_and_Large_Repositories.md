<div align="center">

# 13. Hooks, Submodules and Large Repositories — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 12. Branching Workflows & Collaboration](./12_Branching_Workflows_and_Collaboration.md) | [➡️ Next: 14. Git Security & Best Practices](./14_Git_Security_Signing_and_Best_Practices.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Overview

| Category | Subtopics & Core Concepts Covered | Questions |
|:---|:---|:---|
| **Git Hooks Fundamentals** | `.git/hooks/` anatomy, executable permissions, exit code `0` vs non-zero aborting, sharing hooks via `core.hooksPath` | Q1, Q2, Q8, Q13 |
| **Client vs Server Hooks** | `pre-commit`, `prepare-commit-msg`, `commit-msg`, `post-checkout`, `pre-push`, `--no-verify` bypass, `pre-receive`, `update`, `post-receive` | Q3, Q9, Q10, Q14, Q22, Q25 |
| **Submodules & Subtrees** | `.gitmodules`, `160000` gitlink entries, `--recurse-submodules`, detached `HEAD` behavior, `git submodule sync`, `git subtree` trade-offs | Q4, Q11, Q15, Q16, Q19, Q23, Q26 |
| **Repository Architecture** | Monorepo vs Polyrepo version-control boundaries, atomic cross-project commits vs isolated access and clone size | Q12 |
| **Large Repository Scaling** | Shallow (`--depth 1`) vs Partial/Blobless/Treeless (`--filter`) clones, `git sparse-checkout`, `git maintenance`, Git LFS pointers | Q5, Q6, Q7, Q17, Q18, Q20, Q21, Q24, Q27 |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is a Git hook, and where are hooks stored by default?
**Answer:** **[Git hooks](https://git-scm.com/docs/githooks)** are custom scripts that Git executes automatically before or after specific lifecycle events such as committing, merging, or pushing. By default, they reside as local, untracked scripts inside the `.git/hooks/` directory of a repository (initially populated with inactive `.sample` files).

### Q2. How does a Git hook signal success versus aborting a Git command?
**Answer:** For pre-action hooks (such as `pre-commit` or `pre-push`), returning an exit status of **`0`** allows the Git operation to proceed, whereas returning any **non-zero exit code** immediately aborts the operation. Additionally, the hook file must have the OS executable bit (`chmod +x`) set on POSIX systems to run.

### Q3. Why can't client-side hooks enforce mandatory security or commit policies?
**Answer:** Client-side hooks live locally on a developer's machine, are not copied during `git clone`, and can be trivially bypassed with the **[`--no-verify`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---no-verify)** (`-n`) flag. Mandatory repository policies must therefore be enforced using server-side hooks like `pre-receive` or `update`.

### Q4. What is a Git submodule?
**Answer:** A **[Git submodule](https://git-scm.com/docs/gitsubmodules)** allows you to embed an external Git repository inside a subdirectory of a parent superproject while keeping their commit histories completely separate. The parent repository tracks only the submodule's remote URL (in `.gitmodules`) and the exact pinned commit SHA.

### Q5. What is a shallow clone in Git?
**Answer:** Created with **[`git clone --depth <N>`](https://git-scm.com/docs/git-clone#Documentation/git-clone.txt---depthltdepthgt)**, a shallow clone downloads only the latest `N` commits of history rather than the entire commit graph. It drastically reduces network transfer time when older history is unnecessary.

### Q6. What problem does `git sparse-checkout` solve?
**Answer:** **[`git sparse-checkout`](https://git-scm.com/docs/git-sparse-checkout)** restricts the working directory to populate only a specified subset of folders instead of checking out every file in the repository. This keeps `git status` and file indexing fast in massive monorepos containing millions of files.

### Q7. How does Git LFS (Large File Storage) keep repositories small?
**Answer:** Git LFS replaces large binary files (like media, datasets, or compiled artifacts) inside Git commits with lightweight ~130-byte **pointer text files**, while storing the actual binary content on a separate LFS server downloaded on demand during `git checkout`.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. What requirements must a script inside `.git/hooks/` satisfy to run, and how do exit codes control Git?

**Answer:** A script inside **[`.git/hooks/`](https://git-scm.com/docs/githooks)** must match the exact hook name without any file extension (for example, `pre-commit`, not `pre-commit.sh`) and have executable permissions enabled. Pre-event hooks abort the Git command if they exit with a non-zero code, while post-event hooks are purely informational.

- **Detailed Explanation:** Git initializes new repositories with `.sample` files inside `.git/hooks/` to prevent unintended execution; removing `.sample` and setting `chmod +x` activates the hook. Any script language (Bash, Python, Perl) works as long as a valid shebang (`#!/usr/bin/env bash`) is on line one.
- **Interviewer Expectation:** Mentioning exact filename matching (no `.sample` or `.sh`), executable permissions, and `0` vs non-zero exit status.
- **Common Mistake:** Leaving the `.sh` extension on `.git/hooks/pre-commit.sh` and wondering why Git silently ignores the script.

```bash
# Activate and make a pre-commit hook executable
mv .git/hooks/pre-commit.sample .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
```

### Q9. What are the three main commit-workflow hooks (`pre-commit`, `prepare-commit-msg`, `commit-msg`), and how do they differ?

**Answer:** All three run sequentially during **[`git commit`](https://git-scm.com/docs/githooks#_pre_commit)**: `pre-commit` inspects staged code before a message is even drafted, `prepare-commit-msg` pre-populates the commit message template before the editor opens, and `commit-msg` validates the final message after the user saves it.

- **Detailed Explanation:** `pre-commit` takes no arguments and checks staged snapshots (for formatting, whitespace, or accidental debug markers). `prepare-commit-msg` can dynamically inject a branch ticket ID into `.git/COMMIT_EDITMSG`, while `commit-msg` receives the path to that temporary message file and aborts the commit if the text violates Conventional Commits or lacks an issue key.
- **Interviewer Expectation:** Clear chronological ordering and knowing which hook validates staged code (`pre-commit`) versus commit message text (`commit-msg`).
- **Common Mistake:** Trying to validate commit message formatting inside `pre-commit`, when the user has not written the commit message yet.

```bash
# Minimal commit-msg hook checking for a ticket prefix (e.g., PROJ-123)
grep -qE "^[A-Z]+-[0-9]+:" "$1" || { echo "Missing ticket ID!"; exit 1; }
```

### Q10. How do `post-checkout` and `pre-push` client-side hooks differ in purpose and abort capability?

**Answer:** **[`post-checkout`](https://git-scm.com/docs/githooks#_post_checkout)** runs *after* switching branches or restoring files so it cannot abort the checkout, whereas **[`pre-push`](https://git-scm.com/docs/githooks#_pre_push)** runs *before* objects are transferred to a remote and aborts the push if it exits non-zero.

- **Detailed Explanation:** `post-checkout` receives the previous `HEAD`, new `HEAD`, and a flag indicating branch vs file checkout, making it useful for cleaning stale generated files or warning about dependency updates. `pre-push` receives the remote name/URL as arguments and lists commits to be pushed via `stdin`, acting as a local safety gate before network transfer.
- **Interviewer Expectation:** Distinguishing pre-operation gatekeeper hooks from post-operation notification/cleanup hooks.
- **Common Mistake:** Expecting a non-zero exit code in `post-checkout` or `post-commit` to roll back the completed Git action.

```bash
# Run push while bypassing local pre-push hook only in emergencies
git push --no-verify origin feature/auth
```

### Q11. How do you properly clone a repository containing submodules or initialize submodules after a normal clone?

**Answer:** Use **[`git clone --recurse-submodules`](https://git-scm.com/docs/git-clone#Documentation/git-clone.txt---recurse-submodules)** to automatically initialize and fetch all nested submodules at clone time. If you already ran a standard `git clone`, submodules appear as empty directories until you run `git submodule update --init --recursive`.

- **Detailed Explanation:** A normal `git clone` downloads only the superproject's objects and reads neither the external submodule remotes nor their nested submodules. Running `update --init --recursive` registers URLs from `.gitmodules` into `.git/config`, fetches submodule objects, and checks out each pinned commit SHA.
- **Interviewer Expectation:** Knowing both the one-step clone flag and the post-clone initialization command including `--recursive` for nested submodules.
- **Common Mistake:** Running `git pull` on a parent repository and assuming Git automatically updates submodule working directories without `git submodule update` or `submodule.recurse=true`.

```bash
# Clone superproject and all nested submodules in one step
git clone --recurse-submodules https://example.com/org/superproject.git
# Or initialize submodules inside an already cloned repo
git submodule update --init --recursive
```

### Q12. What are the core Git trade-offs between a Monorepo and a Polyrepo structure?

**Answer:** A **Monorepo** stores multiple projects inside one Git repository—enabling atomic cross-service commits and unified history—whereas a **Polyrepo** gives each component its own isolated repository with small clone sizes and granular repository-level access control.

- **Detailed Explanation:** In pure Git terms, monorepos simplify cross-cutting refactors (`git revert` or `git bisect` works across shared libraries and consumers simultaneously) but eventually strain `git status`, `git fetch`, and packfile sizes unless partial clones and sparse checkouts are used. Polyrepos stay fast out of the box but require submodules, subtrees, or versioned releases to coordinate multi-repo changes.
- **Interviewer Expectation:** Balanced comparison of atomic history vs repository performance and permission boundaries.
- **Common Mistake:** Claiming Git cannot scale to monorepos at all, ignoring modern features like `--filter=blob:none`, `sparse-checkout`, and `commit-graph`.

```bash
# Enable filesystem monitor in large monorepos to speed up git status
git config core.fsmonitor true
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Since `.git/hooks/` is not tracked by version control, how do teams share Git hooks across all developers?

**Answer:** Store hook scripts inside a tracked repository folder (such as `.githooks/`) and configure **[`core.hooksPath`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-corehooksPath)** via `git config core.hooksPath .githooks` so Git executes scripts directly from that versioned directory instead of `.git/hooks/`.

- **Detailed Explanation:** Git deliberately excludes `.git/` contents from commits so cloning an untrusted repository cannot silently execute arbitrary scripts on a user's machine. Requiring each developer to explicitly run `git config core.hooksPath .githooks` once after cloning balances team consistency with security consent.
- **Interviewer Expectation:** Knowing `core.hooksPath` (introduced in Git 2.9) rather than fragile symlink scripts copying files into `.git/hooks/`.
- **Common Mistake:** Trying to run `git add .git/hooks/pre-commit`, which Git rejects because `.git/` is metadata, not part of the working tree.

```bash
# Point local Git configuration to tracked team hooks directory
git config core.hooksPath .githooks
chmod +x .githooks/*
```

### Q14. Compare the three server-side hooks (`pre-receive`, `update`, `post-receive`) and explain why policy enforcement belongs on the server.

**Answer:** On a remote repository, **[`pre-receive`](https://git-scm.com/docs/githooks#_pre_receive)** validates the entire push transaction atomically first, **[`update`](https://git-scm.com/docs/githooks#_update)** runs once per pushed branch/ref to allow or reject individual refs, and **[`post-receive`](https://git-scm.com/docs/githooks#_post_receive)** runs after refs update for notifications. Server hooks cannot be bypassed by `--no-verify`.

- **Detailed Explanation:** Both `pre-receive` and `update` execute before any remote reference moves: if `pre-receive` exits non-zero, *no* pushed refs are accepted; if `update` exits non-zero for one branch, only that specific branch is rejected while other valid branches in the push succeed. `post-receive` runs after acceptance and cannot reject the push.
- **Interviewer Expectation:** Understanding atomic rejection (`pre-receive`) vs per-branch rejection (`update`) vs post-push triggers (`post-receive`).
- **Common Mistake:** Assuming `git push --no-verify` disables server-side `pre-receive` hooks—it only skips the local `pre-push` hook.

```bash
# Inside a server pre-receive hook, stdin reads: <old-oid> <new-oid> <refname>
while read oldrev newrev refname; do
  echo "Validating $refname ($oldrev -> $newrev)"
done
```

### Q15. Why are Git submodules normally checked out in a Detached `HEAD` state, and how do you update a submodule safely?

**Answer:** A parent repository tracks a submodule by pinning an **exact immutable commit SHA**, not a moving branch name, so **[`git submodule update`](https://git-scm.com/docs/git-submodule)** checks out that raw commit directly in a **Detached `HEAD`** state for reproducible builds.

- **Detailed Explanation:** If a parent commit pointed to a submodule's `main` branch instead of a fixed SHA, checking out a 6-month-old release tag of the parent would pull today's incompatible submodule code. To make edits inside a submodule, explicitly check out a branch (`git switch main`), commit and push inside the submodule first, and then stage and commit the updated submodule pointer in the parent repo.
- **Interviewer Expectation:** Explaining *why* detached `HEAD` guarantees historical reproducibility and the exact two-step push order (submodule first, parent second).
- **Common Mistake:** Making commits inside a detached-`HEAD` submodule and running `git submodule update` in the parent, which silently orphans those commits from `HEAD`.

```bash
# Update submodule to latest remote branch tracked in .gitmodules, then record in parent
git submodule update --remote libs/common
git add libs/common
git commit -m "chore: bump libs/common submodule pointer"
```

### Q16. Compare Git Submodules and Git Subtree (`git subtree`). When should you choose one over the other?

**Answer:** **Git Submodules** store only a commit reference (`gitlink`) to an external repository, keeping histories separate, whereas **`git subtree`** copies the external dependency's actual files and optionally squashed history directly into a subdirectory of the parent repository.

- **Detailed Explanation:** With `git subtree add --prefix=vendor/lib <url> main --squash`, teammates clone, branch, and pull with zero extra submodule commands because the vendor code lives natively inside the parent tree. Submodules are better when strict repository separation, independent permissions, or large shared components shouldn't duplicate blobs across dozens of parent repos.
- **Interviewer Expectation:** Contrasting pointer reference + extra contributor friction (Submodule) vs vendored code copy + transparent contributor workflow (Subtree).
- **Common Mistake:** Mixing submodule and normal commits carelessly during `git subtree push`, which makes upstream contribution extraction messy if commits weren't kept modular.

```bash
# Vendor an external repo into vendor/auth with squashed history via git subtree
git subtree add --prefix=vendor/auth https://example.com/org/auth.git main --squash
git subtree pull --prefix=vendor/auth https://example.com/org/auth.git main --squash
```

### Q17. Why do large binary files permanently bloat `.git/objects` without Git LFS, and how do LFS pointer files work?

**Answer:** Standard Git stores a compressed full snapshot (`blob`) for every modified version of a file; binary files compress poorly with delta algorithms, so every edit permanently adds megabytes to `.git/objects/` even if deleted in a later commit. **Git LFS** commits a 3-line pointer file (`version`, `oid sha256`, `size`) instead.

- **Detailed Explanation:** Git LFS hooks into Git's `clean` and `smudge` filters configured in `.gitattributes`. On `git add`, the `clean` filter writes the real binary to `.git/lfs/objects` and stages only the tiny text pointer into Git's index; on `git checkout`, the `smudge` filter reads the pointer and downloads only the binary versions required for the checked-out commit.
- **Interviewer Expectation:** Explaining why Git delta compression struggles with opaque binaries and how `.gitattributes` + `clean`/`smudge` filters swap binaries with SHA-256 pointers.
- **Common Mistake:** Forgetting to commit `.gitattributes` along with LFS-tracked files, causing collaborators to commit raw binaries directly into Git history.

```bash
# Configure Git LFS to track .psd assets and stage .gitattributes
git lfs install
git lfs track "*.psd"
git add .gitattributes
```

### Q18. How does `git maintenance start` improve Git performance in large repositories?

**Answer:** **[`git maintenance start`](https://git-scm.com/docs/git-maintenance)** registers scheduled background tasks that proactively run `prefetch`, rebuild the binary `commit-graph`, and incrementally pack loose objects so foreground developer commands never stall for heavy `git gc` runs.

- **Detailed Explanation:** Hourly `prefetch` silently downloads remote objects into hidden `refs/prefetch/*` namespaces so subsequent `git fetch`/`git pull` finishes almost instantaneously. Simultaneously, maintaining `.git/objects/info/commit-graph` lets `git log --graph`, `git status` ahead/behind counts, and `git merge-base` traverse commit ancestry without inflating raw commit objects from packfiles.
- **Interviewer Expectation:** Mentioning `commit-graph` acceleration and background `prefetch` replacing disruptive foreground garbage collection.
- **Common Mistake:** Assuming `git maintenance prefetch` updates local `origin/main` tracking branches—it only pre-populates objects until you run `git fetch`.

```bash
# Enable background repository optimization tasks
git maintenance start
git maintenance run --task=commit-graph
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q19. How does a parent repository represent a submodule internally inside its Git tree object?

**Answer:** Inside the parent commit's **[tree object](https://git-scm.com/docs/git-ls-tree)**, a submodule is stored as a special **`160000` mode `commit` entry** (called a **gitlink**) mapping the submodule's directory path to its pinned 40-character commit SHA, paired with a tracked `.gitmodules` file mapping that path to its remote URL.

- **Detailed Explanation:** Unlike normal files (`100644 blob`) or subdirectories (`040000 tree`), mode `160000` instructs Git not to look up that SHA inside the parent's `.git/objects/` database—because the commit belongs to the nested submodule's object store (kept under `.git/modules/<name>`). Running `git diff` on an updated submodule therefore displays `Subproject commit <old-sha>` to `<new-sha>`.
- **Interviewer Expectation:** Knowing the `160000` gitlink mode, `commit` entry type in `git ls-tree`, and `.git/modules/<name>` storage location.
- **Common Mistake:** Thinking the parent repository's `.git/objects` contains the submodule's blobs or trees.

```bash
# Inspect the 160000 gitlink entry recorded in the parent commit's tree
git ls-tree HEAD libs/common
# Output: 160000 commit 4b825dc642cb6eb9a060e54bf8d69288fbee4904	libs/common
```

### Q20. Compare Shallow (`--depth 1`), Blobless (`--filter=blob:none`), and Treeless (`--filter=tree:0`) clones. When should you use each?

**Answer:** **Blobless clones (`--filter=blob:none`)** are best for daily development in large repos because they download all commits and trees upfront while fetching file blobs lazily on checkout; **Shallow (`--depth 1`)** and **Treeless (`--filter=tree:0`)** clones are best for one-off disposable read/build environments.

- **Detailed Explanation:** **[Partial clones](https://git-scm.com/docs/git-rev-list#Documentation/git-rev-list.txt---filterltfilter-specgt)** rely on a remote "promisor" server to supply missing objects on demand. Blobless clones keep full local `git log` and `git merge-base` capabilities fast without downloading historical versions of untouched files. Treeless clones omit historical directory trees too, making `git log -- <path>` trigger slow network round-trips, while shallow clones truncate parent ancestry and complicate complex merges or `git blame`.
- **Interviewer Expectation:** Distinguishing history truncation (`--depth 1`) from lazy object filtering (`--filter=blob:none` vs `--filter=tree:0`) and matching each to developer vs disposable use cases.
- **Common Mistake:** Using `--filter=tree:0` on a developer laptop and experiencing severe network lag whenever running path-scoped `git log` or `git bisect`.

```bash
# Best-practice fast clone for active development on a huge repository
git clone --filter=blob:none https://example.com/org/monorepo.git
# Minimal history snapshot for a disposable automated checkout
git clone --depth 1 https://example.com/org/monorepo.git
```

### Q21. How do Partial Clone (`--filter=blob:none`) and Sparse Checkout (`git sparse-checkout`) complement each other?

**Answer:** **Partial clone (`--filter=blob:none`)** shrinks the **`.git/objects` download** by deferring historical file blobs, while **`git sparse-checkout`** shrinks the **working directory and index** so Git don't even materialize or download current `HEAD` blobs outside your target subdirectories.

- **Detailed Explanation:** Combining `git clone --filter=blob:none --no-checkout` with cone-mode `git sparse-checkout set <dirs>` means a developer working on `services/billing` inside a 50 GB monorepo downloads only the commit/tree metadata plus the blobs strictly inside `services/billing` (and root files). Cone mode restricts patterns to whole directories so Git can match tree entries in $O(1)$ hash lookups instead of regex-evaluating millions of paths.
- **Interviewer Expectation:** Explaining the two orthogonal axes—object database size (Partial Clone) vs working tree population (Sparse Checkout)—plus `--no-checkout` ordering.
- **Common Mistake:** Running `git clone --filter=blob:none` *without* `--no-checkout` first, causing Git to download every blob in `HEAD` before `sparse-checkout` is configured.

```bash
# Clone metadata only, enable cone-mode sparse-checkout, then materialize two folders
git clone --filter=blob:none --no-checkout https://example.com/org/monorepo.git
cd monorepo && git sparse-checkout set services/billing libs/shared
git checkout main
```

### Q22. During a single `git push` updating three branches at once, how do `pre-receive` and `update` differ in execution?

**Answer:** **`pre-receive`** executes **once** for the entire push and receives all three ref updates over `stdin` (all-or-nothing rejection), whereas **`update`** executes **three separate times**—once per branch with `<refname> <old-oid> <new-oid>` as CLI arguments—allowing granular per-branch rejection.

- **Detailed Explanation:** If `pre-receive` fails on branch #3, branches #1 and #2 are also rolled back, making it essential when cross-branch atomicity (`git push --atomic`) or global repository checks (like secret scanning across all incoming objects) are required. Conversely, `update` is ideal for branch-specific ACLs (for instance, blocking direct pushes to `refs/heads/main` while still letting feature branches in the same push succeed).
- **Interviewer Expectation:** Contrasting invocation count (`1` vs `N`), input delivery (`stdin` stream vs `$1 $2 $3` positional args), and failure blast radius.
- **Common Mistake:** Reading `$1 $2 $3` arguments inside `pre-receive` instead of looping over `stdin`, causing the hook to inspect nothing.

```bash
# Server-side 'update' hook signature ($1=ref, $2=oldsha, $3=newsha)
refname="$1"; oldrev="$2"; newrev="$3"
[ "$refname" = "refs/heads/main" ] && { echo "Direct push to main blocked"; exit 1; }
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. A teammate pushed a parent repository update, and now everyone's `git submodule update` fails with `Fetched in submodule path, but it did not contain <sha>`. What happened?

**Answer:** The teammate committed and pushed a new submodule gitlink SHA in the **parent repository**, but forgot to push the actual commit inside the **submodule repository** first, leaving the parent pointing to an unreachable commit that exists only on their laptop.

- **Detailed Explanation:** Because parent and submodule repositories have independent remotes, pushing the superproject transmits only the `160000` tree entry—never the submodule's objects. To recover, the teammate must push the submodule branch from their machine (`git -C libs/common push`), or if that machine is unavailable, revert the broken submodule bump in the parent repository. Setting `push.recurseSubmodules=check` (or `on-demand`) prevents this permanently.
- **Interviewer Expectation:** Immediately identifying an unpushed local submodule commit and citing `--recurse-submodules=check` or `on-demand` as the safeguard.
- **Common Mistake:** Deleting `.git/modules` locally to "fix cache corruption" when the target SHA literally does not exist on the remote submodule server.

```bash
# Block parent git push if any pinned submodule commit hasn't been pushed yet
git config push.recurseSubmodules check
# Or automatically push unpushed submodule commits alongside parent push
git push --recurse-submodules=on-demand
```

### Q24. Developers on a 15-GB repository complain that `git clone` takes 45 minutes and `git status` takes 15 seconds. How do you optimize their workflow purely using Git?

**Answer:** Replace full clones with **blobless partial clones (`--filter=blob:none`)** combined with **cone-mode `git sparse-checkout`**, enable the built-in filesystem monitor (**`core.fsmonitor=true`**) with **`feature.manyFiles=true`**, and turn on **`git maintenance start`**.

- **Detailed Explanation:** `--filter=blob:none` eliminates downloading decades of historical blobs during clone; `sparse-checkout` reduces working-tree tracked entries from hundreds of thousands to only active directories; `feature.manyFiles=true` enables index v4 path-prefix compression and untracked cache; and `core.fsmonitor=true` uses an OS file-watcher daemon so `git status` checks only recently modified paths instead of `stat()`-ing the entire workspace.
- **Interviewer Expectation:** Providing a cohesive, native Git optimization stack covering network clone (`--filter`), working tree (`sparse-checkout`), `stat()` overhead (`fsmonitor`/`manyFiles`), and object upkeep (`maintenance`).
- **Common Mistake:** Recommending `git clone --depth 1` for everyday engineering work, which cripples `git blame`, `git log`, and multi-base rebasing.

```bash
# Turn on Git's built-in optimizations for massive working trees
git config feature.manyFiles true
git config core.fsmonitor true
git maintenance start
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q25. How can a developer bypass a `pre-commit` hook, and when is doing so legitimate vs dangerous?

**Answer:** Passing **`-n` or `--no-verify`** to `git commit` or `git push` skips client-side hooks (`pre-commit`, `commit-msg`, `pre-push`). It is legitimate for saving temporary work-in-progress (`WIP`) commits on a private feature branch, which is why critical security/branch rules must always live in server-side `pre-receive` hooks.

- **Detailed Explanation:** Client-side hooks exist for fast developer feedback—catching syntax errors or bad commit messages in milliseconds rather than minutes later. Treating client hooks as convenience guardrails and server hooks as authoritative security gates avoids blocking urgent WIP saves while still protecting shared branches.
- **Interviewer Expectation:** Naming `--no-verify` (`-n`) and articulating the separation between developer convenience (client) and policy enforcement (server).
- **Common Mistake:** Believing `.githooks` configured via `core.hooksPath` cannot be skipped with `--no-verify`—it is still a client-side hook and can always be bypassed locally.

```bash
# Save a quick WIP checkpoint on a private branch without triggering pre-commit checks
git commit --no-verify -m "wip: checkpoint before switching tasks"
```

### Q26. If a submodule's remote URL changes inside `.gitmodules`, why does `git submodule update` still hit the old URL, and how do you fix it?

**Answer:** `git submodule init` copies URLs from `.gitmodules` into your local **`.git/config`** (and `.git/modules/<name>/config`) only once; subsequent edits to `.gitmodules` are ignored until you run **[`git submodule sync --recursive`](https://git-scm.com/docs/git-submodule#Documentation/git-submodule.txt-sync--recursive--ltpathgt82308203)**.

- **Detailed Explanation:** Git separates `.gitmodules` (shared defaults) from `.git/config` so developers can intentionally override a submodule URL locally (for example, pointing to a personal fork or local mirror). Running `git submodule sync --recursive` explicitly overwrites cached `.git/config` submodule URLs with the updated values in `.gitmodules`.
- **Interviewer Expectation:** Explaining the `.gitmodules` vs `.git/config` split and naming `git submodule sync`.
- **Common Mistake:** Manually editing `.git/config` while forgetting nested `.git/modules/<name>/config`, instead of running `git submodule sync --recursive`.

```bash
# Propagate updated .gitmodules URLs into local .git/config and fetch
git submodule sync --recursive
git submodule update --init --recursive
```

### Q27. If 2 GB of `.mp4` files are already committed in Git history, does running `git lfs track "*.mp4"` shrink the repository?

**Answer:** **No.** `git lfs track` only updates `.gitattributes` for *future* commits; existing `.mp4` blobs remain permanently embedded inside historical commits until you rewrite history using **`git lfs migrate import`**.

- **Detailed Explanation:** Because Git commits are immutable snapshots, adding `.gitattributes` on `HEAD` converts `.mp4` files to LFS pointers going forward, but anyone running a full `git clone` still downloads the old 2-GB packfile containing past commits. Running `git lfs migrate import --include="*.mp4" --everything` rewrites historical commits into LFS pointers, changing commit SHAs and requiring a coordinated force-push.
- **Interviewer Expectation:** Clarifying prospective tracking (`git lfs track`) vs retroactive history rewriting (`git lfs migrate import`).
- **Common Mistake:** Running `git lfs track` + `git add .` expecting `.git/objects/pack` to shrink without rewriting prior history and expiring reflogs.

```bash
# Retroactively convert historical .mp4 blobs across all branches to LFS pointers
git lfs migrate import --include="*.mp4" --everything
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 12. Branching Workflows & Collaboration](./12_Branching_Workflows_and_Collaboration.md) | [➡️ Next: 14. Git Security & Best Practices](./14_Git_Security_Signing_and_Best_Practices.md)

</div>

</div>
