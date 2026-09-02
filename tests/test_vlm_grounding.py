"""Focused tests for local VLM spatial grounding."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pytest


sys.path.insert(0, str(Path(__file__).parents[1] / "experiments" / "vlm_chords"))
import ground  # noqa: E402


def test_manifest_loads_named_image_geometry(tmp_path):
    manifest = tmp_path / "grid.json"
    manifest.write_text(json.dumps({"images": {"frame.png": {"phase_x": 2, "white_key_width": 10, "keyboard_y0": 20, "keyboard_y1": 70}}}))

    result = ground.load_manifest(manifest)

    assert result["frame.png"] == ground.KeyboardGeometry(2.0, 10.0, 20.0, 70.0)


def test_manifest_rejects_missing_geometry(tmp_path):
    manifest = tmp_path / "grid.json"
    manifest.write_text(json.dumps({"frame.png": {"phase_x": 2}}))

    with pytest.raises(ValueError, match="white_key_width"):
        ground.load_manifest(manifest)


def test_point_prompt_uses_input_dimensions_without_grid():
    prompt = ground.prompt_for("point", {"input_width": 640, "input_height": 480}, None)

    assert "640 by 480" in prompt
    assert "cell" not in prompt


def test_grid_schema_and_summary_capture_contacts():
    cases = [
        {"prediction": {"contact_cells": [3, 1]}, "contact_count": 2, "contact_signature": "1|3"},
        {"prediction": {"contact_cells": [1, 3]}, "contact_count": 2, "contact_signature": "1|3"},
    ]

    assert ground.GRID_SCHEMA["additionalProperties"] is False
    assert ground.summarize_cases(cases)["unique_contact_signature_count"] == 1
    assert ground.summarize_cases(cases)["total_contact_count"] == 4


def test_contact_summary_sorts_point_signatures():
    count, signature = ground.contact_summary("point", {"contacts": [{"x": 9, "y": 2}, {"x": 1, "y": 3}]})

    assert count == 2
    assert signature == '{"x":1,"y":3}|{"x":9,"y":2}'


def test_grid_overlay_writes_numbered_keyboard_artifact(tmp_path):
    cv2 = pytest.importorskip("cv2")
    source = tmp_path / "frame.png"
    destination = tmp_path / "artifacts" / "frame.png"
    image = np.zeros((60, 80, 3), dtype="uint8")
    assert cv2.imwrite(str(source), image)

    count = ground.render_grid_overlay(
        source,
        destination,
        ground.KeyboardGeometry(0, 20, 10, 50),
    )

    assert count == 4
    assert destination.is_file()


def test_grid_mode_requires_a_manifest(tmp_path):
    with pytest.raises(ValueError, match="requires --manifest"):
        ground.main(["--model", "local", "--image-dir", str(tmp_path), "--mode", "grid"])
