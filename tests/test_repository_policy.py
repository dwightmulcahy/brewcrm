import pathlib
import re

ROOT = pathlib.Path(__file__).parents[1]


def test_external_actions_are_pinned_to_commit_shas():
    for path in (ROOT / ".github" / "workflows").glob("*.yml"):
        workflow = path.read_text(encoding="utf-8")
        for reference in re.findall(r"uses:\s+([^\s#]+)", workflow):
            if reference.startswith("./"):
                continue
            assert re.fullmatch(r"[^@]+@[0-9a-f]{40}", reference), (
                f"{path.name}: mutable action reference {reference}"
            )


def test_base_images_are_versioned_and_digest_pinned():
    dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    images = re.findall(
        r"^FROM\s+(?:--platform=\S+\s+)?(\S+)", dockerfile, re.MULTILINE
    )
    assert images
    for image in images:
        if image == "scratch":  # empty built-in stage, nothing to pin
            continue
        assert re.fullmatch(r"[^:]+:[^@]+@sha256:[0-9a-f]{64}", image)


def test_ci_scans_the_built_image():
    workflow = (ROOT / ".github" / "workflows" / "ci.yml").read_text(encoding="utf-8")
    assert "aquasecurity/trivy-action@" in workflow
    assert "severity: CRITICAL,HIGH" in workflow
    assert 'exit-code: "1"' in workflow


def test_release_publishes_protected_semver_aliases():
    workflow = (ROOT / ".github" / "workflows" / "release.yml").read_text(
        encoding="utf-8"
    )
    assert "type=semver,pattern={{version}}" in workflow
    assert "type=semver,pattern={{major}}.{{minor}}" in workflow
    assert "type=semver,pattern={{major}}" in workflow
    assert "type=raw,value=latest" in workflow
    for alias in ("publish_major", "publish_minor", "is_latest"):
        assert workflow.count(f"needs.verify.outputs.{alias} == 'true'") == 1
    assert "scripts/generate_release_notes.py" in workflow


def test_workflows_do_not_set_info_zip_option_env_vars():
    # zip/unzip read ZIP, ZIPOPT, UNZIP and UNZIPOPT as default command-line options, so a
    # variable holding an archive name breaks every zip call in that step (v0.1.0 release).
    pattern = re.compile(r"^\s*(ZIP|ZIPOPT|UNZIP|UNZIPOPT)\s*:", re.MULTILINE)
    for wf in (ROOT / ".github").rglob("*.yml"):
        assert not pattern.search(wf.read_text(encoding="utf-8")), (
            f"{wf}: rename the env var"
        )


def test_pocketbase_downloads_use_official_host_and_checksums():
    host = "https://ganigeorgiev.com/meta/pocketbase/pocketbase/download/v"
    docker = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    fetch = (ROOT / "scripts/fetch-pocketbase.sh").read_text(encoding="utf-8")
    assert "sha256sum -c" in docker
    assert "go build -mod=readonly" in docker and "go mod verify" in docker
    assert 'GOARCH="$TARGETARCH"' in docker
    sums = (ROOT / "scripts/runtime/go.sum").read_text()
    version = re.search(r"^ARG PB_VERSION=(\S+)", docker, re.MULTILINE).group(1)
    for module in [
        f"ganigeorgiev.com/pocketbase/pocketbase v{version}",
        "golang.org/x/net v0.64.0",
    ]:
        assert module + " h1:" in sums
    assert host in fetch
    assert "checksums.txt" in fetch
    assert "sha256sum -c" in fetch
    assert "github.com/pocketbase/pocketbase/releases/download" not in fetch


def test_runtime_excludes_busybox_and_keeps_nonroot_shell_entrypoint():
    docker = (ROOT / "Dockerfile").read_text(encoding="utf-8")
    packages, runtime = docker.rsplit("FROM scratch", 1)
    assert "'!busybox' bash bash-binsh coreutils sed curl ca-certificates-bundle tzdata alpine-release" in packages
    assert "COPY --from=runtime_files /rootfs/ /" in runtime
    assert "USER node" in runtime
    assert "CMD curl -fsS http://127.0.0.1:8080/health" in runtime
    assert 'ENTRYPOINT ["/bin/sh", "/app/docker-entrypoint.sh"]' in runtime
