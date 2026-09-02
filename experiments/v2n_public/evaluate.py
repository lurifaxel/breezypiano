#!/usr/bin/env python3
"""Evaluate V2N note onsets against a time-aligned PianoVAM excerpt."""

from __future__ import annotations

import argparse
import json
from dataclasses import asdict, dataclass
from pathlib import Path


@dataclass(frozen=True, slots=True)
class NoteOnset:
    """A note onset in seconds."""

    time: float
    note: int
    velocity: int


@dataclass(frozen=True, slots=True)
class OnsetMatch:
    """One matched prediction and reference onset."""

    predicted: NoteOnset
    expected: NoteOnset
    error_seconds: float


def match_onsets(
    predicted: list[NoteOnset],
    expected: list[NoteOnset],
    tolerance: float,
) -> dict[str, object]:
    """Greedily match same-pitch onsets by smallest timing error."""

    if tolerance <= 0:
        raise ValueError("tolerance must be positive")
    candidates = sorted(
        (
            abs(prediction.time - reference.time),
            prediction_index,
            reference_index,
        )
        for prediction_index, prediction in enumerate(predicted)
        for reference_index, reference in enumerate(expected)
        if prediction.note == reference.note
        and abs(prediction.time - reference.time) <= tolerance
    )
    used_predictions: set[int] = set()
    used_references: set[int] = set()
    matches: list[OnsetMatch] = []
    for error, prediction_index, reference_index in candidates:
        if prediction_index in used_predictions or reference_index in used_references:
            continue
        used_predictions.add(prediction_index)
        used_references.add(reference_index)
        matches.append(
            OnsetMatch(
                predicted=predicted[prediction_index],
                expected=expected[reference_index],
                error_seconds=error,
            )
        )

    matched_count = len(matches)
    precision = matched_count / len(predicted) if predicted else 0.0
    recall = matched_count / len(expected) if expected else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return {
        "predicted_count": len(predicted),
        "expected_count": len(expected),
        "matched_count": matched_count,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "maximum_error_ms": (
            max(match.error_seconds for match in matches) * 1000 if matches else None
        ),
        "matches": [
            {
                "predicted": asdict(match.predicted),
                "expected": asdict(match.expected),
                "error_ms": match.error_seconds * 1000,
            }
            for match in matches
        ],
    }


def load_tsv_excerpt(path: Path, start: float, duration: float) -> list[NoteOnset]:
    """Load reference onsets and normalize them to the excerpt start."""

    if duration <= 0:
        raise ValueError("duration must be positive")
    notes = []
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line or line.startswith("#"):
            continue
        onset, _key_offset, _frame_offset, note, velocity = line.split("\t")
        onset_seconds = float(onset)
        if start <= onset_seconds < start + duration:
            notes.append(
                NoteOnset(
                    time=onset_seconds - start,
                    note=int(note),
                    velocity=int(velocity),
                )
            )
    return notes


def load_midi_onsets(path: Path) -> list[NoteOnset]:
    """Load note onsets while honoring MIDI tempo changes."""

    try:
        import mido
    except ImportError as exc:
        raise RuntimeError("mido is required to read predicted MIDI") from exc

    midi = mido.MidiFile(path)
    tempo = 500_000
    elapsed = 0.0
    notes = []
    for message in mido.merge_tracks(midi.tracks):
        elapsed += mido.tick2second(message.time, midi.ticks_per_beat, tempo)
        if message.type == "set_tempo":
            tempo = message.tempo
        if message.type == "note_on" and message.velocity > 0:
            notes.append(NoteOnset(elapsed, message.note, message.velocity))
    return notes


def build_parser() -> argparse.ArgumentParser:
    """Build the command-line parser."""

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--predicted-midi", type=Path, required=True)
    parser.add_argument("--reference-tsv", type=Path, required=True)
    parser.add_argument("--reference-start", type=float, required=True)
    parser.add_argument("--duration", type=float, required=True)
    parser.add_argument("--tolerance", type=float, default=0.05)
    parser.add_argument("--output", type=Path)
    return parser


def main(argv: list[str] | None = None) -> int:
    """Evaluate one aligned excerpt and print its JSON report."""

    args = build_parser().parse_args(argv)
    report = match_onsets(
        load_midi_onsets(args.predicted_midi),
        load_tsv_excerpt(args.reference_tsv, args.reference_start, args.duration),
        args.tolerance,
    )
    output = json.dumps(report, indent=2)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(output + "\n", encoding="utf-8")
    print(output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
