"""Manual OpenCV perspective rectification for keyboard crops.

Source corners must use this stable image-coordinate order: top-left,
top-right, bottom-right, bottom-left.  This is clockwise on image axes.
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from math import isfinite
from typing import Any, TypeAlias

from ..video import VideoDependencyError


Corner: TypeAlias = tuple[float, float]
SourceCorners: TypeAlias = Sequence[Sequence[int | float]]


@dataclass(frozen=True, slots=True)
class PerspectiveRectification:
    """A rectified BGR frame and both projective transforms."""

    frame: Any
    forward_matrix: Any
    inverse_matrix: Any
    source_corners: tuple[Corner, Corner, Corner, Corner]
    output_width: int
    output_height: int


def rectify_bgr_frame(
    frame: Any,
    source_corners: SourceCorners,
    *,
    output_width: int,
    output_height: int,
) -> PerspectiveRectification:
    """Rectify a BGR frame using four manually selected keyboard corners.

    Corners must be ordered top-left, top-right, bottom-right, bottom-left.
    The result uses the requested output dimensions exactly.
    """

    _validate_dimensions(output_width, output_height)
    frame_width, frame_height = _validate_bgr_frame(frame)
    corners = _validate_corners(source_corners, frame_width, frame_height)
    cv2, numpy = _import_dependencies()
    source = numpy.asarray(corners, dtype=numpy.float32)
    destination = numpy.asarray(
        (
            (0, 0),
            (output_width - 1, 0),
            (output_width - 1, output_height - 1),
            (0, output_height - 1),
        ),
        dtype=numpy.float32,
    )
    forward = cv2.getPerspectiveTransform(source, destination)
    inverse = cv2.getPerspectiveTransform(destination, source)
    rectified = cv2.warpPerspective(frame, forward, (output_width, output_height))
    return PerspectiveRectification(
        frame=rectified,
        forward_matrix=forward,
        inverse_matrix=inverse,
        source_corners=corners,
        output_width=output_width,
        output_height=output_height,
    )


def _validate_bgr_frame(frame: Any) -> tuple[int, int]:
    shape = getattr(frame, "shape", None)
    if shape is None or len(shape) != 3 or shape[2] != 3:
        raise ValueError("frame must be an HxWx3 OpenCV BGR image")
    height, width, _ = shape
    if height < 1 or width < 1:
        raise ValueError("frame dimensions must be positive")
    return int(width), int(height)


def _validate_dimensions(output_width: int, output_height: int) -> None:
    for value, name in ((output_width, "output_width"), (output_height, "output_height")):
        if not isinstance(value, int) or isinstance(value, bool):
            raise TypeError(f"{name} must be an integer")
        if value < 2:
            raise ValueError(f"{name} must be at least two")


def _validate_corners(
    source_corners: SourceCorners, frame_width: int, frame_height: int
) -> tuple[Corner, Corner, Corner, Corner]:
    if isinstance(source_corners, (str, bytes)) or not isinstance(source_corners, Sequence):
        raise TypeError("source_corners must be a sequence of four points")
    if len(source_corners) != 4:
        raise ValueError("source_corners must contain exactly four points")
    points: list[Corner] = []
    for point in source_corners:
        if isinstance(point, (str, bytes)) or not isinstance(point, Sequence) or len(point) != 2:
            raise TypeError("each source corner must contain x and y")
        x, y = point
        if not _is_finite_number(x) or not _is_finite_number(y):
            raise ValueError("source corners must contain finite numbers")
        if not 0 <= x < frame_width or not 0 <= y < frame_height:
            raise ValueError("source corners must lie inside the frame")
        points.append((float(x), float(y)))
    cross_products = tuple(
        _cross(points[index], points[(index + 1) % 4], points[(index + 2) % 4])
        for index in range(4)
    )
    if any(value <= 0 for value in cross_products):
        raise ValueError("source corners must be clockwise and form a convex quadrilateral")
    area = _polygon_area(points)
    if area < 4:
        raise ValueError("source corners form a degenerate quadrilateral")
    return points[0], points[1], points[2], points[3]


def _cross(first: Corner, second: Corner, third: Corner) -> float:
    return (second[0] - first[0]) * (third[1] - second[1]) - (second[1] - first[1]) * (third[0] - second[0])


def _polygon_area(points: Sequence[Corner]) -> float:
    return abs(
        sum(
            points[index][0] * points[(index + 1) % 4][1]
            - points[(index + 1) % 4][0] * points[index][1]
            for index in range(4)
        )
    ) / 2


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


def _is_finite_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value)


__all__ = ["PerspectiveRectification", "rectify_bgr_frame"]
