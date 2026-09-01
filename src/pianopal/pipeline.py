"""Bounded, dependency-free orchestration for offline visual chord analysis."""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from math import isfinite
from typing import Any, TypeAlias

from .vision.contact import (
    ContactInferenceConfig,
    FingertipLandmark,
    FrameObservation,
    HandLandmarks,
    HeldChordInference,
    infer_held_chord,
)
from .vision.hands import HandLandmarker
from .vision.keyboard import KeyAnchor, KeyboardGeometry, detect_keyboard_geometry
from .vision.observation import frame_observation_from_detections
from .vision.video import VideoFrame


Image: TypeAlias = Any
CropRectangle: TypeAlias = tuple[int, int, int, int]


@dataclass(frozen=True, slots=True)
class KeyboardCrop:
    """A full-frame crop rectangle expressed as ``(x0, y0, x1, y1)``."""

    x0: int
    y0: int
    x1: int
    y1: int

    def __post_init__(self) -> None:
        for name, value in (
            ("x0", self.x0),
            ("y0", self.y0),
            ("x1", self.x1),
            ("y1", self.y1),
        ):
            _validate_integer(name, value)
        if self.x0 < 0 or self.y0 < 0:
            raise ValueError("keyboard crop origin cannot be negative")
        if self.x1 <= self.x0 or self.y1 <= self.y0:
            raise ValueError("keyboard crop must have positive width and height")

    @property
    def width(self) -> int:
        return self.x1 - self.x0

    @property
    def height(self) -> int:
        return self.y1 - self.y0


@dataclass(frozen=True, slots=True)
class PipelineDiagnostics:
    """Structured counters and failure details for one pipeline run."""

    calibration_succeeded: bool
    calibration_failure: str | None
    frames_seen: int
    frames_processed: int
    frames_with_hands: int
    detections_seen: int


@dataclass(frozen=True, slots=True)
class OfflinePipelineResult:
    """Keyboard calibration, held-chord inference, and run diagnostics."""

    geometry: KeyboardGeometry | None
    observations: tuple[FrameObservation, ...]
    inference: HeldChordInference
    diagnostics: PipelineDiagnostics


def run_offline_pipeline(
    frames: Iterable[VideoFrame],
    hand_landmarker: HandLandmarker,
    keyboard_crop: KeyboardCrop | CropRectangle,
    *,
    midi_anchor: KeyAnchor,
    config: ContactInferenceConfig | None = None,
    max_frames: int = 300,
) -> OfflinePipelineResult:
    """Calibrate once, process at most ``max_frames``, and infer held chords.

    The first frame calibrates keyboard geometry from ``keyboard_crop``.
    Subsequent frames use the same geometry.  Fingertips are converted from
    full-frame normalized coordinates into crop-relative pixel coordinates.
    Calibration rejection returns a result with a human-readable failure and
    an empty inference rather than silently processing uncalibrated frames.
    """

    _validate_max_frames(max_frames)
    crop = _coerce_crop(keyboard_crop)
    observations: list[FrameObservation] = []
    geometry: KeyboardGeometry | None = None
    calibration_failure: str | None = None
    frames_seen = 0
    frames_processed = 0
    frames_with_hands = 0
    detections_seen = 0
    expected_dimensions: tuple[int, int] | None = None

    for frame in frames:
        if frames_seen >= max_frames:
            break
        frames_seen += 1
        if not isinstance(frame, VideoFrame):
            raise TypeError("frames must contain VideoFrame values")
        image_width, image_height = _image_dimensions(frame.image)
        dimensions = (image_width, image_height)
        if expected_dimensions is None:
            expected_dimensions = dimensions
        elif dimensions != expected_dimensions:
            raise ValueError("all frames must have the same image dimensions")
        if geometry is None and calibration_failure is None:
            try:
                crop_image = _crop_image(frame.image, crop, image_width, image_height)
            except (TypeError, ValueError) as exc:
                calibration_failure = f"keyboard crop is invalid: {exc}"
                break
            calibration = detect_keyboard_geometry(crop_image)
            if not calibration.accepted:
                reason = calibration.rejection_reason or "unknown reason"
                calibration_failure = f"keyboard calibration failed: {reason}"
                break
            geometry = calibration.geometry
            assert geometry is not None
            geometry.map_point(0, 0, anchor=midi_anchor)
        if geometry is None:
            break
        detections = hand_landmarker.detect(
            frame.image,
            timestamp_ms=_timestamp_milliseconds(frame.timestamp_seconds),
        )
        detections_seen += len(detections)
        if detections:
            frames_with_hands += 1
        observation = frame_observation_from_detections(
            detections,
            image_width,
            image_height,
            frame.timestamp_seconds,
        )
        observations.append(_to_crop_coordinates(observation, crop))
        frames_processed += 1

    if geometry is None and calibration_failure is None:
        calibration_failure = "no video frames were decoded"
    inference = (
        infer_held_chord(observations, geometry, midi_anchor=midi_anchor, config=config)
        if geometry is not None
        else _empty_inference()
    )
    return OfflinePipelineResult(
        geometry=geometry,
        observations=tuple(observations),
        inference=inference,
        diagnostics=PipelineDiagnostics(
            calibration_succeeded=geometry is not None,
            calibration_failure=calibration_failure,
            frames_seen=frames_seen,
            frames_processed=frames_processed,
            frames_with_hands=frames_with_hands,
            detections_seen=detections_seen,
        ),
    )


def _coerce_crop(value: KeyboardCrop | CropRectangle) -> KeyboardCrop:
    if isinstance(value, KeyboardCrop):
        return value
    if isinstance(value, (str, bytes)) or not isinstance(value, Sequence) or len(value) != 4:
        raise TypeError("keyboard_crop must be a KeyboardCrop or four-integer rectangle")
    return KeyboardCrop(*value)


def _crop_image(image: Image, crop: KeyboardCrop, width: int, height: int) -> list[Any]:
    if crop.x1 > width or crop.y1 > height:
        raise ValueError("keyboard crop must fit inside each frame")
    try:
        rows = image[crop.y0 : crop.y1]
        slices = [row[crop.x0 : crop.x1] for row in rows]
        result = [
            row.tolist() if callable(getattr(row, "tolist", None)) else list(row)
            for row in slices
        ]
    except (IndexError, TypeError) as exc:
        raise TypeError("frame image must support two-dimensional slicing") from exc
    if len(result) != crop.height or any(len(row) != crop.width for row in result):
        raise ValueError("keyboard crop produced inconsistent image dimensions")
    return result


def _image_dimensions(image: Image) -> tuple[int, int]:
    shape = getattr(image, "shape", None)
    if shape is not None and len(shape) >= 2:
        height, width = shape[:2]
    else:
        if isinstance(image, (str, bytes)) or not isinstance(image, Sequence) or not image:
            raise TypeError("frame image must be a non-empty two-dimensional sequence")
        height = len(image)
        first_row = image[0]
        if isinstance(first_row, (str, bytes)) or not isinstance(first_row, Sequence):
            raise TypeError("frame image rows must be sequences")
        width = len(first_row)
    _validate_dimension("image_width", width)
    _validate_dimension("image_height", height)
    return int(width), int(height)


def _to_crop_coordinates(observation: FrameObservation, crop: KeyboardCrop) -> FrameObservation:
    hands = []
    for hand in observation.hands:
        points = [
            FingertipLandmark(
                x=landmark.x - crop.x0,
                y=landmark.y - crop.y0,
                confidence=landmark.confidence,
            )
            for _, landmark in hand.fingertips()
        ]
        hands.append(HandLandmarks(*points))
    return FrameObservation(observation.timestamp_seconds, tuple(hands))


def _empty_inference() -> HeldChordInference:
    return HeldChordInference((), (), (), 0.0, 0, 0.0)


def _timestamp_milliseconds(timestamp_seconds: float) -> int:
    if (
        not isinstance(timestamp_seconds, (int, float))
        or isinstance(timestamp_seconds, bool)
        or not isfinite(timestamp_seconds)
    ):
        raise TypeError("frame timestamp must be a number")
    return round(timestamp_seconds * 1000)


def _validate_integer(name: str, value: object) -> None:
    if not isinstance(value, int) or isinstance(value, bool):
        raise TypeError(f"{name} must be an integer")


def _validate_dimension(name: str, value: object) -> None:
    _validate_integer(name, value)
    if value <= 0:
        raise ValueError(f"{name} must be positive")


def _validate_max_frames(value: object) -> None:
    _validate_integer("max_frames", value)
    if value < 0:
        raise ValueError("max_frames cannot be negative")


__all__ = [
    "CropRectangle",
    "KeyboardCrop",
    "OfflinePipelineResult",
    "PipelineDiagnostics",
    "run_offline_pipeline",
]
