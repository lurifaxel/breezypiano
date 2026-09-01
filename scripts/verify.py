#!/usr/bin/env python3
"""Run deterministic repository checks without third-party dependencies."""

from __future__ import annotations

import compileall
import subprocess
import sys
import tomllib
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MAX_FILE_BYTES = 10 * 1024 * 1024
REQUIRED_FILES = ("AGENTS.md", "README.md", "lessons.md", "pyproject.toml")
REQUIRED_HEADINGS = {
    "AGENTS.md": ("# Pianopal Working Agreement", "## Verification"),
    "README.md": ("# Pianopal", "## Goal", "## Verification approach"),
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
    if metadata.get("name") != "pianopal":
        fail("project name must be pianopal")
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


def check_feature_tests() -> None:
    result = subprocess.run(
        [sys.executable, "-m", "pytest", "-q"],
        cwd=ROOT,
        check=False,
    )
    if result.returncode != 0:
        fail("feature tests failed")


def main() -> None:
    check_required_files()
    check_documentation()
    check_project_metadata()
    check_file_sizes()
    check_python_compilation()
    check_feature_tests()
    print("PASS: repository verification completed")


if __name__ == "__main__":
    main()
