# Chapter 22 — Linux Commands and File Management

---

## ⚡ Chapter 22: Core Questions & Answers

### Q1. How do `pwd`, `ls`, and `cd` work?

**Difficulty:** Beginner | **Answer:** **`pwd`**, **`ls`**, and **`cd`** are the fundamental navigation commands in Linux: **`pwd`** prints your current working directory, **`ls`** lists directory contents and file metadata, and **`cd`** (a shell builtin) changes your shell's active working directory.

- **Key Usage & Essential Flags:**
  - **`pwd` (Print Working Directory):**
    - `pwd` prints the logical path (may include symlinks); `pwd -P` resolves all symlinks to the physical path.
  - **`ls` (List Directory Contents):**
    - `ls -l`: Long format showing permissions, link count, owner, group, size, timestamp, and name.
    - `ls -la` (or `-laF`): Includes hidden dotfiles (`.env`, `.ssh`) and type indicators (`/` for dirs, `*` for executables).
    - `ls -lh`: Human-readable sizes (`K`, `M`, `G`).
    - `ls -lt` / `ls -ltr`: Sort by modification time (newest first / `-r` reverses to newest at bottom).
  - **`cd` (Change Directory):**
    - `cd /var/log`: **Absolute path** (starts from `/`).
    - `cd ../nginx`: **Relative path** (`..` is parent directory, `.` is current directory).
    - `cd` or `cd ~`: Jump to current user's home directory (`$HOME`).
    - `cd -`: Toggle back to the previous working directory (`$OLDPWD`).

```bash
pwd                     # /home/devops
cd /var/log/nginx       # Move to nginx logs
ls -lhtr                # List files with human sizes, oldest first
cd -                    # Jump immediately back to /home/devops
```

---

### Q2. How do `mkdir`, `touch`, and `cat` work?

**Difficulty:** Beginner | **Answer:** **`mkdir`** creates directories, **`touch`** creates empty files or updates access/modification timestamps on existing files without altering content, and **`cat`** concatenates and prints file contents sequentially to standard output.

- **Command Breakdown & Practical Examples:**
  - **`mkdir` (Make Directory):**
    - `mkdir app`: Creates a single directory.
    - `mkdir -p /opt/app/{bin,config,logs}`: Creates missing parent directories (`-p`) and expands multiple subdirectories in one command (safe/idempotent if directories already exist).
    - `mkdir -m 700 ~/.ssh`: Creates directory with explicit octal permissions.
  - **`touch` (Create / Update Timestamps):**
    - `touch app.log`: Creates `app.log` if absent; updates `mtime`/`atime` to current time if it exists.
    - `touch -t 202601011200 file.txt`: Sets a specific timestamp (useful when testing log rotation or backup scripts).
  - **`cat` (Concatenate):**
    - `cat /etc/os-release`: Prints small files directly to terminal.
    - `cat -n script.sh`: Prints file with line numbers.
    - `cat part1.txt part2.txt > combined.txt`: Combines files into a single file.
    - *(Warning: Avoid `cat` on huge multi-GB logs—use `less` or `tail` instead so you do not flood your terminal.)*

---

### Q3. How do `cp`, `mv`, and `rm` work?

**Difficulty:** Beginner | **Answer:** **`cp`** duplicates files or directory trees, **`mv`** renames or moves files/directories (updating directory pointers instantaneously when on the same filesystem), and **`rm`** permanently unlinks and deletes files or directories (there is no Trash/Recycle Bin on the Linux CLI).

- **Essential Flags & Safety Practices:**
  - **`cp` (Copy):**
    - `cp source.conf source.conf.bak`: Copy a file.
    - `cp -r src_dir/ dest_dir/`: Recursively copy a directory.
    - `cp -a /etc/nginx /backup/nginx`: **Archive mode** (`-a` = `-dR --preserve=all`)—preserves symlinks, permissions, ownership, and timestamps (ideal for backups).
    - `cp -i`: Prompt before overwriting existing files.
  - **`mv` (Move / Rename):**
    - `mv oldname.txt newname.txt`: Rename in place.
    - `mv app.jar /opt/app/`: Move into another directory.
    - `mv -n src dst`: Do not overwrite an existing file (`--no-clobber`).
  - **`rm` (Remove):**
    - `rm file.txt`: Delete a file.
    - `rm -r dir/`: Recursively delete a directory and its contents.
    - `rm -rf build/`: Force recursive deletion without prompts (**dangerous**—always double-check paths and variables like `rm -rf "${BUILD_DIR:?}/"*` in scripts).

| Operation | Same Filesystem Behavior | Cross-Filesystem Behavior | Preserves Permissions by Default? |
| :--- | :--- | :--- | :--- |
| **`cp`** | Allocates new inode & copies data blocks | Allocates new inode & copies data blocks | No (applies `umask`, unless `-p`/`-a` used) |
| **`mv`** | Instant metadata/pointer rename (same inode) | Copies data to target FS, then unlinks source | Yes |
| **`rm`** | Unlinks directory entry; frees inode/blocks when link count hits `0` (and no open file handles remain) | N/A | N/A |

---

### Q4. How do `find` and `locate` work?

**Difficulty:** Intermediate | **Answer:** **`find`** searches the live filesystem hierarchy in real time by walking directories and matching attributes (name, type, size, age, permissions, owner), whereas **`locate`** (or `plocate`) queries a pre-built filename index database (`updatedb`) for near-instant results that may slightly lag recent file changes.

- **`find` — Real-Time, Precision Search & Bulk Actions:**
  ```bash
  # Find all .log files larger than 50 MB modified in the last 7 days
  find /var/log -type f -name "*.log" -size +50M -mtime -7

  # Find files with world-writable permissions or SUID bit
  find / -xdev \( -perm -4000 -o -perm -0002 \) -type f 2>/dev/null

  # Find and delete .tmp files older than 30 days safely
  find /tmp -type f -name "*.tmp" -mtime +30 -delete

  # Execute a command on each matched file ({} is placeholder, + batches args)
  find /etc/nginx -type f -name "*.conf" -exec grep -l "ssl_certificate" {} +
  ```
- **`locate` — Instant Index Lookup:**
  ```bash
  sudo updatedb            # Refresh filename database manually
  locate -i nginx.conf     # Case-insensitive instant search across entire FS
  ```

| Feature | `find` | `locate` / `plocate` |
| :--- | :--- | :--- |
| **Search Source** | Live filesystem traversal | Pre-built database (`/var/lib/plocate/plocate.db`) |
| **Speed** | Slower on large trees (reads disk metadata) | Instantaneous (milliseconds) |
| **Freshness** | 100% real-time | Only as fresh as last `updatedb` cron/timer run |
| **Filter Criteria** | Name, size, `mtime`, user, permissions, type | Filename / path pattern only |

---

### Q5. How do `grep` and regular expressions work?

**Difficulty:** Intermediate | **Answer:** **`grep`** (Global Regular Expression Print) searches text streams or files line-by-line for lines matching a **regular expression (regex)** pattern and prints matching lines—making it indispensable for parsing logs, configs, and command outputs.

- **Key `grep` Flags:**
  - `-i`: Case-insensitive matching.
  - `-v`: Invert match (show lines that do **not** match, e.g., `grep -v "^#"` strips comments).
  - `-r` / `-R`: Recursive search across directories (`-R` follows symlinks).
  - `-n`: Show matching line numbers.
  - `-E`: Extended regex (`egrep`, supports `+`, `?`, `|`, `()` without escaping).
  - `-F`: Fixed literal string (faster, disables regex metacharacters like `.` or `*`).
  - `-C 3` / `-A 3` / `-B 3`: Print context lines around, after, or before each match.
- **Essential Regex Metacharacters:**
  - `^` / `$`: Start / end of line (`^ERROR` matches lines starting with `ERROR`).
  - `.`: Any single character; `*`: zero or more; `+`: one or more (with `-E`); `?`: zero or one.
  - `[0-9]{1,3}`: Character class & quantifier (with `-E`).

```bash
# Search recursively for HTTP 500 or 502 errors with line numbers and 2 lines of context
grep -rnE "HTTP/1\.[01]\" (500|502)" /var/log/nginx/ -C 2

# Print active non-comment, non-empty directives in sshd_config
grep -vE '^\s*(#|$)' /etc/ssh/sshd_config
```

---

### Q6. How do `sed` and `awk` work?

**Difficulty:** Intermediate | **Answer:** **`sed`** (Stream Editor) performs non-interactive line-by-line text transformations such as regex search-and-replace and line deletion, whereas **`awk`** is a full pattern-scanning and field-processing language built for extracting columns, filtering records, and computing aggregations on structured text.

- **`sed` — Stream Editing & In-Place Substitution:**
  ```bash
  # Replace first occurrence per line (stdout only)
  sed 's/http:/https:/' urls.txt

  # Replace ALL occurrences globally (-i edits file in-place, .bak creates backup)
  sed -i.bak 's/PORT=8080/PORT=9090/g' .env

  # Delete blank lines and lines starting with #
  sed -E '/^\s*(#|$)/d' config.ini

  # Print only lines 10 through 25 of a log file
  sed -n '10,25p' /var/log/syslog
  ```
- **`awk` — Column Extraction & Reporting (`pattern { action }`):**
  - Splits each line into fields by whitespace (`-F:` changes delimiter to `:`), where `$0` is the whole line, `$1` is field 1, `$NF` is the last field, and `NR` is the line number.
  ```bash
  # Print usernames (col 1) and login shells (col 7) from /etc/passwd
  awk -F: '$7 != "/usr/sbin/nologin" { print $1, $7 }' /etc/passwd

  # Count HTTP status codes from an Nginx access log (col 9) and sort by frequency
  awk '{ count[$9]++ } END { for (code in count) print count[code], code }' access.log | sort -rn

  # Sum total memory/disk column from command output
  df -k | awk 'NR>1 { total += $3 } END { printf "Used: %.2f GB\n", total/1024/1024 }'
  ```

| Tool | Primary Strength | Mental Model | Typical DevOps Task |
| :--- | :--- | :--- | :--- |
| **`grep`** | Filtering lines | Match pattern → print line | Find errors in logs, search configs |
| **`sed`** | Transforming lines | Match pattern → substitute/delete | Automated config edits in CI/CD scripts |
| **`awk`** | Column & record math | Split fields (`$1`, `$2`) → aggregate/format | Parse CSV/logs, sum metrics, custom reports |

---

### Q7. How do `head`, `tail`, and `less` work?

**Difficulty:** Beginner | **Answer:** **`head`** displays the beginning of a file or stream, **`tail`** displays the end—and can follow live log appends in real time with `-f`—while **`less`** is an interactive pager that loads large files incrementally for fast forward/backward scrolling and regex searching without loading the whole file into RAM.

- **Key Commands & Flags:**
  - **`head`:**
    - `head -n 20 app.log`: Show first 20 lines (default is 10).
    - `head -c 512 file.bin`: Show first 512 bytes.
  - **`tail`:**
    - `tail -n 50 /var/log/syslog`: Show last 50 lines.
    - `tail -f /var/log/nginx/error.log`: **Follow** new lines appended in real time.
    - `tail -F /var/log/syslog`: Follow **by filename** (automatically reopens file after `logrotate` rotates it—always prefer `-F` over `-f` for long-running log tails).
    - `tail -n +2 data.csv`: Print starting from line 2 onward (great for skipping CSV headers).
  - **`less` (Interactive Pager):**
    - Space / `b`: Page down / page up; `g` / `G`: jump to top / bottom of file.
    - `/error` then `n` / `N`: Search forward (`n` next, `N` previous); `?pattern`: search backward.
    - `F` inside `less`: Switch into live `tail -f` follow mode (`Ctrl+C` exits follow mode back to scrolling); `q` quits.

---

### Q8. How do pipes and I/O redirection work?

**Difficulty:** Intermediate | **Answer:** Every Linux process opens three default file descriptors—**`stdin` (`0`)**, **`stdout` (`1`)**, and **`stderr` (`2`)**. **I/O redirection** routes these streams to or from files (`>`, `>>`, `<`, `2>`), whereas a **pipe (`|`)** connects the `stdout` of one command directly into the `stdin` of the next command in memory without intermediate temporary files.

```text
  stdin (FD 0) ──► [ Command A ] ──► stdout (FD 1) ──( | Pipe )──► stdin (FD 0) [ Command B ]
                         │
                         └──► stderr (FD 2) ──( 2> errors.log )──► File on disk
```

- **Essential Redirection Operators:**
  - `cmd > out.txt`: Redirect `stdout` to `out.txt` (overwrites existing file).
  - `cmd >> out.txt`: Append `stdout` to `out.txt`.
  - `cmd 2> err.txt`: Redirect `stderr` (FD 2) only.
  - `cmd > all.log 2>&1` (or `cmd &> all.log` in Bash): Redirect **both** `stdout` and `stderr` to `all.log` *(note: order matters—`2>&1` must come after `> all.log`)*.
  - `cmd 2>/dev/null`: Discard error messages cleanly.
  - `cmd < input.txt`: Feed `input.txt` to `stdin` (FD 0).
  - **`tee`:** Splits a pipe stream so output goes **both** to a file and to the terminal/next command (`make | tee build.log`).
- **Practical Pipeline Example:**
  ```bash
  # Find top 10 client IPs hitting nginx, saving errors separately
  awk '{print $1}' /var/log/nginx/access.log 2>/dev/null | sort | uniq -c | sort -rn | head -n 10
  ```

---

### Q9. How do file compression and archives (`tar`, `gzip`, `zip`) work?

**Difficulty:** Beginner | **Answer:** **Archiving** bundles multiple files and directory metadata into a single container file (like `.tar`), while **compression** shrinks data size by eliminating redundancy (like `gzip`, `bzip2`, `xz`, or `zstd`). Tools like `tar` combine both steps (`.tar.gz`), whereas `zip` archives and compresses individual entries in one cross-platform format.

- **`tar` (Tape Archive — Standard Linux Archiver):**
  - Preserves Linux permissions, ownership, and symlinks; uses flags `-c` (create), `-x` (extract), `-t` (list), `-v` (verbose), `-f` (filename), plus compression filter `-z` (`gzip`), `-j` (`bzip2`), `-J` (`xz`), or `--zstd`.
  ```bash
  # Create a gzip-compressed tar archive
  tar -czvf backup.tar.gz /etc/nginx /var/www/html

  # List contents without extracting
  tar -tzf backup.tar.gz

  # Extract archive into a specific directory (-C)
  tar -xzvf backup.tar.gz -C /tmp/restore/
  ```
- **`gzip` & `zip`:**
  - `gzip app.log`: Compresses a single file into `app.log.gz` and removes the original (`gunzip` or `gzip -d` decompresses; `-k` keeps original).
  - `zip -r release.zip ./dist/` / `unzip release.zip -d ./out/`: Cross-platform archive + compression compatible with Windows/macOS and AWS Lambda deployment bundles.

| Format / Tool | Preserves Unix Permissions & Symlinks? | Compression Ratio | Speed | Typical Use Case |
| :--- | :--- | :--- | :--- | :--- |
| **`tar` + `gzip` (`.tar.gz` / `.tgz`)** | Yes | Good | Fast | Linux backups, Kubernetes/helm charts, source tarballs |
| **`tar` + `xz` (`.tar.xz`)** | Yes | Highest | Slow | Kernel source, distro packages |
| **`tar` + `zstd` (`.tar.zst`)** | Yes | Very High | Very Fast | Modern container layers, Arch/Ubuntu packages, fast backups |
| **`zip` (`.zip`)** | Limited | Good | Fast | Cross-platform bundles, AWS Lambda / CI artifacts |
