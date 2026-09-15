"""Deterministic tests for frame and hand-landmark contracts."""

from __future__ import annotations

from dataclasses import dataclass

import pytest

from breezypiano.vision.adapters.mediapipe import (
    MediaPipeHandLandmarker,
    MediaPipeModelError,
)
from breezypiano.vision.fakes import FakeHandLandmarker, fake_hand
from breezypiano.vision.hands import HandDetection, HandLandmark, validate_detections
from breezypiano.vision.adapters.mediapipe import MediaPipeHandLandmarker, MediaPipeModelError
from breezypiano.vision.video import VideoFrame, VideoMetadata, bounded_frames


@dataclass
class FakeReader:
    frames: tuple[VideoFrame, ...]
    _metadata: VideoMetadata | None = None

    @property
    def metadata(self) -> VideoMetadata | None:
        return self._metadata

    def iter_frames(self, *, max_frames: int | None = None):
        yield from self.frames[:max_frames]


def test_bounded_frames_preserves_order_and_limit():
    frames = tuple(VideoFrame(i, i / 30, f"image-{i}") for i in range(4))
    reader = FakeReader(frames, VideoMetadata(640, 480, 30.0, 4))

    assert list(bounded_frames(reader, max_frames=2)) == list(frames[:2])
    assert reader.metadata == VideoMetadata(640, 480, 30.0, 4)


@pytest.mark.parametrize("limit", [-1, True, 1.5, "2"])
def test_bounded_frames_rejects_invalid_limits(limit):
    with pytest.raises((TypeError, ValueError)):
        list(bounded_frames(FakeReader(()), max_frames=limit))


def test_fake_landmarker_returns_timestamp_specific_detection_and_records_calls():
    right_hand = fake_hand(x=0.25)
    left_hand = fake_hand(x=0.75)
    landmarker = FakeHandLandmarker({100: (right_hand,)}, default=(left_hand,))

    assert landmarker.detect("first", timestamp_ms=100) == (right_hand,)
    assert landmarker.detect("second", timestamp_ms=200) == (left_hand,)
    assert landmarker.calls == [("first", 100), ("second", 200)]


def test_landmark_contract_is_immutable_and_validated():
    detection = fake_hand()
    assert validate_detections((detection,)) == (detection,)
    assert detection.landmarks[0] == HandLandmark(0.5, 0.5, 0.0)
    with pytest.raises(ValueError, match="21 landmarks"):
        validate_detections(
            (HandDetection(landmarks=(HandLandmark(0.1, 0.2, 0.0),)),)
        )


def test_mediapipe_adapter_rejects_a_missing_model(tmp_path):
    with pytest.raises(MediaPipeModelError, match="model not found"):
        MediaPipeHandLandmarker(tmp_path / "missing.task")


def test_mediapipe_adapter_reports_missing_model_before_optional_import():
    with pytest.raises(MediaPipeModelError, match="model not found"):
        MediaPipeHandLandmarker("/tmp/breezypiano-no-such-model.task")
