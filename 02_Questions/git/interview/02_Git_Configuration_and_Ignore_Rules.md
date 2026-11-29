<div align="center">

# 02. Git Configuration and Ignore Rules — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[⬅️ Prev: 01. Fundamentals & Architecture](./01_Git_Fundamentals_and_Architecture.md) | [🏠 Master Index](./README.md) | [➡️ Next: 03. Staging, Commits & Core Commands](./03_Staging_Commits_and_Core_Commands.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Config Scopes & Precedence** | `--system`, `--global`, `--local`, `--worktree`, `-c key=val`, `git config --list --show-origin` |
| **Identity & Multi-Account Setup** | `user.name`, `user.email`, `user.useConfigOnly`, conditional `includeIf` for work vs personal directories |
| **Cross-OS Line Endings & Core Settings** | `LF` vs `CRLF`, `core.autocrlf`, `.gitattributes` (`* text=auto`), `init.defaultBranch`, `core.editor`, `pull.rebase`, `rerere.enabled` |
| **Productivity & Aliases** | Git subcommand aliases and shell (`!`) aliases via `alias.<name>` |
| **Ignore Rules & File Tracking** | `.gitignore` globs (`*`, `**`, `?`, `!`, `/`), `.git/info/exclude`, `core.excludesFile`, `git rm --cached`, `.gitkeep` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What are the main configuration scopes in `git config`?
**[`git config`](https://git-scm.com/docs/git-config)** supports four file-backed scopes—**`--system`** (all OS users), **`--global`** (current user across all repos), **`--local`** (current `.git/config`, default), and **`--worktree`**—plus one-off CLI overrides via **`git -c key=value`**.

### Q2. Which configuration level wins when the same setting exists in multiple scopes?
More specific scopes always override broader ones in strict ascending priority: **`--system` < `--global` < `--local` < `--worktree` < `-c key=value` (CLI) / environment variables**.

### Q3. How do you find out which exact config file sets a Git option?
Run **[`git config --list --show-origin --show-scope`](https://git-scm.com/docs/git-config#Documentation/git-config.txt---show-origin)** (or `git config --show-origin --get <key>`) to display the exact file path and scope supplying every effective setting.

### Q4. What does a `.gitignore` file do?
A **[`.gitignore`](https://git-scm.com/docs/gitignore)** file defines glob patterns instructing Git to ignore matching **untracked** files (such as build artifacts, logs, `node_modules/`, or `.env`) so `git status` and `git add` skip them automatically.

### Q5. Why does `.gitignore` have zero effect on a file that was already committed earlier?
`.gitignore` applies **only to untracked files**; once a file is recorded in `.git/index`, Git tracks every change to it until you explicitly untrack it using **[`git rm --cached <file>`](https://git-scm.com/docs/git-rm)**.

### Q6. How do you track an empty directory in Git?
Because Git tracks content blobs rather than empty folders, teams commit an empty placeholder file—by convention named **`.gitkeep`** (or a `.gitignore` inside that folder)—so a `tree` entry exists for the directory.

### Q7. What is the difference between `LF` and `CRLF` line endings across operating systems?
Linux and macOS terminate text lines with a single **Line Feed (`LF`, `\n`)**, whereas Windows traditionally uses **Carriage Return + Line Feed (`CRLF`, `\r\n`)**, managed in Git via **[`.gitattributes`](https://git-scm.com/docs/gitattributes)** and `core.autocrlf`.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Explain all `git config` scopes, their file locations across OSs, and exact precedence order.

**Answer:** **[`git config`](https://git-scm.com/docs/git-config)** cascades from lowest to highest precedence: **`--system`** (`/etc/gitconfig` or `<GitInstall>\etc\gitconfig` on Windows) < **`--global`** (`~/.gitconfig` or `~/.config/git/config`) < **`--local`** (`.git/config`) < **`--worktree`** (`.git/config.worktree`) < CLI **`git -c key=val`**.

- **Detailed Explanation:** When you run `git config key val` inside a repository without specifying a scope flag, Git defaults to `--local`, writing solely to `.git/config`. Inspecting merged settings with `--show-origin` immediately reveals whether an unexpected behavior stems from a repository override or user-wide global config.
- **Interviewer Expectation:** Naming the exact config file paths and clearly stating the bottom-to-top override hierarchy.
- **Common Mistake:** Thinking `--global` overrides `--local` because "global" sounds stronger, when `--local` actually wins inside a repo.

```bash
# Inspect all active settings with their scope and source file path
git config --list --show-origin --show-scope
```

### Q9. Why are `user.name` and `user.email` required, and does Git authenticate them by default?

**Answer:** Every Git `commit` object permanently bakes **`user.name`** and **`user.email`** into its immutable `author` and `committer` headers (affecting the commit's SHA hash). By default, **[Git](https://git-scm.com/docs/git-commit#_commit_information)** does **not** verify ownership of that email unless cryptographic commit signing (GPG/SSH) is enabled.

- **Detailed Explanation:** Git separates repository transport authentication (SSH keys or HTTPS tokens used during `git push`) from commit authorship metadata. Setting `--global` defines your default identity everywhere, while `--local` overrides it inside individual client or work repositories.
- **Interviewer Expectation:** Knowing that `user.name`/`user.email` are baked into commit hashes and are unverified metadata unless signed via `commit.gpgsign`.
- **Common Mistake:** Confusing `git config user.email` with SSH/HTTPS login credentials for remote servers.

```bash
# Set default global identity and override email locally in one repo
git config --global user.name "Alex Rivera"
git config --local user.email "alex@company.example"
```

### Q10. What do `init.defaultBranch`, `core.editor`, and `pull.rebase` control in daily Git usage?

**Answer:** **`init.defaultBranch`** sets the initial branch name (typically `main`) created by `git init`; **`core.editor`** defines the text editor launched for interactive commit/rebase prompts; **`pull.rebase`** controls whether [`git pull`](https://git-scm.com/docs/git-pull) rebases (`true`) or merges (`false`) local commits onto upstream updates.

- **Detailed Explanation:** When launching external GUI editors like VS Code (`code --wait`), passing a blocking `--wait` flag in `core.editor` is essential; otherwise the editor process returns immediately to the shell and Git aborts or commits an empty message before you type anything.
- **Interviewer Expectation:** Explaining practical behavior of core workflow keys, including why GUI editors require `--wait`.
- **Common Mistake:** Setting `core.editor "code"` without `--wait`, causing interactive commits and `git rebase -i` to close prematurely.

```bash
# Configure standard developer defaults globally
git config --global init.defaultBranch main
git config --global core.editor "vim"
git config --global pull.rebase true
```

### Q11. How do you configure Git aliases, and how do shell aliases (`!`) differ from subcommand aliases?

**Answer:** Git aliases map short names under `alias.<shortcut>` in **[`git config`](https://git-scm.com/docs/git-config)** to longer Git subcommands (e.g., `git st` -> `status -sb`). Prefixing an alias value with **`!`** executes it as an arbitrary `/bin/sh` shell command starting from the repository's root directory.

- **Detailed Explanation:** Git intentionally prevents aliases from shadowing built-in Git commands (`alias.commit` is ignored so scripts never break). Shell aliases (`!`) allow piping or chaining multiple commands, even on Windows via bundled Git Bash `sh`.
- **Interviewer Expectation:** Knowing both standard Git subcommand aliases and `!` shell-execution aliases, plus built-in command protection.
- **Common Mistake:** Including the leading word `git` inside a regular subcommand alias (`git config --global alias.st "git status"` fails without `!`).

```bash
# Define a compact log alias and a shell-executed alias
git config --global alias.lg "log --oneline --graph --decorate -n 15"
git config --global alias.root '!pwd'
```

### Q12. Explain `.gitignore` pattern rules: `*`, `**`, `?`, leading `/`, and trailing `/`.

**Answer:** In **[`.gitignore`](https://git-scm.com/docs/gitignore)**, `*` matches zero or more characters except `/`, `?` matches any single non-`/` character, and `**` matches across nested directory boundaries. A **leading `/`** anchors the pattern to the `.gitignore` file's directory, while a **trailing `/`** matches **directories only**.

- **Detailed Explanation:** Without a leading or middle slash, `*.log` matches `app.log` and `var/logs/app.log` at any depth. By contrast, `/build/` ignores only the root `build` directory while leaving `src/build/` or a file named `build` trackable.
- **Interviewer Expectation:** Distinguishing anchored (`/dist`) vs recursive (`dist`) patterns and file-vs-directory (`logs/`) matching.
- **Common Mistake:** Writing `logs` without a trailing `/` when intending to ignore only directories, accidentally ignoring a source file named `logs`.

```bash
# Typical .gitignore rules demonstrating anchoring and directory matching
# /dist/        -> root dist directory only
# **/*.tmp      -> .tmp files at any nested depth
# build/        -> any directory named build anywhere
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Compare `.gitignore`, `.git/info/exclude`, and global `core.excludesFile`—when should each be used?

**Answer:** **[`.gitignore`](https://git-scm.com/docs/gitignore)** is committed into the repository to share project-wide ignore rules (`dist/`, `*.pyc`) with all teammates. **`.git/info/exclude`** applies locally to one repository without being committed, while **`core.excludesFile`** (`~/.config/git/ignore`) ignores user-specific OS/editor files across **all** repositories on your machine.

- **Detailed Explanation:** Polluting a shared team `.gitignore` with every contributor's personal OS or editor quirks (`.DS_Store`, `Thumbs.db`, `.vscode/`, `*.swp`) creates clutter. Placing personal OS/IDE artifacts in global `core.excludesFile` and personal scratch notes (`notes.local.md`) in `.git/info/exclude` keeps project `.gitignore` focused strictly on build and runtime artifacts.
- **Interviewer Expectation:** Matching each of the three ignore mechanisms to team-shared, repo-private, and machine-global use cases.
- **Common Mistake:** Committing `.git/info/exclude` expectations—anything inside `.git/` is local only and never pushed to remotes.

```bash
# Configure a global user-level ignore file for OS/editor noise
git config --global core.excludesFile ~/.config/git/ignore
```

### Q14. How does negation (`!`) work in `.gitignore`, and why does `!logs/important.log` often fail?

**Answer:** A leading **`!`** re-includes a file excluded by an earlier pattern in **[`.gitignore`](https://git-scm.com/docs/gitignore)** (last matching rule wins). However, Git **cannot** re-include a file if any of its **parent directories** is excluded (`logs/`), because Git skips traversing ignored directories entirely for performance.

- **Detailed Explanation:** If `logs/` is ignored, Git never descends into `logs/` to evaluate `!logs/important.log`. To ignore everything inside `logs/` *except* `important.log`, ignore the directory's **contents** using `logs/*` instead of ignoring the directory itself (`logs/`), and then place `!logs/important.log` on the line below.
- **Interviewer Expectation:** Explaining Git's directory-traversal optimization rule (`logs/*` + `!logs/keep.txt` works; `logs/` + `!logs/keep.txt` fails).
- **Common Mistake:** Placing `!important.log` *above* `*.log` (since `.gitignore` evaluates top-to-bottom, `*.log` below it overrides the negation).

```gitignore
# Correct pattern order to ignore a folder's files except one file
logs/*
!logs/.gitkeep
!logs/important.log
```

### Q15. How do you untrack a file that was already committed without deleting it from your disk?

**Answer:** Add the file pattern to `.gitignore` and run **[`git rm --cached <path>`](https://git-scm.com/docs/git-rm)** (use `-r` for directories), followed by `git commit`. This removes the entry from `.git/index` and future commits while leaving the physical file intact in your Working Directory.

- **Detailed Explanation:** Note two critical caveats: first, the file's historical contents **still remain inside past commits** in `.git/objects` (so leaked secrets still require credential rotation and history rewriting); second, when teammates pull this commit, Git will delete their tracked copy unless they back up local untracked state.
- **Interviewer Expectation:** Knowing `git rm --cached` and explicitly noting that historical commits still retain past versions of the file.
- **Common Mistake:** Running plain `git rm .env` without `--cached`, which deletes `.env` from both the index and the local filesystem.

```bash
# Untrack an accidentally tracked .env file while keeping it on disk
echo ".env" >> .gitignore
git rm --cached .env
git commit -m "Stop tracking local .env configuration"
```

### Q16. How should cross-platform teams manage `LF` vs `CRLF` line endings using `core.autocrlf`?

**Answer:** Git stores text files canonically inside `.git/objects` with **`LF`** line endings. With **[`core.autocrlf`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-coreautocrlf)**, Windows users historically set `true` (converts `LF` -> `CRLF` on checkout and `CRLF` -> `LF` on commit), while Linux/macOS users set `input` (converts accidental `CRLF` -> `LF` on commit only, never modifying checkout).

- **Detailed Explanation:** Setting `core.autocrlf=true` on Linux or Windows Subsystem for Linux (WSL) breaks Unix shell scripts (`#!/bin/bash\r` fails with `bad interpreter: No such file or directory`). Even on Windows, modern editors handle `LF` natively, making repository-level `.gitattributes` far more reliable than per-developer `core.autocrlf`.
- **Interviewer Expectation:** Contrasting `true` (Windows) vs `input` (Linux/macOS) vs `false`, and noting the `#!/bin/bash\r` script breakage hazard.
- **Common Mistake:** Setting `core.autocrlf=true` on Linux or macOS, introducing `\r` carriage returns into POSIX shell scripts.

```bash
# Recommended global fallback on Linux/macOS (use 'true' or false+.gitattributes on Windows)
git config --global core.autocrlf input
```

### Q17. How do you diagnose why a file is being ignored (or not ignored) across multiple ignore files?

**Answer:** Run **[`git check-ignore -v <filepath>`](https://git-scm.com/docs/git-check-ignore)** (`--verbose`). Git outputs the exact ignore file path (`.gitignore`, nested `.gitignore`, `.git/info/exclude`, or global `core.excludesFile`), the exact line number, and the specific pattern matching that path.

- **Detailed Explanation:** Large monorepos often contain nested `.gitignore` files alongside global developer rules. Instead of guessing which wildcard matched, `git check-ignore -v` pinpoints the offending rule immediately (and adding `-n` / `--non-matching` inspects paths that did *not* match).
- **Interviewer Expectation:** Naming `git check-ignore -v` as the authoritative diagnostic command for ignore rules.
- **Common Mistake:** Manually hunting only the root `.gitignore` while overlooking `~/.config/git/ignore` or `.git/info/exclude`.

```bash
# Show exact source file, line number, and rule ignoring a path
git check-ignore -v dist/bundle.js
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. How do you automatically switch `user.email` and signing keys between personal and work repositories using `includeIf`?

**Answer:** **[Conditional includes (`includeIf`)](https://git-scm.com/docs/git-config#_conditional_includes)** in `~/.gitconfig` dynamically load a secondary config file whenever the repository's `.git` path matches a `gitdir:` directory pattern (or `onbranch:` / `hasconfig:remote.*.url:` condition).

- **Detailed Explanation:** By organizing corporate repositories under `~/work/` and adding `[includeIf "gitdir:~/work/"]` pointing to `~/.gitconfig-work`, every repository cloned or initialized inside `~/work/` automatically inherits your work `user.email` and GPG/SSH signing key without manual `git config --local` steps per repo. Note that the trailing `/` in `gitdir:~/work/` automatically appends `**` to match all subdirectories recursively.
- **Interviewer Expectation:** Demonstrating `[includeIf "gitdir:~/work/"]` syntax and awareness of the trailing slash requirement.
- **Common Mistake:** Omitting the trailing slash (`gitdir:~/work`), which fails to match subdirectories cleanly.

```ini
# Inside ~/.gitconfig: conditionally load work identity for ~/work/**
[includeIf "gitdir:~/work/"]
    path = ~/.gitconfig-work
```

### Q19. Why is committing a `.gitattributes` file preferred over relying on developers' `core.autocrlf` settings?

**Answer:** `core.autocrlf` lives in local/global config and is **never cloned** with a repository, leaving a project vulnerable whenever one contributor forgets to configure it. **[`.gitattributes`](https://git-scm.com/docs/gitattributes)** is versioned inside the repository and enforces deterministic normalization (`* text=auto`) identically on every machine.

- **Detailed Explanation:** With `.gitattributes`, teams can mandate exact line endings per extension regardless of host OS: e.g., `*.sh text eol=lf` guarantees shell scripts always check out with `LF` even on Windows, `*.bat text eol=crlf` guarantees Windows batch scripts keep `CRLF`, and `*.png binary` prevents accidental text corruption on binary assets.
- **Interviewer Expectation:** Explaining why version-controlled `.gitattributes` supersedes machine-local `core.autocrlf` and safeguards `.sh`/`.bat`/binary files.
- **Common Mistake:** Leaving binary extensions unguarded when overriding text attributes, risking byte corruption on custom binary formats.

```gitattributes
# Versioned .gitattributes enforcing cross-OS line-ending safety
* text=auto
*.sh text eol=lf
*.bat text eol=crlf
*.png binary
```

### Q20. What does `rerere.enabled` do in `git config`, and when should engineers enable it?

**Answer:** **`rerere`** stands for **[Reuse Recorded Resolution](https://git-scm.com/docs/git-rerere)**. When `rerere.enabled` is `true`, Git records before-and-after snapshots of every merge/rebase conflict hunk you resolve manually under `.git/rr-cache/` and automatically reapplies that exact resolution whenever the identical conflict recurs.

- **Detailed Explanation:** This is invaluable when maintaining long-lived feature branches, rebasing multi-commit branches repeatedly onto `main`, or testing temporary integration merges. Note that `rerere` updates the Working Directory file automatically, though unless `rerere.autoupdate = true` is also set, you still inspect and `git add` the resolved file consciously before continuing.
- **Interviewer Expectation:** Explaining how `.git/rr-cache` eliminates repetitive conflict resolution during iterative rebases/merges.
- **Common Mistake:** Assuming `rerere.enabled=true` automatically commits resolved conflicts without letting the developer review `git diff` first.

```bash
# Enable Reuse Recorded Resolution globally and inspect status
git config --global rerere.enabled true
git rerere status
```

### Q21. How do `--worktree` configuration and inline `git -c key=value` overrides work?

**Answer:** When managing multiple linked working trees via `git worktree`, `--local` (`.git/config`) is shared across all worktrees; enabling `extensions.worktreeConfig` activates **[`git config --worktree`](https://git-scm.com/docs/git-config#Documentation/git-config.txt---worktree)** (`.git/config.worktree`) for per-worktree settings. Passing **`git -c key=val <cmd>`** overrides **all** config files transiently for that single command invocation only.

- **Detailed Explanation:** Inline `-c` flags (placed *before* the subcommand, e.g., `git -c core.pager=cat log -n 3`) are heavily used in automation scripts because they guarantee deterministic command behavior without mutating `.git/config` or `~/.gitconfig`.
- **Interviewer Expectation:** Knowing exact placement of `-c` (`git -c k=v subcmd`, not `git subcmd -c k=v`) and why `--worktree` exists alongside `--local`.
- **Common Mistake:** Placing `-c key=val` *after* the subcommand (e.g., `git commit -c ...`), where `-c` means `--reedit-message` instead!

```bash
# One-shot config override without modifying any config file on disk
git -c pull.rebase=false pull origin main
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. A teammate commits `CRLF` files before `.gitattributes` existed; after adding `* text=auto`, `git status` still has inconsistent line endings across files in the repo. How do you normalize the entire repository cleanly?

**Answer:** Simply committing `.gitattributes` does not rewrite blobs already stored with `CRLF` inside `.git/index`. Run **[`git add --renormalize .`](https://git-scm.com/docs/git-add#Documentation/git-add.txt---renormalize)** and commit the result in a dedicated normalization commit.

- **Detailed Explanation:** `git add --renormalize .` forces Git to re-evaluate every tracked file in the index through the new `.gitattributes` clean filters (`CRLF` -> `LF` inside `.git/objects`) without requiring risky manual deletions of `.git/index`. Isolating this into a standalone commit keeps code-review diffs clean and easy to skip with `git blame --ignore-rev`.
- **Interviewer Expectation:** Knowing modern `git add --renormalize .` instead of legacy `rm .git/index && git reset` hacks.
- **Common Mistake:** Mixing line-ending renormalization with functional code edits in the same commit, making every line of code appear changed in review.

```bash
# Re-apply .gitattributes line-ending rules across all tracked files
git add --renormalize .
git commit -m "Normalize repository line endings via .gitattributes"
```

### Q23. A developer committed `.idea/workspace.xml` last week, added `.idea/` to `.gitignore` today, and is frustrated that editing files in the IDE still dirties `git status`. Why, and how do you resolve it?

**Answer:** Because `.idea/workspace.xml` is still present in **`.git/index`**, Git classifies it as a **tracked file**, and `.gitignore` is never consulted for tracked paths.

- **Detailed Explanation:** Run `git rm -r --cached .idea/` so Git stages removal of `.idea/` from the index while preserving the local `.idea/` folder on disk so IDE settings are not lost. Once that index removal is committed (with `.idea/` already listed in `.gitignore`), Git stops tracking `.idea/` permanently.
- **Interviewer Expectation:** Explaining why `.git/index` membership bypasses `.gitignore` and applying `git rm -r --cached`.
- **Common Mistake:** Deleting `.idea/` from the OS filesystem directly, wiping local IDE run configurations, and committing the deletion without `.gitignore` protection.

```bash
# Untrack the directory recursively while keeping local IDE files intact
git rm -r --cached .idea/
git commit -m "Untrack .idea directory and enforce .gitignore"
```

### Q24. You work on both open-source and corporate repositories on one laptop and want Git to refuse commits if you ever forget to configure an explicit email in a new folder outside `~/work/`. How do you enforce this?

**Answer:** Unset any global `user.email`, set **[`user.useConfigOnly = true`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-useruseConfigOnly)** globally, and configure directory-scoped `includeIf` rules (`~/work/` and `~/oss/`).

- **Detailed Explanation:** Without `user.useConfigOnly = true`, if `user.email` is unset, Git tries to guess an email from your OS username and machine hostname (`alex@laptop.local`), silently creating invalid commits! Enabling `user.useConfigOnly` forces `git commit` to abort immediately with a helpful prompt unless `user.email` was explicitly resolved via `--local` or `includeIf`.
- **Interviewer Expectation:** Combining `user.useConfigOnly = true` (disabling hostname guessing) with `includeIf` directory routing.
- **Common Mistake:** Merely unsetting global `user.email` without `user.useConfigOnly`, allowing Git to invent `user@hostname` commit emails.

```bash
# Prevent fallback hostname email guessing when user.email is unset
git config --global user.useConfigOnly true
git config --global --unset user.email
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q25. Is `.gitkeep` an official built-in Git feature like `.gitignore`?

**Answer:** **No**—`.gitkeep` has zero special meaning in Git's source code. It is purely a community naming convention used to keep otherwise empty directories (`uploads/`, `tmp/`) tracked in a repository.

- **Detailed Explanation:** Because Git's `tree` objects only reference `blob` objects (files) or non-empty subtrees, a completely empty folder cannot be represented in a commit snapshot. An alternative self-contained pattern is placing a `.gitignore` inside that folder containing `*` and `!.gitignore`, which both tracks the folder *and* ignores runtime files created inside it!
- **Interviewer Expectation:** Clarifying that `.gitkeep` is a convention, not a built-in Git directive, and mentioning the self-ignoring `.gitignore` alternative.
- **Common Mistake:** Searching Git documentation for `.gitkeep` syntax rules.

```gitignore
# Alternative inside uploads/.gitignore: keep folder empty in Git
*
!.gitignore
```

### Q26. Can subdirectories contain their own `.gitignore` files, and how does precedence work?

**Answer:** **Yes.** Git supports `.gitignore` files at any directory depth. Patterns in deeper subdirectory `.gitignore` files take **higher precedence** over patterns in parent directories, while within the same `.gitignore` file, later lines override earlier lines.

- **Detailed Explanation:** Patterns inside `services/api/.gitignore` are evaluated relative to `services/api/` only and never affect sibling directories like `services/web/`. Overall ignore precedence from highest to lowest is: CLI `--exclude` > subdirectory `.gitignore` > parent/root `.gitignore` > `.git/info/exclude` > `core.excludesFile`.
- **Interviewer Expectation:** Accurately describing nested `.gitignore` scope isolation and deep-to-shallow precedence order.
- **Common Mistake:** Assuming a pattern in `frontend/.gitignore` will also ignore matching files inside `backend/`.

```bash
# List all untracked AND ignored files across the repo for verification
git status --ignored -s
```

### Q27. How do you temporarily ignore local edits to a tracked config file, and why is `--skip-worktree` preferred over `--assume-unchanged`?

**Answer:** Use **[`git update-index --skip-worktree <file>`](https://git-scm.com/docs/git-update-index#Documentation/git-update-index.txt---no-skip-worktree)** when you intentionally modify a tracked template/config file locally (e.g., localhost port tweaks) and want Git to hide those local edits from `git status` and `git commit -a`.

- **Detailed Explanation:** `--assume-unchanged` is merely a *performance promise* for slow filesystems telling Git not to run `stat()`, so Git may overwrite or reset the file silently during `git pull` or `git switch`. `--skip-worktree` explicitly tells Git the user owns local working-tree modifications and refuses to overwrite them silently if upstream changes conflict. (Best practice remains committing `config.example` and ignoring `config.local` via `.gitignore`.)
- **Interviewer Expectation:** Distinguishing `--skip-worktree` (intentional local override protection) from `--assume-unchanged` (`lstat` performance cache bit) and knowing how to list/revert it.
- **Common Mistake:** Forgetting `--skip-worktree` is active months later and wondering why edits to that file never appear in `git status` (`S` prefix in `git ls-files -v`).

```bash
# Hide local edits to a tracked file safely, then inspect and restore tracking
git update-index --skip-worktree config/dev.yml
git ls-files -v | grep '^S'
git update-index --no-skip-worktree config/dev.yml
```

---

<div align="center">

[⬅️ Prev: 01. Fundamentals & Architecture](./01_Git_Fundamentals_and_Architecture.md) | [🏠 Master Index](./README.md) | [➡️ Next: 03. Staging, Commits & Core Commands](./03_Staging_Commits_and_Core_Commands.md)

</div>

</div>
