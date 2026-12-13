# Chapter 29 — Python for DevOps

---

## ⚡ Chapter 29: Core Questions & Answers

### Q1. What are Python fundamentals for DevOps engineers (virtualenvs, `pip`, type hints)?

**Difficulty:** Beginner | **Answer:** DevOps engineers use **Python 3** for cross-platform automation, cloud SDKs (`boto3`), API integrations, and CLI tooling where Bash becomes fragile. Production Python relies on **isolated virtual environments (`venv`)**, **pinned dependencies (`pip` / `requirements.txt` / `uv`)**, and **type hints** for maintainability.

- **Virtual Environments (`venv`) & Dependency Management:**
  - Never install project packages into the OS global Python (`/usr/bin/python3`), which can break system tools like `apt` or `yum`.
  - Create & activate an isolated environment:
    ```bash
    python3 -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    ```
  - Always pin exact versions (`pip freeze > requirements.txt` or `pyproject.toml` + lockfile) for reproducible CI/CD builds.
- **Type Hints & Clean Idioms:**
  - Type annotations (`def check_port(host: str, port: int = 443) -> bool:`) document interfaces and enable static checks (`mypy`, `ruff`) before runtime.
  - Use **f-strings** (`f"Deploying {service}:{tag}"`) and guard script entrypoints with `if __name__ == "__main__":`.

---

### Q2. How do Python core data structures (`list`, `dict`, `set`, `tuple`) apply to DevOps?

**Difficulty:** Beginner | **Answer:** Python's built-in data structures directly model infrastructure state—such as server inventories (`list`), cloud resource tags and JSON payloads (`dict`), deduplicated IPs or permissions (`set`), and immutable host-port pairs (`tuple`).

| Structure | Mutable? | Ordered? | Key Properties & DevOps Use Case |
| :--- | :--- | :--- | :--- |
| **`list`** (`["a", "b"]`) | Yes | Yes | Ordered collections: server lists, log lines, batch job queues |
| **`dict`** (`{"env": "prod"}`) | Yes | Insertion-ordered | `O(1)` key lookups: parsed JSON/YAML configs, EC2 tags, metrics maps |
| **`set`** (`{"10.0.0.1"}`) | Yes | No | Unique elements & fast set math (`&`, `-`): comparing expected vs live security group IPs |
| **`tuple`** (`("10.0.0.1", 443)`) | No | Yes | Immutable records: `(host, port)` endpoints, safe dict keys |

```python
# Compare expected vs running containers using set difference
expected = {"api", "worker", "nginx", "redis"}
running = {"api", "nginx", "redis"}

missing = expected - running          # {'worker'}
extra = running - expected            # set()
print(f"Missing services: {sorted(missing)}")
```

---

### Q3. How do functions and modules organize reusable automation code?

**Difficulty:** Beginner | **Answer:** **Functions (`def`)** encapsulate discrete automation units with clear inputs, defaults, and return values, while **modules** (`.py` files) and **packages** (directories with `__init__.py`) organize shared utilities across scripts, CLI tools, and CI pipelines.

- **Best Practices for DevOps Functions & Modules:**
  - **Single Responsibility:** Separate data fetching (`fetch_instances()`), filtering (`find_untagged()`), and side effects (`notify_slack()`) so functions are unit-testable with `pytest`.
  - **Entrypoint Guard (`if __name__ == "__main__":`):** Allows a file to be *both* imported as a library module by other scripts and executed directly as a CLI tool.
  - **CLI Arguments (`argparse` or `click`):** Replace hardcoded variables with `--env`, `--dry-run`, and `--verbose` flags.

```python
# health_lib.py
import argparse

def is_healthy(status_code: int) -> bool:
    return 200 <= status_code < 300

def main() -> None:
    parser = argparse.ArgumentParser(description="Check HTTP status")
    parser.add_argument("--code", type=int, required=True)
    args = parser.parse_args()
    print("OK" if is_healthy(args.code) else "FAIL")

if __name__ == "__main__":
    main()
```

---

### Q4. How does file handling (`with open`, `pathlib`) work in Python?

**Difficulty:** Beginner | **Answer:** Python handles files safely using **context managers (`with open(...)`)**—which guarantee file descriptors are closed even if an exception occurs—and the modern **`pathlib.Path`** API for OS-independent path manipulation, globbing, and reading/writing.

- **Why `pathlib` + `with open()`:**
  - `pathlib.Path` replaces messy `os.path.join` strings with readable `/` operators (`Path("/var/log") / "nginx" / "error.log"`), working identically on Linux and Windows.
  - For **large log files**, iterate line-by-line (`for line in f:`) instead of `f.read()` to avoid exhausting memory (`OOM`).
  - Always specify `encoding="utf-8"` explicitly.

```python
from pathlib import Path

log_dir = Path("/var/log/app")
report = Path("errors_summary.txt")

error_lines = []
for log_file in log_dir.glob("*.log"):
    with log_file.open("r", encoding="utf-8", errors="replace") as f:
        for line in f:
            if "ERROR" in line:
                error_lines.append(f"{log_file.name}: {line.strip()}")

report.write_text("\n".join(error_lines) + "\n", encoding="utf-8")
```

---

### Q5. How does exception handling (`try/except/finally`, custom exceptions) work?

**Difficulty:** Intermediate | **Answer:** Exception handling with **`try` / `except` / `else` / `finally`** lets automation scripts gracefully catch transient failures (network timeouts, missing files, API rate limits), clean up resources, and surface actionable diagnostics instead of crashing with opaque tracebacks.

- **Key Patterns:**
  - **Catch Specific Exceptions:** Never use bare `except:` (which catches `KeyboardInterrupt` and hides bugs). Catch specific types like `FileNotFoundError`, `TimeoutError`, or `requests.RequestException`.
  - **`else` & `finally`:** `else` runs only if `try` succeeded; `finally` **always** runs (ideal for releasing locks or closing sockets).
  - **Custom Exceptions:** Subclass `Exception` (e.g., `class DeploymentError(Exception): pass`) to distinguish infrastructure failures from domain/validation failures.

```python
class DeploymentError(Exception):
    """Raised when a rollout check fails."""

def load_config(path: str) -> str:
    try:
        with open(path, "r", encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError as exc:
        raise DeploymentError(f"Missing required config: {path}") from exc
    except PermissionError as exc:
        raise DeploymentError(f"Unreadable config: {path}") from exc
```

---

### Q6. How do the `os` and `subprocess` modules execute system tasks?

**Difficulty:** Intermediate | **Answer:** The **`os`** module interacts with environment variables (`os.environ`), user IDs, and OS metadata, while **`subprocess.run()`** is the standard, secure way to invoke external binaries (`git`, `kubectl`, `terraform`, `systemctl`) and capture their `stdout`, `stderr`, and exit codes.

- **`subprocess.run()` Best Practices:**
  - Pass commands as a **list of strings** (`["systemctl", "is-active", "nginx"]`) with **`shell=False`** (default) to prevent shell injection vulnerabilities.
  - Set `check=True` to raise `CalledProcessError` on non-zero exit codes, `capture_output=True` and `text=True` to capture string output, and `timeout=30` to prevent hung processes.
  - Avoid legacy `os.system()`—it invokes a subshell, risks injection, and cannot capture output cleanly.

```python
import os
import subprocess

env_name = os.environ.get("DEPLOY_ENV", "staging")
try:
    result = subprocess.run(
        ["git", "rev-parse", "--short", "HEAD"],
        check=True,
        capture_output=True,
        text=True,
        timeout=10,
    )
    commit_sha = result.stdout.strip()
    print(f"Deploying {commit_sha} to {env_name}")
except subprocess.CalledProcessError as err:
    print(f"Command failed ({err.returncode}): {err.stderr}")
```

---

### Q7. How do `requests` and REST API integrations work in Python?

**Difficulty:** Intermediate | **Answer:** The **`requests`** library (or `httpx`) is the standard Python HTTP client for calling cloud, GitHub, Slack, Prometheus, and Kubernetes REST APIs—handling headers, bearer authentication, JSON serialization, timeouts, and retry logic cleanly.

- **Production API Client Checklist:**
  1. **Always set `timeout=(connect, read)`:** `requests.get(...)` has **no default timeout** and can hang a CI job forever.
  2. **Call `resp.raise_for_status()`:** Converts HTTP `4xx`/`5xx` responses into Python `HTTPError` exceptions automatically.
  3. **Reuse Connections (`requests.Session`) + Retries:** Use `Session()` with `urllib3.util.retry.Retry` (exponential backoff for `429`, `502`, `503`, `504`).

```python
import requests
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry

session = requests.Session()
retries = Retry(total=3, backoff_factor=1, status_forcelist=[429, 502, 503, 504])
session.mount("https://", HTTPAdapter(max_retries=retries))

resp = session.get(
    "https://api.github.com/repos/org/app/releases/latest",
    headers={"Accept": "application/vnd.github+json"},
    timeout=(5, 15),
)
resp.raise_for_status()
print("Latest release:", resp.json()["tag_name"])
```

---

### Q8. How do you parse and generate JSON and YAML in Python?

**Difficulty:** Beginner | **Answer:** Python's built-in **`json`** module parses and serializes JSON (REST APIs, Terraform state, IAM policies), while **`PyYAML` (`yaml.safe_load` / `yaml.safe_dump`)** handles YAML (Kubernetes manifests, Ansible playbooks, GitHub Actions workflows).

- **Critical Safety Rule for YAML:**
  - **Always use `yaml.safe_load()`**, never `yaml.load()` without a safe loader—`yaml.load()` can execute arbitrary Python code from untrusted YAML files.
- **Formatting & Serialization:**
  - `json.loads(text)` / `json.load(file)` → Python `dict`/`list`.
  - `json.dumps(obj, indent=2, sort_keys=True)` → Deterministic pretty JSON (great for diffs).
  - `yaml.safe_dump(obj, sort_keys=False)` → Preserves key order in Kubernetes/CI configs.

```python
import json
import yaml

with open("deployment.yaml", "r", encoding="utf-8") as f:
    manifest = yaml.safe_load(f)

manifest["spec"]["replicas"] = 3

with open("deployment.yaml", "w", encoding="utf-8") as f:
    yaml.safe_dump(manifest, f, sort_keys=False)

print(json.dumps({"app": manifest["metadata"]["name"], "replicas": 3}))
```

---

### Q9. What are common Python automation patterns for cloud and CI/CD?

**Difficulty:** Intermediate | **Answer:** In cloud and CI/CD environments, Python is used for **SDK-driven infrastructure automation** (e.g., `boto3`, `google-cloud-*`), **paginated resource audits**, **idempotent provisioning**, **parallel API execution**, and **custom CI/CD release gates**.

- **Core Cloud & CI/CD Patterns:**
  1. **Pagination:** Cloud APIs return partial pages (e.g., 100 EC2 instances or S3 objects at a time). Use SDK **paginators** (`client.get_paginator("list_objects_v2")`) so resources aren't missed.
  2. **Idempotency & `--dry-run`:** Support a dry-run flag that logs intended deletions/mutations before applying them.
  3. **Concurrency (`concurrent.futures.ThreadPoolExecutor`):** Poll health checks or scan multiple AWS regions concurrently instead of serially.
  4. **Structured Logging (`logging`):** Configure log levels (`INFO`, `WARNING`, `ERROR`) and timestamps instead of raw `print()` statements.

```python
import boto3
from concurrent.futures import ThreadPoolExecutor

def count_running_ec2(region: str) -> tuple[str, int]:
    ec2 = boto3.client("ec2", region_name=region)
    paginator = ec2.get_paginator("describe_instances")
    count = 0
    for page in paginator.paginate(
        Filters=[{"Name": "instance-state-name", "Values": ["running"]}]
    ):
        for res in page["Reservations"]:
            count += len(res["Instances"])
    return region, count

with ThreadPoolExecutor(max_workers=4) as pool:
    for region, total in pool.map(count_running_ec2, ["us-east-1", "eu-west-1"]):
        print(f"{region}: {total} running instances")
```

---

### Q10. How do you perform Linux administration tasks using Python?

**Difficulty:** Intermediate | **Answer:** Python replaces complex, error-prone Bash pipelines for Linux administration by combining standard library modules (**`shutil`**, **`pathlib`**, **`socket`**, **`pwd`/`grp`**) with **`psutil`** (CPU, memory, disk, process inspection) and **`paramiko`** (SSH automation).

- **Common Sysadmin Tasks in Python:**
  - **Disk & File Management (`shutil`):** Check disk space (`shutil.disk_usage("/")`), recursively copy/archive directories (`shutil.make_archive`), or rotate old files using `Path.stat().st_mtime`.
  - **System Metrics (`psutil`):** Read CPU percentage, memory usage, open sockets, and running processes cleanly without parsing `/proc` or `ps` output with `awk`.
  - **Network & Service Probes (`socket`):** Verify TCP port reachability before declaring a service healthy.
  - **Remote SSH Execution (`paramiko` / `fabric`):** Run commands and transfer files over SFTP across fleets when Ansible is overkill.

```python
import shutil
import socket

total, used, free = shutil.disk_usage("/")
pct_used = (used / total) * 100
print(f"Root disk used: {pct_used:.1f}% ({free // (1024**3)} GiB free)")

# TCP port check on local database
with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
    sock.settimeout(2.0)
    is_open = sock.connect_ex(("127.0.0.1", 5432)) == 0
    print("PostgreSQL reachable:" , is_open)
```