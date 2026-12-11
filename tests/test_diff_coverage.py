from pathlib import Path
import json
import pytest
from scripts import diff_coverage as gate


def test_merge_base_and_boundaries(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)

    def git(*args):
        return gate.git(*args)

    git("init", "-q")

    def commit():
        git("add", ".")
        git(
            "-c",
            "user.email=test@example.org",
            "-c",
            "user.name=Test",
            "commit",
            "-qm",
            "fixture",
        )

    Path("a.js").write_text("old\n")
    commit()
    git("branch", "feature")
    Path("other.js").write_text("base only\n")
    commit()
    base = git("rev-parse", "HEAD").strip()
    git("switch", "-q", "feature")
    Path("a.js").write_text("new\n" * 20)
    Path("pb_public").mkdir()
    Path("pb_public/b.js").write_text("x\n")
    Path("tests").mkdir()
    Path("tests/test.js").write_text("x\n")
    Path("a.py").write_text("# comment\nx=2\n")
    commit()
    report = Path("lcov.info")
    for misses in (1, 2):
        report.write_text(
            "SF:a.js\n" + "".join(f"DA:{i},{int(i > misses)}\n" for i in range(1, 21))
        )
        assert gate.check("unit", base, report) == (misses == 1)
    with pytest.raises(ValueError, match="Missing coverage"):
        gate.check("web", base, report)
    report.write_text("SF:pb_public/b.js\n")
    with pytest.raises(ValueError, match="Missing line"):
        gate.check("web", base, report)
    report = Path("cov.json")
    report.write_text(
        json.dumps({"files": {"a.py": {"executed_lines": [2], "missing_lines": []}}})
    )
    assert gate.check("python", base, report)
    assert gate.check("python", "HEAD", report)
