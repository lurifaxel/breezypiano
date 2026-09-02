"""Focused tests for the local VLM experiment harness."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest


sys.path.insert(0, str(Path(__file__).parents[1] / "experiments" / "vlm_chords"))
import run as vlm_run  # noqa: E402


def test_image_paths_are_sorted_and_filtered(tmp_path):
    (tmp_path / "b.JPG").write_bytes(b"image")
    (tmp_path / "a.png").write_bytes(b"image")
    (tmp_path / "notes.txt").write_text("ignored")

    assert [path.name for path in vlm_run.image_paths(tmp_path)] == ["a.png", "b.JPG"]


def test_image_paths_reject_an_empty_directory(tmp_path):
    with pytest.raises(ValueError, match="no supported images"):
        vlm_run.image_paths(tmp_path)


def test_response_schema_requires_uncertainty_and_candidates():
    required = set(vlm_run.RESPONSE_SCHEMA["required"])

    assert "uncertain_notes" in required
    assert "chord_candidates" in required
    assert "explanation" not in vlm_run.RESPONSE_SCHEMA["properties"]
    assert vlm_run.RESPONSE_SCHEMA["additionalProperties"] is False


def test_parser_defaults_bound_generation_cost():
    args = vlm_run.build_parser().parse_args(
        ["--model", "qwen3-vl:2b", "--image-dir", "images"]
    )

    assert args.num_predict == 384
    assert args.limit is None


def test_summary_exposes_identical_predictions():
    prediction = {"chord_candidates": []}
    cases = [
        {"prediction": prediction, "wall_seconds": 1.0},
        {"prediction": prediction, "wall_seconds": 3.0},
    ]

    assert vlm_run.summarize_cases(cases) == {
        "case_count": 2,
        "parsed_case_count": 2,
        "unique_prediction_count": 1,
        "cases_with_chord_candidates": 0,
        "mean_wall_seconds": 2.0,
    }
