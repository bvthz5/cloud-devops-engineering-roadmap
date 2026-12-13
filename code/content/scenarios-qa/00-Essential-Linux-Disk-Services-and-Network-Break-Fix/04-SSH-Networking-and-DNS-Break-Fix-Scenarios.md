# Essential Linux Break-Fix: SSH, Networking & DNS Break-Fix Scenarios

> **Interview Focus:** Layer 3/4/7 network isolation, Name Service Switch (NSS) & DNS resolution pipelines, NetworkManager persistence, and SSH/PAM/SELinux authentication troubleshooting.

---

## 📌 Scenario 21: Server Can Ping `8.8.8.8` but Cannot Resolve Hostnames

### 🚨 The Production Scenario
A Linux server can reach external IPs (`ping -c 3 8.8.8.8` succeeds) and internal services by IP, yet `curl https://api.github.com` or `dnf update` fails immediately with `Could not resolve host` / `Temporary failure in name resolution`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
IP routing and default gateway are working (Layer 3 is healthy), so the breakdown is in the **name resolution stack**:
1. **`/etc/resolv.conf` missing, empty, or pointing to an unreachable DNS server:** Often overwritten by NetworkManager / `dhclient` / `systemd-resolved`, or referencing an internal DNS IP unreachable over UDP/TCP port `53`.
2. **`/etc/nsswitch.conf` order or broken `systemd-resolved` stub (`127.0.0.53`):** On hosts using `systemd-resolved`, `/etc/resolv.conf` symlinks to `/run/systemd/resolve/stub-resolv.conf` (`127.0.0.53`); if `systemd-resolved` crashed or lacks upstream DNS servers, NSS `hosts:` resolution stalls.
3. **Static `/etc/hosts` override or stale entry:** A wrong entry in `/etc/hosts` short-circuits DNS when `nsswitch.conf` lists `hosts: files dns`.
4. **Firewall blocking UDP/TCP port 53** or missing `ipv4.dns` in the active `nmcli` connection profile.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Inspect `/etc/resolv.conf` and `/etc/hosts` (plus `/etc/nsswitch.conf` `hosts:` line) to verify configured resolvers and static overrides.
- Step 2: Check NetworkManager DNS settings (`nmcli connection show` / `nmcli dev show`) or `resolvectl status` if `systemd-resolved` is active.
- Step 3: Compare NSS resolution (`getent hosts example.com`, which follows `/etc/nsswitch.conf`) against direct DNS queries (`dig example.com` and `dig @8.8.8.8 example.com`) to isolate whether local resolver config vs upstream DNS/port 53 firewalling is broken.
- Step 4: Set persistent DNS servers on the active NetworkManager connection (`nmcli connection modify ... ipv4.dns "1.1.1.1 8.8.8.8"`) and bring the connection up (`nmcli connection up`).
- Step 5: Re-test with `getent hosts` and `dig`.

### 💻 Exact Diagnostic & Remediation Commands
```bash
cat /etc/resolv.conf
cat /etc/hosts
grep "^hosts:" /etc/nsswitch.conf
nmcli connection show
getent hosts api.github.com
dig api.github.com
dig @8.8.8.8 api.github.com
sudo nmcli connection modify "System eth0" ipv4.dns "1.1.1.1 8.8.8.8"
sudo nmcli connection up "System eth0"
```

### 🔍 Command & Flag Breakdown
- `cat /etc/resolv.conf`: displays active `nameserver` IPs and `search` domains consulted by glibc/stub resolvers.
- `cat /etc/hosts`: checks for local static hostname-to-IP overrides that take precedence over DNS.
- `grep "^hosts:" /etc/nsswitch.conf`: inspects the Name Service Switch resolution order (e.g., `files dns myhostname`).
- `nmcli connection show`: lists NetworkManager connection profiles and active devices (`NAME`, `UUID`, `TYPE`, `DEVICE`).
- `getent hosts api.github.com`: tests full glibc NSS resolution (`/etc/hosts` + DNS) exactly as applications resolve names.
- `dig api.github.com`: queries the default nameserver from `/etc/resolv.conf` directly, bypassing `/etc/hosts`.
- `dig @8.8.8.8 api.github.com`: forces a direct DNS query against `8.8.8.8` (`@server`) to verify whether outbound UDP/TCP port 53 works when the configured `/etc/resolv.conf` server fails.
- `sudo nmcli connection modify "System eth0" ipv4.dns "1.1.1.1 8.8.8.8"`: persistently sets `ipv4.dns` on the NetworkManager profile so `/etc/resolv.conf` isn't wiped on reboot.
- `sudo nmcli connection up "System eth0"`: reapplies the modified connection profile immediately and regenerates `/etc/resolv.conf`.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "Since `ping 8.8.8.8` works, Layer 3 routing is intact and the issue is isolated to name resolution. I inspect `/etc/resolv.conf`, `/etc/hosts`, and `/etc/nsswitch.conf`, then compare `getent hosts` (which follows full NSS order) against `dig` and `dig @8.8.8.8`. If `dig @8.8.8.8` succeeds while default `dig` fails, either `/etc/resolv.conf` is empty/stale or pointing at a broken internal resolver. Instead of editing `/etc/resolv.conf` directly—which NetworkManager overwrites on lease renewal or reboot—I check `nmcli connection show`, set `ipv4.dns` persistently via `nmcli connection modify`, and reload it with `nmcli connection up`."

---

## 📌 Scenario 22: Application Listens on Port `8080`, but External Machines Cannot Connect

### 🚨 The Production Scenario
A newly deployed web API starts without errors and passes `curl http://localhost:8080/health` locally on the server. However, external clients and the load balancer fail with `Connection refused` or `Connection timed out` on `<server-ip>:8080`.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
External reachability to a listening TCP port requires **three consecutive layers** to agree:
1. **Socket Bind Address (`127.0.0.1` vs `0.0.0.0`):** If the application bound to loopback (`127.0.0.1:8080` or `::1:8080`), the kernel TCP stack rejects (`RST` -> `Connection refused`) any packet arriving on `eth0` destined for `<server-ip>:8080`. It must bind to `0.0.0.0:8080` (`*:8080`) or the host's NIC IP.
2. **Host-Based Firewall (`firewalld` / `ufw` / `nftables`):** If the socket listens on `0.0.0.0:8080` but the local firewall drops incoming `8080/tcp`, external clients experience `Connection timed out` (or `No route to host` if rejected with ICMP admin-prohibited).
3. **Upstream Network / Cloud Perimeter (AWS SG/NACL, Azure NSG, GCP Firewall):** Even if the host socket and OS firewall are open, missing ingress rules on the cloud Security Group or subnet NACL drop packets before they ever reach the Linux kernel.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Verify the exact IP address and port the process bound to (`ss -tlnp | grep :8080`)—distinguishing `127.0.0.1:8080` from `0.0.0.0:8080` / `[::]:8080`.
- Step 2: If bound to `127.0.0.1`, update the application's listen/host config to `0.0.0.0` (or place NGINX/reverse proxy in front) and restart the service.
- Step 3: Inspect the OS firewall (`firewall-cmd --list-all` on RHEL/Rocky or `ufw status verbose` on Ubuntu/Debian) and open `8080/tcp` persistently if blocked.
- Step 4: Test locally against the host's LAN IP (`curl http://<host-ip>:8080/health`) and from a peer inside the same subnet; if local/same-subnet succeeds but external fails, inspect cloud Security Groups / NACLs / corporate firewalls.
- Step 5: Verify live packet arrival with `tcpdump -ni any port 8080` if timeouts persist to prove whether traffic reaches the NIC at all.

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo ss -tlnp | grep :8080
# Look for 127.0.0.1:8080 (loopback-only) vs 0.0.0.0:8080 or *:8080 (all interfaces)
sudo firewall-cmd --list-all
sudo firewall-cmd --permanent --add-port=8080/tcp
sudo firewall-cmd --reload
# On Ubuntu/Debian systems using ufw:
sudo ufw status verbose
sudo ufw allow 8080/tcp
sudo tcpdump -ni any port 8080 -c 5
```

### 🔍 Command & Flag Breakdown
- `sudo ss -tlnp | grep :8080`: `-t` TCP sockets, `-l` listening only, `-n` numeric IP/port (shows `127.0.0.1` vs `0.0.0.0`), `-p` shows owning process/PID.
- `sudo firewall-cmd --list-all`: prints the active `firewalld` zone, assigned interfaces, allowed services, and open ports.
- `sudo firewall-cmd --permanent --add-port=8080/tcp`: `--permanent` writes TCP port `8080` to the persistent zone config on disk (does not apply live until reload).
- `sudo firewall-cmd --reload`: applies persistent `firewalld` rules to the running `nftables` kernel ruleset without dropping existing connections.
- `sudo ufw status verbose`: `status verbose` checks whether `ufw` is active and displays default policies (`deny incoming`) and allowed ports on Ubuntu/Debian.
- `sudo ufw allow 8080/tcp`: adds and activates an allow rule for incoming TCP port `8080` in `ufw`.
- `sudo tcpdump -ni any port 8080 -c 5`: `-n` skips DNS resolution, `-i any` captures across all interfaces, `port 8080` filters traffic on port 8080, `-c 5` exits after capturing 5 packets (proving whether packets reach the host past cloud SGs/NSGs).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a service works on `localhost:8080` but fails externally, I check three layers from the inside out: socket binding, host firewall, and cloud perimeter. First, `ss -tlnp | grep :8080` tells me immediately if the app bound to `127.0.0.1:8080` instead of `0.0.0.0:8080`—which causes external `Connection refused`. If it's listening on `0.0.0.0`, I inspect `firewall-cmd --list-all` (or `ufw status verbose`) and open `8080/tcp` permanently plus reload. If both socket and OS firewall are open yet clients still time out, I run `tcpdump -ni any port 8080`—if zero SYN packets arrive at the NIC, I know an upstream cloud Security Group, NACL, or NSG is dropping the traffic before it hits the host."

---

## 📌 Scenario 23: Server Has No Network Interface / IP After Reboot

### 🚨 The Production Scenario
After a scheduled reboot, a server is completely unreachable via SSH and fails health checks. On the hypervisor/cloud console, running `ip a` shows `lo` is up, while `eth0` / `ens192` is `DOWN` with no IPv4 address assigned.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
On modern RHEL/Fedora/Ubuntu servers managed by **NetworkManager** (or `systemd-networkd`/`netplan`), a network interface losing its IP across a reboot usually stems from:
1. **`connection.autoconnect` set to `no`:** Someone ran `nmcli` or `ip addr add` manually without persistence, or left `ONBOOT=no` / `connection.autoconnect no` in the NetworkManager profile (`/etc/NetworkManager/system-connections/` or legacy `ifcfg-*`), so the link stays down on boot.
2. **Mismatched device name or MAC binding:** Hardware/hypervisor NIC replacement changed the interface name (`ens192` -> `ens224`) or MAC address bound in `connection.interface-name` / `802-3-ethernet.mac-address`.
3. **Transient `ip addr add` without profile or DHCP failure:** Manual `ip` commands exist only in kernel memory and vanish on reboot.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Inspect physical link status and IP state concisely (`ip -br link` and `ip -br addr`).
- Step 2: List NetworkManager device states (`nmcli device status`) and saved connection profiles (`nmcli connection show`).
- Step 3: Check `connection.autoconnect` and interface binding on the target profile (`nmcli connection show "<name>" | grep -E "autoconnect|interface-name|mac-address"`).
- Step 4: Enable autoconnect (`nmcli connection modify "<name>" connection.autoconnect yes`), fix mismatched `interface-name` if needed, and bring the connection up (`nmcli connection up "<name>"`).
- Step 5: Verify IP assignment, default route (`ip route`), and reboot safety.

### 💻 Exact Diagnostic & Remediation Commands
```bash
ip -br link
ip -br addr
nmcli device status
nmcli connection show
nmcli connection show "ens192" | grep -E "connection.autoconnect|connection.interface-name"
sudo nmcli connection modify "ens192" connection.autoconnect yes
sudo nmcli connection up "ens192"
ip route
```

### 🔍 Command & Flag Breakdown
- `ip -br link`: `-br` (`--brief`) prints a compact table of network interfaces, physical/link state (`UP`/`DOWN`), and MAC addresses.
- `ip -br addr`: `-br` prints a compact summary of interfaces, state, and assigned IPv4/IPv6 addresses.
- `nmcli device status`: shows each kernel NIC (`DEVICE`), hardware type, NetworkManager state (`connected`, `disconnected`, `unavailable`), and active `CONNECTION` profile.
- `nmcli connection show`: lists all saved NetworkManager profiles (active connections appear highlighted with a `DEVICE`; inactive profiles show `--`).
- `nmcli connection show "ens192" | grep -E "connection.autoconnect|connection.interface-name"`: inspects whether the profile is configured to activate at boot (`yes`/`no`) and which NIC name it binds to.
- `sudo nmcli connection modify "ens192" connection.autoconnect yes`: sets `connection.autoconnect` to `yes` persistently on disk so NetworkManager brings the interface up automatically on every reboot.
- `sudo nmcli connection up "ens192"`: activates the connection profile immediately, bringing up the link and acquiring/assigning the IP and default gateway.
- `ip route`: verifies the default gateway and subnet routes were installed properly after bringing the connection up.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a server loses its IP after a reboot, I open the console and run `ip -br link`, `ip -br addr`, and `nmcli connection show`. Usually someone either configured the IP transiently with `ip addr add`, forgot `connection.autoconnect yes` (the NetworkManager equivalent of `ONBOOT=yes`), or the hypervisor changed the NIC name/MAC so the saved profile no longer binds to the device. Once I inspect `nmcli device status` and the profile properties, I set `connection.autoconnect yes` (and update `connection.interface-name` if the NIC renamed), run `nmcli connection up`, and verify the default route with `ip route`."

---

## 📌 Scenario 24: Key-Based SSH Login Still Asks for a Password

### 🚨 The Production Scenario
You copied your public SSH key to `~/.ssh/authorized_keys` on a remote Linux host, yet `ssh user@host` ignores the key and prompts `user@host's password:` (or fails with `Permission denied (publickey)` when password auth is disabled).

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
By default, `sshd` enforces `StrictModes yes`—meaning it **refuses** key-based authentication if the user's `$HOME`, `~/.ssh`, or `~/.ssh/authorized_keys` can be modified by group or other users (`g+w` or `o+w`), because an attacker with write access could inject their own SSH key.
Common causes in production:
1. **Overly permissive permissions or wrong ownership:** `~/.ssh` must be `700`, `~/.ssh/authorized_keys` must be `600`, `$HOME` must not be group/world-writable (`<= 755`), and all three must be owned by the target user (`chown -R user:user ~/.ssh`).
2. **SELinux context mismatch:** Copying or moving `authorized_keys` from `/tmp` preserves `user_tmp_t` instead of `ssh_home_t`; under enforcing SELinux, `sshd` is blocked from reading `authorized_keys` silently.
3. **`sshd_config` restrictions:** `PubkeyAuthentication no` or a non-standard `AuthorizedKeysFile` path.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Test from the client with verbose output (`ssh -vvv user@host`) to confirm the client actually offered the key and see where the server rejected it.
- Step 2: Check server-side `sshd` logs (`sudo journalctl -u sshd -n 50 --no-pager`)—`sshd` explicitly logs `Authentication refused: bad ownership or modes for directory ...`.
- Step 3: Verify and fix ownership (`chown`) and permissions on `$HOME`, `~/.ssh` (`700`), and `~/.ssh/authorized_keys` (`600`).
- Step 4: Restore SELinux contexts on `~/.ssh` (`restorecon -Rv ~/.ssh`) and confirm with `ls -Z ~/.ssh`.
- Step 5: Verify `PubkeyAuthentication yes` in `/etc/ssh/sshd_config` (`sshd -T | grep -i pubkey`) and re-test login.

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo journalctl -u sshd -n 50 --no-pager
ls -ldZ ~ ~/.ssh ~/.ssh/authorized_keys
sudo chown -R alice:alice /home/alice/.ssh
chmod 755 /home/alice
chmod 700 /home/alice/.ssh
chmod 600 /home/alice/.ssh/authorized_keys
sudo restorecon -Rv /home/alice/.ssh
sudo sshd -T | grep -iE "pubkeyauthentication|strictmodes|authorizedkeysfile"
```

### 🔍 Command & Flag Breakdown
- `sudo journalctl -u sshd -n 50 --no-pager`: inspects the last 50 `sshd` daemon log lines (`Authentication refused: bad ownership or modes` appears here, never sent to the SSH client for security).
- `ls -ldZ ~ ~/.ssh ~/.ssh/authorized_keys`: `-l` long format (permissions/owner), `-d` inspects directories themselves rather than contents, `-Z` displays SELinux context (`ssh_home_t` expected).
- `sudo chown -R alice:alice /home/alice/.ssh`: `-R` recursively ensures `alice` owns `~/.ssh` and `authorized_keys` (critical if `root` created them via `mkdir`/`cp`).
- `chmod 755 /home/alice`: ensures the home directory is not group/world-writable (`StrictModes yes` fails if `$HOME` is `775` or `777`).
- `chmod 700 /home/alice/.ssh`: sets `rwx------` on `.ssh` so only `alice` can read, write, or traverse it.
- `chmod 600 /home/alice/.ssh/authorized_keys`: sets `rw-------` on `authorized_keys` so only `alice` can read/write it.
- `sudo restorecon -Rv /home/alice/.ssh`: `-R` recursively restores default SELinux contexts (`ssh_home_t`), `-v` prints any relabeled files (fixes keys `mv`'d from `/tmp`).
- `sudo sshd -T | grep -iE "pubkeyauthentication|strictmodes|authorizedkeysfile"`: `-T` prints the effective runtime `sshd` configuration after parsing includes and `Match` blocks.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When key-based SSH silently falls back to a password prompt, the client side only sees a rejection, so I immediately check `journalctl -u sshd` on the server. Almost every time, it's one of two things: `StrictModes yes` rejecting loose permissions/ownership (`~/.ssh` must be `700`, `authorized_keys` must be `600`, `$HOME` cannot be group/world-writable, and all owned by the user), or a broken SELinux context like `user_tmp_t` left over from moving a file out of `/tmp`. I inspect `ls -ldZ`, fix ownership and modes (`chmod 700 ~/.ssh`, `chmod 600 ~/.ssh/authorized_keys`), run `restorecon -Rv ~/.ssh`, and verify `PubkeyAuthentication yes` with `sshd -T`."

---

## 📌 Scenario 25: A User Can Log In at Console or Password Is Correct, but SSH Fails

### 🚨 The Production Scenario
A user reports they cannot SSH into a Linux host (`Permission denied` or immediate connection close), even though their password/key is verified—and they may even be able to log in locally at the console or `su` into the account.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
SSH authentication runs through both `sshd` policy checks and the **PAM (`pam_faillock`, `pam_unix`, `pam_nologin`, `pam_access`)** + account aging stack:
1. **`AllowUsers` / `AllowGroups` / `DenyUsers` / `DenyGroups` in `/etc/ssh/sshd_config`:** `sshd` restricts SSH access to explicitly listed users/groups; any user omitted is rejected even with valid credentials.
2. **PAM account lockout (`pam_faillock`):** Repeated failed SSH attempts lock the user via `faillock` even when the right password is entered later (console might succeed if PAM config differs or lockout timed out).
3. **Expired account or password (`chage -l`):** Account expiration (`Account expires`) or forced password expiry blocks non-interactive/key SSH logins.
4. **Non-login shell (`/sbin/nologin` or `/bin/false`) or `/etc/nologin`:** Authentication succeeds, then `sshd` executes the user's login shell and immediately closes the session.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: Check `sudo journalctl -u sshd -n 50 --no-pager` and `/var/log/secure` (or `/var/log/auth.log`) during a live login attempt to see the exact `sshd`/PAM rejection reason (`User bob not allowed because not listed in AllowUsers`, `pam_faillock`, `Account expired`).
- Step 2: Inspect the user's account aging and lock status (`chage -l <user>`, `passwd -S <user>`, and `faillock --user <user>`).
- Step 3: Check the user's login shell in `/etc/passwd` (`getent passwd <user>`) and ensure `/run/nologin` or `/etc/nologin` doesn't exist.
- Step 4: Inspect effective `sshd` access directives (`sshd -T | grep -iE "allowusers|allowgroups|denyusers|denygroups|passwordauthentication"`).
- Step 5: Remediate the specific blocker (clear `faillock --user <user> --reset`, extend account via `chage -E -1`, change shell with `usermod -s /bin/bash`, or add user/group to `AllowUsers`/`AllowGroups` and reload `sshd`).

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo journalctl -u sshd -n 50 --no-pager
sudo chage -l bob
sudo faillock --user bob
sudo faillock --user bob --reset
getent passwd bob
sudo sshd -T | grep -iE "allowusers|allowgroups|denyusers|denygroups|passwordauthentication"
ls -l /etc/nologin /run/nologin 2>/dev/null
```

### 🔍 Command & Flag Breakdown
- `sudo journalctl -u sshd -n 50 --no-pager`: shows exact `sshd` and PAM rejection messages (e.g., `not listed in AllowUsers`, `Account expired`, `pam_faillock`).
- `sudo chage -l bob`: `-l` lists password and account expiration policy for `bob` (`Account expires`, `Password expires`, `Password inactive`).
- `sudo faillock --user bob`: `--user` displays recent failed authentication timestamps and whether `bob` is currently locked out by `pam_faillock`.
- `sudo faillock --user bob --reset`: `--reset` clears the failed-attempt counter so `bob` can log in immediately without waiting for `unlock_time`.
- `getent passwd bob`: queries NSS for `bob`'s account entry to verify the assigned login shell isn't `/sbin/nologin` or `/bin/false`.
- `sudo sshd -T | grep -iE "allowusers|allowgroups|denyusers|denygroups|passwordauthentication"`: `-T` prints active `sshd` access-control lists and auth rules to catch `AllowUsers`/`AllowGroups` exclusions.
- `ls -l /etc/nologin /run/nologin 2>/dev/null`: checks for `nologin` files that block all non-root logins (created during maintenance or failed shutdowns).

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "When a user has valid credentials but SSH still rejects them, I read `journalctl -u sshd` first—because `sshd` intentionally hides the exact reason from the client. In the logs, I look for four common culprits: `AllowUsers` or `AllowGroups` exclusions (verified with `sshd -T`), `pam_faillock` lockouts from prior brute-force/bad attempts (checked and cleared with `faillock --user <user> --reset`), an expired account or password (`chage -l <user>`), or a `/sbin/nologin` shell in `getent passwd <user>` (or a stray `/run/nologin` file). Fixing the exact PAM, `chage`, or `sshd_config` blocker resolves it cleanly."

---

## 📌 Scenario 26: You Changed `sshd_config` and Now `sshd` Will Not Start

### 🚨 The Production Scenario
An engineer edits `/etc/ssh/sshd_config` to harden ciphers or add a `Match` block, runs `systemctl restart sshd`, and `sshd` crashes (`status=255/EXCEPTION` or `status=1/FAILURE`). If they log out of their only active SSH session, they will be completely locked out of the server.

### 🔬 Root Cause Analysis (RCA) & Deep Mechanics
Unlike `reload` (which may fail safely depending on config) or validating beforehand, running `systemctl restart sshd` stops the running daemon and starts a new one—if `/etc/ssh/sshd_config` (or `/etc/ssh/sshd_config.d/*.conf`) has a syntax error, duplicate `Match` ordering mistake (`Match` blocks must come at the *end* of `sshd_config`, or global directives placed after `Match` get swallowed into the `Match` scope or fail validation), or an unsupported option, the new `sshd` exits immediately. Existing SSH sessions stay alive momentarily because forked child `sshd` session processes own those TCP sockets, but **no new SSH connections can be accepted** until `sshd` is fixed.

### 🛠️ Step-by-Step Triage & Troubleshooting Workflow
- Step 1: **Do NOT close your active SSH session!** If you are already locked out, connect via the hypervisor/cloud serial console (AWS EC2 Serial Console, VMware/Proxmox console, IPMI/iDRAC).
- Step 2: Run `sudo sshd -t` to print the exact line number and syntax/semantic error in `/etc/ssh/sshd_config` or `/etc/ssh/sshd_config.d/*.conf`.
- Step 3: Check `journalctl -xeu sshd` for any non-syntax startup errors (such as missing host keys, wrong `PidFile` permissions, or invalid `ListenAddress` IP).
- Step 4: Fix the offending line (or revert from backup / drop-in file), re-run `sudo sshd -t` until it exits `0` with zero output, then run `sudo systemctl start sshd` (or `reload`).
- Step 5: **Always verify a brand-new second SSH session** from another terminal *before* closing your existing session. Adopt the golden rule: `sshd -t && systemctl reload sshd` (and put custom overrides in `/etc/ssh/sshd_config.d/`).

### 💻 Exact Diagnostic & Remediation Commands
```bash
sudo sshd -t
sudo journalctl -xeu sshd -n 30 --no-pager
sudo ls -la /etc/ssh/sshd_config.d/
sudo vi /etc/ssh/sshd_config
sudo sshd -t && sudo systemctl restart sshd
sudo systemctl status sshd
```

### 🔍 Command & Flag Breakdown
- `sudo sshd -t`: `-t` runs `sshd` in configuration test mode—validates `/etc/ssh/sshd_config`, included drop-ins, and host keys, printing the exact failing filename and line number without touching the daemon.
- `sudo journalctl -xeu sshd -n 30 --no-pager`: `-x` adds catalog help, `-e` jumps to latest entries, `-u sshd` filters to the SSH daemon, `-n 30` shows last 30 lines, `--no-pager` prints to stdout.
- `sudo ls -la /etc/ssh/sshd_config.d/`: `-l` long format, `-a` all files; inspects modular drop-in `.conf` snippets included by modern `sshd_config` (which can silently override main settings).
- `sudo vi /etc/ssh/sshd_config`: opens the SSH daemon configuration to correct syntax errors or move global options above `Match` blocks.
- `sudo sshd -t && sudo systemctl restart sshd`: chains `sshd -t` with `&&` so `systemctl restart sshd` **only** executes if syntax validation exits `0`.
- `sudo systemctl status sshd`: confirms `sshd` is `active (running)` and listening before closing any recovery session.

### 🗣️ Ideal Interview Candidate Answer (Verbal Pitch)
> "If `sshd` fails to start after a config edit, my first rule is **never close my existing SSH session** because existing forked child connections stay alive even when the listener daemon is down. If I'm already locked out, I recover via the cloud serial console or hypervisor console. On the host, I run `sudo sshd -t`, which immediately gives me the exact file and line number causing the failure, and check `journalctl -xeu sshd` plus `/etc/ssh/sshd_config.d/` drop-ins. After fixing the typo—like a global directive accidentally placed below a `Match` block—I chain `sudo sshd -t && sudo systemctl restart sshd`, verify `systemctl status sshd`, and always test logging in from a *second* terminal before closing my first session. Going forward, I prevent lockouts by always testing with `sshd -t` before reloading and keeping customizations in `/etc/ssh/sshd_config.d/`."
