"""Check coverage on added lines in the exact PR checkout."""

import json
from pathlib import Path
import re
import subprocess
import sys


def git(*args):
    return subprocess.check_output(["git", *args], text=True)


def changes(base, scope):
    paths = git(
        "diff", "--name-only", "-z", "--no-renames", "--diff-filter=AMT", base, "HEAD"
    ).split("\0")
    for path in filter(None, paths):
        if path.startswith("tests/"):
            continue
        suffix = Path(path).suffix
        group = (
            "python"
            if suffix == ".py"
            else "web"
            if path.startswith("pb_public/") and path != "pb_public/sw.js"
            else "unit"
        )
        if group != scope or suffix not in (
            ".js",
            ".mjs",
            ".cjs",
            ".py",
            ".ts",
            ".jsx",
            ".tsx",
            ".sh",
        ):
            continue
        patch = git(
            "diff", "--no-renames", "--no-ext-diff", "-U0", base, "HEAD", "--", path
        )
        for start, count in re.findall(
            r"^@@ -[0-9,]+ \+(\d+)(?:,(\d+))? @@", patch, re.M
        ):
            for line in range(int(start), int(start) + int(count or 1)):
                yield path, line


def records(report):
    data = {}
    if report.suffix == ".json":
        for path, info in json.loads(report.read_text())["files"].items():
            data[path] = dict.fromkeys(info["missing_lines"], False)
            data[path].update(dict.fromkeys(info.get("excluded_lines", []), False))
            data[path].update(dict.fromkeys(info["executed_lines"], True))
    else:
        for row in report.read_text().splitlines():
            if row.startswith("SF:"):
                path = Path(row[3:]).resolve().relative_to(Path.cwd()).as_posix()
                hits = data.setdefault(path, {})
            elif row.startswith("DA:"):
                line, count, *_ = row[3:].split(",")
                hits[int(line)] = int(count) > 0
    return data


def check(scope, base, report):
    data = records(report)
    total = missed = 0
    for path, line in changes(git("merge-base", base, "HEAD").strip(), scope):
        if path not in data:
            raise ValueError(f"Missing coverage for {path}")
        if line not in data[path]:
            if scope == "python":  # coverage.py reports executable statements only
                continue
            raise ValueError(f"Missing line record for {path}:{line}")
        total += 1
        if not data[path][line]:
            print(f"Uncovered {path}:{line}")
            missed += 1
    print(
        f"{scope}: {total - missed}/{total} changed lines covered"
        if total
        else f"{scope}: no changed executable lines"
    )
    return missed * 100 <= total * 5


if __name__ == "__main__":
    sys.exit(int(not check(sys.argv[1], sys.argv[2], Path(sys.argv[3]))))
