# Chapter 28 — Bash Scripting

---

## ⚡ Chapter 28: Core Questions & Answers

### Q1. What are Bash scripting fundamentals (shebang, execution, permissions)?

**Difficulty:** Beginner | **Answer:** A **Bash script** is a plain-text file containing a sequence of Linux shell commands executed top-to-bottom by the **Bourne Again Shell (`/bin/bash`)**. To run reliably across environments, a script starts with a **shebang (`#!`)**, requires **execute (`+x`) permissions** for direct invocation, and should follow strict portability and formatting conventions.

- **Key Fundamentals:**
  1. **Shebang (`#!`):** The very first line tells the Linux kernel which interpreter to invoke:
     - `#!/usr/bin/env bash` — Preferred for portability because it searches `$PATH` for `bash` (important on macOS, Nix, or custom containers).
     - `#!/bin/bash` — Hardcodes the standard Linux binary path.
  2. **Permissions & Execution Modes:**
     - `chmod +x deploy.sh` then `./deploy.sh` — Runs in a **new subshell** using the shebang interpreter.
     - `bash deploy.sh` — Runs in a new subshell via `bash` explicitly (does not require `+x`).
     - `source deploy.sh` or `. deploy.sh` — Executes in the **current shell**, preserving exported variables and directory changes (`cd`).
  3. **Line Endings & Comments:** Scripts edited on Windows can fail with `/bin/bash^M: bad interpreter` due to CRLF (`\r\n`). Always use **LF (`\n`)** line endings (convert with `dos2unix script.sh`). Comments start with `#`.

```bash
#!/usr/bin/env bash
# Simple deployment status script

echo "Deploying as user: $(whoami) on $(hostname)"
```

---

### Q2. How do variables and data types work in Bash?

**Difficulty:** Beginner | **Answer:** Bash is **untyped by default**—every variable stores a **string**, though built-in syntax (`$(( ))`, `declare -i`, `declare -a`) lets you perform integer arithmetic or store arrays. Variables are assigned with **no spaces around `=`** and referenced with `"$VAR"` (always double-quoted to prevent word splitting and globbing).

- **Assignment, Scoping, and Quoting:**
  - `APP_ENV="production"` — Local to the current shell/script.
  - `export APP_ENV="production"` — Exported to child processes (subshells, Python/Node apps).
  - `readonly MAX_RETRIES=3` — Immutable constant.
  - **Double quotes (`"$var"`):** Expand variables and command substitutions while preserving spaces.
  - **Single quotes (`'$var'`):** Literal string; no variable or escape expansion.
  - **Command Substitution:** Use `$(command)` (modern, nestable) instead of legacy backticks `` `command` ``.
- **Parameter Expansion & Arithmetic:**
  - `${VAR:-default}` — Use `default` if `VAR` is unset or empty.
  - `${VAR:?Error message}` — Exit immediately with an error if `VAR` is unset/empty (ideal for required CI secrets).
  - `$((a + b))` — Integer arithmetic (Bash has no native floating-point math; use `bc` or `awk` for decimals).

```bash
#!/usr/bin/env bash
PORT="${PORT:-8080}"                  # Default to 8080 if unset
API_KEY="${API_KEY:?API_KEY missing}" # Fail fast if missing
NEXT_PORT=$((PORT + 1))

echo "Primary: $PORT | Secondary: $NEXT_PORT"
```

---

### Q3. How do user input and positional arguments (`$1`, `$@`, `$#`, `read`) work?

**Difficulty:** Beginner | **Answer:** Bash scripts receive CLI parameters via **positional parameters** (`$1`, `$2`, …), inspect counts and lists with special variables (`$#`, `$@`, `$*`), and capture interactive or piped input using the **`read`** built-in.

- **Special Positional Variables:**
  - `$0` — Script name/path invoked.
  - `$1`, `$2`, …, `${10}` — First, second, and tenth arguments (braces required for `>=10`).
  - `$#` — Total number of positional arguments passed.
  - `"$@"` — All arguments as **separate quoted strings** (always prefer `"$@"` over `$*`, which merges them into one string).
  - `shift` — Discards `$1` and shifts `$2` → `$1`, `$3` → `$2`, useful in `while` flag-parsing loops.
- **Interactive & Piped Input (`read`):**
  - `read -r -p "Environment: " ENV` — `-r` prevents backslash mangling; `-p` prints a prompt.
  - `read -r -s -p "Token: " TOKEN` — `-s` hides input (for passwords/tokens).
  - `read -r -t 10 CHOICE` — Times out after 10 seconds (prevents hanging non-interactive CI jobs).

```bash
#!/usr/bin/env bash
if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <environment> [extra_flags...]" >&2
  exit 1
fi

ENV="$1"
shift
echo "Target env: $ENV | Remaining args ($#): $*"
for arg in "$@"; do
  echo "  Flag: $arg"
done
```

---

### Q4. How do conditional statements (`if/elif/else`, `test`, `[[ ]]`, `case`) work?

**Difficulty:** Intermediate | **Answer:** Bash evaluates conditions based on **exit status (`0` = true, non-zero = false)** using `if/elif/else`, test brackets (`[ ]` vs `[[ ]]`), and `case` pattern matching. In modern Bash scripts, **`[[ ... ]]`** is strongly preferred over POSIX `[ ... ]` because it prevents word splitting and supports regex/pattern matching.

- **`[ ... ]` (`test`) vs `[[ ... ]]`:**
  - `[ ... ]` is a POSIX command; unquoted empty variables cause syntax errors (`[ $VAR = "x" ]` breaks if `VAR` is empty), and `<`/`>` are treated as redirections unless escaped.
  - `[[ ... ]]` is a Bash keyword; safely handles empty/spaced variables, supports `&&`, `||`, globbing (`== *.log`), and regex (`=~ ^[0-9]+$`).
- **Common Comparison Operators:**
  - **Numeric:** `-eq`, `-ne`, `-gt`, `-ge`, `-lt`, `-le` (or arithmetic `(( a > b ))`).
  - **String:** `==`, `!=`, `-z` (empty), `-n` (non-empty).
  - **File tests:** `-e` (exists), `-f` (regular file), `-d` (directory), `-r`/`-w`/`-x` (permissions), `-s` (non-zero size).
- **`case` Statements:** Ideal for CLI flag parsing (`--env`, `-h`) and multi-branch string matching without long `elif` chains.

```bash
#!/usr/bin/env bash
ENV="${1:-dev}"

if [[ -f "/etc/app/maintenance.flag" ]]; then
  echo "Maintenance mode active"
  exit 0
fi

case "$ENV" in
  prod|production) echo "Deploying to PROD with approval gates" ;;
  staging)         echo "Deploying to STAGING" ;;
  dev|*)           echo "Deploying to DEV" ;;
esac
```

---

### Q5. How do loops (`for`, `while`, `until`) work in Bash?

**Difficulty:** Beginner | **Answer:** Bash provides **`for`**, **`while`**, and **`until`** loops to iterate over lists, ranges, command outputs, files line-by-line, or wait for conditions such as service readiness.

- **Loop Types & Best Practices:**
  1. **`for` (List / Glob / C-style):**
     - `for svc in api worker nginx; do ... done`
     - `for file in /var/log/app/*.log; do ... done` (Never parse `ls` output; use globs directly!)
     - `for ((i=1; i<=5; i++)); do ... done`
  2. **`while` (Condition / Line-by-Line Reading):**
     - Safely read lines without splitting on whitespace:
       `while IFS= read -r line; do ... done < servers.txt`
  3. **`until` (Retry / Readiness Polling):**
     - Runs *until* a command returns exit code `0` (opposite of `while`). Great for waiting on databases or Kubernetes pods.
  4. **Loop Control:** `break` exits the loop; `continue` skips to the next iteration.

```bash
#!/usr/bin/env bash
# Wait up to 30s for local HTTP health endpoint
attempt=0
until curl -sf http://localhost:8080/health >/dev/null; do
  attempt=$((attempt + 1))
  if (( attempt >= 15 )); then
    echo "Service failed to become healthy" >&2
    exit 1
  fi
  sleep 2
done
echo "Service is UP"
```

---

### Q6. How do functions work in Bash?

**Difficulty:** Intermediate | **Answer:** Bash **functions** group reusable commands under a name. Unlike Python or Go, Bash functions receive arguments via `$1`, `$2`, `"$@"` and communicate success/failure through an **exit code (`return 0..255`)**—while string outputs are returned via `stdout` and captured with `$(...)`.

- **Key Rules for Reliable Bash Functions:**
  - **Scoping (`local`):** Variables inside functions are **global by default**! Always declare internal variables with `local` so they do not overwrite caller variables.
  - **`return` vs `echo`:** `return` only sets an 8-bit integer exit code (`0`–`255`). To return text/values, print to `stdout` (`echo` or `printf`) and send logs/errors to `stderr` (`>&2`) so logs do not pollute captured output.
  - **Declaration Order:** A function must be defined *before* it is called in the script.

```bash
#!/usr/bin/env bash
log_info() {
  local msg="$1"
  printf '[INFO] %s %s\n' "$(date -Is)" "$msg" >&2
}

get_active_pods() {
  local ns="$1"
  kubectl get pods -n "$ns" --no-headers | wc -l
}

log_info "Checking production namespace..."
count="$(get_active_pods prod)"
echo "Active pods: $count"
```

---

### Q7. How do indexed and associative arrays work in Bash?

**Difficulty:** Intermediate | **Answer:** Bash (version 4+) supports both **indexed arrays** (zero-based integer indices) and **associative arrays** (string key-value maps, declared with `declare -A`). Arrays allow safe storage of items containing spaces without fragile string splitting.

- **Indexed Arrays:**
  - Declaration: `SERVERS=("web-01" "web-02" "db-01")`
  - Access single element: `"${SERVERS[0]}"`
  - Access all elements safely: `"${SERVERS[@]}"`
  - Length: `"${#SERVERS[@]}"`
  - Append: `SERVERS+=("cache-01")`
- **Associative Arrays (Dictionaries — Bash 4+):**
  - Must be explicitly declared: `declare -A ENV_PORTS`
  - Assignment: `ENV_PORTS[dev]=3000; ENV_PORTS[prod]=443`
  - Iterate keys: `for env in "${!ENV_PORTS[@]}"; do echo "$env -> ${ENV_PORTS[$env]}"; done`

| Operation | Indexed Array | Associative Array (`declare -A`) |
| :--- | :--- | :--- |
| **Declare / Init** | `arr=("a" "b")` | `declare -A map=([k1]="v1" [k2]="v2")` |
| **Read Value** | `"${arr[0]}"` | `"${map[k1]}"` |
| **All Values** | `"${arr[@]}"` | `"${map[@]}"` |
| **All Keys / Indices** | `"${!arr[@]}"` | `"${!map[@]}"` |
| **Element Count** | `"${#arr[@]}"` | `"${#map[@]}"` |

---

### Q8. What are exit codes (`$?`) in Bash?

**Difficulty:** Beginner | **Answer:** Every Linux command, script, or function returns an **integer exit code (`0`–`255`)** upon termination, stored in the special variable **`$?`**. By universal POSIX convention, **`0` means success** and **any non-zero value (`1`–`255`) indicates failure or a specific error condition**.

- **Standard Exit Code Conventions:**
  - `0` — Success.
  - `1` — General/catch-all error.
  - `2` — Misuse of shell built-in or invalid CLI syntax.
  - `126` — Command found, but not executable (missing `+x` permission).
  - `127` — Command not found (typo or missing from `$PATH`).
  - `128 + N` — Terminated by signal `N` (e.g., `130` = `Ctrl+C` / `SIGINT`, `137` = `SIGKILL` / OOM-killed, `143` = `SIGTERM`).
- **Short-Circuit & CI/CD Usage:**
  - `cmd1 && cmd2` — Run `cmd2` only if `cmd1` returns `0`.
  - `cmd1 || cmd2` — Run `cmd2` only if `cmd1` returns non-zero.
  - CI/CD runners (GitHub Actions, Jenkins, GitLab CI) immediately mark a pipeline step as **failed** whenever a script exits non-zero.

```bash
grep -q "ERROR" /var/log/app.log
status=$?
if [[ $status -eq 0 ]]; then
  echo "Errors detected!" >&2
  exit 1
fi
```

---

### Q9. How do you implement robust error handling (`set -euo pipefail`, `trap`) in Bash?

**Difficulty:** Intermediate | **Answer:** By default, Bash silently ignores failed commands, uninitialized variables, and broken pipe stages—which can cause catastrophic partial deployments. Production DevOps scripts enable **strict mode (`set -euo pipefail`)** combined with **`trap`** handlers for cleanup and diagnostics.

- **Strict Mode Flags (`set -euo pipefail`):**
  1. `set -e` (`errexit`): Exit immediately if any command exits non-zero (outside `if`/`while`/`||` checks).
  2. `set -u` (`nounset`): Treat referencing an unset variable as an error instead of expanding to `""`.
  3. `set -o pipefail`: A pipeline (`cmd1 | cmd2`) fails if **any** command in the pipe fails, not just the last one.
  - *(Optional)* `IFS=$'\n\t'` prevents accidental splitting on spaces.
- **Cleanup & Error Tracing with `trap`:**
  - `trap cleanup EXIT` — Always runs on normal exit, error exit, or `SIGINT`/`SIGTERM`, ensuring temp files or lock files are removed.
  - `trap 'echo "Failed at line $LINENO"' ERR` — Logs the exact failing line number.

```bash
#!/usr/bin/env bash
set -euo pipefail

TMP_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT
trap 'echo "[ERROR] Command failed at line $LINENO (exit $?)" >&2' ERR

curl -fsSL https://example.com/release.tar.gz -o "$TMP_DIR/release.tar.gz"
tar -xzf "$TMP_DIR/release.tar.gz" -C /opt/app
```

---

### Q10. What are practical shell automation projects and patterns in DevOps?

**Difficulty:** Intermediate | **Answer:** In DevOps, Bash shines as the **glue layer** for server bootstrapping, CI/CD wrapper scripts, health checks, log/disk cleanup, and pre-flight validation—while more complex state/API logic should transition to Python or Go.

- **Common Production Bash Automation Patterns:**
  1. **Idempotent Server Bootstrap / User-Data Scripts:** Installing packages, configuring firewall rules, and enabling `systemd` services safely so re-running does not break state.
  2. **Pre-Flight CI/CD Checks & Release Wrappers:** Validating required env vars (`${VAR:?}`), running linters (`shellcheck`), building artifacts, and tagging Docker images.
  3. **Disk & Log Watchdogs:** Checking `df -P` usage thresholds, archiving old logs, and sending Slack/PagerDuty webhook alerts on breach.
  4. **Concurrency Locking (`flock`):** Preventing overlapping cron/automation runs from corrupting files or backups:
     `exec 9>/var/lock/backup.lock && flock -n 9 || { echo "Already running"; exit 0; }`
  5. **Automated Quality Gate (`shellcheck`):** Run **`shellcheck *.sh`** in CI to catch unquoted variables, SC2086 word-splitting bugs, and bashisms before deployment.

```bash
#!/usr/bin/env bash
set -euo pipefail

THRESHOLD=85
USAGE=$(df -P / | awk 'NR==2 {gsub("%",""); print $5}')

if (( USAGE >= THRESHOLD )); then
  echo "ALERT: Root disk at ${USAGE}% (threshold ${THRESHOLD}%)" >&2
  exit 2
fi
echo "OK: Root disk at ${USAGE}%"
```