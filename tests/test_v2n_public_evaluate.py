"""Focused tests for public V2N onset evaluation."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest


sys.path.insert(0, str(Path(__file__).parents[1] / "experiments" / "v2n_public"))
import evaluate as v2n_evaluate  # noqa: E402


def test_match_onsets_requires_pitch_and_timing_agreement():
    predicted = [
        v2n_evaluate.NoteOnset(0.12, 60, 50),
        v2n_evaluate.NoteOnset(0.40, 64, 60),
        v2n_evaluate.NoteOnset(0.80, 67, 70),
    ]
    expected = [
        v2n_evaluate.NoteOnset(0.14, 60, 48),
        v2n_evaluate.NoteOnset(0.44, 64, 62),
        v2n_evaluate.NoteOnset(0.80, 69, 70),
    ]

    report = v2n_evaluate.match_onsets(predicted, expected, 0.05)

    assert report["matched_count"] == 2
    assert report["precision"] == pytest.approx(2 / 3)
    assert report["recall"] == pytest.approx(2 / 3)
    assert report["f1"] == pytest.approx(2 / 3)
    assert report["maximum_error_ms"] == pytest.approx(40)


def test_match_onsets_does_not_reuse_references():
    predicted = [
        v2n_evaluate.NoteOnset(0.10, 60, 50),
        v2n_evaluate.NoteOnset(0.11, 60, 50),
    ]
    expected = [v2n_evaluate.NoteOnset(0.10, 60, 50)]

    report = v2n_evaluate.match_onsets(predicted, expected, 0.05)

    assert report["matched_count"] == 1
    assert report["precision"] == 0.5
    assert report["recall"] == 1.0


def test_load_tsv_excerpt_normalizes_reference_time(tmp_path):
    tsv = tmp_path / "notes.tsv"
    tsv.write_text(
        "# onset\tkey_offset\tframe_offset\tnote\tvelocity\n"
        "14.900\t15.000\t15.000\t60\t40\n"
        "15.125\t15.300\t15.300\t64\t50\n"
        "16.000\t16.200\t16.200\t67\t60\n",
        encoding="utf-8",
    )

    notes = v2n_evaluate.load_tsv_excerpt(tsv, 15.0, 1.0)

    assert notes == [v2n_evaluate.NoteOnset(0.125, 64, 50)]


def test_match_onsets_rejects_nonpositive_tolerance():
    with pytest.raises(ValueError, match="tolerance must be positive"):
        v2n_evaluate.match_onsets([], [], 0)
