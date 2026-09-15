"""Runtime capability checks for the native vision dependencies."""

from __future__ import annotations

import cv2
import mediapipe as mp
import numpy as np

from breezypiano.vision.adapters.opencv import OpenCVVideoReader


def test_native_vision_apis_are_available():
    assert hasattr(cv2, "VideoCapture")
    assert hasattr(cv2, "VideoWriter")
    assert hasattr(cv2, "imread")
    assert hasattr(mp.tasks.vision, "HandLandmarker")


def test_opencv_round_trips_a_small_video(tmp_path):
    path = tmp_path / "fixture.avi"
    writer = cv2.VideoWriter(
        str(path),
        cv2.VideoWriter_fourcc(*"MJPG"),
        10.0,
        (64, 48),
    )
    assert writer.isOpened()
    try:
        for value in (20, 100, 220):
            writer.write(np.full((48, 64, 3), value, dtype=np.uint8))
    finally:
        writer.release()

    reader = OpenCVVideoReader(path)
    frames = tuple(reader.iter_frames())

    assert len(frames) == 3
    assert [frame.index for frame in frames] == [0, 1, 2]
    assert reader.metadata is not None
    assert reader.metadata.width == 64
    assert reader.metadata.height == 48
