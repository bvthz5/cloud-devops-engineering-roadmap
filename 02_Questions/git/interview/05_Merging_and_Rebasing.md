<div align="center">

# 05. Merging and Rebasing — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 04. Branching & HEAD](./04_Git_Branching_and_HEAD_Management.md) | [➡️ Next: 06. Merge Conflicts & Resolution](./06_Merge_Conflicts_and_Resolution.md)

</div>

---

<div align="justify">

## 📊 Topic Classification

| Category | Subtopics Covered |
|:---|:---|
| **Core Integration Models** | `git merge` vs `git rebase` philosophy, commit graph topology, traceability vs linear history |
| **Merge Mechanics** | Fast-Forward (`--ff`, `--ff-only`), 3-Way Merge (`--no-ff`), merge base (`git merge-base`), Squash merge (`--squash`) |
| **Merge Strategies** | Default `ort` engine vs legacy `recursive`, `-s ours` strategy vs `-X ours`/`-X theirs` options, `octopus` |
| **Rebase Mechanics & Safety** | Patch extraction & replay, new commit SHA generation, Golden Rule of Rebasing on shared branches |
| **Interactive & Advanced Rebase** | `git rebase -i` (`pick`, `reword`, `edit`, `squash`, `fixup`, `drop`), `--autosquash`, `--onto`, `--rebase-merges` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is the fundamental difference between `git merge` and `git rebase`?

**Answer:** [`git merge`](https://git-scm.com/docs/git-merge) joins two diverged branches non-destructively by preserving full branch topology and creating a merge commit, whereas [`git rebase`](https://git-scm.com/docs/git-rebase) rewrites history by replaying your branch's commits one by one onto the tip of another base branch for a linear graph.

### Q2. When does Git perform a Fast-Forward merge?

**Answer:** Git performs a [Fast-Forward merge](https://git-scm.com/docs/git-merge#_fast_forward_merge) when the target branch has not received any new commits since the feature branch diverged, allowing Git to simply advance the branch pointer forward without creating a merge commit.

### Q3. What is a merge base in Git?

**Answer:** A **merge base** (inspected via [`git merge-base`](https://git-scm.com/docs/git-merge-base)) is the best common ancestor commit shared by two diverged branches, serving as the baseline snapshot for both 3-way merges and rebases.

### Q4. How many parent commits does a standard 3-way merge commit have?

**Answer:** A standard 3-way [merge commit](https://git-scm.com/docs/git-merge#_true_merge) has **two parents**: the first parent (`HEAD^1`) is the tip of the branch you were on when merging, and the second parent (`HEAD^2`) is the tip of the branch merged in.

### Q5. Why do commit SHA hashes change after running `git rebase`?

**Answer:** Because Git commits are immutable snapshots whose SHA hash depends on parent SHA, tree content, author, and committer timestamp, replaying commits onto a new parent via [`git rebase`](https://git-scm.com/docs/git-rebase) produces brand-new commit objects with new SHA identifiers.

### Q6. What is the Golden Rule of Rebasing?

**Answer:** Never run [`git rebase`](https://git-scm.com/docs/git-rebase#_recovering_from_upstream_rebase) on a public or shared branch that other developers have already pulled and based work upon, because rewriting shared commit SHAs fractures teammates' histories.

### Q7. What is the difference between `squash` and `fixup` in `git rebase -i`?

**Answer:** In [interactive rebase](https://git-scm.com/docs/git-rebase#_interactive_mode), `squash` combines a commit's changes into the previous commit and opens an editor to merge both commit messages, whereas `fixup` combines the changes and silently discards the second commit's message.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. How does a Fast-Forward merge differ from a 3-Way Merge?

**Answer:** A **Fast-Forward merge** (`--ff`) occurs when the current branch is a direct ancestor of the incoming branch, so Git just moves the branch pointer forward. A **3-Way Merge** occurs when both branches have diverged with independent commits, requiring Git to create a new merge commit via [`git merge`](https://git-scm.com/docs/git-merge).

- **Detailed Explanation:** During a fast-forward, zero new commit objects are written to `.git/objects`; `.git/refs/heads/<branch>` simply updates to the target SHA. During a 3-way merge, Git compares three trees—the merge base, `HEAD`, and the incoming branch tip—and records the combined snapshot in a two-parent commit.
- **Interviewer Expectation:** Clear distinction between pointer movement (linear ancestor path) and true divergence requiring three snapshots.
- **Common Mistake:** Thinking a 3-way merge inspects every intermediate commit on both branches rather than just the common ancestor and two branch tips.

```bash
# Fast-forward if possible (default), otherwise perform a 3-way merge
git switch main
git merge feature/login
```

### Q9. Why do teams use `git merge --no-ff` even when a fast-forward is possible?

**Answer:** Passing [`--no-ff`](https://git-scm.com/docs/git-merge#Documentation/git-merge.txt---no-ff) forces Git to create an explicit merge commit even when the target branch has not diverged. Teams use this to preserve clear feature boundaries in the commit graph and allow reverting an entire feature via a single merge commit.

- **Detailed Explanation:** Without `--no-ff`, fast-forwarded feature commits blend seamlessly into `main`, making it indistinguishable whether five commits belonged to one logical feature or five unrelated fixes. With `--no-ff`, `git log --first-parent main` cleanly summarizes each integrated feature.
- **Interviewer Expectation:** Understanding historical auditability, `--first-parent` log readability, and grouped rollback capability.
- **Common Mistake:** Assuming `--no-ff` changes how file contents are merged rather than only forcing a two-parent commit object.

```bash
# Force a dedicated merge commit to preserve feature branch history
git merge --no-ff feature/cart-checkout
git log --oneline --graph --first-parent main
```

### Q10. What does `git merge --ff-only` do, and when is it useful?

**Answer:** [`git merge --ff-only`](https://git-scm.com/docs/git-merge#Documentation/git-merge.txt---ff-only) resolves the merge only if the branch can be fast-forwarded cleanly, immediately aborting with a non-zero exit code if the branches have diverged. It prevents accidental merge commits in workflows that mandate a strictly linear history.

- **Detailed Explanation:** Developers often pair `--ff-only` with rebasing: first rebase the feature branch onto `main`, then merge into `main` with `--ff-only` to guarantee a clean pointer advance without unexpected merge bubbles.
- **Interviewer Expectation:** Knowing how `--ff-only` enforces linear history without rewriting commits itself.
- **Common Mistake:** Confusing `--ff-only` with `--squash`; `--ff-only` keeps all individual feature commits intact.

```bash
# Abort safely if main and feature have diverged instead of creating a merge commit
git merge --ff-only feature/search-filter
```

### Q11. How does `git merge --squash` work, and why is its result NOT a merge commit?

**Answer:** [`git merge --squash`](https://git-scm.com/docs/git-merge#Documentation/git-merge.txt---squash) calculates the combined tree of all commits from the source branch and stages those changes in the Index without committing or recording a second parent. When you subsequently run `git commit`, Git creates an ordinary **single-parent** commit.

- **Detailed Explanation:** Because `.git/MERGE_HEAD` is intentionally not written during `--squash`, Git forgets the ancestry link to the feature branch. You should delete the source branch afterward rather than continuing to commit on it, or future merges may hit duplicate diff conflicts.
- **Interviewer Expectation:** Recognizing that `--squash` stages changes only and omits second-parent ancestry metadata.
- **Common Mistake:** Expecting `git merge --squash` to create a commit automatically without a follow-up `git commit`.

```bash
# Condense all feature branch changes into the staging area for a single commit
git merge --squash feature/typo-fixes
git commit -m "feat: implement validation and cleanup"
```

### Q12. What is the basic workflow of `git rebase`, and how does it linearize history?

**Answer:** Running [`git rebase <base>`](https://git-scm.com/docs/git-rebase) from a feature branch moves the branch's starting point up to the latest commit of `<base>`, re-applying each feature commit sequentially on top. The resulting history reads as a straight line without fork-and-merge diamonds.

- **Detailed Explanation:** Rebasing makes it appear as though your feature work began right after the newest changes on `main`. This eliminates noisy synchronization merge commits ("Merge branch 'main' into feature") while integrating upstream updates early.
- **Interviewer Expectation:** Ability to articulate directionality—you check out the feature branch and rebase it onto the target base branch.
- **Common Mistake:** Running `git rebase feature` while checked out on `main`, which rewrites `main` instead of the feature branch.

```bash
# Update feature/api onto the latest tip of main
git switch feature/api
git rebase main
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. How does a 3-Way Merge compute changes internally using the common ancestor?

**Answer:** Git locates the shared merge base (`B`) via [`git merge-base`](https://git-scm.com/docs/git-merge-base), then compares `B -> Ours` and `B -> Theirs` independently. If only one side modified a region relative to `B`, Git adopts that change automatically; if both sides modified the same lines differently, Git flags a conflict.

- **Detailed Explanation:** Without the ancestor `B` (a 2-way diff), Git could tell that two branches differ on line 40, but could never tell *which* branch changed line 40 and which branch left it untouched. The merge base supplies the ground truth needed for automatic resolution.
- **Interviewer Expectation:** Explaining *why* three trees (Base, Ours, Theirs) are mathematically required for automated merging.
- **Common Mistake:** Believing Git replays every commit chronologically during a merge instead of diffing three endpoint trees.

```bash
# Inspect the exact common ancestor commit used for a 3-way merge
git merge-base main feature/payment
```

### Q14. How does `git rebase` work under the hood when replaying commits?

**Answer:** Internally, [`git rebase`](https://git-scm.com/docs/git-rebase#_description) finds the merge base between the current branch and target upstream, saves the diffs of each reachable commit on your branch into temporary state under `.git/rebase-merge/`, checks out the target commit in **detached `HEAD`** mode, and applies each patch sequentially.

- **Detailed Explanation:** As each commit is replayed, Git preserves the original **author** name and author date, but updates the **committer** timestamp and parent SHA, producing a new commit hash. Once the final commit succeeds, Git moves your branch ref (`refs/heads/<branch>`) to the new `HEAD`, leaving the old commits dangling until garbage collection.
- **Interviewer Expectation:** Mentioning detached `HEAD`, `.git/rebase-merge/`, patch replay, and branch pointer reassignment at completion.
- **Common Mistake:** Thinking `git rebase` mutates existing commit objects in place rather than writing new objects and moving the branch ref.

```bash
# Rebase current branch onto main and view rewritten commit hashes
git rebase main
git log --oneline --graph -n 5
```

### Q15. Explain the Golden Rule of Rebasing—what breaks if you rebase a shared branch?

**Answer:** If you run [`git rebase`](https://git-scm.com/docs/git-rebase#_recovering_from_upstream_rebase) on a branch that teammates have already pulled and force-push it, you replace commits they already have in their local history with new SHA equivalents. When a teammate next runs a normal `git pull`, Git merges both histories together, duplicating every rebased commit.

- **Detailed Explanation:** Because the teammate's local branch still references the old commit SHAs while the remote now points to rewritten SHAs, Git sees two diverged lineages containing identical code changes. Worse, if the teammate pushes that merge back, all rewritten commits reappear twice in shared history.
- **Interviewer Expectation:** Explaining *how* duplicate commits and diverged graphs emerge when shared history is rewritten.
- **Common Mistake:** Thinking rebasing is unsafe on *all* pushed branches—rebasing a private single-owner PR branch is standard practice when paired with `--force-with-lease`.

```bash
# Safe: rebasing your own unshared feature branch onto main
git switch feature/my-solo-task
git rebase origin/main
```

### Q16. How does Interactive Rebase (`git rebase -i`) work, and what do its core commands do?

**Answer:** [`git rebase -i <base>`](https://git-scm.com/docs/git-rebase#_interactive_mode) opens a todo script listing commits in oldest-to-newest execution order (`top-to-bottom`), allowing you to reorder, combine, edit, or delete commits before replaying them. Its core verbs are `pick`, `reword`, `edit`, `squash`, `fixup`, and `drop`.

- **Detailed Explanation:** `pick` keeps the commit as-is; `reword` pauses to edit only the commit message; `edit` pauses after committing so you can amend files or split commits; `squash` folds changes into the commit **above** it and edits the combined message; `fixup` folds changes upward while dropping its message; `drop` removes the commit completely.
- **Interviewer Expectation:** Knowing that interactive rebase lists commits **oldest at the top** (opposite of `git log`) and that `squash`/`fixup` meld upward into the preceding line.
- **Common Mistake:** Putting `squash` on the very first top line of the todo list, which fails because there is no preceding commit above it to meld into.

```bash
# Interactively curate the last 4 local commits
git rebase -i HEAD~4
```

### Q17. How do `git commit --fixup` and `git rebase -i --autosquash` streamline PR cleanups?

**Answer:** [`git commit --fixup=<sha>`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt---fixupamendltcommitgt) creates a commit titled `fixup! <original subject>` targeting a specific earlier commit. Running [`git rebase -i --autosquash <base>`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---autosquash) then automatically reorders that commit directly beneath its target and marks it with `fixup` in the todo list.

- **Detailed Explanation:** During code review, instead of manually hunting line numbers in `git rebase -i`, you commit small review fixes with `--fixup` as you work and run `--autosquash` once before pushing. Setting `rebase.autoSquash=true` makes interactive rebase perform this reordering automatically.
- **Interviewer Expectation:** Demonstrating clean, idiomatic commit hygiene workflows used by experienced engineers.
- **Common Mistake:** Forgetting `-i` (or `--autosquash` without config) when running `git rebase`, leaving literal `fixup! ...` commit messages in history.

```bash
# Create a targeted fixup commit and automatically fold it into its target commit
git commit --fixup=a1b2c3d
git rebase -i --autosquash main
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. What is the `ort` merge strategy, and why did it replace `recursive` as Git's default?

**Answer:** [`ort`](https://git-scm.com/docs/merge-strategies#Documentation/merge-strategies.txt-ort) ("Ostensibly Recursive's Twin", default since Git 2.34) is a ground-up rewrite of the legacy `recursive` 3-way merge strategy. Like `recursive`, it handles criss-cross merges with multiple merge bases by merging the bases into a virtual ancestor tree, but operates purely in memory without touching the working tree prematurely.

- **Detailed Explanation:** Legacy `recursive` suffered from sluggish rename detection and complex edge cases in nested merges. `ort` delivers dramatically faster rename detection, cleaner conflict reporting, and identical high-level 3-way merge semantics without leaving messy intermediate working-tree state.
- **Interviewer Expectation:** Awareness of modern Git internals (`ort` replacing `recursive` and virtual ancestor synthesis for criss-cross merges).
- **Common Mistake:** Confusing a **merge strategy** (`-s ort`) with a **strategy option** (`-X rename-threshold`).

```bash
# Explicitly invoke the default ort strategy with histogram diffing
git merge -s ort -X diff-algorithm=histogram feature/refactor
```

### Q19. What is the critical difference between `-s ours` and `-X ours` / `-X theirs`?

**Answer:** [`-s ours`](https://git-scm.com/docs/merge-strategies#Documentation/merge-strategies.txt-ours) selects the `ours` **merge strategy**, which completely ignores *all* changes from the incoming branch—even non-conflicting ones—recording a merge commit whose tree matches `HEAD` identically. By contrast, [`-X ours`](https://git-scm.com/docs/merge-strategies#Documentation/merge-strategies.txt-ours-1) (or `-X theirs`) is an option to `ort` that merges non-conflicting changes normally and only auto-favors one side on **conflicting hunks**.

- **Detailed Explanation:** `-s ours` is used to mark an obsolete or superseded release branch as "already merged" in Git's ancestry without importing any of its code. Note also that Git purposefully has **no** `-s theirs` strategy—only `-X theirs` as a conflict-hunk tiebreaker inside `ort`.
- **Interviewer Expectation:** Distinguishing wholesale branch discard (`-s ours`) from conflict-only hunk resolution (`-X ours`).
- **Common Mistake:** Running `git merge -s ours feature` expecting non-conflicting files from `feature` to be included—they are silently dropped!

```bash
# Merge non-conflicting changes normally, auto-resolving conflicts in favor of current HEAD
git merge -X ours feature/config-updates

# Record ancestry without importing ANY file changes from legacy-branch
git merge -s ours legacy-branch
```

### Q20. What is the `octopus` merge strategy, and what is its main limitation?

**Answer:** The [`octopus`](https://git-scm.com/docs/merge-strategies#Documentation/merge-strategies.txt-octopus) strategy is Git's default engine whenever you pass **two or more** branch heads to `git merge` simultaneously, creating a single merge commit with three or more parents. Its strict limitation is that it **refuses** to proceed if any merge conflict requires manual resolution.

- **Detailed Explanation:** Octopus merges are designed for bundling independent, conflict-free topic branches together cleanly (for example, assembling a nightly integration build). If conflicting hunks arise across branches, Git aborts the octopus merge and requires sequential 2-head merges instead.
- **Interviewer Expectation:** Knowing multi-parent merge mechanics and why `octopus` aborts on manual conflicts.
- **Common Mistake:** Trying to force `octopus` to resolve complex overlapping code edits across three branches at once.

```bash
# Bundle three independent, conflict-free topic branches into one multi-parent merge commit
git merge feat/docs feat/logging feat/metrics
```

### Q21. How does `git rebase --onto` transplant a sub-branch onto a completely different base?

**Answer:** [`git rebase --onto <newbase> <upstream> <branch>`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---ontoltnewbasegt) takes all commits reachable from `<branch>` that are **not** reachable from `<upstream>` (`<upstream>..<branch>`) and replays only that exact commit range onto `<newbase>`.

- **Detailed Explanation:** Standard `git rebase main` replays everything since the merge base with `main`. When `topic-b` was branched off `topic-a` instead of `main`, `--onto main topic-a topic-b` surgically detaches `topic-b`'s commits away from `topic-a` and grafts them directly onto `main`.
- **Interviewer Expectation:** Accurate mastery of the three positional arguments (`<newbase>`, `<old-parent-boundary>`, `<target-branch>`).
- **Common Mistake:** Mixing up argument order—remember that `<upstream>` is the exclusive lower boundary (excluded), while `<branch>` is inclusive.

```bash
# Replay commits in (feature-a..feature-b] directly onto main
git rebase --onto main feature-a feature-b
```

### Q22. What happens to existing merge commits during a rebase, and what does `--rebase-merges` do?

**Answer:** By default, [`git rebase`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---rebase-mergesno-rebase-cousins) **flattens** history—it drops any existing merge commits inside the rebased range and replays only the underlying non-merge commits linearly. Passing `--rebase-merges` instructs Git to recreate the internal branch-and-merge topology on top of the new base.

- **Detailed Explanation:** Under `--rebase-merges`, interactive todo lists gain `label`, `reset`, and `merge` directives so sub-branch structures stay intact after rebasing. Without it, local `--no-ff` sub-merges vanish into a flat sequence.
- **Interviewer Expectation:** Knowing default merge-commit dropping behavior vs `--rebase-merges` (which replaced the deprecated `--preserve-merges`).
- **Common Mistake:** Mentioning `--preserve-merges`, which was removed from modern Git due to severe bugs during interactive history editing.

```bash
# Rebase a complex branch onto main while preserving internal merge commits
git rebase --rebase-merges main
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. Scenario: You branched `feature-ui` off `feature-api`, and `feature-api` was squash-merged into `main`. Now rebasing `feature-ui` onto `main` hits massive conflicts! Why, and how do you fix it?

**Answer:** Because `feature-api` was **squash-merged**, `main` contains all of `feature-api`'s code inside a brand-new single commit with no shared commit SHAs. Standard `git rebase main` tries to replay `feature-api`'s original individual commits again on top of the squashed code; resolve this cleanly using [`git rebase --onto`](https://git-scm.com/docs/git-rebase#Documentation/git-rebase.txt---ontoltnewbasegt).

- **Detailed Explanation:** Abort the conflicted rebase first (`git rebase --abort`). Then run `git rebase --onto main feature-api feature-ui` so Git skips every commit belonging to `feature-api` and replays **only** the commits unique to `feature-ui` onto `main`.
- **Interviewer Expectation:** Diagnosing duplicate-patch conflicts after squash merges and applying `rebase --onto` surgically.
- **Common Mistake:** Painstakingly resolving dozens of artificial conflicts commit-by-commit instead of excluding the already-squashed parent range.

```bash
git rebase --abort
git rebase --onto origin/main feature-api feature-ui
```

### Q24. Scenario: Your local feature branch has 10 messy commits ("wip", "typo", "fix test") before opening a review. How do you curate them into 2 clean logical commits without touching `main`?

**Answer:** Use [`git rebase -i main`](https://git-scm.com/docs/git-rebase#_interactive_mode) (or `git rebase -i $(git merge-base HEAD main)`) to open an interactive todo list covering only the commits on your branch since diverging from `main`, then group and meld related commits with `reword`, `squash`, and `fixup`.

- **Detailed Explanation:** Reorder related commits together in the editor if independent, keep `pick` (or `reword`) on the two primary milestone commits, and change the "wip"/"typo" commits beneath each milestone to `fixup`. `main` remains completely untouched because rebase only rewrites the currently checked-out feature branch.
- **Interviewer Expectation:** Using the merge base (`main`) as the interactive rebase boundary rather than guessing commit counts blindly.
- **Common Mistake:** Counting wrong with `HEAD~12` and accidentally rewriting commits that already exist on `main`.

```bash
# Curate only commits introduced on this branch since branching off main
git switch feature/checkout
git rebase -i main
```

### Q25. Scenario: A colleague rebased a shared `integration` branch and force-pushed it while you have 2 unpushed local commits on top of the old `integration`. How do you realign safely?

**Answer:** Do **not** run a standard merge-based `git pull`, which would weave the old rewritten commits back into history. Instead, fetch the updated remote refs and run [`git pull --rebase`](https://git-scm.com/docs/git-pull#Documentation/git-pull.txt---rebase) (which uses `--fork-point` detection) or explicitly transplant your 2 commits with `git rebase --onto`.

- **Detailed Explanation:** Git's local reflog remembers the previous tip of `origin/integration` via `--fork-point`, allowing `git rebase` to recognize which upstream commits were rewritten and replay **only** your 2 local commits onto the new `origin/integration`.
- **Interviewer Expectation:** Knowing how to recover cleanly from an upstream rebase without re-introducing duplicate commits.
- **Common Mistake:** Running `git pull` (merge) and pushing back, forcing everyone on the team to untangle duplicate commit graphs.

```bash
git fetch origin
# Replay only your 2 local commits onto the newly rewritten origin/integration
git rebase --onto origin/integration HEAD~2
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Should an engineering team use `git merge` or `git rebase`?

**Answer:** Most mature teams combine **both**: use [`git rebase`](https://git-scm.com/docs/git-rebase) locally on private feature branches to stay updated with `main` and curate clean commits, then use [`git merge --no-ff`](https://git-scm.com/docs/git-merge) (or squash merge) when integrating reviewed branches into shared `main`.

- **Detailed Explanation:** Rebasing local work avoids cluttering history with "sync main" merge commits and keeps diffs atomic for reviewers. Merging into `main` avoids rewriting shared public history and leaves clear audit records of when features landed.
- **Interviewer Expectation:** Balanced, pragmatic engineering judgment rather than dogmatic "always rebase" or "never rebase" answers.
- **Common Mistake:** Claiming `git rebase` should be used to integrate changes directly onto shared `main` in multi-developer repos.

```bash
# 1. Rebase private feature onto latest main  2. Merge cleanly into main with --no-ff
git switch feature/auth && git rebase main
git switch main && git merge --no-ff feature/auth
```

### Q27. Why does `git log` sometimes show commits out of chronological order after a `git merge` vs `git rebase`?

**Answer:** When [`git log`](https://git-scm.com/docs/git-log#_commit_ordering) displays a merged graph without `--topo-order`, it defaults to reverse chronological order by commit timestamp, interleaving commits from both parallel branches. After `git rebase`, all feature commits are replayed sequentially on top of `main` with fresh committer timestamps.

- **Detailed Explanation:** Because `git rebase` preserves original **author dates** (`AuthorDate`) while updating **commit dates** (`CommitDate`), `git log --format=fuller` reveals both when the code was originally written and when it was rebased. Passing `--graph --topo-order` groups merged branch commits logically without interleaving.
- **Interviewer Expectation:** Distinguishing `AuthorDate` vs `CommitDate` and topological vs chronological log traversal.
- **Common Mistake:** Assuming `git rebase` overwrites the original author timestamp—unless `--reset-author` or `--committer-date-is-author-date` is passed, `AuthorDate` is preserved.

```bash
# Inspect both preserved AuthorDate and updated CommitDate after a rebase
git log --format=fuller -n 2
```

### Q28. Can you undo a completed `git rebase` if the result looks wrong?

**Answer:** Yes—before running a destructive history operation like `git rebase` or `git merge`, Git saves the previous branch tip SHA in `ORIG_HEAD` and records every pointer transition in [`git reflog`](https://git-scm.com/docs/git-reflog). You can restore the exact pre-rebase branch state with `git reset --hard ORIG_HEAD`.

- **Detailed Explanation:** Because rebase creates *new* commit objects rather than deleting old ones immediately, the original pre-rebase commits remain intact inside `.git/objects` until garbage collection expires unreachable reflog entries. Resetting the branch pointer back to `ORIG_HEAD` (or `branch@{1}`) restores the exact prior history.
- **Interviewer Expectation:** Knowing that `ORIG_HEAD` and `reflog` make local rebases completely reversible.
- **Common Mistake:** Panicking that old commits were permanently destroyed the moment `git rebase` finished.

```bash
# Immediately revert the current branch back to its exact pre-rebase commit SHA
git reset --hard ORIG_HEAD
```

</div>

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 04. Branching & HEAD](./04_Git_Branching_and_HEAD_Management.md) | [➡️ Next: 06. Merge Conflicts & Resolution](./06_Merge_Conflicts_and_Resolution.md)

</div>
