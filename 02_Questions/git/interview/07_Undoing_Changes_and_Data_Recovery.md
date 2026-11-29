<div align="center">

# 07. Undoing Changes and Data Recovery — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 06. Merge Conflicts & Resolution](./06_Merge_Conflicts_and_Resolution.md) | [➡️ Next: 08. Remotes, Fetching, Pulling & Pushing](./08_Remotes_Fetching_Pulling_and_Pushing.md)

</div>

---

<div align="justify">

## 📊 Topic Classification

| Category | Subtopics Covered |
|:---|:---|
| **`git reset` & The Three Trees** | `--soft`, `--mixed` (default), and `--hard` effects on `HEAD`, Index, and Working Tree |
| **Safe Public Undo (`git revert`)** | `git reset` vs `git revert`, reverting merge commits (`-m 1`), the "revert-of-a-revert" gotcha |
| **File & Workspace Cleanup** | `git restore` (`--staged`, `--worktree`, `--source`), `git clean` (`-n`, `-f`, `-fd`, `-fdx`), `git commit --amend` |
| **Local History Rescue** | `git reflog` (`.git/logs/`, 90-day retention, `HEAD@{n}`), `ORIG_HEAD`, rescuing deleted branches |
| **Deep Object Recovery** | `git fsck --lost-found` / `--full`, dangling commits vs dangling blobs, truly unrecoverable states |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What are the three primary modes of `git reset`, and which one is the default?

**Answer:** The three primary modes of [`git reset`](https://git-scm.com/docs/git-reset) are `--soft` (moves `HEAD`/branch only), **`--mixed` (the default)** (moves `HEAD` and resets the Index), and `--hard` (moves `HEAD`, resets the Index, and overwrites tracked files in the Working Tree).

### Q2. When must you use `git revert` instead of `git reset`?

**Answer:** Always use [`git revert`](https://git-scm.com/docs/git-revert) on **shared/public branches** because it creates a brand-new forward commit containing the exact inverse diff without rewriting existing commit SHAs that teammates rely upon.

### Q3. How do you unstage a file without losing your working-directory modifications?

**Answer:** Run [`git restore --staged <file>`](https://git-scm.com/docs/git-restore#Documentation/git-restore.txt---staged) (or legacy `git reset HEAD <file>`) to copy `HEAD`'s version back into the Index while leaving your Working Tree edits completely untouched.

### Q4. Why doesn't `git reset --hard` delete untracked files, and what command removes them?

**Answer:** [`git reset --hard`](https://git-scm.com/docs/git-reset#Documentation/git-reset.txt---hard) only affects files tracked in Git's Index and target commit; removing untracked files and directories requires [`git clean -fd`](https://git-scm.com/docs/git-clean).

### Q5. What does `git commit --amend` actually do to the previous commit?

**Answer:** [`git commit --amend`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---amend) does not mutate the previous commit in place—it replaces the tip commit with a **brand-new commit object** (new SHA hash) combining the previous commit's parent with your currently staged Index.

### Q6. Is `git reflog` pushed to or cloned from a remote repository?

**Answer:** **No**—[`git reflog`](https://git-scm.com/docs/git-reflog) is strictly local metadata stored inside `.git/logs/` on your machine alone; pushing, fetching, or cloning never transfers reflog history.

### Q7. Why does reverting a merge commit fail unless you pass `-m` (`--mainline`)?

**Answer:** Because a merge commit has two (or more) parents, [`git revert -m <parent-number>`](https://git-scm.com/docs/git-revert#Documentation/git-revert.txt--mparent-number) needs you to specify which parent represents the mainline trunk (almost always `-m 1`) so Git knows which side's diff to undo.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Compare `git reset --soft`, `--mixed`, and `--hard` across Git's Three Trees.

**Answer:** [`git reset <commit>`](https://git-scm.com/docs/git-reset#_description) moves the current branch pointer (`HEAD`) backward (or forward) to `<commit>`, and its mode flag controls how far that change cascades across the three trees:
- **`--soft`** stops at **`HEAD`**—both Index and Working Tree stay untouched, so all undone commit changes remain **staged**.
- **`--mixed`** (default) stops at the **Index**—Working Tree stays untouched, so undone changes become **unstaged** modifications.
- **`--hard`** overwrites all three (**`HEAD` + Index + Working Tree**)—permanently discarding uncommitted tracked modifications!

- **Detailed Explanation:** `--soft` is ideal when you want to squash the last 3 local commits into 1 (`git reset --soft HEAD~3 && git commit`). `--mixed` lets you re-stage changes selectively into new granular commits. `--hard` completely wipes local tracked changes to match `<commit>`.
- **Interviewer Expectation:** Crisp, structured mapping of `--soft`, `--mixed`, and `--hard` onto `HEAD`, Index, and Working Tree.
- **Common Mistake:** Thinking `git reset --hard` also deletes newly created untracked files (`??`), which remain untouched unless `git clean` is run.

```bash
git reset --soft HEAD~1    # Undo commit; keep changes STAGED in Index
git reset HEAD~1           # (--mixed default) Undo commit; keep changes UNSTAGED
git reset --hard HEAD~1    # Undo commit AND wipe tracked Index + Working Tree edits
```

### Q9. Explain `git reset` vs `git revert`—how do they differ in history safety?

**Answer:** [`git reset`](https://git-scm.com/docs/git-reset) rewinds the branch pointer backward, removing commits from visible branch history (history rewriting), whereas [`git revert`](https://git-scm.com/docs/git-revert) leaves existing commits intact and appends a **new commit** whose patch is the mathematical inverse of the target commit.

- **Detailed Explanation:** Use `git reset` only on **local, unpushed** commits where nobody else has pulled your branch. Once commits are pushed to a shared branch (`main` or `develop`), use `git revert <sha>` so history moves strictly forward (`A -> B -> !B`) via a standard fast-forward push without force-pushing.
- **Interviewer Expectation:** Connecting private vs public branch boundaries directly to `reset` vs `revert`.
- **Common Mistake:** Running `git reset --hard HEAD~1` on `main` and trying to `git push --force`, breaking teammates' clones.

```bash
# Safely undo a buggy commit on a shared branch by creating a new inverse commit
git revert a4f9c21
```

### Q10. How does `git restore` separate file-level operations cleanly compared to legacy `git checkout`?

**Answer:** Introduced in Git 2.23, [`git restore`](https://git-scm.com/docs/git-restore) handles **file-level** Working Tree and Index restoration exclusively (leaving branch switching to `git switch`). By default, `git restore <file>` discards unstaged working-tree edits using the Index, while `git restore --staged <file>` unstages Index entries back to match `HEAD`.

- **Detailed Explanation:** Previously, `git checkout` dangerously overloaded both branch switching and destructive file overwriting in one command. With `git restore`, you can also reset both Index and Working Tree simultaneously in a single explicit command: `git restore --staged --worktree <file>` (or `-SW`).
- **Interviewer Expectation:** Knowing modern `git restore` flags (`--worktree` default, `--staged`, `--source`).
- **Common Mistake:** Running `git restore <file>` without backing up unstaged edits—discarded unstaged modifications cannot be recovered via `reflog`!

```bash
git restore src/server.go            # Discard unstaged working-tree edits
git restore --staged src/server.go   # Unstage file (keep working-tree edits intact)
```

### Q11. How does `git clean` work, and what do `-n`, `-f`, `-fd`, and `-fdx` do?

**Answer:** [`git clean`](https://git-scm.com/docs/git-clean) permanently deletes **untracked files** from the Working Tree that are not in the Index. Because deleted untracked files were never stored in `.git/objects`, Git requires `-f` (`--force`) by default (`clean.requireForce=true`), and strongly encourages previewing with `-n` (`--dry-run`) first.

- **Detailed Explanation:** Plain `git clean -f` removes untracked files in the current directory only—it skips untracked **directories** unless `-d` (`-fd`) is added, and respects `.gitignore` unless `-x` (`-fdx`) is added. `-fdx` wipes both untracked files and ignored build caches (`node_modules/`, `dist/`, `.env`!), restoring a pristine clone state.
- **Interviewer Expectation:** Emphasizing `-n` dry-run safety first and warning that `-fdx` deletes ignored files like local `.env` secrets!
- **Common Mistake:** Running `git clean -fdx` casually and wiping out local `.gitignore`d `.env` configuration files with zero backup in Git!

```bash
git clean -nd     # SAFE DRY RUN: preview which untracked files & dirs would be deleted
git clean -fd     # Permanently delete untracked files and directories (keeps ignored files)
git clean -fdx    # Pristine wipe: also deletes .gitignore'd build artifacts & local configs!
```

### Q12. How do you fix your most recent commit using `git commit --amend` (`--no-edit`, `--reset-author`)?

**Answer:** Stage any forgotten file edits with `git add` (or stage nothing if only changing the message) and run [`git commit --amend`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---amend). Pass `--no-edit` to fold newly staged files into the last commit without opening an editor, or `-m "new message"` to replace the message inline.

- **Detailed Explanation:** Amending keeps the original author identity and `AuthorDate` by default unless you pass `--reset-author`, which updates both the author identity (from current `user.name`/`user.email`) and the author timestamp. Because amending generates a new commit SHA, avoid amending commits already pushed to shared branches.
- **Interviewer Expectation:** Knowing `--no-edit`, `--reset-author`, and why `--amend` changes the commit SHA.
- **Common Mistake:** Running `git commit --amend -m "fix"` while unrelated experimental files are already staged in the Index, sweeping them into the commit accidentally.

```bash
# Add a forgotten test file to the previous commit without changing its commit message
git add tests/auth.test.ts
git commit --amend --no-edit
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. How do you restore a single file from an older commit without resetting the entire branch?

**Answer:** Use [`git restore --source=<commit> <path>`](https://git-scm.com/docs/git-restore#Documentation/git-restore.txt---sourceltishgt) to extract that exact file's contents from any historical commit, branch, or tag directly into your Working Tree while keeping `HEAD` on your current commit.

- **Detailed Explanation:** Note a subtle difference from legacy `git checkout <commit> -- <path>`: legacy `checkout` wrote the historical file to **both** the Index and Working Tree automatically, whereas `git restore --source=<commit> <path>` updates **only the Working Tree** by default (add `-SW` if you want it staged immediately too).
- **Interviewer Expectation:** Using `git restore --source` cleanly instead of resetting the entire repository just to recover one file.
- **Common Mistake:** Running `git reset --hard HEAD~3` to inspect one old file, needlessly blowing away changes across all other files.

```bash
# Restore config/app.yaml from 3 commits ago into the working tree for inspection
git restore --source=HEAD~3 config/app.yaml
```

### Q14. How do you revert a merge commit with `git revert -m 1 <merge_sha>`?

**Answer:** A merge commit joins two parent lineages (`Parent 1` = the target branch `HEAD` was on, `Parent 2` = the merged feature branch), so Git cannot tell automatically which lineage is the trunk. Passing [`-m 1`](https://git-scm.com/docs/git-revert#Documentation/git-revert.txt--mparent-number) (`--mainline 1`) tells Git to keep `Parent 1` (`main`) as the baseline and undo all changes introduced by `Parent 2`.

- **Detailed Explanation:** Always verify parent order first with `git show <merge_sha>` (`Merge: <parent1_sha> <parent2_sha>`). In standard workflows where `feature` was merged into `main`, `Parent 1` is `main` and `Parent 2` is `feature`—unless someone ran a "foxtrot merge" (`git merge main` on `feature` and fast-forwarded `main`), which swaps Parent 1 and Parent 2!
- **Interviewer Expectation:** Explaining `-m 1` parent numbering and knowing to verify `Merge:` header lines before reverting.
- **Common Mistake:** Blindly guessing `-m 2` when reverting on `main`, which wipes out `main`'s changes while keeping the broken feature!

```bash
# Verify Parent 1 vs Parent 2, then revert the merge relative to mainline Parent 1
git log -1 --format="%h Parents: %p" e8f91a2
git revert -m 1 e8f91a2
```

### Q15. Explain the famous "revert-of-a-revert" gotcha after reverting a merge commit!

**Answer:** When you revert a merge commit (`M`) using [`git revert -m 1 M`](https://git-scm.com/docs/git-revert#_discussion) (creating commit `W`), `W` undoes the **data changes** from the feature branch, **but does NOT undo the commit graph ancestry**—Git still considers every original commit on that feature branch to be an ancestor of `main`! If you fix a bug on the same feature branch and merge it into `main` again, Git **ignores all the original feature commits** and merges only the tiny new bugfix!

- **Detailed Explanation:** Because the original feature commits sit below `M` in `main`'s ancestry graph, Git thinks they are already accounted for. To re-introduce the original feature code alongside your new fix, you must first **revert the revert commit (`W`)** (`git revert <W_sha>`)—or rebase the feature branch (`git rebase --no-ff`) to generate brand-new commit SHAs!
- **Interviewer Expectation:** Explaining *data undo vs ancestry permanence*—this is a classic senior-level troubleshooting question grounded in Linus Torvalds' `howto/revert-a-faulty-merge` doc.
- **Common Mistake:** Merging the old feature branch a second time after a reverted merge and wondering why 95% of the feature files are missing from `main`!

```bash
# Before re-merging a previously reverted branch, revert the revert commit W first!
git revert <sha-of-previous-revert-W>
git merge feature/redesigned-checkout
```

### Q16. How does `git reflog` work internally, and how long does it retain history?

**Answer:** [`git reflog`](https://git-scm.com/docs/git-reflog) reads append-only chronological transaction logs stored in `.git/logs/HEAD` and `.git/logs/refs/heads/<branch>`, recording the old SHA, new SHA, user, timestamp, and action (`commit`, `rebase`, `reset`, `checkout`) every time a local tip changes. By default, Git retains reachable reflog entries for **90 days** (`gc.reflogExpire`) and **unreachable** entries (like dropped commits) for **30 days** (`gc.reflogExpireUnreachable`).

- **Detailed Explanation:** Because `git reset --hard` or `git rebase` only moves reference pointers while leaving old commit objects untouched in `.git/objects`, `git reflog` gives you the exact SHA (`HEAD@{2}`) needed to jump right back before `git gc` eventually prunes expired unreachable objects.
- **Interviewer Expectation:** Knowing `.git/logs/` storage, the 90-day vs 30-day unreachable retention window, and `HEAD@{n}` syntax.
- **Common Mistake:** Saying "reflog keeps everything for 90 days"—lost commits that are **unreachable** from any branch actually expire in **30 days** by default!

```bash
# View chronological HEAD transitions with timestamps to locate a lost commit SHA
git reflog --date=iso -n 10
```

### Q17. How do you revert multiple commits together as a single clean revert commit?

**Answer:** Pass [`--no-commit`](https://git-scm.com/docs/git-revert#Documentation/git-revert.txt--n) (`-n`) to `git revert` along with a commit range (oldest..newest, which Git reverts in reverse newest-to-oldest order) so Git stages all inverse diffs into the Index without creating separate revert commits, then run a single `git commit`.

- **Detailed Explanation:** Reverting commits newest-first prevents unnecessary intermediate conflicts when later commits modified lines introduced by earlier commits in the range. Using `-n` keeps public history tidy with one descriptive rollback commit instead of five noisy `Revert "..."` commits.
- **Interviewer Expectation:** Using `git revert --no-commit` across ranges cleanly and committing once with context.
- **Common Mistake:** Reverting interdependent commits oldest-first, triggering avoidable conflicts against newer commits that relied on them.

```bash
# Stage inverse diffs for the last 3 commits together and record one clean rollback commit
git revert --no-commit HEAD~3..HEAD
git commit -m "revert: roll back payment v2 migration (commits c1..c3)"
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. How does `git fsck --lost-found` recover orphaned data when `git reflog` isn't enough?

**Answer:** [`git fsck --lost-found`](https://git-scm.com/docs/git-fsck#Documentation/git-fsck.txt---lost-found) scans the entire `.git/objects` database, verifies SHA cryptographic integrity, identifies **dangling commits** and **dangling blobs** unreferenced by any branch, tag, or reflog, and extracts them into `.git/lost-found/commit/` and `.git/lost-found/other/`.

- **Detailed Explanation:** This rescues work even if reflogs were manually deleted or disabled (as in bare repositories), or when a file was staged (`git add`) and wiped before ever being committed (since `git add` creates a blob without updating `HEAD` reflog!). You can inspect recovered commits with `git show <sha>` and blobs in `.git/lost-found/other/`.
- **Interviewer Expectation:** Distinguishing `dangling commit` (unreferenced commit snapshot) from `dangling blob` (staged-but-uncommitted file content).
- **Common Mistake:** Confusing *unreachable* objects with *dangling* objects—a whole chain of 5 lost commits is unreachable, and only the tip commit of that lost chain is reported as `dangling`!

```bash
# Scan object database and extract dangling commits/blobs into .git/lost-found/
git fsck --full --lost-found
```

### Q19. Under what exact condition is work permanently unrecoverable in Git?

**Answer:** Work is **permanently unrecoverable** in Git when modifications existed **only in the Working Tree** (never staged with `git add`, stashed, or committed) and were overwritten or deleted by `git reset --hard`, `git restore <file>`, `git checkout -- <file>`, or `git clean -f`.

- **Detailed Explanation:** Git is an object database—it can only recover data that was hashed into `.git/objects` at least once. The moment you run `git add <file>`, Git writes a zlib-compressed **blob** object into `.git/objects/`, making that snapshot recoverable via `git fsck --lost-found` even if you never ran `git commit`! Without `git add`, Git never saw the bytes.
- **Interviewer Expectation:** Pinpointing the exact `git add` blob-creation boundary between recoverable and unrecoverable data loss.
- **Common Mistake:** Hoping `git reflog` can recover 4 hours of unstaged code wiped out by `git reset --hard`.

```bash
# Inspect the contents of a recovered dangling blob created by an earlier 'git add'
git cat-file -p <dangling-blob-sha>
```

### Q20. How does commit-level `git reset HEAD~1` differ mechanically from path-level `git reset HEAD <file>`?

**Answer:** Commit-level [`git reset <commit>`](https://git-scm.com/docs/git-reset#Documentation/git-reset.txt-emgitresetemltmodegtltcommitgt) moves the **branch pointer** (`refs/heads/<branch>`) to `<commit>` and optionally updates the Index/Working Tree. Path-level [`git reset [<commit>] -- <file>`](https://git-scm.com/docs/git-reset#Documentation/git-reset.txt-emgitresetem-qltishgt--ltpathspecgt82308203) **never moves `HEAD` or the branch pointer** (because a branch cannot point to two different commits for different files)—it only copies `<file>`'s entry from `<commit>` into the **Index**!

- **Detailed Explanation:** Because path-level `git reset` cannot move `HEAD` and never touches the Working Tree (`--hard` and `--soft` are illegal with file paths!), Git introduced `git restore --staged` in Git 2.23 so developers wouldn't have to memorize these opposite mental models under one command name.
- **Interviewer Expectation:** Explaining *why* `--hard`/`--soft` are invalid with file paths and why `HEAD` never moves on path-level resets.
- **Common Mistake:** Trying to run `git reset --hard HEAD <file>` (which throws a fatal CLI error in Git!).

```bash
# Path-level reset only updates the Index entry for app.py (modern equivalent: git restore --staged)
git reset HEAD -- src/app.py
```

### Q21. How do `git gc` and `git prune` affect data recovery windows?

**Answer:** [`git gc`](https://git-scm.com/docs/git-gc) compresses loose objects into packfiles, expires old reflog entries (`30 days` unreachable / `90 days` reachable), and invokes [`git prune`](https://git-scm.com/docs/git-prune) to permanently delete unreachable objects older than **2 weeks** (`gc.pruneExpire = 2.weeks.ago`).

- **Detailed Explanation:** Notice the two-stage safety buffer: an orphaned commit stays protected by `.git/logs/HEAD` for 30 days first; even if an object was never in reflog (like an orphaned blob from `git add`), `gc.pruneExpire` still gives it a 14-day grace period before physical deletion—unless someone forces immediate destruction with `git gc --prune=now`!
- **Interviewer Expectation:** Understanding why running `git gc --prune=now` destroys recovery safety nets immediately.
- **Common Mistake:** Running `git gc --prune=now` while troubleshooting a broken repo, permanently erasing the very dangling commits you needed to recover!

```bash
# NEVER run --prune=now during data recovery! Check unreachable objects safely instead:
git fsck --no-reflogs --unreachable
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. Scenario: You accidentally ran `git reset --hard HEAD~3` on a local branch and lost 3 unpushed commits! How do you recover them cleanly?

**Answer:** Stay calm and do not run garbage collection—all 3 commits are still intact inside `.git/objects`! Run [`git reflog`](https://git-scm.com/docs/git-reflog) to find the SHA of `HEAD` right before the reset (typically `HEAD@{1}` or `ORIG_HEAD`), inspect it with `git log -n 3 <sha>` to confirm, and run `git reset --hard <sha>` to restore your branch pointer and files completely.

- **Detailed Explanation:** In `.git/logs/HEAD`, `HEAD@{0}` is the current post-reset state and `HEAD@{1}` points to the exact tip commit of those 3 lost commits. Moving the branch pointer back to `HEAD@{1}` instantly reconnects the entire 3-commit parent chain.
- **Interviewer Expectation:** Calm, structured 3-step recovery: `git reflog` -> verify with `git show`/`git log` -> `git reset --hard <sha>` (or `git branch backup <sha>`).
- **Common Mistake:** Blindly resetting again without checking `git show <sha>` first, cluttering the reflog further.

```bash
git reflog -n 5
git show HEAD@{1} --stat      # Verify this is the tip of your 3 lost commits
git reset --hard HEAD@{1}     # Restore branch and working tree completely
```

### Q23. Scenario: A developer ran `git branch -D feature/oauth` before pushing the branch to `origin`. How do you rescue the deleted branch?

**Answer:** Although deleting a branch removes `.git/logs/refs/heads/feature/oauth`, `.git/logs/HEAD` (`git reflog`) still preserves every commit `HEAD` visited while you worked on that branch! Locate the final commit SHA made on `feature/oauth` in [`git reflog`](https://git-scm.com/docs/git-reflog), and recreate the branch directly at that SHA with [`git switch -c feature/oauth <sha>`](https://git-scm.com/docs/git-switch).

- **Detailed Explanation:** If you never checked out the branch recently (for instance, it was created or fetched without checkout) and can't spot it in `HEAD`'s reflog, run `git fsck --full --no-reflogs | grep "dangling commit"` and inspect candidate SHAs sorted by commit date to find the exact tip.
- **Interviewer Expectation:** Knowing both primary recovery (`HEAD` reflog) and fallback recovery (`git fsck` dangling commit lookup) when branch reflogs are deleted by `branch -D`.
- **Common Mistake:** Trying `git reflog show feature/oauth`, which fails because `git branch -D` deletes the branch-specific reflog file while `.git/logs/HEAD` survives!

```bash
# Find the last commit SHA before switching away from feature/oauth, then recreate the branch
git reflog | grep -B 1 "checkout: moving from feature/oauth"
git switch -c feature/oauth 7d3e91b
```

### Q24. Scenario: You staged a brand-new file (`git add notes.md`), then accidentally ran `git reset --hard HEAD` before committing. Can `notes.md` be recovered?

**Answer:** **Yes!** Because you ran `git add notes.md` before `git reset --hard`, Git hashed `notes.md`'s contents and wrote a **blob object** into `.git/objects/`. Even though `git reflog` has no record of it (no commit was created), running [`git fsck --lost-found`](https://git-scm.com/docs/git-fsck#Documentation/git-fsck.txt---lost-found) extracts all dangling blobs into `.git/lost-found/other/` so you can copy your exact file back!

- **Detailed Explanation:** Because Git stores blobs purely by content without filenames (trees store filenames, and no tree was committed here), `.git/lost-found/other/` names files by their 40-character blob SHA. A quick `grep` across `.git/lost-found/other/*` locates `notes.md` immediately.
- **Interviewer Expectation:** Knowing that `git add` writes recoverable blobs even without `git commit`, and knowing why filenames aren't stored inside blobs.
- **Common Mistake:** Giving up after seeing nothing in `git reflog`, forgetting that `git add` already persisted the file bytes into `.git/objects`.

```bash
# Extract orphaned blobs written by 'git add' and locate your file content
git fsck --lost-found
grep -rn "key phrase from notes" .git/lost-found/other/
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q25. What is the difference between `HEAD~2` (tilde) and `HEAD^2` (caret) when undoing commits?

**Answer:** According to [`gitrevisions`](https://git-scm.com/docs/gitrevisions#_specifying_revisions), **`HEAD~2`** moves **2 generations backward** strictly along the first-parent lineage (`HEAD`'s first parent's first parent). **`HEAD^2`** selects the **second parent** of `HEAD` itself (moving only 1 generation back into the merged-in side branch of a merge commit)!

- **Detailed Explanation:** On a normal single-parent commit, `HEAD~1` and `HEAD^1` (`HEAD^`) point to the exact same parent, while `HEAD^2` fails with an error because no second parent exists! Remembering **"tilde (`~`) = vertical depth, caret (`^`) = horizontal parent index on a merge"** prevents catastrophic `git reset` mistakes.
- **Interviewer Expectation:** Precise distinction between vertical ancestry traversal (`~N`) and merge-parent selection (`^N`).
- **Common Mistake:** Typing `git reset HEAD^2` when trying to undo the last 2 linear commits (`HEAD~2`).

```bash
git show HEAD~2    # Grandparent commit (2 steps back along first-parent trunk)
git show HEAD^2    # Second parent of a merge commit (tip of the merged-in branch)
```

### Q26. Is it safe to run `git commit --amend` after pushing a commit?

**Answer:** Never amend commits pushed to a **shared branch** (`main`, `release`, or multi-developer feature branches), because [`--amend`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---amend) rewrites the commit SHA and requires a force push. On a **solo private PR branch**, amending and pushing with `git push --force-with-lease` is acceptable if your team workflow permits it.

- **Detailed Explanation:** If you already pushed a minor mistake to a shared branch, simply create a normal follow-up commit (`git commit`) or use `git revert` rather than rewriting public history.
- **Interviewer Expectation:** Distinguishing shared public branches (never amend) from solo review branches (`--force-with-lease`).
- **Common Mistake:** Running `git commit --amend` after pushing, seeing `non-fast-forward` rejection on push, and running `git pull`—which merges your old commit and amended commit together!

```bash
# If amending on your own solo feature branch, push safely with --force-with-lease
git commit --amend -m "feat(api): add pagination cursor validation"
git push --force-with-lease
```

### Q27. What is the fastest 1-line undo if you just ran a bad `git reset --hard` or `git merge` seconds ago?

**Answer:** Run [`git reset --hard ORIG_HEAD`](https://git-scm.com/docs/git-reset) (or `git reset --hard HEAD@{1}`). Whenever Git performs an operation that moves `HEAD` drastically (`reset`, `merge`, `rebase`, `pull`), it automatically backs up the previous `HEAD` SHA inside `.git/ORIG_HEAD`.

- **Detailed Explanation:** Be careful if you ran *two* destructive commands in a row, because the second command overwrites `ORIG_HEAD`—in that case, inspect `git reflog` (`HEAD@{2}`) instead of relying blindly on `ORIG_HEAD`.
- **Interviewer Expectation:** Knowing `ORIG_HEAD` as Git's built-in automatic bookmark before major pointer jumps.
- **Common Mistake:** Running another `git reset` command before checking `ORIG_HEAD`, overwriting `ORIG_HEAD` with the broken intermediate SHA.

```bash
# Instantly restore the branch tip saved in ORIG_HEAD right before the last reset/merge
git reset --hard ORIG_HEAD
```

</div>

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 06. Merge Conflicts & Resolution](./06_Merge_Conflicts_and_Resolution.md) | [➡️ Next: 08. Remotes, Fetching, Pulling & Pushing](./08_Remotes_Fetching_Pulling_and_Pushing.md)

</div>
