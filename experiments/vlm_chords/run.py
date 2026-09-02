#!/usr/bin/env python3
"""Run a bounded local Ollama VLM experiment on piano images."""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import time
import urllib.error
import urllib.request
from datetime import UTC, datetime
from pathlib import Path
from typing import Any


PROMPT = """Analyze this top-down piano image carefully.
Use the repeating groups of two and three black keys to map note names.
Identify the piano keys beneath each fingertip.
Separate likely pressed keys, merely touched keys, and uncertain keys.
Do not claim physical key depression from contact alone.
Ignore octave duplicates only when naming the chord.
Do not include an explanation.
Return the requested JSON only."""

RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "likely_pressed_notes": {"type": "array", "items": {"type": "string"}},
        "touched_notes": {"type": "array", "items": {"type": "string"}},
        "uncertain_notes": {"type": "array", "items": {"type": "string"}},
        "chord_candidates": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "confidence": {"type": "number", "minimum": 0, "maximum": 1},
                },
                "required": ["name", "confidence"],
                "additionalProperties": False,
            },
        },
        "visual_confidence": {"type": "number", "minimum": 0, "maximum": 1},
    },
    "required": [
        "likely_pressed_notes",
        "touched_notes",
        "uncertain_notes",
        "chord_candidates",
        "visual_confidence",
    ],
    "additionalProperties": False,
}

SUPPORTED_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp"}


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", action="append", required=True)
    parser.add_argument("--image-dir", type=Path, required=True)
    parser.add_argument(
        "--output",
        type=Path,
        default=Path("artifacts/vlm_chords/results.json"),
    )
    parser.add_argument("--max-side", type=int, default=1280)
    parser.add_argument("--num-predict", type=int, default=384)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--endpoint", default="http://127.0.0.1:11434/api/generate")
    return parser


def image_paths(directory: Path) -> tuple[Path, ...]:
    if not directory.is_dir():
        raise ValueError(f"image directory does not exist: {directory}")
    paths = tuple(
        path
        for path in sorted(directory.iterdir())
        if path.is_file() and path.suffix.lower() in SUPPORTED_SUFFIXES
    )
    if not paths:
        raise ValueError(f"image directory has no supported images: {directory}")
    return paths


def encode_resized_image(path: Path, max_side: int) -> tuple[str, dict[str, int]]:
    if not isinstance(max_side, int) or isinstance(max_side, bool) or max_side < 64:
        raise ValueError("max_side must be an integer of at least 64")
    try:
        import cv2
    except ImportError as exc:
        raise RuntimeError("OpenCV is required through the vision extra") from exc
    image = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError(f"image cannot be decoded: {path}")
    height, width = image.shape[:2]
    scale = min(1.0, max_side / max(width, height))
    output_width = max(1, round(width * scale))
    output_height = max(1, round(height * scale))
    if scale < 1:
        image = cv2.resize(
            image,
            (output_width, output_height),
            interpolation=cv2.INTER_AREA,
        )
    ok, encoded = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 90])
    if not ok:
        raise ValueError(f"image cannot be encoded: {path}")
    payload = base64.b64encode(encoded.tobytes()).decode("ascii")
    return payload, {
        "source_width": width,
        "source_height": height,
        "input_width": output_width,
        "input_height": output_height,
    }


def run_case(
    *,
    endpoint: str,
    model: str,
    image_path: Path,
    max_side: int,
    num_predict: int,
) -> dict[str, object]:
    image, dimensions = encode_resized_image(image_path, max_side)
    request_payload = {
        "model": model,
        "prompt": PROMPT,
        "images": [image],
        "format": RESPONSE_SCHEMA,
        "stream": False,
        "think": False,
        "keep_alive": "2m",
        "options": {"temperature": 0, "seed": 0, "num_predict": num_predict},
    }
    request = urllib.request.Request(
        endpoint,
        data=json.dumps(request_payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(request, timeout=300) as response:
            envelope = json.load(response)
    except (urllib.error.URLError, TimeoutError) as exc:
        raise RuntimeError(f"Ollama request failed for {model}: {exc}") from exc
    elapsed = time.perf_counter() - started
    raw_response = envelope.get("response", "")
    raw_thinking = envelope.get("thinking", "")
    output_channel = "response" if raw_response else "thinking"
    model_output = raw_response or raw_thinking
    try:
        prediction = json.loads(model_output)
        parse_error = None
    except (json.JSONDecodeError, TypeError) as exc:
        prediction = None
        parse_error = str(exc)
    return {
        "model": model,
        "image": image_path.name,
        "image_sha256": hashlib.sha256(image_path.read_bytes()).hexdigest(),
        "dimensions": dimensions,
        "wall_seconds": elapsed,
        "total_duration_ns": envelope.get("total_duration"),
        "load_duration_ns": envelope.get("load_duration"),
        "prompt_eval_count": envelope.get("prompt_eval_count"),
        "eval_count": envelope.get("eval_count"),
        "done_reason": envelope.get("done_reason"),
        "prediction": prediction,
        "output_channel": output_channel,
        "raw_response": raw_response,
        "raw_thinking": raw_thinking,
        "parse_error": parse_error,
    }


def summarize_cases(cases: list[dict[str, object]]) -> dict[str, object]:
    parsed = [case for case in cases if case["prediction"] is not None]
    signatures = {
        json.dumps(case["prediction"], sort_keys=True) for case in parsed
    }
    chord_cases = sum(
        bool(case["prediction"].get("chord_candidates"))
        for case in parsed
        if isinstance(case["prediction"], dict)
    )
    return {
        "case_count": len(cases),
        "parsed_case_count": len(parsed),
        "unique_prediction_count": len(signatures),
        "cases_with_chord_candidates": chord_cases,
        "mean_wall_seconds": (
            sum(float(case["wall_seconds"]) for case in cases) / len(cases)
            if cases
            else None
        ),
    }


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    paths = image_paths(args.image_dir)
    if args.num_predict < 1:
        raise ValueError("num_predict must be positive")
    if args.limit is not None:
        if args.limit < 1:
            raise ValueError("limit must be positive")
        paths = paths[: args.limit]
    cases = []
    for model in args.model:
        for path in paths:
            print(f"running {model} on {path.name}", flush=True)
            cases.append(
                run_case(
                    endpoint=args.endpoint,
                    model=model,
                    image_path=path,
                    max_side=args.max_side,
                    num_predict=args.num_predict,
                )
            )
    report: dict[str, Any] = {
        "schema_version": 1,
        "created_at": datetime.now(UTC).isoformat(),
        "prompt": PROMPT,
        "models": args.model,
        "cases": cases,
        "summary": summarize_cases(cases),
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"wrote {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
