<div align="center">

# 10. History, Logs, Diff, Blame and Bisect — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 09. Stashing, Cherry-Picking & Worktrees](./09_Stashing_Cherry_Picking_and_Worktrees.md) | [➡️ Next: 11. Tags, Releases & Versioning](./11_Tags_Releases_and_Versioning.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Table

| Category | Subtopics Covered |
|:---|:---|
| **Commit History & Logs** | `git log` (`--oneline --graph --decorate --all`, `-n`, `-p`, `--stat`, `--follow`, `--author`, `--grep`), `git shortlog -sn` |
| **Revision Ranges & Code Search** | Two-dot (`A..B`) vs Three-dot (`A...B`) in `log` vs `diff`, Pickaxe (`-S`) vs Regex diff (`-G`), `-L` function history, `git show` |
| **Inspecting Differences (`diff`)** | Working tree vs Index (`git diff`), Index vs `HEAD` (`--staged`/`--cached`), Working tree vs `HEAD`, `A B`, `--word-diff`, `--name-status` |
| **Line Authorship (`blame`)** | `git blame -L`, `-w` (ignore whitespace), `-M`/`-C` (moved/copied code detection), `.git-blame-ignore-revs` |
| **Binary Bug Hunting (`bisect`)** | `O(log N)` binary search (`start`, `bad`, `good`, `reset`), automated `git bisect run` & exit code `125` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. What does `git log --oneline --graph --decorate --all` show?
**[`git log --oneline --graph --decorate --all`](https://git-scm.com/docs/git-log)** renders a compact ASCII commit graph across all branches and tags (`--all`), displaying abbreviated SHAs, commit subjects (`--oneline`), and branch/tag pointers (`--decorate`).

### Q2. What is the difference between `git diff` and `git diff --staged`?
Plain **[`git diff`](https://git-scm.com/docs/git-diff)** compares your unstaged **working tree** against the **staging area (index)**, whereas **`git diff --staged`** (synonym `--cached`) compares your **staged index** against the `HEAD` commit.

### Q3. What does `git show` display, and how can it view an older version of a file?
**[`git show <commit>`](https://git-scm.com/docs/git-show)** displays a commit's metadata and unified diff patch, while **`git show <commit>:path/to/file`** prints the exact contents of that file at that revision without checking it out.

### Q4. What is `git shortlog -sn` used for?
**[`git shortlog -sn`](https://git-scm.com/docs/git-shortlog)** groups commit history by author (`-s` suppresses commit descriptions to show counts only) and sorts contributors numerically (`-n`) from highest to lowest commit count.

### Q5. What is the purpose of `git blame`?
**[`git blame <file>`](https://git-scm.com/docs/git-blame)** annotates every individual line of a tracked file with the commit SHA, author, and timestamp that last modified that specific line.

### Q6. Why is `git bisect` so fast at finding regressions across large histories?
**[`git bisect`](https://git-scm.com/docs/git-bisect)** performs an **`O(log N)` binary search** between a known `good` commit and a `bad` commit, halving the suspect commit range at every step (e.g., testing 1,024 commits in at most 10 checks).

### Q7. Why does `git log <file>` stop showing commits if the file was renamed, and how do you fix it?
Git stores full directory trees rather than per-file rename histories, so `git log <file>` stops where that path first appeared unless you pass **`git log --follow <file>`** to dynamically trace across file renames.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. How do you filter and format commit history effectively with `-n`, `-p`, `--stat`, `--author`, and `--grep` in `git log`?

**Answer:** **[`git log`](https://git-scm.com/docs/git-log)** controls output detail with `-n <count>` (limit entries), `--stat` (changed file summary), and `-p` (full patches), while filtering metadata via `--author="<pattern>"` and `--grep="<pattern>"` on commit messages.

- **Detailed Explanation:** By default, combining multiple `--grep` or `--author` filters uses logical OR unless you add `--all-match` for logical AND, and adding `-i` makes pattern matching case-insensitive. Remember that `--grep` searches **commit messages**, not source code contents inside files.
- **Interviewer Expectation:** Distinguishing commit-message search (`--grep`) from patch display (`-p`, `--stat`) and author filtering (`--author`).
- **Common Mistake:** Using `git log --grep="functionName"` expecting it to search inside code diffs rather than commit log messages.

```bash
# Show last 5 commits by Alice mentioning "timeout" with file change stats
git log -n 5 --stat --author="Alice" -i --grep="timeout"
```

### Q9. Compare the four essential `git diff` modes across Working Tree, Index, `HEAD`, and arbitrary commits.

**Answer:** **[`git diff`](https://git-scm.com/docs/git-diff)** compares Working Tree vs Index; `git diff --staged` (`--cached`) compares Index vs `HEAD`; `git diff HEAD` compares Working Tree + Index combined against `HEAD`; and `git diff <commitA> <commitB>` compares two commit snapshots directly.

- **Detailed Explanation:** Understanding Git's three trees explains every diff output: once you run `git add file.txt`, the working tree and index match, so plain `git diff` outputs nothing for `file.txt` while `git diff --staged` shows what will enter the next commit. In `git diff A B`, `-` lines belong to `A` and `+` lines belong to `B`.
- **Interviewer Expectation:** Crystal-clear mapping between Git's three trees (Working Tree, Index, `HEAD`) and the exact `git diff` flags.
- **Common Mistake:** Running `git diff` right after `git add .` and thinking changes disappeared because `--staged` was omitted.

```bash
git diff                  # Unstaged edits (Working Tree vs Index)
git diff --staged         # Staged edits (Index vs HEAD)
git diff HEAD             # All uncommitted edits (Working Tree vs HEAD)
git diff v1.0.0 v1.1.0    # Snapshot comparison between two revisions
```

### Q10. When should you use `git diff --name-status` and `git diff --word-diff` instead of standard unified diffs?

**Answer:** Use **[`git diff --name-status`](https://git-scm.com/docs/git-diff)** for a high-level manifest of added (`A`), modified (`M`), deleted (`D`), or renamed (`R`) files, and use **`git diff --word-diff`** when inspecting prose, configuration lines, or small inline token edits.

- **Detailed Explanation:** Standard unified diffs mark an entire 200-character line as deleted and re-added if a single parameter or typo changed, hiding the real modification. `--word-diff` highlights only the exact changed words inline (`[-old-]{+new+}`), while `--name-status` gives reviewers an instant architectural overview before reading code.
- **Interviewer Expectation:** Knowing how to narrow noisy line diffs (`--word-diff`) and summarize structural file changes (`--name-status`).
- **Common Mistake:** Scrolling through thousands of raw diff lines just to list which files were deleted or renamed between branches.

```bash
git diff --name-status main..feat/auth
git diff --word-diff HEAD~1 HEAD -- README.md
```

### Q11. How can you inspect a commit object, tag metadata, or an older file version using `git show`?

**Answer:** **[`git show <object>`](https://git-scm.com/docs/git-show)** adapts to any Git object: on a commit it prints log metadata plus patch diff, on an annotated tag it shows tagger info plus the tagged commit, and with `<rev>:<path>` it outputs a historical blob directly.

- **Detailed Explanation:** Using `git show main~3:config/settings.json` reads the exact file blob from three commits ago to stdout (or redirects it to a temporary file) without touching your current branch, index, or working directory. Note that `<rev>:./file` resolves relative to your current subdirectory, whereas `<rev>:path/file` resolves from the repository root.
- **Interviewer Expectation:** Using `<rev>:<path>` syntax to inspect or compare historical file contents non-destructively without `git checkout`.
- **Common Mistake:** Using repository-relative paths incorrectly from a subfolder instead of root-relative `<rev>:src/app.py` or `<rev>:./app.py`.

```bash
git show HEAD~2                        # Inspect commit metadata and patch
git show v1.2.0:src/config.yaml        # Print file contents at tag v1.2.0
```

### Q12. How do you inspect line authorship for a specific section of a large file using `git blame`?

**Answer:** Run **[`git blame -L <start>,<end> <file>`](https://git-scm.com/docs/git-blame)** (or `-L :<funcname> <file>`) to restrict authorship annotation to a targeted line range or function body instead of scanning thousands of lines.

- **Detailed Explanation:** The `-L` flag accepts explicit line numbers (`-L 40,65`), relative line offsets (`-L 40,+25`), or C/language-aware function name regexes (`-L :parseRequest`). Adding `-e` displays author email addresses instead of names, and `-s` suppresses author/date columns when you only want commit SHAs.
- **Interviewer Expectation:** Scoping `git blame` efficiently with `-L start,end` or `-L start,+offset`.
- **Common Mistake:** Taking raw `git blame` output at face value without checking whether that commit merely reformatted whitespace or moved existing logic.

```bash
# Blame lines 120 through 145 of auth.py
git blame -L 120,145 src/auth.py
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. Explain the exact difference between two-dot (`A..B`) and three-dot (`A...B`) syntax in `git log` versus `git diff`!

**Answer:** Two-dot and three-dot mean **opposite things** in **[`git log`](https://git-scm.com/docs/git-log)** vs **[`git diff`](https://git-scm.com/docs/git-diff)**: in `git log`, `A..B` shows commits in `B` not in `A` while `A...B` shows symmetric unique commits on *either* branch; in `git diff`, `A..B` diffs tip `A` directly against tip `B` while `A...B` diffs `B` against the **common ancestor (`merge-base`)** of `A` and `B`.

- **Detailed Explanation:** When reviewing a feature branch (`feat`) after `main` has advanced, `git diff main..feat` misleadingly shows new `main` commits as "deletions," whereas `git diff main...feat` (equivalent to `git diff $(git merge-base main feat) feat`) isolates *only* what `feat` changed since branching—matching what Pull Request diffs display. Conversely, in `git log`, `git log main..feat` lists only the commits introduced on `feat`.
- **Interviewer Expectation:** Accurately contrasting `git log main..feat` + `git diff main...feat` as the matched pair for inspecting feature branch work since branching.
- **Common Mistake:** Assuming `..` and `...` behave identically in `git log` and `git diff`, leading to misread PR diffs when `main` moves forward.

```bash
git log --oneline main..feat/api         # Commits added on feat/api since branching
git log --left-right --oneline main...feat/api  # Divergent commits on BOTH sides
git diff main...feat/api                 # Code changes introduced ONLY by feat/api
```

### Q14. How does `git log --follow` track renamed files when Git does not store explicit rename metadata?

**Answer:** Git computes renames dynamically at query time by comparing blob SHA similarity (default 50% threshold via `-M`), and **[`git log --follow <file>`](https://git-scm.com/docs/git-log)** walks backward commit-by-commit updating the target path whenever it detects a rename.

- **Detailed Explanation:** Because Git snapshots whole trees rather than per-file deltas, a pure file rename keeps the exact same 100% matching blob SHA under a new tree entry name. If a file was both renamed and heavily edited in the exact same commit (dropping below 50% content similarity), you can tune similarity detection with `-M30%` so `--follow` still bridges the history.
- **Interviewer Expectation:** Explaining dynamic content-similarity rename detection (`-M`) and why heavy simultaneous edit + rename commits can break tracking.
- **Common Mistake:** Renaming a file AND rewriting 80% of its lines in a single commit instead of separating the pure `git mv` commit from the refactor commit.

```bash
# Trace a single file's history across past directory moves and renames
git log --follow --stat -M40% -- src/services/billing.go
```

### Q15. Compare Pickaxe search (`git log -S`) and Regex diff search (`git log -G`)—when do they return different results?

**Answer:** **[`git log -S "<string>"`](https://git-scm.com/docs/git-log)** (the **Pickaxe**) finds only commits where the **total number of occurrences** of `<string>` in a file changed (added or removed), whereas **`git log -G "<regex>"`** matches *any* commit whose added/removed diff lines match `<regex>`.

- **Detailed Explanation:** Suppose a commit moves `calculateTax()` from line 20 to line 90 inside the same file without adding or deleting calls: `-G "calculateTax"` **matches** that commit because `-calculateTax` and `+calculateTax` appear in the diff patch, whereas `-S "calculateTax"` **ignores** it because the net occurrence count before and after (`1 -> 1`) stayed unchanged. Add `--pickaxe-regex` to `-S` if you want regex occurrence counting.
- **Interviewer Expectation:** Explaining occurrence-count delta (`-S`) vs raw diff-text match (`-G`)—a classic senior Git diagnostic question.
- **Common Mistake:** Using `-G` to find when a constant was introduced or deleted and getting flooded with commits that merely refactored surrounding lines.

```bash
git log -S "LEGACY_API_TOKEN" -p         # Find commits that introduced or deleted it
git log -G "timeout\s*=\s*[0-9]+" -p     # Find any diff touching a timeout assignment
```

### Q16. How do `-w`, `-M`, and `-C` make `git blame` accurate across whitespace edits and code refactoring?

**Answer:** In **[`git blame`](https://git-scm.com/docs/git-blame)**, `-w` ignores whitespace/indentation-only commits, `-M` detects lines moved or copied within the **same file**, and `-C` detects lines moved or copied from **other files** modified in the same commit (or `-C -C -C` across all files at that commit).

- **Detailed Explanation:** Without these flags, wrapping an existing block in an `if` statement (indenting 4 spaces) or extracting helper functions into a new module shifts `git blame` ownership to the refactorer rather than the author who wrote the business logic. Combining `git blame -w -C -C -C` traces lines all the way back to their true origin commit.
- **Interviewer Expectation:** Using `-w`, `-M`, and `-C` to look past indentation changes and file-splitting refactors.
- **Common Mistake:** Blaming an engineer for buggy logic when they merely extracted that function from another file without altering its behavior.

```bash
# Trace true line authorship ignoring whitespace and cross-file code moves
git blame -w -M -C -C src/validators/order.py
```

### Q17. Walk through a manual `git bisect` session and explain why binary search scales to massive repositories.

**Answer:** Run **[`git bisect start`](https://git-scm.com/docs/git-bisect)**, mark the broken commit with `git bisect bad` (`HEAD`) and a working ancestor with `git bisect good <sha>`; Git checks out the midpoint in detached `HEAD` repeatedly as you mark `good` or `bad` until it pinpoints the first bad commit, finishing with `git bisect reset`.

- **Detailed Explanation:** Because each verdict eliminates half of the remaining candidate commits, binary search requires only $\lceil \log_2 N \rceil$ steps: 64 commits take 6 steps, and 1,000 commits take just 10 steps. When finished, `git bisect reset` restores `HEAD` back to the exact branch you started on and cleans `.git/BISECT_*` state files.
- **Interviewer Expectation:** Accurate command flow (`start`, `bad`, `good`, iterative marking, `reset`) and $\log_2 N$ step calculation.
- **Common Mistake:** Confusing the terminology—`git bisect` always finds the **first `bad` commit** assuming history transitioned cleanly from `good` -> `bad`.

```bash
git bisect start
git bisect bad HEAD
git bisect good v2.3.0
# Test checked-out midpoint, run `git bisect good` or `git bisect bad`, then:
git bisect reset
```

### Q18. How do you generate contributor summaries and release changelogs using `git shortlog`?

**Answer:** **[`git shortlog`](https://git-scm.com/docs/git-shortlog)** groups commit subjects under each author alphabetically for release notes (`git shortlog v1.0.0..v1.1.0 --no-merges`), while `git shortlog -sne` outputs ranked commit counts (`-s -n`) alongside author email addresses (`-e`).

- **Detailed Explanation:** Passing `--no-merges` prevents merge commits from inflating contributor statistics or cluttering release notes. If one contributor appears under multiple variations of their name or email in old commits, creating a tracked `.mailmap` file in the repository root automatically coalesces their identities in both `git shortlog` and `git log`.
- **Interviewer Expectation:** Filtering ranges with `--no-merges` and mentioning `.mailmap` for deduplicating contributor identities.
- **Common Mistake:** Counting merge commits in `git shortlog -sn` without `--no-merges`, skewing metrics toward whoever clicks merge most often.

```bash
git shortlog -sne --no-merges v2.0.0..v2.1.0
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q19. How do you stop mass formatting commits from polluting `git blame` across an entire team?

**Answer:** List the full 40-character commit SHAs of pure formatting commits inside a tracked **`.git-blame-ignore-revs`** file and configure **[`blame.ignoreRevsFile`](https://git-scm.com/docs/git-blame#Documentation/git-blame.txt---ignore-revs-fileltfilegt)** locally (`git config blame.ignoreRevsFile .git-blame-ignore-revs`).

- **Detailed Explanation:** When `git blame` encounters a commit SHA listed in `.git-blame-ignore-revs` (or passed via `--ignore-rev <sha>`), it looks past that formatting commit and attributes unchanged logic lines to their prior semantic authors—and major Git hosting web UIs also honor `.git-blame-ignore-revs` automatically. Always keep formatting commits strictly isolated from functional code changes so real bugs aren't hidden inside an ignored SHA.
- **Interviewer Expectation:** Knowing `.git-blame-ignore-revs`, `blame.ignoreRevsFile`, and the strict rule that ignored commits must contain zero logic changes.
- **Common Mistake:** Mixing bugfixes into a repo-wide formatting commit and adding that SHA to `.git-blame-ignore-revs`, hiding the bugfix from blame audits.

```bash
# Configure Git in the repository to skip listed formatting commit SHAs
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

### Q20. How does automated `git bisect run` work, and what is the special role of exit code `125`?

**Answer:** After marking initial `bad` and `good` bounds, **[`git bisect run <cmd>`](https://git-scm.com/docs/git-bisect)** executes `<cmd>` automatically at each midpoint: exit code **`0`** marks the commit `good`, exit codes **`1–127` (except `125`)** mark it `bad`, and exit code **`125`** tells Git to **`skip`** an untestable commit.

- **Detailed Explanation:** In real histories, an intermediate commit may fail to compile for an unrelated reason (e.g., a syntax typo fixed in the next commit). Returning `1` on a build failure would falsely blame the build error instead of your target bug; returning **`125`** triggers `git bisect skip`, prompting Git to sample an adjacent commit instead. Store the test script outside the repository (e.g., `/tmp/check.sh`) so Git checkouts don't overwrite or delete it!
- **Interviewer Expectation:** Knowing exit codes `0` (good), `1..127` (bad), **`125` (skip broken builds)**, and keeping the test script outside tracked files.
- **Common Mistake:** Placing the bisect test script inside the repository working tree where checking out older commits deletes or alters the script mid-run.

```bash
git bisect start HEAD v1.8.0
git bisect run /tmp/reproduce_bug.sh
git bisect reset
```

### Q21. How do you trace the complete commit-by-commit evolution of a single function using `git log -L`?

**Answer:** Run **[`git log -L :<funcname>:<file>`](https://git-scm.com/docs/git-log)** (or `git log -L <start>,<end>:<file>`) to display only the commits and focused diff hunks that touched that exact function or line block, automatically tracking line-number shifts and file renames backward through history.

- **Detailed Explanation:** Unlike `git blame` (which shows only the *most recent* commit per line), `git log -L` walks the entire timeline of that function from today back to its creation commit, printing each evolutionary change step-by-step. Adding `-s` (`--no-patch`) lists just the commit summaries if you don't need full diffs.
- **Interviewer Expectation:** Contrasting `git blame` (latest touch per line) against `git log -L` (full historical lineage of a line range or function).
- **Common Mistake:** Repeatedly running `git blame <sha>^` manually in a loop to walk back earlier edits instead of running a single `git log -L`.

```bash
# Trace every historical commit and diff that modified verifySignature()
git log -L :verifySignature:src/crypto/jwt.go
```

### Q22. Why can commits that modified a file disappear from `git log <file>` across merges, and what does `--full-history` do?

**Answer:** By default, **[`git log <path>`](https://git-scm.com/docs/git-log#_history_simplification)** performs **History Simplification**: if a merge commit's version of `<path>` matches one parent identically, Git prunes the other parent's side branch completely—even if `<path>` was modified and then reverted on that side branch!

- **Detailed Explanation:** Git simplifies path logs so developers normally see only the minimal chain of commits needed to explain the file's *current* state. If a bug was introduced on a side branch and overwritten during merge conflict resolution (`-s ours` or manual revert), default `git log <file>` hides those commits unless you pass **`--full-history`** (optionally with `--simplify-merges`).
- **Interviewer Expectation:** Understanding Git's default TREESAME history simplification on pathspecs and unlocking pruned branches with `--full-history`.
- **Common Mistake:** Concluding a commit "never existed" on a branch because `git log path/to/file` pruned a side branch whose changes were reverted before merging.

```bash
# Prevent Git from pruning side-branch edits that were reverted at merge time
git log --full-history --oneline -- src/payment/processor.py
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q23. Scenario: A subtle calculation bug appeared in production after 512 commits landed since `v3.1.0`, and code review can't spot the cause. How do you find the exact offending commit fast?

**Answer:** Use **[`git bisect`](https://git-scm.com/docs/git-bisect)** between `HEAD` (`bad`) and `v3.1.0` (`good`); because $\log_2(512) = 9$, binary search isolates the exact bug-introducing commit in **at most 9 test iterations** instead of checking 512 commits linearly.

- **Detailed Explanation:** Write a tiny standalone verification command or script outside the repo that returns `0` when the calculation passes, `1` when the bug reproduces, and `125` if the code cannot build, then execute `git bisect start HEAD v3.1.0 && git bisect run /tmp/verify_calc.py`. Once Git prints `<sha> is the first bad commit`, inspect that commit with `git show <sha>` and run `git bisect reset`.
- **Interviewer Expectation:** Computing $\log_2(512) = 9$ steps, automating with `git bisect run`, and resetting `HEAD` cleanly afterward.
- **Common Mistake:** Manually checking commits backwards `HEAD~1`, `HEAD~2`... or forgetting `git bisect reset` and making new commits in detached `HEAD`.

```bash
git bisect start HEAD v3.1.0
git bisect run python3 /tmp/verify_calc.py
git bisect reset
```

### Q24. Scenario: A utility function `sanitizePayload` was deleted weeks ago, and nobody remembers which file or directory it lived in. How do you locate the deletion commit and recover its implementation?

**Answer:** Run Pickaxe search **[`git log -S "sanitizePayload" --oneline --stat`](https://git-scm.com/docs/git-log)** across the whole repository to pinpoint the exact commit that removed the function, then view its pre-deletion file version using `git show <commit>^:<path>`.

- **Detailed Explanation:** Because `-S` scans commit diffs repository-wide without requiring a file path, it returns both the commit that originally created `sanitizePayload` and the commit where its occurrence count dropped to zero. Notice the caret `^` in `git show <deletion-sha>^:<path>`: `<deletion-sha>` itself no longer has the deleted file/lines, whereas its parent `<deletion-sha>^` holds the intact code right before deletion!
- **Interviewer Expectation:** Combining pathless `git log -S` to discover both commit SHA and file path, then inspecting `<sha>^:<path>`.
- **Common Mistake:** Running `grep` on the current working tree (which obviously finds nothing) or inspecting `<deletion-sha>:<path>` instead of parent `<deletion-sha>^:<path>`.

```bash
git log -S "sanitizePayload" --oneline --name-status
git show 4f3e2d1^:src/utils/sanitizer.js
```

### Q25. Scenario: Yesterday a teammate ran an automated formatter across 400 files in commit `8a9b0c1`, and today `git blame` shows their name on 90% of the codebase. How do you fix this permanently for everyone?

**Answer:** Verify that `8a9b0c1` contains exclusively formatting/style changes (`git show -w 8a9b0c1` should produce an empty diff!), commit a **`.git-blame-ignore-revs`** file containing `8a9b0c1...` (full 40-char SHA), and document `git config blame.ignoreRevsFile .git-blame-ignore-revs` for local clones.

- **Detailed Explanation:** Checking `git show -w <sha>` first is a critical audit step—if `-w` is empty (or shows only syntactic wrapping), no logic changes are hidden. Committing `.git-blame-ignore-revs` into version control ensures both local developers who set `blame.ignoreRevsFile` and web-based repository blame views immediately see true historical authors again.
- **Interviewer Expectation:** Auditing with `git show -w` first, using the full 40-character SHA in `.git-blame-ignore-revs`, and setting `blame.ignoreRevsFile`.
- **Common Mistake:** Putting abbreviated 7-character SHAs into `.git-blame-ignore-revs`—Git strictly requires full 40-character (SHA-1) object hashes in ignore-revs files!

```bash
git rev-parse 8a9b0c1 >> .git-blame-ignore-revs
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q26. Why does `git diff` return completely empty output even though `git status` shows modified files?

**Answer:** Every modified file has already been **staged** with `git add`: because plain **[`git diff`](https://git-scm.com/docs/git-diff)** only compares the working tree against the staging index, identical working-tree and staged files produce zero diff until you run `git diff --staged` (`--cached`).

- **Detailed Explanation:** The only other subtle case where `git status` and `git diff` appear inconsistent is executable permission flips (`100644` -> `100755`) or line-ending normalization (`CRLF`/`LF`), though `git diff` still prints `old mode / new mode` headers for mode changes unless `core.fileMode` is `false`.
- **Interviewer Expectation:** Immediately identifying staged changes in the index and providing `git diff --staged` / `git diff HEAD`.
- **Common Mistake:** Thinking `git add` erased the modifications when `git diff` outputs nothing.

```bash
# Inspect staged modifications waiting in the index for the next commit
git diff --staged
```

### Q27. What happens if you forget to run `git bisect reset` after finding a bad commit?

**Answer:** Your repository remains stranded in a **detached `HEAD` state** at an arbitrary historical commit with active `.git/BISECT_*` tracking files; any new commits made there will not advance your feature branch and can become orphaned once you switch branches.

- **Detailed Explanation:** You can always check whether a bisect session is still active via `git status` (which prints `You are currently bisecting`) or `git bisect log`. Running **[`git bisect reset`](https://git-scm.com/docs/git-bisect)** cleanly returns you to the original branch active before `git bisect start` (or pass `git bisect reset <branch>` to land on a different branch).
- **Interviewer Expectation:** Recognizing detached `HEAD` hazard during bisect and recovering any accidental commits before/after `git bisect reset`.
- **Common Mistake:** Editing files to fix the bug immediately on the bisected midpoint commit instead of running `git bisect reset` first to return to the active branch tip.

```bash
git bisect log       # Review active bisect progress if unsure
git bisect reset     # Exit bisect mode and return to original branch
```

### Q28. What is the fastest way to see which files changed between two branches without printing thousands of lines of code?

**Answer:** Run **[`git diff --stat main...feature`](https://git-scm.com/docs/git-diff)** to see changed filenames with visual `+/-` insertion/deletion histograms, or **`git diff --name-only main...feature`** (or `--name-status`) for a clean list of file paths.

- **Detailed Explanation:** Using three dots (`main...feature`) ensures you list only files modified by `feature` since it branched off `main`, ignoring unrelated commits merged into `main` afterward. `--name-only` is especially useful when piping modified file lists into linters or formatters via command substitution.
- **Interviewer Expectation:** Combining three-dot merge-base comparison (`...`) with summary flags (`--stat`, `--name-only`, `--name-status`).
- **Common Mistake:** Running unfiltered `git diff main feature` on a 50-file PR and losing track of file boundaries in terminal scrollback.

```bash
git diff --stat main...feat/checkout
git diff --name-status main...feat/checkout
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 09. Stashing, Cherry-Picking & Worktrees](./09_Stashing_Cherry_Picking_and_Worktrees.md) | [➡️ Next: 11. Tags, Releases & Versioning](./11_Tags_Releases_and_Versioning.md)

</div>

</div>
