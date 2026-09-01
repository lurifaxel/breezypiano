"""Deterministic keyboard geometry detection for rectified grayscale crops.

The detector needs a nearly top-down crop.  It deliberately rejects scenes
without regular white-key separators and repeating black-key groups.
"""

from __future__ import annotations

from bisect import bisect_right
from collections import deque
from collections.abc import Sequence
from dataclasses import dataclass
from statistics import median
from typing import TypeAlias


Pixel: TypeAlias = int | float | Sequence[int | float]
GrayImage: TypeAlias = Sequence[Sequence[Pixel]]

_BLACK_PATTERN = (True, True, False, True, True, True, False)


@dataclass(frozen=True, slots=True)
class BlackKeyRectangle:
    """A detected black-key rectangle in image coordinates."""

    x0: float
    y0: float
    x1: float
    y1: float

    @property
    def center_x(self) -> float:
        """Return the horizontal centre."""

        return (self.x0 + self.x1) / 2

    def contains(self, x: float, y: float) -> bool:
        """Return whether an image coordinate is inside this rectangle."""

        return self.x0 <= x < self.x1 and self.y0 <= y < self.y1


@dataclass(frozen=True, slots=True)
class KeyAnchor:
    """Assign a semitone offset to one detected white key.

    The offset may be any integer.  Use zero when callers need relative
    semitone offsets only.
    """

    white_key_index: int
    semitone_offset: int


@dataclass(frozen=True, slots=True)
class KeyMapping:
    """A keyboard key selected by an image coordinate."""

    kind: str
    key_index: int
    semitone_offset: int


@dataclass(frozen=True, slots=True)
class KeyboardGeometry:
    """Detected key geometry before pitch names are assigned.

    ``white_key_boundaries`` includes both crop edges.  ``black_between``
    identifies each boundary that carries a black key.  A caller supplies
    ``KeyAnchor`` to convert this relative structure into semitone offsets.
    """

    image_width: int
    image_height: int
    white_key_boundaries: tuple[float, ...]
    black_key_rectangles: tuple[BlackKeyRectangle, ...]
    black_between: tuple[bool, ...]
    black_key_groups: tuple[tuple[int, ...], ...]

    @property
    def white_key_count(self) -> int:
        """Return the number of visible white keys."""

        return len(self.white_key_boundaries) - 1

    def map_point(self, x: float, y: float, *, anchor: KeyAnchor) -> KeyMapping | None:
        """Map a point to a key using an explicit white-key anchor.

        Black keys take precedence where their rectangles overlap white keys.
        ``None`` means that the point falls outside the detected keyboard.
        """

        self._validate_anchor(anchor)
        if not _is_finite_number(x) or not _is_finite_number(y):
            raise TypeError("x and y must be finite numbers")
        if not 0 <= x < self.image_width or not 0 <= y < self.image_height:
            return None

        white_offsets = self._white_offsets(anchor)
        for black_index, rectangle in enumerate(self.black_key_rectangles):
            if rectangle.contains(x, y):
                boundary_index = self._black_boundary_index(rectangle.center_x)
                return KeyMapping(
                    kind="black",
                    key_index=black_index,
                    semitone_offset=white_offsets[boundary_index - 1] + 1,
                )

        white_index = bisect_right(self.white_key_boundaries, x) - 1
        if not 0 <= white_index < self.white_key_count:
            return None
        return KeyMapping(
            kind="white",
            key_index=white_index,
            semitone_offset=white_offsets[white_index],
        )

    def _validate_anchor(self, anchor: KeyAnchor) -> None:
        if not isinstance(anchor, KeyAnchor):
            raise TypeError("anchor must be a KeyAnchor")
        if not _is_plain_int(anchor.white_key_index):
            raise TypeError("anchor.white_key_index must be an integer")
        if not _is_plain_int(anchor.semitone_offset):
            raise TypeError("anchor.semitone_offset must be an integer")
        if not 0 <= anchor.white_key_index < self.white_key_count:
            raise ValueError("anchor white key is outside the detected keyboard")

    def _white_offsets(self, anchor: KeyAnchor) -> tuple[int, ...]:
        offsets = [0]
        for has_black_key in self.black_between:
            offsets.append(offsets[-1] + (2 if has_black_key else 1))
        anchor_value = offsets[anchor.white_key_index]
        return tuple(value - anchor_value + anchor.semitone_offset for value in offsets)

    def _black_boundary_index(self, center_x: float) -> int:
        return min(
            range(1, len(self.white_key_boundaries) - 1),
            key=lambda index: abs(self.white_key_boundaries[index] - center_x),
        )


@dataclass(frozen=True, slots=True)
class KeyboardDetection:
    """A successful geometry result or an explainable rejection."""

    geometry: KeyboardGeometry | None
    confidence: float
    rejection_reason: str | None
    diagnostics: tuple[tuple[str, float], ...]

    @property
    def accepted(self) -> bool:
        """Return whether the detector accepted the crop."""

        return self.geometry is not None


def detect_keyboard_geometry(image: GrayImage) -> KeyboardDetection:
    """Detect keyboard geometry from a top-down or rectified crop.

    Input rows may contain grayscale values or RGB-like numeric sequences.
    The function returns a rejection result for malformed or unsuitable crops.
    """

    rows, failure = _normalise_image(image)
    if failure is not None:
        return _rejected(failure)
    assert rows is not None
    height = len(rows)
    width = len(rows[0])
    values = [value for row in rows for value in row]
    low = _percentile(values, 0.05)
    high = _percentile(values, 0.95)
    contrast = high - low
    if contrast < 48:
        return _rejected("image contrast is too low", contrast=contrast)

    threshold = low + contrast * 0.45
    components = _dark_components(rows, threshold)
    rectangles = _black_key_rectangles(components, width, height)
    if len(rectangles) < 5:
        return _rejected(
            "fewer than five black-key rectangles were detected",
            contrast=contrast,
            black_key_count=float(len(rectangles)),
        )

    boundaries, boundary_regularity = _white_key_boundaries(rows, threshold)
    if len(boundaries) < 8:
        return _rejected(
            "fewer than eight white-key boundaries were detected",
            contrast=contrast,
            black_key_count=float(len(rectangles)),
            boundary_count=float(len(boundaries)),
        )

    white_width = median(
        boundaries[index + 1] - boundaries[index]
        for index in range(len(boundaries) - 1)
    )
    black_between, association_score = _associate_black_keys(rectangles, boundaries, white_width)
    if association_score < 0.9:
        return _rejected(
            "black keys do not align with white-key boundaries",
            contrast=contrast,
            black_key_count=float(len(rectangles)),
            association_score=association_score,
        )

    pattern_score = _best_pattern_score(black_between)
    groups = _black_groups(black_between)
    group_lengths = {len(group) for group in groups}
    if pattern_score < 0.9 or not {2, 3}.issubset(group_lengths):
        return _rejected(
            "black keys do not form repeating two-and-three groups",
            contrast=contrast,
            pattern_score=pattern_score,
            group_count=float(len(groups)),
        )

    shape_score = _rectangle_shape_score(rectangles)
    coverage_score = min(1.0, (len(boundaries) - 1) / 14)
    confidence = (
        0.35 * pattern_score
        + 0.30 * boundary_regularity
        + 0.20 * shape_score
        + 0.15 * coverage_score
    )
    diagnostics = (
        ("association_score", association_score),
        ("boundary_regularity", boundary_regularity),
        ("contrast", contrast),
        ("coverage_score", coverage_score),
        ("pattern_score", pattern_score),
        ("shape_score", shape_score),
    )
    if confidence < 0.8:
        return KeyboardDetection(
            geometry=None,
            confidence=confidence,
            rejection_reason="keyboard evidence is below the acceptance threshold",
            diagnostics=diagnostics,
        )

    geometry = KeyboardGeometry(
        image_width=width,
        image_height=height,
        white_key_boundaries=tuple(float(value) for value in boundaries),
        black_key_rectangles=tuple(rectangles),
        black_between=black_between,
        black_key_groups=groups,
    )
    return KeyboardDetection(
        geometry=geometry,
        confidence=confidence,
        rejection_reason=None,
        diagnostics=diagnostics,
    )


def _normalise_image(image: GrayImage) -> tuple[list[list[float]] | None, str | None]:
    if isinstance(image, (str, bytes)) or not isinstance(image, Sequence):
        return None, "image must be a sequence of rows"
    if len(image) < 80:
        return None, "image must be at least 80 pixels high"
    rows: list[list[float]] = []
    expected_width: int | None = None
    for row in image:
        if isinstance(row, (str, bytes)) or not isinstance(row, Sequence):
            return None, "every image row must be a sequence"
        if expected_width is None:
            expected_width = len(row)
            if expected_width < 160:
                return None, "image must be at least 160 pixels wide"
        elif len(row) != expected_width:
            return None, "image rows must have equal widths"
        output_row: list[float] = []
        for pixel in row:
            value = _pixel_value(pixel)
            if value is None:
                return None, "image pixels must be finite numeric values"
            output_row.append(value)
        rows.append(output_row)
    return rows, None


def _pixel_value(pixel: Pixel) -> float | None:
    if _is_finite_number(pixel):
        return float(pixel)
    if isinstance(pixel, (str, bytes)) or not isinstance(pixel, Sequence):
        return None
    if not 1 <= len(pixel) <= 4:
        return None
    values = tuple(pixel[:3])
    if not all(_is_finite_number(value) for value in values):
        return None
    return sum(float(value) for value in values) / len(values)


def _dark_components(rows: list[list[float]], threshold: float) -> list[tuple[int, int, int, int, int]]:
    height = len(rows)
    width = len(rows[0])
    visited = [[False] * width for _ in range(height)]
    components: list[tuple[int, int, int, int, int]] = []
    for start_y in range(height):
        for start_x in range(width):
            if visited[start_y][start_x] or rows[start_y][start_x] > threshold:
                continue
            visited[start_y][start_x] = True
            queue = deque([(start_x, start_y)])
            min_x = max_x = start_x
            min_y = max_y = start_y
            area = 0
            while queue:
                x, y = queue.popleft()
                area += 1
                min_x = min(min_x, x)
                max_x = max(max_x, x)
                min_y = min(min_y, y)
                max_y = max(max_y, y)
                for next_x, next_y in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if not 0 <= next_x < width or not 0 <= next_y < height:
                        continue
                    if visited[next_y][next_x] or rows[next_y][next_x] > threshold:
                        continue
                    visited[next_y][next_x] = True
                    queue.append((next_x, next_y))
            components.append((min_x, min_y, max_x + 1, max_y + 1, area))
    return components


def _black_key_rectangles(
    components: list[tuple[int, int, int, int, int]], width: int, height: int
) -> list[BlackKeyRectangle]:
    rectangles: list[BlackKeyRectangle] = []
    for x0, y0, x1, y1, area in components:
        component_width = x1 - x0
        component_height = y1 - y0
        density = area / (component_width * component_height)
        if x0 == 0 or x1 == width:
            continue
        if y0 > height * 0.35:
            continue
        if not height * 0.25 <= component_height <= height * 0.75:
            continue
        if not max(3, width * 0.006) <= component_width <= width * 0.12:
            continue
        if component_height / component_width < 1.1 or density < 0.8:
            continue
        rectangles.append(BlackKeyRectangle(x0, y0, x1, y1))
    return sorted(rectangles, key=lambda rectangle: rectangle.center_x)


def _white_key_boundaries(rows: list[list[float]], threshold: float) -> tuple[list[float], float]:
    height = len(rows)
    width = len(rows[0])
    start_y = int(height * 0.7)
    sample_height = height - start_y
    columns = [
        sum(rows[y][x] <= threshold for y in range(start_y, height)) / sample_height
        for x in range(width)
    ]
    runs: list[tuple[int, int]] = []
    run_start: int | None = None
    for x, darkness in enumerate(columns):
        if darkness >= 0.6 and run_start is None:
            run_start = x
        if darkness < 0.6 and run_start is not None:
            runs.append((run_start, x))
            run_start = None
    if run_start is not None:
        runs.append((run_start, width))
    centers = [(start + end - 1) / 2 for start, end in runs if end - start <= width * 0.04]
    if len(centers) < 2:
        return [], 0.0
    gaps = [centers[index + 1] - centers[index] for index in range(len(centers) - 1)]
    key_width = median(gaps)
    if key_width <= 0:
        return [], 0.0
    regular_gaps = [gap for gap in gaps if 0.72 * key_width <= gap <= 1.28 * key_width]
    regularity = len(regular_gaps) / len(gaps)
    if regularity < 0.8:
        return centers, regularity
    return centers, 1 - min(1.0, sum(abs(gap - key_width) for gap in gaps) / (len(gaps) * key_width))


def _associate_black_keys(
    rectangles: list[BlackKeyRectangle], boundaries: list[float], key_width: float
) -> tuple[tuple[bool, ...], float]:
    black_between = [False] * (len(boundaries) - 1)
    associated = 0
    for rectangle in rectangles:
        index = min(
            range(1, len(boundaries) - 1),
            key=lambda candidate: abs(boundaries[candidate] - rectangle.center_x),
        )
        if abs(boundaries[index] - rectangle.center_x) > key_width * 0.3:
            continue
        interval_index = index - 1
        if black_between[interval_index]:
            continue
        black_between[interval_index] = True
        associated += 1
    return tuple(black_between), associated / len(rectangles)


def _best_pattern_score(black_between: tuple[bool, ...]) -> float:
    return max(
        sum(
            observed == _BLACK_PATTERN[(index + phase) % len(_BLACK_PATTERN)]
            for index, observed in enumerate(black_between)
        )
        / len(black_between)
        for phase in range(len(_BLACK_PATTERN))
    )


def _black_groups(black_between: tuple[bool, ...]) -> tuple[tuple[int, ...], ...]:
    groups: list[tuple[int, ...]] = []
    current: list[int] = []
    for index, has_black_key in enumerate(black_between):
        if has_black_key:
            current.append(index)
        elif current:
            groups.append(tuple(current))
            current = []
    if current:
        groups.append(tuple(current))
    return tuple(groups)


def _rectangle_shape_score(rectangles: list[BlackKeyRectangle]) -> float:
    widths = [rectangle.x1 - rectangle.x0 for rectangle in rectangles]
    heights = [rectangle.y1 - rectangle.y0 for rectangle in rectangles]
    width_median = median(widths)
    height_median = median(heights)
    deviations = [
        abs(width - width_median) / width_median for width in widths
    ] + [
        abs(height - height_median) / height_median for height in heights
    ]
    return 1 - min(1.0, sum(deviations) / len(deviations))


def _percentile(values: list[float], fraction: float) -> float:
    ordered = sorted(values)
    index = min(len(ordered) - 1, round((len(ordered) - 1) * fraction))
    return ordered[index]


def _rejected(reason: str, **values: float) -> KeyboardDetection:
    return KeyboardDetection(
        geometry=None,
        confidence=0.0,
        rejection_reason=reason,
        diagnostics=tuple(sorted(values.items())),
    )


def _is_plain_int(value: object) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_finite_number(value: object) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and abs(value) != float("inf")
