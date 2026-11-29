<div align="center">

# 14. Git Security, Signing and Best Practices — Interview Questions & Answers

**Git Interview Preparation System • Basic to Advanced • Core Concepts & CLI**

[🏠 Master Index](./README.md) | [⬅️ Prev: 13. Hooks, Submodules & Large Repos](./13_Hooks_Submodules_and_Large_Repositories.md) | [➡️ Next: 15. Git Internals & Plumbing](./15_Git_Internals_and_Plumbing.md)

</div>

---

<div align="justify">

## 📋 Topic Classification Overview

| Category | Subtopics & Core Concepts Covered | Questions |
|:---|:---|:---|
| **Identity & Spoofing** | Author vs Committer metadata, why `user.email` is not authentication, identity spoofing vectors | Q1, Q2, Q8, Q9, Q22 |
| **Cryptographic Signing** | GPG vs SSH signing (`gpg.format ssh`), `commit.gpgsign`, `-S` / `-s`, `verify-commit`, `allowedSignersFile`, rebase signature invalidation | Q3, Q12, Q13, Q17, Q18, Q25, Q26 |
| **Secret Leaks & History Purging** | Immediate credential rotation, why `git rm` / `git revert` fail, `git filter-repo` vs `filter-branch`, dangling/PR ref cleanup | Q4, Q5, Q6, Q14, Q15, Q21, Q24 |
| **Preventive Secret Controls** | `.gitignore` + `.env.example` pattern, client `pre-commit` vs server `pre-receive` secret scanning, team Git hygiene | Q10, Q16, Q27 |
| **Transport & Local Repo Security** | SSH keys vs HTTPS PATs & `credential.helper`, `safe.directory` (CVE-2022-24765), malicious `.git/` archive risks | Q7, Q11, Q19, Q20, Q23 |

---

## ⚡ Part 1: Quick Revision (Simple & Direct Q&As)

### Q1. Does `git config user.email` authenticate who created a commit?
**Answer:** **No.** In **[`git-config`](https://git-scm.com/docs/git-config)**, `user.name` and `user.email` are unverified plain-text metadata embedded in commit headers for attribution. Anyone with push permission can set any email address unless commits are cryptographically signed.

### Q2. What is the difference between Author and Committer in Git?
**Answer:** The **[Author](https://git-scm.com/docs/commit-formats)** is the person who originally wrote the change, whereas the **Committer** is the person who last applied or rewrote the commit object (for example, via `git rebase`, `git cherry-pick`, or `git am`).

### Q3. What does cryptographic commit signing (`git commit -S`) guarantee?
**Answer:** **[Commit signing](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt--Sltkeyidgt)** attaches a cryptographic GPG, SSH, or X.509 signature over the exact commit object contents—proving both **authenticity** (who signed it) and **integrity** (neither code tree, parent SHA, nor message was altered).

### Q4. What is the very first action you must take if a secret or API key is pushed to Git?
**Answer:** **Immediately revoke and rotate the compromised credential** in the issuing service before touching Git history. Once pushed, automated scrapers and clones may capture the secret within seconds, so rewriting Git history alone never makes a leaked key safe again.

### Q5. Why doesn't `git rm secret.env` followed by a new commit erase a leaked secret?
**Answer:** Deleting a file with **[`git rm`](https://git-scm.com/docs/git-rm)** only omits that file from the *new* commit's tree snapshot; the original `blob` containing the plaintext secret remains intact and readable via `git log -p` or `git checkout <old-sha>` in earlier commits.

### Q6. Which tool does Git officially recommend for purging sensitive data from commit history?
**Answer:** Git's **[`git-filter-branch` documentation](https://git-scm.com/docs/git-filter-branch#_warning)** officially deprecates `git filter-branch` due to severe performance and safety pitfalls and recommends **`git filter-repo`** (an external Python-based tool using `fast-export`/`fast-import` streams) to scrub files or strings across all refs cleanly.

### Q7. Why does Git throw `fatal: detected dubious ownership in repository`?
**Answer:** Introduced for **CVE-2022-24765**, Git verifies that the OS user running `git` owns the `.git` directory; otherwise, an attacker on a shared machine could plant a rogue `.git/config` in a parent folder to execute arbitrary commands as another user. Trusted exceptions are whitelisted via **[`safe.directory`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-safedirectory)**.

---

## 🟢 Part 2: Basic Interview Questions

### Q8. Explain the difference between Git's Author and Committer fields, and give examples where they differ.

**Answer:** Every **[Git commit object](https://git-scm.com/docs/git-commit-tree)** stores two separate identity-and-timestamp pairs: **Author** records who originally wrote the code and when, while **Committer** records who most recently created that specific commit SHA.

- **Detailed Explanation:** On a fresh `git commit`, Author and Committer are identical. They diverge whenever an existing commit is transplanted or modified—such as when Developer B cherry-picks Developer A's commit, rebases a branch, applies an emailed patch (`git am`), or amends a commit. `git log --format=fuller` displays both pairs side by side.
- **Interviewer Expectation:** Naming concrete Git operations (`rebase`, `cherry-pick`, `am`, `--amend`) where Committer updates while Author stays preserved.
- **Common Mistake:** Thinking `git log` shows Committer timestamps by default—standard `git log` displays the **Author** name and Author date unless `--format=fuller` is passed.

```bash
# Inspect both Author/AuthorDate and Commit/CommitDate fields
git log -1 --format=fuller
```

### Q9. Why can anyone spoof `user.email` in Git, and how do signed commits prevent identity impersonation?

**Answer:** Because Git is a **distributed** version control system designed for offline commits and emailed patches, **[`user.email`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-useremail)** is unchecked string metadata separate from SSH/HTTPS transport authentication. Cryptographic commit signing binds the commit payload to a private key only the real developer possesses.

- **Detailed Explanation:** Transport credentials (your SSH key or HTTPS token) prove who pushed bytes to the server, not who authored the commits inside that push—meaning an authenticated collaborator could run `git commit --author="Linus <torvalds@linux-foundation.org>"` and push it. Requiring valid GPG/SSH signatures via server hooks or branch protection guarantees commit authorship cannot be forged.
- **Interviewer Expectation:** Clearly separating **transport authentication** (push access) from **commit-level provenance** (cryptographic signature).
- **Common Mistake:** Assuming SSH key authentication during `git push` automatically verifies that `user.email` in pushed commits belongs to that user.

```bash
# Demonstrate how easily plain metadata can be overridden without signing
git commit --author="Another User <spoofed@example.com>" -m "feat: unsigned commit"
```

### Q10. How do `.gitignore` and the `.env.example` pattern work together to prevent secret leaks?

**Answer:** Adding secret-bearing files (like `.env`, `*.pem`, `*.key`) to **[`.gitignore`](https://git-scm.com/docs/gitignore)** blocks `git add` from staging real credentials, while committing a sanitized **`.env.example`** documents required variable names with dummy placeholders for teammates.

- **Detailed Explanation:** Developers copy `.env.example` to `.env` locally (`cp .env.example .env`) and fill in local development secrets without ever risking accidental `git add .` staging. Because `.env` remains untracked from day one, routine commits never touch live credentials while configuration schema changes stay version-controlled in `.env.example`.
- **Interviewer Expectation:** Describing both halves of the workflow: ignoring real secret files early and tracking a safe template file.
- **Common Mistake:** Committing `.env` first and adding `.env` to `.gitignore` later, which fails because `.gitignore` only applies to *untracked* files.

```bash
# Ignore real .env files while explicitly allowing tracked .env.example templates
printf ".env\n.env.*\n!.env.example\n" >> .gitignore
git add .gitignore .env.example
```

### Q11. Compare SSH key pairs vs HTTPS Personal Access Tokens (PATs) and `credential.helper` for Git remotes.

**Answer:** **SSH authentication** uses asymmetric public/private key pairs via `ssh-agent` without sending secrets over the wire, whereas **HTTPS authentication** transmits scoped **Personal Access Tokens (PATs)** over TLS managed locally by **[`git-credential`](https://git-scm.com/docs/gitcredentials)** helpers.

- **Detailed Explanation:** SSH keys (`ed25519`) never transmit the private key and can be passphrase-protected in memory via `ssh-agent`. HTTPS works cleanly across restrictive corporate firewalls (port 443) and pairs well with short-lived, repository-scoped PATs stored securely in OS keychains (`osxkeychain`, `manager` on Windows, or `libsecret` on Linux) rather than plaintext URLs.
- **Interviewer Expectation:** Understanding asymmetric keys vs bearer tokens over TLS, plus safe OS-keychain `credential.helper` usage.
- **Common Mistake:** Embedding tokens directly inside remote URLs (`https://token@host/repo.git`), which leaks the token in `.git/config`, terminal history, and `ps` process listings.

```bash
# Inspect remote URLs to verify no plaintext credentials are embedded
git remote -v
# Cache HTTPS credentials only in RAM for 15 minutes (900 seconds)
git config --global credential.helper 'cache --timeout=900'
```

### Q12. How do you sign commits and tags in Git, and how do you make signing automatic?

**Answer:** Pass **`-S`** to **[`git commit -S`](https://git-scm.com/docs/git-commit#Documentation/git-commit.txt--Sltkeyidgt)** to sign a commit and **`-s`** to **[`git tag -s`](https://git-scm.com/docs/git-tag#Documentation/git-tag.txt--s)** to create a signed annotated tag. Setting `commit.gpgsign` and `tag.gpgSign` to `true` in Git config signs every commit and tag automatically.

- **Detailed Explanation:** Notice the flag case difference: lowercase `-s` on `git commit` adds a plain-text `Signed-off-by:` DCO trailer (not cryptographic!), whereas uppercase **`-S`** performs cryptographic signing; on `git tag`, lowercase **`-s`** performs cryptographic signing (implicitly creating an annotated tag object).
- **Interviewer Expectation:** Highlighting the classic `-s` (DCO sign-off) vs `-S` (cryptographic signature) distinction on `git commit`!
- **Common Mistake:** Running `git commit -s` thinking commits are cryptographically signed when `-s` merely appends a text footer.

```bash
# Enable automatic cryptographic signing for all commits and tags
git config --global commit.gpgsign true
git config --global tag.gpgSign true
git commit -S -m "feat: cryptographically signed commit"
```

---

## 🟡 Part 3: Intermediate Interview Questions

### Q13. How do you configure Git to sign commits using SSH keys (`gpg.format ssh`) instead of GPG?

**Answer:** Starting in Git 2.34, setting **[`gpg.format`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-gpgformat)** to `ssh` and pointing `user.signingkey` to your `.pub` SSH public key lets Git sign commits and tags directly through `ssh-keygen` and `ssh-agent` without installing GnuPG.

- **Detailed Explanation:** Developers already manage Ed25519 SSH keys for `git push`, avoiding GPG keyring expiration and keyserver complexity. When `commit.gpgsign=true` and `gpg.format=ssh` are set, Git asks `ssh-agent` to sign the serialized commit buffer and embeds an `-----BEGIN SSH SIGNATURE-----` block inside the commit header.
- **Interviewer Expectation:** Knowing modern `gpg.format ssh` configuration (`Git 2.34+`) alongside `user.signingkey`.
- **Common Mistake:** Pointing `user.signingkey` to a GPG hexadecimal key ID while `gpg.format` is set to `ssh` (it expects an SSH `.pub` file path or literal `key::ssh-ed25519 ...` string).

```bash
# Configure native SSH commit signing using an Ed25519 key
git config --global gpg.format ssh
git config --global user.signingkey ~/.ssh/id_ed25519.pub
git config --global commit.gpgsign true
```

### Q14. Walk through the exact 4-step incident response plan when a secret is committed and pushed to Git.

**Answer:** **(1) Revoke and rotate** the leaked secret immediately, **(2) Audit access logs** for unauthorized usage, **(3) Purge the secret** from all branches/tags using **`git filter-repo`**, and **(4) Force-push** rewritten history while instructing teammates to re-clone or `git reset --hard` (never normal `git pull`!).

- **Detailed Explanation:** Step 1 stops active exploitation immediately. In Step 3, `git filter-repo --invert-paths --path secret.key` or `--replace-text` scrubs the sensitive blob across every reachable commit. In Step 4, if a teammate runs a normal `git pull` instead of resetting/re-cloning, Git merges the old tainted history right back into the cleaned branch!
- **Interviewer Expectation:** Putting **revoke/rotate first** and warning that uncoordinated teammate pulls will reintroduce the purged commits.
- **Common Mistake:** Spending 30 minutes rewriting Git history *before* revoking the live production credential.

```bash
# Purge a leaked file across all branches/tags and force-push cleaned refs
git filter-repo --invert-paths --path config/secrets.json
git push origin --force --all
git push origin --force --tags
```

### Q15. Why is `git filter-branch` deprecated, and why is `git filter-repo` superior for scrubbing secrets?

**Answer:** **[`git filter-branch`](https://git-scm.com/docs/git-filter-branch)** spawns slow shell subprocesses per commit, leaves old tainted objects reachable via `.git/refs/original/` backup refs, and easily corrupts complex histories, whereas **`git filter-repo`** processes pack streams in seconds and automatically cleans backup refs and repacks objects.

- **Detailed Explanation:** On a 20,000-commit repository, `git filter-branch` can take hours and still leave secret blobs inside reflogs and `refs/original/` unless manual `git reflog expire` and `git gc --prune=now` steps are executed accurately. `git filter-repo` enforces running on a fresh clone, rewrites commits in memory via `fast-export`/`fast-import`, updates commit-graphs, and garbage-collects unreachable blobs immediately.
- **Interviewer Expectation:** Citing speed (`fast-import` stream vs per-commit shell fork) and safety (automatic removal of backup refs/dangling blobs).
- **Common Mistake:** Running `git filter-branch` and pushing without realizing `.git/refs/original/` kept every unredacted blob alive locally.

```bash
# Redact specific secret substrings across all files in repository history
echo "sk_live_987654321==>REDACTED" > expressions.txt
git filter-repo --replace-text expressions.txt
```

### Q16. How do client-side `pre-commit` checks and server-side `pre-receive` hooks work together to prevent secret leaks?

**Answer:** A **client-side `pre-commit` hook** stops secrets *before* a commit object is even created locally (preventing local history rewrites), while a **server-side `pre-receive` hook** inspects incoming pushed blobs and blocks any secret that bypassed client hooks via `--no-verify`.

- **Detailed Explanation:** Catching a secret in `pre-commit` (scanning `git diff --cached`) means the developer simply edits the file and re-stages—no `git reset` or credential rotation needed because the key never left their laptop. However, since developers may lack local hooks or use `-n`, the server `pre-receive` hook provides a mandatory, unbypassable firewall protecting the shared remote.
- **Interviewer Expectation:** Explaining defense-in-depth: shift-left prevention (`pre-commit` on staged index) + authoritative gatekeeping (`pre-receive` on pushed objects).
- **Common Mistake:** Scanning the working directory instead of the **staged index (`git diff --cached`)** inside a `pre-commit` hook, missing staged secrets or flagging unstaged scratch files.

```bash
# Inside a pre-commit hook: scan only staged additions for private key headers
if git diff --cached -U0 | grep -q "BEGIN .* PRIVATE KEY"; then
  echo "Blocked: Private key detected in staged changes!" && exit 1
fi
```

### Q17. Why is cryptographically signing Git tags (`git tag -s`) critical for software supply-chain integrity?

**Answer:** Lightweight tags are movable plain-text file pointers in `.git/refs/tags/` with no author or signature; a **signed annotated tag (`git tag -s`)** creates an immutable Git `tag` object containing the tagger's identity, timestamp, target commit SHA, and cryptographic signature.

- **Detailed Explanation:** Release artifacts and source tarballs are typically cut from version tags like `v2.4.0`. Without signed tags, anyone who compromises a hosting account or transport layer could silently repoint `v2.4.0` to a tampered commit. Verifying `git tag -v v2.4.0` ensures the exact release commit tree was approved by a trusted maintainer's private key.
- **Interviewer Expectation:** Contrasting mutable lightweight tags vs cryptographically signed `tag` objects pinning a specific commit hash.
- **Common Mistake:** Creating lightweight tags (`git tag v1.0.0`) assuming `commit.gpgsign=true` signs lightweight tags—only annotated/signed tags (`-s` or `tag.gpgSign=true` with `-a`/`-m`) hold tag signatures.

```bash
# Create and verify a cryptographically signed release tag
git tag -s v2.4.0 -m "Release v2.4.0"
git tag -v v2.4.0
```

---

## 🔴 Part 4: Advanced Interview Questions

### Q18. What happens to commit signatures during `git rebase`, `git commit --amend`, or `git cherry-pick`, and why?

**Answer:** Existing signatures are **stripped or invalidated and must be re-signed** because a commit signature signs the entire raw commit header—including the **parent commit SHA**, **tree SHA**, and **Committer timestamp**—all of which change whenever history is rewritten.

- **Detailed Explanation:** Even if not a single line of source code changes during `git rebase main`, every replayed commit gets a new parent SHA and a new Committer timestamp, producing a brand-new commit hash. Without `-S` (or `commit.gpgsign=true`), rebased/cherry-picked commits become unsigned; with `-S`, Git signs the newly rewritten commits using *your* (the rebaser's) key, not the original author's key!
- **Interviewer Expectation:** Explaining *what* bytes are covered by the signature (tree + parent + author + committer + message) and noting that rebasing replaces the original signer with the rebaser's signature.
- **Common Mistake:** Rebasing a teammate's signed commits without realizing your rebase strips their cryptographic signature unless re-signed under your own key.

```bash
# Rebase while automatically re-signing each replayed commit with your key
git rebase -S main
```

### Q19. Explain CVE-2022-24765 and how Git's `safe.directory` mechanism prevents privilege escalation.

**Answer:** Git traverses upward (`../`) looking for a `.git/` directory whenever any `git` command runs; prior to **CVE-2022-24765**, an attacker on a multi-user system could create `/tmp/.git/config` with a malicious `core.fsmonitor` command that executed automatically as `root` if an administrator typed `git status` inside `/tmp/subdir`.

- **Detailed Explanation:** Several `.git/config` directives—such as `core.fsmonitor`, `core.sshCommand`, `core.pager`, and `diff.external`—execute shell binaries during read-only commands like `git status` or `git log`! To neutralize this, Git now refuses to read any `.git` directory owned by a different UID unless the user explicitly trusts that path via `git config --global --add safe.directory <path>`.
- **Interviewer Expectation:** Connecting upward `.git` discovery + executable `.git/config` directives (`fsmonitor`/`pager`) + UID mismatch check (`safe.directory`).
- **Common Mistake:** Blindly running `git config --global --add safe.directory '*'` on shared multi-user servers, completely disabling CVE-2022-24765 protection.

```bash
# Safely trust a single known shared directory rather than using wildcard '*'
git config --global --add safe.directory /srv/repos/project
```

### Q20. Why is extracting an untrusted `.zip`/`.tar.gz` project containing a `.git` folder far riskier than `git clone`?

**Answer:** Running `git clone` transfers **only Git objects and refs** (never copying remote `.git/config` or `.git/hooks/`), whereas extracting an archive drops an attacker-controlled **`.git/config` and executable `.git/hooks/`** straight onto your disk, owned by *your* user ID!

- **Detailed Explanation:** Because your OS user extracted the archive, `safe.directory` sees you as the rightful owner and offers zero protection! Merely typing `git status` or `git diff` inside that extracted folder immediately executes malicious commands hidden in `.git/config` (`core.fsmonitor` or `core.pager`) or triggers planted `.git/hooks/` scripts on commit/checkout.
- **Interviewer Expectation:** Knowing that `git clone` sanitizes repository metadata while archive extraction preserves weaponized `.git/config` and `.git/hooks/` owned by the victim.
- **Common Mistake:** Assuming `git status` is always passive and read-only inside downloaded source archives containing `.git/` folders.

```bash
# Inspect an untrusted archive's .git/config without running git inside it
grep -E "fsmonitor|sshCommand|pager|hooksPath" /path/to/untrusted/.git/config
```

### Q21. After running `git filter-repo` and force-pushing, where can a purged secret still linger in Git?

**Answer:** Purged commits can still survive as **unreachable/dangling objects** in the remote server's object store until garbage collection runs, inside **special pull/merge request refs** (`refs/pull/*` or `refs/merge-requests/*`), and inside **every developer's local `.git/logs/` reflog** and forks.

- **Detailed Explanation:** Knowing the old 40-character commit SHA often allows fetching or viewing an unreferenced commit on Git hosting servers until server-side `git gc --prune=now` purges unreachable objects and cached PR refs are deleted. Locally, teammates retain the old commits in `HEAD` reflogs for 90 days by default (`gc.reflogExpire`) unless they delete and re-clone or expire reflogs manually.
- **Interviewer Expectation:** Mentioning dangling objects, hidden server PR refs (`refs/pull/*`), forks, and local reflogs—reinforcing why credential rotation is mandatory.
- **Common Mistake:** Assuming `git push --force --all` immediately deletes unreachable objects on the remote server or touches `refs/pull/*`.

```bash
# Expire all local reflogs immediately and prune unreachable secret blobs on disk
git reflog expire --expire=now --all
git gc --prune=now --aggressive
```

---

## 🛠️ Part 5: Scenario-Based Questions

### Q22. An audit reveals commits on `feature/audit` showing `Author: cto@company.com`, yet the CTO never touched the repo. How did this happen without a compromised account, and how do you prevent it?

**Answer:** Any developer with legitimate push access simply set `git config user.email cto@company.com` (or used `git commit --author`) because Git does not cross-check commit metadata against transport credentials by default. Prevent this by requiring **cryptographic commit signing** (`commit.gpgsign=true`) and server-side signature/author verification.

- **Detailed Explanation:** Inspecting `git log --show-signature --format=fuller` will immediately reveal that those commits are either unsigned or signed with a different developer's key, and server push logs will identify which authenticated SSH key/token pushed the ref update. Enforcing verified GPG/SSH signatures via server `pre-receive` hooks or protected-branch rules eliminates author spoofing.
- **Interviewer Expectation:** Diagnosing metadata spoofing immediately via `--show-signature` + `--format=fuller` and prescribing mandatory commit signing + server verification.
- **Common Mistake:** Treating a spoofed `Author:` email in `git log` as proof that the CTO's SSH key or workstation was hacked.

```bash
# Audit commit signatures alongside full Author and Committer metadata
git log --show-signature --format=fuller origin/feature/audit
```

### Q23. An engineer ran `git config --global credential.helper store` on a shared jump host to avoid typing their HTTPS token. What is the security issue and how should you fix it?

**Answer:** The **`store`** helper saves HTTPS usernames and Personal Access Tokens in **unencrypted plaintext** inside `~/.git-credentials` permanently on disk! You must delete `~/.git-credentials`, unset the helper, revoke/rotate that PAT, and switch to in-memory `cache --timeout` or SSH agent forwarding/dedicated deploy keys.

- **Detailed Explanation:** Anyone with backup access, root privileges, or read access to the home directory on a shared jump host can harvest `~/.git-credentials` immediately. Unlike desktop OS helpers (`manager`, `osxkeychain`, `libsecret`) that encrypt secrets at rest, `credential-store` explicitly writes raw cleartext credentials (`https://user:token@host`) to the filesystem.
- **Interviewer Expectation:** Knowing that `credential.helper store` writes cleartext `~/.git-credentials` and recommending RAM-only `cache` (with short timeout) or encrypted keychain helpers.
- **Common Mistake:** Confusing `credential.helper store` (permanent plaintext file on disk) with `credential.helper cache` (ephemeral Unix-socket daemon in memory).

```bash
# Remove plaintext credential storage and switch to short-lived RAM cache
git config --global --unset credential.helper
rm -f ~/.git-credentials
git config --global credential.helper 'cache --timeout=600'
```

---

## ⭐ Part 6: Frequently Asked Interview Questions (FAQs)

### Q24. Does `git revert <commit>` remove an accidentally committed password from Git?

**Answer:** **No.** **[`git revert`](https://git-scm.com/docs/git-revert)** creates a *new* inverse commit that deletes the password lines going forward, leaving the original commit—and the exposed password inside it—100% intact in `git log -p` history.

- **Detailed Explanation:** `git revert` is designed for safely undoing buggy code on shared branches while preserving an immutable audit trail. For secrets, preserving history is the exact opposite of what you want—you must rotate the password first and scrub the historical blob using `git filter-repo` (or `git commit --amend` if the secret is only in the latest *unpushed* local commit).
- **Interviewer Expectation:** Distinguishing safe code rollback (`git revert`) from history sanitization (`git filter-repo`) + mandatory secret rotation.
- **Common Mistake:** Running `git revert` on a leaked credential and closing the security ticket thinking the secret is gone.

```bash
# Proof that git revert leaves the secret visible in historical diffs:
git log -S "DB_PASSWORD" -p
```

### Q25. Which Git commands verify commit and tag signatures from the command line?

**Answer:** Use **[`git verify-commit <sha>`](https://git-scm.com/docs/git-verify-commit)** to validate specific commits, **[`git verify-tag <tag>`](https://git-scm.com/docs/git-verify-tag)** to validate signed tags, and **`git log --show-signature`** (or `--pretty="format:%h %G? %aN"`) to audit signature statuses across commit ranges.

- **Detailed Explanation:** In custom `--pretty` formatting, `%G?` outputs a single-letter verification code: `G` for a good valid signature, `B` for a bad/tampered signature, `U` for good signature with unknown trust, `E` if the public key is missing (`ERRKEY`), and `N` for no signature. Automation scripts and `pre-receive` hooks rely on `git verify-commit` exit codes (`0` = valid).
- **Interviewer Expectation:** Naming `git verify-commit`, `git verify-tag`, and `git log --show-signature` (bonus for `%G?` status codes).
- **Common Mistake:** Checking only whether a signature block exists (`cat-file -p`) without cryptographically verifying it against trusted public keys via `verify-commit`.

```bash
# Verify HEAD's signature and list compact signature status codes (%G?) for last 5 commits
git verify-commit HEAD
git log -5 --pretty="format:%h [%G?] %ae - %s"
```

### Q26. What is `gpg.ssh.allowedSignersFile`, and why is it needed when verifying SSH-signed commits locally?

**Answer:** Unlike GPG (which maintains a local `~/.gnupg` keyring mapping emails to trusted public keys), `ssh-keygen` has no built-in identity keyring, so **[`gpg.ssh.allowedSignersFile`](https://git-scm.com/docs/git-config#Documentation/git-config.txt-gpgsshallowedSignersFile)** points Git to a file mapping trusted developer email addresses to their SSH public keys for offline `git verify-commit` checks.

- **Detailed Explanation:** Without `gpg.ssh.allowedSignersFile` configured, signing commits with `gpg.format=ssh` works fine, but running `git log --show-signature` locally outputs `No principal matched` because Git doesn't know which SSH public key legitimately belongs to `alice@company.com`. Many teams track an `.allowed_signers` file right inside the repository for easy verification.
- **Interviewer Expectation:** Explaining how Git maps `Author/Committer` identity principals to SSH public keys during local signature verification.
- **Common Mistake:** Thinking `~/.ssh/known_hosts` verifies commit signatures—`known_hosts` authenticates remote *servers*, whereas `allowedSignersFile` authenticates *commit signers*.

```bash
# Register a developer's email + SSH public key for local signature verification
echo "alice@company.com $(cat ~/.ssh/id_ed25519.pub)" >> ~/.ssh/allowed_signers
git config --global gpg.ssh.allowedSignersFile ~/.ssh/allowed_signers
```

### Q27. What core Git security best practices should every engineering team follow?

**Answer:** Enforce **signed commits and signed release tags**, block direct pushes and force-pushes to `main` via **server-side hooks/branch protection**, maintain strict **`.gitignore` + secret scanning hooks** (`pre-commit` + `pre-receive`), use **short-lived scoped tokens or Ed25519 SSH keys**, and review diffs (`git diff --cached`) before every commit.

- **Detailed Explanation:** Combining preventive local habits (`git status` and `git diff --staged` instead of blind `git add .`, `.env.example` templates, and automatic SSH signing) with authoritative remote controls (rejecting unsigned commits, oversized binaries, and credential patterns in `pre-receive`) stops 99% of security incidents before they enter repository history.
- **Interviewer Expectation:** Giving a structured, Git-focused checklist spanning identity verification, secret prevention, safe staging habits, and remote branch protection.
- **Common Mistake:** Relying habitually on `git commit -am "..."` or `git add -A`, which frequently sweeps untracked credential dumps, `.pem` keys, or local config files into commits.

```bash
# Safe pre-commit habit: always inspect exact staged lines before committing
git status -s
git diff --staged
```

---

<div align="center">

[🏠 Master Index](./README.md) | [⬅️ Prev: 13. Hooks, Submodules & Large Repos](./13_Hooks_Submodules_and_Large_Repositories.md) | [➡️ Next: 15. Git Internals & Plumbing](./15_Git_Internals_and_Plumbing.md)

</div>

</div>
