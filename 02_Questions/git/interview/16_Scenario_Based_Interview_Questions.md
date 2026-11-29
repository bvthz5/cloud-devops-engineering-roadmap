<div align="center">

# 16. Scenario-Based Git Interview Questions & Answers

**Git Interview Preparation System • 20 Real-World Troubleshooting & Collaboration Scenarios**

[🏠 Master Index](./README.md) | [⬅️ Prev: 15. Git Internals & Plumbing](./15_Git_Internals_and_Plumbing.md) | [➡️ Next: 17. Important Git Commands Reference](./17_Important_Git_Commands_Reference.md)

</div>

---

<div align="justify">

## 🗂️ Master Scenario Classification Index

| Domain | Core Troubleshooting Theme | Scenarios Included |
|:---|:---|:---|
| **1. History Recovery & Data Rescue** | Reflog recovery, detached `HEAD` orphans, force-push overwrites, deleted unpushed branches | [Scenario 2](#scenario-2-wiping-out-3-local-commits-with-git-reset---hard-head3), [Scenario 4](#scenario-4-disappearing-commits-made-in-detached-head-state), [Scenario 7](#scenario-7-recovering-commits-overwritten-by-a-teammates-git-push---force), [Scenario 14](#scenario-14-restoring-an-unpushed-branch-deleted-with-git-branch--d) |
| **2. Shared Branches, Merges & Rebases** | Reverting merge commits (`-m 1`), non-fast-forward rejections, rebase `--ours`/`--theirs`, re-merging reverted branches | [Scenario 5](#scenario-5-safely-undoing-a-faulty-merge-commit-pushed-to-shared-main), [Scenario 6](#scenario-6-push-rejected-with-rejected-non-fast-forward), [Scenario 12](#scenario-12-repeated-conflicts-and---ours-vs---theirs-confusion-during-git-rebase), [Scenario 18](#scenario-18-re-merging-a-feature-branch-after-previously-reverting-its-merge-on-main) |
| **3. Branch Routing & Precision Staging** | Moving misplaced commits off `main`, urgent hotfixes (`stash` vs `worktree`), `cherry-pick`, hunk staging (`add -p`) | [Scenario 3](#scenario-3-4-unpushed-commits-made-directly-on-main-instead-of-featurelogin), [Scenario 9](#scenario-9-urgent-production-p1-hotfix-mid-feature-git-stash-vs-git-worktree), [Scenario 13](#scenario-13-applying-one-specific-bugfix-commit-from-develop-to-release21), [Scenario 17](#scenario-17-staging-only-2-bugfix-lines-while-leaving-30-debug-lines-unstaged-in-the-same-file) |
| **4. Security, Identity & History Surgery** | Leaked credentials (`filter-repo`), regression hunting (`bisect`), fixing older commits (`--fixup`), bulk author rewrite | [Scenario 1](#scenario-1-accidentally-committed-and-pushed-an-api-key-or-password), [Scenario 10](#scenario-10-pinpointing-a-regression-bug-across-400-commits), [Scenario 11](#scenario-11-fixing-a-bug-4-commits-back-head3-without-disturbing-newer-commits), [Scenario 20](#scenario-20-rewriting-personal-email-to-corporate-email-across-the-last-5-unpushed-commits) |
| **5. Tracking, Line Endings, Submodules & Bloat** | Tracked files ignoring `.gitignore`, 3-GB `.git` bloat, `CRLF` `^M` diffs (`.gitattributes`), stale submodules | [Scenario 8](#scenario-8-file-added-to-gitignore-still-shows-modified-in-git-status), [Scenario 15](#scenario-15-diagnosing-and-fixing-a-3-gb-git-folder-when-source-code-is-25-mb), [Scenario 16](#scenario-16-git-diff-shows-every-single-line-changed-m-across-windowslinux-teams), [Scenario 19](#scenario-19-parent-repository-breaks-after-git-pull-due-to-outdated-or-empty-submodule) |

---

## 🛠️ 20 Real-World Git Interview Scenarios

### Scenario 1: Accidentally Committed and Pushed an API Key or Password

**Interview Answer (Problem Summary):** Treat the credential as permanently compromised the instant it hits the remote: **immediately revoke and rotate the secret** in the provider first, then purge the sensitive blob from all repository history using **`git filter-repo`** and force-push cleaned refs. Never rely on `git rm` or `git revert`, which leave the secret readable in historical commits.

- **Root Cause:** Git commits are immutable snapshots; deleting a secret in a follow-up commit removes it only from `HEAD` while keeping the exposed `blob` intact inside `.git/objects/` for anyone running `git log -p`.
- **Investigation & Resolution Steps:** (1) Rotate the leaked key immediately and audit usage logs; (2) Add the secret file to `.gitignore`; (3) Run `git filter-repo --invert-paths --path <file>` (or `--replace-text`) on a fresh clone to rewrite all branches and tags; (4) Force-push (`--force --all` and `--tags`), prune remote cached refs/PRs, and ask teammates to re-clone or `git reset --hard`.
- **Common Interview Mistake:** Rewriting Git history *before* revoking the live credential, or running `git rm` + `git commit` thinking the secret disappeared.

```bash
# Scrub leaked file across entire repository history and force-push cleaned branches/tags
git filter-repo --invert-paths --path config/credentials.env
git push origin --force --all && git push origin --force --tags
```

### Scenario 2: Wiping Out 3 Local Commits with `git reset --hard HEAD~3`

**Interview Answer (Problem Summary):** **Yes, you can recover all 3 commits completely** as long as they were actually committed locally. **[`git reflog`](https://git-scm.com/docs/git-reflog)** records every local `HEAD` movement in `.git/logs/HEAD` and protects orphaned commits from garbage collection for 30 days by default, allowing instant restoration via `git reset --hard <old-sha>`.

- **Root Cause:** `git reset --hard` moves the branch pointer backward and overwrites tracked working-tree files, but it does *not* delete commit, tree, or blob objects from `.git/objects/`.
- **Investigation & Resolution Steps:** (1) Run `git reflog` to inspect recent `HEAD` transitions; (2) Locate the SHA right before the `reset: moving to HEAD~3` entry (typically `HEAD@{1}`); (3) Verify its contents with `git show <sha>` and restore the branch using `git reset --hard <sha>`.
- **Common Interview Mistake:** Claiming `git reset --hard` permanently destroys committed history (only *uncommitted* working-tree edits are unrecoverable).

```bash
# Find the pre-reset commit SHA in local reflog and restore the branch tip
git reflog -n 5
git reset --hard HEAD@{1}
```

### Scenario 3: 4 Unpushed Commits Made Directly on `main` Instead of `feature/login`

**Interview Answer (Problem Summary):** Because a Git branch is just a lightweight 40-character commit pointer and you haven't pushed yet, create `feature/login` at your current `HEAD` first (capturing all 4 commits), reset `main` back to `origin/main`, and then switch onto `feature/login`.

- **Root Cause:** Commits belong to the commit DAG rather than exclusively "owning" a branch label; moving branch pointers before pushing is instant and completely lossless.
- **Investigation & Resolution Steps:** (1) Run `git branch feature/login` while still on `main` so the new branch points to Commit #4; (2) Reset `main` cleanly back to the upstream state with `git reset --hard origin/main` (keep uncommitted edits safe first if dirty); (3) Switch to your new branch via `git switch feature/login`.
- **Common Interview Mistake:** Resetting `main` *before* creating `feature/login`, forcing an unnecessary rescue trip into `git reflog`.

```bash
# Pin the 4 commits to feature/login, rewind main to origin/main, then switch
git branch feature/login
git reset --hard origin/main
git switch feature/login
```

### Scenario 4: "Disappearing" Commits Made in Detached `HEAD` State

**Interview Answer (Problem Summary):** Those commits didn't vanish—they became **dangling/unreferenced** because in **Detached `HEAD`** state `.git/HEAD` points directly to a raw commit SHA instead of a branch ref, so switching back to `main` left no branch pointing to them. Recover them via `git reflog` and attach a new branch with `git switch -c`.

- **Root Cause:** Checking out a tag (`git checkout v1.2.0`) or commit SHA detaches `HEAD`; subsequent commits advance `HEAD` alone without updating any file under `.git/refs/heads/`.
- **Investigation & Resolution Steps:** (1) Run `git reflog` to find the tip commit SHA created right before `checkout: moving from <sha> to main`; (2) Create and switch to a permanent branch pointing to that SHA via `git switch -c fix/recovered-work <sha>`.
- **Common Interview Mistake:** Running `git gc --prune=now` while troubleshooting, or assuming Git discards detached commits immediately upon branch switch.

```bash
# Locate orphaned detached-HEAD tip in reflog and rescue it onto a named branch
git reflog -n 5
git switch -c fix/recovered-work a1b2c3d
```

### Scenario 5: Safely Undoing a Faulty Merge Commit Pushed to Shared `main`

**Interview Answer (Problem Summary):** Never run `git reset` or `git rebase` on shared `main` once teammates have pulled. Instead, run **[`git revert -m 1 <merge-sha>`](https://git-scm.com/docs/git-revert#Documentation/git-revert.txt--mparent-number)**, which creates a safe, forward-moving inverse commit that reverses the merged feature while keeping shared history linear and intact.

- **Root Cause:** Unlike normal commits with one parent, a merge commit has **two parents** (`1` = target branch `main` merged *into*, `2` = feature branch merged *from*), so Git refuses `git revert <merge-sha>` unless `-m` specifies which parent represents the mainline to keep.
- **Investigation & Resolution Steps:** (1) Confirm parent order using `git show <merge-sha>` (`Merge: <parent1-main> <parent2-feature>`); (2) Run `git revert -m 1 <merge-sha>` to revert back to `main`'s pre-merge state; (3) Push the new revert commit normally to `origin/main`.
- **Common Interview Mistake:** Omitting `-m 1` (causing `error: commit ... is a merge but no -m option was given`) or passing `-m 2`, which accidentally reverts `main` while keeping the buggy feature!

```bash
# Verify parent #1 is main, then safely revert the faulty merge commit forward
git log -1 --format="%P" <merge-sha>
git revert -m 1 <merge-sha> && git push origin main
```

### Scenario 6: Push Rejected with `[rejected] (non-fast-forward)`

**Interview Answer (Problem Summary):** The remote branch contains commits missing from your local branch's ancestry—either because a teammate pushed new commits upstream, or because you rewrote local history (`rebase`/`--amend`). Fetch first to inspect the divergence: use **`git pull --rebase`** to integrate teammate commits, or **`git push --force-with-lease`** only if intentionally updating your own rebased feature branch.

- **Root Cause:** By default, Git only permits **fast-forward pushes** where the current remote branch tip is a direct ancestor of the local tip being pushed, preventing accidental erasure of upstream commits.
- **Investigation & Resolution Steps:** (1) Run `git fetch origin` and compare `git log --oneline --graph HEAD...origin/feature`; (2) If a teammate added commits, replay your work atop theirs with `git rebase origin/feature` and push normally; (3) If you rebased your own private branch, push with `--force-with-lease` so Git aborts if unseen upstream commits arrived since your last fetch.
- **Common Interview Mistake:** Reflexively running `git push --force`, which blindly clobbers a teammate's freshly pushed work without warning.

```bash
# Inspect upstream divergence first; rebase onto teammate work or safely lease-push
git fetch origin && git log --oneline --left-right HEAD...origin/feature
git rebase origin/feature && git push origin feature
# (Or if rewriting your own solo branch): git push --force-with-lease origin feature
```

### Scenario 7: Recovering Commits Overwritten by a Teammate's `git push --force`

**Interview Answer (Problem Summary):** Because Git is distributed, your local clone still possesses the exact commit objects and reflog history of `feature` (and `origin/feature`) prior to the overwrite! Inspect your local branch or **`git reflog show origin/feature`**, rebase or cherry-pick your overwritten commits onto the teammate's pushed tip, and push safely with `--force-with-lease`.

- **Root Cause:** Force-pushing rewrites the remote server's branch pointer, not your local `.git/objects/` database or your local `.git/logs/refs/remotes/origin/` tracking reflog.
- **Investigation & Resolution Steps:** (1) Avoid running destructive local resets; run `git fetch origin` and check `git reflog show origin/feature` (where `origin/feature@{1}` holds the pre-overwrite tip); (2) Identify your overwritten commit SHAs via `git log origin/feature..origin/feature@{1}`; (3) Cherry-pick or rebase those commits onto the new `origin/feature` and coordinate a push.
- **Common Interview Mistake:** Assuming a remote force-push permanently destroys commits everywhere when every developer who previously pulled holds a complete backup.

```bash
# Find pre-force-push remote tip in local tracking reflog and cherry-pick lost work
git reflog show origin/feature -n 5
git cherry-pick <lost-commit-sha> && git push --force-with-lease origin feature
```

### Scenario 8: File Added to `.gitignore` Still Shows Modified in `git status`

**Interview Answer (Problem Summary):** **[`.gitignore`](https://git-scm.com/docs/gitignore)** rules apply exclusively to **untracked** files; because `config/local.json` was already committed into `.git/index` earlier, Git continues tracking every edit. Remove it from the Git index *without* deleting the local file on disk using **`git rm --cached config/local.json`**, then commit.

- **Root Cause:** Once an entry exists inside `.git/index`, Git tracks changes to that path unconditionally and never consults `.gitignore` for it.
- **Investigation & Resolution Steps:** (1) Verify `config/local.json` is listed in `.gitignore`; (2) Run `git rm --cached config/local.json` to untrack it in `.git/index` while preserving your local workspace file; (3) Commit both `.gitignore` and the staged index removal. (Note: teammates pulling this commit should back up local uncommitted tweaks as Git removes the tracked path once on pull.)
- **Common Interview Mistake:** Running plain `git rm config/local.json` (without `--cached`), which deletes the physical config file from your working directory!

```bash
# Stop tracking an already-committed file while keeping the local copy on disk
echo "config/local.json" >> .gitignore
git rm --cached config/local.json
git commit -m "chore: stop tracking local config file"
```

### Scenario 9: Urgent Production P1 Hotfix Mid-Feature (`git stash` vs `git worktree`)

**Interview Answer (Problem Summary):** For a lightweight, quick fix, run **`git stash push -u -m "..."`** to shelve dirty tracked and untracked files cleanly while switching branches. For complex work where stashing would invalidate compiled artifacts, IDE indexes, or running test processes, create a parallel linked checkout using **[`git worktree add`](https://git-scm.com/docs/git-worktree)**.

- **Root Cause:** A standard working directory checks out only one `HEAD` at a time, whereas `git worktree` attaches a second independent working directory + `.git/index` directly to the exact same `.git/objects/` database without re-cloning.
- **Investigation & Resolution Steps:** *Option A (`stash`):* `git stash push -u -m "wip: billing"`, fix on `hotfix/p1`, return and `git stash pop`. *Option B (`worktree`):* `git worktree add ../app-hotfix -b hotfix/p1 origin/main`, fix and push inside `../app-hotfix` while your main feature folder stays untouched, then clean up with `git worktree remove ../app-hotfix`.
- **Common Interview Mistake:** Running plain `git stash` without `-u` (`--include-untracked`), leaving newly created untracked feature files behind in the hotfix working directory!

```bash
# Option A: Shelve tracked + untracked files | Option B: Isolated linked worktree
git stash push -u -m "wip: feature-x"
# OR keep feature workspace untouched and open hotfix in sibling directory:
git worktree add ../hotfix-p1 -b hotfix/p1 origin/main
```

### Scenario 10: Pinpointing a Regression Bug Across 400 Commits

**Interview Answer (Problem Summary):** Instead of inspecting 400 commits linearly, use **[`git bisect`](https://git-scm.com/docs/git-bisect)** to perform an automated **binary search** across the commit graph between the last known working tag (`good`) and `HEAD` (`bad`), isolating the exact offending commit in at most $\lceil \log_2(400) \rceil = 9$ steps!

- **Root Cause:** Binary search halves the suspect commit range on every iteration, turning hundreds of commits into single-digit checks—and `git bisect run` automates testing completely via script exit codes (`0` = good, `1..127` except `125` = bad, `125` = skip untestable commit).
- **Investigation & Resolution Steps:** (1) Start bisecting with `git bisect start HEAD v2.0.0`; (2) Either test manually (`git bisect good` / `git bisect bad`) or automate via `git bisect run ./repro_test.sh`; (3) Record the reported culprit commit SHA and return to your original branch with `git bisect reset`.
- **Common Interview Mistake:** Forgetting to run `git bisect reset` afterward, leaving the workspace stranded in a Detached `HEAD` state on the culprit commit!

```bash
# Binary-search 400 commits automatically (~9 runs) and restore HEAD afterward
git bisect start HEAD v2.0.0
git bisect run ./scripts/check_regression.sh
git bisect reset
```

### Scenario 11: Fixing a Bug 4 Commits Back (`HEAD~3`) Without Disturbing Newer Commits

**Interview Answer (Problem Summary):** Stage your bugfix and run **`git commit --fixup <target-sha>`**, followed by **`git rebase -i --autosquash <target-sha>~1`**. Git automatically moves the fixup commit directly beneath `HEAD~3`, melds the fix into that historical snapshot while keeping its original commit message, and cleanly replays the 3 newer commits on top.

- **Root Cause:** Because commits are immutable in a Merkle DAG, editing `HEAD~3` requires rewriting `HEAD~3` and replaying `HEAD~2..HEAD` onto the updated parent via interactive rebase.
- **Investigation & Resolution Steps:** (1) Confirm the branch is private/unpushed (`git log -5 --oneline` to grab `<target-sha>` of `HEAD~3`); (2) Stage only the fix (`git add <file>`) and run `git commit --fixup <target-sha>`; (3) Execute `GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash <target-sha>~1` to fold it in non-interactively (resolving conflicts only if the newer 3 commits touched the exact same lines).
- **Common Interview Mistake:** Passing `<target-sha>` instead of `<target-sha>~1` (its parent!) to `git rebase -i`, which excludes the target commit itself from the rebase todo list!

```bash
# Create targeted fixup commit for HEAD~3 and autosquash it cleanly into place
git add src/parser.py
git commit --fixup HEAD~3
git rebase -i --autosquash HEAD~4
```

### Scenario 12: Repeated Conflicts and `--ours` vs `--theirs` Confusion During `git rebase`

**Interview Answer (Problem Summary):** During `git rebase main`, **`--ours` and `--theirs` are flipped compared to `git merge`** because rebase first checks out **`main` as `HEAD` (`--ours`)** and replays your feature commits one by one as incoming patches (**`--theirs`**)! If conflicts spiral out of control, **`git rebase --abort`** immediately restores your exact pre-rebase branch state.

- **Root Cause:** Rebase works by detaching `HEAD` onto the target upstream (`main`) and cherry-picking each feature commit sequentially; at every conflict stop, `HEAD` (stage `2`, `--ours`) is the upstream base + already-replayed commits, while the commit currently being applied is stage `3` (`--theirs`).
- **Investigation & Resolution Steps:** (1) Run `git status` during rebase to see *which* commit is currently being replayed; (2) Remember `--ours` = `main` base and `--theirs` = your feature commit; (3) After editing conflict markers, run `git add <file>` and `git rebase --continue` (never `git commit`!), or run `git rebase --abort` to back out safely. Enable `git config rerere.enabled true` to avoid re-solving identical conflicts repeatedly.
- **Common Interview Mistake:** Running `git checkout --ours <file>` during a rebase thinking `--ours` keeps your feature branch changes, accidentally discarding your own feature code in favor of `main`!

```bash
# Safely abort a messy rebase, or keep your feature commit's version (--theirs!) during rebase
git rebase --abort
# During rebase conflict: stage resolved file and continue
git add src/app.py && git rebase --continue
```

### Scenario 13: Applying One Specific Bugfix Commit from `develop` to `release/2.1`

**Interview Answer (Problem Summary):** Switch to `release/2.1` and run **[`git cherry-pick -x <commit-sha>`](https://git-scm.com/docs/git-cherry-pick)**. Git extracts only the 3-way diff introduced by that single commit on `develop` and applies it as a brand-new commit atop `release/2.1` without dragging along any unshipped features from `develop`.

- **Root Cause:** Merging `develop` into `release/2.1` merges the entire ancestor graph up to `develop`'s tip, whereas `cherry-pick` computes the patch between `<commit-sha>~1` and `<commit-sha>` in isolation.
- **Investigation & Resolution Steps:** (1) Ensure the bugfix on `develop` was committed atomically (`git show <commit-sha>`); (2) Switch to `release/2.1` (`git switch release/2.1 && git pull`); (3) Run `git cherry-pick -x <commit-sha>` so `-x` appends `(cherry picked from commit <sha>)` to the commit message for clear cross-branch traceability.
- **Common Interview Mistake:** Cherry-picking a sprawling commit that mixed refactoring and feature work with the bugfix, causing massive merge conflicts on `release/2.1`.

```bash
# Apply a single isolated bugfix commit onto release/2.1 with provenance trailer (-x)
git switch release/2.1
git cherry-pick -x 9f8e7d6
```

### Scenario 14: Restoring an Unpushed Branch Deleted with `git branch -D`

**Interview Answer (Problem Summary):** Deleting a local branch with `git branch -D feature/payments` only removes the `.git/refs/heads/feature/payments` pointer file—every commit you made on that branch still lives inside `.git/objects/`! Grab the branch's last commit SHA from the deletion terminal output or **`git reflog`** and run **`git branch feature/payments <sha>`**.

- **Root Cause:** Branches in Git are zero-cost movable pointers to commits; deleting a ref never deletes underlying commits until reflogs expire (30 days) and `git gc` prunes unreachable objects.
- **Investigation & Resolution Steps:** (1) If the terminal is still open, copy the hash printed in `Deleted branch feature/payments (was 4d5e6f7)`; (2) Otherwise, search `git reflog` (or `git log --walk-reflogs --grep="payments"`) for the last commit made on `feature/payments`; (3) Recreate and check out the branch instantly with `git switch -c feature/payments <sha>`.
- **Common Interview Mistake:** Thinking `-D` (`--delete --force`) purges unmerged commit objects from disk immediately rather than merely bypassing the unmerged-ref safety warning.

```bash
# Search HEAD reflog for the deleted branch's tip SHA and recreate the branch
git reflog | grep -i "payments"
git switch -c feature/payments 4d5e6f7
```

### Scenario 15: Diagnosing and Fixing a 3-GB `.git` Folder When Source Code Is 25 MB

**Interview Answer (Problem Summary):** Large binary files (archives, datasets, build artifacts, or videos) were committed in the past and later deleted with `git rm`, leaving multi-gigabyte blobs permanently packed inside `.git/objects/pack/`. Identify the largest blobs across history using `git rev-list --objects --all | git cat-file --batch-check`, strip them with **`git filter-repo`**, and track future binaries via **Git LFS**.

- **Root Cause:** Every historical snapshot stays inside `.git/objects/` forever so Git can check out any old commit; binary files compress poorly with packfile deltas, compounding bloat on every historical edit.
- **Investigation & Resolution Steps:** (1) Run `git count-objects -vH` to inspect `size-pack`; (2) List the top 10 biggest historical blobs across all branches using `rev-list` + `cat-file --batch-check`; (3) Purge oversized historical artifacts using `git filter-repo --strip-blobs-bigger-than 20M` (or migrate needed binaries with `git lfs migrate import`) and force-push after team coordination.
- **Common Interview Mistake:** Running `git gc --aggressive` expecting `.git` to shrink when the giant blobs are still *reachable* from historical commits on `main`!

```bash
# Diagnose the 10 largest blobs in Git history, then strip historical blobs > 20 MB
git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectname) %(objectsize) %(rest)' \
  | awk '/^blob/ {print $3, $4}' | sort -nr | head -n 10
git filter-repo --strip-blobs-bigger-than 20M
```

### Scenario 16: `git diff` Shows Every Single Line Changed (`^M`) Across Windows/Linux Teams

**Interview Answer (Problem Summary):** A tool or OS editor converted line endings between **`LF` (`\n`)** and **`CRLF` (`\r\n`)**, making Git see every line terminator as modified (`^M`). Fix this permanently at the repository level—not via fragile per-developer global configs—by committing a **[`.gitattributes`](https://git-scm.com/docs/gitattributes)** file with `* text=auto` and running **`git add --renormalize .`**.

- **Root Cause:** Without `.gitattributes`, developers rely on inconsistent local `core.autocrlf` configs, allowing raw `CRLF` bytes to get committed directly into repository blobs.
- **Investigation & Resolution Steps:** (1) Confirm whitespace-only noise by running `git diff -w` (or `--ignore-cr-at-eol`), which will show only the 1 real edited line; (2) Commit `* text=auto` (plus explicit `*.sh text eol=lf` and `*.bat text eol=crlf`) in `.gitattributes` so Git always normalizes text blobs to `LF` inside `.git/objects/`; (3) Run `git add --renormalize .` once to clean existing CRLF blobs.
- **Common Interview Mistake:** Asking every developer to tweak `git config core.autocrlf` manually on every laptop instead of enforcing normalization deterministically via tracked `.gitattributes`.

```bash
# Confirm only line endings changed, then enforce repo-wide LF normalization
git diff --ignore-cr-at-eol
printf "* text=auto\n*.sh text eol=lf\n" > .gitattributes
git add --renormalize . && git commit -m "chore: normalize repository line endings"
```

### Scenario 17: Staging Only 2 Bugfix Lines While Leaving 30 Debug Lines Unstaged in the Same File

**Interview Answer (Problem Summary):** Use interactive patch staging via **[`git add -p service.py`](https://git-scm.com/docs/git-add#Documentation/git-add.txt--p)** (`--patch`). Git breaks modifications inside `service.py` into independent diff hunks so you can stage only the 2 bugfix lines into `.git/index` while keeping all 30 debug lines untouched in your working directory!

- **Root Cause:** Git's `.git/index` stages content snapshots (`blobs`) independently of the working tree file—meaning a single file can simultaneously have staged changes (`git diff --staged`) and separate unstaged changes (`git diff`).
- **Investigation & Resolution Steps:** (1) Run `git add -p service.py`; (2) At each prompt, press `y` to stage the bugfix hunk, `n` to skip debug hunks, `s` to split a large hunk into smaller hunks, or `e` to edit lines manually if a debug print sits right next to the fix; (3) Verify strictly the 2 lines are staged via `git diff --staged`, then run `git commit` (without `-a`!).
- **Common Interview Mistake:** Staging with `git add -p` and then running `git commit -am "..."`, where `-a` immediately stages all 30 skipped debug lines right into the commit!

```bash
# Interactively stage specific hunks, verify clean staged diff, and commit (NO -a flag!)
git add -p service.py
git diff --staged
git commit -m "fix: handle null response in service.py"
```

### Scenario 18: Re-Merging a Feature Branch After Previously Reverting Its Merge on `main`

**Interview Answer (Problem Summary):** When you previously ran `git revert -m 1 <merge-sha>` on `main`, Git reversed the *content changes* but kept the original merge commit in `main`'s commit ancestry—so a later `git merge feature` thinks all earlier feature commits are *already merged* and brings in only post-revert commits! Fix this by **reverting the revert commit** (`git revert <revert-sha>`) or rebasing `feature` (`git rebase --no-ff`) to assign fresh commit SHAs.

- **Root Cause:** `git merge` computes a 3-way merge using the **lowest common ancestor (`git merge-base`)** in the DAG; because `main` already descends from the original feature commits via `<merge-sha>`, `merge-base` skips every commit prior to that merge.
- **Investigation & Resolution Steps:** (1) Locate the earlier revert commit SHA on `main` (`git log --grep="Revert" main`); (2) On `feature` (after merging latest `main`) or on an integration branch, run `git revert <revert-sha>` to explicitly restore the reverted feature lines, then merge `feature` with its follow-up bugfix commits into `main`.
- **Common Interview Mistake:** Expecting `git merge feature` to re-apply old commits based on file differences, forgetting that 3-way merge relies strictly on DAG ancestry + tips, not commit-by-commit replay.

```bash
# Restore previously reverted merge changes ("revert the revert"), then merge new fixes
git switch feature && git merge main
git revert <revert-commit-sha>
git switch main && git merge feature
```

### Scenario 19: Parent Repository Breaks After `git pull` Due to Outdated or Empty Submodule

**Interview Answer (Problem Summary):** By default, `git pull` updates the parent repository's `160000` gitlink pointer, **not** the checked-out files inside submodule directories! Run **`git submodule update --init --recursive`** to initialize and check out the exact submodule commit SHA pinned by the parent repo, and set `submodule.recurse=true` to automate future pulls.

- **Root Cause:** Submodules maintain separate object stores and working trees; Git leaves submodule checkouts untouched during `pull`/`switch` by default to avoid unexpectedly overwriting uncommitted work inside submodules.
- **Investigation & Resolution Steps:** (1) Run `git status` or `git submodule status`—a `+` prefix indicates the checked-out submodule SHA differs from the parent's pinned SHA, while `-` indicates an uninitialized empty submodule; (2) Run `git submodule sync --recursive` (in case `.gitmodules` URLs changed) followed by `git submodule update --init --recursive`; (3) Configure `git config submodule.recurse true` for seamless daily pulls.
- **Common Interview Mistake:** Running `git add <submodule>` when `git status` shows `modified: libs/sub (new commits)` right after `git pull`, which accidentally stages the *old* stale submodule SHA back over your teammate's update!

```bash
# Sync submodule URLs, checkout exact pinned commits, and automate future git pulls
git submodule sync --recursive
git submodule update --init --recursive
git config submodule.recurse true
```

### Scenario 20: Rewriting Personal Email to Corporate Email Across the Last 5 Unpushed Commits

**Interview Answer (Problem Summary):** First update your repository configuration (`git config user.email "you@company.com"`), then run **`git rebase HEAD~5 --exec "git commit --amend --reset-author --no-edit"`**. Git automatically walks through all 5 unpushed commits sequentially and updates both Author and Committer identities cleanly without changing code or commit messages.

- **Root Cause:** `git commit --amend --reset-author` updates only `HEAD` (1 commit); chaining it inside `git rebase --exec` applies that exact operation programmatically across an entire range of unpushed commits.
- **Investigation & Resolution Steps:** (1) Confirm none of the 5 commits have been pushed to a shared branch (`git log @{u}..HEAD`); (2) Set the correct repository identity via `git config user.name "..."` and `git config user.email "you@company.com"`; (3) Run `git rebase HEAD~5 --exec "git commit --amend --reset-author --no-edit"` and verify all 5 commits with `git log -5 --format=fuller`.
- **Common Interview Mistake:** Running `git config user.email` and expecting past commits to update automatically, or running `--amend --reset-author` once without `rebase` and fixing only the very last commit (`HEAD`) while leaving commits 2–5 with the personal email!

```bash
# Set corporate email for this repo and rewrite Author/Committer on last 5 unpushed commits
git config user.email "engineer@company.com"
git rebase HEAD~5 --exec "git commit --amend --reset-author --no-edit"
git log -5 --pretty="format:%h %an <%ae> - %s"
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 15. Git Internals & Plumbing](./15_Git_Internals_and_Plumbing.md) | [➡️ Next: 17. Important Git Commands Reference](./17_Important_Git_Commands_Reference.md)

</div>

</div>
