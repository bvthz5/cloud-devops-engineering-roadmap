<div align="center">

# 11. Linux Shell & Bash — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[🏠 Master Index](./README.md) | [⬅️ Prev: 10. Services & System Management](./10_Services_and_System_Management.md) | [➡️ Next: 12. Logs & Troubleshooting](./12_Logs_and_Troubleshooting.md)

</div>

---

<div align="justify">

## 📊 Topic Classification Overview

| Category | Core Concepts & Tools Covered |
|:---|:---|
| **Shell Architecture & Types** | Shell role, `bash` (Bourne Again SHell), `sh`, `dash` (`/bin/sh` on Ubuntu/Debian), `zsh`, login vs non-login, interactive vs non-interactive |
| **Variables & Startup Profiles** | Local vs environment variables (`export`, `env`, `printenv`), `PATH` resolution, `/etc/profile`, `~/.bash_profile`, `~/.bash_login`, `~/.profile`, `~/.bashrc` |
| **Streams, Pipes & Redirection** | File descriptors `0` (`stdin`), `1` (`stdout`), `2` (`stderr`), `|`, `>`, `>>`, `<`, `2>`, `2>&1`, `&>`, `/dev/null` |
| **Expansion, Quoting & Operators** | Command substitution `$(cmd)` vs backticks, globbing (`*`, `?`, `[a-z]`), quoting (`'...'`, `"..."`, `\`), exit status (`$?`), `;`, `&&`, `||`, `&` |
| **Bash Scripting Fundamentals** | Shebang (`#!/usr/bin/env bash`), `$0`, `$1`, `$#`, `"$@"` vs `"$*"`, `[ ]` vs `[[ ]]`, `for`/`while` loops, `set -euo pipefail`, `trap` |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

**Q1. What is a Linux shell, and what is Bash?**  
A **shell** is the command-line interpreter that sits between the user and the Linux kernel, translating typed commands or scripts into system calls; [**Bash**](https://www.gnu.org/software/bash/manual/) (*Bourne Again SHell*) is the default interactive GNU shell on Ubuntu, Debian, and RHEL-family distributions.

**Q2. What are the three standard I/O streams and their numeric file descriptors?**  
Every Linux process inherits three standard data streams by default: **Standard Input (`stdin`, FD `0`)** from the keyboard/pipe, **Standard Output (`stdout`, FD `1`)** to the terminal, and **Standard Error (`stderr`, FD `2`)** for diagnostic error messages.

**Q3. What is the `PATH` environment variable and how does it work?**  
`PATH` is a colon-separated list of directories (such as `/usr/local/bin:/usr/bin:/bin`) that the shell searches strictly **left to right** when you enter a command name without a slash (`/`), executing the very first matching executable file it finds.

**Q4. What does `$?` store in Bash, and what do exit codes `0`, `126`, and `127` mean?**  
The special parameter `$?` holds the exit status (`0–255`) of the most recently executed foreground command: **`0`** indicates success, non-zero indicates failure, **`126`** means the file was found but is not executable, and **`127`** means command not found.

**Q5. What is the difference between single quotes (`'...'`), double quotes (`"..."`), and backslash (`\`)?**  
**Single quotes** preserve every character literally with zero expansion, **double quotes** preserve whitespace and disable globbing while still expanding `$variables`, `$(commands)`, and `\escapes`, and a **backslash** escapes only the single character immediately following it.

**Q6. Why is `$(command)` preferred over legacy backticks (`` `command` ``) for command substitution?**  
Modern [`$(command)` syntax](https://www.gnu.org/software/bash/manual/html_node/Command-Substitution.html) nests cleanly without awkward backslash escaping (`$(dirname $(readlink -f "$0"))`), handles inner quotes predictably, and is visually distinct from single quotes.

**Q7. What is `/dev/null` and why is it used in shell redirection?**  
[`/dev/null`](https://man7.org/linux/man-pages/man4/null.4.html) is a virtual character device ("the bit bucket") handled by the kernel that immediately discards everything written to it while reporting write success, and returns immediate End-Of-File (`EOF`) when read.

**Q8. Why should scripts start with `#!/usr/bin/env bash`?**  
The **shebang** (`#!`) tells the Linux kernel's `execve()` loader which interpreter binary should execute the text script; using `/usr/bin/env bash` locates the first `bash` binary in the user's `PATH` portably across systems where Bash may live in `/bin/bash` or `/usr/local/bin/bash`.

---

## 🟢 Part 2: Basic Interview Questions

### Q9. What is the difference between a local shell variable and an environment variable?

**Answer:** A **local shell variable** (`APP_ENV=prod`) exists strictly inside the current shell instance and is invisible to child processes or scripts launched from it. Exporting it via [`export`](https://man7.org/linux/man-pages/man1/bash.1.html) (`export APP_ENV=prod`) promotes it to an **environment variable**, which the OS copies into the environment block of every spawned child process.

- **Detailed Explanation:** Inspect exported environment variables using `env` or `printenv`, whereas `set` lists both local variables, environment variables, and shell functions. Remember that child processes receive a *one-way copy*—a child script can never modify its parent shell's environment variables directly.
- **Interviewer Expectation:** Understanding parent-to-child inheritance via `export` and why child modifications never propagate upward.
- **Common Mistake:** Putting spaces around `=` during assignment (`VAR = 1`), which causes Bash to try running a command named `VAR`.

```bash
LOCAL_VAR="only_here"            # Visible only in current shell
export ENV_VAR="inherited"       # Inherited by child processes & scripts
printenv ENV_VAR                 # Prints: inherited
```

### Q10. How do Linux shells (`sh`, `bash`, `dash`, `zsh`) differ, especially `/bin/sh` on Ubuntu vs RHEL?

**Answer:** `sh` specifies the minimal POSIX Bourne shell standard, `bash` adds rich scripting arrays/conditionals, `zsh` adds advanced interactive completion/theming, and [`dash`](https://man7.org/linux/man-pages/man1/dash.1.html) is an ultra-fast, lightweight POSIX-only shell. Critically, `/bin/sh` symlinks to **`dash`** on Ubuntu/Debian, whereas `/bin/sh` symlinks to **`bash`** (running in POSIX compatibility mode) on RHEL/Rocky Linux!

- **Detailed Explanation:** Ubuntu switched `/bin/sh -> dash` to speed up non-interactive system scripts (`cron`, maintainer scripts) and lower memory footprint. Consequently, Bash-specific syntax ("Bashisms" like `[[ ]]` or arrays) inside a `#!/bin/sh` script works accidentally on RHEL yet crashes with `Syntax error` on Ubuntu!
- **Interviewer Expectation:** Knowing the `/bin/sh -> dash` (Ubuntu/Debian) vs `/bin/sh -> bash` (RHEL) difference and its scripting impact.
- **Common Mistake:** Writing Bash-only syntax (`[[ ]]`, `source`, `{1..5}`) inside scripts bearing a `#!/bin/sh` header.

```bash
ls -l /bin/sh                    # Ubuntu: /bin/sh -> dash | RHEL: /bin/sh -> bash
echo "$SHELL"                    # Show user's default login shell from /etc/passwd
```

### Q11. Explain standard redirection operators (`>`, `>>`, `<`, `2>`) and pipes (`|`).

**Answer:** `>` redirects `stdout` to a file (overwriting existing content), `>>` appends `stdout` to the end of a file without overwriting, `<` feeds a file into `stdin`, and `2>` redirects `stderr` (FD `2`) separately from normal output. A **pipe (`|`)** connects `stdout` of the left command directly into `stdin` of the right command via an in-memory kernel buffer without writing temporary files.

- **Detailed Explanation:** Note that a standard pipe (`cmd1 | cmd2`) forwards **only `stdout`**, leaving `stderr` printed directly to the terminal unless explicitly merged via `2>&1` (or Bash shorthand `|&`).
- **Interviewer Expectation:** Clear separation of overwrite (`>`) vs append (`>>`), FD `1` vs FD `2`, and in-memory piping (`|`).
- **Common Mistake:** Running `cat file.txt > file.txt` to transform a file in place—the shell truncates `file.txt` to 0 bytes *before* `cat` even opens it!

```bash
grep -i "error" /var/log/boot.log > errors.txt 2>/dev/null
cut -d: -f1 /etc/passwd | sort | head -n 5
```

### Q12. Explain the shell control and logical operators: `;`, `&&`, `||`, and `&`.

**Answer:** `;` runs commands sequentially regardless of whether the previous command succeeded or failed. `&&` (logical AND) runs the second command **only if** the first succeeded (`exit 0`), `||` (logical OR) runs the second command **only if** the first failed (`exit != 0`), and a trailing `&` launches the command asynchronously in the background.

- **Detailed Explanation:** Chaining commands with `&&` (`cd /var/tmp/build && rm -rf ./*`) is a vital safety habit because if `cd` fails on a missing directory, `rm` never executes—unlike `;`, which would blindly run `rm` in your current working directory!
- **Interviewer Expectation:** Contrasting unconditional `;` against exit-code-aware `&&` / `||` and background job operator `&`.
- **Common Mistake:** Chaining destructive commands after `cd` using `;` instead of `&&`.

```bash
mkdir -p /tmp/reports && touch /tmp/reports/summary.txt
test -f /etc/custom.conf || echo "Warning: /etc/custom.conf missing" >&2
```

### Q13. How does filename globbing (`*`, `?`, `[a-z]`) work, and how does it differ from Regular Expressions?

**Answer:** **Globbing** (pathname expansion) is performed by the **shell itself before invoking the command**, expanding `*` (zero or more characters), `?` (any single character), and `[abc]` / `[a-z]` (one character from the set) against matching filenames on disk. Regular Expressions (regex), by contrast, are text-matching patterns interpreted *inside* tools like `grep`, `sed`, or `awk`.

- **Detailed Explanation:** In globbing, `*.log` means "any filename ending in `.log`", whereas in regex `*` modifies the preceding token ("zero or more of the previous character", so regex requires `.*\.log$`). Note that leading dotfiles (`.bashrc`) are skipped by `*` unless `dotglob` is enabled.
- **Interviewer Expectation:** Knowing the shell expands globs *before* passing arguments to the command, plus `*` in glob vs `.*` in regex.
- **Common Mistake:** Passing unquoted `find /var -name *.log` when `.log` files exist in the current directory—Bash expands `*.log` prematurely before `find` sees it!

```bash
ls -lh /var/log/*.log            # Shell expands *.log into matching file paths
find /var/log -name "*.log"      # Quotes prevent shell globbing so 'find' evaluates it
```

### Q14. What are Bash positional and special parameters (`$0`, `$1`, `$#`, `$$`)?

**Answer:** Inside a script or shell function, `$0` holds the script's invocation name/path, `$1` through `$9` (`${10}`+) hold individual command-line arguments, `$#` gives the total count of arguments passed, and `$$` expands to the Process ID (PID) of the current shell.

- **Detailed Explanation:** Always wrap multi-digit positional parameters in curly braces (`${10}`), because `$10` without braces is parsed by Bash as `$1` followed by a literal `0`! Use `shift` to consume `$1` and slide remaining arguments down by one when parsing CLI flags.
- **Interviewer Expectation:** Accurate recall of `$0`, `$1`, `$#`, `$$`, `$?`, and `!$` / `$!` (`$!` = PID of last background job).
- **Common Mistake:** Writing `$10` instead of `${10}` when referencing the tenth script argument.

```bash
#!/usr/bin/env bash
echo "Script: $0 (PID: $$) received $# argument(s). First arg: ${1:-none}"
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q15. Contrast login shells and non-login interactive shells, including their startup file execution order.

**Answer:** A **login shell** (console login, `su - user`, or `bash --login`) reads `/etc/profile` first, then executes the **first file found** among `~/.bash_profile`, `~/.bash_login`, or `~/.profile`. A **non-login interactive shell** (opening a desktop terminal window or running `bash` inside a session) skips those profile files and reads `/etc/bash.bashrc` (Ubuntu) / `/etc/bashrc` (RHEL) followed by `~/.bashrc`.

- **Detailed Explanation:** To prevent environment drift between login and non-login sessions, default `~/.bash_profile` (RHEL) and `~/.profile` (Ubuntu) explicitly source `~/.bashrc` if present. Put `export` environment variables in `~/.profile` / `~/.bash_profile`, and put aliases/functions/prompt (`PS1`) in `~/.bashrc`.
- **Interviewer Expectation:** Knowing the exact stop-at-first-match rule (`~/.bash_profile` -> `~/.bash_login` -> `~/.profile`) vs `~/.bashrc`.
- **Common Mistake:** Creating `~/.bash_profile` on Ubuntu without sourcing `~/.profile` or `~/.bashrc`, accidentally breaking existing `~/.profile` settings!

```bash
echo "$0"                        # '-bash' (leading hyphen) = login shell; 'bash' = non-login
shopt login_shell                # Explicitly verify login_shell status (on/off)
```

### Q16. Why does redirection order matter in `cmd > file.log 2>&1` versus `cmd 2>&1 > file.log`?

**Answer:** Bash evaluates file descriptor redirections **left to right** by duplicating where the target descriptor *currently* points. In `cmd > file.log 2>&1`, FD `1` (`stdout`) is pointed to `file.log` first, and then `2>&1` points FD `2` (`stderr`) to that same `file.log`. Reversing them (`2>&1 > file.log`) points FD `2` to the terminal (where FD `1` originally pointed) *before* redirecting FD `1` to `file.log`, leaving errors on screen!

- **Detailed Explanation:** In modern Bash scripts (`#!/usr/bin/env bash`), you can use the cleaner shorthand `cmd &> file.log` (overwrite both streams) or `cmd &>> file.log` (append both streams), though `> file.log 2>&1` remains essential for strict POSIX `/bin/sh` portability (such as `crontab` entries).
- **Interviewer Expectation:** Explaining left-to-right pointer duplication of FD `1` and FD `2` rather than memorizing syntax blindly.
- **Common Mistake:** Writing `cmd 2>&1 >/dev/null` in a cron job and wondering why `stderr` still generates noisy emails.

```bash
# POSIX-portable: discard both stdout and stderr cleanly
/usr/local/bin/cleanup.sh >/dev/null 2>&1
# Bash shorthand equivalent:
/usr/local/bin/cleanup.sh &>/dev/null
```

### Q17. What is the difference between `"$@"` and `"$*"` when handling script arguments?

**Answer:** When double-quoted, **`"$@"`** expands each positional argument as a **separate, individually quoted word** (`"$1" "$2" "$3"`), preserving internal spaces inside filenames accurately. **`"$*"`** merges all positional arguments into a **single combined string** (`"$1 $2 $3"`) joined by the first character of `IFS` (space by default).

- **Detailed Explanation:** If a user passes two arguments—`"my report.txt"` and `"summary.txt"`—iterating over `"$@"` yields 2 exact filenames, whereas `"$*"` yields 1 giant string (`"my report.txt summary.txt"`) and unquoted `$@` splits it into 3 broken words (`my`, `report.txt`, `summary.txt`)! Always use `"$@"` (or bare `for arg; do`).
- **Interviewer Expectation:** Demonstrating how `"$@"` preserves multi-word arguments intact during wrapper forwarding and `for` loops.
- **Common Mistake:** Using unquoted `$@` or `"$*"` when forwarding CLI arguments to another command, breaking filenames containing spaces.

```bash
#!/usr/bin/env bash
for file in "$@"; do
    printf 'Processing argument: [%s]\n' "$file"
done
```

### Q18. What is the difference between `[ ]` (`test`) and `[[ ]]` in Bash `if` statements?

**Answer:** Single brackets `[ ... ]` invoke the traditional POSIX `test` builtin command, which suffers from word-splitting and pathname globbing if variables are unquoted. Double brackets **`[[ ... ]]`** are a native **Bash keyword** parsed specially by the shell: it suppresses word-splitting on unquoted variables, supports `&&` / `||` operators directly inside brackets, and enables pattern globbing (`== *.log`) and regex matching (`=~`).

- **Detailed Explanation:** Remember that `[ ]` works in all POSIX shells (`/bin/sh` / `dash`), whereas `[[ ]]` requires `bash` or `zsh`. Also note string vs integer operators inside brackets: `=` / `!=` compare strings, while `-eq`, `-ne`, `-lt`, `-gt` compare integers (or use `(( count > 5 ))` for arithmetic).
- **Interviewer Expectation:** Knowing why `[[ ]]` is safer in Bash (no word-splitting crashes on empty variables, native regex `=~`) while `[ ]` is for POSIX `/bin/sh`.
- **Common Mistake:** Omitting mandatory spaces inside brackets (`[$a = $b]` instead of `[[ "$a" == "$b" ]]`), causing `command not found`.

```bash
if [[ -f "$CONFIG_FILE" && "$ENV_NAME" =~ ^(dev|prod)$ ]]; then
    echo "Valid configuration detected"
fi
```

### Q19. How do `for` and `while` loops work in Bash, and what is the safest way to read a file line by line?

**Answer:** `for` loops iterate over discrete lists of items, globs (`for f in /etc/*.conf`), or C-style counters (`for ((i=0; i<5; i++))`). `while` loops repeat as long as a condition command exits `0`; to read a text file line by line without stripping leading/trailing whitespace or interpreting backslashes, always use `while IFS= read -r line; do ... done < file.txt`.

- **Detailed Explanation:** Never write `for line in $(cat file.txt)`! Command substitution splits lines on spaces, tabs, *and* newlines while expanding `*` globs on every word in the file, corrupting log lines and wasting RAM loading the entire file at once.
- **Interviewer Expectation:** Writing the idiomatic `while IFS= read -r line` pattern and explaining `IFS=` (preserve whitespace) and `-r` (raw backslashes).
- **Common Mistake:** Using `for line in $(cat /etc/passwd)` to iterate over lines containing spaces or wildcards.

```bash
while IFS= read -r line; do
    printf '%s\n' "$line"
done < /etc/fstab
```

### Q20. What is the difference between executing a script (`./script.sh`) and sourcing it (`source script.sh` or `. script.sh`)?

**Answer:** Executing `./script.sh` spawns a **brand-new child subshell process** using the script's `#!` shebang; any `cd` directory changes or `export` variables vanish as soon as the child exits. **Sourcing** (`source script.sh` or POSIX `. script.sh`) reads and executes commands directly inside the **current shell process**, persisting directory changes, variables, and functions in your active terminal.

- **Detailed Explanation:** Notice also that executing `./script.sh` requires the executable permission bit (`chmod +x`), whereas sourcing (`source script.sh`) only requires **read** permission (`r`) because the already-running shell simply reads the file!
- **Interviewer Expectation:** Subshell process isolation (`./script.sh`) vs current-shell evaluation (`source` / `.`) and permission differences (`+x` vs `+r`).
- **Common Mistake:** Putting `exit 1` inside a script meant to be `source`d—when triggered, `exit` closes the user's entire interactive terminal window! (Use `return 1` in sourced files).

```bash
source ~/.bashrc                 # Reload aliases & functions into current shell
. /etc/os-release && echo "$PRETTY_NAME"   # POSIX dot-source key=value config
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q21. Explain defensive Bash scripting with `set -euo pipefail`.

**Answer:** Placing `set -euo pipefail` right below the shebang turns Bash from permissive to fail-fast mode: **`-e`** (`errexit`) aborts the script immediately if an untested command returns non-zero, **`-u`** (`nounset`) aborts with an error if an unset variable is referenced, and **`-o pipefail`** ensures a pipeline's exit status is the rightmost non-zero failure rather than silently masking upstream errors behind the final command!

- **Detailed Explanation:** Without `-o pipefail`, `mysqldump_broken | gzip > backup.gz` exits `0` because `gzip` succeeded in compressing 0 bytes—silently producing empty backups! When a specific command under `set -e` is *expected* to return non-zero legitimately (like `grep` finding 0 matches), handle it explicitly with `cmd || true` or `if cmd; then`.
- **Interviewer Expectation:** Detailed explanation of `-e`, `-u`, and especially `-o pipefail` with a concrete pipeline-masking example.
- **Common Mistake:** Enabling `set -e` without `-o pipefail` and falsely assuming failed commands on the left side of a pipe (`|`) will stop the script.

```bash
#!/usr/bin/env bash
set -euo pipefail
```

### Q22. Why do variable modifications inside a piped `while` loop (`cat file | while read ...`) disappear afterward?

**Answer:** By default in Bash, every stage of a pipeline (`cmd1 | cmd2`) executes inside a **separate child subshell process**. Therefore, incrementing `((count++))` inside `grep ERROR app.log | while read -r line; do ((count++)); done` modifies `count` inside the subshell copy, leaving `count` at `0` in the parent script once the pipe finishes!

- **Detailed Explanation:** Solve this cleanly by avoiding the pipe and redirecting input via process substitution (`done < <(grep ERROR app.log)`) or standard file redirection (`done < app.log`), which keeps the `while` loop running inside the main parent shell. (Alternatively, `shopt -s lastpipe` runs the last pipeline segment in the current shell when job control is off).
- **Interviewer Expectation:** Understanding pipeline subshell isolation and fixing it via Bash process substitution `< <(cmd)`.
- **Common Mistake:** Spending hours debugging why an array or counter populated inside `cmd | while read` is empty on the very next line.

```bash
count=0
while IFS= read -r line; do
    ((++count))
done < <(grep -i "failed" /var/log/boot.log)   # Runs in current shell; $count persists!
```

### Q23. In what exact order does Bash resolve a command name, and what is the `PATH` hash table?

**Answer:** When you type a bare command without slashes (like `ls`), Bash resolves it in strict precedence: **1. Aliases** (interactive shells), **2. Shell functions**, **3. Shell builtins** (`cd`, `echo`, `type`), and **4. External executables** found left-to-right across `$PATH`. Once found in `$PATH`, Bash caches its full path in an internal **hash table** (`hash`) to avoid scanning directories repeatedly.

- **Detailed Explanation:** Use `type -a <cmd>` to reveal every definition of a command in precedence order, or `command <cmd>` / `\cmd` to bypass aliases and functions. If you move an executable from `/usr/bin/tool` to `/usr/local/bin/tool` mid-session and Bash reports `No such file or directory` on the old cached path, clear the cache with `hash -r`.
- **Interviewer Expectation:** Knowing the 4-step lookup hierarchy (`alias` -> `function` -> `builtin` -> `PATH`), `type -a`, and `hash -r`.
- **Common Mistake:** Using `which` instead of the Bash builtin `type -a`—external `/usr/bin/which` knows nothing about shell aliases, functions, or builtins!

```bash
type -a echo                     # Shows: shell builtin AND /usr/bin/echo
hash -r                          # Clear cached PATH lookup locations in current shell
```

### Q24. How do `trap` handlers make production Bash scripts resilient and clean?

**Answer:** The [`trap`](https://www.gnu.org/software/bash/manual/html_node/Bourne-Shell-Builtins.html) builtin registers a cleanup function or command to run automatically whenever the shell receives specific POSIX signals (`SIGINT`/`Ctrl+C`, `SIGTERM`) or pseudo-signals like **`EXIT`** and **`ERR`**. Registering `trap cleanup EXIT` guarantees temporary files (`mktemp`) and lock directories are always deleted—whether the script finishes normally, hits `set -e`, or is interrupted!

- **Detailed Explanation:** Pairing `mktemp -d` with `trap 'rm -rf "$TMP_DIR"' EXIT` prevents `/tmp` clutter and race-condition vulnerabilities caused by hardcoded temp filenames (`/tmp/work.tmp`).
- **Interviewer Expectation:** Using `trap ... EXIT` alongside `mktemp` for guaranteed resource and lock cleanup on any exit path.
- **Common Mistake:** Trapping only `SIGINT` (`Ctrl+C`) instead of `EXIT`, leaving stale lockfiles behind whenever the script exits on normal completion or `set -e` error.

```bash
#!/usr/bin/env bash
set -euo pipefail
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT    # Always cleans up on success, error, or SIGTERM
```

### Q25. How can a script with `#!/bin/sh` behave differently on Ubuntu/Debian versus RHEL, and how do you validate portability?

**Answer:** Because `/bin/sh` points to `dash` on Ubuntu/Debian and POSIX-mode `bash` on RHEL/Rocky, GNU Bash extensions that accidentally slip past RHEL's `/bin/sh`—such as `[[ ]]`, `echo -e`, `{a,b}` brace expansion, `function foo()`, `source`, or `$RANDOM`—fail immediately on Ubuntu with syntax or unknown-flag errors.

- **Detailed Explanation:** Always match the shebang to the features used: either declare `#!/usr/bin/env bash` explicitly when writing Bash scripts, or restrict `#!/bin/sh` scripts strictly to POSIX syntax (`[ ]`, `. file`, `printf`) and lint them statically with `checkbashisms` or `shellcheck`!
- **Interviewer Expectation:** Connecting `/bin/sh` symlink differences across Ubuntu (`dash`) vs RHEL (`bash`) to real-world cross-distro script failures.
- **Common Mistake:** Using `echo -e "\n"` in portable `/bin/sh` scripts (`dash`'s builtin `echo` prints `-e` literally!) instead of portable `printf '\n'`.

```bash
bash -n ./deploy_local.sh        # Check Bash syntax without executing commands
sh -n ./posix_hook.sh            # Validate strict /bin/sh syntax (uses dash on Ubuntu)
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q26. Scenario: An engineer added `export APP_DATA=/srv/data` to `~/.bashrc`, yet a `systemd` service or non-interactive `cron` script running as that user sees `APP_DATA` as empty. Why, and how do you fix it?

**Answer:** `~/.bashrc` is strictly for **interactive** shells—in fact, default Ubuntu `~/.bashrc` starts with `case $- in *i*) ;; *) return;; esac`, exiting immediately when invoked non-interactively! Neither `cron` nor `systemd` launches interactive user shells; fix it by declaring `Environment="APP_DATA=/srv/data"` (or `EnvironmentFile=`) in the `systemd` unit or sourcing a dedicated `/etc/default/app` environment file inside the script.

- **Detailed Explanation:** Relying on human interactive dotfiles (`~/.bashrc` or `~/.bash_profile`) for automated background workloads creates fragile servers that work when tested manually in a terminal (`./job.sh`) yet fail silently under `cron` or `systemd`.
- **Interviewer Expectation:** Knowing the interactive-only guard in `~/.bashrc` and recommending explicit `EnvironmentFile=` or sourced config files for automation.
- **Common Mistake:** Trying to force `source ~/.bashrc` inside a `cron` script, where the top-of-file non-interactive guard (`return`) immediately aborts loading the rest of `~/.bashrc` anyway!

```bash
# Test how a script behaves in a clean non-interactive environment:
env -i PATH="/usr/bin:/bin" HOME="$HOME" /usr/local/bin/job.sh
```

### Q27. Scenario: A maintenance script ran `rm -rf $CACHE_DIR/*`, and when `CACHE_DIR` was accidentally unset, it expanded to `rm -rf /*`! How do you prevent this permanently in Bash?

**Answer:** Combine three layers of defense in every destructive script: **1.** Enable `set -u` (`nounset`) at the top of the script so unset `$CACHE_DIR` aborts execution immediately, **2.** Use parameter expansion `${CACHE_DIR:?Error: CACHE_DIR is unset or empty}` which aborts even if `CACHE_DIR=""` (empty string!), and **3.** Always pass `--preserve-root` (default on GNU `rm`, bypassed by `/*` glob!) and validate directory existence beforehand.

- **Detailed Explanation:** Notice why `set -u` alone isn't enough: if `CACHE_DIR=""` (defined as empty string rather than unset), `set -u` does **not** trigger, and `"$CACHE_DIR"/*` still expands to `/*`! `${CACHE_DIR:?}` catches *both* unset and empty strings (`""`) guaranteed.
- **Interviewer Expectation:** Knowing the `${VAR:?message}` empty-or-unset guard in addition to `set -u` and double-quoting.
- **Common Mistake:** Thinking `rm --preserve-root` saves you from `rm -rf /*`—the shell expands `/*` into `/bin /boot /etc /usr /var` *before* `rm` ever sees `/`!

```bash
#!/usr/bin/env bash
set -euo pipefail
rm -rf "${CACHE_DIR:?FATAL: CACHE_DIR must be non-empty}"/*
```

### Q28. Scenario: You placed `/opt/tools/report` (`chmod 755`) and appended `export PATH="$PATH:/opt/tools"`, yet typing `report` runs an older binary `/usr/bin/report` instead. How do you diagnose and fix it?

**Answer:** Run `type -a report` to see every matching binary in lookup order. Because `/opt/tools` was **appended** to the end of `PATH` (`$PATH:/opt/tools`), Bash searches `/usr/bin` first from left to right and stops at `/usr/bin/report`. Fix it either by invoking `/opt/tools/report` by full path, renaming the custom tool, or prepending `/opt/tools:$PATH` (and running `hash -r` so Bash clears any cached path).

- **Detailed Explanation:** Note security best practice when modifying `PATH`: never add `.` (current working directory) or world-writable directories to `PATH` (especially for `root`), as an attacker placing a trojan `ls` binary in `/tmp` could hijack commands when an admin navigates there.
- **Interviewer Expectation:** Left-to-right `PATH` evaluation (`type -a`), `hash -r`, and avoiding `.` in `PATH` for security.
- **Common Mistake:** Forgetting `hash -r` in an active shell after adjusting `PATH` or deleting an overriding binary.

```bash
type -a report                   # Inspect all 'report' matches in PATH precedence
export PATH="/opt/tools:$PATH" && hash -r
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q29. How do you debug and syntax-check a Bash script without adding `echo` statements everywhere?

**Answer:** Run `bash -n script.sh` (`noexec`) first to check for syntax errors like unclosed quotes or missing `fi`/`done` without executing a single command. Then run `bash -x script.sh` (`xtrace`) to print every command prefixed with `+` **after** variable and glob expansion right before it executes (or wrap just a suspect block inside the script with `set -x` ... `set +x`).

- **Detailed Explanation:** Customizing `export PS4='+ ${BASH_SOURCE}:${LINENO}: '` before `bash -x` displays the exact script filename and line number alongside every traced command!
- **Interviewer Expectation:** Immediate recall of `bash -n` (static syntax check) and `bash -x` / `set -x` (execution trace).
- **Common Mistake:** Leaving `set -x` enabled permanently in scripts handling sensitive passwords or tokens, leaking secrets into system logs via `stderr`.

```bash
bash -n ./backup_home.sh                         # Dry-run syntax validation only
PS4='+ Line ${LINENO}: ' bash -x ./backup_home.sh # Trace expanded commands with line numbers
```

### Q30. What is the difference between `env` / `printenv` and `set` in Bash?

**Answer:** `printenv` and `env` list **only exported environment variables** inherited by child processes (additionally, `env VAR=val cmd` runs a single command with a modified or clean `-i` environment). The `set` builtin (called with no options) dumps **everything** in the current shell memory: local unexported variables, exported environment variables, arrays, and shell function definitions.

- **Detailed Explanation:** To set a temporary environment variable for just *one* command execution without polluting your current shell, prefix the command directly: `LC_ALL=C sort bigfile.txt`.
- **Interviewer Expectation:** Distinguishing exported environment inspection (`printenv`/`env`) from internal shell state (`set`), plus inline one-shot `VAR=val cmd` assignment.
- **Common Mistake:** Exporting temporary helper variables globally (`export TMP=1`) when inline `TMP=1 ./cmd` scopes them cleanly to that child process alone.

```bash
printenv PATH                    # Print single exported environment variable
LC_ALL=C sort -u /tmp/names.txt  # Pass LC_ALL=C only to 'sort', leaving shell untouched
```

### Q31. Why should variables almost always be double-quoted (`"$var"`) in Bash?

**Answer:** Unquoted variable expansions (`$var`) undergo two implicit shell post-processing phases: **word splitting** on `IFS` characters (spaces, tabs, newlines) and **pathname globbing** (`*`, `?`, `[...]`). Double-quoting (`"$var"`) disables both phases completely, guaranteeing a filename like `"Quarterly Report *.txt"` stays intact as a single literal argument.

- **Detailed Explanation:** Only omit double quotes intentionally when you deliberately need word splitting on space-separated tokens—and even then, Bash arrays (`args=("--verbose" "--human-readable")` -> `"${args[@]}"`) are far safer and cleaner!
- **Interviewer Expectation:** Naming both **word splitting** (`IFS`) and **glob expansion** as the exact dangers of unquoted `$var`.
- **Common Mistake:** Writing `rm $filename` in a script, which splits `"old backup.tar"` into `rm old` and `rm backup.tar`!

```bash
file="project notes 2026.txt"
ls -l "$file"                    # Safe: passed as 1 argument ("project notes 2026.txt")
```

### Q32. Which conditional file-test operators should every Linux engineer know in Bash?

**Answer:** The essential Bash file-test flags inside `[[ ... ]]` are: **`-e`** (path exists of any type), **`-f`** (exists and is a regular file), **`-d`** (exists and is a directory), **`-L`** (is a symbolic link), **`-s`** (exists and has size > 0 bytes), and **`-r` / `-w` / `-x`** (readable, writable, or executable by the current user).

- **Detailed Explanation:** Note that `-f` and `-d` automatically dereference (follow) symbolic links to check the target, whereas `-L` checks the link itself (`[[ -L "$p" && ! -e "$p" ]]` neatly detects a broken dangling symlink!).
- **Interviewer Expectation:** Practical command of `-f`, `-d`, `-s`, `-x`, `-L`, and `-e` for defensive pre-checks in automation scripts.
- **Common Mistake:** Using `-e` when a script specifically requires a non-empty regular file (`-s` and `-f`), causing failures when given an empty 0-byte file or directory.

```bash
if [[ -f "$ARCHIVE" && -s "$ARCHIVE" ]]; then
    tar -tzf "$ARCHIVE" >/dev/null
fi
```

---

[🏠 Master Index](./README.md) | [⬅️ Prev: 10. Services & System Management](./10_Services_and_System_Management.md) | [➡️ Next: 12. Logs & Troubleshooting](./12_Logs_and_Troubleshooting.md)

</div>
