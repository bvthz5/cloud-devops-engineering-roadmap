<div align="center">

# 09. Linux Package Management — Interview Questions & Answers

**Linux Interview Preparation System • Basic to Advanced • Ubuntu/Debian & RHEL**

[🏠 Master Index](./README.md) | [⬅️ Prev: 08. Disk & Storage Management](./08_Disk_and_Storage_Management.md) | [➡️ Next: 10. Services & System Management](./10_Services_and_System_Management.md)

</div>

---

<div align="justify">

## 📊 Topic Classification Overview

| Category | Core Concepts & Tools Covered |
|:---|:---|
| **Package Formats & Ecosystems** | Package management concepts, `.deb` (Debian/Ubuntu), `.rpm` (RHEL/Rocky/AlmaLinux/Fedora) |
| **High-Level Package Managers** | `apt` (`update`, `upgrade`, `full-upgrade`, `search`, `show`, `remove`, `purge`, `autoremove`), `dnf` (`check-update`, `history`), legacy `yum` |
| **Low-Level Package Tools** | `dpkg` (`-i`, `-l`, `-L`, `-S`, `-c`, `-I`), `rpm` (`-ivh`, `-qa`, `-ql`, `-qf`, `-qip`) |
| **Repositories & Dependencies** | `/etc/apt/sources.list`, `/etc/apt/sources.list.d/`, `/etc/yum.repos.d/*.repo`, dependency resolution, broken packages, version locking |
| **Integrity & Security** | GPG cryptographic signature checks, `rpm -V`, `dpkg -V`, package lock files |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

**Q1. What is package management in Linux?**  
Package management is the standardized method of installing, upgrading, configuring, verifying, and removing software archives—along with their shared libraries—from trusted repositories while tracking every owned file in a central local database.

**Q2. What is the use of `sudo apt update` and why is it used?**  
The [`apt`](https://man7.org/linux/man-pages/man8/apt.8.html) command `sudo apt update` refreshes the local package index (`/var/lib/apt/lists/`) from configured software repositories so the system knows the latest available versions and dependencies—it **never** installs or upgrades any actual software.

**Q3. What is the difference between `.deb` and `.rpm` package formats?**  
A **`.deb`** archive is the native package format for Debian, Ubuntu, and Mint managed via [`dpkg`](https://man7.org/linux/man-pages/man1/dpkg.1.html)/`apt`, whereas an **`.rpm`** (Red Hat Package Manager) archive is used by RHEL, Rocky Linux, AlmaLinux, and Fedora via [`rpm`](https://man7.org/linux/man-pages/man8/rpm.8.html)/`dnf`.

**Q4. Why did DNF replace YUM on modern RHEL systems?**  
[**DNF**](https://dnf.readthedocs.io/) (Dandified YUM), default since RHEL 8, replaces legacy YUM with a faster C-based dependency solver (`libsolv`), lower memory usage, cleaner transaction history, and strict API stability; `/usr/bin/yum` now exists as a compatibility symlink to `dnf`.

**Q5. What is a package dependency in Linux?**  
A package dependency is an external shared library, runtime, or utility required by a program to install or run properly, which high-level managers (`apt`, `dnf`) resolve and fetch automatically.

**Q6. Do `dpkg` and `rpm` automatically resolve remote dependencies?**  
No—low-level tools (`dpkg` on Debian/Ubuntu and `rpm` on RHEL) operate strictly on local package files and the local package database; if required dependencies are missing, installation fails immediately without fetching them from repositories.

**Q7. Where are software repositories configured on Ubuntu/Debian versus RHEL?**  
Debian/Ubuntu stores repository definitions in `/etc/apt/sources.list` and drop-in files inside `/etc/apt/sources.list.d/`, while RHEL/Rocky/AlmaLinux uses `.repo` files inside `/etc/yum.repos.d/`.

**Q8. Why is GPG signature verification essential in Linux package management?**  
GPG (GNU Privacy Guard) verification validates cryptographic signatures on repository metadata and package archives against trusted public keys, guaranteeing package authenticity and preventing tampered or malicious software installation.

---

## 🟢 Part 2: Basic Interview Questions

### Q9. What is the difference between `sudo apt update`, `sudo apt upgrade`, and `sudo apt full-upgrade`?

**Answer:** `sudo apt update` only refreshes the local list of available package metadata from repositories without modifying installed programs. `sudo apt upgrade` safely installs newer versions of currently installed packages without removing anything, whereas `sudo apt full-upgrade` also removes obsolete packages if necessary to resolve complex dependency changes.

- **Detailed Explanation:** Always run [`apt-get` / `apt`](https://man7.org/linux/man-pages/man8/apt-get.8.html) `update` first so `upgrade` does not attempt to fetch outdated package filenames. On RHEL/Rocky Linux, `dnf upgrade` automatically refreshes stale metadata cache and handles dependency replacements seamlessly.
- **Interviewer Expectation:** Clear distinction between refreshing index metadata (`update`) and modifying installed binaries (`upgrade` vs `full-upgrade`).
- **Common Mistake:** Assuming `sudo apt update` updates the installed software on an Ubuntu server.

```bash
# Ubuntu/Debian: Refresh package index, then apply safe upgrades
sudo apt update && sudo apt upgrade -y
# RHEL/Rocky: Check and upgrade all installed packages
sudo dnf upgrade -y
```

### Q10. How do high-level package managers (`apt`, `dnf`) differ from low-level tools (`dpkg`, `rpm`)?

**Answer:** Low-level tools like [`dpkg`](https://man7.org/linux/man-pages/man1/dpkg.1.html) and [`rpm`](https://man7.org/linux/man-pages/man8/rpm.8.html) unpack archives, execute pre/post-install scripts, and maintain the local database of installed files, but know nothing about repositories. High-level managers (`apt` and `dnf`) sit on top of them to search repositories, calculate dependency trees, and invoke `dpkg` or `rpm` in the right order.

- **Detailed Explanation:** Ubuntu/Debian pairs `apt` (high-level) with `dpkg` (low-level), while RHEL/Rocky pairs `dnf`/`yum` (high-level) with `rpm` (low-level). Both layers share the exact same underlying package state database.
- **Interviewer Expectation:** Understanding the two-tier architecture of Linux package management across both major families.
- **Common Mistake:** Thinking `apt` and `dpkg` maintain separate lists of installed software.

```bash
# High-level install (resolves dependencies from repos)
sudo apt install tmux        # Ubuntu/Debian
sudo dnf install tmux        # RHEL/Rocky
```

### Q11. What is the difference between `apt remove`, `apt purge`, and `apt autoremove`?

**Answer:** `apt remove <pkg>` uninstalls the package binaries while preserving modified system configuration files under `/etc/`. `apt purge <pkg>` deletes both the binaries and all associated global configuration files, while `apt autoremove` cleans up orphaned dependency packages that are no longer required by any installed software.

- **Detailed Explanation:** On Debian/Ubuntu, removing without purging leaves the package in an `rc` (removed, config-files remaining) state in `dpkg -l`. On RHEL, `dnf remove` removes the package and automatically cleans up unused dependencies, saving modified config files as `.rpmsave` backups.
- **Interviewer Expectation:** Knowing how configuration files and orphaned dependencies behave during uninstallation.
- **Common Mistake:** Expecting `apt purge` to delete user-specific dotfiles inside `/home/<user>/`—package managers never touch home directories.

```bash
sudo apt remove htop              # Keep /etc configuration files
sudo apt purge htop               # Remove binaries + /etc configs
sudo apt autoremove --purge -y    # Clean up unused dependency packages
```

### Q12. How do you search for, inspect metadata of, and install a package on Ubuntu and RHEL?

**Answer:** Before installing unknown software, administrators search repository descriptions using `apt search` or `dnf search`, inspect version and dependency details with `apt show` or `dnf info`, and install via `apt install` or `dnf install`.

- **Detailed Explanation:** [`apt-cache`](https://man7.org/linux/man-pages/man8/apt-cache.8.html) / `apt show` queries cached metadata locally (fast, no root needed), whereas `dnf info` refreshes expired repo caches automatically if needed.
- **Interviewer Expectation:** Familiarity with day-to-day discovery and inspection commands across both distributions.
- **Common Mistake:** Running `apt search` with `sudo` unnecessarily when read-only queries do not require root privileges.

```bash
# Ubuntu/Debian: Search and inspect metadata
apt search logrotate && apt show logrotate
# RHEL/Rocky: Search and inspect metadata
dnf search logrotate && dnf info logrotate
```

### Q13. What is the relationship between YUM and DNF on RHEL/Rocky/AlmaLinux?

**Answer:** **YUM** (Yellowdog Updater, Modified) was the Python-based package manager in RHEL 6/7, whereas **DNF** replaced it in RHEL 8/9+ to eliminate slow dependency calculations and high RAM usage. On modern RHEL systems, running `yum` simply invokes `dnf` via a symbolic link (`/usr/bin/yum -> dnf-3`).

- **Detailed Explanation:** DNF uses `libsolv` for deterministic dependency resolution and C libraries (`librepo`, `hawkey`) for performance. CLI flags remain backward-compatible so existing scripts calling `yum install -y` continue to work.
- **Interviewer Expectation:** Awareness of RHEL's evolution from RHEL 7 (`yum`) to RHEL 8/9 (`dnf`) and symlink compatibility.
- **Common Mistake:** Treating `yum` and `dnf` as two separate competing tools on RHEL 9.

```bash
ls -l /usr/bin/yum
# lrwxrwxrwx. 1 root root 5 ... /usr/bin/yum -> dnf-3
```

### Q14. How do you list all currently installed packages on Debian/Ubuntu and RHEL?

**Answer:** On Debian/Ubuntu, use `dpkg -l` (or `apt list --installed`) to list all installed `.deb` packages along with their status flags and versions. On RHEL/Rocky Linux, use `rpm -qa` (query all) or `dnf list installed`.

- **Detailed Explanation:** In `dpkg -l`, the two-letter prefix `ii` indicates the package is marked for installation (`i`) and currently installed cleanly (`i`). `rpm -qa` queries `/var/lib/rpm` directly without accessing external repositories, making it instantaneous.
- **Interviewer Expectation:** Knowing fast, offline-capable query commands on both distros.
- **Common Mistake:** Confusing `apt list` (lists every available repo package) with `apt list --installed`.

```bash
dpkg -l | grep -i vim        # Ubuntu/Debian (offline local DB query)
rpm -qa | grep -i vim        # RHEL/Rocky (offline local DB query)
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q15. How do you identify which installed package owns a specific file on the filesystem?

**Answer:** When auditing an unfamiliar binary or config file, use `dpkg -S /path/to/file` on Debian/Ubuntu or `rpm -qf /path/to/file` on RHEL/Rocky Linux to query the local package database for the owning package.

- **Detailed Explanation:** Note that symlinked directories on modern merged-`/usr` distributions (`/bin -> /usr/bin`) may require passing the canonical path (`realpath /bin/ls`). If a file is not yet installed, use `apt-file search` (Ubuntu) or `dnf provides` (RHEL) to find which repository package supplies it.
- **Interviewer Expectation:** Distinguishing between querying installed file ownership (`dpkg -S` / `rpm -qf`) and uninstalled providers (`dnf provides`).
- **Common Mistake:** Passing a bare command name like `ls` to `rpm -qf` instead of the full path `/usr/bin/ls`.

```bash
dpkg -S /etc/crontab         # Ubuntu/Debian: find package owning /etc/crontab
rpm -qf /etc/crontab         # RHEL/Rocky: find package owning /etc/crontab
dnf provides */semanage      # RHEL/Rocky: find repo package providing binary
```

### Q16. How do you list every file installed by a specific package?

**Answer:** To inspect all binaries, libraries, unit files, and configurations placed on disk by an installed package, run `dpkg -L <package>` on Ubuntu/Debian or `rpm -ql <package>` on RHEL/Rocky Linux.

- **Detailed Explanation:** This is invaluable right after installing a package when you need to locate its sample configuration file in `/etc/` or its `systemd` unit file. On RHEL, `rpm -qc <package>` filters the output strictly to configuration files.
- **Interviewer Expectation:** Practical usage of `-L` (`dpkg`) and `-ql` / `-qc` (`rpm`) to explore installed package layouts.
- **Common Mistake:** Using `find / -name <pkg>` across the entire disk instead of querying the package database instantaneously.

```bash
dpkg -L cron                 # Ubuntu/Debian: list all files owned by cron
rpm -ql cronie               # RHEL/Rocky: list all files owned by cronie
rpm -qc cronie               # RHEL/Rocky: list only configuration files
```

### Q17. How are software repositories configured in `/etc/apt/` versus `/etc/yum.repos.d/`?

**Answer:** Ubuntu/Debian defines repositories in `/etc/apt/sources.list` and modular files inside `/etc/apt/sources.list.d/` (classic one-line `deb` format or modern DEB822 `.sources` stanzas). RHEL/Rocky stores INI-style `.repo` files in `/etc/yum.repos.d/` containing `[repo-id]`, `name`, `baseurl`/`mirrorlist`, `enabled`, and `gpgcheck` directives.

- **Detailed Explanation:** Drop-in directories (`sources.list.d/` and `yum.repos.d/`) allow third-party vendors to add or remove repositories cleanly without risking syntax corruption in main system config files.
- **Interviewer Expectation:** Knowledge of exact file paths and key configuration directives (`enabled=1`, `gpgcheck=1`, suites/components like `main universe`).
- **Common Mistake:** Editing `/etc/apt/sources.list` on Ubuntu and forgetting to run `sudo apt update` afterward to load the new index.

```bash
# View configured repositories
apt-cache policy             # Ubuntu/Debian: list active repos and priorities
dnf repolist --all           # RHEL/Rocky: list enabled and disabled repos
```

### Q18. How should you install a locally downloaded `.deb` or `.rpm` file so dependencies are resolved automatically?

**Answer:** Instead of invoking `dpkg -i` or `rpm -ivh` directly—which fail when dependencies are missing—pass the local file path (prefixed with `./`) to the high-level manager: `sudo apt install ./package.deb` or `sudo dnf install ./package.rpm`.

- **Detailed Explanation:** `apt` and `dnf` inspect the local archive's metadata, resolve and fetch any missing dependencies from configured repositories, and install everything cleanly in a single transaction.
- **Interviewer Expectation:** Knowing the `./` path prefix requirement in `apt install ./file.deb` so `apt` treats the argument as a local file rather than a repository package name.
- **Common Mistake:** Running `apt install package.deb` without `./`, causing `apt` to report `Unable to locate package package.deb`.

```bash
sudo apt install ./custom-agent_1.2_amd64.deb    # Ubuntu/Debian
sudo dnf install ./custom-agent-1.2.x86_64.rpm   # RHEL/Rocky
```

### Q19. How do you check for pending software updates without installing them?

**Answer:** On Ubuntu/Debian, refresh the index with `sudo apt update` and run `apt list --upgradable` (or `apt -s upgrade` for a dry-run simulation). On RHEL/Rocky Linux, run `dnf check-update`, which lists available updates and returns exit code `100` if updates exist.

- **Detailed Explanation:** Exit code `100` from `dnf check-update` (vs `0` for no updates and `1` for error) is specifically designed for automated auditing scripts. RHEL also supports `dnf updateinfo list security` to view security advisories (`RHSA`) specifically.
- **Interviewer Expectation:** Awareness of dry-run/check flags and `dnf check-update`'s special `100` exit status.
- **Common Mistake:** Running `apt list --upgradable` on a stale cache without running `sudo apt update` first.

```bash
sudo apt update && apt list --upgradable         # Ubuntu/Debian
dnf check-update                                 # RHEL/Rocky (exit 100 = updates available)
```

### Q20. How does `dnf history` help administrators audit and roll back package changes?

**Answer:** `dnf history` records every install, upgrade, and removal transaction in an SQLite database (`/var/lib/dnf/history.sqlite`) with a sequential ID, timestamp, user, and altered package count. Administrators can inspect any transaction via `dnf history info <ID>` and reverse it using `dnf history undo <ID>`.

- **Detailed Explanation:** Note that `dnf history undo` requires the older package versions to still be available in enabled repositories. On Debian/Ubuntu, `apt` logs history in `/var/log/apt/history.log` and `/var/log/dpkg.log`, though rollbacks must be done manually by specifying exact versions (`apt install pkg=version`).
- **Interviewer Expectation:** Knowing both RHEL's built-in transactional undo (`dnf history`) and Debian's text-based audit trail (`/var/log/apt/history.log`).
- **Common Mistake:** Assuming `dnf history undo` works offline if older RPM versions were removed from upstream mirrors.

```bash
sudo dnf history                     # List all past DNF transactions
sudo dnf history info 14             # Inspect packages changed in ID 14
sudo dnf history undo 14             # Roll back transaction 14
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q21. How do you verify the integrity of installed package files to detect corruption or tampering?

**Answer:** Use [`rpm -V <package>`](https://man7.org/linux/man-pages/man8/rpm.8.html) (`rpm -Va` for all packages) on RHEL or [`dpkg -V <package>`](https://man7.org/linux/man-pages/man1/dpkg.1.html) on Ubuntu/Debian to compare on-disk files against cryptographic checksums and metadata stored in the local package database.

- **Detailed Explanation:** If all files match factory state, nothing is printed; discrepancies output an 8-character status string where `S` = file size changed, `5` = MD5/SHA256 digest mismatch, `M` = mode/permissions changed, `U`/`G` = owner/group changed, and `c` denotes a configuration file (where edits are expected).
- **Interviewer Expectation:** Ability to interpret verification flags (`5`, `S`, `M`, `c`) during security or corruption audits.
- **Common Mistake:** Panicking when an `/etc/` file shows `S.5....T. c`, which simply means an administrator legitimately edited a config file.

```bash
rpm -V sudo                  # RHEL/Rocky: silent output = unmodified
dpkg -V sudo                 # Ubuntu/Debian: verify checksums of sudo package
```

### Q22. How does GPG signature verification work in APT and DNF repositories?

**Answer:** Repository maintainers sign repository metadata (`InRelease` in APT, `repomd.xml` in DNF) and individual `.rpm` packages with a private GPG key. Linux clients verify those signatures using trusted public keys stored in `/etc/apt/trusted.gpg.d/` (or `/usr/share/keyrings/` via `signed-by=`) on Ubuntu and `/etc/pki/rpm-gpg/` on RHEL.

- **Detailed Explanation:** On modern Ubuntu/Debian, `apt-key` is deprecated because trusting a key globally allowed any third-party repo key to sign core OS packages; scoping each repo with `[signed-by=/etc/apt/keyrings/vendor.gpg]` isolates trust per repository. On RHEL, `gpgcheck=1` in `.repo` files enforces RPM signature checks.
- **Interviewer Expectation:** Understanding why `apt-key` was deprecated in favor of per-repository `signed-by` keyrings and why `gpgcheck=0` is a security risk.
- **Common Mistake:** Disabling `gpgcheck=0` or passing `--allow-insecure-repositories` in production instead of importing the vendor's public GPG key properly.

```bash
rpm -q gpg-pubkey --qf '%{NAME}-%{VERSION}-%{RELEASE}\t%{SUMMARY}\n'  # List RHEL GPG keys
ls -l /etc/apt/keyrings/ /usr/share/keyrings/                         # Inspect APT keyrings
```

### Q23. How do you lock or pin a critical package version to prevent unintended upgrades?

**Answer:** On Ubuntu/Debian, use [`apt-mark hold <package>`](https://man7.org/linux/man-pages/man8/apt-mark.8.html) to block automatic or manual upgrades until `apt-mark unhold` is run. On RHEL/Rocky Linux, install `python3-dnf-plugin-versionlock` and run `dnf versionlock add <package>`.

- **Detailed Explanation:** Holding packages is common for database engines or kernel-dependent drivers requiring validated maintenance windows. Always review held packages (`apt-mark showhold` / `dnf versionlock list`) regularly so critical security patches are not missed indefinitely.
- **Interviewer Expectation:** Knowing native commands (`apt-mark hold` and `dnf versionlock`) rather than hacky workarounds.
- **Common Mistake:** Forgetting a package is held and wondering why `apt upgrade` skips it months later.

```bash
# Ubuntu/Debian: Hold, list, and unhold a package
sudo apt-mark hold postgresql && apt-mark showhold
# RHEL/Rocky: Lock a package version
sudo dnf versionlock add postgresql-server && dnf versionlock list
```

### Q24. What happens internally during a `.deb` or `.rpm` package installation?

**Answer:** Installing a package executes a multi-stage transaction: verifying archive checksums/signatures, running **pre-install** maintainer scripts (`preinst` / `%pre`) such as creating system users, unpacking files to temporary paths and atomically renaming them into place, running **post-install** scripts (`postinst` / `%post`) like `systemctl daemon-reload`, and updating `/var/lib/dpkg/status` or `/var/lib/rpm`.

- **Detailed Explanation:** Similarly, package removal triggers `prerm`/`%preun` (e.g., stopping a service) and `postrm`/`%postun` scripts. Because scripts run as `root`, installing untrusted `.deb`/`.rpm` files grants arbitrary root code execution immediately upon installation.
- **Interviewer Expectation:** Awareness of maintainer scripts/scriptlets and the security implications of installing untrusted packages as root.
- **Common Mistake:** Thinking package installation merely extracts files like `tar -xf` without executing root scripts.

```bash
ls /var/lib/dpkg/info/cron.*     # Ubuntu/Debian: view maintainer scripts (postinst, prerm)
rpm -q --scripts cronie          # RHEL/Rocky: display embedded RPM scriptlets
```

### Q25. How can you inspect the contents and metadata of an uninstalled `.deb` or `.rpm` archive safely?

**Answer:** Before installing a third-party package file, inspect its metadata and dependency list using `dpkg-deb -I file.deb` (Ubuntu) or `rpm -qip file.rpm` (RHEL), and list all contained file paths using `dpkg-deb -c file.deb` or `rpm -qlp file.rpm`.

- **Detailed Explanation:** In `rpm`, adding `-p` tells `rpm` to query an external `.rpm` **p**ackage file rather than the installed database. None of these read-only inspection flags require `sudo` or execute maintainer scripts.
- **Interviewer Expectation:** Safe pre-installation auditing habits without running root commands.
- **Common Mistake:** Omitting `-p` in `rpm -ql file.rpm`, causing `rpm` to claim `package file.rpm is not installed`.

```bash
dpkg-deb -I ./app.deb && dpkg-deb -c ./app.deb    # Ubuntu/Debian: inspect uninstalled .deb
rpm -qip ./app.rpm && rpm -qlp ./app.rpm          # RHEL/Rocky: inspect uninstalled .rpm
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q26. Scenario: Running `sudo apt install` fails with `Could not get lock /var/lib/dpkg/lock-frontend`. How do you resolve this safely?

**Answer:** Never delete lock files blindly! First check if another package process (such as `unattended-upgrades`, `apt`, or `dpkg`) is actively holding the lock using `ps` or `fuser`. Wait for legitimate updates to finish; only if no package process is running (meaning a prior run crashed), reconfigure `dpkg` safely.

- **Detailed Explanation:** Deleting `/var/lib/dpkg/lock-frontend` while `unattended-upgrades` is writing to `/var/lib/dpkg/status` corrupts the package database. Once you verify via `fuser` that the lock has no active PID, run `sudo dpkg --configure -a` to finish any interrupted unpacking cleanly.
- **Interviewer Expectation:** Safety-first troubleshooting—checking active processes before touching lock files, followed by `dpkg --configure -a`.
- **Common Mistake:** Immediately running `sudo rm /var/lib/dpkg/lock*` while background updates are mid-transaction.

```bash
sudo fuser -v /var/lib/dpkg/lock-frontend    # Check which PID holds the lock
ps aux | grep -E 'apt|dpkg'                  # Verify if unattended-upgrades is running
sudo dpkg --configure -a                     # Recover interrupted dpkg state once idle
```

### Q27. Scenario: A junior engineer ran `sudo dpkg -i custom.deb`, which failed halfway and left APT reporting `Unmet dependencies`. How do you fix the system?

**Answer:** Run `sudo apt --fix-broken install` (or `sudo apt -f install`). APT inspects `/var/lib/dpkg/status`, identifies the half-installed package's missing dependencies, fetches and installs them from configured repositories (or cleanly removes the broken package if dependencies are unresolvable), and completes configuration.

- **Detailed Explanation:** While a package is in an unconfigured/broken dependency state, APT refuses normal `apt install <other-pkg>` operations to protect system consistency. Going forward, advise using `sudo apt install ./custom.deb` to avoid the issue altogether.
- **Interviewer Expectation:** Direct knowledge of `apt --fix-broken install` (`apt -f install`) and why `dpkg -i` caused the broken state.
- **Common Mistake:** Trying to manually download and `dpkg -i` a chain of 15 transitive `.deb` dependencies one by one.

```bash
sudo apt update
sudo apt --fix-broken install -y             # Resolve missing dependencies or roll back
```

### Q28. Scenario: After a storage hiccup, `/etc/sudoers` or `/usr/bin/passwd` behaves strangely and you suspect file corruption. How do you verify and restore it via the package manager?

**Answer:** First identify the owning package (`dpkg -S` or `rpm -qf`), then run `dpkg -V` or `rpm -V` on that package to check cryptographic digests and permission modes. If a binary is corrupted, reinstall the package in place using `sudo apt install --reinstall <pkg>` or `sudo dnf reinstall <pkg>`.

- **Detailed Explanation:** Reinstalling overwrites damaged binaries in `/usr/` with clean copies verified by repository GPG signatures while leaving valid local config customizations intact unless explicitly forced.
- **Interviewer Expectation:** Combining file-to-package lookup, integrity verification (`-V`), and non-destructive `--reinstall`.
- **Common Mistake:** Running `remove` before `install` on core system packages like `sudo` or `systemd`, which can lock out administrative access or break the OS.

```bash
rpm -qf /usr/bin/passwd && rpm -V passwd     # RHEL: identify owner & verify checksums
sudo dnf reinstall passwd -y                 # RHEL: restore clean binary in place
sudo apt install --reinstall passwd -y       # Ubuntu: restore clean binary in place
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q29. Why should you always run `sudo apt update` right before `sudo apt install <package>`?

**Answer:** Linux repositories publish security rebuilds frequently and remove superseded `.deb` filenames from mirrors. Without `sudo apt update`, your local `/var/lib/apt/lists/` index points to stale version numbers that no longer exist upstream, causing missing-archive fetch failures or installing outdated, vulnerable versions.

- **Detailed Explanation:** On RHEL/Rocky Linux, `dnf install` automatically checks repository metadata age (`metadata_expire`) and refreshes stale indexes transparently, whereas `apt` keeps metadata refresh explicit for speed and predictability.
- **Interviewer Expectation:** Explaining stale package filename indexes rather than memorizing `apt update` as a ritual.
- **Common Mistake:** Running `apt update` once at server provisioning and assuming the local cache stays current automatically.

```bash
sudo apt update && sudo apt install tmux -y
```

### Q30. Where are local package databases and downloaded archive caches stored on Ubuntu and RHEL?

**Answer:** Package state databases live under `/var/lib/dpkg/` (notably `/var/lib/dpkg/status`) on Debian/Ubuntu and `/var/lib/rpm/` (`rpmdb.sqlite`) on RHEL/Rocky. Downloaded package archive caches are stored in `/var/cache/apt/archives/` and `/var/cache/dnf/`, respectively.

- **Detailed Explanation:** If `/var` runs low on disk space, administrators can safely clear cached archives using `sudo apt clean` or `sudo dnf clean packages` without affecting any installed software—never delete `/var/lib/dpkg` or `/var/lib/rpm`!
- **Interviewer Expectation:** Clear separation between `/var/lib/` (critical state database—never delete) and `/var/cache/` (disposable download cache).
- **Common Mistake:** Deleting files under `/var/lib/dpkg` or `/var/lib/rpm` to free disk space, which destroys the OS's record of all installed software.

```bash
sudo apt clean                   # Ubuntu/Debian: clear /var/cache/apt/archives/*.deb
sudo dnf clean all               # RHEL/Rocky: clear cached metadata & RPMs in /var/cache/dnf
```

### Q31. Does `dnf remove` delete modified configuration files like `apt purge`?

**Answer:** No—RHEL's `rpm`/`dnf` does not have a `purge` subcommand. When removing a package whose `/etc/` configuration file was modified from its factory checksum, `dnf remove` renames and preserves the modified file with an `.rpmsave` suffix while deleting unmodified config files automatically.

- **Detailed Explanation:** Conversely, during an upgrade where a new package version ships an updated default config but your local `/etc/` file was modified, RPM leaves your active config untouched and writes the new vendor default alongside it as `.rpmnew` (similar to `dpkg`'s `.dpkg-dist` prompt).
- **Interviewer Expectation:** Understanding `.rpmsave` vs `.rpmnew` on RHEL alongside `apt remove` vs `apt purge` on Debian/Ubuntu.
- **Common Mistake:** Looking for a `dnf purge` command on Rocky Linux or RHEL.

```bash
# Find leftover config backups after upgrades or removals on RHEL/Ubuntu
sudo find /etc -name "*.rpmsave" -o -name "*.rpmnew" -o -name "*.dpkg-*"
```

### Q32. Can you install an `.rpm` package on Ubuntu or a `.deb` package on RHEL?

**Answer:** Not natively, because `.deb` and `.rpm` use incompatible archive structures, maintainer script hooks, and shared library naming conventions (`libc6` vs `glibc`). While converter tools like `alien` exist, converting packages in production is strongly discouraged because dependency names and paths rarely match cleanly.

- **Detailed Explanation:** Instead of cross-converting packages, always check official distribution repositories, vendor repositories built for your target distro family, or compile/install standalone vendor tarballs under `/opt/`.
- **Interviewer Expectation:** Knowing why cross-distro package conversion fails in real-world production (library versions, init paths, maintainer scripts).
- **Common Mistake:** Recommending `alien` for production servers instead of using native distro repositories.

```bash
# Always verify OS family before choosing package tooling
grep -E '^(ID|ID_LIKE|VERSION_ID)=' /etc/os-release
```

---

[🏠 Master Index](./README.md) | [⬅️ Prev: 08. Disk & Storage Management](./08_Disk_and_Storage_Management.md) | [➡️ Next: 10. Services & System Management](./10_Services_and_System_Management.md)

</div>
