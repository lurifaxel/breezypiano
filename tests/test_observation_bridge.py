"""Focused tests for the dependency-free hand-to-observation bridge."""

from __future__ import annotations

import math

import pytest

from breezypiano.vision import (
    HandDetection,
    HandLandmark,
    frame_observation_from_detections,
)
from breezypiano.vision.contact import ContactInferenceConfig, infer_held_chord
from breezypiano.vision.keyboard import KeyAnchor, detect_keyboard_geometry

from fixtures.synthetic_keyboard import make_keyboard_crop


def _detection(
    *,
    handedness: str | None = "Right",
    score: float | None = 1.0,
    points: tuple[tuple[float, float], ...],
) -> HandDetection:
    landmarks = [HandLandmark(0.0, 1.0, 0.0) for _ in range(21)]
    for index, point in zip((4, 8, 12, 16, 20), points):
        landmarks[index] = HandLandmark(point[0], point[1], 0.0)
    return HandDetection(tuple(landmarks), handedness=handedness, score=score)


def _detection_with_invalid_non_tip() -> HandDetection:
    landmarks = [HandLandmark(0.0, 1.0, 0.0) for _ in range(21)]
    landmarks[0] = HandLandmark(1.1, 0.5, 0.0)
    return HandDetection(tuple(landmarks), score=1.0)


def test_bridge_scales_left_and_right_hands_and_preserves_score():
    detections = (
        _detection(handedness="Left", score=0.82, points=((0.1, 0.2),) * 5),
        _detection(handedness="Right", score=0.64, points=((0.3, 0.4),) * 5),
    )

    observation = frame_observation_from_detections(detections, 640, 480, 2.5)

    assert observation.timestamp_seconds == 2.5
    assert len(observation.hands) == 2
    thumb = observation.hands[0].thumb_tip
    assert (thumb.x, thumb.y, thumb.confidence) == pytest.approx((64, 96, 0.82))
    pinky = observation.hands[0].pinky_tip
    assert (pinky.x, pinky.y, pinky.confidence) == pytest.approx((64, 96, 0.82))
    index = observation.hands[1].index_tip
    assert (index.x, index.y, index.confidence) == pytest.approx((192, 192, 0.64))


def test_bridge_uses_mediapipe_fingertip_indices_not_first_five_landmarks():
    landmarks = [HandLandmark(0.0, 1.0, 0.0) for _ in range(21)]
    for index, point in zip((4, 8, 12, 16, 20), ((0.1, 0.2), (0.2, 0.3), (0.3, 0.4), (0.4, 0.5), (0.5, 0.6))):
        landmarks[index] = HandLandmark(*point, 0.0)

    observation = frame_observation_from_detections(
        (HandDetection(tuple(landmarks), handedness="Right", score=0.9),),
        100,
        200,
        0.0,
    )

    assert [(tip.x, tip.y) for _, tip in observation.hands[0].fingertips()] == [
        (10.0, 40.0),
        (20.0, 60.0),
        (30.0, 80.0),
        (40.0, 100.0),
        (50.0, 120.0),
    ]


def test_bridge_uses_zero_confidence_when_detection_score_is_absent():
    observation = frame_observation_from_detections(
        (_detection(score=None, points=((0.2, 0.3),) * 5),), 640, 480, 0.0
    )

    assert {tip.confidence for _, tip in observation.hands[0].fingertips()} == {0.0}


def test_bridge_accepts_empty_detections():
    assert frame_observation_from_detections((), 640, 480, 1.25).hands == ()


@pytest.mark.parametrize(
    ("detections", "width", "height", "timestamp", "error"),
    [
        ((HandDetection(tuple(HandLandmark(0.1, 0.2, 0.0) for _ in range(20)),),), 640, 480, 0.0, ValueError),
        (("not a detection",), 640, 480, 0.0, TypeError),
        ((_detection(points=((1.1, 0.2),) * 5),), 640, 480, 0.0, ValueError),
        ((_detection(points=((0.1, math.nan),) * 5),), 640, 480, 0.0, TypeError),
        ((_detection_with_invalid_non_tip(),), 640, 480, 0.0, ValueError),
        ((_detection(score=1.1, points=((0.1, 0.2),) * 5),), 640, 480, 0.0, ValueError),
        ((_detection(points=((0.1, 0.2),) * 5),), 0, 480, 0.0, ValueError),
        ((_detection(points=((0.1, 0.2),) * 5),), 640, -1, 0.0, ValueError),
        ((_detection(points=((0.1, 0.2),) * 5),), 640, 480, math.nan, TypeError),
    ],
)
def test_bridge_rejects_malformed_inputs(detections, width, height, timestamp, error):
    with pytest.raises(error):
        frame_observation_from_detections(detections, width, height, timestamp)


def test_bridged_frames_integrate_with_held_chord_inference():
    geometry_detection = detect_keyboard_geometry(make_keyboard_crop())
    assert geometry_detection.geometry is not None
    geometry = geometry_detection.geometry
    anchor = KeyAnchor(white_key_index=0, semitone_offset=60)
    frames = tuple(
        frame_observation_from_detections(
            (_detection(points=((15 / 450, 145 / 160), (75 / 450, 145 / 160), (135 / 450, 145 / 160), (0.0, 1.0), (0.0, 1.0)),),),
            450,
            160,
            index / 5,
        )
        for index in range(6)
    )

    result = infer_held_chord(
        frames,
        geometry,
        midi_anchor=anchor,
        config=ContactInferenceConfig(
            hold_window_seconds=1.0,
            minimum_observation_frames=6,
            minimum_contact_frames=4,
            minimum_contact_ratio=0.7,
        ),
    )

    assert result.visually_stable_midi_notes == (60, 64, 67)
    assert result.chord_candidates[0].label == "C"
