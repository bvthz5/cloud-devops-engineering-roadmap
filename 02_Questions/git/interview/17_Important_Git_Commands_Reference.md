<div align="center">

# 17. Important Git Commands Reference

**Git Interview Preparation System • Classified Syntax, Options & Interview Use Cases**

[🏠 Master Index](./README.md) | [⬅️ Prev: 16. Scenario-Based Questions](./16_Scenario_Based_Interview_Questions.md) | [➡️ Next: 18. Quick Revision & Common Mistakes](./18_Quick_Revision_and_Common_Mistakes.md)

</div>

---

<div align="justify">

## 📋 Command Classification Overview

In Git technical interviews, interviewers test both **everyday Porcelain commands** (`status`, `add`, `commit`, `switch`, `merge`, `rebase`) and **diagnostic/recovery & Plumbing commands** (`reflog`, `bisect`, `blame`, `cat-file`, `rev-parse`). Below are **80+ essential Git commands** classified into 11 functional groups.

| # | Functional Category | Core Commands Included |
|:---:|:---|:---|
| **1** | **Setup, Init & Configuration** | `git init`, `git clone`, `git config`, `git help` |
| **2** | **Staging, Commits & File Operations** | `git status`, `git add`, `git commit`, `git rm`, `git mv` |
| **3** | **Branching & HEAD Navigation** | `git branch`, `git switch`, `git checkout` |
| **4** | **Merging, Rebasing & Cherry-Picking** | `git merge`, `git rebase`, `git cherry-pick`, `git rerere` |
| **5** | **Undoing Changes & Data Recovery** | `git restore`, `git reset`, `git revert`, `git clean`, `git reflog`, `git fsck` |
| **6** | **Remotes & Synchronization** | `git remote`, `git fetch`, `git pull`, `git push` |
| **7** | **Stashing & Parallel Worktrees** | `git stash`, `git worktree` |
| **8** | **History, Diff, Blame & Debugging** | `git log`, `git show`, `git diff`, `git shortlog`, `git blame`, `git bisect`, `git grep` |
| **9** | **Tags, Releases & Patching** | `git tag`, `git describe`, `git archive`, `git format-patch`, `git am`, `git apply` |
| **10** | **Submodules, Large Repos & Security** | `git submodule`, `git subtree`, `git sparse-checkout`, `git verify-commit`, `git filter-repo` |
| **11** | **Internal Plumbing & Maintenance** | `git cat-file`, `git hash-object`, `git ls-tree`, `git ls-files`, `git rev-parse`, `git update-ref`, `git gc` |

---

## 1. Setup, Initialization & Configuration

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git init`](https://git-scm.com/docs/git-init)** | `git init [-b main]`, `git init --bare` | Initializes a new `.git` repository (`--bare` creates a working-tree-less central remote repo). |
| **[`git clone`](https://git-scm.com/docs/git-clone)** | `git clone <url>`, `--depth 1`, `--filter=blob:none` | Clones a remote repo (`--depth 1` shallow clone; `--filter=blob:none` fast blobless clone). |
| **[`git config`](https://git-scm.com/docs/git-config)** | `git config [--global\|--local] --list --show-origin` | Reads/writes config (`--system` < `--global` < `--local` < `--worktree` precedence). |
| **[`git help`](https://git-scm.com/docs/git-help)** | `git help <verb>`, `git <verb> -h` | Opens the full manual page or concise CLI flag summary (`-h`) for any Git subcommand. |

---

## 2. Staging, Commits & File Operations

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git status`](https://git-scm.com/docs/git-status)** | `git status`, `git status -sb` | Shows working tree and staging area state (`-sb` gives compact two-column `XY` codes + branch info). |
| **[`git add`](https://git-scm.com/docs/git-add)** | `git add -A`, `git add -u`, `git add -p` | Stages changes into Index (`-A` all tracked/untracked, `-u` tracked only, `-p` interactive hunk selection). |
| **[`git commit`](https://git-scm.com/docs/git-commit)** | `git commit -m "msg"`, `--amend`, `-S` | Snapshots staged Index to history (`--amend` rewrites tip commit; `-S` GPG/SSH signs commit). |
| **[`git rm`](https://git-scm.com/docs/git-rm)** | `git rm file`, `git rm --cached secret.env` | Deletes file and stages removal (`--cached` untracks file from Index **while keeping local file on disk**). |
| **[`git mv`](https://git-scm.com/docs/git-mv)** | `git mv old_name.py new_name.py` | Renames/moves a tracked file and stages both the old deletion and new addition in one step. |

---

## 3. Branching & HEAD Navigation

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git branch`](https://git-scm.com/docs/git-branch)** | `git branch -vv`, `-a`, `-d`, `-D`, `-m` | Lists/manages branches (`-vv` shows upstream & ahead/behind; `-d` safe delete merged; `-D` force delete). |
| **[`git switch`](https://git-scm.com/docs/git-switch)** | `git switch -c feat`, `git switch -` | Modern dedicated command for switching/creating branches (`-` toggles back to previous branch). |
| **[`git checkout`](https://git-scm.com/docs/git-checkout)** | `git checkout -b feat`, `git checkout <sha>` | Legacy multi-purpose command that switches branches, detaches `HEAD` on a commit/tag, or restores files. |

---

## 4. Merging, Rebasing & Cherry-Picking

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git merge`](https://git-scm.com/docs/git-merge)** | `git merge --no-ff`, `--ff-only`, `--squash`, `--abort` | Joins branch histories (`--no-ff` forces a 2-parent merge commit; `--abort` cancels conflicted merge). |
| **[`git rebase`](https://git-scm.com/docs/git-rebase)** | `git rebase main`, `git rebase -i HEAD~4`, `--onto` | Replays commits onto a new base creating linear history and new SHAs (`-i` squashes/rewords/reorders). |
| **[`git cherry-pick`](https://git-scm.com/docs/git-cherry-pick)** | `git cherry-pick -x <sha>`, `--no-commit` | Copies specific commit patches onto current `HEAD` (`-x` appends `(cherry picked from commit ...)`). |
| **[`git rerere`](https://git-scm.com/docs/git-rerere)** | `git config --global rerere.enabled true` | "Reuse Recorded Resolution" — remembers how you resolved a conflict and auto-applies it on repeat rebases. |

---

## 5. Undoing Changes & Data Recovery

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git restore`](https://git-scm.com/docs/git-restore)** | `git restore file`, `git restore --staged file` | Modern file-level undo: discards unstaged working-tree edits or unstages (`--staged`) from Index safely. |
| **[`git reset`](https://git-scm.com/docs/git-reset)** | `git reset [--soft \| --mixed \| --hard] HEAD~1` | Moves current branch pointer backward (`--soft` keeps staged; `--mixed` keeps unstaged; `--hard` wipes both). |
| **[`git revert`](https://git-scm.com/docs/git-revert)** | `git revert <sha>`, `git revert -m 1 <merge_sha>` | Safely undoes a published commit by creating a **new inverse commit** without rewriting shared history. |
| **[`git clean`](https://git-scm.com/docs/git-clean)** | `git clean -nfd`, `git clean -fdx` | Removes untracked files/directories (`-n` mandatory dry-run preview first; `-x` also removes ignored files). |
| **[`git reflog`](https://git-scm.com/docs/git-reflog)** | `git reflog`, `git reset --hard HEAD@{2}` | Displays chronological log of local `HEAD` movements (90 days default) to rescue lost commits/branches. |
| **[`git fsck`](https://git-scm.com/docs/git-fsck)** | `git fsck --lost-found` | Verifies `.git/objects` integrity and locates unreachable/dangling commits and blobs. |

---

## 6. Remotes & Synchronization

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git remote`](https://git-scm.com/docs/git-remote)** | `git remote -v`, `add`, `set-url`, `prune origin` | Manages remote repository aliases (`origin`, `upstream`) and cleans stale remote-tracking refs. |
| **[`git fetch`](https://git-scm.com/docs/git-fetch)** | `git fetch --all --prune` (`-p`) | Safely downloads new commits/refs into `origin/*` **without modifying** local branches or working files. |
| **[`git pull`](https://git-scm.com/docs/git-pull)** | `git pull`, `git pull --rebase`, `--ff-only` | Runs `git fetch` immediately followed by `git merge` (or `git rebase` when `--rebase` is passed). |
| **[`git push`](https://git-scm.com/docs/git-push)** | `git push -u origin feat`, `--force-with-lease`, `--delete` | Uploads commits (`--force-with-lease` safely refuses force-push if a teammate pushed unseen commits!). |

---

## 7. Stashing & Parallel Worktrees

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git stash`](https://git-scm.com/docs/git-stash)** | `git stash push -u -m "wip"`, `list`, `pop`, `apply` | Temporarily shelves uncommitted changes (`-u` includes untracked files; `pop` applies + drops if conflict-free). |
| **[`git worktree`](https://git-scm.com/docs/git-worktree)** | `git worktree add ../hotfix hotfix-1`, `list`, `remove` | Checks out a second branch in a separate folder sharing the same `.git` database—no stashing required. |

---

## 8. History, Diff, Blame & Debugging

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git log`](https://git-scm.com/docs/git-log)** | `git log --oneline --graph --all`, `-S "str"`, `-p` | Inspects commit history (`-S` pickaxe finds when a string/function was added or removed; `--follow` tracks renames). |
| **[`git diff`](https://git-scm.com/docs/git-diff)** | `git diff`, `git diff --staged`, `git diff A..B` | Compares Working Tree vs Index (no args), Index vs `HEAD` (`--staged`), or any two commits/branches. |
| **[`git show`](https://git-scm.com/docs/git-show)** | `git show <sha>`, `git show main:config.yaml` | Displays metadata + diff of a commit, or prints file contents from any historical revision without checkout. |
| **[`git blame`](https://git-scm.com/docs/git-blame)** | `git blame -w -C -L 10,30 app.py` | Shows which commit and author last modified each line (`-w` ignores whitespace; `-C` tracks moved code). |
| **[`git bisect`](https://git-scm.com/docs/git-bisect)** | `git bisect start`, `bad`, `good v1.0`, `run ./test.sh` | Performs `O(log N)` binary search across hundreds of commits to pinpoint the exact commit that introduced a bug. |
| **[`git grep`](https://git-scm.com/docs/git-grep)** | `git grep -n "TODO"` `[<commit>]` | Ultra-fast regex search across tracked files (or inside any historical commit tree without checking it out). |

---

## 9. Tags, Releases, Submodules & Plumbing

| Command | Syntax & Key Flags | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`git tag`](https://git-scm.com/docs/git-tag)** | `git tag -a v1.2.0 -m "Release"`, `git push origin v1.2.0` | Creates release markers (`-a` annotated object with tagger/date/msg vs bare lightweight tag; `-s` signed). |
| **[`git describe`](https://git-scm.com/docs/git-describe)** | `git describe --tags --always` | Generates human-readable version string (`v1.2.0-4-g8f3a12b`) relative to nearest reachable tag. |
| **[`git archive`](https://git-scm.com/docs/git-archive)** | `git archive -o app.tar.gz HEAD` | Exports a clean `.tar.gz` or `.zip` snapshot of a tree without including `.git/` history. |
| **[`git submodule`](https://git-scm.com/docs/git-submodule)** | `git submodule update --init --recursive` | Initializes and checks out nested external Git repositories pinned to exact gitlink commit SHAs. |
| **[`git cat-file`](https://git-scm.com/docs/git-cat-file)** | `git cat-file -t <sha>`, `git cat-file -p <sha>` | Plumbing tool that inspects raw `.git/objects` type (`blob`, `tree`, `commit`, `tag`) and pretty-printed content. |
| **[`git rev-parse`](https://git-scm.com/docs/git-rev-parse)** | `git rev-parse HEAD`, `--short HEAD`, `--show-toplevel` | Plumbing resolver used in scripts to turn symbolic refs (`HEAD`, `main~2`) into exact 40-char commit SHAs. |
| **[`git gc`](https://git-scm.com/docs/git-gc)** | `git gc --prune=now` | Compresses loose objects into delta-compressed `.pack` packfiles and prunes expired unreachable objects. |

---

<div align="center">

[🏠 Back to Master Index](./README.md) | [⬅️ Prev: 16. Scenario-Based Questions](./16_Scenario_Based_Interview_Questions.md) | [➡️ Next: 18. Quick Revision & Common Mistakes](./18_Quick_Revision_and_Common_Mistakes.md)

</div>

</div>
