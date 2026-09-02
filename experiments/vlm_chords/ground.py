#!/usr/bin/env python3
"""Run local VLM spatial-grounding checks on piano images."""

from __future__ import annotations

import argparse
import hashlib
import json
import time
import urllib.error
import urllib.request
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import run as vlm_run


POINT_SCHEMA = {
    "type": "object",
    "properties": {
        "contacts": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "x": {"type": "number"},
                    "y": {"type": "number"},
                },
                "required": ["x", "y"],
                "additionalProperties": False,
            },
        },
        "uncertain_points": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "x": {"type": "number"},
                    "y": {"type": "number"},
                },
                "required": ["x", "y"],
                "additionalProperties": False,
            },
        },
    },
    "required": ["contacts", "uncertain_points"],
    "additionalProperties": False,
}

GRID_SCHEMA = {
    "type": "object",
    "properties": {
        "contact_cells": {"type": "array", "items": {"type": "integer", "minimum": 1}},
        "uncertain_cells": {"type": "array", "items": {"type": "integer", "minimum": 1}},
    },
    "required": ["contact_cells", "uncertain_cells"],
    "additionalProperties": False,
}


@dataclass(frozen=True)
class KeyboardGeometry:
    """Keyboard coordinates used for numbered grid overlays."""

    phase_x: float
    white_key_width: float
    keyboard_y0: float
    keyboard_y1: float


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", action="append", required=True)
    parser.add_argument("--image-dir", type=Path, required=True)
    parser.add_argument("--mode", choices=("point", "grid"), required=True)
    parser.add_argument("--manifest", type=Path)
    parser.add_argument("--output", type=Path, default=Path("artifacts/vlm_chords/grounding.json"))
    parser.add_argument("--overlay-dir", type=Path, default=Path("artifacts/vlm_chords/grounding_overlays"))
    parser.add_argument("--max-side", type=int, default=1280)
    parser.add_argument("--num-predict", type=int, default=256)
    parser.add_argument("--limit", type=int)
    parser.add_argument("--endpoint", default="http://127.0.0.1:11434/api/generate")
    return parser


def _geometry_from_value(image_name: str, value: object) -> KeyboardGeometry:
    if not isinstance(value, dict):
        raise ValueError(f"manifest entry must be an object: {image_name}")
    names = ("phase_x", "white_key_width", "keyboard_y0", "keyboard_y1")
    missing = [name for name in names if name not in value]
    if missing:
        raise ValueError(f"manifest entry is missing {', '.join(missing)}: {image_name}")
    numbers = []
    for name in names:
        number = value[name]
        if isinstance(number, bool) or not isinstance(number, (int, float)):
            raise ValueError(f"manifest value must be numeric: {image_name}.{name}")
        numbers.append(float(number))
    geometry = KeyboardGeometry(*numbers)
    if geometry.white_key_width <= 0 or geometry.keyboard_y1 <= geometry.keyboard_y0:
        raise ValueError(f"manifest geometry is invalid: {image_name}")
    return geometry


def load_manifest(path: Path) -> dict[str, KeyboardGeometry]:
    """Load grid geometry keyed by image file name."""
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ValueError(f"manifest is not valid JSON: {path}") from exc
    if not isinstance(payload, dict):
        raise ValueError("manifest root must be an object")
    entries = payload.get("images", payload)
    if not isinstance(entries, dict):
        raise ValueError("manifest images must be an object")
    return {name: _geometry_from_value(name, value) for name, value in entries.items()}


def render_grid_overlay(source: Path, destination: Path, geometry: KeyboardGeometry) -> int:
    """Render a numbered white-key grid and return its cell count."""
    try:
        import cv2
    except ImportError as exc:
        raise RuntimeError("OpenCV is required through the vision extra") from exc
    image = cv2.imread(str(source), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError(f"image cannot be decoded: {source}")
    height, width = image.shape[:2]
    y0 = max(0, round(geometry.keyboard_y0))
    y1 = min(height - 1, round(geometry.keyboard_y1))
    if y1 <= y0:
        raise ValueError(f"keyboard bounds are outside image: {source.name}")
    first = int((0 - geometry.phase_x) // geometry.white_key_width) - 1
    last = int((width - geometry.phase_x) // geometry.white_key_width) + 1
    cells = 0
    for key_index in range(first, last + 1):
        x0 = geometry.phase_x + key_index * geometry.white_key_width
        x1 = x0 + geometry.white_key_width
        if x1 <= 0 or x0 >= width:
            continue
        cells += 1
        x = round(x0)
        cv2.line(image, (x, y0), (x, y1), (0, 255, 0), 1)
        label_x = max(0, min(width - 30, round((x0 + x1) / 2) - 10))
        cv2.putText(image, str(cells), (label_x, y0 + 22), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 255, 0), 2)
    cv2.line(image, (0, y0), (width - 1, y0), (0, 255, 0), 1)
    cv2.line(image, (0, y1), (width - 1, y1), (0, 255, 0), 1)
    destination.parent.mkdir(parents=True, exist_ok=True)
    if not cv2.imwrite(str(destination), image):
        raise ValueError(f"overlay cannot be written: {destination}")
    return cells


def prompt_for(mode: str, dimensions: dict[str, int], cell_count: int | None) -> str:
    """Build a coordinate-only prompt for one grounding mode."""
    if mode == "point":
        return (
            "Find fingertips touching piano keys. "
            f"The image is {dimensions['input_width']} by {dimensions['input_height']} pixels. "
            "Return fingertip center pixels as contacts. "
            "Use uncertain_points for ambiguous fingertips. "
            "Return JSON only."
        )
    if cell_count is None:
        raise ValueError("grid mode requires a cell count")
    return (
        "Find fingertips touching piano keys. "
        f"Each outlined white-key cell is numbered from 1 through {cell_count}. "
        "Return contacted cell numbers only. "
        "Use uncertain_cells for ambiguous contacts. Return JSON only."
    )


def _request_case(
    *, endpoint: str, model: str, image_path: Path, prompt: str, schema: dict[str, object], max_side: int, num_predict: int
) -> dict[str, object]:
    image, dimensions = vlm_run.encode_resized_image(image_path, max_side)
    payload = {
        "model": model,
        "prompt": prompt,
        "images": [image],
        "format": schema,
        "stream": False,
        "think": False,
        "keep_alive": "2m",
        "options": {"temperature": 0, "seed": 0, "num_predict": num_predict},
    }
    request = urllib.request.Request(endpoint, data=json.dumps(payload).encode("utf-8"), headers={"Content-Type": "application/json"}, method="POST")
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(request, timeout=300) as response:
            envelope = json.load(response)
    except (urllib.error.URLError, TimeoutError) as exc:
        raise RuntimeError(f"Ollama request failed for {model}: {exc}") from exc
    raw_response = envelope.get("response", "")
    raw_thinking = envelope.get("thinking", "")
    output_channel = "response" if raw_response else "thinking"
    try:
        prediction = json.loads(raw_response or raw_thinking)
        parse_error = None
    except (json.JSONDecodeError, TypeError) as exc:
        prediction = None
        parse_error = str(exc)
    return {
        "model": model, "image": image_path.name,
        "image_sha256": hashlib.sha256(image_path.read_bytes()).hexdigest(),
        "dimensions": dimensions, "wall_seconds": time.perf_counter() - started,
        "prediction": prediction, "raw_response": raw_response,
        "raw_thinking": raw_thinking, "output_channel": output_channel,
        "parse_error": parse_error, "done_reason": envelope.get("done_reason"),
        "total_duration_ns": envelope.get("total_duration"),
    }


def contact_summary(mode: str, prediction: object) -> tuple[int | None, str | None]:
    """Return a contact count and stable response signature."""
    if not isinstance(prediction, dict):
        return None, None
    field = "contacts" if mode == "point" else "contact_cells"
    contacts = prediction.get(field)
    if not isinstance(contacts, list):
        return None, None
    normalized = sorted(json.dumps(item, sort_keys=True, separators=(",", ":")) for item in contacts)
    return len(contacts), "|".join(normalized)


def summarize_cases(cases: list[dict[str, object]]) -> dict[str, object]:
    """Summarize parse success and contact response repetition."""
    parsed = [case for case in cases if case["prediction"] is not None]
    counts = [case["contact_count"] for case in parsed if case["contact_count"] is not None]
    signatures = {case["contact_signature"] for case in parsed if case["contact_signature"] is not None}
    return {
        "case_count": len(cases), "parsed_case_count": len(parsed),
        "total_contact_count": sum(counts), "mean_contact_count": sum(counts) / len(counts) if counts else None,
        "unique_contact_signature_count": len(signatures),
    }


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.num_predict < 1:
        raise ValueError("num_predict must be positive")
    if args.mode == "grid" and not args.manifest:
        raise ValueError("grid mode requires --manifest")
    paths = vlm_run.image_paths(args.image_dir)
    if args.limit is not None:
        if args.limit < 1:
            raise ValueError("limit must be positive")
        paths = paths[:args.limit]
    manifest = load_manifest(args.manifest) if args.manifest else {}
    cases: list[dict[str, object]] = []
    for path in paths:
        query_path = path
        cell_count = None
        geometry = manifest.get(path.name)
        if args.mode == "grid":
            if geometry is None:
                raise ValueError(f"manifest has no entry for image: {path.name}")
            query_path = args.overlay_dir / path.name
            cell_count = render_grid_overlay(path, query_path, geometry)
        dimensions = vlm_run.encode_resized_image(query_path, args.max_side)[1]
        prompt = prompt_for(args.mode, dimensions, cell_count)
        for model in args.model:
            print(f"running {model} on {path.name} in {args.mode} mode", flush=True)
            case = _request_case(endpoint=args.endpoint, model=model, image_path=query_path, prompt=prompt, schema=POINT_SCHEMA if args.mode == "point" else GRID_SCHEMA, max_side=args.max_side, num_predict=args.num_predict)
            count, signature = contact_summary(args.mode, case["prediction"])
            case.update({"source_image": path.name, "mode": args.mode, "contact_count": count, "contact_signature": signature, "grid": asdict(geometry) if geometry else None, "grid_cell_count": cell_count})
            cases.append(case)
    report: dict[str, Any] = {"schema_version": 1, "created_at": datetime.now(UTC).isoformat(), "mode": args.mode, "models": args.model, "cases": cases, "summary": summarize_cases(cases)}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(f"wrote {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
