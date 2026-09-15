"""Focused CLI tests with deterministic reader and landmarker doubles."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy
import pytest

sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))
import analyze_video  # noqa: E402

from fixtures.synthetic_keyboard import make_keyboard_crop  # noqa: E402
from breezypiano.vision.adapters.mediapipe import MediaPipeModelError  # noqa: E402
from breezypiano.vision.fakes import FakeHandLandmarker  # noqa: E402
from breezypiano.vision.hands import HandDetection, HandLandmark  # noqa: E402
from breezypiano.vision.video import VideoFrame, VideoReadError  # noqa: E402


class StubReader:
    def __init__(self, frames: tuple[VideoFrame, ...] | None = None) -> None:
        self.frames = frames or ()

    def iter_frames(self, *, max_frames: int | None = None):
        yield from self.frames[:max_frames]

    @property
    def metadata(self):
        return None


class StubLandmarker:
    def __init__(self, delegate: FakeHandLandmarker) -> None:
        self.delegate = delegate

    def __enter__(self):
        return self.delegate

    def __exit__(self, exc_type, exc_value, traceback):
        return None


def test_cli_emits_structured_report_with_stable_notes(monkeypatch, capsys):
    image = make_keyboard_crop()
    detection = _chord_detection()
    frames = tuple(VideoFrame(index, index / 5, image) for index in range(6))
    delegate = FakeHandLandmarker(default=(detection,))
    monkeypatch.setattr(analyze_video, "OpenCVVideoReader", lambda _: StubReader(frames))
    monkeypatch.setattr(analyze_video, "MediaPipeHandLandmarker", lambda _: StubLandmarker(delegate))

    exit_code = analyze_video.main(
        [
            "input.mp4",
            "--crop",
            "0",
            "0",
            "450",
            "160",
            "--anchor-index",
            "0",
            "--anchor-midi",
            "60",
            "--max-frames",
            "6",
        ]
    )

    assert exit_code == 0
    payload = json.loads(capsys.readouterr().out)
    assert payload["stable_midi_notes"] == [60, 64, 67]
    assert payload["chord_candidates"][0]["label"] == "C"
    assert payload["visual_only"] is True
    assert "physical key depression" in payload["limitation"]
    assert payload["diagnostics"]["frames_processed"] == 6


def test_cli_returns_clear_error_for_calibration_rejection(monkeypatch, capsys):
    frames = (VideoFrame(0, 0.0, [[220] * 450 for _ in range(160)]),)
    delegate = FakeHandLandmarker()
    monkeypatch.setattr(analyze_video, "OpenCVVideoReader", lambda _: StubReader(frames))
    monkeypatch.setattr(analyze_video, "MediaPipeHandLandmarker", lambda _: StubLandmarker(delegate))

    exit_code = analyze_video.main(
        ["input.mp4", "--crop", "0", "0", "450", "160", "--anchor-index", "0", "--anchor-midi", "60"]
    )

    assert exit_code == 2
    assert "keyboard calibration failed" in capsys.readouterr().err
    assert delegate.calls == []


def test_cli_returns_clear_error_for_video_failure(monkeypatch, capsys):
    class BrokenReader:
        def iter_frames(self, *, max_frames=None):
            raise VideoReadError("video cannot be opened")
            yield  # pragma: no cover

    delegate = FakeHandLandmarker()
    monkeypatch.setattr(analyze_video, "OpenCVVideoReader", lambda _: BrokenReader())
    monkeypatch.setattr(analyze_video, "MediaPipeHandLandmarker", lambda _: StubLandmarker(delegate))

    exit_code = analyze_video.main(
        ["input.mp4", "--crop", "0", "0", "450", "160", "--anchor-index", "0", "--anchor-midi", "60"]
    )

    assert exit_code == 2
    assert "video cannot be opened" in capsys.readouterr().err


def test_cli_rejects_invalid_crop_before_opening_dependencies(capsys):
    with pytest.raises(SystemExit) as error:
        analyze_video.main(
            ["input.mp4", "--crop", "0", "0", "0", "160", "--anchor-index", "0", "--anchor-midi", "60"]
        )

    assert error.value.code == 2
    assert "positive rectangle" in capsys.readouterr().err


def test_cli_reports_a_missing_model(monkeypatch, capsys):
    def missing_model(_):
        raise MediaPipeModelError("model is missing")

    monkeypatch.setattr(analyze_video, "MediaPipeHandLandmarker", missing_model)
    exit_code = analyze_video.main(
        [
            "input.mp4",
            "--crop",
            "0",
            "0",
            "450",
            "160",
            "--anchor-index",
            "0",
            "--anchor-midi",
            "60",
        ]
    )

    assert exit_code == 2
    assert "model is missing" in capsys.readouterr().err


def test_cli_writes_requested_diagnostic_video(monkeypatch, capsys, tmp_path):
    gray = numpy.asarray(make_keyboard_crop(), dtype=numpy.uint8)
    image = numpy.repeat(gray[:, :, None], 3, axis=2)
    frames = tuple(VideoFrame(index, index / 5, image) for index in range(6))
    readers = [StubReader(frames), StubReader(frames)]
    writer = StubWriter()
    monkeypatch.setattr(analyze_video, "OpenCVVideoReader", lambda _: readers.pop(0))
    monkeypatch.setattr(
        analyze_video,
        "MediaPipeHandLandmarker",
        lambda _: StubLandmarker(FakeHandLandmarker(default=(_chord_detection(),))),
    )
    monkeypatch.setattr(
        analyze_video,
        "OpenCVAnnotatedVideoWriter",
        lambda *args, **kwargs: writer,
    )
    destination = tmp_path / "diagnostic.mp4"

    exit_code = analyze_video.main(
        [
            "input.mp4",
            "--crop",
            "0",
            "0",
            "450",
            "160",
            "--anchor-index",
            "0",
            "--anchor-midi",
            "60",
            "--max-frames",
            "6",
            "--diagnostic-video",
            str(destination),
        ]
    )

    payload = json.loads(capsys.readouterr().out)
    assert exit_code == 0
    assert payload["diagnostic_video"] == str(destination)
    assert writer.frame_count == 6


class StubWriter:
    def __init__(self) -> None:
        self.frame_count = 0

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_value, traceback):
        return None

    def write_frame(self, frame) -> None:
        assert len(frame) == 160
        assert len(frame[0]) == 450
        self.frame_count += 1


def _chord_detection() -> HandDetection:
    points = ((15 / 450, 145 / 160), (75 / 450, 145 / 160), (135 / 450, 145 / 160))
    landmarks = [HandLandmark(0.0, 1.0, 0.0) for _ in range(21)]
    for index, (x, y) in zip((4, 8, 12), points):
        landmarks[index] = HandLandmark(x, y, 0.0)
    return HandDetection(tuple(landmarks), handedness="Right", score=1.0)
