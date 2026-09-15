#!/usr/bin/env python3
"""Emit MediaPipe hand landmarks for a local video as JSON Lines."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from breezypiano.vision.adapters.mediapipe import (
    MediaPipeDependencyError,
    MediaPipeHandLandmarker,
    MediaPipeModelError,
)
from breezypiano.vision.adapters.opencv import OpenCVVideoReader
from breezypiano.vision.video import VideoReadError


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path, help="local video file")
    parser.add_argument(
        "--model",
        type=Path,
        default=Path("models/hand_landmarker.task"),
        help="MediaPipe hand-landmarker model path",
    )
    parser.add_argument("--max-frames", type=int, default=None)
    return parser


def _json_detection(detection: object) -> dict[str, object]:
    return {
        "handedness": detection.handedness,
        "score": detection.score,
        "landmarks": [
            {
                "x": landmark.x,
                "y": landmark.y,
                "z": landmark.z,
                "visibility": landmark.visibility,
                "presence": landmark.presence,
            }
            for landmark in detection.landmarks
        ],
    }


def main(argv: list[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    if args.max_frames is not None and args.max_frames < 0:
        print("ERROR: --max-frames cannot be negative", file=sys.stderr)
        return 2
    try:
        reader = OpenCVVideoReader(args.video)
        with MediaPipeHandLandmarker(args.model) as landmarker:
            for frame in reader.iter_frames(max_frames=args.max_frames):
                detections = landmarker.detect(
                    frame.image,
                    timestamp_ms=round(frame.timestamp_seconds * 1000),
                )
                payload = {
                    "frame_index": frame.index,
                    "timestamp_seconds": frame.timestamp_seconds,
                    "hands": [_json_detection(detection) for detection in detections],
                }
                print(json.dumps(payload, separators=(",", ":")))
    except (MediaPipeDependencyError, MediaPipeModelError, VideoReadError, ValueError) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
