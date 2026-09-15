"""Deterministic visual contact tests with synthetic keyboard geometry."""

from __future__ import annotations

from breezypiano.vision.contact import (
    ContactInferenceConfig,
    FingertipLandmark,
    FrameObservation,
    HandLandmarks,
    infer_held_chord,
    map_frame_contacts,
)
from breezypiano.vision.keyboard import KeyAnchor, detect_keyboard_geometry

from fixtures.synthetic_keyboard import make_keyboard_crop


ANCHOR = KeyAnchor(white_key_index=0, semitone_offset=60)
CONFIG = ContactInferenceConfig(
    hold_window_seconds=1.0,
    minimum_observation_frames=6,
    minimum_contact_frames=4,
    minimum_contact_ratio=0.7,
)


def test_held_major_triad_has_stable_notes_and_chord_candidate():
    result = infer_held_chord(
        _frames([((15, 145), (75, 145), (135, 145))] * 6),
        _geometry(),
        midi_anchor=ANCHOR,
        config=CONFIG,
    )

    assert result.visually_stable_midi_notes == (60, 64, 67)
    assert result.candidate_pressed_midi_notes == (60, 64, 67)
    assert result.chord_candidates[0].label == "C"
    assert result.confidence == 1.0
    assert not result.physical_depression_proven


def test_inversion_preserves_midi_octaves_for_chord_bass_detection():
    result = infer_held_chord(
        _frames([((75, 145), (135, 145), (225, 145))] * 6),
        _geometry(),
        midi_anchor=ANCHOR,
        config=CONFIG,
    )

    assert result.visually_stable_midi_notes == (64, 67, 72)
    assert result.chord_candidates[0].label == "C/E"


def test_black_keys_take_precedence_over_white_key_regions():
    result = infer_held_chord(
        _frames([((30, 20), (105, 145), (150, 20))] * 6),
        _geometry(),
        midi_anchor=ANCHOR,
        config=CONFIG,
    )

    assert result.visually_stable_midi_notes == (61, 65, 68)
    assert result.chord_candidates[0].label == "C#"
    assert {item.key.kind for item in result.key_evidence} == {"black", "white"}


def test_duplicate_fingertips_are_deduplicated_within_each_frame():
    frames = _frames([((15, 145),)] * 6, duplicate_hands=True)
    result = infer_held_chord(frames, _geometry(), midi_anchor=ANCHOR, config=CONFIG)

    assert len(result.key_evidence) == 1
    assert result.key_evidence[0].midi_note == 60
    assert result.key_evidence[0].observed_frame_count == 6


def test_jittering_fingertip_does_not_meet_stable_contact_ratio():
    points = [((15, 145),), ((45, 145),)] * 3
    result = infer_held_chord(_frames(points), _geometry(), midi_anchor=ANCHOR, config=CONFIG)

    assert result.visually_stable_midi_notes == ()
    assert result.chord_candidates == ()
    assert {item.observed_frame_count for item in result.key_evidence} == {3}


def test_short_resting_contact_is_not_stable_yet():
    short_config = ContactInferenceConfig(
        hold_window_seconds=1.0,
        minimum_observation_frames=2,
        minimum_contact_frames=2,
        minimum_contact_ratio=1.0,
    )
    result = infer_held_chord(
        _frames([((15, 145),), ((15, 145),)], duration=0.5),
        _geometry(),
        midi_anchor=ANCHOR,
        config=short_config,
    )

    assert result.key_evidence[0].observed_frame_count == 2
    assert not result.key_evidence[0].visually_stable
    assert result.candidate_pressed_midi_notes == ()


def test_long_resting_contact_remains_visual_evidence_not_physical_proof():
    result = infer_held_chord(
        _frames([((15, 145),)] * 6),
        _geometry(),
        midi_anchor=ANCHOR,
        config=CONFIG,
    )

    assert result.visually_stable_midi_notes == (60,)
    assert result.candidate_pressed_midi_notes == (60,)
    assert not result.physical_depression_proven


def test_no_hands_produce_no_contact_or_chord_candidate():
    frames = tuple(FrameObservation(index / 5, ()) for index in range(6))
    result = infer_held_chord(frames, _geometry(), midi_anchor=ANCHOR, config=CONFIG)

    assert result.key_evidence == ()
    assert result.visually_stable_midi_notes == ()
    assert result.chord_candidates == ()
    assert result.confidence == 0.0


def test_low_confidence_landmarks_are_ignored():
    hand = _hand(((15, 145),), confidence=0.49)
    contacts = map_frame_contacts(
        FrameObservation(0.0, (hand,)),
        _geometry(),
        midi_anchor=ANCHOR,
    )

    assert contacts == ()


def _geometry():
    geometry = detect_keyboard_geometry(make_keyboard_crop()).geometry
    assert geometry is not None
    return geometry


def _frames(
    point_sets: list[tuple[tuple[int, int], ...]],
    *,
    duration: float = 1.0,
    duplicate_hands: bool = False,
) -> tuple[FrameObservation, ...]:
    count = len(point_sets) - 1
    frames: list[FrameObservation] = []
    for index, points in enumerate(point_sets):
        hand = _hand(points)
        hands = (hand, hand) if duplicate_hands else (hand,)
        frames.append(FrameObservation(duration * index / count, hands))
    return tuple(frames)


def _hand(
    points: tuple[tuple[int, int], ...], *, confidence: float = 1.0
) -> HandLandmarks:
    landmarks = [FingertipLandmark(-10, -10) for _ in range(5)]
    for index, (x, y) in enumerate(points):
        landmarks[index] = FingertipLandmark(x, y, confidence)
    return HandLandmarks(*landmarks)
