<div align="center">

# 12. Branching Workflows and Collaboration — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 11. Tags, Releases & Versioning](./11_Tags_Releases_and_Versioning.md) | [➡️ Next: 13. Hooks, Submodules & Large Repositories](./13_Hooks_Submodules_and_Large_Repositories.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Core Branching Models** | Centralized Workflow, Feature Branch Workflow, Release Branching (`release/1.x`), backporting vs forward-porting |
| **GitFlow vs Modern Flows** | **GitFlow** (`main`, `develop`, `feature/*`, `release/*`, `hotfix/*`), **GitHub Flow**, **Trunk-Based Development (TBD)** + feature flags |
| **Fork & Upstream Collaboration** | Open-source / cross-team Fork & PR model, `origin` vs `upstream` remotes, syncing forks (`git fetch upstream && git rebase upstream/main`) |
| **PR / MR Merge Strategies** | **Create a Merge Commit (`--no-ff`)** vs **Squash and Merge (`--squash`)** vs **Rebase and Merge** — commit graph & `bisect` trade-offs |
| **Governance & Patch Workflows** | Atomic Pull Requests, `CODEOWNERS`, branch protection rules on `main`, decentralized email patches (`git format-patch`, `git am`, `git request-pull`) |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What is a Git branching workflow?
A **[Git branching workflow](https://git-scm.com/book/en/v2/Git-Branching-Branching-Workflows)** is an agreed team convention governing how branches are named, created, reviewed, and merged so multiple developers collaborate without destabilizing production-ready code.

### Q2. What is the Centralized Workflow in Git?
In the **Centralized Workflow**, every developer clones a single shared repository and commits directly onto `main` (rebasing or merging before `git push`), with no topic or feature branches.

### Q3. What is the Feature Branch Workflow?
In the **Feature Branch Workflow**, `main` never receives direct commits; every bugfix or feature is developed on an isolated short-lived branch (`feat/login`) and reviewed via a Pull Request / Merge Request before merging into `main`.

### Q4. What is the core rule of GitHub Flow?
**GitHub Flow** maintains a **single long-lived branch (`main`)** that is always in a releasable state, paired with short-lived descriptive topic branches merged straight back into `main` after peer code review.

### Q5. What is Trunk-Based Development (TBD)?
**Trunk-Based Development** is a collaboration model where developers integrate small, frequent commits into a single shared trunk (`main`) at least daily (directly or via tiny `<24h` branches), hiding unfinished features behind code-level **feature flags**.

### Q6. In a Fork and Pull Request workflow, what is the difference between `origin` and `upstream`?
By convention in **[`git remote`](https://git-scm.com/docs/git-remote)** setups, **`origin`** points to **your personal forked repository** (where you have push access), while **`upstream`** points to the **original canonical repository** maintained by the project owners.

### Q7. What are the three standard Pull Request / Merge Request integration modes?
Git hosting platforms offer **Create a Merge Commit** (`git merge --no-ff`), **Squash and Merge** (`git merge --squash` + single commit), and **Rebase and Merge** (replaying individual commits linearly onto `main`).

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Why do engineering teams move from the Centralized Workflow to the Feature Branch Workflow as they grow?

**Answer:** In a **Centralized Workflow**, pushing directly to `main` creates constant push rejections (`non-fast-forward`), skips pre-merge peer code review, and allows one broken or unfinished commit to block every other teammate immediately.

- **Detailed Explanation:** Because **[Git branches](https://git-scm.com/docs/git-branch)** are lightweight 41-byte commit pointers, isolating each task on a dedicated feature branch costs zero storage overhead. Developers can push WIP commits freely to their own remote feature branch, discuss diffs asynchronously in a Pull Request, and integrate into `main` only when the change is complete and approved.
- **Interviewer Expectation:** Highlighting isolated parallel work, pre-merge code review, and protecting `main` stability.
- **Common Mistake:** Keeping a "feature branch" unmerged for months—turning lightweight isolation into painful long-lived branch divergence.

```bash
git switch -c feat/user-profile main
# Commit isolated changes and push topic branch for review
git push -u origin feat/user-profile
```

### Q9. Explain the five branch types in classic GitFlow and how commits flow between them.

**Answer:** Classic **GitFlow** uses two permanent branches—**`main`** (official tagged releases only) and **`develop`** (ongoing integration)—supported by three temporary branch categories: **`feature/*`**, **`release/*`**, and **`hotfix/*`**.

- **Detailed Explanation:** **`feature/*`** branches off `develop` and merges back into `develop` (`--no-ff`). When `develop` is feature-complete for a release, **`release/*`** branches off `develop` for final stabilization/bugfixes, then merges into **both** `main` (tagged `vX.Y.Z`) and `develop`. Urgent production bugs branch **`hotfix/*`** directly off `main` and merge back into **both** `main` and `develop`.
- **Interviewer Expectation:** Accurately mapping the base branch and dual merge targets (`main` + `develop`) of `release/*` and `hotfix/*` branches.
- **Common Mistake:** Merging a `hotfix/*` branch only into `main` and forgetting to merge it back into `develop`, causing the exact same bug to regress in the next release!

```bash
# Classic GitFlow hotfix dual-merge pattern
git switch main && git merge --no-ff hotfix/1.2.1 && git tag -a v1.2.1 -m "Hotfix 1.2.1"
git switch develop && git merge --no-ff hotfix/1.2.1
```

### Q10. How does GitHub Flow simplify GitFlow, and what discipline does it require?

**Answer:** **GitHub Flow** eliminates `develop`, `release/*`, and `hotfix/*` ceremonies entirely: every change—whether a feature or urgent bugfix—branches off **`main`**, undergoes Pull Request review, and merges straight back into **`main`**.

- **Detailed Explanation:** Because there is no secondary `develop` staging branch, GitHub Flow requires one strict team rule: **`main` must remain healthy and releasable at all times**. Removing dual-track permanent branches (`main` + `develop`) eliminates whole classes of merge-back omissions, duplicate conflict resolutions, and confusion over which branch holds current truth.
- **Interviewer Expectation:** Contrasting GitHub Flow's single long-lived `main` branch against GitFlow's dual `main` + `develop` structure.
- **Common Mistake:** Adopting GitHub Flow on paper while treating `main` carelessly by merging unreviewed, half-broken feature branches.

```bash
git switch main && git pull --ff-only
git switch -c fix/null-session-crash
```

### Q11. How does the Fork and Pull Request workflow work in open-source and multi-team enterprise projects?

**Answer:** Contributors clone their own server-side **fork** (`origin`) where they have full branch push permissions, push a topic branch to `origin`, and open a cross-repository **Pull Request** asking maintainers to pull from `fork:feat-branch` into `upstream:main`.

- **Detailed Explanation:** Because Git is fundamentally distributed, maintainers never need to grant write access on the canonical `upstream` repository to accept code contributions. Maintainers can even fetch a contributor's fork branch locally (`git fetch https://.../fork.git feat-branch`) to inspect and test commits before merging into `upstream`.
- **Interviewer Expectation:** Explaining security isolation (zero write access needed on `upstream`) and the `origin` (fork) vs `upstream` (canonical) two-remote topology.
- **Common Mistake:** Cloning `upstream` directly when you lack push permissions, then getting `Permission denied` on `git push` until you add your fork remote.

```bash
# Configure 'upstream' alongside 'origin' inside a cloned fork
git remote add upstream https://example.com/canonical-org/project.git
git remote -v
```

### Q12. How do you keep a forked repository and your active feature branch synchronized with `upstream/main`?

**Answer:** Run **[`git fetch upstream`](https://git-scm.com/docs/git-fetch)** to download new canonical commits, fast-forward your local `main` via `git switch main && git merge --ff-only upstream/main` (pushing to `origin main`), and rebase your feature branch onto `upstream/main`.

- **Detailed Explanation:** Never make direct commits on your fork's `main` branch—keep `main` strictly as a clean mirror of `upstream/main` so `git merge --ff-only upstream/main` always succeeds cleanly without artificial merge commits! Then update your topic branch with `git rebase upstream/main` so your Pull Request applies cleanly onto the latest project tip.
- **Interviewer Expectation:** Keeping fork `main` clean (`--ff-only` from `upstream/main`) and rebasing topic branches onto `upstream/main`.
- **Common Mistake:** Running `git pull origin main` expecting it to fetch changes from the canonical `upstream` repository automatically.

```bash
git fetch upstream
git switch main && git merge --ff-only upstream/main && git push origin main
git switch feat/parser && git rebase upstream/main
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. When is GitFlow still the right choice, and why have most web/SaaS teams moved away from it?

**Answer:** **GitFlow** fits **scheduled, multi-version packaged software** (desktop apps, embedded firmware, on-prem enterprise releases, mobile app store review cycles), whereas it slows down **high-frequency web services** that release continuously from a single active version.

- **Detailed Explanation:** Even Vincent Driessen (GitFlow's creator) updated his original post noting that teams delivering continuous single-version software should use simpler trunk/GitHub flows! In high-frequency teams, maintaining both `develop` and `main` plus `release/*` freeze branches creates needless ceremonial merge commits and delays small low-risk fixes behind batch release windows.
- **Interviewer Expectation:** Nuanced engineering trade-off analysis (multi-version/scheduled release cadence -> GitFlow/Release Branches; continuous single-version -> GitHub Flow/TBD) rather than dogmatic "X is always bad."
- **Common Mistake:** Using full GitFlow for a small microservice where `main` and `develop` sit identical 99% of the week except for extra merge boilerplate.

```bash
# Inspect divergence between develop and main in a GitFlow repo
git log --oneline --left-right main...develop
```

### Q14. In Trunk-Based Development, how do engineers merge daily into `main` if a feature takes three weeks to build?

**Answer:** Instead of isolating unfinished work on a 3-week Git branch, **Trunk-Based Development** isolates unfinished behavior in **application code** using **feature flags (toggles)** or **branch-by-abstraction**, allowing tiny `<24h` sub-branches to merge into `main` daily without exposing incomplete UI or logic.

- **Detailed Explanation:** Long-lived Git branches defer integration until the very end—causing painful semantic and textual "merge hell" when two engineers refactor overlapping modules in ignorance of each other. Merging small vertical or dark-launched slices into `main` every day surfaces refactoring collisions immediately while diffs are only 50–150 lines long!
- **Interviewer Expectation:** Explaining how code-level feature flags/abstractions decouple **code integration** (daily into `main`) from **feature release** (toggled on when complete).
- **Common Mistake:** Equating Trunk-Based Development with "recklessly pushing unreviewed broken code straight to `main`"—scaled TBD still uses tiny `<24h` short-lived branches and fast peer review!

```bash
# Short-lived TBD branch (<1 day lifespan) adding dark-launched backend logic
git switch -c feat/new-billing-calc main
```

### Q15. Compare the three PR integration modes: Merge Commit (`--no-ff`), Squash and Merge (`--squash`), and Rebase and Merge!

**Answer:** **Merge Commit (`--no-ff`)** preserves every branch commit *plus* an explicit 2-parent merge bubble; **Squash and Merge** condenses all PR commits into **one single linear commit** on `main`; and **Rebase and Merge** replays every individual PR commit **linearly** onto `main` with new SHAs and no merge bubble.

- **Detailed Explanation:**
  - **Merge Commit (`--no-ff`):** Best audit fidelity and easiest whole-feature revert (`git revert -m 1`), at the cost of a non-linear railroad commit graph (`git log --first-parent` keeps `main` readable!).
  - **Squash and Merge:** Keeps `main` ultra-clean (`1 PR = 1 atomic commit`) even if the author made 15 messy `"fix typo"` commits, and makes `git bisect` + `git revert` trivial—at the cost of discarding granular sub-commits on `main`.
  - **Rebase and Merge:** Gives a clean linear graph *and* preserves well-crafted individual commits, but requires every intermediate commit in the PR to compile cleanly so `git bisect` isn't poisoned!
- **Interviewer Expectation:** Comparing graph topology, `git bisect` health, `git revert` simplicity, and commit-SHA rewriting across all three modes.
- **Common Mistake:** Using **Rebase and Merge** on PRs full of broken intermediate `"WIP"` commits, which breaks `git bisect` across `main`!

```bash
# View clean PR-by-PR summary even in a Merge-Commit (--no-ff) repository!
git log --first-parent --oneline main
```

### Q16. In a Release Branching model (`release/1.x`, `release/2.x`), compare backporting vs forward-porting bugfixes.

**Answer:** **Mainline-first + cherry-pick backporting** lands every bugfix on **`main` first**, then runs `git cherry-pick -x` onto supported older `release/*` branches; **forward-porting** commits the fix on the oldest affected `release/*` branch first and merges/cherry-picks forward up to `main`.

- **Detailed Explanation:** Most modern open-source projects (including Git, Go, and Python) prefer **mainline-first + cherry-pick backporting** because fixing `main` first guarantees a regression can never reappear in the next major release! Forward-porting (`release/1.x -> release/2.x -> main`) avoids duplicate SHAs if merged upward, but breaks down once `main` diverges structurally from legacy `1.x` code.
- **Interviewer Expectation:** Explaining why "commit to `main` first, then `cherry-pick -x` backport to `release/X.Y`" prevents lost fixes on future releases.
- **Common Mistake:** Fixing a bug directly on `release/1.2` under deadline pressure and forgetting to land it on `main`, re-shipping the bug in `v2.0.0`!

```bash
# Mainline-first backport: after fix abc1234 lands on main, backport to release/2.1
git switch release/2.1
git cherry-pick -x abc1234
```

### Q17. What is an "atomic" Pull Request, and how do `CODEOWNERS` and branch protection rules enforce collaboration quality?

**Answer:** An **atomic Pull Request** encapsulates **one cohesive logical change** that leaves the codebase working on its own; **`CODEOWNERS`** automatically routes PR review requests to domain owners by file path, and **branch protection rules** reject direct pushes, force-pushes, and unapproved merges to `main`.

- **Detailed Explanation:** Mixing a dependency upgrade, whitespace reformatting across 40 files, and a critical bugfix in one 2,000-line PR slows reviews to a crawl and makes reverting the bugfix impossible without reverting everything else. A `.github/CODEOWNERS` (or `CODEOWNERS`) file uses `.gitignore`-like path globs (e.g., `/src/auth/ @security-team`) paired with branch protection requiring code-owner sign-off before merging.
- **Interviewer Expectation:** Connecting small single-purpose PRs (faster review + clean `git revert`) with path-based `CODEOWNERS` and protected `main` rules (no `--force` push, required reviews, linear history if desired).
- **Common Mistake:** Allowing repository administrators to bypass branch protection casually with `git push --force origin main`, rewriting shared team history.

```text
# Example CODEOWNERS file routing path-based reviews automatically
*                   @core-maintainers
/src/crypto/        @security-reviewers
/db/migrations/     @database-team
```

### Q18. How does Git's native decentralized email patch workflow operate via `git format-patch` and `git am`?

**Answer:** **[`git format-patch`](https://git-scm.com/docs/git-format-patch)** exports each commit in a range into numbered RFC-2822 `.patch` files preserving full author metadata and commit messages, and **[`git am`](https://git-scm.com/docs/git-am)** ("apply mailbox") reconstructs those exact commits onto a maintainer's branch.

- **Detailed Explanation:** Unlike `git diff` + `git apply` (which only transfers raw file text deltas without commit messages, author names, or multi-commit boundaries), `git format-patch` + `git am -3` transfers complete multi-commit series across email lists (`git send-email`), air-gapped networks, or bug trackers—which is still how Git itself and the Linux kernel develop today! Passing `-3` (`--3way`) lets `git am` fall back to 3-way merge via blob SHAs recorded in the patch header if lines shifted.
- **Interviewer Expectation:** Contrasting `git format-patch` / `git am` (preserves commits, authors, timestamps, multi-commit series) against `git diff` / `git apply` (raw uncommitted patch text only).
- **Common Mistake:** Applying a `format-patch` file with `git apply` instead of `git am`, losing the contributor's author attribution and commit message!

```bash
git format-patch -o ./patches main..feat/driver-fix   # Contributor exports .patch series
git am -3 ./patches/*.patch                           # Maintainer applies commits cleanly
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q19. Why do severe repeated merge conflicts happen if you keep committing on a branch AFTER it was merged via "Squash and Merge"?

**Answer:** **Squash and Merge** creates a brand-new single-parent commit on `main` **without recording your feature branch tip as a second merge parent**; therefore, Git's `merge-base` stays frozen back at where your branch *originally* forked, causing Git to re-merge old changes again and collide with the squashed commit!

- **Detailed Explanation:** In a true `git merge`, the merge commit connects both lineages so future merges use the latest merge point as the new common ancestor (`merge-base`). Because Squash and Merge hides that ancestry link from the DAG, reusing a squashed branch (or trying to use Squash and Merge between long-lived `develop` and `main` branches!) guarantees chronic conflicts. **Rule:** Always delete a feature branch immediately after Squash and Merge and start fresh from updated `main`!
- **Interviewer Expectation:** Explaining the missing second parent pointer in the commit DAG -> stale `git merge-base` -> repeated 3-way merge collisions.
- **Common Mistake:** Using **Squash and Merge** to merge a long-lived `develop` branch into `main`—destroying merge ancestry between the two permanent branches!

```bash
# Always delete merged topic branches and start follow-up PRs from fresh main
git switch main && git pull --ff-only
git branch -D feat/already-squashed
git switch -c feat/follow-up-fix
```

### Q20. What happens to stacked (dependent) feature branches when the base PR is integrated via Squash and Merge or Rebase and Merge?

**Answer:** Suppose `feat-part2` branches off `feat-part1`: once `feat-part1` merges into `main` via Squash or Rebase, its commit SHAs on `main` **change**, leaving `feat-part2` still carrying the *old* duplicate `feat-part1` commits—requiring **[`git rebase --onto main <old-part1-tip> feat-part2`](https://git-scm.com/docs/git-rebase)** (or `--update-refs`)!

- **Detailed Explanation:** Plain `git rebase main` sometimes skips patch-equivalent commits automatically, but fails with ugly conflicts if reviewers requested minor tweaks on `feat-part1` right before squashing! Explicitly cutting at `<old-part1-tip>` with `git rebase --onto main feat-part1 feat-part2` tells Git to transplant *only* the commits unique to `feat-part2` cleanly onto the new `main`. Furthermore, enabling `rebase.updateRefs = true` updates stacked local branch pointers automatically when editing base branches locally!
- **Interviewer Expectation:** Mastering `git rebase --onto <newbase> <oldbase> <branch>` and modern `--update-refs` for stacked PR workflows.
- **Common Mistake:** Opening `feat-part2` targeting `main` after `feat-part1` squashed and seeing all of `feat-part1`'s old commits cluttering `feat-part2` with conflicts.

```bash
# Transplant ONLY commits after old feat/part1 onto updated origin/main
git fetch origin
git rebase --onto origin/main feat/part1 feat/part2
```

### Q21. Why does Git reject creating branch `feat/auth/oauth` if a branch named `feat/auth` already exists?

**Answer:** Inside `.git/refs/heads/` (and ref namespace semantics even when packed), Git maps `/` branch prefixes directly to **filesystem directory hierarchies**—and no filesystem or Git ref store allows **`refs/heads/feat/auth`** to be **both a regular file and a directory** simultaneously!

- **Detailed Explanation:** When branch `feat/auth` exists, `.git/refs/heads/feat/auth` is a file containing a commit SHA, so attempting `git switch -c feat/auth/oauth` fails (`cannot lock ref ... 'refs/heads/feat/auth' exists; cannot create 'refs/heads/feat/auth/oauth'`). Even if refs are packed inside `.git/packed-refs`, Git enforces the exact same hierarchical D/F (directory/file) conflict constraint across local and remote fetches.
- **Interviewer Expectation:** Explaining the `.git/refs/heads/` file-vs-directory (`D/F`) namespace constraint behind hierarchical `/` branch naming conventions.
- **Common Mistake:** Naming a temporary branch `release` (`refs/heads/release`), blocking every teammate from pushing `release/1.0` (`refs/heads/release/1.0`) to `origin`!

```bash
# Avoid bare category names like 'release' or 'feat'; always use consistent leaf names:
git switch -c release/2.0     # Good: refs/heads/release/ is consistently a directory
```

### Q22. How do `git request-pull` and signed merges (`git merge -S` / `--verify-signatures`) work in high-trust maintainer workflows?

**Answer:** **[`git request-pull <start> <url> [end]`](https://git-scm.com/docs/git-request-pull)** generates a standardized summary of branch URL, commit range, diffstat, and commit log for mailing-list pull requests, while **`git merge --verify-signatures -S`** verifies the contributor's signed tag/commits before creating a cryptographically signed merge commit!

- **Detailed Explanation:** In decentralized lieutenant/benevolent-dictator workflows (such as the Linux kernel), subsystem maintainers publish signed tags on public Git servers and send `git request-pull` summaries rather than using a single centralized web host. When the top-level maintainer merges that signed tag (`git merge --verify-signatures`), Git embeds the contributor's verified cryptographic tag signature *inside* the merge commit header (`mergetag` header) permanently!
- **Interviewer Expectation:** Awareness of distributed Git collaboration beyond single-vendor web PRs (`git request-pull`, signed tag merges, `mergetag` verification).
- **Common Mistake:** Believing "Pull Request" is a proprietary web-platform invention rather than a core concept built into Git (`git request-pull`) since early Git history.

```bash
git request-pull v2.4.0 https://git.example.org/alice/repo.git tags/net-fixes-2.5
git merge --verify-signatures -S FETCH_HEAD
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. Scenario: An open-source contributor committed Feature A directly onto their fork's `main` branch and opened a PR. Before Feature A is reviewed, they want to open a second independent PR for Bugfix B, and `upstream/main` has also moved ahead. How do you untangle their repository?

**Answer:** Rescue Feature A onto a dedicated branch (`git branch feat/feature-a main`), hard-reset their local and fork `main` back to match **`upstream/main`** (`git switch main && git fetch upstream && git reset --hard upstream/main`), re-open Feature A's PR from `feat/feature-a`, and branch `fix/bugfix-b` cleanly off `upstream/main`!

- **Detailed Explanation:** Committing directly on a fork's `main` branch traps the contributor: any new commits pushed to fork `main` automatically leak into the open PR, and they have no clean base branch for a second independent PR! Note that resetting fork `main` (`git push --force-with-lease origin main`) will close or invalidate the PR opened from `fork:main`, so preserving `feat/feature-a` first ensures zero work is lost.
- **Interviewer Expectation:** Preserving work onto a named branch first, resetting fork `main` to `upstream/main`, and spawning independent branches off `upstream/main`.
- **Common Mistake:** Branching `fix/bugfix-b` off the polluted fork `main`, accidentally bundling all of unmerged Feature A's commits inside Bugfix B's Pull Request!

```bash
git fetch upstream
git branch feat/feature-a main && git push -u origin feat/feature-a
git switch main && git reset --hard upstream/main && git push --force-with-lease origin main
git switch -c fix/bugfix-b upstream/main
```

### Q24. Scenario: Your 8-person team works on 3-week feature branches and spends every third Friday locked in painful, bug-ridden merge conflicts. Which workflow changes and Git habits eliminate this bottleneck?

**Answer:** Transition toward **GitHub Flow or Trunk-Based Development** by slicing features into **small atomic PRs (`<200–400` lines, `<1–2` days lifespan)** behind feature flags, rebasing active branches onto `origin/main` daily, and enabling **[`rerere.enabled`](https://git-scm.com/docs/git-rerere)** locally.

- **Detailed Explanation:** Merge conflict difficulty grows **quadratically**, not linearly, with branch age and diff size—two 3-week branches refactoring shared interfaces diverge semantically in ways no merge tool can auto-resolve. Merging small backward-compatible increments daily (schema/interface prep PR -> dark-launched logic PR -> UI toggle PR) shrinks integration drift to hours instead of weeks.
- **Interviewer Expectation:** Diagnosing long-lived branches as the root cause and prescribing vertical PR slicing, feature flags, and daily `fetch` + `rebase` integration.
- **Common Mistake:** Adding *more* intermediate integration branches (`dev-team-a`, `qa-staging`) to "buffer" conflicts—which actually delays integration further and multiplies merge overhead!

```bash
# Daily habit on short-lived feature branches to catch drift early
git fetch origin
git rebase origin/main
```

### Q25. Scenario: Enterprise customers run both `v1.x` (`release/1.x`) and `v2.x` (`release/2.x`), while active development targets `v3.0` on `main`. A critical auth vulnerability exists across all three lines. How should the fix flow through Git?

**Answer:** Develop, review, and merge the minimal atomic security fix on **`main` first**, then backport it to `release/2.x` (`git cherry-pick -x <sha>` via a backport PR) and to `release/1.x` (resolving structural adaptations if `1.x` code differs), cutting annotated signed patch tags (`v2.4.3`, `v1.9.8`).

- **Detailed Explanation:** Keeping the security fix commit strictly **atomic** on `main` (zero opportunistic `v3.0` refactoring mixed in!) makes `git cherry-pick -x` apply cleanly onto older `release/2.x` and `release/1.x` trees. Recording `-x` (or backport PR links) creates a bidirectional audit trail verifying that all three supported lines received the CVE patch.
- **Interviewer Expectation:** Atomic security commit on `main` first -> isolated `cherry-pick -x` backport branches targeting `release/2.x` and `release/1.x` -> signed patch tags.
- **Common Mistake:** Mixing `v3.0`-specific helper syntax into the security fix commit on `main`, forcing a complete rewrite when cherry-picking onto `release/1.x`.

```bash
git switch -c backport/cve-fix-2.x origin/release/2.x
git cherry-pick -x <main-security-fix-sha>
git push -u origin backport/cve-fix-2.x
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Which Pull Request merge strategy is "best": Merge Commit, Squash and Merge, or Rebase and Merge?

**Answer:** There is no single universal winner—**Squash and Merge** is the most popular default for product teams wanting `1 PR = 1 clean atomic commit` on `main`, **Rebase and Merge** suits disciplined teams crafting clean multi-commit narratives, and **Merge Commit (`--no-ff`)** suits workflows needing explicit branch lineage preservation.

- **Detailed Explanation:** What matters most is **team-wide consistency** enforced via repository settings: mixing random merge bubbles, squashes, and messy un-squashed WIP commits makes `git log`, `git bisect`, and automated changelog generation unpredictable. Even in Merge-Commit repositories, knowing `git log --first-parent` gives you the exact same clean one-line-per-PR view as Squash and Merge!
- **Interviewer Expectation:** Explaining trade-offs objectively (`1 PR = 1 commit` bisect/revert simplicity vs granular history preservation) and emphasizing repository-level consistency.
- **Common Mistake:** Claiming `git merge --no-ff` "ruins history forever" without knowing `git log --first-parent` exists.

```bash
# Inspect top-level feature integrations cleanly regardless of merge bubbles
git log --first-parent --oneline -n 15 main
```

### Q27. Should feature branches be deleted immediately after merging into `main`?

**Answer:** **Yes**—once a feature branch is merged into `main`, all of its commits (or squashed changes) are permanently reachable from `main`, so keeping stale `feat/*` pointers only clutters `git branch -a`, slows human navigation, and invites accidental reuse of squashed branches!

- **Detailed Explanation:** Remember that deleting a branch in Git (`git branch -d` locally or `git push origin --delete` / automatic post-PR branch deletion) deletes **only the 41-byte pointer**, never the merged commits in `main`'s history! Developers should also run **[`git fetch --prune`](https://git-scm.com/docs/git-fetch)** (or set `git config --global fetch.prune true`) so deleted remote branches clean up from local `origin/*` lists automatically.
- **Interviewer Expectation:** Confirming merged commits stay safe in `main` DAG history, recommending immediate branch cleanup, and mentioning `fetch.prune = true`.
- **Common Mistake:** Hoarding 300 merged `feat/*` branches on `origin` out of fear that deleting the branch pointer will delete historical commits from `main`!

```bash
git config --global fetch.prune true
git branch -d feat/completed-task
```

### Q28. Before opening or updating a Pull Request, should you `git merge main` or `git rebase main` onto your feature branch?

**Answer:** Prefer **[`git rebase origin/main`](https://git-scm.com/docs/git-rebase)** (followed by `git push --force-with-lease` on your *own* feature branch) when you want a clean, linear commit series free of noisy `"Merge branch 'main' into feat/..."` commits; use **`git merge origin/main`** if multiple teammates are actively committing together on that shared feature branch!

- **Detailed Explanation:** Rebasing your solo feature branch places your commits cleanly atop the latest `origin/main`, making code review diffs easier to step through commit-by-commit. However, the **Golden Rule of Rebasing** still applies: never rebase a branch that *other* developers have checked out and are actively basing commits on without explicit coordination—merge `origin/main` instead in shared-branch cases!
- **Interviewer Expectation:** Recommending `rebase` + `--force-with-lease` for solo PR branches while respecting the Golden Rule of Rebasing (`merge` on multi-author shared branches).
- **Common Mistake:** Using `git push --force` instead of safer **`git push --force-with-lease`** after rebasing a PR branch!

```bash
git fetch origin
git rebase origin/main
git push --force-with-lease origin feat/my-pr
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 11. Tags, Releases & Versioning](./11_Tags_Releases_and_Versioning.md) | [➡️ Next: 13. Hooks, Submodules & Large Repositories](./13_Hooks_Submodules_and_Large_Repositories.md)

</div>

</div>
