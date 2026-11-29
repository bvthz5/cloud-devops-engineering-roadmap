<div align="center">

# 18. Quick Revision, Frequently Repeated Q&As & Common Mistakes

**Git Interview Preparation System • Rapid Pre-Interview Revision Sheet**

[🏠 Master Index](./README.md) | [⬅️ Prev: 17. Commands Reference](./17_Important_Git_Commands_Reference.md)

</div>

---

<div align="justify">

## ⚡ How to Use This Quick-Revision Guide

Review this sheet **30 minutes before a technical interview**. Every answer below is intentionally **short, crisp, and spoken-ready**, classified by Git domain, followed by essential comparison tables and the top 15 mistakes candidates make in interviews.

---

## 🗂️ Part 1: Classified Rapid-Fire Questions & Answers (Top 50)

### A. Git Fundamentals, States & Architecture

1. **What is Git?**  
   **[Git](https://git-scm.com/doc)** is a free, open-source **Distributed Version Control System (DVCS)** created by Linus Torvalds in 2005. Every developer's clone contains a complete local copy of the repository history, enabling fast offline commits, lightweight branching, and cryptographic data integrity.

2. **How does Git differ from Centralized VCS tools like SVN?**  
   In **Centralized VCS (SVN)**, a single central server holds history and network access is needed for commits/logs. In **Git (Distributed VCS)**, every clone is a full repository backup where commits, diffs, logs, and branches happen locally in milliseconds.

3. **Does Git store diffs (deltas) or snapshots?**  
   Conceptually, **[Git stores snapshots](https://git-scm.com/book/en/v2/Getting-Started-What-is-Git%3F)**, not per-file diffs. Every commit records a snapshot of the entire project tree, referencing unchanged files via links to existing `blob` hashes (and later compressing similar objects inside `.pack` packfiles).

4. **What are the Three States and Three Trees in Git?**  
   Files live in three states corresponding to three trees: **Modified** (in the **Working Directory**), **Staged** (in the **Staging Area / `.git/index`**), and **Committed** (permanently stored in the **`.git` Repository**).

5. **What is a bare repository (`git init --bare`)?**  
   A **[bare repository](https://git-scm.com/docs/git-init#Documentation/git-init.txt---bare)** contains only the internal version-control files (no working directory or checked-out source files). Central shared remotes (`origin`) are always bare so pushes never collide with checked-out working files.

---

### B. Configuration, Staging & Commits

6. **What are the three main `git config` levels and which wins?**  
   From lowest to highest precedence: **`--system`** (`/etc/gitconfig`, all users) < **`--global`** (`~/.gitconfig`, current user) < **`--local`** (`.git/config`, current repository). Local repository config always overrides global and system settings.

7. **Why does `.gitignore` ignore untracked files but NOT already-committed files?**  
   **[`.gitignore`](https://git-scm.com/docs/gitignore)** only filters **untracked** files. Once a file is tracked in `.git/index`, Git continues tracking edits until you explicitly untrack it using **`git rm --cached <file>`**.

8. **Why does Git have a Staging Area (Index) instead of committing directly?**  
   The **Staging Area (`.git/index`)** lets you craft clean, **atomic commits**—for example, staging only specific files or specific hunks (`git add -p`) for a bugfix while leaving unrelated work-in-progress edits unstaged.

9. **What is the difference between `git add .`, `git add -u`, and `git add -A`?**  
   In modern Git (2.x+), **`git add -A`** stages all new, modified, and deleted files across the entire repo; **`git add .`** stages all changes within the **current directory subtree**; and **`git add -u`** stages modifications and deletions of **already-tracked** files only (skipping untracked files).

10. **What does `git commit --amend` do?**  
    **[`git commit --amend`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---amend)** replaces the most recent commit (`HEAD`) with a **brand-new commit SHA** combining any currently staged changes and/or an updated commit message. Never amend commits already pushed to a shared branch.

---

### C. Branching, HEAD, Merging & Rebasing

11. **What is a branch in Git under the hood?**  
    A **[Git branch](https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell)** is simply a lightweight **41-byte file** inside `.git/refs/heads/<name>` containing the 40-character SHA-1 hash of its tip commit. Creating a branch never copies files, making branching instant (`O(1)`).

12. **What is `HEAD` and what is a Detached `HEAD` state?**  
    **`HEAD`** is a pointer (stored in `.git/HEAD`) referencing your currently checked-out branch (`ref: refs/heads/main`). **Detached `HEAD`** occurs when you check out a raw commit SHA or tag directly instead of a branch—new commits made there belong to no branch and will be orphaned if you switch away without running `git switch -c <new-branch>`.

13. **What is the difference between `HEAD~2` and `HEAD^2`?**  
    **`HEAD~2`** moves **two generations backward** along the first-parent lineage (grandparent). **`HEAD^2`** selects the **second immediate parent** of a merge commit (the branch that was merged in).

14. **What is the difference between `git merge` and `git rebase`?**  
    **[`git merge`](https://git-scm.com/docs/git-merge)** joins two branches non-destructively (creating a 2-parent merge commit when diverged) and preserves exact chronological history. **[`git rebase`](https://git-scm.com/docs/git-rebase)** replays your branch's commits one-by-one on top of the target branch—creating **new commit SHAs** and a clean, linear commit history.

15. **What is a Fast-Forward Merge vs. a 3-Way Merge?**  
    If the target branch has no new commits since your branch diverged, Git performs a **Fast-Forward** by simply sliding the branch pointer forward without a merge commit. If both branches diverged, Git computes a **3-Way Merge** between their common ancestor (merge base) and both branch tips, creating a merge commit (or forced via `--no-ff`).

16. **What is the Golden Rule of Rebasing?**  
    **Never run `git rebase` on public/shared branches** (like `main` or `develop`) that teammates have already pulled, because rebase rewrites commit SHAs and forces duplicate commits and divergent history across the team.

17. **What is Interactive Rebase (`git rebase -i`)?**  
    **`git rebase -i HEAD~N`** opens an editor listing your last `N` private commits so you can clean up history before opening a PR—allowing you to **`reword`** messages, **`squash`/`fixup`** noisy WIP commits, **reorder**, **`edit`**, or **`drop`** commits.

18. **Why do `--ours` and `--theirs` flip meaning during `git rebase` vs `git merge`?**  
    During **`git merge`**, `HEAD` (`--ours`) is your current branch and `--theirs` is the branch being merged in. During **`git rebase`**, Git first checks out the **upstream base branch** as `HEAD` (`--ours`) and replays your feature commits onto it one-by-one as **`--theirs`**!

---

### D. Undoing Changes, Recovery & Remotes

19. **What is the difference between `git reset` and `git revert`?**  
    **[`git reset`](https://git-scm.com/docs/git-reset)** moves the current branch pointer backward, removing commits from history (safe **only on local/unpushed** branches). **[`git revert`](https://git-scm.com/docs/git-revert)** creates a **new commit** that inverses an earlier commit's changes, preserving history safely on shared public branches.

20. **What is the difference between `git reset --soft`, `--mixed`, and `--hard`?**  
    - **`--soft`**: Moves `HEAD` only; leaves undone changes **staged** in the Index and untouched on disk.
    - **`--mixed` (default)**: Moves `HEAD` and unstages the Index; leaves edits **unstaged** in your Working Directory.
    - **`--hard`**: Moves `HEAD`, resets Index, **and permanently overwrites tracked Working Directory files**.

21. **What is `git reflog` and why is it a lifesaver?**  
    **[`git reflog`](https://git-scm.com/docs/git-reflog)** records a local chronological journal of every commit `HEAD` has pointed to over the last **90 days** (by default). Even after an accidental `git reset --hard` or `git branch -D`, you can look up the old SHA in `git reflog` and restore it immediately.

22. **What is the difference between `git fetch` and `git pull`?**  
    **[`git fetch`](https://git-scm.com/docs/git-fetch)** safely downloads remote commits and updates remote-tracking refs (`origin/main`) **without touching your local branches or working files**. **[`git pull`](https://git-scm.com/docs/git-pull)** runs `git fetch` immediately followed by `git merge` (or `git rebase` with `--rebase`) into your current branch.

23. **Why should you ALWAYS prefer `git push --force-with-lease` over `git push --force`?**  
    **`--force`** blindly overwrites the remote branch even if a teammate pushed new commits minutes ago. **[`--force-with-lease`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---force-with-lease)** verifies that the remote branch still matches your last-fetched `origin/<branch>` SHA—aborting safely if unseen upstream commits exist!

24. **What is the difference between `origin` and `upstream`?**  
    In a fork workflow, **`origin`** is the default remote alias pointing to **your personal fork**, while **`upstream`** is the conventional alias pointing to the **original canonical repository** you forked from.

---

### E. Stash, Cherry-Pick, Logs, Bisect, Tags & Internals

25. **What is the difference between `git stash pop` and `git stash apply`?**  
    **`git stash apply`** re-applies stashed edits to your working tree while **keeping** the stash entry in the stash list. **`git stash pop`** applies the stash and **automatically drops it** (unless a merge conflict occurs, in which case it preserves the stash).

26. **When should you use `git worktree` instead of `git stash`?**  
    **[`git worktree add`](https://git-scm.com/docs/git-worktree)** checks out a second branch (like an urgent hotfix) in a separate sibling directory backed by the same `.git` repo—letting you keep your current IDE session, build cache, and uncommitted files untouched.

27. **What is `git cherry-pick`?**  
    **[`git cherry-pick <sha>`](https://git-scm.com/docs/git-cherry-pick)** extracts the diff introduced by a single commit on another branch and applies it onto your current branch as a new commit—commonly used to backport critical bugfixes to release branches.

28. **What is `git bisect`?**  
    **[`git bisect`](https://git-scm.com/docs/git-bisect)** performs a fast **`O(log N)` binary search** between a known `good` commit and a `bad` commit, checking out midpoints automatically (requiring only ~9 steps across 500 commits!) to find the exact commit that introduced a regression.

29. **What is the difference between Lightweight Tags and Annotated Tags?**  
    A **lightweight tag** (`git tag v1.0`) is just a bare pointer file to a commit SHA with no metadata. An **annotated tag** (`git tag -a v1.0 -m "..."`) creates a full `.git/objects` tag object storing the tagger's name, email, timestamp, release note, and optional GPG/SSH signature—recommended for all official releases.

30. **What are the 4 internal Git object types inside `.git/objects`?**  
    1. **`blob`**: Stores raw file content bytes (does **not** store filename!).  
    2. **`tree`**: Stores directory listings mapping file modes and filenames to `blob` and sub-`tree` SHAs.  
    3. **`commit`**: Points to a root `tree` SHA, parent `commit` SHA(s), author/committer timestamps, and message.  
    4. **`tag`**: Stores annotated tag metadata pointing to a tagged commit.

31. **What are Git Hooks and why can't `.git/hooks` be pushed directly?**  
    **Git Hooks** are executable scripts triggered before or after events like `pre-commit`, `commit-msg`, `pre-push`, or server-side `pre-receive`. Because `.git/` is never tracked or pushed, teams share hooks in a tracked folder (e.g., `.githooks/`) and run `git config core.hooksPath .githooks`—while enforcing mandatory checks via server-side hooks since client hooks can be bypassed with `--no-verify`.

32. **If a secret API key is committed and pushed, does deleting the file in a new commit fix it?**  
    **No!** Every historical commit remains browsable in `.git/objects`. You must **1) immediately revoke and rotate the leaked credential**, and **2) rewrite repository history** using **[`git filter-repo`](https://github.com/newren/git-filter-repo)** followed by force-pushing cleaned refs.

---

## 🔄 Part 2: Essential Git Command Comparison Matrices

### 1. `git reset` Modes vs. `git revert` vs. `git restore`

| Command | Moves `HEAD` / Branch? | Updates Index (Staging)? | Touches Working Directory? | Safe on Shared Public Branches? |
|:---|:---:|:---:|:---:|:---:|
| **`git reset --soft HEAD~1`** | Yes (backward) | No (stays staged) | No | **No** (rewrites history) |
| **`git reset --mixed HEAD~1`** | Yes (backward) | Yes (unstages) | No (keeps file edits) | **No** (rewrites history) |
| **`git reset --hard HEAD~1`** | Yes (backward) | Yes (resets) | **Yes (destroys edits!)** | **No** (rewrites history) |
| **`git revert <sha>`** | Yes (adds **new** commit) | Clean | Updates cleanly | **Yes (100% safe)** |
| **`git restore <file>`** | No | No | **Yes (discards unstaged)** | Local-only operation |
| **`git restore --staged <file>`** | No | **Yes (unstages)** | No | Local-only operation |

### 2. Pull Request / Branch Integration Modes

| Integration Strategy | Resulting Commit Graph | Pros | Cons |
|:---|:---|:---|:---|
| **Merge Commit (`--no-ff`)** | Non-linear graph with explicit 2-parent merge node | Preserves exact branch context & original commit SHAs | Busy "railroad track" graph on large teams |
| **Squash and Merge (`--squash`)** | Single clean commit added onto `main` | Keeps `main` 1-commit-per-feature clean; hides WIP noise | Loses granular per-commit history from feature branch |
| **Rebase and Merge** | Linear fast-forward chain of individual commits | Clean linear history for `git log` & `git bisect` | Rewrites commit SHAs; every intermediate commit should pass tests |

---

## ⚠️ Part 3: Top 15 Common Git Interview Mistakes to Avoid

| # | Common Candidate Mistake | Correct Interview Answer |
|:---:|:---|:---|
| **1** | Saying Git stores **diffs/deltas** per commit. | Git stores **full tree snapshots** referencing `blob` hashes (delta compression only happens later inside `.pack` packfiles). |
| **2** | Saying a Git `blob` stores the **filename** and permissions. | A `blob` stores **only raw file bytes**; filenames and mode bits (`100644`/`100755`) are stored in the parent **`tree`** object. |
| **3** | Running **`git rebase`** on `main` or shared branches. | Rebasing rewrites commit SHAs; never rebase commits already pushed to a shared collaborative branch. |
| **4** | Using **`git reset --hard` + `git push -f`** to undo a bad commit on `main`. | Always use **`git revert <sha>`** on shared branches so history moves forward without breaking teammates' clones. |
| **5** | Using **`git push --force`** instead of **`--force-with-lease`**. | `--force-with-lease` checks that `origin/<branch>` hasn't moved since your last fetch, preventing silent overwrite of teammates' pushes. |
| **6** | Assuming **`git stash`** saves untracked new files by default. | By default `git stash` only shelves **tracked** files; pass **`-u` (`--include-untracked`)** to stash newly created files too. |
| **7** | Thinking adding a tracked file to **`.gitignore`** stops Git from tracking it. | `.gitignore` only ignores untracked files; run **`git rm --cached <file>`** first to remove it from the Index while keeping it on disk. |
| **8** | Confusing **`--ours` and `--theirs`** during a `git rebase` conflict. | During `rebase`, **`--ours` is the target base branch** (`main`) and **`--theirs` is your feature commit** being replayed! |
| **9** | Panicking that **`git reset --hard`** or **`git branch -D`** permanently destroyed local commits. | Committed snapshots remain in `.git/objects` and **`git reflog`** for 90 days by default and can be restored in seconds. |
| **10** | Deleting a leaked password in a new commit and thinking the repo is safe. | The secret still lives in prior commit objects! **Rotate the secret immediately**, then scrub history with **`git filter-repo`**. |
| **11** | Running **`git revert <merge_sha>`** without specifying **`-m 1`**. | Merge commits have two parents; Git requires **`-m 1`** to know you want to keep the mainline parent (`1`) and undo the merged branch (`2`). |
| **12** | Expecting **`git push`** to automatically push local tags to `origin`. | `git push` skips tags by default; push tags explicitly with **`git push origin v1.0.0`** or **`git push --follow-tags`**. |
| **13** | Expecting **`git commit -am "msg"`** to include brand-new untracked files. | The `-a` flag only auto-stages modifications/deletions of **already-tracked** files; new files still need `git add`. |
| **14** | Treating **`git config user.email`** as verified security identity. | Anyone can set any `user.email` in plain commits; true cryptographic authorship requires **GPG or SSH commit signing (`-S`)**. |
| **15** | Relying solely on client-side **`pre-commit`** hooks to enforce security rules. | Any developer can bypass local hooks with `git commit --no-verify`; critical policies must be enforced server-side (`pre-receive` / branch rules). |

---

<div align="center">

[🏠 Back to Master Index](./README.md) | [⬅️ Prev: 17. Commands Reference](./17_Important_Git_Commands_Reference.md)

</div>

</div>
