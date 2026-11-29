<div align="center">

# 🌿 Complete Git Interview Questions & Answers

**A Structured, Readable & Classified Git Interview Preparation System (Beginner to Advanced)**

[![Scope: Pure Git & Workflows](https://img.shields.io/badge/Scope-Pure_Git_%26_Workflows-F05032?style=for-the-badge&logo=git&logoColor=white)](./README.md)
[![Coverage: Porcelain & Plumbing](https://img.shields.io/badge/Coverage-CLI_%26_.git_Internals-24292F?style=for-the-badge&logo=github&logoColor=white)](./15_Git_Internals_and_Plumbing.md)
[![Modules: 18 Guides](https://img.shields.io/badge/Modules-18_Classified_Guides-0077B6?style=for-the-badge)](./README.md)

</div>

---

<div align="justify">

## 🎯 1. Overview & Objective

Welcome to the **Complete Git Interview Preparation System** — a cleanly organized, interview-ready knowledge base designed for **Software Engineers, Systems Administrators, Junior DevOps Engineers, and Senior Platform/DevOps** technical interviews.

Every guide in this directory is formatted to be **aligned, justified, clearly classified, and concise**—giving you crisp spoken answers, internal `.git` explanations, real-world Git commands, collaboration workflows, and common interview pitfalls without bloated walls of text.

> **Focused Git Scope:** This system focuses exclusively on **Git concepts, Git CLI operations, `.git` internals, data recovery, and collaborative version-control workflows** (excluding external CI/CD pipelines, Docker, Kubernetes, Terraform, Ansible, cloud platforms, and hands-on lab assignments).

---

## 💡 2. Sample Quick-Read Interview Questions

Below is a preview of the concise, readable style used throughout this system:

- **What is the difference between `git fetch` and `git pull`?**  
  **[`git fetch`](https://git-scm.com/docs/git-fetch)** safely downloads new commits and updates remote-tracking branches (`origin/main`) **without modifying** your local branches or working files. **[`git pull`](https://git-scm.com/docs/git-pull)** runs `git fetch` immediately followed by `git merge` (or `git rebase` with `--rebase`) into your current branch.

- **What is a Git `blob` vs. a `tree` object?**  
  Inside `.git/objects`, a **`blob`** stores only the raw content bytes of a file (**never its filename**), whereas a **`tree`** object stores directory entries mapping filenames and permission modes to `blob` and sub-`tree` SHA hashes.

- **What is the difference between `git merge` and `git rebase`?**  
  **[`git merge`](https://git-scm.com/docs/git-merge)** joins two diverged branches non-destructively via a 2-parent merge commit preserving exact history, whereas **[`git rebase`](https://git-scm.com/docs/git-rebase)** replays your branch's commits onto a new base—creating brand-new commit SHAs and a clean linear history.

- **Why should you use `git push --force-with-lease` instead of `git push --force`?**  
  **`--force`** blindly overwrites the remote branch even if a teammate pushed new commits. **[`--force-with-lease`](https://git-scm.com/docs/git-push#Documentation/git-push.txt---force-with-lease)** verifies that the remote branch still matches your last-fetched `origin/<branch>` SHA and safely aborts if unseen commits exist.

---

## 📂 3. Complete 18-Module Classified Directory

Each category file (`01`–`15`) contains **6 structured parts**: *(1) Quick Revision Simple Q&As, (2) Basic Questions, (3) Intermediate Questions, (4) Advanced Questions, (5) Category Scenarios, and (6) Frequently Asked Questions (FAQs)*.

| # | Interview Guide | Core Classified Subtopics Covered | Level |
|:---:|:---|:---|:---:|
| **01** | **[Git Fundamentals & Architecture](./01_Git_Fundamentals_and_Architecture.md)** | What is Git, DVCS vs CVCS, Snapshots vs Deltas, Three States & Three Trees, SHA-1/SHA-256 Integrity, `git init` (`--bare`) vs `git clone` | Basic → Adv |
| **02** | **[Configuration & Ignore Rules](./02_Git_Configuration_and_Ignore_Rules.md)** | `git config` Scopes & Precedence (`system`/`global`/`local`), Identity & `includeIf`, `CRLF` vs `LF` (`autocrlf`, `.gitattributes`), Aliases, `.gitignore` & `git rm --cached` | Basic → Adv |
| **03** | **[Staging, Commits & Core Commands](./03_Staging_Commits_and_Core_Commands.md)** | Daily CLI Matrix, `git status -s`, Index Purpose, `git add` (`.`, `-A`, `-u`, `-p`), `git commit` (`--amend`, Atomic Commits), `git rm`, `git mv` & `git restore` | Basic → Adv |
| **04** | **[Branching & HEAD Management](./04_Git_Branching_and_HEAD_Management.md)** | 41-Byte Branch Pointers (`refs/heads/`), Symbolic `HEAD`, Detached `HEAD` Rescue, `git branch` (`-vv`, `-d`/`-D`), `git switch` vs `checkout`, `HEAD~N` vs `HEAD^N` | Basic → Adv |
| **05** | **[Merging & Rebasing](./05_Merging_and_Rebasing.md)** | Fast-Forward vs 3-Way Merge (`--no-ff`), Squash Merge, `ort` Strategy, `git rebase` Mechanics, Golden Rule of Rebasing, Interactive Rebase (`rebase -i`, `--onto`) | Basic → Adv |
| **06** | **[Merge Conflicts & Resolution](./06_Merge_Conflicts_and_Resolution.md)** | Why Conflicts Happen, Conflict Markers (`zdiff3`), `--ours` vs `--theirs` Flip in Merge vs Rebase, Resolution Workflow, `--abort`, Binary Conflicts & `git rerere` | Basic → Adv |
| **07** | **[Undoing Changes & Data Recovery](./07_Undoing_Changes_and_Data_Recovery.md)** | `git reset` (`--soft`, `--mixed`, `--hard`), `git revert` (`-m 1` Merge Reverts), `git restore`, `git clean`, `git reflog` 90-Day Recovery & `git fsck --lost-found` | Basic → Adv |
| **08** | **[Remotes, Fetch, Pull & Push](./08_Remotes_Fetching_Pulling_and_Pushing.md)** | `origin` vs `upstream`, `refs/remotes/`, Upstream Tracking (`-u`), `git fetch` (`--prune`) vs `git pull` (`--rebase`), Non-Fast-Forward Push & `--force-with-lease` | Basic → Adv |
| **09** | **[Stashing, Cherry-Picking & Worktrees](./09_Stashing_Cherry_Picking_and_Worktrees.md)** | `git stash` (`-u`, `-p`, `pop` vs `apply`, `stash branch`), `git cherry-pick` (`-x`, Ranges, Conflicts) & Parallel `git worktree` Hotfix Workflows | Basic → Adv |
| **10** | **[History, Logs, Diff, Blame & Bisect](./10_History_Logs_Diff_Blame_and_Bisect.md)** | `git log` (`--graph`, `A..B` vs `A...B`, Pickaxe `-S` vs `-G`), `git show`, `git diff` (`--staged`), `git blame` (`-w`, `-C`, `.git-blame-ignore-revs`) & `git bisect` | Basic → Adv |
| **11** | **[Tags, Releases & Versioning](./11_Tags_Releases_and_Versioning.md)** | Tags vs Branches, Lightweight vs Annotated Tags (`-a`), Signed Tags (`-s`), Semantic Versioning, Pushing Tags (`--follow-tags`), Retagging Risks, `describe` & `archive` | Basic → Adv |
| **12** | **[Branching Workflows & Collaboration](./12_Branching_Workflows_and_Collaboration.md)** | GitFlow vs GitHub Flow vs Trunk-Based Development, Fork & Upstream Sync, PR/MR Integration Modes (Merge vs Squash vs Rebase), `CODEOWNERS` & Protected Branches | Basic → Adv |
| **13** | **[Hooks, Submodules & Large Repos](./13_Hooks_Submodules_and_Large_Repositories.md)** | Client vs Server Git Hooks (`core.hooksPath`), Submodules (`gitlink` SHA) vs Subtrees, Monorepos, Shallow (`--depth`) & Blobless Clones, `sparse-checkout` & Git LFS | Basic → Adv |
| **14** | **[Git Security, Signing & Best Practices](./14_Git_Security_Signing_and_Best_Practices.md)** | Author Spoofing vs GPG/SSH Commit Signing (`-S`), Scrubbing Leaked Secrets (`git filter-repo` + Rotation), `safe.directory`, SSH vs PAT Auth & Untrusted Clone Risks | Basic → Adv |
| **15** | **[Git Internals & Plumbing](./15_Git_Internals_and_Plumbing.md)** | `.git/` Anatomy, Content-Addressable Storage, 4 Object Types (`blob`, `tree`, `commit`, `tag`), Plumbing (`cat-file`, `hash-object`, `rev-parse`), Refspecs, Packfiles & `git gc` | Basic → Adv |
| **16** | **[Scenario-Based Interview Questions](./16_Scenario_Based_Interview_Questions.md)** | **20 Production Git Scenarios:** Leaked Secrets, Hard-Reset Recovery, Detached `HEAD`, Faulty Merge Revert, Force-Push Recovery, `git bisect`, Rebase Traps & More | Real-World |
| **17** | **[Important Git Commands Reference](./17_Important_Git_Commands_Reference.md)** | **80+ Classified Git Porcelain & Plumbing Commands:** Syntax, Essential Flags & Interview Use Cases across 11 Categories | Cheat Sheet |
| **18** | **[Quick Revision & Common Mistakes](./18_Quick_Revision_and_Common_Mistakes.md)** | **Top 50 Rapid-Fire Simple Q&As**, **`reset`/`revert`/`restore` & PR Strategy Matrices**, and **Top 15 Common Git Interview Mistakes** | Rapid Review |

---

## 🗺️ 4. Recommended 4-Stage Study Sequence

| Stage | Target Audience / Goal | Modules to Complete |
|:---:|:---|:---|
| **Stage 1: Core Git Foundations** | Freshers & Juniors mastering snapshots, config, `.gitignore`, staging, atomic commits, and branching | Modules **01 → 02 → 03 → 04** |
| **Stage 2: History Control & Remotes** | Engineers mastering `merge` vs `rebase`, conflicts, `reset` vs `revert`, `reflog` rescue, and remotes | Modules **05 → 06 → 07 → 08** |
| **Stage 3: Productivity & Team Workflows** | Mid/Senior candidates mastering `stash`/`worktree`, `bisect`/`blame`, tags, GitFlow vs Trunk, and PR modes | Modules **09 → 10 → 11 → 12** |
| **Stage 4: Internals, Security & Triage** | Senior/DevOps candidates mastering hooks, submodules, `filter-repo`, `.git/objects` plumbing, and 20 scenarios | Modules **13 → 14 → 15 → 16 → 17 → 18** |

---

## ✅ 5. Interview Preparation Progress Tracker

Check off each category as you gain confidence answering out loud:

### Topic Mastery Checklist
- [ ] **01. Git Fundamentals & Architecture** — Can explain snapshots vs deltas, the Three Trees, and bare repositories clearly.
- [ ] **02. Configuration & Ignore Rules** — Know config precedence, `CRLF`/`LF` handling, and `git rm --cached` for tracked files.
- [ ] **03. Staging, Commits & Core Commands** — Mastered `git add -p`, `--amend`, atomic commit messages, and `git restore`.
- [ ] **04. Branching & HEAD Management** — Understand 41-byte branch refs, Detached `HEAD` recovery, and `HEAD~N` vs `HEAD^N`.
- [ ] **05. Merging & Rebasing** — Can contrast `--no-ff`, `--squash`, `git rebase -i`, and the Golden Rule of Rebasing.
- [ ] **06. Merge Conflicts & Resolution** — Understand why `--ours` and `--theirs` reverse meaning during `rebase`, plus `git rerere`.
- [ ] **07. Undoing Changes & Recovery** — Know `--soft`/`--mixed`/`--hard` reset, `git revert -m 1`, and `git reflog` recovery cold.
- [ ] **08. Remotes, Fetch, Pull & Push** — Can explain `origin` vs `upstream`, `fetch` vs `pull --rebase`, and `--force-with-lease`.
- [ ] **09. Stashing, Cherry-Picking & Worktrees** — Comfortable comparing `stash pop` vs `apply`, `cherry-pick -x`, and `git worktree`.
- [ ] **10. History, Logs, Diff, Blame & Bisect** — Know `A..B` vs `A...B`, pickaxe `-S`, `git blame -w -C`, and `git bisect` binary search.
- [ ] **11. Tags, Releases & Versioning** — Understand Lightweight vs Annotated tags, SemVer, and `--follow-tags`.
- [ ] **12. Branching Workflows & Collaboration** — Can evaluate GitFlow vs GitHub Flow vs Trunk-Based Development and PR merge modes.
- [ ] **13. Hooks, Submodules & Large Repos** — Understand client vs server hooks, submodules vs subtrees, blobless clones, and LFS.
- [ ] **14. Git Security & Best Practices** — Can explain GPG/SSH commit signing (`-S`) and secret remediation via `git filter-repo`.
- [ ] **15. Git Internals & Plumbing** — Know `blob`/`tree`/`commit`/`tag` objects, `cat-file -p`, refspecs, packfiles, and `git gc`.

### Final Readiness Milestones
- [ ] **16. Scenario Triage Mastery** — Practiced explaining all 20 real-world Git troubleshooting scenarios out loud.
- [ ] **17. Command Reference Review** — Reviewed flags across all 11 Git command categories.
- [ ] **18. Rapid-Fire & Mistakes Check** — Completed the Top 50 short Q&As and eliminated all 15 common misconceptions.

</div>
