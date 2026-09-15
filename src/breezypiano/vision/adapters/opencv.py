"""OpenCV video reader adapter.

OpenCV is imported only when a reader is actually used.  Core contracts and
deterministic tests therefore do not require native vision dependencies.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Any

from ..video import VideoDependencyError, VideoFrame, VideoMetadata, VideoReadError


class OpenCVVideoReader:
    """Decode a local video using OpenCV's file backend."""

    def __init__(self, source: str | Path) -> None:
        self.source = Path(source)
        self._metadata: VideoMetadata | None = None

    @property
    def metadata(self) -> VideoMetadata | None:
        return self._metadata

    def iter_frames(self, *, max_frames: int | None = None):
        if max_frames is not None and (not isinstance(max_frames, int) or isinstance(max_frames, bool)):
            raise TypeError("max_frames must be an integer or None")
        if max_frames is not None and max_frames < 0:
            raise ValueError("max_frames cannot be negative")
        if not self.source.is_file():
            raise VideoReadError(f"video file does not exist: {self.source}")
        cv2 = _import_cv2()
        capture = cv2.VideoCapture(str(self.source))
        if not capture.isOpened():
            capture.release()
            raise VideoReadError(f"OpenCV could not open video: {self.source}")
        fps = float(capture.get(cv2.CAP_PROP_FPS) or 0.0)
        frame_count_value = capture.get(cv2.CAP_PROP_FRAME_COUNT)
        frame_count = int(frame_count_value) if frame_count_value and frame_count_value > 0 else None
        self._metadata = VideoMetadata(
            width=int(capture.get(cv2.CAP_PROP_FRAME_WIDTH) or 0),
            height=int(capture.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0),
            fps=fps if math.isfinite(fps) else 0.0,
            frame_count=frame_count,
        )
        try:
            index = 0
            while max_frames is None or index < max_frames:
                ok, image = capture.read()
                if not ok:
                    break
                position_ms = float(capture.get(cv2.CAP_PROP_POS_MSEC) or 0.0)
                timestamp = position_ms / 1000 if math.isfinite(position_ms) and position_ms > 0 else _fallback_timestamp(index, fps)
                yield VideoFrame(index=index, timestamp_seconds=timestamp, image=image)
                index += 1
        finally:
            capture.release()


def _fallback_timestamp(index: int, fps: float) -> float:
    return index / fps if math.isfinite(fps) and fps > 0 else float(index)


def _import_cv2() -> Any:
    try:
        import cv2
    except ImportError as exc:
        raise VideoDependencyError(
            "OpenCV is unavailable. Install the vision extra with "
            "`uv sync --extra vision`."
        ) from exc
    return cv2


__all__ = ["OpenCVVideoReader"]
