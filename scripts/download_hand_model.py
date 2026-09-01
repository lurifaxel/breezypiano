#!/usr/bin/env python3
"""Download the official MediaPipe hand-landmarker model outside Git."""

from __future__ import annotations

import argparse
import hashlib
import sys
import urllib.error
import urllib.request
from pathlib import Path


MODEL_URL = (
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
    "hand_landmarker/float16/1/hand_landmarker.task"
)
EXPECTED_SIZE = 7_819_105
EXPECTED_SHA256: str | None = "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1"
CHUNK_SIZE = 1024 * 1024


def download(target: Path) -> tuple[int, str]:
    """Download atomically and return byte count and SHA-256 digest."""

    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(f".{target.name}.part")
    digest = hashlib.sha256()
    size = 0
    try:
        with urllib.request.urlopen(MODEL_URL, timeout=60) as response:
            with temporary.open("wb") as output:
                while chunk := response.read(CHUNK_SIZE):
                    output.write(chunk)
                    digest.update(chunk)
                    size += len(chunk)
        if size != EXPECTED_SIZE:
            raise RuntimeError(f"model size {size} differs from expected {EXPECTED_SIZE}")
        sha256 = digest.hexdigest()
        if EXPECTED_SHA256 is not None and sha256 != EXPECTED_SHA256:
            raise RuntimeError("downloaded model SHA-256 does not match the expected digest")
        temporary.replace(target)
        return size, sha256
    finally:
        temporary.unlink(missing_ok=True)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("models/hand_landmarker.task"),
        help="ignored local destination (default: models/hand_landmarker.task)",
    )
    args = parser.parse_args(argv)
    try:
        size, sha256 = download(args.output)
    except (OSError, RuntimeError, urllib.error.URLError) as exc:
        print(f"ERROR: could not download hand-landmarker model: {exc}", file=sys.stderr)
        return 2
    print(f"Downloaded {size} bytes to {args.output}")
    print(f"SHA-256: {sha256}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
