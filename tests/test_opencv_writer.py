"""Round-trip tests for the annotated OpenCV MP4 writer."""

from __future__ import annotations

import pytest

from breezypiano.vision.adapters.opencv_writer import (
    OpenCVAnnotatedVideoWriter,
    VideoWriteError,
)


def test_writes_and_reads_a_small_rgb_mp4(tmp_path):
    destination = tmp_path / "diagnostic.mp4"
    red = _solid_frame(32, 24, (240, 20, 10))
    green = _solid_frame(32, 24, (10, 220, 20))

    writer = OpenCVAnnotatedVideoWriter(destination, width=32, height=24, fps=12)
    writer.write_frame(red)
    writer.write_frame(green)
    writer.close()
    writer.close()

    assert writer.closed
    assert writer.frame_count == 2
    assert destination.is_file()
    assert destination.stat().st_size > 0

    cv2 = pytest.importorskip("cv2")
    capture = cv2.VideoCapture(str(destination))
    try:
        assert capture.isOpened()
        assert round(capture.get(cv2.CAP_PROP_FPS)) == 12
        assert round(capture.get(cv2.CAP_PROP_FRAME_WIDTH)) == 32
        assert round(capture.get(cv2.CAP_PROP_FRAME_HEIGHT)) == 24
        ok, first = capture.read()
        assert ok
        assert float(first[:, :, 2].mean()) > float(first[:, :, 0].mean()) + 120
        ok, second = capture.read()
        assert ok
        assert float(second[:, :, 1].mean()) > float(second[:, :, 2].mean()) + 120
        ok, _ = capture.read()
        assert not ok
    finally:
        capture.release()


def test_validates_frame_dimensions_and_closed_state(tmp_path):
    writer = OpenCVAnnotatedVideoWriter(tmp_path / "diagnostic.mp4", width=8, height=6, fps=24)
    with pytest.raises(ValueError, match="frame height"):
        writer.write_frame(_solid_frame(8, 5, (1, 2, 3)))
    writer.close()
    with pytest.raises(VideoWriteError, match="closed"):
        writer.write_frame(_solid_frame(8, 6, (1, 2, 3)))


@pytest.mark.parametrize(
    "kwargs, error",
    [
        ({"width": 0, "height": 6, "fps": 24}, "width must be positive"),
        ({"width": 8, "height": 6, "fps": 0}, "fps must be positive"),
        ({"width": 8, "height": 6, "fps": 24, "codec": "bad"}, "four ASCII"),
    ],
)
def test_validates_writer_configuration(tmp_path, kwargs, error):
    with pytest.raises((TypeError, ValueError), match=error):
        OpenCVAnnotatedVideoWriter(tmp_path / "diagnostic.mp4", **kwargs)


def test_refuses_to_replace_an_existing_video(tmp_path):
    destination = tmp_path / "diagnostic.mp4"
    destination.write_bytes(b"existing")

    with pytest.raises(VideoWriteError, match="already exists"):
        OpenCVAnnotatedVideoWriter(destination, width=8, height=6, fps=24)


def _solid_frame(width: int, height: int, pixel: tuple[int, int, int]):
    return [[pixel for _ in range(width)] for _ in range(height)]
