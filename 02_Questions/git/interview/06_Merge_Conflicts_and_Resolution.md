<div align="center">

# 06. Merge Conflicts and Resolution — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 05. Merging & Rebasing](./05_Merging_and_Rebasing.md) | [➡️ Next: 07. Undoing Changes & Data Recovery](./07_Undoing_Changes_and_Data_Recovery.md)

</div>

---

<div align="justify">

## 📊 Topic Classification

| Category | Subtopics Covered |
|:---|:---|
| **Conflict Fundamentals** | Competing overlapping hunks, modify/delete & add/add conflicts, clean auto-merging of distant lines |
| **Conflict Markers & Styles** | `<<<<<<<`, `=======`, `>>>>>>>` anatomy, `|||||||` base context via `merge.conflictStyle zdiff3` |
| **The `--ours` vs `--theirs` Trap** | Exact role reversal of `ours` and `theirs` between `git merge` and `git rebase` |
| **Inspection & Resolution Workflow** | `git status`, `git diff` (3-way combined diff), `git log --merge`, Index stages 1/2/3, `git add` |
| **Abort, Binary & Automation** | `git merge --abort`, `git rebase --abort` / `--skip`, binary conflict resolution, `git rerere` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What causes a merge conflict in Git?

**Answer:** A [merge conflict](https://git-scm.com/docs/git-merge#_how_conflicts_are_presented) occurs when two diverged branches make competing changes to the **exact same or adjacent lines** of a file relative to their common ancestor, or when one branch modifies a file that the other branch deleted.

### Q2. Why doesn't Git raise a conflict when two developers edit the same file in separate areas?

**Answer:** Because Git's 3-way [`ort`](https://git-scm.com/docs/merge-strategies#Documentation/merge-strategies.txt-ort) merge engine compares both branches against their shared merge base hunk by hunk, non-overlapping edits (such as line 10 vs line 120) are combined automatically without manual intervention.

### Q3. What do the conflict markers `<<<<<<<`, `=======`, and `>>>>>>>` represent?

**Answer:** In [standard conflict markers](https://git-scm.com/docs/git-merge#_how_conflicts_are_presented), the section between `<<<<<<< HEAD` and `=======` shows the current checked-out target (`ours`), while the section between `=======` and `>>>>>>> <branch>` shows the incoming change being applied (`theirs`).

### Q4. How do you mark a conflicted file as resolved in Git?

**Answer:** After editing the file to keep the desired content and removing all conflict markers, run [`git add <file>`](https://git-scm.com/docs/git-add) to clear the unmerged Index stages and mark the path as resolved.

### Q5. How do you safely cancel an in-progress merge or rebase with conflicts?

**Answer:** Run [`git merge --abort`](https://git-scm.com/docs/git-merge#Documentation/git-merge.txt---abort) or [`git rebase --abort`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---abort) to discard partial conflict state and restore `HEAD`, the Index, and the Working Tree back to their exact pre-operation state.

### Q6. Why do `--ours` and `--theirs` flip meaning during `git rebase`?

**Answer:** During [`git merge`](https://git-scm.com/docs/git-merge), `HEAD` (`--ours`) is your current branch; during [`git rebase`](https://git-scm.com/docs/git-rebase), Git first checks out the upstream target base as `HEAD` (`--ours`) and replays your feature commits onto it one by one as incoming patches (`--theirs`).

### Q7. What does `git rerere` stand for, and what does it do?

**Answer:** [`git rerere`](https://git-scm.com/docs/git-rerere) stands for **"Reuse Recorded Resolution"**—it caches how you manually resolved a specific conflict hunk and automatically re-applies that exact resolution if Git encounters the identical conflict again during future rebases or merges.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. What exact types of changes cause Git's automatic merge to stop with a conflict?

**Answer:** Git stops with a conflict during four main scenarios: **content conflicts** (both branches edit overlapping or adjacent lines differently), **modify/delete conflicts** (one branch edits a file while the other deletes it), **add/add conflicts** (both independently create a new file at the same path with different contents), and **rename/rename conflicts** (both rename the same ancestor file to different destinations).

- **Detailed Explanation:** Git never guesses semantic program intent when two changes collide relative to the merge base. Instead, it writes unmerged entries into `.git/index` and pauses execution so a human engineer can verify correctness.
- **Interviewer Expectation:** Listing both line-level content collisions and tree-level file lifecycle collisions (modify/delete, add/add).
- **Common Mistake:** Assuming *any* simultaneous edit to the same file causes a conflict, ignoring that distant non-overlapping hunks auto-merge cleanly.

```bash
# Check which conflict types occurred (e.g., UU = both modified, UD = deleted by them)
git status --short
```

### Q9. Walk through the anatomy of Git conflict markers and how to resolve them manually.

**Answer:** When a text conflict occurs, Git inserts conflict delimiters directly into the working-tree file via [`git merge`](https://git-scm.com/docs/git-merge#_how_conflicts_are_presented): `<<<<<<<` introduces the current `HEAD` side, `=======` separates the two versions, and `>>>>>>>` closes the incoming side. To resolve it, edit the block into the final valid code (keeping one side, the other, or a hybrid of both) and delete all three marker lines completely.

- **Detailed Explanation:** Conflict markers are plain text injected into your source file—they are not special invisible metadata. If you leave `<<<<<<<` or `=======` inside the file and run `git add`, Git will happily commit broken syntax into the repository.
- **Interviewer Expectation:** Clear explanation of marker boundaries and noting that resolution often requires combining logic from *both* sides rather than blindly picking one.
- **Common Mistake:** Assuming every conflict is an either/or choice and accidentally deleting valid business logic added by the other branch.

```bash
# Verify no leftover conflict markers or whitespace errors remain before staging
git diff --check
```

### Q10. What is the complete step-by-step CLI workflow to resolve conflicts in `git merge` vs `git rebase`?

**Answer:** First inspect unmerged paths with [`git status`](https://git-scm.com/docs/git-status), edit each conflicted file to remove markers, and stage each resolved file with `git add <file>`. Finally, finalize a merge by running `git commit`, or advance a paused rebase by running [`git rebase --continue`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---continue).

- **Detailed Explanation:** In a `git merge`, all conflicts between the two branches are presented at once, and `git commit` reads `.git/MERGE_HEAD` and `.git/MERGE_MSG` to create a single merge commit. In a `git rebase`, conflicts are resolved **per replayed commit**, so `git rebase --continue` may pause again on subsequent commits.
- **Interviewer Expectation:** Contrasting single-pass `git commit` completion in merges against iterative `git rebase --continue` steps in rebases.
- **Common Mistake:** Running `git commit` manually during a conflicted `git rebase` instead of `git rebase --continue`, which confuses newcomers when the rebase remains paused.

```bash
# Mark file resolved, then finish either the merge or current rebase step
git add src/payment.py
git commit                 # If resolving a git merge
git rebase --continue      # If resolving a git rebase
```

### Q11. How do `git merge --abort` and `git rebase --abort` work as safe escape hatches?

**Answer:** [`git merge --abort`](https://git-scm.com/docs/git-merge#Documentation/git-merge.txt---abort) reconstructs the pre-merge state using `ORIG_HEAD` and clears `.git/MERGE_HEAD`, while [`git rebase --abort`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---abort) reads `.git/rebase-merge/orig-head` and restores your original branch pointer and working tree cleanly.

- **Detailed Explanation:** Git strongly recommends starting merges and rebases with a clean working directory. If you had uncommitted local edits prior to merging (rare and discouraged), `git merge --abort` may refuse to overwrite them if it cannot safely separate your pre-merge edits from conflict state.
- **Interviewer Expectation:** Knowing that `--abort` is completely non-destructive when started from a clean working tree.
- **Common Mistake:** Running `git reset --hard` randomly mid-rebase instead of `git rebase --abort`, which leaves `.git/rebase-merge/` active and keeps the shell stuck in detached `HEAD` rebase mode.

```bash
# Safely cancel an in-progress merge or rebase and return to pre-operation state
git merge --abort
git rebase --abort
```

### Q12. How do you list only conflicted (unmerged) files in a large repository?

**Answer:** Use [`git diff --name-only --diff-filter=U`](https://git-scm.com/docs/git-diff#Documentation/git-diff.txt---diff-filterACDMRTUXB82308203) to output a clean list of exclusively **Unmerged (`U`)** file paths, or run `git status -s` and look for two-letter conflict prefixes (`UU`, `AA`, `UD`, `DU`).

- **Detailed Explanation:** In large merges where dozens of files merged cleanly (staged automatically as `M` or `A`) alongside three conflicted files, full `git status` output can be noisy. `--diff-filter=U` queries only Index entries occupying nonzero conflict stages (1, 2, or 3).
- **Interviewer Expectation:** Familiarity with `--diff-filter=U` and `git status -s` two-column status codes (`UU` = both modified).
- **Common Mistake:** Confusing `U` in `git status -s` (`UU` = unmerged) with `?` (`??` = untracked).

```bash
# List only file paths that currently have unresolved merge conflicts
git diff --name-only --diff-filter=U
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Why is `merge.conflictStyle zdiff3` (`|||||||`) strongly preferred over default markers?

**Answer:** Standard conflict markers (`merge`) show only `ours` and `theirs`, hiding what the code originally looked like before either branch touched it. Setting [`merge.conflictStyle`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-mergeconflictStyle) to `zdiff3` adds a third middle block (`||||||| base`) showing the **exact common ancestor lines**, while zealously compacting common surrounding lines outside the conflict block.

- **Detailed Explanation:** Seeing the `|||||||` ancestor snapshot immediately reveals *what each branch actually changed*: for example, if Base had `timeout = 30`, Ours has `timeout = 30; retries = 3`, and Theirs has `timeout = 60`, `zdiff3` makes it obvious that Ours added `retries` while Theirs raised `timeout`—so the proper merge keeps both (`timeout = 60; retries = 3`).
- **Interviewer Expectation:** Explaining how ancestor context (`diff3`/`zdiff3`) eliminates guesswork when combining two orthogonal edits on the same line.
- **Common Mistake:** Leaving Git on standard two-way markers and having to run separate `git show` commands just to figure out what changed relative to the base.

```bash
# Enable zealous 3-way conflict markers (ours, base |||||||, theirs) globally
git config --global merge.conflictStyle zdiff3
```

### Q14. Explain the interview trap: why do `--ours` and `--theirs` flip roles between `git merge` and `git rebase`?

**Answer:** Git always defines `--ours` as whatever commit is currently checked out as **`HEAD`**, and `--theirs` as the commit being integrated onto `HEAD`. In [`git merge`](https://git-scm.com/docs/git-checkout#Documentation/git-checkout.txt---ours), `HEAD` (`--ours`) is your current branch; in [`git rebase`](https://git-scm.com/docs/git-rebase), Git first checks out the **upstream base branch** as `HEAD` (`--ours`) and replays your feature branch commits one by one as `--theirs`!

- **Detailed Explanation:** Suppose you are on `feature` and run `git rebase main`. Step 1 of rebase checks out `main` in detached `HEAD`—making `main` `--ours` (`<<<<<<< HEAD`)! Step 2 cherry-picks your first `feature` commit onto `HEAD`—making your own `feature` commit `--theirs` (`>>>>>>> commit-msg`)!
- **Interviewer Expectation:** Nailing this exact internal `HEAD` mechanics explanation—this is one of the highest-signal Git interview questions.
- **Common Mistake:** Running `git checkout --ours <file>` during a `git rebase` expecting to keep your feature branch changes, thereby silently overwriting your feature work with `main`!

```bash
# During git MERGE on feature:  --ours = feature,  --theirs = main
# During git REBASE onto main:  --ours = main,     --theirs = feature commit!
git checkout --theirs config/settings.yaml
```

### Q15. How does Git store a conflicted file inside the Index (Staging Area), and how does `git diff` display it?

**Answer:** Normally, a clean file occupies **Stage 0** in `.git/index`. When a conflict occurs, Stage 0 is cleared and Git populates up to three higher-order [Index stages](https://git-scm.com/docs/git-read-tree#_three_way_merge): **Stage 1** (common ancestor / base), **Stage 2** (`ours` / `HEAD`), and **Stage 3** (`theirs` / incoming).

- **Detailed Explanation:** Running `git ls-files -u` inspects these three blob SHAs directly, and you can even view any single version via `git show :1:path`, `git show :2:path`, or `git show :3:path`. Meanwhile, running `git diff` on an unmerged file outputs **combined diff format** (two leading `+`/`-` columns comparing working tree against Stage 2 and Stage 3 simultaneously).
- **Interviewer Expectation:** Knowing Index Stages `1` (Base), `2` (Ours), and `3` (Theirs) and `:1:file` syntax.
- **Common Mistake:** Thinking Git only stores conflict state as `<<<<<<<` text in the working directory rather than tracking all three clean blobs inside `.git/index`.

```bash
# Inspect Index stages 1 (base), 2 (ours), and 3 (theirs) for conflicted files
git ls-files --unmerged
git show :1:src/app.js   # View clean common-ancestor version
```

### Q16. How do `git log --merge` and scoped diffs help investigate unfamiliar conflicts?

**Answer:** When resolving conflicts written by teammates, [`git log --merge -p <file>`](https://git-scm.com/docs/git-log#Documentation/git-log.txt---merge) displays **only** the commits from both diverged branches that touched that conflicted file since their common merge base, along with commit messages and patches explaining *why* each side made its change.

- **Detailed Explanation:** Pairing `git log --merge --left-right --oneline <file>` marks commits from `HEAD` (`<`) vs the incoming branch (`>`). You can also compare working-tree progress directly against either side using `git diff --ours` or `git diff --theirs`.
- **Interviewer Expectation:** Using commit history (`git log --merge`) to understand semantic intent before editing conflicted code.
- **Common Mistake:** Editing conflict blocks blindly without reading the commit messages that introduced the competing changes.

```bash
# Show commits from both conflicting sides (< ours, > theirs) that touched auth.go
git log --merge --left-right -p src/auth.go
```

### Q17. How do you resolve a merge conflict on a binary file (such as an image, PDF, or archive)?

**Answer:** Git cannot insert text conflict markers (`<<<<<<<`) into binary files, so it leaves the current `HEAD` version in the working tree and flags a binary conflict in the Index. You resolve it by explicitly extracting either Stage 2 or Stage 3 using [`git checkout --ours <path>`](https://git-scm.com/docs/git-checkout#Documentation/git-checkout.txt---ours) or `git checkout --theirs <path>` (or regenerating the asset), followed by `git add <path>`.

- **Detailed Explanation:** In modern Git (2.23+), `git restore --ours <path>` and `git restore --theirs <path>` perform the exact same Index-stage extraction cleanly. Remember to verify whether you are mid-`merge` or mid-`rebase` before choosing `--ours` vs `--theirs`!
- **Interviewer Expectation:** Knowing why text markers cannot apply to binary blobs and using `--ours`/`--theirs` + `git add`.
- **Common Mistake:** Running `git add` immediately on a conflicted binary file without realizing the working copy still holds the `--ours` version by default.

```bash
# Keep the incoming branch's version of a binary asset during a merge and mark resolved
git restore --theirs assets/logo.png
git add assets/logo.png
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. How does `git rerere` record and replay conflict resolutions under the hood?

**Answer:** When `rerere.enabled` is set to `true`, [`git rerere`](https://git-scm.com/docs/git-rerere#_discussion) computes a normalized fingerprint of each conflict hunk (**preimage**) and stores it in `.git/rr-cache/<hash>/`. Once you resolve the conflict and commit, Git records the resolved result (**postimage**) alongside it so identical future conflicts are resolved automatically in the working tree.

- **Detailed Explanation:** Note an important safety detail: by default, `git rerere` updates the **working tree file** with the cached resolution (`Resolved '...' using previous resolution`), but intentionally leaves the file **unstaged** unless `rerere.autoupdate=true` is also configured, giving you a chance to review with `git diff` before running `git add`.
- **Interviewer Expectation:** Understanding `.git/rr-cache/` preimage/postimage mechanics and default unstaged safety behavior.
- **Common Mistake:** Assuming `rerere.enabled=true` automatically stages and commits resolved conflicts without `git add`.

```bash
# Enable Reuse Recorded Resolution globally and check active rerere status
git config --global rerere.enabled true
git rerere status
```

### Q19. How do you resolve a modify/delete conflict (`UD` or `DU`) cleanly?

**Answer:** A **modify/delete conflict** occurs when one branch edits a file while the other branch deletes it, leaving only two populated Index stages (Base Stage 1 plus whichever side modified it in Stage 2 or 3). You decide the file's fate explicitly: run [`git add <file>`](https://git-scm.com/docs/git-add) to **keep** the modified file, or [`git rm <file>`](https://git-scm.com/docs/git-rm) to **confirm deletion**.

- **Detailed Explanation:** Notice there are no `<<<<<<<` markers inside the file during a modify/delete conflict because one side has no file content at all—the conflict exists at the tree/Index level rather than line level.
- **Interviewer Expectation:** Knowing that `git rm` resolves in favor of deletion while `git add` resolves in favor of keeping the modified file.
- **Common Mistake:** Opening the file searching for `<<<<<<<` conflict markers and wondering why none exist!

```bash
# Resolve modify/delete conflict by confirming the file should be deleted
git rm src/deprecated_helper.py
```

### Q20. During a `git rebase`, when should you run `git rebase --skip` instead of `--continue`?

**Answer:** Use [`git rebase --skip`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---skip) when the commit currently being replayed was **already applied upstream** (for example, via a cherry-pick or equivalent fix on `main`), causing your conflict resolution to match `HEAD` identically with zero net changes left to commit.

- **Detailed Explanation:** If you resolve a conflict during rebase by adopting the upstream (`--ours`) state completely so the Index matches `HEAD` byte-for-byte, `git rebase --continue` notices an empty diff and prompts you to run `git rebase --skip` to drop the redundant commit rather than creating an empty commit.
- **Interviewer Expectation:** Distinguishing dropping a superseded patch (`--skip`) from committing resolved changes (`--continue`) or cancelling the entire rebase (`--abort`).
- **Common Mistake:** Running `git rebase --skip` just to "get past" a difficult conflict—that **discards the entire commit** being replayed!

```bash
# Drop the current redundant patch whose changes already exist in the target base
git rebase --skip
```

### Q21. What is the difference between `git merge -X theirs <branch>` and `git checkout --theirs <file>`?

**Answer:** [`git merge -X theirs <branch>`](https://git-scm.com/docs/git-merge#Documentation/git-merge.txt--Xltoptiongt) is passed **upfront** when starting the merge and auto-resolves **only the conflicting hunks** in favor of `<branch>` while preserving non-conflicting edits made on `HEAD` in the same file! By contrast, running [`git checkout --theirs <file>`](https://git-scm.com/docs/git-checkout#Documentation/git-checkout.txt---theirs) **after** a conflict occurs overwrites the **entire file** with `<branch>`'s Stage 3 blob—discarding even non-conflicting edits from `HEAD` in that file!

- **Detailed Explanation:** Suppose `HEAD` edited line 5 cleanly and `<branch>` conflicted on line 90 of `app.py`. `git merge -X theirs` keeps `HEAD`'s line 5 edit and takes `<branch>`'s line 90. `git checkout --theirs app.py` replaces the whole file with Stage 3, wiping out `HEAD`'s line 5 change!
- **Interviewer Expectation:** Catching the subtle hunk-level (`-X theirs`) vs whole-file blob (`checkout --theirs`) distinction.
- **Common Mistake:** Using `git checkout --theirs <file>` on large source files without realizing it discards clean, non-conflicting changes elsewhere in the same file.

```bash
# Hunk-level tiebreaker (preserves non-conflicting HEAD edits in the same file)
git merge -X theirs feature/api

# Whole-file Stage 3 replacement (discards ALL HEAD edits in package-lock.json)
git restore --theirs package-lock.json
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. Scenario: While rebasing a 12-commit branch onto `main`, you keep resolving conflicts on the exact same function 6 times in a row. Why does this happen, and how can you avoid it?

**Answer:** Because [`git rebase`](https://git-scm.com/docs/git-rebase) replays commits **one commit at a time**, modifying a conflicted block in Commit 1 and modifying that same block again in Commits 3, 5, and 7 triggers cascading conflicts at each step. You can prevent this by squashing messy intermediate commits *before* rebasing onto `main` (`git rebase -i $(git merge-base HEAD main)`), enabling `git rerere`, or using `git merge` instead.

- **Detailed Explanation:** Interactive squashing against your current merge base (`git rebase -i $(git merge-base HEAD main)`) operates purely on your branch's existing base with **zero** upstream conflicts. Once your 12 commits are condensed into 1 or 2 logical commits, rebasing onto `main` requires resolving conflicts at most once!
- **Interviewer Expectation:** Practical workflow mastery—curate/squash against the existing merge base *first*, then rebase onto the moving upstream target.
- **Common Mistake:** Rebasing 15 granular "fix previous commit" patches directly onto an updated `main` and fighting repetitive conflicts manually.

```bash
# 1. Squash local WIP commits conflict-free against current merge-base first
git rebase -i "$(git merge-base HEAD origin/main)"
# 2. Now rebase the single clean commit onto origin/main (resolve conflicts once!)
git rebase origin/main
```

### Q23. Scenario: During `git rebase main`, a teammate ran `git checkout --ours routes.ts && git add routes.ts` to keep their feature code, finished the rebase, and discovered all their new routes vanished! Why, and how do you recover them?

**Answer:** During `git rebase main`, `--ours` points to `main` (`HEAD`) while `--theirs` points to the rebased feature commit—so `git checkout --ours` replaced `routes.ts` with `main`'s version and wiped out the feature routes! Recover immediately via [`git reflog`](https://git-scm.com/docs/git-reflog) by resetting back to the pre-rebase branch commit (`ORIG_HEAD` or `feature@{1}`) and redoing the conflict properly (or extracting the file from the old SHA).

- **Detailed Explanation:** Because Git committed the pre-rebase feature work before starting `git rebase`, the original `routes.ts` blob is safely preserved in `.git/objects`. You don't even have to redo the whole rebase if only one file was affected—just run `git restore --source=ORIG_HEAD routes.ts` and amend!
- **Interviewer Expectation:** Connecting the `--ours`/`--theirs` rebase inversion trap with surgical `ORIG_HEAD`/`reflog` recovery.
- **Common Mistake:** Rewriting the lost routes from memory instead of pulling the exact pre-rebase file out of `ORIG_HEAD`.

```bash
# Surgically restore routes.ts from the pre-rebase feature tip without losing other work
git restore --source=ORIG_HEAD src/routes.ts
```

### Q24. Scenario: You have `rerere.enabled=true`, resolved a conflict incorrectly, aborted the merge to try again, and Git keeps automatically inserting your broken resolution! How do you clear it?

**Answer:** Because [`git rerere`](https://git-scm.com/docs/git-rerere#Documentation/git-rerere.txt-forgetltpathspecgt) caches the preimage-to-postimage mapping in `.git/rr-cache/` independently of `git merge --abort`, aborting and restarting the merge hits the exact same conflict preimage and re-applies the bad cached postimage. While the conflict is active in the Index, run `git rerere forget <path>` to purge that cached resolution, then `git checkout -m <path>` to regenerate fresh conflict markers.

- **Detailed Explanation:** [`git checkout -m <path>`](https://git-scm.com/docs/git-checkout#Documentation/git-checkout.txt--m) (or `git restore --merge <path>`) is a lifesaver whenever you mess up editing a conflicted file mid-merge: it reads Index Stages 1, 2, and 3 and recreates the original conflict markers from scratch without aborting the entire merge!
- **Interviewer Expectation:** Knowing both `git rerere forget <path>` and `git restore --merge <path>` (`checkout -m`) to reset a single botched file resolution.
- **Common Mistake:** Aborting an entire 30-file merge just because you made a mistake editing file #29, instead of running `git restore --merge <file>`.

```bash
# Purge bad cached resolution for a path and recreate fresh conflict markers on that file
git rerere forget src/billing.py
git restore --merge src/billing.py
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q25. Does `git add` verify that you actually deleted all `<<<<<<<` conflict markers?

**Answer:** **No!** [`git add`](https://git-scm.com/docs/git-add) merely hashes whatever bytes currently exist in the working-tree file, writes them to Stage 0 of `.git/index`, and deletes Stages 1–3. Always run [`git diff --check`](https://git-scm.com/docs/git-diff#Documentation/git-diff.txt---check) before committing to catch leftover conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`).

- **Detailed Explanation:** `git diff --check` scans staged or unstaged changes specifically for leftover conflict marker strings (`<<<<<<<` repeated 7 times) and trailing whitespace errors, exiting with a non-zero status code if any remain. Many developers invoke it inside a local `pre-commit` Git hook.
- **Interviewer Expectation:** Knowing that `git add` trusts file contents blindly and `git diff --check` detects stray markers natively.
- **Common Mistake:** Assuming Git parses file contents to block `git add` when `<<<<<<<` strings are still present.

```bash
# Fail with non-zero exit code if any leftover conflict markers exist in tracked files
git diff --cached --check
```

### Q26. Can `git stash pop` cause merge conflicts, and what happens to the stash entry if it does?

**Answer:** Yes—[`git stash pop`](https://git-scm.com/docs/git-stash#Documentation/git-stash.txt-pop--index-q--quietltstashgt) performs a 3-way merge between the stash's base commit, the stashed snapshot, and your current `HEAD`. If a conflict occurs, Git writes conflict markers into the working tree and **intentionally keeps the stash entry** on the stash stack instead of dropping it!

- **Detailed Explanation:** Because `pop` equals `apply` + `drop`, Git refuses to execute the `drop` half if `apply` exits with conflicts, protecting your stashed changes from accidental loss. Note that once you eventually resolve the conflict, you must manually clean up the retained stash via `git stash drop`.
- **Interviewer Expectation:** Knowing that a conflicted `stash pop` preserves `stash@{0}` safely and leaves unmerged stages in the Index.
- **Common Mistake:** Forgetting that `stash@{0}` was retained after a conflicted `pop` and accidentally re-applying or dropping the wrong stash later.

```bash
# Reset a conflicted stash pop cleanly (stash@{0} is still intact!)
git restore --staged --worktree .
git stash list
```

### Q27. How can engineering teams minimize merge conflicts in day-to-day collaboration?

**Answer:** Teams minimize conflicts by keeping feature branches **short-lived and small**, syncing frequently against `main` via [`git fetch`](https://git-scm.com/docs/git-fetch) and rebase/merge, modularizing code so unrelated features don't bottleneck in single "god files", and enforcing consistent automated code formatting across all contributors.

- **Detailed Explanation:** Formatting wars (tabs vs spaces, import sorting, line endings via `core.autocrlf` / `.gitattributes`) account for a massive share of avoidable conflicts. Isolating large mechanical refactors or file renames into dedicated fast-merged PRs prevents long-running modify/rename collisions.
- **Interviewer Expectation:** Practical version-control habits (short-lived branches, `.gitattributes` line-ending hygiene, isolated refactors).
- **Common Mistake:** Keeping long-lived feature branches isolated for weeks and trying to perform a single "big bang" merge right before release.

```bash
# Enforce consistent LF line endings via .gitattributes to prevent whole-file CRLF conflicts
echo "* text=auto eol=lf" >> .gitattributes
```

</div>

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 05. Merging & Rebasing](./05_Merging_and_Rebasing.md) | [➡️ Next: 07. Undoing Changes & Data Recovery](./07_Undoing_Changes_and_Data_Recovery.md)

</div>
