<div align="center">

# 03. Staging, Commits, and Core Commands — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[⬅️ Prev: 02. Configuration & Ignore Rules](./02_Git_Configuration_and_Ignore_Rules.md) | [🏠 Master Index](./README.md) | [➡️ Next: 04. Branching & HEAD Management](./04_Git_Branching_and_HEAD_Management.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Working Tree Inspection** | `git status`, short two-column `XY` codes (`git status -s` / `--porcelain`), `git diff` vs `git diff --staged` |
| **Staging Area (Index) Mastery** | Purpose of `.git/index`, `git add .` vs `git add -A` vs `git add -u`, interactive hunk staging (`git add -p`) |
| **Commit Mechanics & Standards** | `git commit` (`-m`, `-am`, `--amend`, `--allow-empty`, `--no-verify`), atomic commits, 50/72 imperative message rule |
| **File Lifecycle (`rm` & `mv`)** | `git rm` vs OS `rm` vs `git rm --cached`, `git mv` & heuristic similarity-index rename detection |
| **Unstaging & File Recovery** | Modern `git restore` vs `git restore --staged`, `--source=<rev>`, `git log` & `git show` inspection |

---

## 🗂️ Core Daily Git Commands Classification Matrix

| Group | Command | Syntax & Key Flags | Primary Interview Use Case |
|:---|:---|:---|:---|
| **Initialization** | [`git init`](https://git-scm.com/docs/git-init) | `git init [-b main] [--bare] [dir]` | Creates a new empty local `.git` repository (or bare central repo) |
| **Initialization** | [`git clone`](https://git-scm.com/docs/git-clone) | `git clone [--depth 1] <url> [dir]` | Copies an entire existing remote/local repository and checks out default branch |
| **Inspection** | [`git status`](https://git-scm.com/docs/git-status) | `git status [-s \| -sb \| --ignored]` | Compares Working Directory and Index against `HEAD` (`-s` outputs compact `XY` codes) |
| **Staging** | [`git add`](https://git-scm.com/docs/git-add) | `git add [-A \| -u \| -p] [<path>]` | Snapshots file contents into `.git/objects` and stages entries in `.git/index` |
| **Snapshotting** | [`git commit`](https://git-scm.com/docs/git-commit) | `git commit [-m \| -am \| --amend]` | Records staged `.git/index` tree permanently as a new `commit` object advancing `HEAD` |
| **Recovery** | [`git restore`](https://git-scm.com/docs/git-restore) | `git restore [--staged] [-s <rev>] <f>` | Discards unstaged working edits or unstages index entries (`--staged`) cleanly |
| **File Lifecycle** | [`git rm`](https://git-scm.com/docs/git-rm) | `git rm [--cached] [-r] [-f] <path>` | Removes file from Working Directory + Index (or Index only with `--cached`) |
| **File Lifecycle** | [`git mv`](https://git-scm.com/docs/git-mv) | `git mv <old-path> <new-path>` | Atomically moves/renames a file on disk and stages both removal and addition |
| **Comparison** | [`git diff`](https://git-scm.com/docs/git-diff) | `git diff [--staged \| HEAD \| A..B]` | Displays unified line-by-line patches between trees, index, or commits |
| **History** | [`git log`](https://git-scm.com/docs/git-log) | `git log [--oneline --graph -p -n N]` | Traverses parent links backward from `HEAD` to display commit metadata and history |
| **Object View** | [`git show`](https://git-scm.com/docs/git-show) | `git show [<rev> \| <rev>:<path>]` | Displays human-readable metadata and patch diff of one commit, tag, tree, or blob |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. Why does Git have a Staging Area (Index) instead of committing directly from the Working Directory?
The **[Staging Area (`.git/index`)](https://git-scm.com/book/en/v2/Git-Basics-Recording-Changes-to-the-Repository)** acts as an interactive buffer allowing developers to craft clean, logical **atomic commits**—staging selected files or individual line hunks while leaving unfinished edits unstaged in the Working Directory.

### Q2. Why does `git commit -am "message"` miss newly created files?
The `-a` (`--all`) flag in **[`git commit`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt--a)** automatically stages modifications and deletions **only for already tracked files**; untracked (newly created) files are intentionally skipped to prevent accidentally committing temporary build artifacts or secrets.

### Q3. What is the difference between `git restore <file>` and `git restore --staged <file>`?
**[`git restore <file>`](https://git-scm.com/docs/git-restore)** discards unstaged edits in the Working Directory by overwriting the file from `.git/index`, whereas **`git restore --staged <file>`** unstages the file in `.git/index` back to `HEAD` while keeping your Working Directory edits intact.

### Q4. What does `git add -p` (`--patch`) do?
**[`git add -p`](https://git-scm.com/docs/git-add#Documentation/git-add.txt--p)** walks interactively through each changed hunk inside modified files (`y` stage, `n` skip, `s` split smaller, `e` edit manually), letting you separate unrelated changes within the **same file** into distinct commits.

### Q5. What does `git commit --amend` actually do under the hood?
**[`git commit --amend`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---amend)** does not mutate the existing commit object in place; because Git commits are immutable, it creates a **brand-new commit object** with a new SHA hash combining the current Index with the previous commit's parent(s) and moves the branch pointer to it.

### Q6. What is the difference between `git diff` and `git diff --staged`?
Plain **[`git diff`](https://git-scm.com/docs/git-diff)** shows **unstaged** changes between the Working Directory and `.git/index`, whereas **`git diff --staged`** (synonym `--cached`) shows **staged** changes between `.git/index` and `HEAD` that will go into the next commit.

### Q7. What is an "atomic commit" in software engineering?
An **atomic commit** encapsulates exactly **one self-contained logical change** (one bug fix, one feature unit, or one refactor) that leaves the codebase in a working state and can be understood, cherry-picked, or reverted cleanly without side effects.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Explain the exact differences between `git add .`, `git add -u`, and `git add -A`.

**Answer:** In Git 2.0+, **[`git add -A`](https://git-scm.com/docs/git-add)** (`--all`) stages new untracked files, modifications, and deletions across the **entire repository** regardless of your current subdirectory. **`git add .`** stages new, modified, and deleted files scoped **only to the current directory and its subdirectories**, while **`git add -u`** (`--update`) stages modifications and deletions of **tracked files only** (ignoring untracked files).

- **Detailed Explanation:** If you `cd src/` inside a repository and run `git add .`, changes made outside `src/` (such as root `README.md`) remain unstaged. Running `git add -A` from inside `src/` stages changes across the whole working tree, whereas `git add -u` safely updates tracked edits/deletions without picking up stray untracked files.
- **Interviewer Expectation:** Distinguishing path scoping (`.` vs `-A` from subdirectories) and untracked file handling (`-u` skips untracked files).
- **Common Mistake:** Running `git add .` blindly from a subfolder expecting root-level deletions to be staged, or staging sensitive untracked files accidentally.

```bash
# Stage tracked modifications/deletions only vs entire repo tree
git add -u
git add -A
```

### Q9. How do you interpret the two-column `XY` status codes in `git status -s` (`--short`)?

**Answer:** **[`git status -s`](https://git-scm.com/docs/git-status#_short_format)** prints two status columns per path: **`X` (left column)** indicates the status of the **Staging Area (Index)** relative to `HEAD`, and **`Y` (right column)** indicates the status of the **Working Directory** relative to the Index.

- **Detailed Explanation:** Specifically, `M ` (left `M`, right space) means staged and clean in working tree; ` M` (left space, right `M`) means modified in working tree but **not** staged; `MM` means staged in the index *and* modified again afterward on disk; `A ` means newly staged file; `??` denotes an untracked file; and `!!` (with `--ignored`) denotes an ignored file.
- **Interviewer Expectation:** Correctly reading `X` = Index vs `HEAD` and `Y` = Working Tree vs Index, especially explaining `MM`.
- **Common Mistake:** Misreading ` M` (leading space) as already staged when it is actually unstaged.

```bash
# Display concise two-column XY status with current branch tracking info
git status -sb
```

### Q10. Compare `git rm <file>`, standard OS `rm <file>`, and `git rm --cached <file>`.

**Answer:** **[`git rm <file>`](https://git-scm.com/docs/git-rm)** deletes the file from your Working Directory **and** immediately stages that deletion in `.git/index`. Standard OS **`rm <file>`** deletes the file only from disk (leaving deletion *unstaged* until `git add`/`git rm`), while **`git rm --cached <file>`** removes the file **only from `.git/index`** while keeping it on disk.

- **Detailed Explanation:** As a safety guardrail, `git rm <file>` refuses to delete a file if it has uncommitted local edits or staged changes differing from `HEAD` unless you explicitly pass `-f` (`--force`), protecting you from irreversible data loss that raw OS `rm` would perform silently.
- **Interviewer Expectation:** Contrasting working-tree + index deletion (`git rm`), disk-only deletion (`rm`), and index-only untracking (`git rm --cached`).
- **Common Mistake:** Running OS `rm` followed by `git commit -m "..."` (without `-a` or `git add`), resulting in a failed/incomplete commit that still retains the deleted file!

```bash
# Delete a tracked file and stage its removal in one safe step
git rm legacy_module.py
git status -s
```

### Q11. What are the standard best practices for writing Git commit messages (the 50/72 rule)?

**Answer:** Follow the **50/72 rule**: write a concise summary line of **50 characters or fewer** in the **imperative mood** (e.g., `"Fix race condition in token cache"`, not `"Fixed"` or `"Fixes"`), leave a **blank second line**, and wrap an optional explanatory body at **72 characters** explaining *why* the change was made rather than *what* lines changed.

- **Detailed Explanation:** Git itself uses the imperative mood for auto-generated commits (`Merge branch...`, `Revert "..."`); a good litmus test is completing *"If applied, this commit will \<your subject line\>"*. Tools like [`git log --oneline`](https://git-scm.com/docs/git-log), `git shortlog`, and `git format-patch` treat the first line up to the blank line as the commit title, truncating overly long subjects.
- **Interviewer Expectation:** Mentioning imperative mood, <=50-char subject, blank separator line, <=72-char body wrap, and focusing on *why* over *how*.
- **Common Mistake:** Writing vague single-word messages (`"update"`, `"fix typo"`, `"wip"`) or cramming multi-sentence paragraphs onto line 1 without a blank line break.

```bash
# Multi-paragraph commit with clean subject and wrapped body via multiple -m flags
git commit -m "Prevent null pointer when user profile lacks avatar" \
           -m "Fallback to default placeholder URI when avatar_url is omitted."
```

### Q12. Why did Git introduce `git restore`, and how does it improve upon legacy `git checkout` and `git reset`?

**Answer:** Historically, `git checkout` handled both branch switching and file discarding, while `git reset HEAD <file>` handled unstaging—confusing newcomers. Git 2.23 introduced **[`git restore`](https://git-scm.com/docs/git-restore)** exclusively for file-level state recovery across Working Directory and Index, pairing cleanly with `git switch` for branches.

- **Detailed Explanation:** With `git restore`, intent is unambiguous: `git restore app.py` restores the working file from the Index (discarding unstaged edits), `git restore --staged app.py` restores the Index entry from `HEAD` (unstaging without touching disk), and `git restore --staged --worktree app.py` resets both simultaneously to `HEAD`.
- **Interviewer Expectation:** Mapping `git restore` -> `git checkout -- <file>` and `git restore --staged` -> `git reset HEAD <file>`.
- **Common Mistake:** Running `git restore <file>` thinking it unstages a staged file—without `--staged`, it leaves staged changes untouched (and discards unstaged working edits!).

```bash
# Unstage a file safely vs discard unstaged working-directory edits
git restore --staged config.json
git restore src/handler.go
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. How does interactive staging (`git add -p`) help maintain clean repository history?

**Answer:** During real debugging, developers often add temporary log statements or fix an unrelated bug alongside their primary feature in the same file. **[`git add -p`](https://git-scm.com/docs/git-add#_interactive_mode)** splits diffs into independent hunks so you stage and commit only cohesive lines per commit while leaving debug code or secondary fixes unstaged.

- **Detailed Explanation:** Inside `git add -p`, pressing `y` stages a hunk, `n` skips it, `s` splits a multi-part hunk into smaller sub-hunks if separated by unchanged lines, and `e` opens your editor to pick individual `+`/`-` lines. Reviewing every hunk interactively also acts as a personal code review right before committing, catching stray `print()` or `console.log()` statements early.
- **Interviewer Expectation:** Knowing key interactive prompt commands (`y`, `n`, `s`, `e`, `q`) and connecting hunk staging directly to atomic commits and `git bisect` reliability.
- **Common Mistake:** Trying to run `git add -p` on a brand-new untracked file—untracked files must first be registered via `git add -N <file>` (`--intent-to-add`) before `-p` can hunk-stage them!

```bash
# Register an untracked file's path empty in index, then interactively stage hunks
git add -N new_feature.py
git add -p new_feature.py
```

### Q14. How does `git commit --amend` work, and why is amending already-pushed commits dangerous on shared branches?

**Answer:** **[`git commit --amend`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---amend)** replaces the tip commit (`HEAD`) with a brand-new commit object containing whatever is currently staged plus your updated (or preserved via `--no-edit`) commit message. Because the commit's SHA-1 changes, amending rewrites history.

- **Detailed Explanation:** Amending local unpushed commits is clean and harmless. However, if teammates have already pulled the original commit SHA from a shared remote branch, force-pushing an amended commit creates divergent histories—forcing teammates into messy duplicate merge commits or rebases if they continue building on the old SHA.
- **Interviewer Expectation:** Explaining both `--amend --no-edit` convenience for forgotten files and the golden rule: *never rewrite public history shared with teammates*.
- **Common Mistake:** Running `git commit --amend -m "New typo fix"` while accidental changes are already staged in `.git/index`, silently sweeping unintended file edits into the amended commit.

```bash
# Fold a forgotten file edit into the last local commit without changing its message
git add forgotten_test.py
git commit --amend --no-edit
```

### Q15. What happens internally when you run `git mv old.py new.py`, and does Git store explicit rename metadata in commits?

**Answer:** **[`git mv old.py new.py`](https://git-scm.com/docs/git-mv)** is simply a convenience shorthand for three atomic operations: `mv old.py new.py` on disk, `git rm old.py`, and `git add new.py`. Remarkably, Git commits store **zero explicit rename metadata**!

- **Detailed Explanation:** Inside `.git/objects`, the new commit's `tree` simply omits `old.py` and lists `new.py` pointing to the exact same `blob` SHA (or a slightly modified `blob` SHA). Whenever you later run `git status`, `git diff`, `git log --follow`, or `git merge`, Git computes renames **on the fly** by comparing disappeared blobs against newly added blobs!
- **Interviewer Expectation:** Knowing the 3-command equivalence of `git mv` and stating clearly that Git infers renames dynamically at read time rather than recording rename events at commit time.
- **Common Mistake:** Believing you *must* use `git mv` for Git to detect a rename—renaming via your IDE or OS `mv` followed by `git add -A` produces the **exact same** tree and index state!

```bash
# Rename a tracked file cleanly and verify detected 'R' (Renamed) status
git mv utils.py helpers.py
git status -s
```

### Q16. When are `git commit --allow-empty` and `git commit --no-verify` legitimately used?

**Answer:** **[`--allow-empty`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---allow-empty)** creates a commit whose `tree` SHA is identical to its parent commit's `tree` (zero file changes), while **[`--no-verify`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt--n)** (`-n`) bypasses local client-side `pre-commit` and `commit-msg` Git hooks.

- **Detailed Explanation:** `--allow-empty` is useful for creating an empty root commit at repository initialization (making even the very first feature commit cleanly rebaseable!), marking release/audit milestones in commit history, or recording structured metadata notes. `--no-verify` is reserved for urgent WIP checkpoint commits on a private feature branch when local linters in `pre-commit` hooks would otherwise block saving progress.
- **Interviewer Expectation:** Knowing why normal `git commit` rejects unchanged trees, valid uses of `--allow-empty`, and responsible caution around `--no-verify`.
- **Common Mistake:** Habitually passing `--no-verify` to bypass failing code-quality hooks instead of fixing the underlying defect before merging.

```bash
# Create an empty root milestone commit at project start
git commit --allow-empty -m "Initialize repository root"
```

### Q17. Compare `git diff`, `git diff --staged`, and `git diff HEAD` across Git's Three Trees.

**Answer:** **[`git diff`](https://git-scm.com/docs/git-diff)** compares **Working Directory vs Index** (unstaged edits only); **`git diff --staged`** (`--cached`) compares **Index vs `HEAD`** (staged edits only); **`git diff HEAD`** compares **Working Directory vs `HEAD`** (all uncommitted edits combined, both staged and unstaged).

- **Detailed Explanation:** Understanding these three comparisons eliminates surprises when files are partially staged (`MM` in `git status -s`). Adding `--stat` summarizes line additions/deletions per file, while `--word-diff` highlights inline token changes rather than whole-line replacements.
- **Interviewer Expectation:** Mapping all three `git diff` forms accurately onto Working Directory, Index, and `HEAD`.
- **Common Mistake:** Staging all files with `git add -A` and then running bare `git diff`—seeing empty output and falsely thinking all changes vanished!

```bash
# Inspect unstaged, staged-only, and total uncommitted changes against HEAD
git diff
git diff --staged
git diff HEAD --stat
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. How does Git's heuristic rename detection (`-M` similarity index) work when a file is both renamed and heavily edited?

**Answer:** When comparing two trees, Git first detects **exact renames** (100% identical `blob` SHA at a deleted path and an added path). For modified files, **[`git diff -M`](https://git-scm.com/docs/git-diff#Documentation/git-diff.txt--Mltngt)** (enabled by default in modern Git) computes a byte/line **similarity index** and pairs a deleted file with an added file as a rename (`R`) if they share at least **50% similarity** by default.

- **Detailed Explanation:** If you rename `auth.py` to `security.py` *and* rewrite 70% of its lines in the exact same commit, similarity drops below 50%, so Git displays it as a `D` (delete) + `A` (add) unless you lower the threshold (e.g., `git log -M30% --follow security.py`). For that reason, experienced engineers commit pure file moves/renames in one commit and functional code edits in a second commit!
- **Interviewer Expectation:** Explaining exact blob matching + default 50% similarity threshold (`-M`), and recommending separating large refactors from file renames across two commits.
- **Common Mistake:** Renaming a file and rewriting most of its contents in one giant commit, breaking default `git log --follow` rename tracking.

```bash
# Follow file history across renames using a 30% similarity threshold
git log -M30% --follow --stat -- src/security.py
```

### Q19. What happens if you edit `app.py`, run `git add app.py`, and edit `app.py` again right before running `git commit`?

**Answer:** Git stages **file content snapshots at the exact moment `git add` runs**, not live pointers to files on disk! Running `git commit` will commit **only the first edit** captured in `.git/index`, leaving the second edit unstaged in the Working Directory.

- **Detailed Explanation:** In `git status -s`, `app.py` displays **`MM`**—the Index holds blob `v1` (staged against `HEAD`), while the Working Directory holds `v2` (modified against Index `v1`). To include the second edit, you must run `git add app.py` a second time before committing.
- **Interviewer Expectation:** Reinforcing that `.git/index` references immutable `blob` hashes captured when `git add` executed, not dynamic filesystem links.
- **Common Mistake:** Assuming `git add app.py` "marks the filename for tracking in the next commit" so subsequent edits before `git commit` get included automatically.

```bash
# Verify staged (v1) vs post-stage working edits (v2) before committing
git status -s          # Outputs: MM app.py
git diff --staged      # Shows v1 vs HEAD
git diff               # Shows v2 vs v1
```

### Q20. How do you restore a single file from three commits ago without resetting `HEAD` or touching other files?

**Answer:** Run **[`git restore --source=HEAD~3 <filepath>`](https://git-scm.com/docs/git-restore#Documentation/git-restore.txt---sourceltishgt)** (or `-s <commit-sha>`). Git extracts that historical `blob` from `HEAD~3` and writes it into your Working Directory without moving `HEAD` or altering any other file.

- **Detailed Explanation:** By default, `git restore -s HEAD~3 app.py` updates **only the Working Directory**, letting you inspect `git diff` and stage selectively; adding `--staged --worktree` (`-SW`) updates both `.git/index` and the Working Directory immediately. Unlike legacy `git checkout HEAD~3 -- app.py` (which silently staged the historical file in `.git/index` right away), `git restore` leaves `.git/index` untouched unless `--staged` is requested.
- **Interviewer Expectation:** Knowing `git restore --source=<rev> <path>` and noting its non-staging default compared to legacy `git checkout <rev> -- <path>`.
- **Common Mistake:** Running `git reset --hard HEAD~3` just to recover one deleted or broken file, wiping out three commits across the entire repository!

```bash
# Recover a single file from 3 commits ago into the Working Directory for review
git restore --source=HEAD~3 src/parser.py
git diff src/parser.py
```

### Q21. When you run `git commit --amend`, is the original replaced commit immediately deleted from `.git/objects`?

**Answer:** **No.** The original commit object remains intact inside `.git/objects` as an **unreachable (dangling) commit**, recorded in your local **[reflog](https://git-scm.com/docs/git-reflog)** (`HEAD@{1}`) for at least 30 days (`gc.reflogExpireUnreachable`) before `git gc` prunes it.

- **Detailed Explanation:** Because Git objects are append-only during normal operations, if you accidentally amend the wrong commit or botch `--amend`, you can inspect `git reflog` and instantly restore the pre-amend commit via `git reset --soft HEAD@{1}` without losing a single byte of work.
- **Interviewer Expectation:** Explaining object immutability, unreachable commit retention in `.git/logs/HEAD` (reflog), and eventual garbage collection (`git gc`).
- **Common Mistake:** Thinking an accidental `git commit --amend` permanently destroys the previous commit snapshot on your local machine.

```bash
# View pre-amend commit SHA in reflog if an amend needs to be undone
git reflog -n 3
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. You fixed a critical pagination bug on line 25 and refactored logging formatting on line 210 of `service.py`, and your team lead asks for two separate commits. How do you split them cleanly?

**Answer:** Run **[`git add -p service.py`](https://git-scm.com/docs/git-add#Documentation/git-add.txt--p)** to launch interactive patch staging. Press **`y`** on the pagination bug hunk (line 25) and **`n`** on the logging refactor hunk (line 210), commit the bug fix first, and then stage and commit the remaining refactor!

- **Detailed Explanation:** Before committing the first half, you can run `git diff --staged` to verify only the bug fix is in `.git/index` (and optionally `git stash push --keep-index -u` if you want to test the staged state in isolation before committing). If both changes happened close together in one hunk, pressing **`s`** splits the hunk automatically—or **`e`** lets you manually edit the patch lines.
- **Interviewer Expectation:** Solving intra-file commit splitting idiomatically via `git add -p` (`y`/`n`/`s`/`e`) rather than copying files to `/tmp` and deleting lines by hand.
- **Common Mistake:** Manually cutting code into Notepad/clipboard to commit in pieces, risking copy-paste regressions.

```bash
# Stage only selected hunks for commit #1, then stage remainder for commit #2
git add -p service.py
git commit -m "Fix off-by-one offset in user list pagination"
git add service.py && git commit -m "Standardize structured log fields in service"
```

### Q23. Right after running `git commit -m "Add user search"`, you notice a typo in the commit message AND realize you forgot to stage `search_test.py` (still local, not pushed). How do you fix both cleanly?

**Answer:** Stage the forgotten test file with `git add search_test.py` and run **[`git commit --amend -m "Add user search endpoint and unit tests"`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---amend)**.

- **Detailed Explanation:** Because the commit has **not** been pushed to any shared remote yet, rewriting `HEAD` locally via `--amend` folds `search_test.py` into the commit snapshot and replaces the commit message simultaneously—producing a single clean atomic commit instead of a noisy `"oops forgot test"` follow-up commit.
- **Interviewer Expectation:** Checking first whether the commit was pushed, then combining `git add` + `git commit --amend` into one clean history node.
- **Common Mistake:** Creating a second `"fix typo / forgot file"` commit on an unpushed local branch instead of keeping local history atomic with `--amend`.

```bash
# Stage forgotten file and rewrite unpushed tip commit + message together
git add search_test.py
git commit --amend -m "Add user search endpoint and unit tests"
```

### Q24. On Windows or macOS, a developer renames `UserCard.jsx` to `userCard.jsx` in their file explorer, but `git status` reports `nothing to commit, working tree clean`. Why did this happen, and how do you fix it?

**Answer:** Default Windows (NTFS) and macOS (APFS case-insensitive) filesystems treat `UserCard.jsx` and `userCard.jsx` as the **same file**, so when Git runs `stat()` on `UserCard.jsx` from `.git/index`, the OS succeeds and Git misses the case-only rename—which later breaks imports on case-sensitive **Linux** machines!

- **Detailed Explanation:** Always perform case-only renames using **[`git mv UserCard.jsx userCard.jsx`](https://git-scm.com/docs/git-mv)** (modern Git handles case-only `git mv` directly; on older Git versions, use a two-step `git mv UserCard.jsx tmp.jsx && git mv tmp.jsx userCard.jsx`). Avoid setting `core.ignorecase = false` manually on case-insensitive disks, as doing so causes duplicate ghost entries in `.git/index`.
- **Interviewer Expectation:** Explaining NTFS/APFS case-insensitivity vs Linux `ext4`/`xfs` case-sensitivity and using `git mv` rather than toggling `core.ignorecase=false`.
- **Common Mistake:** Manually setting `git config core.ignorecase false` on Windows/macOS, which confuses Git into tracking both `UserCard.jsx` and `userCard.jsx` simultaneously.

```bash
# Record a case-only filename change cleanly in Git's index on Windows/macOS
git mv UserCard.jsx userCard.jsx
git status -s
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q25. If you run `git restore <file>` on unstaged edits that were never run through `git add` or `git commit`, can Git recover them?

**Answer:** **No.** Unstaged working-directory modifications have never been hashed into `.git/objects` as `blob` objects, so discarding them with [`git restore <file>`](https://git-scm.com/docs/git-restore) (or `git reset --hard`) permanently overwrites the file on disk outside Git's safety net.

- **Detailed Explanation:** By contrast, if you *had* run `git add <file>` at least once before discarding it, `git add` already wrote a loose `blob` object into `.git/objects`, making the content recoverable via `git fsck --lost-found`! That is why running `git stash` or staging WIP snapshots is far safer than discarding unreviewed working edits.
- **Interviewer Expectation:** Drawing the sharp line between *unstaged* data loss (unrecoverable by Git) vs *staged/committed* data (written to `.git/objects` and recoverable).
- **Common Mistake:** Expecting `git reflog` to recover unstaged Working Directory edits that were never staged, stashed, or committed.

```bash
# Safer alternative before discarding uncertain working-tree edits: stash them!
git stash push -m "backup before discarding experimental edits"
```

### Q26. What is the difference between `git show <commit>` and `git log -p -1 <commit>`?

**Answer:** For a standard single-parent commit, **[`git show <commit>`](https://git-scm.com/docs/git-show)** and `git log -p -1 <commit>` display virtually identical metadata and unified patch output, **except** `git show` works polymorphically on **any** Git object type (`commit`, annotated `tag`, `tree`, or `blob`) and shows **combined diffs** for merge commits by default!

- **Detailed Explanation:** Running `git show v1.0.0` prints both the annotated tagger message *and* the underlying commit; running `git show HEAD~2:src/app.py` prints the exact file contents of `src/app.py` two commits ago without checking it out! Meanwhile, `git log -p -1 <merge-sha>` omits merge diffs unless `-m` or `--cc` is passed.
- **Interviewer Expectation:** Highlighting `git show <rev>:<path>` file inspection and polymorphic object handling (`tag`/`tree`/`blob`/`commit`).
- **Common Mistake:** Checking out an old commit (entering detached `HEAD`) just to view an old version of one file instead of running `git show <rev>:<path>`.

```bash
# View exact contents of config.yaml at commit HEAD~2 without checking it out
git show HEAD~2:config.yaml
```

### Q27. Why should you avoid `git commit -a` in fast-paced multi-file debugging sessions?

**Answer:** Passing `-a` ([`git commit -a`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt--a)) bypasses explicit staging review, sweeping **every** modified tracked file across the entire repository—including temporary port changes, commented-out authentication checks, or debug printouts—directly into a commit.

- **Detailed Explanation:** Intentionally running `git status -s`, staging specific paths or hunks (`git add <files>` or `git add -p`), and reviewing `git diff --staged` uses the Staging Area for the exact quality gate it was designed for, preventing accidental debug leaks in shared branches.
- **Interviewer Expectation:** Articulating why explicit `git add` + `git diff --staged` outperforms reflexive `git commit -am` habits in production engineering.
- **Common Mistake:** Using `git commit -am` out of habit while local config overrides or debug logs sit modified in another folder of the repository.

```bash
# Deliberate 3-step pre-commit verification workflow
git status -s
git add src/auth.py tests/test_auth.py
git diff --staged && git commit -m "Enforce token expiration window"
```

---

<div align="center">

[⬅️ Prev: 02. Configuration & Ignore Rules](./02_Git_Configuration_and_Ignore_Rules.md) | [🏠 Master Index](./README.md) | [➡️ Next: 04. Branching & HEAD Management](./04_Git_Branching_and_HEAD_Management.md)

</div>

</div>
