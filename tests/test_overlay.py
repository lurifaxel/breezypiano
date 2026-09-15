"""Focused tests for the dependency-free diagnostic overlay renderer."""

from __future__ import annotations

import pytest

from breezypiano.vision.contact import (
    FingertipLandmark,
    FrameObservation,
    HandLandmarks,
    VisualKeyEvidence,
)
from breezypiano.vision.keyboard import BlackKeyRectangle, KeyboardGeometry, KeyMapping
from breezypiano.vision.overlay import render_diagnostic_overlay


def _geometry() -> KeyboardGeometry:
    return KeyboardGeometry(
        image_width=120,
        image_height=80,
        white_key_boundaries=(0, 30, 60, 90, 120),
        black_key_rectangles=(
            BlackKeyRectangle(23, 2, 37, 40),
            BlackKeyRectangle(53, 2, 67, 40),
        ),
        black_between=(True, True, False, True),
        black_key_groups=((0, 1), (3,)),
    )


def test_overlay_copies_frame_and_renders_all_diagnostics():
    frame = [[(16, 24, 32) for _ in range(120)] for _ in range(80)]
    original = [row[:] for row in frame]

    result = render_diagnostic_overlay(
        frame,
        _geometry(),
        observation=_observation(45, 50, 0.9),
        key_evidence=[_evidence("white", 1, 1.0), _evidence("black", 0, 0.8)],
        chord_label="Cm",
    )

    assert frame == original
    assert result.image != frame
    assert result.image[50][45] == (255, 72, 72)
    assert result.metadata.keyboard_boundary_count == 5
    assert result.metadata.black_key_count == 2
    assert result.metadata.fingertip_count == 5
    assert result.metadata.key_evidence_count == 2
    assert result.metadata.chord_label == "Cm"
    assert result.metadata.label_rectangle == (4, 4, 22, 13)


def test_overlay_accepts_float_channels_and_ignores_bad_observations():
    frame = [[(10.4, 20.6, 300.2) for _ in range(120)] for _ in range(80)]

    result = render_diagnostic_overlay(
        frame,
        _geometry(),
        observation=_observation(-1, 20, 0.9),
        key_evidence=[_evidence("white", 9, 0.8), object()],
    )

    assert result.image[40][40] == (10, 21, 255)
    assert result.metadata.fingertip_count == 0
    assert result.metadata.ignored_fingertip_count == 5
    assert result.metadata.key_evidence_count == 0
    assert result.metadata.ignored_key_evidence_count == 2
    assert result.metadata.label_rectangle is None


@pytest.mark.parametrize(
    "frame, geometry, message",
    [
        ([], _geometry(), "must not be empty"),
        ([[(1, 2)]], _geometry(), "three colour channels"),
        ([[(1, 2, 3)] * 119 for _ in range(80)], _geometry(), "dimensions"),
    ],
)
def test_overlay_rejects_malformed_frames(frame, geometry, message):
    with pytest.raises((TypeError, ValueError), match=message):
        render_diagnostic_overlay(frame, geometry)


def test_overlay_rejects_non_string_chord_label():
    frame = [[(1, 2, 3) for _ in range(120)] for _ in range(80)]

    with pytest.raises(TypeError, match="chord_label"):
        render_diagnostic_overlay(frame, _geometry(), chord_label=7)


@pytest.mark.parametrize("label", ("C#", "Bb", "C/ E", "Cmaj7", "Cdim7", "Csus4"))
def test_overlay_renders_supported_chord_label_characters(label):
    frame = [[(1, 2, 3) for _ in range(120)] for _ in range(80)]

    result = render_diagnostic_overlay(frame, _geometry(), chord_label=label)

    assert result.metadata.chord_label == label
    assert sum(pixel == (255, 255, 255) for row in result.image for pixel in row) > 0


def test_overlay_clips_label_text_on_a_tiny_frame():
    geometry = KeyboardGeometry(
        image_width=3,
        image_height=3,
        white_key_boundaries=(0, 1, 2, 3),
        black_key_rectangles=(),
        black_between=(False, False),
        black_key_groups=(),
    )
    frame = [[(1, 2, 3) for _ in range(3)] for _ in range(3)]

    result = render_diagnostic_overlay(frame, geometry, chord_label="Cmaj7")

    assert len(result.image) == 3
    assert all(len(row) == 3 for row in result.image)


def _observation(x: float, y: float, confidence: float) -> FrameObservation:
    tip = FingertipLandmark(x, y, confidence)
    return FrameObservation(0.0, (HandLandmarks(tip, tip, tip, tip, tip),))


def _evidence(kind: str, key_index: int, confidence: float) -> VisualKeyEvidence:
    key = KeyMapping(kind, key_index, 60)
    return VisualKeyEvidence(60, key, 6, 1.0, confidence, True)
