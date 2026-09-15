#!/usr/bin/env python3
"""Run deterministic repository checks without third-party dependencies."""

from __future__ import annotations

import compileall
import json
import os
import shutil
import subprocess
import sys
import tomllib
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
PINNED_NODE_VERSION = (ROOT / ".nvmrc").read_text(encoding="utf-8").strip()
MAX_FILE_BYTES = 10 * 1024 * 1024
REQUIRED_FILES = ("AGENTS.md", "README.md", "lessons.md", "pyproject.toml")
REQUIRED_HEADINGS = {
    "AGENTS.md": ("# BreezyPiano Working Agreement", "## Verification"),
    "README.md": ("# BreezyPiano", "## Goal", "## Verification approach"),
    "lessons.md": ("# Lessons", "## Entry format"),
}


def fail(message: str) -> None:
    print(f"FAIL: {message}")
    raise SystemExit(1)


def check_required_files() -> None:
    for relative_path in REQUIRED_FILES:
        if not (ROOT / relative_path).is_file():
            fail(f"required file is missing: {relative_path}")


def check_documentation() -> None:
    for relative_path, headings in REQUIRED_HEADINGS.items():
        content = (ROOT / relative_path).read_text(encoding="utf-8")
        for heading in headings:
            if heading not in content:
                fail(f"missing heading in {relative_path}: {heading}")


def check_project_metadata() -> None:
    with (ROOT / "pyproject.toml").open("rb") as project_file:
        project = tomllib.load(project_file)
    metadata = project.get("project", {})
    if metadata.get("name") != "breezypiano":
        fail("project name must be breezypiano")
    if metadata.get("requires-python") != ">=3.11":
        fail("project must require Python 3.11 or later")


def check_file_sizes() -> None:
    result = subprocess.run(
        ["git", "ls-files", "-z"],
        cwd=ROOT,
        check=True,
        capture_output=True,
    )
    for relative_path in result.stdout.decode().split("\0"):
        if not relative_path:
            continue
        path = ROOT / relative_path
        if path.stat().st_size > MAX_FILE_BYTES:
            fail(f"tracked file exceeds 10 MiB limit: {relative_path}")


def check_python_compilation() -> None:
    for relative_directory in ("scripts", "src", "tests"):
        directory = ROOT / relative_directory
        if directory.is_dir() and not compileall.compile_dir(directory, quiet=1):
            fail(f"Python compilation failed: {relative_directory}")


def resolve_web_runtime() -> tuple[Path, Path, dict[str, str]]:
    expected = f"v{PINNED_NODE_VERSION}"
    candidates: list[Path] = []
    configured = os.environ.get("BREEZYPIANO_NODE_BIN")
    if configured:
        candidates.append(Path(configured).expanduser())
    nvm_bin = os.environ.get("NVM_BIN")
    if nvm_bin:
        candidates.append(Path(nvm_bin) / "node")
    candidates.append(Path.home() / ".nvm" / "versions" / "node" / expected / "bin" / "node")
    current = shutil.which("node")
    if current:
        candidates.append(Path(current))

    for node_path in candidates:
        if not node_path.is_file():
            continue
        version = subprocess.run(
            [str(node_path), "--version"],
            check=True,
            capture_output=True,
            text=True,
        ).stdout.strip()
        if version != expected:
            continue
        npm_path = node_path.with_name("npm")
        if not npm_path.is_file():
            fail(f"Node {expected} is missing its paired npm executable: {npm_path}")
        environment = dict(os.environ)
        environment["PATH"] = f"{node_path.parent}{os.pathsep}{environment.get('PATH', '')}"
        print(f"Using Node {version} from {node_path}")
        return node_path, npm_path, environment

    fail(
        f"web verification requires Node {PINNED_NODE_VERSION}. "
        f"Run `nvm install {PINNED_NODE_VERSION} && nvm use {PINNED_NODE_VERSION}`, "
        "or set BREEZYPIANO_NODE_BIN to its node executable."
    )


def check_feature_tests() -> None:
    result = subprocess.run(
        [sys.executable, "-m", "pytest", "-q"],
        cwd=ROOT,
        check=False,
    )
    if result.returncode != 0:
        fail("feature tests failed")


def check_web_application() -> tuple[Path, dict[str, str]]:
    web_root = ROOT / "web"
    package_path = web_root / "package.json"
    if not package_path.is_file():
        fail("web/package.json is missing")
    package = json.loads(package_path.read_text(encoding="utf-8"))
    for script in ("test", "lint", "build", "proof"):
        if script not in package.get("scripts", {}):
            fail(f"web package script is missing: {script}")
    if not (web_root / "node_modules").is_dir():
        fail("web dependencies are missing; run npm install in web")
    _, npm_path, environment = resolve_web_runtime()
    for script in ("test", "lint", "build"):
        result = subprocess.run(
            [str(npm_path), "run", script],
            cwd=web_root,
            env=environment,
            check=False,
        )
        if result.returncode != 0:
            fail(f"web {script} failed")
    return npm_path, environment


def check_visual_proof(npm_path: Path, environment: dict[str, str]) -> None:
    output = ROOT / "artifacts" / "visual-proof"
    environment["BREEZYPIANO_PYTHON"] = sys.executable
    result = subprocess.run(
        [str(npm_path), "run", "proof", "--", "--output", str(output)],
        cwd=ROOT / "web",
        env=environment,
        check=False,
    )
    if result.returncode != 0:
        fail("visual proof capture failed")


def main() -> None:
    check_required_files()
    check_documentation()
    check_project_metadata()
    check_file_sizes()
    check_python_compilation()
    check_feature_tests()
    npm_path, web_environment = check_web_application()
    check_visual_proof(npm_path, web_environment)
    print("PASS: repository verification completed")


if __name__ == "__main__":
    main()
