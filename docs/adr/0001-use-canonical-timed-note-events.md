# 1. Use canonical timed note events for songs

Date: 2026-09-17

## Status

Accepted

## Context

Songs need to represent chords, melodies, sequences, rhythms, and exact performances.
Chords are convenient to author, but they cannot preserve every musical detail.
Classic notation and falling notes also need to show the same underlying performance.

## Decision

Use timed note events as the canonical musical representation of every song section.
Each event has an id, pitch, beat start, duration, hand assignment, and optional velocity.
Store timing in beats and derive playback seconds from the song BPM.

Chords are an authoring format and a non-destructive projection of note events.
The Chords view may infer chord, slash-chord, extension, power-chord, or sequence labels.
Sequential passages use the first chronological tone followed by an asterisk.
Ambiguous passages preserve all notes and show the highest-confidence label or a neutral indicator.

Songs provide three mutually exclusive projections: Chords, Notes, and Falling notes.
Playback highlighting and guided practice are shared state layered over each projection.
AI song creation may use chord content or note events, but the app normalizes and validates both.
AI hand assignment uses event metadata, never positional chord indexes.
Invalid content returns structured feedback so the AI can retry without losing the request.
Simplifying note events into chords is explicit, lossy, and undoable.

## Considered Options

- Keep chord progression as the source of truth: rejected because it cannot represent arbitrary melodies, rhythms, and durations.
- Maintain separate chord, notation, and falling-note models: rejected because the views could drift musically.
- Convert inferred chords silently: rejected because it would destroy information unexpectedly.

## Consequences

All views can share timing, playback, highlighting, and guidance behavior.
Chord labels require inference and provenance so users can distinguish authored from derived content.
AI tools become more expressive but must validate richer musical structures.
Explicit chord simplification needs confirmation and undo support.
