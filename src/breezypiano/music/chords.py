"""Deterministic chord inference from MIDI note numbers.

The inference model deliberately operates on pitch classes.  This makes it
robust to octave doubling while retaining the lowest note for slash-chord and
inversion reporting.  It is intended as a small, explainable baseline for
the prototype rather than a musicological parser.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Iterable


class ChordQuality(str, Enum):
    """Chord qualities supported by :func:`infer_chords`."""

    MAJOR = "major"
    MINOR = "minor"
    DIMINISHED = "diminished"
    AUGMENTED = "augmented"
    SUS2 = "sus2"
    SUS4 = "sus4"
    DOMINANT_SEVENTH = "dominant7"
    MAJOR_SEVENTH = "major7"
    MINOR_SEVENTH = "minor7"
    HALF_DIMINISHED_SEVENTH = "half-diminished7"
    DIMINISHED_SEVENTH = "diminished7"


@dataclass(frozen=True, slots=True)
class ChordCandidate:
    """A ranked explanation of a possible chord.

    ``root`` and all pitch-class collections use MIDI pitch classes in the
    range 0 through 11, where C is 0.  ``slash_bass`` is populated whenever
    the lowest input note is not the root.  ``inversion`` is zero-based when
    the bass is a chord tone, and ``None`` for a non-chord slash bass.

    ``matched_pitch_classes`` contains observed classes in the chord template;
    ``missing_pitch_classes`` contains template classes not observed; and
    ``extra_pitch_classes`` contains observed classes outside the template.
    Confidence is a deterministic F1 score between observed and expected
    pitch-class sets, with exact matches scoring 1.0.
    """

    root: int
    quality: ChordQuality
    slash_bass: int | None
    inversion: int | None
    matched_pitch_classes: tuple[int, ...]
    missing_pitch_classes: tuple[int, ...]
    extra_pitch_classes: tuple[int, ...]
    confidence: float

    @property
    def bass(self) -> int:
        """Return the bass pitch class, including the root when not slashed."""

        return self.root if self.slash_bass is None else self.slash_bass

    @property
    def root_name(self) -> str:
        """Return the conventional sharp-based name of the root."""

        return pitch_class_name(self.root)

    @property
    def slash_bass_name(self) -> str | None:
        """Return the slash bass name, or ``None`` for root position."""

        return None if self.slash_bass is None else pitch_class_name(self.slash_bass)

    @property
    def label(self) -> str:
        """Return a compact human-readable chord label."""

        quality_labels = {
            ChordQuality.MAJOR: "",
            ChordQuality.MINOR: "m",
            ChordQuality.DIMINISHED: "dim",
            ChordQuality.AUGMENTED: "aug",
            ChordQuality.SUS2: "sus2",
            ChordQuality.SUS4: "sus4",
            ChordQuality.DOMINANT_SEVENTH: "7",
            ChordQuality.MAJOR_SEVENTH: "maj7",
            ChordQuality.MINOR_SEVENTH: "m7",
            ChordQuality.HALF_DIMINISHED_SEVENTH: "ø7",
            ChordQuality.DIMINISHED_SEVENTH: "dim7",
        }
        result = f"{self.root_name}{quality_labels[self.quality]}"
        return result if self.slash_bass is None else f"{result}/{self.slash_bass_name}"


# Ordered templates also provide deterministic tie-breaking.  Simpler
# qualities precede seventh chords when their scores are otherwise equal.
_TEMPLATES: tuple[tuple[ChordQuality, tuple[int, ...]], ...] = (
    (ChordQuality.MAJOR, (0, 4, 7)),
    (ChordQuality.MINOR, (0, 3, 7)),
    (ChordQuality.DIMINISHED, (0, 3, 6)),
    (ChordQuality.AUGMENTED, (0, 4, 8)),
    (ChordQuality.SUS2, (0, 2, 7)),
    (ChordQuality.SUS4, (0, 5, 7)),
    (ChordQuality.DOMINANT_SEVENTH, (0, 4, 7, 10)),
    (ChordQuality.MAJOR_SEVENTH, (0, 4, 7, 11)),
    (ChordQuality.MINOR_SEVENTH, (0, 3, 7, 10)),
    (ChordQuality.HALF_DIMINISHED_SEVENTH, (0, 3, 6, 10)),
    (ChordQuality.DIMINISHED_SEVENTH, (0, 3, 6, 9)),
)

_PITCH_CLASS_NAMES = (
    "C",
    "C#",
    "D",
    "D#",
    "E",
    "F",
    "F#",
    "G",
    "G#",
    "A",
    "A#",
    "B",
)


def pitch_class_name(pitch_class: int) -> str:
    """Return a sharp-based name for a MIDI pitch class.

    Raises:
        ValueError: If ``pitch_class`` is outside the range 0 through 11.
    """

    if not isinstance(pitch_class, int) or isinstance(pitch_class, bool):
        raise TypeError("pitch_class must be an integer")
    if not 0 <= pitch_class <= 11:
        raise ValueError("pitch_class must be between 0 and 11")
    return _PITCH_CLASS_NAMES[pitch_class]


def infer_chords(
    midi_notes: Iterable[int], *, max_candidates: int = 5
) -> tuple[ChordCandidate, ...]:
    """Infer and rank chord candidates from MIDI note numbers.

    Duplicate notes in different octaves are collapsed for matching, while
    the numerically lowest note determines bass and inversion.  Every supported
    root and quality is scored, then candidates are sorted deterministically by
    confidence, missing classes, extra classes, and template order.

    Args:
        midi_notes: Iterable of MIDI note numbers from 0 through 127.
        max_candidates: Maximum number returned.  Use ``0`` for no candidates.

    Returns:
        A tuple ordered from most to least plausible.  Empty input returns an
        empty tuple because no root can be inferred.

    Raises:
        TypeError: If a note or ``max_candidates`` is not an integer.
        ValueError: If a note is outside 0 through 127, or the limit is
            negative.
    """

    if not isinstance(max_candidates, int) or isinstance(max_candidates, bool):
        raise TypeError("max_candidates must be an integer")
    if max_candidates < 0:
        raise ValueError("max_candidates cannot be negative")

    notes = _validate_notes(midi_notes)
    if not notes or max_candidates == 0:
        return ()

    observed = frozenset(note % 12 for note in notes)
    bass = min(notes) % 12
    candidates: list[tuple[tuple[float, int, int, int, int], ChordCandidate]] = []

    for root in range(12):
        for template_index, (quality, intervals) in enumerate(_TEMPLATES):
            expected = frozenset((root + interval) % 12 for interval in intervals)
            matched = observed & expected
            missing = expected - observed
            extra = observed - expected
            confidence = _f1_score(len(matched), len(expected), len(observed))
            slash_bass = None if bass == root else bass
            inversion = _inversion(root, bass, intervals, expected)
            candidate = ChordCandidate(
                root=root,
                quality=quality,
                slash_bass=slash_bass,
                inversion=inversion,
                matched_pitch_classes=tuple(sorted(matched)),
                missing_pitch_classes=tuple(sorted(missing)),
                extra_pitch_classes=tuple(sorted(extra)),
                confidence=confidence,
            )
            # Lower root and template index resolve mathematically symmetric
            # chords, while exact matches naturally outrank partial matches.
            sort_key = (
                -confidence,
                len(missing),
                len(extra),
                template_index,
                root,
            )
            candidates.append((sort_key, candidate))

    candidates.sort(key=lambda item: item[0])
    return tuple(candidate for _, candidate in candidates[:max_candidates])


def infer_chord(midi_notes: Iterable[int]) -> ChordCandidate | None:
    """Return the highest-ranked candidate, or ``None`` for empty input."""

    candidates = infer_chords(midi_notes, max_candidates=1)
    return candidates[0] if candidates else None


def supported_qualities() -> tuple[ChordQuality, ...]:
    """Return supported qualities in deterministic inference order."""

    return tuple(quality for quality, _ in _TEMPLATES)


def _validate_notes(midi_notes: Iterable[int]) -> tuple[int, ...]:
    try:
        notes = tuple(midi_notes)
    except TypeError as exc:
        raise TypeError("midi_notes must be an iterable of integers") from exc
    for note in notes:
        if not isinstance(note, int) or isinstance(note, bool):
            raise TypeError("MIDI notes must be integers")
        if not 0 <= note <= 127:
            raise ValueError("MIDI notes must be between 0 and 127")
    return notes


def _f1_score(matched: int, expected: int, observed: int) -> float:
    if matched == 0:
        return 0.0
    precision = matched / observed
    recall = matched / expected
    return 2 * precision * recall / (precision + recall)


def _inversion(
    root: int, bass: int, intervals: tuple[int, ...], expected: frozenset[int]
) -> int | None:
    if bass not in expected:
        return None
    chord_tones = tuple((root + interval) % 12 for interval in intervals)
    return chord_tones.index(bass)


__all__ = [
    "ChordCandidate",
    "ChordQuality",
    "infer_chord",
    "infer_chords",
    "pitch_class_name",
    "supported_qualities",
]
