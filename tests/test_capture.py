from pathlib import Path
import json
import math
import subprocess
import sys

import pytest

from breezypiano.capture import FakeMidiInput, MidiEvent, expected_midi_notes, record_take, write_session


def test_expected_chords_include_flats_add9_and_slash_bass() -> None:
    assert expected_midi_notes("Bb") == (70, 74, 77)
    assert expected_midi_notes("Fadd9") == (65, 69, 72, 79)
    assert expected_midi_notes("C/E") == (52, 60, 64, 67)
    with pytest.raises(ValueError):
        expected_midi_notes("H")


def test_fake_capture_records_expected_notes_and_jsonl(tmp_path: Path) -> None:
    take, events = record_take(FakeMidiInput((60, 64, 67)), chord="C", expected_notes=(60, 64, 67), sync_cue="C6", duration=1)
    assert take["validation_status"] == "pass"
    assert take["observed_held_notes"] == [60, 64, 67]
    assert take["start_monotonic"] <= take["end_monotonic"]
    write_session(tmp_path / "capture", takes=((take, events),))
    assert '"session_version": 1' in (tmp_path / "capture" / "session.json").read_text()
    assert len((tmp_path / "capture" / "events.jsonl").read_text().splitlines()) == 6


def test_capture_refuses_nonempty_output_without_overwrite(tmp_path: Path) -> None:
    output = tmp_path / "capture"
    output.mkdir()
    (output / "keep.txt").write_text("x")
    take, events = record_take(FakeMidiInput((60,)), chord="C", expected_notes=(60,), sync_cue="C6")
    with pytest.raises(FileExistsError):
        write_session(output, takes=((take, events),))


def test_mismatch_and_note_off_are_validated(tmp_path: Path) -> None:
    class Input:
        def events(self, duration: float):
            return (MidiEvent(0.1, "note_on", 60, 80), MidiEvent(0.2, "note_off", 60, 0))

    take, _ = record_take(Input(), chord="C", expected_notes=(60,), sync_cue="C6", duration=1)
    assert take["validation_status"] == "mismatch"
    with pytest.raises(ValueError):
        record_take(FakeMidiInput((60,)), chord="C", expected_notes=(128,), sync_cue="C6")
    with pytest.raises(ValueError):
        record_take(FakeMidiInput((60,)), chord="C", expected_notes=(True,), sync_cue="C6")
    with pytest.raises(ValueError):
        record_take(
            FakeMidiInput((60,)),
            chord="C",
            expected_notes=(60,),
            sync_cue="C6",
            duration=math.nan,
        )


@pytest.mark.parametrize("event", [
    MidiEvent(-1, "note_on", 60, 80),
    MidiEvent(0, "aftertouch", 60, 80),
    MidiEvent(0, "note_on", 128, 80),
    MidiEvent(0, "note_on", 60, 128),
])
def test_malformed_events_are_rejected(event: MidiEvent) -> None:
    class Input:
        def events(self, duration: float):
            return (event,)

    with pytest.raises(ValueError):
        record_take(Input(), chord="C", expected_notes=(60,), sync_cue="C6")


def test_overwrite_only_allows_prior_session_artifacts(tmp_path: Path) -> None:
    output = tmp_path / "capture"
    take, events = record_take(FakeMidiInput((60,)), chord="C", expected_notes=(60,), sync_cue="C6")
    write_session(output, takes=((take, events),))
    write_session(output, takes=((take, events),), overwrite=True)
    (output / "notes.txt").write_text("unrelated")
    with pytest.raises(FileExistsError):
        write_session(output, takes=((take, events),), overwrite=True)


def test_cli_fake_capture(tmp_path: Path) -> None:
    output = tmp_path / "cli"
    environment = {"PYTHONPATH": str(Path(__file__).parents[1] / "src")}
    result = subprocess.run(
        [sys.executable, "scripts/capture_midi.py", "--fake", "--fake-notes", "52,60,64,67", "--duration", "0.1", "--output", str(output), "--chord", "C/E"],
        check=True,
        capture_output=True,
        text=True,
        env=environment,
    )
    assert "C/E: pass" in result.stdout
    assert json.loads((output / "session.json").read_text())["takes"][0]["chord"] == "C/E"
