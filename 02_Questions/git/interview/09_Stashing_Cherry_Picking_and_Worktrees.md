<div align="center">

# 09. Stashing, Cherry-Picking and Worktrees — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 08. Remotes, Fetch, Pull & Push](./08_Remotes_Fetching_Pulling_and_Pushing.md) | [➡️ Next: 10. History, Logs, Diff, Blame & Bisect](./10_History_Logs_Diff_Blame_and_Bisect.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Git Stash Fundamentals** | `git stash push -m`, `refs/stash` internal commit structure, `git stash list`, `git stash show -p` |
| **Untracked & Partial Stashing** | Untracked (`-u`) vs ignored (`-a`) files, interactive hunk stashing (`-p`), `--keep-index` |
| **Restoring & Cleaning Stashes** | `git stash pop` vs `git stash apply` (conflict behavior), `git stash branch`, `drop`, `clear` |
| **Cherry-Picking Commits** | `git cherry-pick`, new commit SHA creation, `-x` provenance, `-n` (`--no-commit`), ranges (`A^..B`), conflict resolution & pitfalls |
| **Git Worktrees** | `git worktree add`, `list`, `remove`, `prune`, shared `.git` architecture, branch checkout locking, worktrees vs stashing |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is `git stash` and why is it used?
**[`git stash`](https://git-scm.com/docs/git-stash)** temporarily shelves uncommitted modifications in your working tree and staging area onto a local LIFO stack, reverting your workspace to a clean `HEAD` state so you can switch branches safely.

### Q2. Where does Git store stashed changes internally?
Git stores the latest stash reference in `.git/refs/stash` and maintains older stash entries (`stash@{0}`, `stash@{1}`, etc.) inside the stash **reflog** at `.git/logs/refs/stash`.

### Q3. What is the difference between `git stash pop` and `git stash apply`?
**[`git stash apply`](https://git-scm.com/docs/git-stash#Documentation/git-stash.txt-apply--index-q--quietltstashgt)** replays the stashed changes onto your working tree while keeping the stash in the stack, whereas **`git stash pop`** applies the changes and immediately deletes the stash entry if no conflicts occur.

### Q4. What does `git cherry-pick` do?
**[`git cherry-pick`](https://git-scm.com/docs/git-cherry-pick)** extracts the diff patch introduced by one or more existing commits on another branch and replays those exact changes as brand-new commits onto your current `HEAD`.

### Q5. Does `git cherry-pick` keep the original commit SHA?
No; although `git cherry-pick` preserves the original author name, author timestamp, and commit message, it writes a **new commit SHA** because the parent commit pointer and committer timestamp change.

### Q6. What is a `git worktree`?
**[`git worktree`](https://git-scm.com/docs/git-worktree)** lets you attach multiple independent working directories to a single local Git repository, allowing you to check out and work on different branches simultaneously without cloning again or stashing.

### Q7. Can two linked Git worktrees check out the exact same branch at the same time?
No; Git refuses to check out an already active branch in a second worktree (unless detached) so two working directories cannot advance or corrupt the same branch reference concurrently.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. How do you create a named stash, view the stash stack, and inspect a stash's contents before restoring it?

**Answer:** Use **[`git stash push -m "message"`](https://git-scm.com/docs/git-stash)** to save dirty changes with context, `git stash list` to view the stack, and `git stash show -p` to inspect the full diff patch before applying.

- **Detailed Explanation:** Without `-m`, Git auto-generates a generic `WIP on <branch>: <commit>` label that becomes hard to distinguish once multiple stashes accumulate. Running `git stash show` alone prints only a diffstat summary, whereas adding `-p` (`--patch`) renders the exact line-by-line diff stored inside `stash@{n}`.
- **Interviewer Expectation:** Using modern `git stash push -m` over legacy `git stash save` and inspecting patches with `show -p`.
- **Common Mistake:** Using deprecated `git stash save`, which cannot accept pathspecs cleanly like `git stash push` does.

```bash
git stash push -m "WIP: refactor token parser"
git stash list
git stash show -p stash@{0}
```

### Q9. Why does `git stash` ignore newly created files by default, and how do `-u` and `-a` change this?

**Answer:** By default, **[`git stash`](https://git-scm.com/docs/git-stash)** only shelves modifications to **tracked** files (staged and unstaged). Passing `-u` (`--include-untracked`) also stashes untracked files, while `-a` (`--all`) stashes tracked, untracked, and `.gitignore`-excluded files together.

- **Detailed Explanation:** Git leaves untracked files untouched by default so temporary scratch files stay visible unless explicitly requested. When `-u` or `-a` is passed, Git records those extra files in an additional parent commit attached to the stash entry and runs an internal `git clean` to remove them from the working directory.
- **Interviewer Expectation:** Distinguishing tracked-only default behavior from `-u` (untracked) and `-a` (ignored build/env files).
- **Common Mistake:** Running plain `git stash`, switching branches, and accidentally carrying untracked new source files into the target branch.

```bash
# Stash modified tracked files plus newly created untracked files
git stash push -u -m "WIP: new auth middleware and routes"
```

### Q10. How do `git stash drop` and `git stash clear` differ in risk and usage?

**Answer:** **[`git stash drop stash@{n}`](https://git-scm.com/docs/git-stash)** removes a single targeted stash entry from the reflog stack, whereas **`git stash clear`** permanently purges every stash entry in `.git/refs/stash` at once.

- **Detailed Explanation:** When you drop `stash@{1}`, lower entries shift their index numbers upward (`stash@{2}` becomes `stash@{1}`). Because `git stash clear` wipes the entire stash reflog immediately without confirmation, dropped entries become unreachable dangling commits subject to garbage collection.
- **Interviewer Expectation:** Knowing index shifting after `drop` and recognizing the destructive blast radius of `clear`.
- **Common Mistake:** Running `git stash drop` twice with the same index number without realizing remaining stash indices renumbered after the first drop.

```bash
git stash drop stash@{1}   # Delete one specific stash entry
git stash clear            # Wipe the entire stash stack
```

### Q11. How do you copy a specific bugfix commit onto your current branch with `git cherry-pick`, and why use `-x`?

**Answer:** Check out the target branch and run **[`git cherry-pick -x <commit-sha>`](https://git-scm.com/docs/git-cherry-pick)** to apply that single commit's diff onto `HEAD` while appending `(cherry picked from commit <sha>)` to the commit message.

- **Detailed Explanation:** Git computes a 3-way merge between the picked commit, its parent, and your current `HEAD`. Including `-x` leaves an explicit audit trail linking the new commit SHA back to its source commit, which is essential when backporting production fixes to release branches.
- **Interviewer Expectation:** Explaining patch replay onto `HEAD` and recommending `-x` for traceability on release/hotfix branches.
- **Common Mistake:** Passing `-x` on private local topic commits where the original commit SHA will soon be rewritten or discarded, leaving dead references in commit logs.

```bash
git switch release/1.2
git cherry-pick -x a1b2c3d
```

### Q12. How do you create, inspect, and remove a secondary working directory using `git worktree`?

**Answer:** Run **[`git worktree add <path> <branch>`](https://git-scm.com/docs/git-worktree)** to check out another branch into a separate folder, `git worktree list` to audit active checkouts, and `git worktree remove <path>` to delete it cleanly.

- **Detailed Explanation:** Placing the new worktree in a sibling directory (such as `../repo-hotfix`) keeps it outside the main repository's working tree so Git never sees it as untracked files. Adding `-b <new-branch>` to `git worktree add` creates and checks out a new branch in one step.
- **Interviewer Expectation:** Placing worktrees outside the main working folder and cleaning up with `git worktree remove`.
- **Common Mistake:** Creating a worktree *inside* the main repository folder without ignoring it, polluting `git status` with nested untracked directories.

```bash
git worktree add -b hotfix/null-check ../app-hotfix main
git worktree list
git worktree remove ../app-hotfix
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. What happens internally if `git stash pop` hits a merge conflict, and how does `--index` affect restoration?

**Answer:** If **[`git stash pop`](https://git-scm.com/docs/git-stash)** encounters a merge conflict while replaying changes onto your working tree, Git **aborts the drop step** and leaves `stash@{0}` intact in the stash list so you cannot lose data.

- **Detailed Explanation:** Also, by default neither `pop` nor `apply` restores your previous staging separation—changes that were staged before stashing come back unstaged unless you pass `--index`. After resolving a `pop` conflict manually, you must run `git stash drop` yourself because Git preserved the stash entry on failure.
- **Interviewer Expectation:** Knowing `pop` retains the stash on conflict and `--index` is required to preserve staged vs unstaged state.
- **Common Mistake:** Forgetting that `stash@{0}` remained on the stack after a conflicted `pop` and accidentally re-popping it later.

```bash
# Restore both working tree edits AND original staged state
git stash pop --index
```

### Q14. How do you stash only selected changes interactively using `-p` or test staged code cleanly with `--keep-index`?

**Answer:** Use **[`git stash push -p`](https://git-scm.com/docs/git-stash)** (`--patch`) to interactively choose individual diff hunks (`y`/`n`/`s`) to shelve, or use `git stash push --keep-index` to stash unstaged edits while leaving staged changes untouched in the working tree.

- **Detailed Explanation:** Interactive patch stashing is ideal when two unrelated fixes are mixed in the same file and you want to shelve one while committing the other. Meanwhile, `--keep-index` lets you verify that your staged changes compile and pass local checks in isolation without interference from half-finished unstaged edits.
- **Interviewer Expectation:** Practical command of hunk-level partial stashing (`-p`) and isolated index verification (`--keep-index`).
- **Common Mistake:** Committing staged files without testing them without unstaged working-tree edits, resulting in broken partial commits.

```bash
git stash push -p -m "Shelve experimental logging hunks"
git stash push --keep-index -u
```

### Q15. When should you use `git stash branch <branchname>` instead of `git stash pop`?

**Answer:** Use **[`git stash branch <branchname> [stash]`](https://git-scm.com/docs/git-stash#Documentation/git-stash.txt-branchltbranchnamegtltstashgt)** when the branch has diverged significantly since you created the stash and `git stash pop` would trigger heavy merge conflicts.

- **Detailed Explanation:** `git stash branch` creates and checks out a new branch starting at the **exact commit (`HEAD`) that was active when the stash was recorded**, replays both working-tree and `--index` staged changes cleanly without conflicts, and drops the stash entry automatically. You can then commit cleanly and merge or rebase normally.
- **Interviewer Expectation:** Explaining that branching from the stash's original base commit guarantees a conflict-free apply.
- **Common Mistake:** Fighting complex conflict markers in an uncommitted dirty working tree instead of converting the stash into a proper branch first.

```bash
# Recreate a branch at the stash's original base commit and pop cleanly
git stash branch feat/recovered-parser stash@{0}
```

### Q16. How do you cherry-pick a contiguous range of commits, and what does `--no-commit` (`-n`) do?

**Answer:** Pass `A..B` to **[`git cherry-pick`](https://git-scm.com/docs/git-cherry-pick)** to replay commits after `A` through `B`, or use **`A^..B`** to include commit `A` itself; adding `-n` (`--no-commit`) stages all picked changes into the index and working tree without creating commits.

- **Detailed Explanation:** Because standard Git two-dot range `A..B` excludes the starting boundary `A`, writing `A^..B` (or `A~1..B`) is required when `A` is the first commit you want copied. Combining ranges with `-n` lets you squash several cherry-picked bugfix commits into a single consolidated commit on the target branch.
- **Interviewer Expectation:** Remembering `A..B` is left-exclusive (`A^..B` includes `A`) and knowing `-n` stages changes for manual squashing/editing.
- **Common Mistake:** Running `git cherry-pick A..B` expecting commit `A` to be included, silently dropping the first commit in the series.

```bash
# Replay commits from a1b2c3d (inclusive) through f4e5d6c onto HEAD
git cherry-pick a1b2c3d^..f4e5d6c
```

### Q17. How do you handle merge conflicts during a multi-commit `git cherry-pick` sequence?

**Answer:** When a conflict pauses **[`git cherry-pick`](https://git-scm.com/docs/git-cherry-pick)**, Git records sequencer state in `.git/sequencer` and `.git/CHERRY_PICK_HEAD`; resolve the conflicted files, `git add` them, and run `git cherry-pick --continue` (or abort with `--abort`).

- **Detailed Explanation:** If the commit you are cherry-picking turns out to have already been applied upstream—resulting in an empty diff after conflict resolution—run `git cherry-pick --skip` to bypass that redundant commit and continue replaying the rest of the sequence. `--abort` rewinds `HEAD` back to where the sequence began.
- **Interviewer Expectation:** Knowing all three sequencer controls (`--continue`, `--skip`, `--abort`) and staging resolved files before continuing.
- **Common Mistake:** Running `git commit` manually during a multi-commit cherry-pick instead of `git cherry-pick --continue`, stranding remaining queued commits.

```bash
git add src/handler.c
git cherry-pick --continue   # Or: git cherry-pick --abort
```

### Q18. Why are Git worktrees superior to `git stash` when handling urgent hotfixes or reviewing teammate branches?

**Answer:** **[`git worktree`](https://git-scm.com/docs/git-worktree)** gives the hotfix or review branch its own isolated filesystem directory, leaving your main workspace's uncommitted edits, untracked files, build caches, and running processes completely undisturbed.

- **Detailed Explanation:** Switching branches with `git stash` in a single directory alters file modification timestamps (forcing slow full rebuilds in compiled languages), risks untracked artifact collisions, and interrupts running dev servers or test suites. With a second worktree, both branches coexist simultaneously on disk while sharing instant access to the same local commits.
- **Interviewer Expectation:** Highlighting preserved build caches, uninterrupted editor/server state, and zero stash-conflict risk.
- **Common Mistake:** Cloning the entire multi-gigabyte repository a second time instead of creating an instant, zero-network linked worktree.

```bash
# Review a colleague's branch in a side directory without touching current work
git worktree add --detach ../pr-review origin/feat/payment-v2
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q19. Describe the internal Git object graph of a stash entry stored at `refs/stash`.

**Answer:** Internally, a **[`git stash`](https://git-scm.com/docs/git-stash)** entry is not a special object type—it is a standard **multi-parent commit object** (`w` commit) whose first parent is `HEAD`, second parent (`i`) snapshots the staged index, and optional third parent (`u`) snapshots untracked files.

- **Detailed Explanation:** Because a single commit tree can only represent one snapshot, Git constructs a synthetic merge commit at `refs/stash`: parent `1` points to the base `HEAD` commit, parent `2` holds the staged index tree, parent `3` (created only with `-u` or `-a`) holds untracked/ignored blobs, and the top-level stash commit tree itself holds the final working-tree state.
- **Interviewer Expectation:** Articulating the 2-parent (or 3-parent with `-u`/`-a`) commit DAG structure behind `refs/stash`.
- **Common Mistake:** Assuming stashes are stored as raw `.patch` text files inside `.git/` rather than true DAG commit/tree/blob objects.

```bash
# Visualize the 2- or 3-parent internal commit graph of stash@{0}
git log --oneline --graph stash@{0} -n 4
```

### Q20. What repository history problems arise from repeatedly cherry-picking between two branches that eventually merge?

**Answer:** Cherry-picking creates **duplicate commits with distinct SHAs** on both branches; if those branches later merge and either side further modified the same lines, Git's 3-way merge often triggers spurious conflicts and clutters `git log` with duplicate entries.

- **Detailed Explanation:** If both patches remain byte-for-byte identical, Git's `ort` merge strategy usually skips the identical hunk silently, though both commit SHAs permanently remain in history. You can audit equivalent vs truly unique patches across symmetric branch histories using **[`git log --cherry-mark --oneline A...B`](https://git-scm.com/docs/git-log)**, which marks patch-equivalent commits with `=` via `git patch-id`.
- **Interviewer Expectation:** Explaining duplicate commit SHAs, downstream conflict amplification, and patch-equivalence detection (`--cherry-mark` / `patch-id`).
- **Common Mistake:** Using `git cherry-pick` routinely instead of `git merge` for ongoing integration between two active feature branches.

```bash
# Identify patch-equivalent (=) vs unique (+) commits between branches
git log --left-right --cherry-mark --oneline main...release/2.0
```

### Q21. How do linked Git worktrees share `.git` internals without corrupting each other's `HEAD` or staging area?

**Answer:** A linked **[`git worktree`](https://git-scm.com/docs/git-worktree)** contains a lightweight `.git` **plain-text file** (not a directory) pointing to `.git/worktrees/<name>` inside the main repository, isolating per-worktree state (`HEAD`, `index`, `logs/HEAD`) while sharing `objects/`, `refs/`, and `config`.

- **Detailed Explanation:** Because `refs/heads/*` and `objects/` are shared across all worktrees, committing on a branch in one worktree is immediately visible to `git log` in every other worktree without fetching. Meanwhile, Git checks every `.git/worktrees/*/HEAD` before `git switch` to enforce single-branch checkout locking across all worktrees.
- **Interviewer Expectation:** Distinguishing shared repository storage (`objects`, `refs`) from per-worktree state (`HEAD`, `index`, `.git` gitdir file).
- **Common Mistake:** Enabling worktree-specific configs in `.git/config` globally without `extensions.worktreeConfig` (`git config --worktree`).

```bash
# Inspect the gitdir pointer file inside a linked worktree
cat ../app-hotfix/.git
```

### Q22. What happens if you delete a linked worktree folder with `rm -rf` instead of `git worktree remove`, and how do `prune` and `lock` work?

**Answer:** Deleting a worktree folder manually with `rm -rf` leaves orphaned administrative files inside `.git/worktrees/<name>`, keeping that branch **locked** against checkout elsewhere until you clean stale metadata with **[`git worktree prune`](https://git-scm.com/docs/git-worktree)**.

- **Detailed Explanation:** Git periodically prunes missing worktrees after `gc.worktreePruneExpire` (default 3 months), or immediately when you run `git worktree prune`. Conversely, if a worktree resides on a removable drive or network mount that is temporarily unplugged, running `git worktree lock <path>` prevents `prune` from mistakenly deleting its metadata while offline.
- **Interviewer Expectation:** Connecting manual directory deletion to locked branches, `git worktree prune` cleanup, and `git worktree lock` for removable media.
- **Common Mistake:** Being unable to `git switch` to a branch after deleting its folder via OS file explorer because `.git/worktrees/<id>` wasn't pruned.

```bash
git worktree prune -v
git worktree lock --reason "External SSD unmounted" /mnt/ssd/worktree
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. Scenario: A developer accidentally ran `git stash drop` on uncommitted work they spent all afternoon writing. Can it be recovered, and how?

**Answer:** Yes—because a stash is a real Git commit object, dropping it only removes its reflog entry while leaving the unreachable commit in `.git/objects` until garbage collection (`git gc`) expires it, allowing recovery via **[`git fsck`](https://git-scm.com/docs/git-fsck)** and `git stash apply <sha>`.

- **Detailed Explanation:** Run `git fsck --no-reflog` to list unreachable commits, filter them with `git log --oneline --grep="WIP on"` (or inspect commit trees with `git show`), locate the exact dropped stash commit SHA, and restore it directly into your working tree or onto a new branch with `git stash branch recovered <sha>`.
- **Interviewer Expectation:** Knowing dropped stashes become unreachable commits recoverable via `git fsck --no-reflog` before `gc` runs.
- **Common Mistake:** Checking `git reflog` (`HEAD` reflog) for a dropped stash—stashes never move `HEAD`, so dropped stashes do not appear in `HEAD`'s reflog.

```bash
# Find unreachable dangling stash commits and restore the matching SHA
git fsck --no-reflog | awk '/dangling commit/ {print $3}' | xargs git log --oneline --no-walk --grep="WIP"
git stash branch feat/recovered <dangling-stash-sha>
```

### Q24. Scenario: You started coding a new feature directly on `main` (with both modified tracked files and new untracked files) when an urgent production hotfix arrives. How do you handle both cleanly?

**Answer:** Switch your in-progress work off `main` onto a new feature branch (`git switch -c feat/wip` and commit or `git stash push -u`), reset `main`, or even better, spawn an isolated hotfix directory via **[`git worktree add -b hotfix/prod ../hotfix origin/main`](https://git-scm.com/docs/git-worktree)**.

- **Detailed Explanation:** If `main` has no new commits yet, `git switch -c feat/wip` carries both tracked edits and untracked files directly onto `feat/wip` without stashing; you can then leave `feat/wip` untouched in your editor and create a separate `git worktree` from `origin/main` to fix, test, and push the production hotfix immediately.
- **Interviewer Expectation:** Combining `git switch -c` or `git stash push -u` with `git worktree` to isolate urgent hotfixes safely.
- **Common Mistake:** Running plain `git stash` without `-u`, causing newly created feature files to leak straight into the emergency production hotfix commit.

```bash
git switch -c feat/wip
git worktree add -b hotfix/urgent-auth ../app-hotfix origin/main
```

### Q25. Scenario: You try to cherry-pick a merge commit onto a release branch and Git errors with `commit ... is a merge but no -m option was given`. Why did it fail and how do you proceed?

**Answer:** A merge commit has **two (or more) parent commits**, so **[`git cherry-pick`](https://git-scm.com/docs/git-cherry-pick)** cannot automatically know which parent represents the target mainline baseline versus the merged feature branch unless you pass `-m 1` (`--mainline 1`).

- **Detailed Explanation:** Inspect the merge commit with `git show <merge-sha>` to examine its `Merge: <parent1> <parent2>` header. Almost always, parent `1` is the branch that was merged *into* (e.g., `main`) and parent `2` is the feature branch tip, so `git cherry-pick -m 1 -x <merge-sha>` computes the exact cumulative diff introduced by the feature branch.
- **Interviewer Expectation:** Explaining multi-parent ambiguity on merge commits and verifying parent order before passing `-m 1`.
- **Common Mistake:** Guessing `-m 2` blindly, which inverts the baseline and attempts to replay all unrelated `main` changes instead of the feature changes.

```bash
git show --summary e7f8a9b          # Verify Merge: <parent1> <parent2>
git cherry-pick -m 1 -x e7f8a9b
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Are `git stash` entries pushed to remote repositories during `git push`?

**Answer:** No; **[`git stash`](https://git-scm.com/docs/git-stash)** entries live strictly inside your local `.git/refs/stash` and its local reflog, and standard `git push` or `git clone` operations never transfer them to remote servers.

- **Detailed Explanation:** Because stashes represent temporary, unreviewed local scratch states, Git intentionally keeps `refs/stash` out of default remote refspecs. If you need to back up unfinished work to a remote or hand it off to a teammate on another machine, convert it to a WIP branch (`git stash branch wip/handoff`) and push that branch normally.
- **Interviewer Expectation:** Stating clearly that stashes are strictly local-only references and recommending WIP branches for cross-machine sharing.
- **Common Mistake:** Deleting a local repository directory assuming `git push --all` backed up local stashes (`--all` only pushes `refs/heads/*`).

```bash
# Convert a local stash into a pushable WIP branch for another machine
git stash branch wip/laptop-transfer stash@{0}
git push -u origin wip/laptop-transfer
```

### Q27. When should you use `git cherry-pick` instead of `git merge` or `git rebase`?

**Answer:** Use **[`git cherry-pick`](https://git-scm.com/docs/git-cherry-pick)** selectively when you need **only specific isolated commits** (such as backporting a security fix from `main` to `release/1.x` or salvaging one good commit from an abandoned branch) without bringing along every preceding commit on that branch.

- **Detailed Explanation:** `git merge` and `git rebase` operate on entire branch lineages—merging `main` into `release/1.x` would pull every unstable next-version feature into an older maintenance release. Cherry-picking surgically extracts just the targeted commit diff while leaving the rest of the source branch unmerged.
- **Interviewer Expectation:** Framing `cherry-pick` as a surgical exception tool (hotfix backports, commit salvage) rather than a replacement for normal branch merges.
- **Common Mistake:** Cherry-picking dozens of interdependent feature commits one by one instead of merging or rebasing the topic branch properly.

```bash
# Backport a single security patch onto an older maintenance release branch
git switch release/1.4
git cherry-pick -x 9c8b7a6
```

### Q28. Does `git worktree add` duplicate `.git/objects` disk space like running a second `git clone`?

**Answer:** No; **[`git worktree add`](https://git-scm.com/docs/git-worktree)** shares the exact same `.git/objects` packfiles and loose objects on disk with your main repository, consuming disk space only for the checked-out working tree files and a tiny index file.

- **Detailed Explanation:** In a repository with 5 GB of historical packfiles and 80 MB of current source files, a second `git clone` over HTTPS copies all 5 GB again and requires separate `git fetch` calls, whereas a linked worktree takes ~80 MB instantly with zero network traffic and shares every fetch automatically.
- **Interviewer Expectation:** Contrasting shared object storage + single `git fetch` in worktrees against duplicated packfiles in separate clones.
- **Common Mistake:** Running `git gc` or `rm -rf` on the *main* repository directory while linked worktrees still depend on its `.git/objects` database.

```bash
# Check all worktrees sharing the current repository's object database
git worktree list --porcelain
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 08. Remotes, Fetch, Pull & Push](./08_Remotes_Fetching_Pulling_and_Pushing.md) | [➡️ Next: 10. History, Logs, Diff, Blame & Bisect](./10_History_Logs_Diff_Blame_and_Bisect.md)

</div>

</div>
