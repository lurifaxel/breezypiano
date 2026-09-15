"""Focused tests for the bounded offline orchestration layer."""

from __future__ import annotations

import numpy
import pytest

from breezypiano.pipeline import KeyboardCrop, run_offline_pipeline
from breezypiano.vision.contact import ContactInferenceConfig
from breezypiano.vision.fakes import FakeHandLandmarker
from breezypiano.vision.hands import HandDetection, HandLandmark
from breezypiano.vision.keyboard import KeyAnchor
from breezypiano.vision.video import VideoFrame

from fixtures.synthetic_keyboard import make_keyboard_crop


ANCHOR = KeyAnchor(white_key_index=0, semitone_offset=60)
CONFIG = ContactInferenceConfig(
    hold_window_seconds=1.0,
    minimum_observation_frames=6,
    minimum_contact_frames=4,
    minimum_contact_ratio=0.7,
)


def test_pipeline_calibrates_processes_bounded_frames_and_infers_chord():
    image = make_keyboard_crop()
    detection = _chord_detection()
    frames = tuple(VideoFrame(index, index / 5, image) for index in range(6))
    landmarker = FakeHandLandmarker(default=(detection,))

    result = run_offline_pipeline(
        frames,
        landmarker,
        KeyboardCrop(0, 0, 450, 160),
        midi_anchor=ANCHOR,
        config=CONFIG,
        max_frames=4,
    )

    assert result.diagnostics.calibration_succeeded
    assert result.diagnostics.calibration_failure is None
    assert result.diagnostics.frames_seen == 4
    assert result.diagnostics.frames_processed == 4
    assert result.diagnostics.frames_with_hands == 4
    assert result.diagnostics.detections_seen == 4
    assert len(result.observations) == 4
    assert result.inference.observation_frame_count == 4
    assert result.inference.visually_stable_midi_notes == ()
    assert [timestamp for _, timestamp in landmarker.calls] == [0, 200, 400, 600]


def test_pipeline_translates_full_frame_points_into_nonzero_crop_coordinates():
    image = [[0] * 500 for _ in range(200)]
    keyboard = make_keyboard_crop()
    for y, row in enumerate(keyboard, start=20):
        image[y][25:475] = row
    frames = tuple(VideoFrame(index, index / 5, image) for index in range(6))
    landmarker = FakeHandLandmarker(
        default=(_chord_detection(width=500, height=200, offset=(25, 20)),)
    )

    result = run_offline_pipeline(
        frames,
        landmarker,
        (25, 20, 475, 180),
        midi_anchor=ANCHOR,
        config=CONFIG,
    )

    assert result.geometry is not None
    assert result.inference.visually_stable_midi_notes == (60, 64, 67)
    assert result.inference.chord_candidates[0].label == "C"


def test_pipeline_reports_keyboard_calibration_failure_without_running_landmarker():
    image = [[220] * 450 for _ in range(160)]
    landmarker = FakeHandLandmarker(default=(_chord_detection(),))

    result = run_offline_pipeline(
        (VideoFrame(0, 0.0, image),),
        landmarker,
        (0, 0, 450, 160),
        midi_anchor=ANCHOR,
    )

    assert result.geometry is None
    assert not result.diagnostics.calibration_succeeded
    assert result.diagnostics.calibration_failure is not None
    assert "keyboard" in result.diagnostics.calibration_failure
    assert result.diagnostics.frames_processed == 0
    assert result.observations == ()
    assert result.inference.observation_frame_count == 0
    assert landmarker.calls == []


def test_pipeline_calibrates_an_opencv_style_numpy_frame():
    image = numpy.asarray(make_keyboard_crop(), dtype=numpy.uint8)
    result = run_offline_pipeline(
        (VideoFrame(0, 0.0, image),),
        FakeHandLandmarker(),
        (0, 0, 450, 160),
        midi_anchor=ANCHOR,
    )

    assert result.diagnostics.calibration_succeeded
    assert result.diagnostics.frames_processed == 1


def test_pipeline_rejects_an_anchor_outside_the_calibrated_keyboard():
    frame = VideoFrame(0, 0.0, make_keyboard_crop())

    with pytest.raises(ValueError, match="anchor white key"):
        run_offline_pipeline(
            (frame,),
            FakeHandLandmarker(),
            (0, 0, 450, 160),
            midi_anchor=KeyAnchor(99, 60),
        )


def test_pipeline_reports_when_no_frames_are_decoded():
    result = run_offline_pipeline(
        (),
        FakeHandLandmarker(),
        (0, 0, 450, 160),
        midi_anchor=ANCHOR,
    )

    assert not result.diagnostics.calibration_succeeded
    assert result.diagnostics.calibration_failure == "no video frames were decoded"


def _chord_detection(
    *, width: int = 450, height: int = 160, offset: tuple[int, int] = (0, 0)
) -> HandDetection:
    points = (
        ((offset[0] + 15) / width, (offset[1] + 145) / height),
        ((offset[0] + 75) / width, (offset[1] + 145) / height),
        ((offset[0] + 135) / width, (offset[1] + 145) / height),
        (0.0, 1.0),
        (0.0, 1.0),
    )
    landmarks = [HandLandmark(0.0, 1.0, 0.0) for _ in range(21)]
    for index, (x, y) in zip((4, 8, 12, 16, 20), points):
        landmarks[index] = HandLandmark(x, y, 0.0)
    return HandDetection(tuple(landmarks), handedness="Right", score=1.0)
