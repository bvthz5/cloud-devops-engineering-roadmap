<div align="center">

# 01. Git Fundamentals and Architecture — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [➡️ Next: 02. Configuration & Ignore Rules](./02_Git_Configuration_and_Ignore_Rules.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **VCS Evolution & Design Goals** | What is Git, Linus Torvalds's 2005 design goals, Local vs Centralized (SVN) vs Distributed VCS |
| **Storage Model & Integrity** | Full tree snapshots vs delta-based storage, content-addressable filesystem, SHA-1 & SHA-256 hashing |
| **Three States & Three Trees** | Modified, Staged, and Committed states; Working Directory, Staging Area (`.git/index`), and `.git` Repository |
| **Internal Object Model** | `.git` directory layout, four Git objects (`blob`, `tree`, `commit`, `tag`), Porcelain vs Plumbing commands, packfiles |
| **Repository Initialization** | `git init` vs `git clone`, standard working repositories vs bare repositories (`git init --bare`) |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is Git?
**[Git](https://git-scm.com/docs/git)** is a free, open-source **Distributed Version Control System (DVCS)** designed to track source code history with high speed, cryptographic data integrity, and lightweight non-linear branching.

### Q2. Who created Git, and why was it developed?
Git was created by **Linus Torvalds** in April 2005 to manage Linux kernel development after the proprietary DVCS BitKeeper revoked its free license for kernel contributors.

### Q3. What are the three states of a tracked file in Git?
Every tracked file in **[Git](https://git-scm.com/book/en/v2/Getting-Started-What-is-Git%3F)** exists in one of three states: **Modified** (changed on disk but not yet staged), **Staged** (marked in the index for the next commit), or **Committed** (safely stored in the local `.git` object database).

### Q4. What are the "Three Trees" in a local Git repository?
The three trees are the **Working Directory** (checked-out files on disk), the **Staging Area / Index** (`.git/index` preparing the next snapshot), and the **`HEAD` / `.git` Repository** (permanent history of committed snapshots).

### Q5. How does Git guarantee cryptographic integrity of project history?
Git checksums every file and commit before storing it using **[SHA-1](https://git-scm.com/docs/git-hash-object)** (40-character hexadecimal hash) or **SHA-256**, making it impossible to alter any historical file content or metadata without changing its hash ID.

### Q6. What is the difference between `git init` and `git clone`?
**[`git init`](https://git-scm.com/docs/git-init)** creates a brand-new, empty `.git` repository in an existing or new local folder, whereas **[`git clone`](https://git-scm.com/docs/git-clone)** copies an entire existing repository—including all objects, branches, and history—from a remote or local URL.

### Q7. What is a bare Git repository?
A **[bare repository](https://git-scm.com/docs/git-init#Documentation/git-init.txt---bare)** (`git init --bare`) contains only the version-control database files normally hidden inside `.git/` and has **no Working Directory** or checked-out source files, making it ideal as a central collaboration remote.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. What were Linus Torvalds's primary design goals when architecting Git?

**Answer:** Git was engineered around five core goals: **blazing local speed**, **simple internal design**, strong support for **non-linear development** (thousands of parallel branches), **fully distributed architecture**, and **cryptographic integrity** at scale.

- **Detailed Explanation:** Earlier systems slowed down dramatically on large codebases like the Linux kernel and lacked tamper resistance. By storing objects locally in compressed C-implemented data structures under [`.git/`](https://git-scm.com/docs/gitrepository-layout), Git executes branching, diffing, and logging in milliseconds without network round-trips.
- **Interviewer Expectation:** Highlighting speed, offline distributed operation, cheap branching, and cryptographic tamper-proofing.
- **Common Mistake:** Describing Git simply as a backup tool rather than a distributed content-addressable version control architecture.

```bash
# Check installed Git version and repository layout path
git --version
git rev-parse --git-dir
```

### Q9. How does a Distributed VCS (Git) differ from Local VCS and Centralized VCS (Subversion/SVN)?

**Answer:** A **Local VCS** stores file patches on one machine only; a **Centralized VCS (CVCS)** like SVN keeps history on a single central server; a **Distributed VCS (DVCS)** like **[Git](https://git-scm.com/docs/git)** gives every developer a complete local clone of the entire repository history.

- **Detailed Explanation:** In SVN, if the central server goes offline, nobody can commit or inspect historical diffs, and server disk failure risks permanent history loss. In Git, commits, branch creation, history searches, and merges occur locally offline, and every developer's clone serves as a full cryptographic backup of the repository database.
- **Interviewer Expectation:** Contrasting single-point-of-failure server dependency in CVCS against full local history replication in DVCS.
- **Common Mistake:** Thinking Git still requires an active internet connection to create commits or branches.

```bash
# Inspect full commit history locally with zero network access
git log --oneline -n 5
```

### Q10. Explain Git's Three States and Three Trees and how data flows between them.

**Answer:** Files move from the **Working Directory** (*Modified* state) into the **Staging Area / Index** (*Staged* state) via [`git add`](https://git-scm.com/docs/git-add), and from the Staging Area into the **`.git` Repository** (*Committed* state) via [`git commit`](https://git-scm.com/docs/git-commit).

- **Detailed Explanation:** When you checkout a branch, Git populates your Working Directory from the snapshot pointed to by `HEAD` in `.git/objects`. Editing files marks them *Modified* relative to `.git/index`; staging writes new `blob` objects and updates `.git/index`; committing writes permanent `tree` and `commit` objects into `.git/objects`.
- **Interviewer Expectation:** Accurately mapping the three states (*Modified*, *Staged*, *Committed*) to their exact storage trees.
- **Common Mistake:** Assuming `git add` only registers a filename pointer without storing the file's content blob in `.git/objects`.

```bash
# Move changes across Working Directory -> Index -> Repository
git status -s
git add app.py && git commit -m "Add core entry module"
```

### Q11. What happens internally when you run `git init` versus `git clone`?

**Answer:** **[`git init`](https://git-scm.com/docs/git-init)** initializes a fresh `.git/` skeleton (`HEAD`, `config`, `objects/`, `refs/`) with zero commits. **[`git clone`](https://git-scm.com/docs/git-clone)** initializes a new directory, configures remote `origin`, downloads all compressed packfiles/refs, and checks out the remote's default branch.

- **Detailed Explanation:** Running `git init` inside an existing project folder is completely safe and non-destructive; files remain untracked until staged. Running `git clone <url>` automates `mkdir`, `git init`, `git remote add origin <url>`, `git fetch origin`, and `git switch <default-branch>` in one step.
- **Interviewer Expectation:** Explaining that `git clone` automatically wires up `origin` and remote-tracking branches (`refs/remotes/origin/*`), whereas `git init` starts disconnected.
- **Common Mistake:** Running `git init` first and then running `git clone` inside it, creating an unintended nested repository.

```bash
# Initialize a new local repo vs cloning an existing remote repo
git init my-service
git clone https://example.com/org/my-service.git
```

### Q12. What is inside the `.git` directory, and what happens if you delete it?

**Answer:** The **[`.git` directory](https://git-scm.com/docs/gitrepository-layout)** is the entire Git database containing `HEAD` (active branch pointer), `config` (local settings), `index` (staging area), `objects/` (all blobs, trees, commits, tags), and `refs/` (branch and tag pointers).

- **Detailed Explanation:** Your Working Directory only holds the single currently checked-out snapshot of files. Deleting `.git/` leaves your current working files untouched on disk, but permanently destroys all local commit history, branches, stashes, tags, and remote configurations, turning the directory back into an ordinary unversioned folder.
- **Interviewer Expectation:** Knowing the core subdirectories of `.git/` and recognizing that all Git metadata resides solely in that root `.git/` folder (unlike legacy CVS/SVN subfolders).
- **Common Mistake:** Believing Git scatters hidden `.git` folders inside every subdirectory of a repository.

```bash
# Inspect top-level structure of the .git repository directory
ls -la .git
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. How does Git's snapshot model differ from delta-based (diff-based) version control systems?

**Answer:** Traditional VCS tools (CVS, SVN, Perforce) store an initial base file and record **line-by-line deltas** per file over time. **[Git](https://git-scm.com/book/en/v2/Getting-Started-What-is-Git%3F#_snapshots_not_differences)** treats data as a stream of **full project snapshots** every time you commit.

- **Detailed Explanation:** When you commit in Git, it captures a `tree` object representing the exact state of every tracked file at that moment. If a file has not changed since the previous commit, Git does **not** duplicate the file; the new `tree` simply points to the existing immutable `blob` SHA already in `.git/objects`.
- **Interviewer Expectation:** Explaining both full-tree snapshot semantics and unchanged-blob reference reuse.
- **Common Mistake:** Claiming Git stores commits as unified text diffs (`patch` files) and reconstructs files by replaying diffs from commit #1.

```bash
# Inspect the full snapshot tree pointed to by HEAD
git ls-tree -r HEAD
```

### Q14. What is the difference between a standard repository and a bare repository (`git init --bare`), and why are central remotes bare?

**Answer:** A standard repository has a Working Directory for editing files plus a hidden `.git/` subfolder. A **[bare repository](https://git-scm.com/docs/git-init#Documentation/git-init.txt---bare)** (`my-repo.git`) exposes the `.git/` database contents directly at the root with **no Working Directory** and **no `.git/index`**.

- **Detailed Explanation:** If developers pushed commits into a non-bare repository's currently checked-out branch, its Working Directory and Index would immediately fall out of sync with `HEAD`, causing silent file overwrites or inverted diffs. Making central shared repositories bare eliminates the Working Directory completely so `git push` safely updates branch refs.
- **Interviewer Expectation:** Understanding why pushing to a checked-out working tree causes state desynchronization and why collaboration servers always host bare repos.
- **Common Mistake:** Trying to run `git status` or `git add` inside a bare repository, which fails with `fatal: this operation must be run in a work tree`.

```bash
# Create a shared bare repository and verify its bare status
git init --bare /srv/git/project.git
git -C /srv/git/project.git rev-parse --is-bare-repository
```

### Q15. What are the four fundamental object types stored in `.git/objects`?

**Answer:** Git's content-addressable object store relies on four immutable object types: **`blob`** (raw file contents), **`tree`** (directory listings mapping filenames and modes to blobs/subtrees), **`commit`** (snapshot metadata), and **`tag`** (annotated release pointer).

- **Detailed Explanation:** Crucially, a `blob` stores **only** raw file bytes—never the filename. A `tree` binds filenames and executable bits (`100644`/`100755`) to `blob` and nested `tree` SHAs. A `commit` references one root `tree` SHA, zero or more parent `commit` SHAs, author/committer timestamps, and the commit message, inspectable via [`git cat-file`](https://git-scm.com/docs/git-cat-file).
- **Interviewer Expectation:** Clearly separating `blob` (content only) from `tree` (names, hierarchy, permissions) and `commit` (graph lineage and author info).
- **Common Mistake:** Thinking two identical files with different names (`a.txt` and `copy.txt`) produce two different `blob` objects—they share the exact same `blob` SHA.

```bash
# Inspect object type and raw contents of HEAD using plumbing commands
git cat-file -t HEAD
git cat-file -p HEAD
```

### Q16. What is the difference between Git "Porcelain" and "Plumbing" commands?

**Answer:** **Porcelain commands** (`git status`, `git add`, `git commit`, `git switch`) are user-friendly high-level CLI workflows designed for daily human use. **Plumbing commands** ([`git cat-file`](https://git-scm.com/docs/git-cat-file), [`git hash-object`](https://git-scm.com/docs/git-hash-object), [`git rev-parse`](https://git-scm.com/docs/git-rev-parse), `git update-ref`) are low-level building blocks that manipulate Git's internal database directly.

- **Detailed Explanation:** Git was originally built as a toolkit of low-level filesystem primitives with stable, machine-parseable output formats. Scripts, Git hooks, and developer tools rely on plumbing commands because porcelain output formatting can evolve across Git releases for human readability.
- **Interviewer Expectation:** Naming concrete examples of both categories and explaining why automation scripts prefer plumbing commands.
- **Common Mistake:** Parsing human-oriented `git status` or `git branch` output in shell scripts instead of `git status --porcelain` or `git for-each-ref`.

```bash
# Hash raw content directly and parse symbolic references via plumbing
printf "hello git\n" | git hash-object --stdin
git rev-parse HEAD
```

### Q17. Why does Git track only `100644` and `100755` file modes instead of full Linux `chmod` permissions?

**Answer:** Git is a cross-platform source-code tracker, not an OS backup utility, so it records only whether a regular file is **non-executable (`100644`)** or **executable (`100755`)**, alongside symlinks (`120000`) and gitlinks/submodules (`160000`).

- **Detailed Explanation:** Group/world read-write bits (`0600`, `0664`, `0777`) vary across user `umask` settings on Linux, macOS, and Windows NTFS, which does not natively use POSIX mode bits. On Windows, toggling executable permissions in Git requires [`git update-index --chmod=+x`](https://git-scm.com/docs/git-update-index) rather than OS `chmod`.
- **Interviewer Expectation:** Knowing that Git tracks only the executable bit on regular files and how to set `+x` cleanly from Windows.
- **Common Mistake:** Expecting Git to preserve restrictive `chmod 0600` permissions on sensitive files across clones.

```bash
# Mark a shell script executable in Git's index (works on Windows & Unix)
git update-index --chmod=+x scripts/build.sh
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. How does Git calculate an object's SHA-1 hash, and why does modifying an old commit change every subsequent commit SHA?

**Answer:** Git prepends an ASCII header `<type> <size>\0` to the raw payload bytes and computes the cryptographic digest over `header + content` via **[`git hash-object`](https://git-scm.com/docs/git-hash-object)**. Because every `commit` payload embeds its parent commit's SHA, commits form a **Merkle DAG** (Directed Acyclic Graph).

- **Detailed Explanation:** If a single character, timestamp, or author email changes in an older commit, its SHA changes; consequently, its child commit's `parent <sha>` field must change, cascading new hashes all the way to `HEAD`. This Merkle structure allows verifying an entire repository's historical authenticity simply by verifying the single tip commit hash.
- **Interviewer Expectation:** Explaining the `<type> <byte-length>\0<content>` framing and Merkle-tree parent-hash chaining.
- **Common Mistake:** Thinking Git's blob SHA-1 equals running standard `sha1sum <file>`—they differ because `sha1sum` omits the `blob <size>\0` header.

```bash
# Verify Git's exact blob hash formula using printf + sha1sum
printf "blob 6\0hello\n" | sha1sum
printf "hello\n" | git hash-object --stdin
```

### Q19. If Git stores full snapshots, how do packfiles keep `.git/objects` small on disk?

**Answer:** Initially, Git writes new objects as zlib-compressed **loose objects** under `.git/objects/xx/`. Periodically—or during [`git gc`](https://git-scm.com/docs/git-gc) and network pushes—Git bundles loose objects into **packfiles** (`.pack` and `.idx`) using aggressive binary delta compression.

- **Detailed Explanation:** Inside a packfile, Git logically preserves full snapshot semantics at the API layer while physically storing older versions of similar blobs as compact binary deltas against newer base objects! That reverses traditional VCS behavior: recent commits remain instant to read as full objects while historical versions compress tightly.
- **Interviewer Expectation:** Distinguishing Git's logical model (snapshots) from its physical packfile optimization (delta compression via `git gc`).
- **Common Mistake:** Thinking Git never uses delta compression anywhere under the hood.

```bash
# Inspect loose vs packed object counts and disk usage
git count-objects -vH
```

### Q20. What is stored inside `.git/index` besides staged blob hashes, and how does it keep `git status` fast?

**Answer:** The binary **`.git/index`** file stores sorted file paths, mode bits, staged `blob` SHAs, merge-conflict stage numbers (`0`–`3`), and cached filesystem **`stat()` metadata** (`mtime`, `ctime`, file size, inode).

- **Detailed Explanation:** Hashing tens of thousands of files on every [`git status`](https://git-scm.com/docs/git-status) call would be slow. Instead, Git compares each working file's `lstat()` metadata against the cached values in `.git/index`; only when timestamps or file sizes differ does Git actually read and re-hash the file contents.
- **Interviewer Expectation:** Mentioning the `stat` cache mechanism inside `.git/index` and conflict stage slots (`0` normal, `1` base, `2` ours, `3` theirs).
- **Common Mistake:** Viewing `.git/index` as a human-readable text list of staged files rather than a performance-critical binary cache.

```bash
# Dump the full index table including mode, blob SHA, stage number, and path
git ls-files --stage
```

### Q21. Why is Git supporting SHA-256 (`--object-format=sha256`), and how does it affect repositories?

**Answer:** Researchers demonstrated practical collision attacks (SHAttered, 2017) against raw SHA-1. Although Git uses hardened collision-detecting **SHA-1DC** by default to block attacks, **[`--object-format=sha256`](https://git-scm.com/docs/git-init#Documentation/git-init.txt---object-formatltformatgt)** provides modern 256-bit cryptographic strength (64-character hex IDs).

- **Detailed Explanation:** Every internal object reference (`blob`, `tree`, `commit`, `tag`) in a SHA-256 repository uses 64 hex characters instead of 40. Currently, SHA-1 and SHA-256 repositories use distinct object formats unless interoperability translation layers are enabled, so existing SHA-1 ecosystems remain protected in the meantime via SHA-1DC collision detection.
- **Interviewer Expectation:** Knowing about SHA-1 collision risks, Git's built-in SHA-1DC mitigation, and `--object-format=sha256`.
- **Common Mistake:** Assuming standard SHA-1 repositories are completely defenseless today (Git actively aborts upon detecting SHA-1 collision patterns).

```bash
# Initialize a new repository using SHA-256 object hashing
git init --object-format=sha256 secure-repo
git -C secure-repo rev-parse --show-object-format
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. A teammate pushes to a shared repository on an internal server and gets `remote: error: refusing to update checked out branch: refs/heads/main`. Why did this happen and what is the proper fix?

**Answer:** The remote repository was initialized as a **standard non-bare repository** with `main` actively checked out. By default ([`receive.denyCurrentBranch`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-receivedenyCurrentBranch)), Git blocks pushes to an active checked-out branch because its Working Directory and Index would become inconsistent with the updated `HEAD`.

- **Detailed Explanation:** If Git allowed updating `refs/heads/main` silently while old files remained on disk on the server, running `git status` on the server would falsely show the newly pushed changes as reverted local edits! The clean architectural fix is converting or replacing the central remote with a **bare repository** (`git clone --bare`).
- **Interviewer Expectation:** Diagnosing non-bare remote misconfiguration and converting the central hub to a bare repository rather than disabling safety checks blindly.
- **Common Mistake:** Setting `receive.denyCurrentBranch=ignore` on the server, which corrupts working-tree expectations for anyone inspecting the server directory.

```bash
# Convert a standard repository into a proper bare central repository
git clone --bare /srv/repos/app /srv/git/app.git
```

### Q23. An engineer copies a project folder via `cp -r app/* app-copy/` and discovers `git status` fails with `not a git repository` inside `app-copy/`. Why did that happen, and how do you copy a repository safely?

**Answer:** Standard shell wildcards (`*`) in Unix shells ignore hidden dotfiles by default, so `.git/` was skipped during `cp -r app/* app-copy/`, copying only the unversioned Working Directory snapshot.

- **Detailed Explanation:** Because **100% of Git's history, branches, config, and index live inside `.git/`**, omitting `.git/` strips all version control state. To duplicate a local repository cleanly—without copying untracked build artifacts or mid-operation lock files—use [`git clone`](https://git-scm.com/docs/git-clone) pointing to the local directory path, or copy the directory itself (`cp -a app/ app-copy/`).
- **Interviewer Expectation:** Explaining shell wildcard dotfile exclusion (`*` skips `.git`) and preferring local `git clone` over raw filesystem copies.
- **Common Mistake:** Manually copying only selected subfolders of `.git/` and breaking internal ref/object consistency.

```bash
# Safely clone a local repository onto another local directory
git clone /path/to/app /path/to/app-copy
```

### Q24. After an unexpected workstation power outage during a commit, Git reports a corrupt loose object error. How do you audit the repository database?

**Answer:** Run **[`git fsck --full`](https://git-scm.com/docs/git-fsck)** to verify the cryptographic connectivity and SHA checksums of every loose and packed `blob`, `tree`, `commit`, and `tag` object in `.git/objects`.

- **Detailed Explanation:** Power loss before filesystem write buffers flush can leave a zero-byte or truncated loose object file under `.git/objects/xx/yyyy...` while updating `.git/index`. `git fsck --full` distinguishes harmless *dangling* objects (unreachable commits/blobs left behind by amends or resets) from genuine *corrupt* or *missing* objects, which can then be fetched back from a healthy clone.
- **Interviewer Expectation:** Using `git fsck --full` and clearly differentiating *corrupt/missing* objects (errors) from normal *dangling* objects (informational).
- **Common Mistake:** Panicking when `git fsck` prints `dangling blob` or `dangling commit`—those are normal unreferenced objects awaiting `git gc`, not corruption.

```bash
# Audit cryptographic integrity and object graph connectivity
git fsck --full
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q25. What is the difference between Git and platforms like GitHub, GitLab, or Bitbucket?

**Answer:** **[Git](https://git-scm.com/docs/git)** is the open-source command-line Distributed Version Control System installed locally on your machine. **GitHub, GitLab, and Bitbucket** are hosting platforms built *on top of* bare Git repositories that add web UIs, Pull/Merge Requests, access controls, and issue tracking.

- **Detailed Explanation:** Git operates independently of any vendor; you can host bare Git repositories on any SSH server, local filesystem, or switch hosting platforms at any time simply by changing remote URLs (`git remote set-url`) without losing a single commit hash or branch.
- **Interviewer Expectation:** Distinguishing the core Git protocol/VCS engine from value-added web collaboration platforms (Pull Requests are platform features, not native Git objects).
- **Common Mistake:** Calling a Pull Request (PR) or Merge Request (MR) a built-in core Git object type.

```bash
# View configured remote hosting URLs (if any) on a local Git repo
git remote -v
```

### Q26. Which Git operations work completely offline versus requiring network access?

**Answer:** Almost every daily Git operation—`init`, `add`, `commit`, `status`, `diff`, `log`, `branch`, `switch`, `merge`, `rebase`, `stash`, `tag`, and `reset`—runs **100% locally offline** against `.git/`. Only remote synchronization commands (`clone`, `fetch`, `pull`, `push`, `ls-remote`) require network access.

- **Detailed Explanation:** Because `git clone` replicates the entire object database and remote-tracking refs (`refs/remotes/origin/*`) locally, you can even compare your branch against the last fetched state of `origin/main` (`git diff origin/main`) while completely disconnected from the network.
- **Interviewer Expectation:** Confirming that history inspection, branching, committing, and merging are purely local disk operations.
- **Common Mistake:** Believing `git diff origin/main` queries the remote server live over the network (it actually reads the locally cached `refs/remotes/origin/main` pointer updated during the last [`git fetch`](https://git-scm.com/docs/git-fetch)).

```bash
# Compare local HEAD against locally cached remote-tracking ref offline
git diff origin/main..HEAD
```

### Q27. Does Git track files, filenames, or content?

**Answer:** Git is fundamentally a **content-addressable filesystem**—it tracks **content**, not individual file lineages or empty folders. Filenames and directory paths exist only as entries inside [`tree`](https://git-scm.com/docs/git-ls-tree) objects pointing to content `blob` hashes.

- **Detailed Explanation:** If ten files in different directories contain the exact same bytes, Git stores **one** `blob` object in `.git/objects`, referenced by ten `tree` entries. Similarly, when you rename a file, Git simply records a new `tree` snapshot where the old filename disappears and the new filename points to the same `blob` SHA.
- **Interviewer Expectation:** Articulating content-addressable storage (`blob` deduplication by content SHA) and how `tree` objects map paths to blobs.
- **Common Mistake:** Assuming each file in a repository has a permanent internal "file ID" tracked across commits.

```bash
# Show blob hashes alongside filenames in the current tree
git ls-files --stage
```

---

<div align="center">

[🏠 Master Index](./README.md) | [➡️ Next: 02. Configuration & Ignore Rules](./02_Git_Configuration_and_Ignore_Rules.md)

</div>

</div>
