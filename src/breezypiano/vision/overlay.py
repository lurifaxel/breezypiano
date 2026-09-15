"""Dependency-free diagnostic overlay rendering for keyboard analysis."""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from math import isfinite
from typing import TypeAlias

from .contact import FrameObservation, VisualKeyEvidence
from .keyboard import KeyboardGeometry


RgbPixel: TypeAlias = tuple[int, int, int]
RgbFrame: TypeAlias = Sequence[Sequence[Sequence[int | float]]]

_BOUNDARY_COLOR: RgbPixel = (64, 172, 255)
_BLACK_KEY_COLOR: RgbPixel = (190, 112, 255)
_FINGERTIP_COLOR: RgbPixel = (255, 72, 72)
_LABEL_COLOR: RgbPixel = (34, 208, 144)
_LABEL_TEXT_COLOR: RgbPixel = (255, 255, 255)

_FONT_5X7: dict[str, tuple[str, ...]] = {
    "0": ("01110", "10001", "10011", "10101", "11001", "10001", "01110"),
    "1": ("00100", "01100", "00100", "00100", "00100", "00100", "01110"),
    "2": ("01110", "10001", "00001", "00010", "00100", "01000", "11111"),
    "3": ("11110", "00001", "00001", "01110", "00001", "00001", "11110"),
    "4": ("00010", "00110", "01010", "10010", "11111", "00010", "00010"),
    "5": ("11111", "10000", "10000", "11110", "00001", "00001", "11110"),
    "6": ("00110", "01000", "10000", "11110", "10001", "10001", "01110"),
    "7": ("11111", "00001", "00010", "00100", "01000", "01000", "01000"),
    "8": ("01110", "10001", "10001", "01110", "10001", "10001", "01110"),
    "9": ("01110", "10001", "10001", "01111", "00001", "00010", "01100"),
    "A": ("01110", "10001", "10001", "11111", "10001", "10001", "10001"),
    "B": ("11110", "10001", "10001", "11110", "10001", "10001", "11110"),
    "C": ("01111", "10000", "10000", "10000", "10000", "10000", "01111"),
    "D": ("11110", "10001", "10001", "10001", "10001", "10001", "11110"),
    "E": ("11111", "10000", "10000", "11110", "10000", "10000", "11111"),
    "F": ("11111", "10000", "10000", "11110", "10000", "10000", "10000"),
    "G": ("01111", "10000", "10000", "10111", "10001", "10001", "01111"),
    "H": ("10001", "10001", "10001", "11111", "10001", "10001", "10001"),
    "I": ("11111", "00100", "00100", "00100", "00100", "00100", "11111"),
    "J": ("00111", "00010", "00010", "00010", "10010", "10010", "01100"),
    "K": ("10001", "10010", "10100", "11000", "10100", "10010", "10001"),
    "L": ("10000", "10000", "10000", "10000", "10000", "10000", "11111"),
    "M": ("10001", "11011", "10101", "10101", "10001", "10001", "10001"),
    "N": ("10001", "11001", "10101", "10011", "10001", "10001", "10001"),
    "O": ("01110", "10001", "10001", "10001", "10001", "10001", "01110"),
    "P": ("11110", "10001", "10001", "11110", "10000", "10000", "10000"),
    "Q": ("01110", "10001", "10001", "10001", "10101", "10010", "01101"),
    "R": ("11110", "10001", "10001", "11110", "10100", "10010", "10001"),
    "S": ("01111", "10000", "10000", "01110", "00001", "00001", "11110"),
    "T": ("11111", "00100", "00100", "00100", "00100", "00100", "00100"),
    "U": ("10001", "10001", "10001", "10001", "10001", "10001", "01110"),
    "V": ("10001", "10001", "10001", "10001", "10001", "01010", "00100"),
    "W": ("10001", "10001", "10001", "10101", "10101", "11011", "10001"),
    "X": ("10001", "10001", "01010", "00100", "01010", "10001", "10001"),
    "Y": ("10001", "10001", "01010", "00100", "00100", "00100", "00100"),
    "Z": ("11111", "00001", "00010", "00100", "01000", "10000", "11111"),
    "#": ("01010", "11111", "01010", "01010", "11111", "01010", "00000"),
    "/": ("00001", "00010", "00100", "01000", "10000", "00000", "00000"),
    "?": ("01110", "10001", "00001", "00010", "00100", "00000", "00100"),
}


@dataclass(frozen=True, slots=True)
class OverlayMetadata:
    """Facts about the pixels rendered into an overlay frame."""

    keyboard_boundary_count: int
    black_key_count: int
    fingertip_count: int
    ignored_fingertip_count: int
    key_evidence_count: int
    ignored_key_evidence_count: int
    chord_label: str | None
    label_rectangle: tuple[int, int, int, int] | None


@dataclass(frozen=True, slots=True)
class OverlayResult:
    """A copied RGB frame and structured overlay metadata."""

    image: list[list[RgbPixel]]
    metadata: OverlayMetadata


def render_diagnostic_overlay(
    frame: RgbFrame,
    geometry: KeyboardGeometry,
    *,
    observation: FrameObservation | None = None,
    key_evidence: Iterable[VisualKeyEvidence] = (),
    chord_label: str | None = None,
) -> OverlayResult:
    """Render keyboard, fingertip, key, and chord diagnostics.

    The function returns a new RGB frame.  Invalid observations are ignored
    and counted in metadata, so one bad observation cannot hide diagnostics.
    """

    image = _copy_rgb_frame(frame)
    height = len(image)
    width = len(image[0])
    _validate_geometry(geometry, width, height)
    if chord_label is not None and not isinstance(chord_label, str):
        raise TypeError("chord_label must be a string or None")

    for boundary in geometry.white_key_boundaries:
        _draw_vertical_line(image, round(boundary), _BOUNDARY_COLOR)
    for rectangle in geometry.black_key_rectangles:
        _draw_rectangle_outline(image, rectangle.x0, rectangle.y0, rectangle.x1, rectangle.y1, _BLACK_KEY_COLOR)

    rendered_evidence, ignored_evidence = _draw_key_evidence(image, geometry, key_evidence)
    fingertips = _fingertips(observation)
    rendered_fingertips, ignored_fingertips = _draw_fingertips(image, fingertips)
    label_rectangle = _draw_label_indicator(image, chord_label)
    metadata = OverlayMetadata(
        keyboard_boundary_count=len(geometry.white_key_boundaries),
        black_key_count=len(geometry.black_key_rectangles),
        fingertip_count=rendered_fingertips,
        ignored_fingertip_count=ignored_fingertips,
        key_evidence_count=rendered_evidence,
        ignored_key_evidence_count=ignored_evidence,
        chord_label=chord_label,
        label_rectangle=label_rectangle,
    )
    return OverlayResult(image=image, metadata=metadata)


def _copy_rgb_frame(frame: RgbFrame) -> list[list[RgbPixel]]:
    if isinstance(frame, (str, bytes)) or not isinstance(frame, Sequence):
        raise TypeError("frame must be a sequence of RGB rows")
    if not frame:
        raise ValueError("frame must not be empty")
    width: int | None = None
    image: list[list[RgbPixel]] = []
    for row in frame:
        if isinstance(row, (str, bytes)) or not isinstance(row, Sequence):
            raise TypeError("frame rows must be RGB sequences")
        if width is None:
            width = len(row)
            if width == 0:
                raise ValueError("frame rows must not be empty")
        elif len(row) != width:
            raise ValueError("frame rows must have equal widths")
        image.append([_to_rgb(pixel) for pixel in row])
    return image


def _to_rgb(pixel: Sequence[int | float]) -> RgbPixel:
    if isinstance(pixel, (str, bytes)) or not isinstance(pixel, Sequence):
        raise TypeError("frame pixels must be RGB-like sequences")
    if len(pixel) < 3:
        raise ValueError("frame pixels must include three colour channels")
    channels = tuple(pixel[:3])
    if not all(_is_finite_number(value) for value in channels):
        raise TypeError("frame colour channels must be finite numbers")
    return tuple(_clamp_channel(value) for value in channels)  # type: ignore[return-value]


def _validate_geometry(geometry: KeyboardGeometry, width: int, height: int) -> None:
    if not isinstance(geometry, KeyboardGeometry):
        raise TypeError("geometry must be a KeyboardGeometry")
    if geometry.image_width != width or geometry.image_height != height:
        raise ValueError("geometry dimensions must match the frame dimensions")


def _draw_key_evidence(
    image: list[list[RgbPixel]],
    geometry: KeyboardGeometry,
    evidence: Iterable[VisualKeyEvidence],
) -> tuple[int, int]:
    rendered = 0
    ignored = 0
    try:
        items = tuple(evidence)
    except TypeError as exc:
        raise TypeError("key_evidence must be iterable") from exc
    for item in items:
        if not _valid_evidence(item, geometry):
            ignored += 1
            continue
        assert isinstance(item, VisualKeyEvidence)
        x0, y0, x1, y1 = _evidence_rectangle(item, geometry)
        color = _evidence_color(item.mean_landmark_confidence)
        _blend_rectangle(image, x0, y0, x1, y1, color, alpha=0.32)
        _draw_rectangle_outline(image, x0, y0, x1, y1, color)
        rendered += 1
    return rendered, ignored


def _fingertips(observation: FrameObservation | None) -> tuple[object, ...]:
    if observation is None:
        return ()
    if not isinstance(observation, FrameObservation):
        raise TypeError("observation must be a FrameObservation or None")
    return tuple(tip for hand in observation.hands for _, tip in hand.fingertips())


def _draw_fingertips(
    image: list[list[RgbPixel]], fingertips: Iterable[object]
) -> tuple[int, int]:
    rendered = 0
    ignored = 0
    try:
        observations = tuple(fingertips)
    except TypeError as exc:
        raise TypeError("fingertips must be iterable") from exc
    height = len(image)
    width = len(image[0])
    for observation in observations:
        if not _valid_fingertip(observation, width, height):
            ignored += 1
            continue
        assert hasattr(observation, "confidence")
        radius = 2 if observation.confidence < 0.67 else 3
        _draw_circle(image, round(observation.x), round(observation.y), radius, _FINGERTIP_COLOR)
        rendered += 1
    return rendered, ignored


def _draw_label_indicator(
    image: list[list[RgbPixel]], chord_label: str | None
) -> tuple[int, int, int, int] | None:
    if chord_label is None:
        return None
    height = len(image)
    width = len(image[0])
    indicator_width = min(max(12, len(chord_label) * 5 + 8), max(1, width - 8))
    indicator_height = min(9, max(1, height - 8))
    rectangle = (4, 4, 4 + indicator_width, 4 + indicator_height)
    _blend_rectangle(image, *rectangle, _LABEL_COLOR, alpha=0.78)
    _draw_rectangle_outline(image, *rectangle, _LABEL_COLOR)
    _draw_label_text(image, chord_label, rectangle)
    return rectangle


def _draw_label_text(
    image: list[list[RgbPixel]], label: str, rectangle: tuple[int, int, int, int]
) -> None:
    """Draw compact 5×7 glyphs, clipping every pixel to the label rectangle."""

    left, top, right, bottom = rectangle
    for character_index, character in enumerate(label):
        glyph = _FONT_5X7.get(character, _FONT_5X7.get(character.upper(), _FONT_5X7["?"]))
        origin_x = left + 2 + character_index * 5
        origin_y = top + 1
        for row_index, row in enumerate(glyph):
            for column_index, pixel in enumerate(row):
                x = origin_x + column_index
                y = origin_y + row_index
                if pixel == "1" and left <= x < right and top <= y < bottom:
                    if 0 <= y < len(image) and 0 <= x < len(image[0]):
                        image[y][x] = _LABEL_TEXT_COLOR


def _valid_evidence(item: object, geometry: KeyboardGeometry) -> bool:
    if not isinstance(item, VisualKeyEvidence):
        return False
    if item.key.kind not in {"white", "black"}:
        return False
    if not _is_plain_int(item.key.key_index):
        return False
    if not _is_finite_number(item.mean_landmark_confidence):
        return False
    if not 0 <= item.mean_landmark_confidence <= 1:
        return False
    limit = geometry.white_key_count if item.key.kind == "white" else len(geometry.black_key_rectangles)
    return 0 <= item.key.key_index < limit


def _valid_fingertip(observation: object, width: int, height: int) -> bool:
    if not all(hasattr(observation, field) for field in ("x", "y", "confidence")):
        return False
    if not all(_is_finite_number(value) for value in (observation.x, observation.y, observation.confidence)):
        return False
    return 0 <= observation.x < width and 0 <= observation.y < height and 0 <= observation.confidence <= 1


def _evidence_rectangle(
    item: VisualKeyEvidence, geometry: KeyboardGeometry
) -> tuple[float, float, float, float]:
    if item.key.kind == "black":
        rectangle = geometry.black_key_rectangles[item.key.key_index]
        return rectangle.x0, rectangle.y0, rectangle.x1, rectangle.y1
    return (
        geometry.white_key_boundaries[item.key.key_index],
        0,
        geometry.white_key_boundaries[item.key.key_index + 1],
        geometry.image_height,
    )


def _evidence_color(confidence: float) -> RgbPixel:
    return (255, round(96 + confidence * 159), 24)


def _draw_vertical_line(image: list[list[RgbPixel]], x: int, color: RgbPixel) -> None:
    if not 0 <= x < len(image[0]):
        return
    for row in image:
        row[x] = color


def _draw_rectangle_outline(
    image: list[list[RgbPixel]], x0: float, y0: float, x1: float, y1: float, color: RgbPixel
) -> None:
    left, top, right, bottom = _clamped_rectangle(image, x0, y0, x1, y1)
    for x in range(left, right):
        image[top][x] = color
        image[bottom - 1][x] = color
    for y in range(top, bottom):
        image[y][left] = color
        image[y][right - 1] = color


def _blend_rectangle(
    image: list[list[RgbPixel]], x0: float, y0: float, x1: float, y1: float, color: RgbPixel, *, alpha: float
) -> None:
    left, top, right, bottom = _clamped_rectangle(image, x0, y0, x1, y1)
    for y in range(top, bottom):
        for x in range(left, right):
            image[y][x] = _blend(image[y][x], color, alpha)


def _draw_circle(image: list[list[RgbPixel]], center_x: int, center_y: int, radius: int, color: RgbPixel) -> None:
    height = len(image)
    width = len(image[0])
    for y in range(center_y - radius, center_y + radius + 1):
        for x in range(center_x - radius, center_x + radius + 1):
            if not 0 <= x < width or not 0 <= y < height:
                continue
            if (x - center_x) ** 2 + (y - center_y) ** 2 <= radius**2:
                image[y][x] = color


def _clamped_rectangle(
    image: list[list[RgbPixel]], x0: float, y0: float, x1: float, y1: float
) -> tuple[int, int, int, int]:
    width = len(image[0])
    height = len(image)
    left = max(0, min(width - 1, round(x0)))
    top = max(0, min(height - 1, round(y0)))
    right = max(left + 1, min(width, round(x1)))
    bottom = max(top + 1, min(height, round(y1)))
    return left, top, right, bottom


def _blend(base: RgbPixel, color: RgbPixel, alpha: float) -> RgbPixel:
    return tuple(round(channel * (1 - alpha) + target * alpha) for channel, target in zip(base, color))  # type: ignore[return-value]


def _clamp_channel(value: int | float) -> int:
    return max(0, min(255, round(value)))


def _is_plain_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_finite_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and isfinite(value)
