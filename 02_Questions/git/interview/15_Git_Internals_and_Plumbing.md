<div align="center">

# 15. Git Internals and Plumbing — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 14. Git Security & Best Practices](./14_Git_Security_Signing_and_Best_Practices.md) | [➡️ Next: 16. Scenario-Based Questions](./16_Scenario_Based_Interview_Questions.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Overview

| Category | Subtopics & Core Concepts Covered | Questions |
|:---|:---|:---|
| **`.git/` Directory Anatomy** | `HEAD`, `config`, `description`, `index`, `objects/`, `refs/heads/`, `refs/tags/`, `refs/remotes/`, `packed-refs`, `logs/` | Q5, Q6, Q8, Q9, Q12, Q13, Q25 |
| **Content-Addressable Object Model** | `<type> <size>\0<content>`, zlib compression, `.git/objects/<2>/<38>` fan-out, Merkle DAG integrity | Q1, Q14, Q20, Q23, Q26 |
| **The 4 Git Object Types** | `blob` (nameless raw content), `tree` (modes + filenames + SHAs), `commit` (root tree + parents + metadata), `tag` (annotated vs lightweight) | Q2, Q3, Q10, Q27 |
| **Porcelain vs Plumbing & Refspecs** | `hash-object`, `cat-file`, `ls-tree`, `ls-files --stage`, `write-tree`, `commit-tree`, `update-ref`, `symbolic-ref`, `rev-parse`, refspecs | Q4, Q11, Q15, Q16, Q17, Q22, Q28 |
| **Packfiles & Garbage Collection** | Loose objects vs `.pack`/`.idx` delta compression, reverse delta chains, `git gc`, `git fsck`, `git prune`, `gc.reflogExpire` | Q7, Q18, Q19, Q21, Q24 |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. Why is Git called a content-addressable filesystem?
**Answer:** At its core, **[Git](https://git-scm.com/book/en/v2/Git-Internals-Plumbing-and-Porcelain)** is a key-value data store where inserting any arbitrary piece of content returns a deterministic cryptographic hash (SHA-1 or SHA-256) derived strictly from that content, which serves as the exact key to retrieve it later.

### Q2. What are the four fundamental object types inside `.git/objects/`?
**Answer:** Every piece of versioned data in Git is stored as one of four immutable object types: **`blob`** (raw file contents), **`tree`** (directory listings), **`commit`** (snapshot metadata and parent links), and **`tag`** (annotated tag metadata).

### Q3. Does a Git `blob` object store a file's filename or permissions?
**Answer:** **No.** A **`blob`** contains strictly the raw byte contents of a file—nothing else. Filenames and POSIX file modes (`100644` normal file, `100755` executable, `120000` symlink) are stored exclusively inside parent **`tree`** objects.

### Q4. What is the difference between Porcelain and Plumbing commands in Git?
**Answer:** **Porcelain** commands (like `git status`, `git add`, `git commit`, `git pull`) provide user-friendly, high-level workflows, whereas **Plumbing** commands (like **[`git cat-file`](https://git-scm.com/docs/git-cat-file)**, `git hash-object`, `git write-tree`, `git update-ref`) expose low-level access to Git's internal object store and index for scripting.

### Q5. What is stored inside `.git/HEAD`?
**Answer:** **`.git/HEAD`** is a plain-text file indicating your currently checked-out state: normally it contains a symbolic reference (`ref: refs/heads/main`), or in a **Detached `HEAD`** state it contains a raw 40-character commit SHA directly.

### Q6. What is the `.git/index` file?
**Answer:** **`.git/index`** is a single binary file representing Git's **staging area** (cache). It stores a sorted list of tracked file paths, file modes, OS `stat()` timestamps (for fast dirty-file detection), and the `blob` SHA staged for the next commit.

### Q7. Does Git store diffs or full snapshots?
**Answer:** Conceptually and logically, Git always stores **complete snapshots** (each commit points to a root `tree` referencing the exact `blob` of every file). On disk, Git later optimizes storage inside **packfiles** using **delta compression** between similar blobs.

### Q8. What is `.git/packed-refs`?
**Answer:** Created during **`git gc`** or **[`git pack-refs`](https://git-scm.com/docs/git-pack-refs)**, `.git/packed-refs` consolidates thousands of individual loose branch and tag files from `.git/refs/` into one sorted flat file for dramatically faster ref lookups and reduced inode usage.

---

## 🟢 Part 2: Basic Interview Questions

### Q9. Walk through the complete anatomy of the `.git/` directory and what each item does.

**Answer:** Executing **[`git init`](https://git-scm.com/docs/git-init)** creates `.git/`, which contains the entire repository database: `HEAD` (active branch pointer), `config` (repo-local settings), `index` (binary staging area), `objects/` (all blobs, trees, commits, tags, and packfiles), `refs/` (branch/tag/remote pointers), `logs/` (local reflog history), `hooks/` (lifecycle scripts), and `description` (used only by GitWeb).

- **Detailed Explanation:** Your working tree outside `.git/` is merely a checked-out scratchpad extracted from `.git/objects/`. Deleting every working file leaves 100% of committed history intact inside `.git/`, whereas deleting `.git/` instantly turns the folder back into an ordinary unversioned directory.
- **Interviewer Expectation:** Accurately mapping `HEAD`, `index`, `objects/`, `refs/`, `config`, and `logs/` to their distinct roles.
- **Common Mistake:** Thinking `.git/index` is a folder containing copies of staged files—staged file contents actually live as `blob` objects inside `.git/objects/`, while `.git/index` only maps paths to those blob SHAs.

```bash
# Inspect top-level structure of .git and view the current HEAD pointer
ls -1 .git
cat .git/HEAD
```

### Q10. Explain the exact internal structure and relationship of Git's 4 object types (`blob`, `tree`, `commit`, `tag`).

**Answer:** A **`commit`** points to one root **`tree`** (plus zero or more parent commits, author/committer, and message); a **`tree`** maps filenames and file modes to **`blob`** SHAs (files) or nested **`tree`** SHAs (subdirectories); and an annotated **`tag`** wraps a commit SHA with tagger identity, date, message, and optional signature.

- **Detailed Explanation:** When you commit without changing an existing file `README.md`, the new `commit` creates a new root `tree`, which simply reuses the exact same unchanged `blob` SHA for `README.md` from the previous commit—achieving zero-duplication snapshots effortlessly.
- **Interviewer Expectation:** Drawing the directed graph accurately (`tag -> commit -> root tree -> subtrees/blobs`, plus `commit -> parent commit`).
- **Common Mistake:** Saying a `commit` stores diffs or points directly to `blob` objects without an intermediate root `tree` object.

```bash
# Trace from commit -> root tree -> file blob using git rev-parse / cat-file
git cat-file -p HEAD
git cat-file -p HEAD^{tree}
```

### Q11. How do `git cat-file` (`-t`, `-s`, `-p`) and `git ls-tree` inspect Git's internal objects?

**Answer:** **[`git cat-file`](https://git-scm.com/docs/git-cat-file)** decompresses any object SHA in `.git/objects/`: `-t` prints its object type (`blob`, `tree`, `commit`, `tag`), `-s` prints its uncompressed byte size, and `-p` pretty-prints its human-readable content. **[`git ls-tree`](https://git-scm.com/docs/git-ls-tree)** specifically formats `tree` entries cleanly.

- **Detailed Explanation:** Because loose objects and packfiles are zlib-compressed binary streams, opening `.git/objects/ab/cd123...` in a text editor shows unreadable gibberish. `git cat-file -p` transparently locates the object (whether loose or packed) and renders commit headers, directory tables, or raw file text cleanly.
- **Interviewer Expectation:** Knowing the three classic `git cat-file` flags (`-t`, `-s`, `-p`) by heart.
- **Common Mistake:** Passing `-t` and `-p` together (`git cat-file -tp <sha>`), which fails because the flags are mutually exclusive operations.

```bash
# Check object type, byte size, and decoded contents of HEAD
git cat-file -t HEAD
git cat-file -s HEAD
git ls-tree -r HEAD
```

### Q12. How does Git organize references under `.git/refs/`, and how does `git rev-parse` resolve them?

**Answer:** Under **`.git/refs/`**, local branches live in `refs/heads/<branch>`, tags live in `refs/tags/<tag>`, and remote-tracking branches live in `refs/remotes/<remote>/<branch>`, each storing a 40-character SHA. **[`git rev-parse`](https://git-scm.com/docs/git-rev-parse)** translates any human-friendly revision expression (`HEAD~2`, `main`, `v1.0^{commit}`) into its exact SHA.

- **Detailed Explanation:** When you run `git switch feature`, Git resolves `refs/heads/feature` to its commit SHA, populates the working tree and `.git/index`, and writes `ref: refs/heads/feature` into `.git/HEAD`. Scripts use `git rev-parse --verify` to validate and expand symbolic revisions reliably.
- **Interviewer Expectation:** Knowing the three core `refs/` namespaces (`heads`, `tags`, `remotes`) and `git rev-parse` for revision resolution.
- **Common Mistake:** Confusing local branches (`refs/heads/main`) with read-only cached remote-tracking refs (`refs/remotes/origin/main`).

```bash
# Resolve symbolic revision expressions to raw 40-character object SHAs
git rev-parse HEAD
git rev-parse refs/remotes/origin/main
```

### Q13. Where does `git reflog` store its data internally, and why are reflogs never pushed or cloned?

**Answer:** Reflog entries are plain-text append-only audit lines stored locally inside **`.git/logs/HEAD`** and **`.git/logs/refs/heads/<branch>`**, recording every old SHA, new SHA, user, timestamp, and action (`commit`, `reset`, `checkout`, `rebase`). They are strictly local workspace history and are never transferred over the network.

- **Detailed Explanation:** Every line in `.git/logs/HEAD` records a local pointer transition (`<old-sha> <new-sha> Name <email> <timestamp> <tz>\t<message>`). Because `.git/logs/` tracks *your* personal terminal movements (such as switching branches or amending typos), remotes (especially bare repositories, which have `core.logAllRefUpdates=false` by default) do not expose or sync client reflogs.
- **Interviewer Expectation:** Knowing `.git/logs/` storage format and explaining why `git clone` starts with a completely fresh reflog.
- **Common Mistake:** Expecting `git reflog` on a freshly cloned laptop to recover a commit someone accidentally force-pushed over on another machine.

```bash
# Read the last 3 raw reflog transitions directly from .git/logs/HEAD
tail -n 3 .git/logs/HEAD
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q14. How does Git compute an object's SHA-1 hash and choose its `.git/objects/` file path?

**Answer:** Git constructs an uncompressed header **`"<type> <byte-size>\0"`**, concatenates the raw content bytes, computes the **40-hex-character SHA-1** over that entire buffer, compresses the buffer with **zlib (DEFLATE)**, and writes it to `.git/objects/<first-2-chars>/<remaining-38-chars>`.

- **Detailed Explanation:** For example, hashing `"hello\n"` (6 bytes) as a blob hashes the exact 14-byte string `"blob 6\0hello\n"`, yielding `ce013625030ba8dba906f756967f9e9ca394464a`, stored at `.git/objects/ce/013625030ba8dba906f756967f9e9ca394464a`. Prepending the object type and length before the null byte (`\0`) protects against cross-type hash collisions.
- **Interviewer Expectation:** Mentioning the `<type> <size>\0<content>` header formula, zlib compression, and the `2/38` directory split.
- **Common Mistake:** Thinking `sha1sum myfile.txt` produces the same hash as `git hash-object myfile.txt`—`sha1sum` omits the `"blob <size>\0"` prefix!

```bash
# Verify Git's exact hash formula manually vs git hash-object
printf "hello\n" | git hash-object --stdin
printf "blob 6\0hello\n" | sha1sum
```

### Q15. How could you create a valid Git commit from scratch using only low-level Plumbing commands?

**Answer:** Write file bytes into `.git/objects/` with **[`git hash-object -w`](https://git-scm.com/docs/git-hash-object)**, register the blob in the index with **`git update-index --add --cacheinfo`**, snapshot the index into a `tree` via **[`git write-tree`](https://git-scm.com/docs/git-write-tree)**, wrap the tree in a `commit` via **[`git commit-tree`](https://git-scm.com/docs/git-commit-tree)**, and advance the branch pointer with **[`git update-ref`](https://git-scm.com/docs/git-update-ref)**.

- **Detailed Explanation:** This five-step sequence is literally what Porcelain commands `git add` (`hash-object` + `update-index`) and `git commit` (`write-tree` + `commit-tree` + `update-ref`) orchestrate under the hood! Understanding this pipeline demystifies how staging, committing, and branch pointers stay cleanly decoupled.
- **Interviewer Expectation:** Demonstrating the exact progression: `blob` (`hash-object`) $\rightarrow$ `index` (`update-index`) $\rightarrow$ `tree` (`write-tree`) $\rightarrow$ `commit` (`commit-tree`) $\rightarrow$ `ref` (`update-ref`).
- **Common Mistake:** Thinking `git commit-tree` automatically moves `HEAD` or the current branch—without `git update-ref`, the new commit remains dangling.

```bash
# Build a commit purely via Git plumbing commands
BLOB=$(printf "v1\n" | git hash-object -w --stdin)
git update-index --add --cacheinfo 100644 "$BLOB" app.txt
TREE=$(git write-tree)
COMMIT=$(git commit-tree "$TREE" -m "init via plumbing") && git update-ref refs/heads/main "$COMMIT"
```

### Q16. What is the difference between `git symbolic-ref` and `git update-ref`?

**Answer:** **[`git symbolic-ref`](https://git-scm.com/docs/git-symbolic-ref)** reads or writes **indirect pointer references** that point to *another ref name* (almost always `HEAD` pointing to `refs/heads/<branch>`), whereas **[`git update-ref`](https://git-scm.com/docs/git-update-ref)** safely updates a branch or tag ref to point directly to a **40-character object SHA** with lockfile atomicity and reflog recording.

- **Detailed Explanation:** Editing `.git/refs/heads/main` manually via `echo <sha> > .git/refs/heads/main` is dangerous because it skips `.lock` concurrency control, ignores `.git/packed-refs`, and fails to record a `.git/logs/` reflog entry. `git update-ref` handles atomic compare-and-swap locking (`<ref>.lock`) and updates reflogs cleanly.
- **Interviewer Expectation:** Contrasting ref-to-ref indirection (`symbolic-ref`) vs atomic ref-to-SHA updates (`update-ref`).
- **Common Mistake:** Echoing hashes directly into `.git/HEAD` or `.git/refs/heads/*` in automation scripts instead of using `symbolic-ref` and `update-ref`.

```bash
# Inspect what branch HEAD points to symbolically, and safely move a branch ref
git symbolic-ref HEAD
git update-ref refs/heads/feature "$COMMIT_SHA"
```

### Q17. Break down the anatomy of a Git Refspec (`+refs/heads/*:refs/remotes/origin/*`).

**Answer:** Configured under `remote.<name>.fetch`, a **[Refspec](https://git-scm.com/book/en/v2/Git-Internals-The-Refspec)** has the format **`[+]?<source>:<destination>`**: `<source>` (`refs/heads/*`) names references on the remote server, `<destination>` (`refs/remotes/origin/*`) maps where they are stored locally, and the optional leading **`+`** allows non-fast-forward updates if the remote branch was force-pushed.

- **Detailed Explanation:** During `git fetch origin`, this single mapping rule downloads all remote branches (`refs/heads/main`, `refs/heads/dev`) into isolated local remote-tracking namespaces (`refs/remotes/origin/main`, `refs/remotes/origin/dev`) without overwriting your local working branches in `refs/heads/*`. On `git push`, `<source>` is local and `<destination>` is remote.
- **Interviewer Expectation:** Explaining `<src>:<dst>` direction reversal between `fetch` and `push`, plus the role of the `+` non-fast-forward prefix.
- **Common Mistake:** Thinking `+` in the default fetch refspec force-overwrites your local `main` branch—it only allows updating your read-only `origin/main` remote-tracking ref when someone force-pushes upstream!

```bash
# View the default fetch refspec configured for origin
git config --get-all remote.origin.fetch
# Output: +refs/heads/*:refs/remotes/origin/*
```

### Q18. Compare Loose Objects vs Packfiles (`.pack` and `.idx`), and explain how snapshots coexist with delta compression.

**Answer:** Every new commit initially writes individual zlib-compressed **loose objects** under `.git/objects/<2>/<38>`. During `git gc` or `git push`, Git bundles loose objects into a binary **Packfile (`.pack`)** paired with a random-access offset **Index (`.idx`)**, compressing similar blobs as byte-level **deltas** against a base object while keeping the logical object model 100% snapshot-based.

- **Detailed Explanation:** Storing 50 versions of a 1-MB source file as loose objects takes ~50 MB (compressed). Inside `.git/objects/pack/*.pack`, Git stores one full version of that blob and encodes the other 49 versions as tiny binary copy/insert instructions (`deltas`), shrinking storage by 90%+ while `git cat-file -p` transparently reconstructs any full snapshot via `.idx` offsets in microseconds.
- **Interviewer Expectation:** Clearly separating Git's **logical data model** (snapshots) from its **physical storage optimization** (packfile delta compression + `.idx` lookup table).
- **Common Mistake:** Claiming Git commits store line diffs like SVN/CVS just because `.pack` files use binary delta compression internally.

```bash
# Count loose objects vs packed objects and inspect packfiles
git count-objects -vH
ls -lh .git/objects/pack/
```

### Q19. How do `git gc`, `git fsck`, and `git prune` handle unreachable/dangling objects, and how does `gc.reflogExpire` protect you?

**Answer:** An object becomes **unreachable/dangling** when no branch, tag, stash, index, or reflog references it (for example, after `git reset --hard` or `git commit --amend`). **[`git fsck`](https://git-scm.com/docs/git-fsck)** audits graph integrity and lists dangling objects, **[`git gc`](https://git-scm.com/docs/git-gc)** packs reachable objects and expires old logs, and **[`git prune`](https://git-scm.com/docs/git-prune)** deletes unreferenced loose objects older than the grace window (`2 weeks` default).

- **Detailed Explanation:** Even after `git reset --hard`, orphaned commits remain *reachable* through `.git/logs/HEAD` until `gc.reflogExpireUnreachable` (default **30 days**) elapses, and even truly unreferenced loose blobs get a `gc.pruneExpire` (`2.weeks.ago`) grace window so concurrent Git processes don't race with deletion.
- **Interviewer Expectation:** Distinguishing **unreachable via branches** (still protected by reflog for 30 days) from **truly unreferenced** (pruned after 2 weeks or `prune=now`).
- **Common Mistake:** Panicking that automatic `git gc` immediately deletes commits lost via `git reset --hard`—default 30-day reflog retention keeps them safe!

```bash
# Check object database integrity and list dangling commits/blobs
git fsck --full
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q20. If the exact same 2-MB image exists in five different folders across twenty commits, how many `blob` objects does Git store?

**Answer:** **Exactly one `blob` object.** Because a `blob` hash depends solely on `"blob <size>\0<raw-bytes>"`—excluding filenames, directory paths, and timestamps—identical file content anywhere in the repository or across history hashes to the exact same SHA and deduplicates automatically.

- **Detailed Explanation:** Each of the five directory `tree` objects simply contains an entry pointing its respective filename (`logo-header.png`, `backup/logo.png`, etc.) to that single shared 40-character `blob` SHA. Even copying or renaming a 100-MB file (`git mv`) creates zero new `blob` bytes—only a tiny updated `tree` object!
- **Interviewer Expectation:** Connecting content-addressable hashing (no filename in `blob`) directly to automatic repository-wide deduplication and cheap renames.
- **Common Mistake:** Thinking `git mv old.bin new.bin` duplicates file storage or records an explicit "rename metadata object" inside `.git/objects/` (Git computes rename detection dynamically at `diff`/`log` time!).

```bash
# Confirm identical files in two folders map to the exact same blob SHA
git ls-tree -r HEAD | grep -E "logo-a.png|logo-b.png"
```

### Q21. Inside a Git packfile, are older versions of a file stored as deltas against the newest version, or newer against older? Why?

**Answer:** Counterintuitively, Git stores **older versions as deltas against the newest (`HEAD`) version**! Because developers check out, diff, and build the **latest commits** 99% of the time, keeping the newest `blob` stored full-text (undeltafied) gives `git checkout main` instant $O(1)$ extraction without walking historical delta chains.

- **Detailed Explanation:** Traditional RCS/CVS systems stored version `1.1` whole and applied forward deltas to reach `HEAD`, making modern checkouts slower as history grew. Git's heuristic (`git pack-objects`) favors keeping recent `HEAD` objects as full base objects and reconstructing ancient historical versions by applying deltas backward only when someone explicitly queries old history.
- **Interviewer Expectation:** Explaining reverse delta direction (`newest = base`, `older = delta`) and the performance rationale (optimizing `HEAD` checkout speed).
- **Common Mistake:** Assuming Git builds packfiles chronologically from initial commit forward like older centralized VCS engines.

```bash
# Inspect packfile delta chain depths and base object relationships
git verify-pack -v .git/objects/pack/*.idx | head -n 10
```

### Q22. How does `.git/index` represent merge conflicts internally using stage numbers (`0`, `1`, `2`, `3`)?

**Answer:** Under normal conditions, every tracked file in `.git/index` has **stage `0`**. During a merge conflict, stage `0` disappears for that path and is replaced by up to three higher-stage entries visible via **[`git ls-files --stage`](https://git-scm.com/docs/git-ls-files)**: **stage `1`** (common ancestor / merge-base), **stage `2`** (`--ours` / current `HEAD`), and **stage `3`** (`--theirs` / incoming target).

- **Detailed Explanation:** Git blocks `git commit` whenever any non-zero stage entries (`1`, `2`, or `3`) exist in `.git/index`. Running `git add <resolved-file>` hashes your edited working file into a new `blob`, collapses stages `1`, `2`, and `3`, and writes a clean **stage `0`** entry—which is how Git knows a conflict is resolved!
- **Interviewer Expectation:** Naming stages `0` (clean), `1` (ancestor), `2` (`ours`), and `3` (`theirs`) and explaining what `git add` does to conflict stages.
- **Common Mistake:** Thinking Git detects unresolved conflicts by scanning source files for `<<<<<<<` text markers—Git actually checks `.git/index` for stages `1..3`!

```bash
# Inspect staging slots (0=normal, 1=base, 2=ours, 3=theirs) and read stage 2 blob
git ls-files --stage
git show :2:src/config.py
```

### Q23. Why does Git form a Merkle DAG, and why does amending an old commit rewrite every descendant commit SHA?

**Answer:** Git's commit graph is a **Merkle Directed Acyclic Graph (DAG)** where every parent node's hash cryptographically incorporates the hashes of its children (`commit` hashes its `tree` SHA and `parent` commit SHAs; `tree` hashes its `blob` and subtree SHAs). Changing 1 byte in an old file changes its `blob` SHA $\rightarrow$ `tree` SHA $\rightarrow$ `commit` SHA $\rightarrow$ every subsequent child commit's `parent` header!

- **Detailed Explanation:** This cascading cryptographic dependency guarantees **end-to-end tamper evidence**: if you verify the single 40-character SHA of a signed tag or `HEAD` commit, it is mathematically impossible for any historical file, directory mode, commit message, or ancestor commit anywhere in the graph to have been silently altered on disk or in transit.
- **Interviewer Expectation:** Defining the Merkle tree/DAG property and tracing the ripple effect (`blob -> tree -> commit -> child commits`).
- **Common Mistake:** Thinking `git rebase` or `filter-repo` can surgically edit one historical commit while leaving later commit SHAs unchanged.

```bash
# View raw commit headers showing exact 'tree' and 'parent' SHA dependencies
git cat-file -p HEAD
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q24. A developer wrote 300 lines in `migrate.py`, ran `git add migrate.py`, and then accidentally ran `git reset --hard` before ever committing! Can you recover the file?

**Answer:** **Yes!** Because **`git add` immediately wrote the file's contents into `.git/objects/` as a loose `blob`**, the file survives on disk as a **dangling blob** even though no commit or reflog ever pointed to it. Run `git fsck --lost-found` and inspect dangling blobs with `git cat-file -p` to restore `migrate.py`.

- **Detailed Explanation:** Had the developer *never* run `git add` before deleting/overwriting an untracked file, Git would have zero copy of it. Because `git add` invokes `hash-object -w`, `.git/objects/` holds the zlib-compressed blob for at least 2 weeks (`gc.pruneExpire`), and `git fsck --lost-found` extracts all dangling blobs straight into `.git/lost-found/other/` for easy `grep` recovery!
- **Interviewer Expectation:** Distinguishing staged-but-uncommitted recovery (`git fsck --lost-found` dangling blobs) vs committed recovery (`git reflog`).
- **Common Mistake:** Looking in `git reflog` for a file that was only staged (`git add`) and never committed—`reflog` only records `HEAD`/branch commit moves, not `index` updates!

```bash
# Locate dangling blobs from 'git add' and extract them into .git/lost-found/other/
git fsck --lost-found
grep -rn "def migrate" .git/lost-found/other/
```

### Q25. A script checks `[ -f .git/refs/heads/main ]` to verify if `main` exists, and suddenly fails right after `git gc` even though `git branch` still lists `main`! Why?

**Answer:** Running `git gc` packed loose ref files into **`.git/packed-refs`** and deleted the individual `.git/refs/heads/main` file on disk! Automation scripts must **never** check filesystem files inside `.git/refs/` directly—always use plumbing command **`git show-ref --verify`** or **`git rev-parse --verify`**.

- **Detailed Explanation:** Git checks `.git/refs/heads/<name>` first (in case the branch received a new commit after packing), and seamlessly falls back to binary-searching `.git/packed-refs` if the loose file isn't present. Plumbing commands understand both loose refs, packed-refs, and future `reftable` storage backends transparently.
- **Interviewer Expectation:** Immediately identifying `.git/packed-refs` consolidation after `git gc` and replacing fragile file checks with `git show-ref --verify`.
- **Common Mistake:** Assuming `.git/refs/heads/` always contains one physical file per local branch.

```bash
# Correct, backend-safe plumbing check for whether local branch 'main' exists
git show-ref --verify --quiet refs/heads/main && echo "Branch exists"
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Why does `.git/objects/` split loose object hashes into 256 two-hex-character subdirectories (`00` to `ff`)?

**Answer:** Splitting the 40-character SHA into `<2-chars>/<38-chars>` acts as a **256-bucket filesystem fan-out** so a single flat directory doesn't accumulate hundreds of thousands of loose object files, which severely degrades directory lookup speed or hits per-directory file limits on older filesystems.

- **Detailed Explanation:** Two hexadecimal characters (`00` through `ff`, i.e., $16^2 = 256$ folders) reduce the average number of files in any single subdirectory by a factor of 256 while keeping path calculation trivial and deterministic without extra index tables.
- **Interviewer Expectation:** Explaining filesystem directory-entry scaling ($O(N)$ directory scans / inode fan-out limits) solved by 256 hex buckets (`16^2`).
- **Common Mistake:** Thinking the two-character folder prefix represents an object type code rather than simply the first byte of the SHA hash.

```bash
# View the 2-char hex fan-out directories inside .git/objects/
ls .git/objects/
```

### Q27. At the `.git/` internals level, how does a lightweight tag differ from an annotated tag?

**Answer:** A **lightweight tag** (`git tag v1.0`) creates **zero objects** in `.git/objects/`—it is solely a ref file (`.git/refs/tags/v1.0`) containing a commit SHA. An **annotated tag** (`git tag -a v1.0 -m "..."`) creates a dedicated **`tag` object** in `.git/objects/` storing tagger name, email, date, message, optional signature, and a pointer to the commit SHA.

- **Detailed Explanation:** Running `git cat-file -t v1.0` outputs `commit` for a lightweight tag (because the ref resolves straight to the commit), whereas it outputs **`tag`** for an annotated tag. Annotated tags are recommended for official releases because they preserve immutable creator attribution and support cryptographic signatures.
- **Interviewer Expectation:** Contrasting `ref -> commit` (lightweight, 0 new objects) vs `ref -> tag object -> commit` (annotated, full metadata object).
- **Common Mistake:** Thinking lightweight tags record *who* created the tag or *when* the tag was created—they inherit only the underlying commit's metadata!

```bash
# Compare internal object types of lightweight vs annotated tags
git tag v1.0-light && git cat-file -t v1.0-light       # outputs: commit
git tag -a v1.0-rel -m "Release" && git cat-file -t v1.0-rel # outputs: tag
```

### Q28. Why does `git push origin :feature/old` delete a remote branch, and how does it relate to refspecs?

**Answer:** Because push refspecs follow **`<local-source>:<remote-destination>`**, leaving `<local-source>` **empty** (`:feature/old`, expanded to `:refs/heads/feature/old`) literally instructs the remote server to push *"nothing"* into `refs/heads/feature/old`—deleting the remote reference!

- **Detailed Explanation:** Modern Porcelain syntax `git push origin --delete feature/old` (`-d`) is simply syntactic sugar translated internally into that exact empty-source refspec (`:refs/heads/feature/old`). The exact same rule deletes remote tags via `git push origin :refs/tags/v1.0-bad`.
- **Interviewer Expectation:** Connecting `:branch` syntax directly to `<source>:<destination>` refspec mechanics where empty `<source>` means delete `<destination>`.
- **Common Mistake:** Putting a space after the colon (`git push origin : feature/old`), which breaks refspec parsing and causes a syntax error.

```bash
# Equivalent modern Porcelain and classic Refspec ways to delete a remote branch
git push origin --delete feature/old
git push origin :refs/heads/feature/old
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 14. Git Security & Best Practices](./14_Git_Security_Signing_and_Best_Practices.md) | [➡️ Next: 16. Scenario-Based Questions](./16_Scenario_Based_Interview_Questions.md)

</div>

</div>
