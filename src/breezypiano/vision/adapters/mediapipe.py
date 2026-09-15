"""MediaPipe Tasks hand-landmarker adapter.

This module is intentionally isolated from the dependency-free hand contracts.
Importing :mod:`breezypiano.vision.hands` never imports MediaPipe or NumPy.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

from ..hands import HandDetection, HandLandmark, validate_detections


class MediaPipeDependencyError(RuntimeError):
    """Raised when MediaPipe Tasks or its numeric image dependency is missing."""


class MediaPipeModelError(RuntimeError):
    """Raised when the configured hand-landmarker model is unavailable."""


class MediaPipeHandLandmarker:
    """Run MediaPipe's hand-landmarker in image mode for offline frames."""

    def __init__(
        self,
        model_path: str | Path,
        *,
        num_hands: int = 2,
        min_hand_detection_confidence: float = 0.5,
        min_hand_presence_confidence: float = 0.5,
        min_tracking_confidence: float = 0.5,
        input_color: Literal["BGR", "RGB"] = "BGR",
    ) -> None:
        path = Path(model_path)
        if not path.is_file():
            raise MediaPipeModelError(
                f"MediaPipe hand-landmarker model not found: {path}. "
                "Run `uv run python scripts/download_hand_model.py`."
            )
        if not isinstance(num_hands, int) or isinstance(num_hands, bool) or num_hands < 1:
            raise ValueError("num_hands must be a positive integer")
        if input_color not in ("BGR", "RGB"):
            raise ValueError("input_color must be BGR or RGB")
        mp, numpy = _import_dependencies()
        vision = mp.tasks.vision
        options = vision.HandLandmarkerOptions(
            base_options=mp.tasks.BaseOptions(model_asset_path=str(path)),
            running_mode=vision.RunningMode.IMAGE,
            num_hands=num_hands,
            min_hand_detection_confidence=min_hand_detection_confidence,
            min_hand_presence_confidence=min_hand_presence_confidence,
            min_tracking_confidence=min_tracking_confidence,
        )
        self._numpy = numpy
        self._mp = mp
        self._input_color = input_color
        self._landmarker = vision.HandLandmarker.create_from_options(options)

    def detect(self, image: Any, *, timestamp_ms: int = 0) -> tuple[HandDetection, ...]:
        del timestamp_ms  # IMAGE mode does not consume timestamps.
        array = self._numpy.asarray(image)
        if array.ndim != 3 or array.shape[2] != 3:
            raise ValueError("MediaPipe hand detection expects an HxWx3 image")
        if self._input_color == "BGR":
            array = array[:, :, ::-1]
        array = self._numpy.ascontiguousarray(array, dtype=self._numpy.uint8)
        mp_image = self._mp.Image(
            image_format=self._mp.ImageFormat.SRGB,
            data=array,
        )
        result = self._landmarker.detect(mp_image)
        detections = []
        for index, landmarks in enumerate(result.hand_landmarks):
            handedness, score = _handedness(result, index)
            detections.append(
                HandDetection(
                    landmarks=tuple(
                        HandLandmark(
                            x=float(landmark.x),
                            y=float(landmark.y),
                            z=float(landmark.z),
                            visibility=_optional_float(landmark, "visibility"),
                            presence=_optional_float(landmark, "presence"),
                        )
                        for landmark in landmarks
                    ),
                    handedness=handedness,
                    score=score,
                )
            )
        return validate_detections(detections)

    def close(self) -> None:
        close = getattr(self._landmarker, "close", None)
        if close is not None:
            close()

    def __enter__(self) -> "MediaPipeHandLandmarker":
        return self

    def __exit__(self, exc_type: Any, exc_value: Any, traceback: Any) -> None:
        self.close()


def _import_dependencies() -> tuple[Any, Any]:
    try:
        import mediapipe as mp
        import numpy
    except ImportError as exc:
        raise MediaPipeDependencyError(
            "MediaPipe Tasks or NumPy is unavailable. Install the vision extra "
            "with `uv sync --extra vision`."
        ) from exc
    if not hasattr(mp, "tasks"):
        raise MediaPipeDependencyError("installed MediaPipe does not provide the Tasks API")
    return mp, numpy


def _handedness(result: Any, index: int) -> tuple[str | None, float | None]:
    groups = getattr(result, "handedness", ())
    if index >= len(groups) or not groups[index]:
        return None, None
    category = groups[index][0]
    name = getattr(category, "display_name", None) or getattr(category, "category_name", None)
    score = getattr(category, "score", None)
    return (str(name) if name else None), (_optional_float(category, "score") if score is not None else None)


def _optional_float(value: Any, name: str) -> float | None:
    candidate = getattr(value, name, None)
    return None if candidate is None else float(candidate)


__all__ = ["MediaPipeDependencyError", "MediaPipeHandLandmarker", "MediaPipeModelError"]
