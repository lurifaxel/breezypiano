"""Deterministic test doubles for vision adapters."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

from .hands import HandDetection, HandLandmark, validate_detections


class FakeHandLandmarker:
    """Return configured detections and record every call."""

    def __init__(
        self,
        detections_by_timestamp: Mapping[int, tuple[HandDetection, ...]] | None = None,
        *,
        default: tuple[HandDetection, ...] = (),
    ) -> None:
        self._detections = dict(detections_by_timestamp or {})
        self._default = validate_detections(default)
        self.calls: list[tuple[Any, int]] = []

    def detect(self, image: Any, *, timestamp_ms: int = 0) -> tuple[HandDetection, ...]:
        self.calls.append((image, timestamp_ms))
        return validate_detections(self._detections.get(timestamp_ms, self._default))


def fake_hand(*, x: float = 0.5, y: float = 0.5, z: float = 0.0) -> HandDetection:
    """Create a deterministic 21-landmark hand for focused tests."""

    landmarks = tuple(HandLandmark(x=x, y=y, z=z) for _ in range(21))
    return HandDetection(landmarks=landmarks, handedness="Right", score=1.0)


__all__ = ["FakeHandLandmarker", "fake_hand"]
