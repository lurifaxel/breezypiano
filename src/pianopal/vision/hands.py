"""Dependency-free hand landmark data contracts."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any, Protocol


@dataclass(frozen=True, slots=True)
class HandLandmark:
    """A normalized hand landmark in image coordinates."""

    x: float
    y: float
    z: float
    visibility: float | None = None
    presence: float | None = None


@dataclass(frozen=True, slots=True)
class HandDetection:
    """One detected hand and its ordered landmarks."""

    landmarks: tuple[HandLandmark, ...]
    handedness: str | None = None
    score: float | None = None


class HandLandmarker(Protocol):
    """Adapter contract for offline hand landmark detection."""

    def detect(
        self, image: Any, *, timestamp_ms: int = 0
    ) -> tuple[HandDetection, ...]:
        """Return zero or more detections for one image."""


def validate_detections(
    detections: Sequence[HandDetection], *, landmark_count: int | None = 21
) -> tuple[HandDetection, ...]:
    """Validate and freeze adapter output at the production boundary."""

    result = tuple(detections)
    for detection in result:
        if not isinstance(detection, HandDetection):
            raise TypeError("detections must contain HandDetection values")
        if landmark_count is not None and len(detection.landmarks) != landmark_count:
            raise ValueError(f"each hand must contain {landmark_count} landmarks")
        for landmark in detection.landmarks:
            if not isinstance(landmark, HandLandmark):
                raise TypeError("landmarks must contain HandLandmark values")
    return result


__all__ = [
    "HandDetection",
    "HandLandmark",
    "HandLandmarker",
    "validate_detections",
]
