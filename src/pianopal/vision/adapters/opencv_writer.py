"""Lazy OpenCV writer for annotated diagnostic MP4 files."""

from __future__ import annotations

from collections.abc import Sequence
from math import isfinite
from pathlib import Path
from typing import Any, TypeAlias

from ..video import VideoDependencyError


RgbFrame: TypeAlias = Sequence[Sequence[Sequence[int | float]]]


class VideoWriteError(RuntimeError):
    """Raised when an annotated video cannot be created or written."""


class OpenCVAnnotatedVideoWriter:
    """Stream RGB overlay frames into an MP4 file through OpenCV.

    Native dependencies load during construction only.  Each input frame is
    converted and written immediately.  The writer does not retain frames.
    """

    def __init__(
        self,
        destination: str | Path,
        *,
        width: int,
        height: int,
        fps: float,
        codec: str = "mp4v",
        overwrite: bool = False,
    ) -> None:
        _validate_dimensions(width, height)
        _validate_fps(fps)
        _validate_codec(codec)
        if not isinstance(overwrite, bool):
            raise TypeError("overwrite must be a boolean")
        self.destination = Path(destination)
        if self.destination.suffix.lower() != ".mp4":
            raise ValueError("destination must use the .mp4 suffix")
        if self.destination.exists() and not overwrite:
            raise VideoWriteError(f"destination already exists: {self.destination}")
        self.destination.parent.mkdir(parents=True, exist_ok=True)
        cv2, numpy = _import_dependencies()
        writer = cv2.VideoWriter(
            str(self.destination),
            cv2.VideoWriter_fourcc(*codec),
            fps,
            (width, height),
            True,
        )
        if not writer.isOpened():
            writer.release()
            raise VideoWriteError(f"OpenCV could not create video: {self.destination}")
        self.width = width
        self.height = height
        self.fps = float(fps)
        self.codec = codec
        self.frame_count = 0
        self._cv2 = cv2
        self._numpy = numpy
        self._writer: Any | None = writer

    @property
    def closed(self) -> bool:
        """Return whether the native writer has been released."""

        return self._writer is None

    def write_frame(self, frame: RgbFrame) -> None:
        """Convert one RGB nested-list frame and write it immediately."""

        if self._writer is None:
            raise VideoWriteError("cannot write after the video writer is closed")
        bgr_frame = _rgb_frame_to_bgr(frame, self.width, self.height, self._numpy)
        result = self._writer.write(bgr_frame)
        if result is False:
            raise VideoWriteError(f"OpenCV rejected a frame for: {self.destination}")
        self.frame_count += 1

    def close(self) -> None:
        """Release the native writer once.  Repeated calls are safe."""

        writer = self._writer
        if writer is None:
            return
        self._writer = None
        writer.release()

    def __enter__(self) -> "OpenCVAnnotatedVideoWriter":
        return self

    def __exit__(self, exc_type: Any, exc_value: Any, traceback: Any) -> None:
        self.close()


def _rgb_frame_to_bgr(frame: RgbFrame, width: int, height: int, numpy: Any) -> Any:
    if isinstance(frame, (str, bytes)) or not isinstance(frame, Sequence):
        raise TypeError("frame must be a sequence of RGB rows")
    if len(frame) != height:
        raise ValueError(f"frame height must be {height}")
    converted_rows: list[list[tuple[int, int, int]]] = []
    for row in frame:
        if isinstance(row, (str, bytes)) or not isinstance(row, Sequence):
            raise TypeError("frame rows must be RGB sequences")
        if len(row) != width:
            raise ValueError(f"frame width must be {width}")
        converted_rows.append([_rgb_pixel(pixel) for pixel in row])
    rgb_array = numpy.asarray(converted_rows, dtype=numpy.uint8)
    return numpy.ascontiguousarray(rgb_array[:, :, ::-1])


def _rgb_pixel(pixel: Sequence[int | float]) -> tuple[int, int, int]:
    if isinstance(pixel, (str, bytes)) or not isinstance(pixel, Sequence):
        raise TypeError("frame pixels must be RGB-like sequences")
    if len(pixel) < 3:
        raise ValueError("frame pixels must include three colour channels")
    channels = tuple(pixel[:3])
    if not all(_is_finite_number(channel) for channel in channels):
        raise TypeError("frame colour channels must be finite numbers")
    return tuple(_clamp_channel(channel) for channel in channels)  # type: ignore[return-value]


def _validate_dimensions(width: int, height: int) -> None:
    for value, name in ((width, "width"), (height, "height")):
        if not isinstance(value, int) or isinstance(value, bool):
            raise TypeError(f"{name} must be an integer")
        if value < 1:
            raise ValueError(f"{name} must be positive")


def _validate_fps(fps: float) -> None:
    if not _is_finite_number(fps):
        raise TypeError("fps must be a finite number")
    if fps <= 0:
        raise ValueError("fps must be positive")


def _validate_codec(codec: str) -> None:
    if not isinstance(codec, str):
        raise TypeError("codec must be a string")
    if len(codec) != 4 or not codec.isascii():
        raise ValueError("codec must contain four ASCII characters")


def _import_dependencies() -> tuple[Any, Any]:
    try:
        import cv2
        import numpy
    except ImportError as exc:
        raise VideoDependencyError(
            "OpenCV or NumPy is unavailable. Install the vision extra with "
            "`uv sync --extra vision`."
        ) from exc
    return cv2, numpy


def _clamp_channel(value: int | float) -> int:
    return max(0, min(255, round(value)))


def _is_finite_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value)


__all__ = ["OpenCVAnnotatedVideoWriter", "VideoWriteError"]
