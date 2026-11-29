<div align="center">

# 17. Important Linux Commands Reference

**Linux Interview Preparation System • Classified Syntax, Options & Use Cases**

[🏠 Master Index](./README.md) | [⬅️ Prev: 16. Scenario-Based Questions](./16_Scenario_Based_Interview_Questions.md) | [➡️ Next: 18. Quick Revision & Common Mistakes](./18_Quick_Revision_and_Common_Mistakes.md)

</div>

---

<div align="justify">

## 📋 Command Classification Overview

In Linux technical interviews, interviewers frequently ask both **what a command does** and **which flags solve a specific administration problem**. This reference classifies over **95 essential native Linux commands** into 11 functional groups for rapid lookup.

| # | Functional Category | Core Commands Included |
|:---:|:---|:---|
| **1** | **Navigation & Directory Operations** | `pwd`, `cd`, `ls`, `mkdir`, `rmdir`, `tree` |
| **2** | **File Operations, Links & Metadata** | `touch`, `cp`, `mv`, `rm`, `ln`, `file`, `stat` |
| **3** | **File Viewing & Paging** | `cat`, `tac`, `less`, `more`, `head`, `tail` |
| **4** | **Search & Text Processing** | `grep`, `find`, `locate`, `sort`, `uniq`, `cut`, `awk`, `sed`, `wc`, `diff`, `cmp`, `tr` |
| **5** | **Permissions, Ownership & ACLs** | `chmod`, `chown`, `chgrp`, `umask`, `getfacl`, `setfacl`, `lsattr`, `chattr` |
| **6** | **Users, Groups & Privilege Elevation** | `useradd`, `usermod`, `userdel`, `passwd`, `chage`, `groupadd`, `id`, `whoami`, `su`, `sudo`, `visudo` |
| **7** | **Process & Job Management** | `ps`, `top`, `htop`, `pstree`, `kill`, `killall`, `pkill`, `nice`, `renice`, `jobs`, `fg`, `bg`, `nohup` |
| **8** | **Memory, CPU & System Information** | `free`, `vmstat`, `uptime`, `uname`, `hostname`, `hostnamectl`, `lscpu`, `date`, `cal` |
| **9** | **Disk, Filesystem & LVM Management** | `df`, `du`, `lsblk`, `blkid`, `mount`, `umount`, `fsck`, `xfs_repair`, `mkswap`, `swapon`, `pvs`, `vgs`, `lvs` |
| **10** | **Archiving, Compression & Packages** | `tar`, `gzip`, `gunzip`, `zip`, `unzip`, `apt`, `dpkg`, `dnf`, `yum`, `rpm` |
| **11** | **Services, Logs, Cron & Kernel Modules** | `systemctl`, `service`, `journalctl`, `dmesg`, `crontab`, `at`, `lsmod`, `modprobe`, `insmod`, `rmmod`, `sysctl` |

---

## 1. Navigation & Directory Operations

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`pwd`](https://man7.org/linux/man-pages/man1/pwd.1.html)** | `pwd [-L \| -P]` | Prints the absolute path of the current working directory (`-P` resolves symlinks to physical path). |
| **[`cd`](https://man7.org/linux/man-pages/man1/cd.1p.html)** | `cd [dir]`, `cd -`, `cd ~` | Shell builtin that changes working directory (`cd -` toggles to previous directory; `cd ~` goes home). |
| **[`ls`](https://man7.org/linux/man-pages/man1/ls.1.html)** | `ls -lahtr`, `ls -i`, `ls -Z` | Lists files: `-l` long format, `-a` hidden dotfiles, `-h` human sizes, `-i` inode numbers, `-Z` SELinux context. |
| **[`mkdir`](https://man7.org/linux/man-pages/man1/mkdir.1.html)** | `mkdir -p /app/logs/archive` | Creates directories (`-p` creates missing parent directories without error if they already exist). |
| **[`rmdir`](https://man7.org/linux/man-pages/man1/rmdir.1.html)** | `rmdir [empty_dir]` | Safely removes **only empty** directories, preventing accidental deletion of populated folders. |

---

## 2. File Operations, Links & Metadata

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`touch`](https://man7.org/linux/man-pages/man1/touch.1.html)** | `touch file.txt`, `touch -t` | Creates an empty 0-byte file if missing, or updates access (`atime`) and modification (`mtime`) timestamps. |
| **[`cp`](https://man7.org/linux/man-pages/man1/cp.1.html)** | `cp -a src/ dest/`, `cp -r` | Copies files/directories (`-a` archive mode preserves permissions, ownership, timestamps, and symlinks). |
| **[`mv`](https://man7.org/linux/man-pages/man1/mv.1.html)** | `mv -i old.conf new.conf` | Renames or moves files (`within the same filesystem`, renaming only updates directory entry without copying data; inode stays identical). |
| **[`rm`](https://man7.org/linux/man-pages/man1/rm.1.html)** | `rm -i file`, `rm -rf dir/` | Unlinks files (`-r` recursive, `-f` force without prompt, `-i` interactive confirmation). |
| **[`ln`](https://man7.org/linux/man-pages/man1/ln.1.html)** | `ln target hard`, `ln -s target soft` | Creates a hard link by default (shares same inode) or a symbolic/soft link with `-s` (points to path, new inode). |
| **[`file`](https://man7.org/linux/man-pages/man1/file.1.html)** | `file /bin/ls` | Inspects magic bytes inside file headers to identify true file type regardless of file extension. |
| **[`stat`](https://man7.org/linux/man-pages/man1/stat.1.html)** | `stat /etc/passwd` | Displays complete inode metadata: size, blocks, inode number, link count, permissions, UID/GID, and `atime`/`mtime`/`ctime`. |

---

## 3. File Viewing & Paging

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`cat`](https://man7.org/linux/man-pages/man1/cat.1.html)** | `cat -n file.txt` | Concatenates and prints short files to `stdout` (`-n` numbers lines). Avoid on multi-GB logs. |
| **[`tac`](https://man7.org/linux/man-pages/man1/tac.1.html)** | `tac /var/log/auth.log` | Prints a file line-by-line in **reverse order** (last line first), helpful for reading recent log entries first. |
| **[`less`](https://man7.org/linux/man-pages/man1/less.1.html)** | `less +F /var/log/syslog` | Memory-efficient pager supporting forward/backward scrolling and `/` search without loading the entire file into RAM. |
| **[`more`](https://man7.org/linux/man-pages/man1/more.1.html)** | `more file.txt` | Legacy screen-by-screen pager (primarily forward navigation; `less` is preferred in modern administration). |
| **[`head`](https://man7.org/linux/man-pages/man1/head.1.html)** | `head -n 20 file.csv` | Outputs the first `N` lines of a file (defaults to 10 lines). |
| **[`tail`](https://man7.org/linux/man-pages/man1/tail.1.html)** | `tail -n 50 -f app.log` | Outputs the last `N` lines (`-f` follows appended log lines in real time; `-F` handles log rotation). |

---

## 4. Search, Filtering & Text Processing

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`grep`](https://man7.org/linux/man-pages/man1/grep.1.html)** | `grep -rnEi "error\|fail" /var/log/` | Searches text patterns: `-i` case-insensitive, `-r` recursive, `-n` line number, `-v` invert match, `-E` extended regex. |
| **[`find`](https://man7.org/linux/man-pages/man1/find.1.html)** | `find /var -type f -size +100M -mtime -7` | Searches live filesystem in real time by name, type, size, permissions (`-perm`), owner (`-user`), or age (`-mtime`). |
| **[`locate`](https://man7.org/linux/man-pages/man1/locate.1.html)** | `locate nginx.conf` | Instant filename lookup using pre-indexed database (`plocate`/`mlocate`), refreshed via `sudo updatedb`. |
| **[`sort`](https://man7.org/linux/man-pages/man1/sort.1.html)** | `sort -nrk 2 data.txt` | Sorts lines (`-n` numeric, `-h` human-readable sizes like `2G`, `-r` reverse, `-k` column key, `-u` unique). |
| **[`uniq`](https://man7.org/linux/man-pages/man1/uniq.1.html)** | `sort access.log \| uniq -c` | Filters **adjacent** duplicate lines (almost always paired after `sort`; `-c` counts occurrences, `-d` prints only duplicates). |
| **[`cut`](https://man7.org/linux/man-pages/man1/cut.1.html)** | `cut -d: -f1,7 /etc/passwd` | Extracts fixed-delimiter columns (`-d` delimiter character, `-f` field numbers). |
| **[`awk`](https://man7.org/linux/man-pages/man1/gawk.1.html)** | `awk -F: '$3 >= 1000 {print $1}' /etc/passwd` | Field-aware pattern scanning and processing language (`-F` field separator, `$1..$n` columns, `$NF` last column). |
| **[`sed`](https://man7.org/linux/man-pages/man1/sed.1.html)** | `sed -i.bak 's/foo/bar/g' app.conf` | Non-interactive stream editor (`s/old/new/g` global substitution; `-i.bak` edits in-place while saving a backup). |
| **[`wc`](https://man7.org/linux/man-pages/man1/wc.1.html)** | `wc -l /etc/passwd` | Counts lines (`-l`), words (`-w`), bytes (`-c`), and characters (`-m`). |
| **[`diff`](https://man7.org/linux/man-pages/man1/diff.1.html)** | `diff -u old.cfg new.cfg` | Compares text files line-by-line (`-u` unified diff format used in configuration reviews and patches). |
| **[`cmp`](https://man7.org/linux/man-pages/man1/cmp.1.html)** | `cmp bin1 bin2` | Compares two files **byte-by-byte** and reports the exact byte and line of the first difference (ideal for binaries). |
| **[`xargs`](https://man7.org/linux/man-pages/man1/xargs.1.html)** | `find . -name "*.tmp" -print0 \| xargs -0 rm -f` | Converts `stdin` items into command arguments safely (`-0` with `-print0` handles filenames containing spaces). |

---

## 5. Shell Builtins, Help & Output Utilities

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`echo`](https://man7.org/linux/man-pages/man1/echo.1.html)** | `echo "$PATH"`, `echo -e` | Prints text/variables followed by a newline (`-n` omits trailing newline; `-e` interprets escapes like `\n`). |
| **[`printf`](https://man7.org/linux/man-pages/man1/printf.1.html)** | `printf "%-15s %d\n" "$user" "$uid"` | Portable, C-style formatted output (more predictable across shells than `echo -e` in production Bash scripts). |
| **[`history`](https://www.gnu.org/software/bash/manual/html_node/Bash-History-Builtins.html)** | `history`, `!105`, `Ctrl+R` | Displays previously executed shell commands stored in `~/.bash_history`. |
| **[`alias`](https://man7.org/linux/man-pages/man1/alias.1p.html)** | `alias ll='ls -lah'` | Creates command shortcuts in the current shell (persist in `~/.bashrc`; bypass temporarily with `\ls`). |
| **[`which`](https://man7.org/linux/man-pages/man1/which.1.html)** | `which python3` | Searches `$PATH` directories to show which executable binary runs for an external command. |
| **[`whereis`](https://man7.org/linux/man-pages/man1/whereis.1.html)** | `whereis ls` | Locates the binary, source files, and manual page sections for a command. |
| **[`type`](https://man7.org/linux/man-pages/man1/type.1p.html)** | `type -a cd ls` | Identifies whether a command name is a **shell builtin**, **alias**, **function**, or **external binary**. |
| **[`man`](https://man7.org/linux/man-pages/man1/man.1.html)** | `man 5 passwd`, `man -k cron` | Opens system manual pages (`1` user commands, `5` config file formats, `8` sysadmin commands; `-k` keyword search). |
| **[`help`](https://www.gnu.org/software/bash/manual/html_node/Bash-Builtins.html)** | `help cd`, `help ulimit` | Displays built-in documentation specifically for **Bash internal builtins** (which lack standalone binaries). |

---

## 6. Permissions, Ownership & Users

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`chmod`](https://man7.org/linux/man-pages/man1/chmod.1.html)** | `chmod 640 app.env`, `chmod u+x run.sh` | Modifies file/directory mode bits (`-R` recursive; supports special bits `4xxx` SUID, `2xxx` SGID, `1xxx` Sticky). |
| **[`chown`](https://man7.org/linux/man-pages/man1/chown.1.html)** | `chown -R appuser:appgrp /opt/app` | Changes both owner user and group simultaneously (`chown :grp file` changes group only). |
| **[`chgrp`](https://man7.org/linux/man-pages/man1/chgrp.1.html)** | `chgrp developers /srv/repo` | Changes group ownership of files or directories. |
| **[`umask`](https://man7.org/linux/man-pages/man1/umask.1p.html)** | `umask`, `umask 027` | Views or sets the permission subtraction mask applied to newly created files (base `666`) and directories (base `777`). |
| **[`setfacl`](https://man7.org/linux/man-pages/man1/setfacl.1.html)** | `setfacl -m u:alice:rx report.txt` | Grants fine-grained POSIX ACL permissions to specific extra users/groups (`getfacl` reads ACL entries). |
| **[`sudo`](https://man7.org/linux/man-pages/man8/sudo.8.html)** | `sudo systemctl restart cron`, `sudo -l` | Executes permitted commands as `root` (or target user `-u`) using the caller's own password and logs activity. |
| **[`su`](https://man7.org/linux/man-pages/man1/su.1.html)** | `su - username` | Switches user identity (`-` or `-l` starts a clean login shell loading target user's environment; requires target's password). |
| **[`useradd`](https://man7.org/linux/man-pages/man8/useradd.8.html)** | `useradd -m -s /bin/bash -G wheel dev1` | Creates a new user (`-m` creates home directory, `-s` login shell, `-G` supplementary groups). |
| **[`usermod`](https://man7.org/linux/man-pages/man8/usermod.8.html)** | `usermod -aG sudo dev1`, `usermod -L` | Modifies an existing account (`-aG` appends group safely without overwriting; `-L`/`-U` locks/unlocks account). |
| **[`chage`](https://man7.org/linux/man-pages/man1/chage.1.html)** | `chage -l dev1`, `chage -M 90 dev1` | Views (`-l`) or configures password aging, expiration dates (`-E`), and forced password reset (`chage -d 0`). |

---

## 7. Process, CPU, Memory & Storage Commands

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`ps`](https://man7.org/linux/man-pages/man1/ps.1.html)** | `ps aux`, `ps -ef`, `ps -eo pid,ppid,stat,cmd` | Captures a point-in-time snapshot of running processes, CPU/MEM%, PIDs, PPIDs, and process state codes. |
| **[`top`](https://man7.org/linux/man-pages/man1/top.1.html)** / **[`htop`](https://man7.org/linux/man-pages/man1/htop.1.html)** | `top -u appuser`, `htop` | Real-time interactive monitor for load average, CPU states (`us`, `sy`, `wa`, `id`), RAM/Swap, and top consumers. |
| **[`pstree`](https://man7.org/linux/man-pages/man1/pstree.1.html)** | `pstree -p` | Visualizes parent-child process hierarchy starting from `systemd` (PID 1) with PIDs (`-p`). |
| **[`kill`](https://man7.org/linux/man-pages/man1/kill.1.html)** / **[`killall`](https://man7.org/linux/man-pages/man1/killall.1.html)** | `kill -15 PID`, `kill -9 PID`, `killall nginx` | Sends signals to PIDs (`kill`) or process names (`killall`): `15` (`SIGTERM`) graceful vs `9` (`SIGKILL`) immediate force. |
| **[`nice`](https://man7.org/linux/man-pages/man1/nice.1.html)** / **[`renice`](https://man7.org/linux/man-pages/man1/renice.1.html)** | `nice -n 10 backup.sh`, `renice -n -5 -p PID` | Starts (`nice`) or adjusts (`renice`) CPU scheduling niceness from `-20` (highest priority, root only) to `+19` (lowest). |
| **[`nohup`](https://man7.org/linux/man-pages/man1/nohup.1.html)** | `nohup ./job.sh > job.log 2>&1 &` | Runs a background command immune to `SIGHUP` so it continues running after terminal logout. |
| **[`free`](https://man7.org/linux/man-pages/man1/free.1.html)** | `free -h` | Displays physical RAM and Swap usage (`available` column shows true memory available for new apps without swapping). |
| **[`vmstat`](https://man7.org/linux/man-pages/man8/vmstat.8.html)** | `vmstat 1 5` | Reports run queue (`r`), blocked tasks (`b`), swap-in/out (`si`/`so`), block I/O, context switches (`cs`), and CPU breakdown. |
| **[`uptime`](https://man7.org/linux/man-pages/man1/uptime.1.html)** | `uptime` | Shows system uptime, logged-in user count, and 1-, 5-, and 15-minute load averages. |
| **[`uname`](https://man7.org/linux/man-pages/man1/uname.1.html)** | `uname -a`, `uname -r` | Prints kernel release (`-r`), CPU architecture (`-m`), and OS metadata (`-a`). |
| **[`df`](https://man7.org/linux/man-pages/man1/df.1.html)** | `df -hT`, `df -i` | Reports mounted filesystem block usage (`-hT` shows size + filesystem type; `-i` shows **inode** exhaustion). |
| **[`du`](https://man7.org/linux/man-pages/man1/du.1.html)** | `du -sh /var/log/*` | Calculates actual disk space consumed by specific directories and files (`-s` summary, `-h` human-readable). |
| **[`lsblk`](https://man7.org/linux/man-pages/man8/lsblk.8.html)** / **[`blkid`](https://man7.org/linux/man-pages/man8/blkid.8.html)** | `lsblk -f`, `sudo blkid` | Displays block devices, partitions, LVM trees, filesystem types, mount points, and partition UUIDs for `/etc/fstab`. |

---

## 8. Archiving, Packages, Services & Kernel Commands

| Command | Syntax & Key Options | Interview Use Case & Behavior |
|:---|:---|:---|
| **[`tar`](https://man7.org/linux/man-pages/man1/tar.1.html)** | `tar -czvf bkp.tar.gz dir/`, `tar -xzvf bkp.tar.gz` | Bundles (`-c`), extracts (`-x`), or lists (`-t`) archives (`-z` gzip, `-j` bzip2, `-J` xz, `-C /dest` target dir). |
| **[`gzip`](https://man7.org/linux/man-pages/man1/gzip.1.html)** / **[`gunzip`](https://man7.org/linux/man-pages/man1/gzip.1.html)** | `gzip -k app.log`, `gunzip app.log.gz` | Compresses/decompresses single files (replaces original file by default unless `-k` keep flag is passed). |
| **[`zip`](https://linux.die.net/man/1/zip)** / **[`unzip`](https://linux.die.net/man/1/unzip)** | `zip -r site.zip html/`, `unzip -l site.zip` | Cross-platform archive + compression utility (`-r` recursive; `unzip -l` previews contents without extracting). |
| **`apt` / `dpkg`** | `sudo apt update && sudo apt upgrade`, `dpkg -l` | **Ubuntu/Debian:** `apt` handles repositories & dependencies; `dpkg` installs/queries local `.deb` files (`-i`, `-L`, `-S`). |
| **`dnf` / `rpm`** | `sudo dnf install pkg`, `rpm -qa`, `rpm -qf` | **RHEL/Rocky:** `dnf` resolves repos & dependencies; `rpm` queries/verifies local `.rpm` packages (`-qi`, `-ql`, `-V`). |
| **[`systemctl`](https://www.freedesktop.org/software/systemd/man/latest/systemctl.html)** | `systemctl status\|enable\|restart\|mask svc` | Primary `systemd` controller for managing service lifecycle, boot enablement, unit masking, and targets. |
| **[`journalctl`](https://www.freedesktop.org/software/systemd/man/latest/journalctl.html)** | `journalctl -u sshd -p err -b --since "1h ago"` | Queries structured `systemd-journald` logs by unit (`-u`), severity (`-p`), boot (`-b`), or live follow (`-f`). |
| **[`dmesg`](https://man7.org/linux/man-pages/man1/dmesg.1.html)** | `sudo dmesg -T \| grep -iE "oom\|error\|ext4"` | Prints kernel ring buffer messages with human-readable timestamps (`-T`) for hardware, I/O, and OOM diagnostics. |
| **[`crontab`](https://man7.org/linux/man-pages/man1/crontab.1.html)** | `crontab -e`, `crontab -l`, `crontab -u user -l` | Edits (`-e`) or lists (`-l`) recurring scheduled user jobs managed by the `cron`/`crond` daemon. |
| **[`modprobe`](https://man7.org/linux/man-pages/man8/modprobe.8.html)** / **[`lsmod`](https://man7.org/linux/man-pages/man8/lsmod.8.html)** | `lsmod`, `sudo modprobe ext4`, `sudo modprobe -r` | Lists loaded kernel modules (`lsmod`) or intelligently loads/unloads modules along with dependencies (`modprobe`). |

---

<div align="center">

[🏠 Back to Master Index](./README.md) | [⬅️ Prev: 16. Scenario-Based Questions](./16_Scenario_Based_Interview_Questions.md) | [➡️ Next: 18. Quick Revision & Common Mistakes](./18_Quick_Revision_and_Common_Mistakes.md)

</div>

</div>
