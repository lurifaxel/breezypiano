"""Dependency-free contracts for reading prerecorded video frames."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass
from typing import Any, Protocol


@dataclass(frozen=True, slots=True)
class VideoFrame:
    """One decoded video frame and its source timestamp."""

    index: int
    timestamp_seconds: float
    image: Any


@dataclass(frozen=True, slots=True)
class VideoMetadata:
    """Best-effort metadata reported by a video reader."""

    width: int
    height: int
    fps: float
    frame_count: int | None


class VideoReadError(RuntimeError):
    """Raised when a video cannot be opened or decoded."""


class VideoDependencyError(VideoReadError):
    """Raised when the selected video backend is not installed."""


class VideoFrameReader(Protocol):
    """Minimal reader contract used by the production pipeline and tests."""

    @property
    def metadata(self) -> VideoMetadata | None:
        """Return metadata after reading has started, when available."""

    def iter_frames(self, *, max_frames: int | None = None) -> Iterator[VideoFrame]:
        """Yield decoded frames in source order."""


def bounded_frames(
    reader: VideoFrameReader, *, max_frames: int | None = None
) -> Iterator[VideoFrame]:
    """Yield at most ``max_frames`` from any frame reader.

    The helper keeps bounded processing independent of OpenCV and is therefore
    straightforward to exercise with deterministic readers in tests.
    """

    if max_frames is not None and (not isinstance(max_frames, int) or isinstance(max_frames, bool)):
        raise TypeError("max_frames must be an integer or None")
    if max_frames is not None and max_frames < 0:
        raise ValueError("max_frames cannot be negative")
    for index, frame in enumerate(reader.iter_frames(max_frames=max_frames)):
        if max_frames is not None and index >= max_frames:
            break
        yield frame


__all__ = [
    "VideoDependencyError",
    "VideoFrame",
    "VideoFrameReader",
    "VideoMetadata",
    "VideoReadError",
    "bounded_frames",
]
