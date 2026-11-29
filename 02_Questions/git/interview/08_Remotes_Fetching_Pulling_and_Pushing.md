<div align="center">

# 08. Remotes, Fetching, Pulling and Pushing — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 07. Undoing Changes & Data Recovery](./07_Undoing_Changes_and_Data_Recovery.md) | [➡️ Next: 09. Stashing, Cherry-Picking & Worktrees](./09_Stashing_Cherry_Picking_and_Worktrees.md)

</div>

---

<div align="justify">

## 📊 Topic Classification

| Category | Subtopics Covered |
|:---|:---|
| **Remote Configuration** | `origin` vs `upstream` conventions, `git remote` (`-v`, `add`, `rename`, `remove`, `set-url`, `show`, `prune`) |
| **References & Tracking** | Local branches (`refs/heads/*`) vs remote-tracking branches (`refs/remotes/origin/*`), `-u` / `--set-upstream`, `git branch -vv` |
| **Fetching vs Pulling** | `git fetch` (`--prune` / `-p`), `git pull` (`fetch` + `merge` vs `git pull --rebase`), `pull.ff only` |
| **Pushing & Rejections** | `git push` mechanics, `non-fast-forward` rejections, `push.default`, `git push --atomic` |
| **Safe Force-Pushing & Cleanup** | `git push --force` vs `--force-with-lease` vs `--force-if-includes`, `git push origin --delete` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. Is `origin` a special built-in Git keyword or just a naming convention?

**Answer:** `origin` is purely the **default alias convention** created automatically by [`git clone`](https://git-scm.com/docs/git-clone) to point back to the cloned repository's URL (configurable via `--origin <name>`).

### Q2. What is the core difference between `git fetch` and `git pull`?

**Answer:** [`git fetch`](https://git-scm.com/docs/git-fetch) safely downloads new objects from a remote and updates only remote-tracking branches (`origin/*`) without touching your working tree or local branches, whereas [`git pull`](https://git-scm.com/docs/git-pull) runs `git fetch` immediately followed by `git merge` (or `git rebase`) into your current checked-out branch.

### Q3. Where are local branches vs remote-tracking branches stored inside `.git/refs/`?

**Answer:** Local branches live under `.git/refs/heads/<branch>` (updated when you commit locally), whereas [remote-tracking branches](https://git-scm.com/docs/gitglossary#Documentation/gitglossary.txt-aiddefremote-trackingbrancharemote-trackingbranch) live under `.git/refs/remotes/<remote>/<branch>` (read-only bookmarks updated only when Git communicates with the remote server).

### Q4. What does `-u` (`--set-upstream`) do in `git push -u origin feature`?

**Answer:** Passing [`-u`](https://git-scm.com/docs/git-push#Documentation/git-push.txt--u) pushes the branch and records an **upstream tracking link** in `.git/config` so future `git pull`, `git push`, and `git status` (`ahead/behind`) commands automatically target `origin/feature` without extra arguments.

### Q5. Why does Git reject a push with a `non-fast-forward` error?

**Answer:** A [`non-fast-forward`](https://git-scm.com/docs/git-push#_note_about_fast_forwards) rejection happens when the remote branch contains commits that do **not** exist in your local branch's ancestry (either a teammate pushed new work, or you rebased/amended locally), preventing you from silently overwriting remote commits.

### Q6. Why is `git push --force-with-lease` vastly safer than `git push --force`?

**Answer:** [`git push --force-with-lease`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---force-with-lease) checks that the remote branch's current SHA still matches your local remote-tracking ref (`origin/<branch>`) before overwriting it—aborting safely if a teammate pushed new commits since your last fetch!

### Q7. How do you delete a branch on a remote server without deleting your local copy?

**Answer:** Run [`git push origin --delete <branch>`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---delete) (or refspec shorthand `git push origin :<branch>`) to remove `refs/heads/<branch>` on the remote server while leaving your local branch untouched.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Explain `origin` vs `upstream` in fork workflows, and how to manage remotes with `git remote`.

**Answer:** A **remote** is a named bookmark stored in `.git/config` pointing to another repository's URL (HTTPS or SSH). By convention, **`origin`** points to your own cloned/forked repository where you have push access, while **`upstream`** points to the canonical parent repository you forked from to pull official updates via [`git remote`](https://git-scm.com/docs/git-remote).

- **Detailed Explanation:** You inspect configured fetch/push URLs with `git remote -v`, register a new remote with `git remote add upstream <url>`, rename aliases with `git remote rename`, update URLs (such as switching HTTPS to SSH) with `git remote set-url`, and unregister a remote plus its tracking refs with `git remote remove`.
- **Interviewer Expectation:** Clear `origin` vs `upstream` fork distinction and fluency with core `git remote` subcommands.
- **Common Mistake:** Running `git remote add origin <new-url>` to change an existing URL instead of `git remote set-url origin <new-url>`.

```bash
git remote -v
git remote add upstream git@example.com:org/core-repo.git
git remote set-url origin git@example.com:myuser/core-repo.git
```

### Q9. How do local branches differ from remote-tracking branches (`origin/main`), and can you commit onto `origin/main`?

**Answer:** A **local branch** (`main`, stored in `refs/heads/main`) is a movable pointer you check out and advance directly whenever you run `git commit`. A **remote-tracking branch** (`origin/main`, stored in `refs/remotes/origin/main`) is a **read-only local cache** recording where `main` pointed on `origin` the last time you ran `git fetch` or `git push`.

- **Detailed Explanation:** You **cannot** make commits that advance `origin/main` directly—checking out `origin/main` puts Git into **detached `HEAD`** mode! Even if `origin`'s `main` branch advances on the server 5 minutes later, your local `origin/main` ref never changes automatically until you explicitly run `git fetch` (or `pull`/`push`).
- **Interviewer Expectation:** Understanding that `origin/main` lives **locally inside your `.git/` folder** as a cached bookmark, not live on the network!
- **Common Mistake:** Running `git status` offline and trusting "Your branch is up to date with 'origin/main'" without realizing `origin/main` hasn't been fetched in 3 days!

```bash
# Compare your local main branch against your last-fetched origin/main bookmark
git fetch origin
git log --oneline main..origin/main
```

### Q10. Compare `git fetch` and `git pull`—why do many engineers prefer fetching first?

**Answer:** [`git fetch`](https://git-scm.com/docs/git-fetch) downloads missing commits, trees, and blobs from the remote into `.git/objects` and updates `refs/remotes/origin/*` **without altering your Working Tree, Index, or local branches**. [`git pull`](https://git-scm.com/docs/git-pull) combines `git fetch` with an immediate `git merge` (or `git rebase`) into your active checked-out branch.

- **Detailed Explanation:** Fetching first lets you inspect incoming commits (`git log HEAD..origin/main --stat` or `git diff HEAD...origin/main`) before deciding whether to merge, rebase, or stash WIP work. Blindly running `git pull` can trigger unexpected merge commits or mid-work conflicts in your working directory.
- **Interviewer Expectation:** Articulating the exact equation **`git pull` = `git fetch` + `git merge FETCH_HEAD`** (by default) and why `fetch` is 100% safe at any time.
- **Common Mistake:** Thinking `git fetch` updates your local `main` branch files in the working directory.

```bash
# Safely download remote updates, inspect incoming commits, then fast-forward
git fetch origin
git log --oneline HEAD..origin/main
git merge --ff-only origin/main
```

### Q11. How do upstream tracking branches work, and how do you inspect `[ahead N, behind M]` status?

**Answer:** An **upstream branch** (`@{upstream}` or `@{u}`) links a local branch to a specific remote-tracking branch via `branch.<name>.remote` and `branch.<name>.merge` in `.git/config`. Running [`git branch -vv`](https://git-scm.com/docs/git-branch#Documentation/git-branch.txt--vv) displays every local branch alongside its linked upstream and exact `[ahead N, behind M]` commit counts!

- **Detailed Explanation:** `[ahead 2, behind 1]` means your local branch has 2 commits not yet pushed to `origin/<branch>`, while `origin/<branch>` has 1 fetched commit not yet integrated locally. For live network inspection without fetching, [`git remote show origin`](https://git-scm.com/docs/git-remote) queries the remote server directly and reports which branches are out of date.
- **Interviewer Expectation:** Knowing `git push -u`, `git branch -vv`, `@{u}` shorthand, and what `ahead`/`behind` counts signify.
- **Common Mistake:** Forgetting to run `git fetch` before `git branch -vv`, causing `ahead/behind` numbers to reflect stale cached tracking refs.

```bash
# Fetch latest remote refs, then inspect tracking targets and ahead/behind counts
git fetch --all
git branch -vv
```

### Q12. What are stale remote-tracking branches, and how does `git fetch --prune` clean them up?

**Answer:** When a teammate deletes a merged feature branch on the remote server, regular `git fetch` does **not** automatically delete your local `refs/remotes/origin/<branch>` bookmark—leaving behind a **stale remote-tracking branch**. Passing [`--prune`](https://git-scm.com/docs/git-fetch#Documentation/git-fetch.txt---prune) (`-p`) to `git fetch` (or running `git remote prune origin`) removes all local remote-tracking refs that no longer exist on the remote.

- **Detailed Explanation:** Note that `git fetch --prune` **only** cleans up read-only `refs/remotes/origin/*` bookmarks—it **never** deletes any of your local `refs/heads/*` branches (`git branch -vv` marks orphaned local upstreams with `: gone]`). Setting `git config --global fetch.prune true` automates pruning on every fetch.
- **Interviewer Expectation:** Distinguishing deletion of stale `origin/*` refs from local `refs/heads/*` branches (which show `[origin/feat: gone]` in `git branch -vv`).
- **Common Mistake:** Worrying that `git fetch --prune` will delete local unmerged work in `refs/heads/*`—it never touches local branches!

```bash
# Fetch updates and automatically remove deleted remote-tracking branches
git fetch --prune origin
git config --global fetch.prune true
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. How does `git pull --rebase` differ from default `git pull`, and what does `pull.ff only` solve?

**Answer:** When your local branch has unpushed commits and the remote branch also advanced, a default [`git pull`](https://git-scm.com/docs/git-pull) runs `git merge`, creating an extra "Merge branch 'main' of ..." merge bubble in history. [`git pull --rebase`](https://git-scm.com/docs/git-pull#Documentation/git-pull.txt---rebase) instead fetches `origin/<branch>` and replays your unpushed local commits cleanly on top of the updated remote tip!

- **Detailed Explanation:** In modern Git (2.27+), pulling diverged branches without specifying a strategy prints a warning asking you to configure `pull.rebase` (`false` = merge, `true` = rebase) or `pull.ff = only`. Setting `pull.ff = only` is popular because it fast-forwards cleanly whenever possible and aborts on divergence so you consciously choose `merge` vs `rebase`.
- **Interviewer Expectation:** Explaining why `git pull --rebase` eliminates useless local sync merge bubbles and knowing `pull.ff` / `pull.rebase` configs.
- **Common Mistake:** Letting default `git pull` litter `main` with dozens of trivial "Merge branch 'main' into main" commits every time two developers commit concurrently.

```bash
# Pull by replaying local unpushed commits cleanly on top of updated remote history
git pull --rebase origin main
```

### Q14. What happens internally during `git push`, and why does Git enforce fast-forward pushes by default?

**Answer:** During [`git push`](https://git-scm.com/docs/git-push), your client negotiates with the remote server to identify commit/tree/blob objects the server lacks, transmits them in a compressed packfile, and requests updating the remote ref (`refs/heads/<branch>`). The server checks whether its current branch tip is a **direct ancestor** of the new SHA—if not, it rejects the update as **`non-fast-forward`**!

- **Detailed Explanation:** Fast-forward enforcement guarantees zero silent data loss in collaborative repositories: if Developer A pushed commit `X` and Developer B tries pushing commit `Y` based on `X`'s parent, advancing the remote ref directly to `Y` would orphan `X` on the server! Once the push succeeds, your local Git also updates `refs/remotes/origin/<branch>` to match.
- **Interviewer Expectation:** Explaining ancestor verification on the remote server and packfile transmission.
- **Common Mistake:** Force-pushing reflexively whenever `non-fast-forward` appears on `main` instead of fetching and integrating teammates' new commits!

```bash
# Standard push workflow when rejected by non-fast-forward on a shared branch:
git pull --rebase origin main
git push origin main
```

### Q15. Compare `git push --force` vs `git push --force-with-lease`—why is `--force-with-lease` mandatory after rebasing?

**Answer:** After rebasing or amending a pushed feature branch, your commit SHAs change, triggering a `non-fast-forward` rejection. [`git push --force`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---force) (`-f`) **unconditionally overwrites** the remote branch regardless of what is there, whereas [`git push --force-with-lease`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---force-with-lease) performs a compare-and-swap check (`stale info` rejection if the remote moved since your last fetch)!

- **Detailed Explanation:** Imagine a colleague pushed a helpful fix commit onto your PR branch 2 minutes ago while you were finishing an interactive rebase locally. `git push --force` silently **destroys** your colleague's commit on the server! `git push --force-with-lease` compares the live remote SHA against your local `origin/<branch>`, detects the mismatch, and aborts (`[rejected] (stale info)`)!
- **Interviewer Expectation:** Framing `--force-with-lease` as an optimistic concurrency / compare-and-swap lock against unseen remote updates.
- **Common Mistake:** Using `-f` out of muscle memory on collaborative PR branches and wiping out teammates' commits.

```bash
# Safely update a rebased feature branch only if nobody else pushed to it since last fetch
git push --force-with-lease origin feature/search
```

### Q16. What is a Git refspec (`+refs/heads/*:refs/remotes/origin/*`), and how does it work?

**Answer:** A **[refspec](https://git-scm.com/docs/git-fetch#_configured_remote_tracking_branches)** (`[+]?<src>:<dst>`) is the mapping rule in `.git/config` telling Git how source references (`<src>`) translate to destination references (`<dst>`) during `fetch` or `push`. The default fetch refspec `+refs/heads/*:refs/remotes/origin/*` maps every branch on the remote server into your local `refs/remotes/origin/` namespace.

- **Detailed Explanation:** Notice the leading `+` prefix on fetch refspecs: `+` allows non-fast-forward updates on `refs/remotes/origin/*` so if a teammate legitimately force-pushes a feature branch, your `git fetch` updates `origin/feature` (`(forced update)`) cleanly. On `push`, omitting `<src>` (`git push origin :old-branch`) pushes "nothing" to `<dst>`, which is how refspec branch deletion works under the hood!
- **Interviewer Expectation:** Reading `<src>:<dst>` syntax and knowing why fetch refspecs have a leading `+` while normal pushes do not.
- **Common Mistake:** Reversing `<src>` and `<dst>` mentally—on `fetch`, `<src>` is remote and `<dst>` is local; on `push`, `<src>` is local and `<dst>` is remote!

```bash
# Inspect the configured fetch refspec inside .git/config
git config --get-all remote.origin.fetch
```

### Q17. What is the difference between `git push origin --delete <branch>` and `git fetch --prune`?

**Answer:** [`git push origin --delete <branch>`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---delete) is a **write operation over the network** that deletes `refs/heads/<branch>` on the **remote server** (and deletes your own `origin/<branch>` tracking ref). [`git fetch --prune`](https://git-scm.com/docs/git-fetch#Documentation/git-fetch.txt---prune) is a **local cleanup** for *other teammates* that deletes their stale local `refs/remotes/origin/<branch>` bookmarks after someone else deleted the remote branch!

- **Detailed Explanation:** Full lifecycle of cleaning up a finished branch across a team: (1) Author deletes the remote branch (`git push origin --delete feat`) and their local branch (`git branch -d feat`); (2) Teammates run `git fetch --prune` so stale `origin/feat` entries disappear from their clones.
- **Interviewer Expectation:** Clearly separating server-side branch deletion from client-side tracking-ref synchronization.
- **Common Mistake:** Running `git branch -d feature` locally and assuming that also deletes the branch on `origin`.

```bash
git push origin --delete feature/old-ui   # Delete branch on the remote server
git branch -d feature/old-ui              # Delete local branch in refs/heads/
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. What edge case allows `git push --force-with-lease` to still overwrite a teammate's commit, and how does `--force-if-includes` fix it?

**Answer:** If a background tool (such as an IDE auto-fetch timer or manually running `git fetch`) updates your local `refs/remotes/origin/<branch>` **after** a teammate pushed a commit, **without** you actually integrating that commit into your local branch, `--force-with-lease` sees that `origin/<branch>` matches the server and **allows the overwrite**! Pairing it with [`--force-if-includes`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---force-if-includes) closes this loophole!

- **Detailed Explanation:** `--force-if-includes` inspects your local reflog (`refs/logs/HEAD`) to verify that whatever commit `origin/<branch>` currently points to was actually **visited/integrated** in your local branch's history prior to rewriting—not merely fetched passively in the background!
- **Interviewer Expectation:** Knowing the background-fetch blind spot of `--force-with-lease` and modern `--force-if-includes` protection (Git 2.30+).
- **Common Mistake:** Thinking `--force-with-lease` is 100% immune even when VS Code or terminal prompts run `git fetch` every 3 minutes in the background!

```bash
# Maximum force-push safety: verify remote matches tracking ref AND was integrated locally
git push --force-with-lease --force-if-includes origin feature/auth
```

### Q19. What do `push.default` modes (`simple`, `current`, `upstream`, `matching`) control?

**Answer:** [`push.default`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-pushdefault) dictates what bare `git push` (with no remote/branch arguments) pushes. Modern Git defaults to **`simple`**, which pushes **only the current branch** to its configured upstream tracking branch—and refuses to push if the upstream branch has a different name unless pushing to a triangular workflow remote.

- **Detailed Explanation:** Compare the other modes: `current` pushes the active branch to a remote branch of the **exact same name** (creating it automatically if `push.autoSetupRemote=true` is set in Git 2.37+!); `upstream` pushes to whatever `@{u}` is configured even if named differently; legacy `matching` (pre-Git 2.0) dangerously pushed *all* local branches having matching names on the remote at once!
- **Interviewer Expectation:** Knowing `simple` is the modern default and `push.autoSetupRemote=true` eliminates repetitive `--set-upstream` errors on new branches.
- **Common Mistake:** Not knowing `git config --global push.autoSetupRemote true` exists in modern Git to auto-link new branches on first `git push`.

```bash
# Auto-configure upstream tracking on first 'git push' of any newly created local branch
git config --global push.autoSetupRemote true
```

### Q20. What does `git push --atomic` guarantee when pushing multiple refs?

**Answer:** Normally, if you push multiple branches or a branch plus a release tag in one command (`git push origin main v2.1.0`) and one ref fails (e.g., `main` hits `non-fast-forward`), the other ref (`v2.1.0`) **still succeeds partially** on the server! Passing [`--atomic`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---atomic) guarantees an **all-or-nothing transaction**: if any single ref is rejected, zero refs are updated on the remote!

- **Detailed Explanation:** Atomic pushes prevent half-published release states where a version tag (`v2.1.0`) gets pushed onto the remote repository while the accompanying release commit on `main` was rejected.
- **Interviewer Expectation:** Understanding partial ref-update failure modes vs transactional `--atomic` guarantees.
- **Common Mistake:** Assuming multi-ref `git push origin branch1 branch2` is transactional by default without `--atomic`.

```bash
# Push release branch and annotated tag together atomically (both succeed or both fail)
git push --atomic origin main v2.1.0
```

### Q21. How can you configure separate fetch and push URLs on the same remote (`set-url --push`)?

**Answer:** Using [`git remote set-url --push <name> <url>`](https://git-scm.com/docs/git-remote#Documentation/git-remote.txt-emset-urlem), you can keep a read-only URL (such as fast anonymous HTTPS or an upstream project URL) for `fetch` while routing `push` to a different URL (such as authenticated SSH or disabling accidental pushes to `upstream`!).

- **Detailed Explanation:** A classic safeguard in fork workflows is running `git remote set-url --push upstream DISABLE`—that lets you freely `git fetch upstream` to pull updates from the canonical repo while guaranteeing an accidental `git push upstream main` immediately fails locally!
- **Interviewer Expectation:** Practical mastery of split `fetch` / `push` URLs in `git remote -v`.
- **Common Mistake:** Accidentally pushing private work directly to `upstream` instead of `origin` when you have maintainer write permissions on both.

```bash
# Prevent accidental pushes to 'upstream' while keeping fetch enabled
git remote set-url --push upstream no_push
git remote -v
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. Scenario: You rebased your pushed `feature/cart` branch onto `origin/main`. Now `git status` says "Your branch and 'origin/feature/cart' have diverged (3 and 2 different commits)" and `git push` fails! Why must you NOT run `git pull` here?

**Answer:** Rebasing rewrote your 2 feature commits onto `origin/main` with **brand-new commit SHAs** (`3` commits ahead including new base changes, `2` old pre-rebase commits still sitting on `origin/feature/cart`). Do **NOT** run `git pull`—doing so merges your old pre-rebase commits right back into your rebased branch, duplicating every single feature commit! Instead, update your PR branch cleanly using [`git push --force-with-lease`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---force-with-lease).

- **Detailed Explanation:** Git's `git status` message ("use `git pull` to integrate...") is misleading right after a deliberate rebase because `git status` cannot distinguish unintentional divergence from an intentional history rewrite. Whenever *you* deliberately rewrote a solo feature branch via `rebase` or `commit --amend`, `--force-with-lease` is the intended step.
- **Interviewer Expectation:** Recognizing post-rebase divergence immediately and resisting the reflex to run `git pull`!
- **Common Mistake:** Following the generic `git status` hint blindly (`git pull`), doubling all feature commits in the pull request!

```bash
# Correct post-rebase push for your own feature branch (NEVER git pull after rebasing!)
git push --force-with-lease origin feature/cart
```

### Q23. Scenario: You forked a repository (`origin`), and the original project (`upstream`) is 35 commits ahead. How do you sync your fork's `main` branch cleanly?

**Answer:** Register `upstream` once (`git remote add upstream <url>`), run [`git fetch upstream`](https://git-scm.com/docs/git-fetch), switch to your local `main` branch, fast-forward `main` to `upstream/main` with `git merge --ff-only upstream/main` (or rebase if you accidentally committed on `main`), and push the updated `main` to your fork (`git push origin main`).

- **Detailed Explanation:** Keeping your fork's `main` branch strictly clean (always working in topic branches rather than committing directly on `main`) ensures `git merge --ff-only upstream/main` always succeeds cleanly without merge commits or force pushes.
- **Interviewer Expectation:** Clean three-point triangle flow: `upstream` -> `fetch` -> local `main` (`--ff-only`) -> `push` -> `origin`.
- **Common Mistake:** Committing feature work directly onto your fork's `main` branch, making every future `upstream` sync diverge!

```bash
git fetch upstream
git switch main
git merge --ff-only upstream/main
git push origin main
```

### Q24. Scenario: After 6 months of work, `git branch -a` shows 80 stale `remotes/origin/feature-*` branches that were deleted on the server long ago, plus 15 local branches showing `[origin/feat: gone]`. How do you clean up safely?

**Answer:** First run [`git fetch --prune origin`](https://git-scm.com/docs/git-fetch#Documentation/git-fetch.txt---prune) to purge all 80 stale `remotes/origin/*` tracking refs that no longer exist on the server. Next, inspect `git branch -vv` for local branches marked `: gone]` and delete already-merged local branches safely using `git branch -d <branch>` (avoiding `-D` until verifying unmerged work isn't needed).

- **Detailed Explanation:** Remember why `git branch -d` (lowercase `-d`) is a great safety check: it refuses to delete a local branch unless its commits are reachable from `HEAD` or its upstream—alerting you if one of those `: gone]` branches was squash-merged vs abandoned unmerged!
- **Interviewer Expectation:** Two-tier cleanup (`git fetch --prune` for remote-tracking refs + `git branch -vv` / `git branch -d` for local heads).
- **Common Mistake:** Piping all `: gone]` branches blindly into `git branch -D`, risking deletion of an unpushed local experiment!

```bash
git fetch --prune origin
git branch -vv | grep ": gone]"
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q25. Does `git push` automatically push local tags to the remote server?

**Answer:** **No!** By default, [`git push`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---follow-tags) transfers only branch commits and **never pushes tags** automatically, preventing private local bookmark tags from polluting shared servers. You must explicitly push a specific tag (`git push origin v1.4.0`) or pass `--follow-tags` to push reachable **annotated** tags alongside commits.

- **Detailed Explanation:** Prefer `git push origin <tagname>` or `--follow-tags` over `git push --tags`, because `--tags` indiscriminately pushes *every* lightweight and annotated tag in your local `.git/refs/tags/` folder to the shared server!
- **Interviewer Expectation:** Knowing tags aren't pushed by default and preferring targeted tag pushes (`origin <tag>` / `--follow-tags`) over indiscriminate `--tags`.
- **Common Mistake:** Creating `git tag v1.0.0`, running `git push`, and wondering why the tag doesn't appear on the remote repository!

```bash
git push origin v1.4.0          # Push one specific release tag explicitly
git push --follow-tags          # Push branch commits + reachable annotated tags only
```

### Q26. What happens if you run `git switch origin/feat-login` vs `git switch feat-login`?

**Answer:** Running `git switch feat-login` (when no local `feat-login` exists yet, and `origin/feat-login` exists uniquely) triggers Git's **DWIM ("Do What I Mean") `--guess` behavior**: [`git switch`](https://git-scm.com/docs/git-switch#Documentation/git-switch.txt---guess) automatically creates a new **local branch** `feat-login` set up to track `origin/feat-login`! By contrast, targeting `origin/feat-login` explicitly requires `--detach` (`git checkout origin/feat-login`), placing you in **detached `HEAD`** because remote-tracking refs cannot be committed onto!

- **Detailed Explanation:** If multiple remotes (`origin` and `upstream`) both contain a branch named `feat-login`, Git's `--guess` refuses to guess ambiguously—in that case, specify explicitly via `git switch -c feat-login --track origin/feat-login`.
- **Interviewer Expectation:** Explaining automatic tracking-branch creation (`--guess`) vs detached `HEAD` on `origin/<branch>`.
- **Common Mistake:** Running `git checkout origin/feat-login`, making commits in detached `HEAD`, and wondering why `feat-login` wasn't created!

```bash
# Cleanly create local 'feat-login' tracking 'origin/feat-login' automatically
git fetch origin
git switch feat-login
```

### Q27. How do you link an already-existing local branch to an existing remote branch without pushing?

**Answer:** Run [`git branch --set-upstream-to=origin/<branch> <local-branch>`](https://git-scm.com/docs/git-branch#Documentation/git-branch.txt--ultupstreamgt) (or shorthand `git branch -u origin/<branch>` while checked out on `<local-branch>`). This writes the `remote` and `merge` tracking entries directly into `.git/config` locally without performing any network push!

- **Detailed Explanation:** Conversely, if a local branch is linked to the wrong upstream (for example, accidentally tracking `origin/main` instead of its own feature branch), `git branch --unset-upstream` cleanly removes the tracking configuration.
- **Interviewer Expectation:** Knowing `git branch -u origin/<branch>` and `git branch --unset-upstream`.
- **Common Mistake:** Confusing `git branch -u origin/feat` (links existing `origin/feat`) with `git branch -u feat origin/feat` argument order—put the upstream target right after `-u`!

```bash
# Link the currently checked-out local branch to track origin/feature-metrics
git branch -u origin/feature-metrics
```

</div>

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 07. Undoing Changes & Data Recovery](./07_Undoing_Changes_and_Data_Recovery.md) | [➡️ Next: 09. Stashing, Cherry-Picking & Worktrees](./09_Stashing_Cherry_Picking_and_Worktrees.md)

</div>
