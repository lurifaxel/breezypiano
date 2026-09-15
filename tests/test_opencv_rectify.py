"""Focused tests for manual OpenCV perspective rectification."""

from __future__ import annotations

import pytest

from breezypiano.vision.adapters.opencv_rectify import rectify_bgr_frame
from breezypiano.vision.keyboard import detect_keyboard_geometry

from fixtures.synthetic_keyboard import make_keyboard_crop


def test_rectifies_a_perspective_keyboard_for_geometry_detection():
    cv2, numpy = _native_dependencies()
    keyboard = numpy.asarray(make_keyboard_crop(), dtype=numpy.uint8)
    keyboard_bgr = numpy.dstack((keyboard, keyboard, keyboard))
    source = numpy.asarray(
        ((0, 0), (keyboard.shape[1] - 1, 0), (keyboard.shape[1] - 1, keyboard.shape[0] - 1), (0, keyboard.shape[0] - 1)),
        dtype=numpy.float32,
    )
    corners = ((52, 35), (495, 20), (525, 235), (70, 262))
    perspective = cv2.warpPerspective(
        keyboard_bgr,
        cv2.getPerspectiveTransform(source, numpy.asarray(corners, dtype=numpy.float32)),
        (580, 300),
        borderValue=(210, 210, 210),
    )

    result = rectify_bgr_frame(
        perspective,
        corners,
        output_width=keyboard.shape[1],
        output_height=keyboard.shape[0],
    )

    assert result.frame.shape == keyboard_bgr.shape
    assert result.source_corners == tuple((float(x), float(y)) for x, y in corners)
    composed = result.forward_matrix @ result.inverse_matrix
    composed /= composed[2, 2]
    assert numpy.allclose(composed, numpy.eye(3), atol=1e-4)
    detection = detect_keyboard_geometry(result.frame.tolist())
    assert detection.accepted
    assert detection.geometry is not None
    assert detection.geometry.white_key_count >= 14


@pytest.mark.parametrize(
    "corners, message",
    [
        (((10, 10), (20, 10), (20, 20)), "exactly four"),
        (((10, 10), (20, 10), (20, 20), (1000, 20)), "inside the frame"),
        (((10, 10), (10, 50), (50, 50), (50, 10)), "clockwise"),
        (((10, 10), (20, 10), (30, 10), (10, 20)), "convex"),
    ],
)
def test_rejects_invalid_source_corners(corners, message):
    _, numpy = _native_dependencies()
    frame = numpy.zeros((80, 120, 3), dtype=numpy.uint8)

    with pytest.raises((TypeError, ValueError), match=message):
        rectify_bgr_frame(frame, corners, output_width=60, output_height=40)


def test_rejects_invalid_output_dimensions():
    _, numpy = _native_dependencies()
    frame = numpy.zeros((80, 120, 3), dtype=numpy.uint8)
    corners = ((10, 10), (100, 10), (100, 60), (10, 60))

    with pytest.raises(ValueError, match="at least two"):
        rectify_bgr_frame(frame, corners, output_width=1, output_height=40)


def _native_dependencies():
    cv2 = pytest.importorskip("cv2")
    numpy = pytest.importorskip("numpy")
    return cv2, numpy
