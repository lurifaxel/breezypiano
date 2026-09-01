"""Bridge hand-landmarker detections into contact-inference observations.

The bridge keeps MediaPipe's 21-point ordering at the adapter boundary while
exposing only the five fingertip points needed by contact inference.  It has
no third-party dependencies, so frame conversion remains easy to test.
"""

from __future__ import annotations

from collections.abc import Sequence
from math import isfinite

from .contact import FingertipLandmark, FrameObservation, HandLandmarks
from .hands import HandDetection, HandLandmark, validate_detections


# MediaPipe's canonical fingertip landmark indices, in the same order as
# ``HandLandmarks``: thumb, index, middle, ring, and pinky.
MEDIAPIPE_FINGERTIP_INDICES = (4, 8, 12, 16, 20)


def frame_observation_from_detections(
    detections: Sequence[HandDetection],
    image_width: int,
    image_height: int,
    timestamp_seconds: float,
) -> FrameObservation:
    """Convert normalized 21-point detections into one pixel-space frame.

    ``image_width`` and ``image_height`` are positive integer pixel
    dimensions.  Normalized ``x`` and ``y`` values are multiplied by those
    dimensions and retained as floats.  A detection score is copied to every
    fingertip from that hand.  MediaPipe may omit that score, so the
    conservative fallback is ``0.0``; unscored fingertips are consequently
    ignored by the default contact-inference confidence threshold.

    All detections must contain exactly 21 :class:`HandLandmark` values with
    finite normalized coordinates.  Coordinates outside ``[0, 1]`` and
    malformed optional landmark fields are rejected instead of silently
    producing misleading pixel observations.
    """

    _validate_dimension("image_width", image_width)
    _validate_dimension("image_height", image_height)
    _validate_finite("timestamp_seconds", timestamp_seconds)
    validated = validate_detections(detections, landmark_count=21)

    hands = tuple(
        _hand_landmarks_from_detection(
            detection,
            image_width=image_width,
            image_height=image_height,
        )
        for detection in validated
    )
    return FrameObservation(timestamp_seconds, hands)


def _hand_landmarks_from_detection(
    detection: HandDetection, *, image_width: int, image_height: int
) -> HandLandmarks:
    score = detection.score
    if score is None:
        score = 0.0
    _validate_probability("detection.score", score)
    for landmark in detection.landmarks:
        _validate_landmark(landmark)

    fingertips = tuple(
        _pixel_landmark(
            detection.landmarks[index],
            confidence=score,
            image_width=image_width,
            image_height=image_height,
        )
        for index in MEDIAPIPE_FINGERTIP_INDICES
    )
    return HandLandmarks(*fingertips)


def _pixel_landmark(
    landmark: HandLandmark,
    *,
    confidence: float,
    image_width: int,
    image_height: int,
) -> FingertipLandmark:
    return FingertipLandmark(
        x=landmark.x * image_width,
        y=landmark.y * image_height,
        confidence=confidence,
    )


def _validate_landmark(landmark: HandLandmark) -> None:
    _validate_normalized_coordinate("landmark.x", landmark.x)
    _validate_normalized_coordinate("landmark.y", landmark.y)
    _validate_finite("landmark.z", landmark.z)
    _validate_optional_probability("landmark.visibility", landmark.visibility)
    _validate_optional_probability("landmark.presence", landmark.presence)


def _validate_dimension(name: str, value: object) -> None:
    if not isinstance(value, int) or isinstance(value, bool):
        raise TypeError(f"{name} must be a positive integer")
    if value <= 0:
        raise ValueError(f"{name} must be a positive integer")


def _validate_finite(name: str, value: object) -> None:
    if not isinstance(value, (int, float)) or isinstance(value, bool) or not isfinite(value):
        raise TypeError(f"{name} must be a finite number")


def _validate_normalized_coordinate(name: str, value: object) -> None:
    _validate_finite(name, value)
    if not 0 <= value <= 1:
        raise ValueError(f"{name} must be between zero and one")


def _validate_probability(name: str, value: object) -> None:
    _validate_finite(name, value)
    if not 0 <= value <= 1:
        raise ValueError(f"{name} must be between zero and one")


def _validate_optional_probability(name: str, value: object | None) -> None:
    if value is not None:
        _validate_probability(name, value)


__all__ = ["MEDIAPIPE_FINGERTIP_INDICES", "frame_observation_from_detections"]
