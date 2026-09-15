#!/usr/bin/env python3
"""Analyze a local keyboard video and emit one structured JSON report."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from breezypiano.music.chords import ChordCandidate
from breezypiano.pipeline import KeyboardCrop, OfflinePipelineResult, run_offline_pipeline
from breezypiano.vision.adapters.mediapipe import (
    MediaPipeDependencyError,
    MediaPipeHandLandmarker,
    MediaPipeModelError,
)
from breezypiano.vision.adapters.opencv import OpenCVVideoReader
from breezypiano.vision.adapters.opencv_writer import (
    OpenCVAnnotatedVideoWriter,
    VideoWriteError,
)
from breezypiano.vision.keyboard import KeyAnchor
from breezypiano.vision.overlay import render_diagnostic_overlay
from breezypiano.vision.video import VideoDependencyError, VideoReadError


VISUAL_ONLY_LIMITATION = (
    "Video landmarks provide visual contact hypotheses only; physical key depression "
    "requires independent evidence such as MIDI."
)


def build_parser() -> argparse.ArgumentParser:
    """Build the command-line parser."""

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path, help="local video file")
    parser.add_argument(
        "--crop",
        type=int,
        nargs=4,
        metavar=("X0", "Y0", "X1", "Y1"),
        required=True,
        help="explicit keyboard crop in full-frame pixels",
    )
    parser.add_argument(
        "--anchor-index",
        type=int,
        required=True,
        help="detected white-key index assigned to the anchor MIDI note",
    )
    parser.add_argument(
        "--anchor-midi",
        type=int,
        required=True,
        help="MIDI note assigned to the anchor white key",
    )
    parser.add_argument(
        "--model",
        type=Path,
        default=Path("models/hand_landmarker.task"),
        help="MediaPipe hand-landmarker model path",
    )
    parser.add_argument(
        "--max-frames",
        type=int,
        default=300,
        help="maximum frames to process (default: 300)",
    )
    parser.add_argument(
        "--diagnostic-video",
        type=Path,
        help="optional annotated keyboard-crop MP4 destination",
    )
    parser.add_argument(
        "--overwrite",
        action="store_true",
        help="replace an existing diagnostic video",
    )
    return parser


def _validate_arguments(args: argparse.Namespace, parser: argparse.ArgumentParser) -> None:
    if args.max_frames < 1:
        parser.error("--max-frames must be at least 1")
    x0, y0, x1, y1 = args.crop
    if x0 < 0 or y0 < 0 or x1 <= x0 or y1 <= y0:
        parser.error("--crop must be x0 y0 x1 y1 with a positive rectangle")
    if args.anchor_index < 0:
        parser.error("--anchor-index cannot be negative")
    if not 0 <= args.anchor_midi <= 127:
        parser.error("--anchor-midi must be between 0 and 127")


def _candidate_payload(candidate: ChordCandidate) -> dict[str, object]:
    return {
        "label": candidate.label,
        "root": candidate.root,
        "quality": candidate.quality.value,
        "slash_bass": candidate.slash_bass,
        "inversion": candidate.inversion,
        "confidence": candidate.confidence,
        "matched_pitch_classes": list(candidate.matched_pitch_classes),
        "missing_pitch_classes": list(candidate.missing_pitch_classes),
        "extra_pitch_classes": list(candidate.extra_pitch_classes),
    }


def _result_payload(
    result: OfflinePipelineResult,
    diagnostic_video: Path | None = None,
) -> dict[str, object]:
    inference = result.inference
    diagnostics = result.diagnostics
    return {
        "schema_version": 1,
        "visual_only": True,
        "limitation": VISUAL_ONLY_LIMITATION,
        "diagnostics": {
            "calibration_succeeded": diagnostics.calibration_succeeded,
            "calibration_failure": diagnostics.calibration_failure,
            "frames_seen": diagnostics.frames_seen,
            "frames_processed": diagnostics.frames_processed,
            "frames_with_hands": diagnostics.frames_with_hands,
            "detections_seen": diagnostics.detections_seen,
            "observation_frame_count": inference.observation_frame_count,
            "observation_duration_seconds": inference.observation_duration_seconds,
        },
        "stable_midi_notes": list(inference.visually_stable_midi_notes),
        "confidence": inference.confidence,
        "diagnostic_video": str(diagnostic_video) if diagnostic_video else None,
        "chord_candidates": [
            _candidate_payload(candidate) for candidate in inference.chord_candidates
        ],
        "key_evidence": [
            {
                "midi_note": evidence.midi_note,
                "kind": evidence.key.kind,
                "key_index": evidence.key.key_index,
                "observed_frame_count": evidence.observed_frame_count,
                "observation_ratio": evidence.observation_ratio,
                "mean_landmark_confidence": evidence.mean_landmark_confidence,
                "visually_stable": evidence.visually_stable,
            }
            for evidence in inference.key_evidence
        ],
    }


def _write_diagnostic_video(
    source: Path,
    destination: Path,
    crop: KeyboardCrop,
    result: OfflinePipelineResult,
    *,
    fps: float,
    max_frames: int,
    overwrite: bool,
) -> None:
    geometry = result.geometry
    if geometry is None:
        raise VideoWriteError("diagnostic video requires calibrated geometry")
    reader = OpenCVVideoReader(source)
    chord_label = (
        result.inference.chord_candidates[0].label
        if result.inference.chord_candidates
        else None
    )
    written = 0
    with OpenCVAnnotatedVideoWriter(
        destination,
        width=crop.width,
        height=crop.height,
        fps=fps if fps > 0 else 30.0,
        overwrite=overwrite,
    ) as writer:
        frames = reader.iter_frames(max_frames=max_frames)
        for frame, observation in zip(frames, result.observations, strict=False):
            crop_bgr = frame.image[crop.y0 : crop.y1, crop.x0 : crop.x1]
            crop_rgb = crop_bgr[:, :, ::-1].tolist()
            overlay = render_diagnostic_overlay(
                crop_rgb,
                geometry,
                observation=observation,
                key_evidence=result.inference.key_evidence,
                chord_label=chord_label,
            )
            writer.write_frame(overlay.image)
            written += 1
    if written != len(result.observations):
        raise VideoWriteError(
            "diagnostic video frame count differs from analyzed observations"
        )


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    _validate_arguments(args, parser)
    try:
        reader = OpenCVVideoReader(args.video)
        with MediaPipeHandLandmarker(args.model) as landmarker:
            result = run_offline_pipeline(
                reader.iter_frames(max_frames=args.max_frames),
                landmarker,
                KeyboardCrop(*args.crop),
                midi_anchor=KeyAnchor(args.anchor_index, args.anchor_midi),
                max_frames=args.max_frames,
            )
        if not result.diagnostics.calibration_succeeded:
            reason = result.diagnostics.calibration_failure or "unknown calibration failure"
            raise ValueError(reason)
        diagnostic_video = args.diagnostic_video
        if diagnostic_video is not None:
            metadata = reader.metadata
            fps = metadata.fps if metadata is not None else 0.0
            _write_diagnostic_video(
                args.video,
                diagnostic_video,
                KeyboardCrop(*args.crop),
                result,
                fps=fps,
                max_frames=args.max_frames,
                overwrite=args.overwrite,
            )
        print(json.dumps(_result_payload(result, diagnostic_video), sort_keys=True))
    except (
        MediaPipeDependencyError,
        MediaPipeModelError,
        VideoDependencyError,
        VideoReadError,
        VideoWriteError,
        OSError,
        TypeError,
        ValueError,
    ) as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
