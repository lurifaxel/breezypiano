#!/usr/bin/env python3
"""Record bounded MIDI ground-truth takes for BreezyPiano."""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

from breezypiano.capture import FakeMidiInput, MidiEvent, expected_midi_notes, record_take, write_session


class _MidoInput:
    def __init__(self, port: object) -> None:
        self.port = port

    def events(self, duration: float) -> tuple[MidiEvent, ...]:
        start = time.monotonic()
        result: list[MidiEvent] = []
        while time.monotonic() - start < duration:
            for message in self.port.iter_pending():
                if message.type in {"note_on", "note_off"}:
                    result.append(MidiEvent(time.monotonic() - start, message.type, message.note, message.velocity))
            time.sleep(0.002)
        return tuple(result)

    def close(self) -> None:
        self.port.close()


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="External session directory")
    parser.add_argument("--chord", action="append", help="Chord name, repeat for multiple takes")
    parser.add_argument("--duration", type=float, default=5.0)
    parser.add_argument("--sync-cue", default="single high C")
    parser.add_argument("--fake", action="store_true", help="Use deterministic fake MIDI input")
    parser.add_argument("--fake-notes", default="60,64,67")
    parser.add_argument("--list-inputs", action="store_true")
    parser.add_argument("--input")
    parser.add_argument("--overwrite", action="store_true")
    args = parser.parse_args()
    if args.list_inputs:
        try:
            import mido
        except ImportError:
            print("MIDI input listing requires the optional capture dependencies.", file=sys.stderr)
            return 2
        for name in mido.get_input_names():
            print(name)
        return 0
    if args.output is None or not args.chord:
        parser.error("--output and at least one --chord are required")
    if args.fake:
        notes = tuple(int(value) for value in args.fake_notes.split(",") if value)
        midi_input = FakeMidiInput(notes)
    else:
        try:
            import mido
            port = mido.open_input(args.input)
        except (ImportError, OSError) as exc:
            print(f"Could not open MIDI input: {exc}", file=sys.stderr)
            return 2
        midi_input = _MidoInput(port)
    takes = []
    try:
        for chord in args.chord:
            expected = expected_midi_notes(chord)
            print(
                f"Sync cue: {args.sync_cue}. Play it once, then hold {chord} until capture ends.",
                flush=True,
            )
            if not args.fake:
                input("Press Enter when ready, then play the sync cue: ")
            take, events = record_take(midi_input, chord=chord, expected_notes=expected, sync_cue=args.sync_cue, duration=args.duration)
            takes.append((take, events))
            print(f"{chord}: {take['validation_status']} ({take['take_id']})")
    finally:
        if not args.fake:
            midi_input.close()
    write_session(args.output, takes=takes, overwrite=args.overwrite)
    print(f"Wrote session to {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
