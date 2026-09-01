"""Small deterministic keyboard crops for geometry tests."""

from __future__ import annotations

from collections.abc import Sequence


BLACK_PATTERN = (True, True, False, True, True, True, False)


def make_keyboard_crop(
    *,
    white_keys: int = 15,
    key_width: int = 30,
    height: int = 160,
    brightness: int = 235,
    black_value: int = 24,
    divider_value: int = 42,
    phase: int = 0,
    noise: int = 0,
) -> list[list[int]]:
    """Return a top-down keyboard crop with regular keys and dividers."""

    if white_keys < 8:
        raise ValueError("white_keys must be at least eight")
    width = white_keys * key_width
    image = [[brightness for _ in range(width)] for _ in range(height)]
    divider_start = int(height * 0.62)
    for boundary in range(white_keys + 1):
        x0 = max(0, boundary * key_width - 1)
        x1 = min(width, boundary * key_width + 1)
        for y in range(divider_start, height):
            for x in range(x0, x1):
                image[y][x] = divider_value
    black_height = int(height * 0.53)
    black_width = max(5, int(key_width * 0.52))
    for interval in range(white_keys - 1):
        if not BLACK_PATTERN[(interval + phase) % len(BLACK_PATTERN)]:
            continue
        center = (interval + 1) * key_width
        x0 = center - black_width // 2
        x1 = x0 + black_width
        for y in range(3, black_height):
            for x in range(x0, x1):
                image[y][x] = black_value
    if noise:
        _apply_noise(image, noise)
    return image


def make_non_keyboard_scene(width: int = 450, height: int = 160) -> list[list[int]]:
    """Return a high-contrast scene lacking keyboard geometry."""

    image = [[220 for _ in range(width)] for _ in range(height)]
    for y in range(20, 140):
        for x in range(100, 350):
            if (x // 35 + y // 30) % 3 == 0:
                image[y][x] = 20
    return image


def to_rgb(image: Sequence[Sequence[int]]) -> list[list[tuple[int, int, int]]]:
    """Return a cool-tinted RGB version of a grayscale crop."""

    return [[(value - 8, value, min(255, value + 6)) for value in row] for row in image]


def _apply_noise(image: list[list[int]], amount: int) -> None:
    for y, row in enumerate(image):
        for x, value in enumerate(row):
            variation = ((x * 17 + y * 31) % (amount * 2 + 1)) - amount
            row[x] = max(0, min(255, value + variation))
