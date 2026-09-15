"""Exhaustive deterministic tests for the chord inference baseline."""

from itertools import permutations

import pytest

from breezypiano.music.chords import (
    ChordQuality,
    infer_chord,
    infer_chords,
    pitch_class_name,
    supported_qualities,
)


TEMPLATES = {
    ChordQuality.MAJOR: (0, 4, 7),
    ChordQuality.MINOR: (0, 3, 7),
    ChordQuality.DIMINISHED: (0, 3, 6),
    ChordQuality.AUGMENTED: (0, 4, 8),
    ChordQuality.SUS2: (0, 2, 7),
    ChordQuality.SUS4: (0, 5, 7),
    ChordQuality.DOMINANT_SEVENTH: (0, 4, 7, 10),
    ChordQuality.MAJOR_SEVENTH: (0, 4, 7, 11),
    ChordQuality.MINOR_SEVENTH: (0, 3, 7, 10),
    ChordQuality.HALF_DIMINISHED_SEVENTH: (0, 3, 6, 10),
    ChordQuality.DIMINISHED_SEVENTH: (0, 3, 6, 9),
}


@pytest.mark.parametrize("quality, intervals", TEMPLATES.items())
@pytest.mark.parametrize("root", range(12))
def test_every_quality_and_root_is_recovered(quality, intervals, root):
    notes = [60 + root + interval for interval in intervals]
    candidates = infer_chords(notes, max_candidates=132)
    result = next(
        candidate
        for candidate in candidates
        if candidate.root == root and candidate.quality is quality
    )

    assert result is not None
    assert result.slash_bass is None
    assert result.inversion == 0
    assert result.matched_pitch_classes == tuple(sorted(set(note % 12 for note in notes)))
    assert result.missing_pitch_classes == ()
    assert result.extra_pitch_classes == ()
    assert result.confidence == 1.0


@pytest.mark.parametrize("quality, intervals", TEMPLATES.items())
def test_all_permutations_and_octave_duplicates_preserve_chord(quality, intervals):
    root = 2
    for ordering in permutations(intervals):
        notes = [48 + root + intervals[0], 60 + root + ordering[0], 72 + root + ordering[-1]]
        notes.extend(60 + root + interval for interval in ordering)
        candidates = infer_chords(notes, max_candidates=132)
        result = next(
            candidate
            for candidate in candidates
            if candidate.root == root and candidate.quality is quality
        )
        assert result.confidence == 1.0


def test_first_inversion_reports_bass_and_inversion():
    result = infer_chord([64, 67, 72])  # E, G, C: C major, first inversion.

    assert result is not None
    assert result.label == "C/E"
    assert result.root == 0
    assert result.slash_bass == 4
    assert result.inversion == 1
    assert result.bass == 4


def test_non_chord_bass_is_reported_as_slash_bass_without_inversion():
    result = infer_chord([49, 60, 64, 67])  # C major with C# below it.

    assert result is not None
    assert result.root == 0
    assert result.quality is ChordQuality.MAJOR
    assert result.slash_bass == 1
    assert result.inversion is None
    assert result.extra_pitch_classes == (1,)


def test_octave_duplicates_are_collapsed_for_matching():
    result = infer_chord([36, 48, 52, 55, 60, 64, 67])

    assert result is not None
    assert result.root == 0
    assert result.quality is ChordQuality.MAJOR
    assert result.matched_pitch_classes == (0, 4, 7)
    assert result.confidence == 1.0


def test_partial_and_extra_notes_are_explained():
    result = infer_chord([60, 64, 65, 67])

    assert result is not None
    assert result.root == 0
    assert result.quality is ChordQuality.MAJOR
    assert result.missing_pitch_classes == ()
    assert result.extra_pitch_classes == (5,)
    assert 0 < result.confidence < 1


def test_empty_input_has_no_candidate():
    assert infer_chords([]) == ()
    assert infer_chord([]) is None


def test_limit_and_ranking_are_deterministic():
    first = infer_chords([60, 64, 67], max_candidates=7)
    second = infer_chords([67, 60, 64], max_candidates=7)
    assert first == second
    assert len(first) == 7
    assert first[0].label == "C"


def test_supported_quality_inventory_is_complete():
    assert supported_qualities() == tuple(TEMPLATES)


@pytest.mark.parametrize("bad_notes", [[-1], [128], [60.0], [True], ["60"], None])
def test_invalid_notes_are_rejected(bad_notes):
    with pytest.raises((TypeError, ValueError)):
        infer_chords(bad_notes)


def test_invalid_limit_is_rejected():
    with pytest.raises(ValueError):
        infer_chords([60], max_candidates=-1)


@pytest.mark.parametrize("pitch_class, name", [(0, "C"), (1, "C#"), (11, "B")])
def test_pitch_class_names(pitch_class, name):
    assert pitch_class_name(pitch_class) == name
