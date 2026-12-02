"""Collect a bounded batch. The scheduler publishes state and both JSON files in one commit."""
import argparse
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import hashlib
import importlib
import json
import os
from pathlib import Path, PureWindowsPath
import re
import subprocess
import sys
import tempfile
import time
import uuid
from email.utils import parsedate_to_datetime
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


sys.dont_write_bytecode = True
BEIJING = timezone(timedelta(hours=8))
SCRIPTS = Path(__file__).resolve().parent
MAX_BYTES = 12 * 1024 * 1024
FIELDS = set("company code source title unit batch sourceLabel kind location education major "
             "count requirements opens deadline time deadlineAt deadlineTime applyUrl sourceStatus "
             "verifiedAt workProvinces sourceCompanyId published".split())


def json_file(path, fallback):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else fallback


def atomic_write(path, value):
    raw = (json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n").encode()
    atomic_bytes(path, raw)


def atomic_bytes(path, raw):
    if path.exists() and path.read_bytes() == raw:
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as output:
        output.write(raw)
    os.replace(output.name, path)


def write_snapshot(static, snapshot):
    version = snapshot["version"].encode("ascii")
    literal = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    literal = literal.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029").encode("utf-8")
    script_path, index_path = static / "updates.js", static / "index.html"
    script, seed_count = re.subn(
        rb"(?m)^(  const seed = )\{[^\r\n]*\}(;)(?=\r?$)",
        lambda m: m[1] + literal + m[2], script_path.read_bytes())
    index, asset_count = re.subn(
        rb"""(<script\b[^>]*?\bsrc=(["'])\./updates\.js)(?:\?v=[^"']*)?(\2)""",
        lambda m: m[1] + b"?v=local-" + version + m[3], index_path.read_bytes())
    if seed_count != 1 or asset_count != 1:
        raise ValueError("Expected exactly one embedded job snapshot and one updates.js script tag")
    atomic_write(static / "updates-data.json", snapshot)
    atomic_bytes(script_path, script)
    atomic_bytes(index_path, index)
    atomic_write(static / "updates-version.json", {"version": snapshot["version"]})


@contextmanager
def run_lock(root):
    # OS releases the lock if the process stops; the empty lock file can be reused.
    name = hashlib.sha256(str(root).encode()).hexdigest()[:20]
    with (Path(tempfile.gettempdir()) / ("job-refresh-" + name)).open("a+b") as lock:
        lock.seek(0)
        if os.name == "nt":
            import msvcrt
            msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


class Fetcher:
    def __init__(self, limit, backoff):
        self.limit = limit
        self.backoff = backoff
        self.count = 0
        self.last_start = {}

    def __call__(self, url, payload=None, headers=None):
        host = urlsplit(url).hostname
        if urlsplit(url).scheme != "https" or not host:
            raise ValueError("Expected an HTTPS source")
        if self.backoff.get(host, 0) > time.time():
            raise RuntimeError(f"{host} is in backoff")
        if self.count >= self.limit:
            raise RuntimeError("Request budget exhausted")
        time.sleep(max(0, self.last_start.get(host, 0) + 3 - time.monotonic()))
        self.last_start[host] = time.monotonic()
        self.count += 1
        data = json.dumps(payload).encode() if payload is not None else None
        request_headers = {"User-Agent": "XiangqiCareers/1.0", **(headers or {})}
        if data is not None:
            request_headers.setdefault("Content-Type", "application/json")
        try:
            with urlopen(Request(url, data=data, headers=request_headers), timeout=15) as res:
                raw = res.read(MAX_BYTES + 1)
        except HTTPError as err:
            if err.code in (429, 503):
                delay = 3600
                retry = err.headers.get("Retry-After")
                if retry:
                    try:
                        delay = int(retry) if retry.isdigit() else parsedate_to_datetime(retry).timestamp() - time.time()
                    except (TypeError, ValueError, OverflowError):
                        pass
                self.backoff[host] = time.time() + max(300, delay)
            raise
        if len(raw) > MAX_BYTES:
            raise ValueError(f"Oversize response from {host}")
        return raw


def key(row):
    # job IDs are scoped to a source and employer. Attachment row numbers alone are ambiguous.
    if urlsplit(row["source"]).hostname == "www.iguopin.com":
        return (row["company"], row["source"])
    return tuple(str(row.get(k) or "") for k in ("company", "source", "code", "unit", "title", "location", "major", "batch"))


def static_directory(root):
    """Resolve the publication target; an invalid manifest must never select a mirror."""
    manifest = root / ".openai/hosting.json"
    if manifest.exists():
        config = json_file(manifest, {})
        directory = config.get("static", {}).get("directory")
        if (not isinstance(directory, str) or not directory.strip()
                or Path(directory).is_absolute() or PureWindowsPath(directory).drive
                or ".." in directory.replace("\\", "/").split("/")):
            raise ValueError("hosting.static.directory must be a relative directory inside the checkout")
        static = (root / directory).resolve()
        if not static.is_relative_to(root):
            raise ValueError("hosting.static.directory resolves outside the checkout")
    else:
        # Compatibility with the original root-only and dist-only static layouts.
        static = root if (root / "jobs.js").exists() else root / "dist"
    required = ("jobs.js", "positions.js", "workbook.js", "updates.js", "index.html")
    missing = [name for name in required if not (static / name).is_file()]
    if missing:
        raise ValueError("Incomplete static directory: " + ", ".join(missing))
    return static


def collect(root, budget, only, now, receipt):
    static = static_directory(root)
    receipt["staticDirectory"] = static.relative_to(root).as_posix()
    state_file = root / "refresh/state.json"
    state = json_file(state_file, {})
    before = json_file(static / "updates-data.json", {"changes": []})
    receipt["beforeVersion"] = before.get("version")
    changes = {tuple(item["key"]): item["data"] for item in before["changes"]}
    base = json.loads(subprocess.check_output(["node", str(SCRIPTS / "export-base.cjs"), str(static)]))
    companies = {row["company"] for row in base["notices"]}
    original = {key(row): row for row in base["roles"] if row.get("source")}
    effective = {k: dict(v) for k, v in original.items()}
    for k, patch in changes.items():
        effective.setdefault(k, {}).update(patch)
    previous = {k: dict(v) for k, v in effective.items()}

    def emit(row):
        if row.get("company") not in companies or not row.get("source"):
            raise ValueError("Unknown employer or missing source")
        for link in ("source", "applyUrl"):
            if row.get(link) and urlsplit(row[link]).scheme not in ("http", "https"):
                raise ValueError("Invalid source or application URL")
        k = key(row)
        merged = {**effective.get(k, {}), **{f: row[f] for f in FIELDS if f in row}}
        if not merged.get("title") or (k not in original and not merged.get("unit")):
            raise ValueError("Incomplete new role")
        diff = {f: merged[f] for f in FIELDS if f in merged and merged[f] != original.get(k, {}).get(f)}
        if diff:
            changes[k] = dict(sorted(diff.items()))
        else:
            changes.pop(k, None)
        effective[k] = merged

    fetch = Fetcher(budget, state.setdefault("backoff", {}))
    adapters = sorted(p.stem for p in (SCRIPTS / "sources").glob("*.py") if not p.stem.startswith("_"))
    if only:
        if only not in adapters:
            raise ValueError("Unknown source adapter")
        adapters = [only]
    if not adapters:
        raise RuntimeError("No collectors installed")
    # Ordinary sources go first when due, with a reserved share for the larger feed.
    adapters.sort(key=lambda name: name == "guopin")
    errors = receipt["errors"]
    for name in adapters:
        cursor = state.setdefault("sources", {}).setdefault(name, {})
        if name != "guopin" and cursor.get("_due", "") > now.isoformat():
            continue
        available = budget - fetch.count
        if not available:
            break
        if name != "guopin" and "guopin" in adapters:
            available = min(available, max(1, budget // 4))
        limit_before = fetch.limit
        fetch.limit = fetch.count + available
        try:
            adapter = importlib.import_module("sources." + name)
            adapter.scan(dict(roles=list(effective.values()), notices=base["notices"], now=now,
                              budget=available, request=fetch, state=cursor, emit=emit))
            if name != "guopin":
                cursor["_due"] = (now + timedelta(hours=24)).replace(minute=0, second=0, microsecond=0).isoformat()
        except Exception as err:
            errors.append(f"{name}: {type(err).__name__} {err}")
        finally:
            fetch.limit = limit_before
            receipt["requests"] = fetch.count
    records = [{"key": list(k), "data": changes[k]} for k in sorted(changes)]
    version = hashlib.sha256(json.dumps(records, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:16]
    write_snapshot(static, {"version": version, "changes": records})
    receipt.update(snapshotSaved=True, afterVersion=version)
    changed = {k for k, row in effective.items() if row != previous.get(k)}
    receipt.update(
        changes={"added": sum(k not in previous for k in changed),
                 "updated": sum(k in previous for k in changed),
                 "closed": sum(effective[k].get("sourceStatus") == "closed"
                               and previous.get(k, {}).get("sourceStatus") != "closed" for k in changed),
                 "reopened": sum(effective[k].get("sourceStatus") == "open"
                                 and previous.get(k, {}).get("sourceStatus") == "closed" for k in changed)},
        cumulative={"new": sum(k not in original for k in changes),
                    "changedExisting": sum(k in original for k in changes)})
    atomic_write(state_file, state)
    receipt.update(stateSaved=True, status="failed" if errors else "collected")
    return int(bool(errors))


def run(root, budget, only, clock=None):
    """Record collection separately from the scheduler's commit and deployment checks."""
    root = root.resolve()
    clock = clock or (lambda: datetime.now(BEIJING))
    started = clock()
    receipt_file = root / "refresh/last-run.json"
    receipt = {
        "schemaVersion": 1, "runId": uuid.uuid4().hex,
        "startedAt": started.isoformat(), "finishedAt": None, "status": "running",
        "staticDirectory": None, "requests": 0, "beforeVersion": None, "afterVersion": None,
        "snapshotSaved": False, "stateSaved": False,
        "changes": {"added": 0, "updated": 0, "closed": 0, "reopened": 0},
        "cumulative": {"new": 0, "changedExisting": 0}, "errors": [],
        "publication": {"status": "not_attempted"},
    }
    atomic_write(receipt_file, receipt)
    try:
        result = collect(root, budget, only, started, receipt)
    except (Exception, KeyboardInterrupt) as err:
        receipt["status"] = "failed"
        receipt["errors"].append(f"runner: {type(err).__name__} {err}")
        result = 1
    finally:
        receipt["finishedAt"] = clock().isoformat()
        atomic_write(receipt_file, receipt)
        print(json.dumps(receipt, ensure_ascii=True))
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=SCRIPTS.parent)
    parser.add_argument("--budget", type=int, default=60, choices=range(1, 61), metavar="1..60")
    parser.add_argument("--only")
    args = parser.parse_args()
    with run_lock(args.root.resolve()):
        sys.exit(run(args.root.resolve(), args.budget, args.only))
