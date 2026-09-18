# Use a versioned JSON score graph for rich song representation

Date: 2026-09-18

## Status

Accepted

## Context

ADR 0001 establishes timed note events as the canonical song representation.
The current event shape supports playback and falling notes, but not reliable classical engraving.
The current section also stores progression text, voicings, sequences, modes, and note events in parallel fields.
That creates transitional duplicate truth and makes notation-specific behavior difficult to validate.

Songs need one source for chords, grand-staff notation, falling notes, playback, guidance, stable IDs, and AI-created content.
The source must preserve measures, voices, clefs, key signatures, accidentals, rests, dots, tuplets, beams, ties, slurs, dynamics, tempo, repeats, ordering, and simultaneity.

## Decision

Use a versioned typed JSON score graph as the canonical persisted music model.
This deepens the timed-note decision without adopting an interchange document as the application domain model.

The score graph must provide:

- Rational score time for event positions and durations.
- Stable IDs for notes, rests, measures, voices, staves, relations, and annotations.
- Explicit event ordering and optional attack-group IDs for simultaneous events.
- Written pitch spelling alongside sounding MIDI pitch.
- Measures containing staves, voices, notes, and rests.
- Explicit clefs, key signatures, meters, accidentals, dots, and optional engraving hints.
- ID-based ties, slurs, beams, tuplets, dynamics, and other notation relations.
- Sections, tempo maps, repeat definitions, and provenance.
- Authored or derived chord annotations that never replace note truth.

Compile the score graph into separate projections:

- A performance projection with tempo-resolved timing and repeat-specific occurrence IDs.
- A notation projection for engraving and renderer integration.
- A falling-note projection for piano-key geometry.
- A chord projection for labels, harmonic spans, and guided targets.

Persisted score data must pass strict structural and cross-reference validation.
Rendering, playback, and guidance must consume projections without mutating canonical score data.

AI tools may submit partial draft commands for notes, named chords, power chords, sequences, and hand groups.
A normalizer assigns IDs, applies documented defaults, and returns path-specific validation errors.
Only normalized, valid score graphs enter persisted song data.

Use MusicXML 4.0 for validated import and export.
Use MusicXML as an optional OSMD notation boundary, not as canonical editing state.
Keep MIDI at capture, playback, and export boundaries because it does not preserve complete written notation semantics.

Use direct VexFlow behind a notation adapter initially.
Evaluate OSMD against representative piano fixtures before making it the primary notation boundary.
Consider MEI and Verovio later if advanced engraving, scholarly metadata, or ID-driven SVG interaction becomes strategic.

## Considered Options

- Minimal evolution of the current model: rejected as the long-term shape because optional fields and parallel arrays would keep notation relationships fragile.
- MusicXML as canonical: rejected because serialized `backup` and `forward` cursor movement makes editing and partial AI generation non-local.
- MEI as canonical: rejected for now because XML mutation, renderer coupling, and migration costs exceed current product needs.
- Separate chord, notation, falling-note, and playback models: rejected because the views could drift musically.

## Consequences

The existing timed-note model remains the migration foundation.
Progression text, voicings, MIDI sequences, and modes become legacy input or derived projections, not competing writable truth.

The repository must add versioned schemas, migrations, rational-time utilities, domain commands, validators, and projection compilers.
The VexFlow adapter must consume explicit measures and voices instead of inferring notation from duration thresholds.
MusicXML round trips require a documented supported subset and loss policy.

Repeat playback gains stable occurrence identity without changing written note identity.
Chord editing remains non-destructive unless the user confirms an explicit, undoable conversion.
The custom model becomes a private standard unless mappings, fixtures, and round-trip tests remain maintained.
