"""Bounded, local MIDI capture sessions for camera recognition ground truth."""

from __future__ import annotations

import json
import math
import re
import time
import uuid
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable, Protocol

SESSION_VERSION = 1
_ROOTS = {"C": 0, "C#": 1, "Db": 1, "D": 2, "D#": 3, "Eb": 3, "E": 4, "F": 5,
          "F#": 6, "Gb": 6, "G": 7, "G#": 8, "Ab": 8, "A": 9, "A#": 10, "Bb": 10, "B": 11}
_QUALITIES = {"": (0, 4, 7), "m": (0, 3, 7), "7": (0, 4, 7, 10), "maj7": (0, 4, 7, 11),
              "m7": (0, 3, 7, 10), "add9": (0, 4, 7, 14)}


def expected_midi_notes(chord: str) -> tuple[int, ...]:
    """Resolve documented chord spelling to a C4-based MIDI voicing."""
    match = re.fullmatch(r"([A-G](?:#|b)?)(m7|maj7|add9|m|7)?(?:/([A-G](?:#|b)?))?", chord)
    if not match or match.group(1) not in _ROOTS:
        raise ValueError(f"unsupported chord name: {chord}")
    root_name, quality, bass_name = match.groups()
    intervals = _QUALITIES[quality or ""]
    root = 60 + _ROOTS[root_name]
    notes = [root + interval for interval in intervals]
    if bass_name is not None:
        bass_pc = _ROOTS[bass_name]
        bass = root - ((root - (60 + bass_pc)) % 12)
        if bass >= root:
            bass -= 12
        notes.append(bass)
    return tuple(sorted(set(notes)))


@dataclass(frozen=True, slots=True)
class MidiEvent:
    timestamp: float
    message: str
    note: int | None = None
    velocity: int | None = None


class MidiInput(Protocol):
    def events(self, duration: float) -> Iterable[MidiEvent]: ...


class FakeMidiInput:
    """Deterministic hardware-free input that emits one held chord."""

    def __init__(self, notes: Iterable[int], *, event_spacing: float = 0.01) -> None:
        self.notes = tuple(notes)
        self.event_spacing = event_spacing

    def events(self, duration: float) -> tuple[MidiEvent, ...]:
        _validate_duration(duration)
        result: list[MidiEvent] = []
        for index, note in enumerate(self.notes):
            result.append(MidiEvent(index * self.event_spacing, "note_on", note, 80))
        for index, note in enumerate(self.notes):
            result.append(
                MidiEvent(
                    duration,
                    "note_off",
                    note,
                    0,
                )
            )
        return tuple(result)


def record_take(
    midi_input: MidiInput,
    *,
    chord: str,
    expected_notes: Iterable[int],
    sync_cue: str,
    duration: float = 3.0,
    take_id: str | None = None,
) -> tuple[dict[str, object], tuple[MidiEvent, ...]]:
    """Record one bounded take and return its manifest entry and events."""
    _validate_duration(duration)
    raw_expected = tuple(expected_notes)
    if not raw_expected or any(
        not isinstance(note, int)
        or isinstance(note, bool)
        or not 0 <= note <= 127
        for note in raw_expected
    ):
        raise ValueError("expected_notes must contain MIDI notes from 0 through 127")
    expected = tuple(sorted(set(raw_expected)))
    take_id = take_id or uuid.uuid4().hex
    start = time.monotonic()
    relative = tuple(midi_input.events(duration))
    end = time.monotonic()
    events = tuple(
        _validate_event(event, duration)
        for event in relative
    )
    held_set: set[int] = set()
    for event in events:
        if event.timestamp >= duration:
            continue
        if event.note is None:
            continue
        if event.message == "note_on" and event.velocity and event.velocity > 0:
            held_set.add(event.note)
        elif event.message == "note_off" or (event.message == "note_on" and event.velocity == 0):
            held_set.discard(event.note)
    held = sorted(held_set)
    status = "pass" if held == list(expected) else "mismatch"
    manifest = {
        "take_id": take_id,
        "chord": chord,
        "expected_midi_notes": list(expected),
        "observed_held_notes": held,
        "validation_status": status,
        "sync_cue": sync_cue,
        "sync_cue_instruction": "Play the sync cue note once, then form and hold the requested chord.",
        "start_monotonic": start,
        "end_monotonic": end,
        "duration_seconds": duration,
    }
    return manifest, events


def write_session(
    output: Path,
    *,
    takes: Iterable[tuple[dict[str, object], Iterable[MidiEvent]]],
    overwrite: bool = False,
    session_id: str | None = None,
) -> Path:
    """Write a versioned manifest and JSONL event stream to a new directory."""
    if output.exists() and any(output.iterdir()) and not overwrite:
        raise FileExistsError(f"output directory is not empty: {output}")
    if output.exists() and overwrite:
        allowed = {"session.json", "events.jsonl"}
        unexpected = {path.name for path in output.iterdir()} - allowed
        if unexpected:
            names = ", ".join(sorted(unexpected))
            raise FileExistsError(f"output contains unrelated files: {names}")
    output.mkdir(parents=True, exist_ok=True)
    manifest_path = output / "session.json"
    events_path = output / "events.jsonl"
    take_entries: list[dict[str, object]] = []
    event_lines: list[str] = []
    for take, events in takes:
        take_entries.append(take)
        for event in events:
            event_lines.append(json.dumps({"take_id": take["take_id"], **asdict(event)}, sort_keys=True))
    manifest = {
        "session_version": SESSION_VERSION,
        "session_id": session_id or uuid.uuid4().hex,
        "created_at_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "takes": take_entries,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    events_path.write_text("".join(line + "\n" for line in event_lines), encoding="utf-8")
    return manifest_path


def _validate_event(event: MidiEvent, duration: float) -> MidiEvent:
    if not isinstance(event, MidiEvent):
        raise TypeError("MIDI input must yield MidiEvent values")
    if not math.isfinite(event.timestamp) or not 0 <= event.timestamp <= duration:
        raise ValueError("MIDI event timestamp must be finite and within the take")
    if event.message not in {"note_on", "note_off"}:
        raise ValueError("MIDI event message must be note_on or note_off")
    if not isinstance(event.note, int) or isinstance(event.note, bool) or not 0 <= event.note <= 127:
        raise ValueError("MIDI event note must be an integer from 0 through 127")
    if not isinstance(event.velocity, int) or isinstance(event.velocity, bool) or not 0 <= event.velocity <= 127:
        raise ValueError("MIDI event velocity must be an integer from 0 through 127")
    return event


def _validate_duration(duration: float) -> None:
    if isinstance(duration, bool) or not isinstance(duration, (int, float)):
        raise TypeError("duration must be a number")
    if not math.isfinite(duration) or duration <= 0:
        raise ValueError("duration must be finite and positive")


__all__ = ["FakeMidiInput", "MidiEvent", "SESSION_VERSION", "expected_midi_notes", "record_take", "write_session"]
