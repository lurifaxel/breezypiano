"""Visual fingertip contact inference for held-chord candidates.

This module reports visual contact evidence only. It cannot prove physical key
depression from an ordinary video. MIDI remains the ground-truth source.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from math import isfinite

from breezypiano.music.chords import ChordCandidate, infer_chords

from .keyboard import KeyAnchor, KeyMapping, KeyboardGeometry


@dataclass(frozen=True, slots=True)
class FingertipLandmark:
    """A dependency-free image-space fingertip landmark."""

    x: float
    y: float
    confidence: float = 1.0

    def __post_init__(self) -> None:
        _validate_finite("x", self.x)
        _validate_finite("y", self.y)
        _validate_probability("confidence", self.confidence)


@dataclass(frozen=True, slots=True)
class HandLandmarks:
    """The five fingertip landmarks from one detected hand."""

    thumb_tip: FingertipLandmark
    index_tip: FingertipLandmark
    middle_tip: FingertipLandmark
    ring_tip: FingertipLandmark
    pinky_tip: FingertipLandmark

    def __post_init__(self) -> None:
        if not all(isinstance(landmark, FingertipLandmark) for _, landmark in self.fingertips()):
            raise TypeError("every fingertip must be a FingertipLandmark")

    def fingertips(self) -> tuple[tuple[str, FingertipLandmark], ...]:
        """Return fingertips in a stable anatomical order."""

        return (
            ("thumb", self.thumb_tip),
            ("index", self.index_tip),
            ("middle", self.middle_tip),
            ("ring", self.ring_tip),
            ("pinky", self.pinky_tip),
        )


@dataclass(frozen=True, slots=True)
class FrameObservation:
    """Hand landmarks observed in one video frame."""

    timestamp_seconds: float
    hands: tuple[HandLandmarks, ...]

    def __post_init__(self) -> None:
        _validate_finite("timestamp_seconds", self.timestamp_seconds)
        if not isinstance(self.hands, tuple):
            raise TypeError("hands must be a tuple of HandLandmarks")
        if not all(isinstance(hand, HandLandmarks) for hand in self.hands):
            raise TypeError("hands must contain HandLandmarks")


@dataclass(frozen=True, slots=True)
class FingertipContact:
    """One mapped visual fingertip contact candidate."""

    hand_index: int
    fingertip: str
    midi_note: int
    key: KeyMapping
    landmark_confidence: float


@dataclass(frozen=True, slots=True)
class ContactInferenceConfig:
    """Thresholds for visual held-contact inference."""

    hold_window_seconds: float = 1.0
    minimum_observation_frames: int = 6
    minimum_contact_frames: int = 4
    minimum_contact_ratio: float = 0.7
    minimum_landmark_confidence: float = 0.5
    maximum_chord_candidates: int = 5

    def __post_init__(self) -> None:
        _validate_finite("hold_window_seconds", self.hold_window_seconds)
        if self.hold_window_seconds <= 0:
            raise ValueError("hold_window_seconds must be positive")
        _validate_positive_integer("minimum_observation_frames", self.minimum_observation_frames)
        _validate_positive_integer("minimum_contact_frames", self.minimum_contact_frames)
        _validate_probability("minimum_contact_ratio", self.minimum_contact_ratio)
        _validate_probability("minimum_landmark_confidence", self.minimum_landmark_confidence)
        if not isinstance(self.maximum_chord_candidates, int) or isinstance(
            self.maximum_chord_candidates, bool
        ):
            raise TypeError("maximum_chord_candidates must be an integer")
        if self.maximum_chord_candidates < 0:
            raise ValueError("maximum_chord_candidates cannot be negative")


@dataclass(frozen=True, slots=True)
class VisualKeyEvidence:
    """Aggregated visual evidence for one mapped key.

    ``visually_stable`` means stable image-space contact. It does not prove a
    physical key press or audible note.
    """

    midi_note: int
    key: KeyMapping
    observed_frame_count: int
    observation_ratio: float
    mean_landmark_confidence: float
    visually_stable: bool


@dataclass(frozen=True, slots=True)
class HeldChordInference:
    """Visual contact evidence and chord candidates for one hold window.

    Candidate pressed notes are visual hypotheses. Physical depression is not
    proven without an independent signal, such as MIDI.
    """

    key_evidence: tuple[VisualKeyEvidence, ...]
    visually_stable_midi_notes: tuple[int, ...]
    chord_candidates: tuple[ChordCandidate, ...]
    confidence: float
    observation_frame_count: int
    observation_duration_seconds: float

    @property
    def candidate_pressed_midi_notes(self) -> tuple[int, ...]:
        """Return visual press hypotheses, never proven physical presses."""

        return self.visually_stable_midi_notes

    @property
    def physical_depression_proven(self) -> bool:
        """Return false because this visual layer has no physical sensor."""

        return False


def map_frame_contacts(
    observation: FrameObservation,
    geometry: KeyboardGeometry,
    *,
    midi_anchor: KeyAnchor,
    minimum_landmark_confidence: float = 0.5,
) -> tuple[FingertipContact, ...]:
    """Map qualifying fingertips to candidate keys in one frame.

    The anchor's semitone offset is interpreted as a MIDI note number.
    Invalid visible ranges are rejected to preserve octave information.
    """

    _validate_probability("minimum_landmark_confidence", minimum_landmark_confidence)
    contacts: list[FingertipContact] = []
    for hand_index, hand in enumerate(observation.hands):
        for fingertip, landmark in hand.fingertips():
            if landmark.confidence < minimum_landmark_confidence:
                continue
            key = geometry.map_point(landmark.x, landmark.y, anchor=midi_anchor)
            if key is None:
                continue
            if not 0 <= key.semitone_offset <= 127:
                raise ValueError("midi_anchor maps a visible key outside MIDI range")
            contacts.append(
                FingertipContact(
                    hand_index=hand_index,
                    fingertip=fingertip,
                    midi_note=key.semitone_offset,
                    key=key,
                    landmark_confidence=landmark.confidence,
                )
            )
    return tuple(contacts)


def infer_held_chord(
    observations: Iterable[FrameObservation],
    geometry: KeyboardGeometry,
    *,
    midi_anchor: KeyAnchor,
    config: ContactInferenceConfig | None = None,
) -> HeldChordInference:
    """Aggregate recent visual contacts and infer held-chord candidates."""

    if config is None:
        config = ContactInferenceConfig()
    if not isinstance(config, ContactInferenceConfig):
        raise TypeError("config must be a ContactInferenceConfig")
    frames = _windowed_observations(observations, config.hold_window_seconds)
    if not frames:
        return HeldChordInference((), (), (), 0.0, 0, 0.0)

    duration = frames[-1].timestamp_seconds - frames[0].timestamp_seconds
    evidence: dict[int, list[object]] = defaultdict(list)
    for frame in frames:
        contacts = map_frame_contacts(
            frame,
            geometry,
            midi_anchor=midi_anchor,
            minimum_landmark_confidence=config.minimum_landmark_confidence,
        )
        per_note: dict[int, FingertipContact] = {}
        for contact in contacts:
            existing = per_note.get(contact.midi_note)
            if existing is None or contact.landmark_confidence > existing.landmark_confidence:
                per_note[contact.midi_note] = contact
        for midi_note, contact in per_note.items():
            evidence[midi_note].append(contact)

    total_frames = len(frames)
    enough_time = duration >= config.hold_window_seconds
    output: list[VisualKeyEvidence] = []
    for midi_note in sorted(evidence):
        contacts = evidence[midi_note]
        representative = contacts[0]
        assert isinstance(representative, FingertipContact)
        count = len(contacts)
        confidences = [contact.landmark_confidence for contact in contacts]
        ratio = count / total_frames
        stable = (
            enough_time
            and total_frames >= config.minimum_observation_frames
            and count >= config.minimum_contact_frames
            and ratio >= config.minimum_contact_ratio
        )
        output.append(
            VisualKeyEvidence(
                midi_note=midi_note,
                key=representative.key,
                observed_frame_count=count,
                observation_ratio=ratio,
                mean_landmark_confidence=sum(confidences) / count,
                visually_stable=stable,
            )
        )

    stable_notes = tuple(item.midi_note for item in output if item.visually_stable)
    candidates = infer_chords(stable_notes, max_candidates=config.maximum_chord_candidates)
    confidence = _inference_confidence(output, candidates)
    return HeldChordInference(
        key_evidence=tuple(output),
        visually_stable_midi_notes=stable_notes,
        chord_candidates=candidates,
        confidence=confidence,
        observation_frame_count=total_frames,
        observation_duration_seconds=duration,
    )


def _windowed_observations(
    observations: Iterable[FrameObservation], window_seconds: float
) -> tuple[FrameObservation, ...]:
    try:
        frames = tuple(observations)
    except TypeError as exc:
        raise TypeError("observations must be an iterable of FrameObservation") from exc
    previous_timestamp: float | None = None
    for frame in frames:
        if not isinstance(frame, FrameObservation):
            raise TypeError("observations must contain FrameObservation")
        if previous_timestamp is not None and frame.timestamp_seconds < previous_timestamp:
            raise ValueError("observation timestamps must be nondecreasing")
        previous_timestamp = frame.timestamp_seconds
    if not frames:
        return ()
    lower_bound = frames[-1].timestamp_seconds - window_seconds
    return tuple(frame for frame in frames if frame.timestamp_seconds >= lower_bound)


def _inference_confidence(
    evidence: Sequence[VisualKeyEvidence], candidates: Sequence[ChordCandidate]
) -> float:
    stable = [item for item in evidence if item.visually_stable]
    if not stable or not candidates:
        return 0.0
    visual_confidence = sum(
        item.observation_ratio * item.mean_landmark_confidence for item in stable
    ) / len(stable)
    return visual_confidence * candidates[0].confidence


def _validate_finite(name: str, value: object) -> None:
    if not isinstance(value, (int, float)) or isinstance(value, bool) or not isfinite(value):
        raise TypeError(f"{name} must be a finite number")


def _validate_probability(name: str, value: object) -> None:
    _validate_finite(name, value)
    if not 0 <= value <= 1:
        raise ValueError(f"{name} must be between zero and one")


def _validate_positive_integer(name: str, value: object) -> None:
    if not isinstance(value, int) or isinstance(value, bool):
        raise TypeError(f"{name} must be an integer")
    if value < 1:
        raise ValueError(f"{name} must be at least one")


__all__ = [
    "ContactInferenceConfig",
    "FingertipContact",
    "FingertipLandmark",
    "FrameObservation",
    "HandLandmarks",
    "HeldChordInference",
    "VisualKeyEvidence",
    "infer_held_chord",
    "map_frame_contacts",
]
