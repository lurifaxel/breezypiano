"""Focused deterministic tests for keyboard geometry detection."""

from __future__ import annotations

import pytest

from breezypiano.vision.keyboard import KeyAnchor, detect_keyboard_geometry

from fixtures.synthetic_keyboard import (
    make_keyboard_crop,
    make_non_keyboard_scene,
    to_rgb,
)


def test_detects_regular_keyboard_and_maps_relative_semitones():
    detection = detect_keyboard_geometry(make_keyboard_crop())

    assert detection.accepted
    assert detection.rejection_reason is None
    assert detection.confidence >= 0.95
    geometry = detection.geometry
    assert geometry is not None
    assert geometry.white_key_count == 15
    assert len(geometry.black_key_rectangles) == 10
    assert {len(group) for group in geometry.black_key_groups} == {2, 3}

    anchor = KeyAnchor(white_key_index=0, semitone_offset=0)
    assert geometry.map_point(15, 145, anchor=anchor).semitone_offset == 0
    assert geometry.map_point(45, 145, anchor=anchor).semitone_offset == 2
    assert geometry.map_point(30, 20, anchor=anchor).semitone_offset == 1
    assert geometry.map_point(-1, 20, anchor=anchor) is None


def test_detects_dim_noisy_rgb_keyboard():
    crop = make_keyboard_crop(
        brightness=150,
        black_value=30,
        divider_value=48,
        noise=5,
    )
    detection = detect_keyboard_geometry(to_rgb(crop))

    assert detection.accepted
    assert detection.geometry is not None
    assert detection.confidence >= 0.9


def test_detects_a_keyboard_when_the_crop_starts_mid_pattern():
    detection = detect_keyboard_geometry(make_keyboard_crop(phase=3))

    assert detection.accepted
    geometry = detection.geometry
    assert geometry is not None
    assert geometry.black_between[:4] == (True, True, True, False)
    anchor = KeyAnchor(white_key_index=3, semitone_offset=0)
    assert geometry.map_point(105, 145, anchor=anchor).semitone_offset == 0
    assert geometry.map_point(90, 20, anchor=anchor).semitone_offset == -1


@pytest.mark.parametrize(
    "image, expected_reason",
    [
        ([[128 for _ in range(160)] for _ in range(80)], "contrast"),
        (make_non_keyboard_scene(), "black-key rectangles"),
        (make_keyboard_crop(white_keys=8)[:60], "at least 80 pixels high"),
    ],
)
def test_invalid_scenes_are_rejected(image, expected_reason):
    detection = detect_keyboard_geometry(image)

    assert not detection.accepted
    assert detection.geometry is None
    assert detection.rejection_reason is not None
    assert expected_reason in detection.rejection_reason


def test_anchor_validation_rejects_unsupported_mappings():
    geometry = detect_keyboard_geometry(make_keyboard_crop()).geometry
    assert geometry is not None

    with pytest.raises(ValueError):
        geometry.map_point(15, 145, anchor=KeyAnchor(20, 0))
    with pytest.raises(TypeError):
        geometry.map_point(15, 145, anchor=KeyAnchor(0, True))
