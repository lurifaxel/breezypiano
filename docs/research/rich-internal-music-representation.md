# Rich internal music representation

Research date: 2026-09-18

## Executive summary

BreezyPiano should use a typed JSON score model as its canonical representation.

The model should combine rational score time, stable IDs, structural notation, optional engraving hints, and explicit projections.

MusicXML should be a validated import and export format, plus an optional OSMD rendering boundary.

It should not be the primary editing or AI-generation model.

MEI is stronger for addressability and scholarly notation, but it adds XML editing and renderer coupling.

MIDI should remain a performance interchange boundary because it cannot preserve complete notation semantics.

## Repository findings

The accepted ADR already chooses timed note events as canonical song content.

`CanonicalNoteEvent` currently stores ID, MIDI pitch, beat start, beat duration, hand, and optional velocity.

Sections separately store progression text, voicings, MIDI sequences, modes, repeats, and note events.

This creates transitional duplicate truth between progression fields and `noteEvents`.

`buildSongNoteTimeline` converts beats into milliseconds and expands repeats for display and playback.

That function should become a derived performance compiler, not the main score model.

Repeat expansion currently reuses each definition note ID, so repeated occurrences lack distinct identities.

Current highlighting compares MIDI pitches through `playedNotes`, not stable note or occurrence IDs.

`noteTimelineClusters` also depends on equal starts being adjacent in the input array.

The VexFlow component currently infers notation from duration thresholds and timing gaps.

It hardcodes 4/4, lacks explicit voices, and creates separate tickables for simultaneous events.

It also uses a fixed 84 BPM divisor in two cursor calculations.

Those constraints prevent reliable classical notation from the current event shape.

AI song tools already accept partial sections and validate a small note-event schema.

The richer model should preserve that staged workflow through drafts and structured validation errors.

## Primary-source findings

### MusicXML

MusicXML separates sounding information from visible notation.

For example, `tie` affects sound while `tied` controls notation.

Its note model covers rests, dots, accidentals, tuplets, beams, staff assignment, and attached notations.

Source: [MusicXML note reference](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/note/)

MusicXML represents two-staff piano parts, clefs, symbolic durations, dots, tuplets, beams, accidentals, ties, slurs, and dynamics.

Source: [MusicXML notation basics](https://www.w3.org/2021/06/musicxml40/tutorial/notation-basics/)

MusicXML note elements can carry document-unique IDs.

Many structural and notation elements can also carry unique IDs.

Source: [MusicXML ID type](https://www.w3.org/2021/06/musicxml40/musicxml-reference/data-types/xsd-ID/)

MusicXML supports repeats and endings through barline children.

It also stores playback tempo and dynamic suggestions.

Source: [MusicXML MIDI-compatible tutorial](https://www.w3.org/2021/06/musicxml40/tutorial/midi-compatible-part/)

Multi-voice MusicXML uses serialized document flow with `backup` and `forward` cursor movements.

These movements cannot cross measure boundaries.

Source: [MusicXML forward reference](https://www.w3.org/2021/06/musicxml40/musicxml-reference/elements/forward/)

That serialization is effective for interchange, but awkward for random-access editing and partial generation.

This conclusion is an architectural inference from the specification.

### MEI

MEI models staves and voice-like layers, plus events such as notes, rests, and chords.

It separates musical events from control events such as dynamics and tempo.

Source: [MEI shared concepts](https://music-encoding.org/guidelines/v5/content/shared.html)

MEI supports Common Music Notation, harmony, recordings, linked data, metadata, and scholarly editing.

Source: [MEI 5.1 Guidelines](https://music-encoding.org/guidelines/)

MEI uses `xml:id` and URI references across its linking model.

Its richer provenance model exceeds BreezyPiano's immediate needs.

Source: [MEI linking data](https://music-encoding.org/guidelines/v5/content/linkingdata.html), [MEI shared concepts](https://music-encoding.org/guidelines/v5/content/shared.html)

Verovio natively consumes MEI and can render SVG, MIDI, and time maps.

Source: [Verovio input formats](https://book.verovio.org/toolkit-reference/input-formats.html), [Verovio output formats](https://book.verovio.org/toolkit-reference/output-formats.html)

Verovio exposes active element IDs and score-time or real-time ranges for an `xml:id`.

Its SVG preserves MEI IDs as SVG IDs, enabling direct highlighting.

Source: [Verovio toolkit methods](https://book.verovio.org/toolkit-reference/toolkit-methods.html), [Verovio SVG structure](https://book.verovio.org/interactive-notation/css-and-svg.html)

Verovio can import MusicXML, but conversion only preserves features supported by that Verovio version.

Source: [Verovio input formats](https://book.verovio.org/toolkit-reference/input-formats.html)

### MIDI

Standard MIDI Files exchange time-stamped performance events, tracks, tempo, time signatures, and descriptive metadata.

The specification warns that compact storage may be unsuitable for an application's in-memory format.

Source: [MIDI Association Standard MIDI Files](https://midi.org/standard-midi-files)

MIDI communicates notes, program changes, and expression control between devices and software.

Source: [MIDI 1.0 Detailed Specification](https://midi.org/midi-1-0-detailed-specification)

MIDI lacks the complete written semantics required for rests, spelling, voices, beams, ties, slurs, and engraving intent.

Therefore, MIDI is suitable for capture, playback, and export, but not score truth.

### VexFlow

VexFlow is a TypeScript engraving engine that outputs SVG or Canvas.

Its APIs construct staves, voices, notes, and modifiers programmatically.

Source: [VexFlow repository](https://github.com/vexflow/vexflow), [VexFlow tutorial](https://vexflow.github.io/vexflow-examples/guides/tutorial/)

Its formatter aligns multiple voices using rational ticks.

Source: [VexFlow Formatter](https://vexflow.github.io/vexflow-docs/api/dev/classes/Formatter.html)

VexFlow does not define BreezyPiano's persistence model or parse standard scores itself.

Using it directly requires a maintained adapter from canonical score objects.

### Engraving versus rendering

Engraving computes readable musical layout from musical meaning.

It decides rhythmic spelling, note spacing, stem direction, beams, collision avoidance, system breaks, and symbol placement.

Rendering paints that computed geometry into SVG, Canvas, or another display surface.

SVG and Canvas are output backends, not notation models or engraving algorithms.

VexFlow combines low-level engraving and drawing primitives, but the caller supplies voices, durations, staves, and relationships.

OSMD adds MusicXML parsing and score/layout orchestration before using VexFlow for drawing.

Verovio converts MEI into an engraved SVG representation and exposes timing and MIDI outputs.

For BreezyPiano, the clean boundary is:

`canonical score → notation compiler/engraver → SVG renderer → ID-based interaction`

Playback, falling notes, and guidance should consume a separate performance projection.

### OpenSheetMusicDisplay

OSMD parses MusicXML into a modifiable score model and renders through VexFlow.

It offers a cursor and can color notes.

Source: [OSMD repository](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay)

OSMD does not fully support every MusicXML feature.

It is a renderer, not a full interactive editor.

Source: [OSMD limitations](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay#limitations)

OSMD accepts partwise MusicXML and builds separate source and graphical models.

Source: [OSMD source](https://github.com/opensheetmusicdisplay/opensheetmusicdisplay/blob/develop/src/OpenSheetMusicDisplay/OpenSheetMusicDisplay.ts)

## Required architectural invariants

- One canonical score owns musical identity and structure.
- Every note receives a stable ID before persistence.
- Score time uses rational values, never floating-point equality.
- Event ordering is explicit, including ordering among simultaneous attacks.
- Simultaneity uses exact score time plus an optional attack-group identity.
- Expanded playback occurrences receive derived occurrence IDs.
- Written pitch preserves spelling separately from sounding MIDI pitch.
- Chord labels remain annotations or projections, never competing note truth.
- Notation metadata remains optional unless interpretation would become ambiguous.
- Import retains unsupported source fragments or reports explicit loss.
- AI drafts can omit fields, but persisted scores must pass strict validation.
- Rendering and playback consume compiled projections without mutating canonical data.

## Sizing basis

Estimates assume one experienced TypeScript developer, current UI reuse, migrations, tests, and a documented piano-focused notation subset.

A complete general-purpose notation editor or lossless support for arbitrary scores would be a multi-quarter project.

## Proposal 1: Minimal evolution

### Shape

Extend `CanonicalNoteEvent` and section metadata without replacing the present storage layout.

Add measure, voice, staff, written pitch, and optional notation objects.

Keep section repeats and tempo at existing levels.

```json
{
  "id": "n-rh-001",
  "pitch": 66,
  "start": 1,
  "duration": 0.5,
  "hand": "right",
  "measure": 1,
  "staff": 1,
  "voice": "rh-1",
  "written": { "step": "F", "alter": 1, "octave": 4 },
  "notation": {
    "dots": 0,
    "beam": [{ "level": 1, "type": "begin" }],
    "tieStart": "n-rh-002",
    "slurIds": ["slur-1"]
  }
}
```

### Evaluation

| Criterion | Assessment |
|---|---|
| Classical notation | Medium. Explicit metadata improves output, but measures and relationships remain weakly structured. |
| Falling notes | Excellent. Existing compilation changes little. |
| Chord projection | Good. Existing clustering can evolve into harmonic-span analysis. |
| Playback highlighting | Good. Stable note IDs need occurrence IDs after repeat expansion. |
| Partial definitions | Excellent. Optional fields match current AI behavior. |
| AI validation | Good. JSON schemas remain small, though cross-note rules become procedural. |
| Import and export | Medium. Custom MusicXML adapters must infer missing score structure. |
| Editing complexity | Low initially, medium after polyphony and relations arrive. |
| VexFlow | Good. Direct adapter matches the current renderer. |
| OSMD | Weak. Requires MusicXML generation before rendering. |
| Verovio | Weak. Requires MEI or MusicXML generation. |
| Migration effort | Smallest. Existing persisted songs can receive defaults. |
| Duplicate truth | High unless progression and sequence fields become derived. |

### Advantages

- Preserves current timeline, falling-note, playback, and AI paths.
- Supports incremental delivery behind existing section types.
- Keeps JSON concise for simple songs.

### Disadvantages

- Optional fields can produce internally inconsistent notation.
- Cross-note constructs become scattered ID references.
- Measure rewrites and multi-voice editing become increasingly fragile.
- MusicXML round trips will require substantial normalization logic.

### Main repository changes

- Expand types in `web/lib/song-note-timeline.ts`.
- Add rational-time utilities and strict score validation.
- Replace duration guessing in `vexflow-song-staff.tsx` with explicit notation fields.
- Make progression, voicings, and sequences derived or legacy-only.
- Extend AI schemas and error reporting.

### Major risks

The model may accumulate notation fields without gaining a coherent score grammar.

Legacy chord arrays could remain writable and preserve duplicate truth indefinitely.

### Estimated size

Medium, approximately two to four developer-weeks for the listed requirements.

Import, export, and advanced editing would add more work.

## Proposal 2: Balanced typed score graph

### Shape

Create a versioned JSON domain model around measures, staves, voices, events, relations, tempo, and sections.

Use rational values such as `{ "n": 1, "d": 2 }` for score time.

Store notes and rests as ordered voice events.

Store ties, slurs, beams, tuplets, and hand groups as ID-based relations.

Compile separate notation, playback, falling-note, and chord projections.

```json
{
  "version": 2,
  "tempoMap": [{ "at": [0, 1], "bpm": 96, "unit": [1, 4] }],
  "sections": [{ "id": "verse", "measureIds": ["m1"], "repeats": 2 }],
  "staves": [
    { "id": "treble", "clef": { "sign": "G", "line": 2 } },
    { "id": "bass", "clef": { "sign": "F", "line": 4 } }
  ],
  "measures": [{
    "id": "m1",
    "meter": [4, 4],
    "key": { "fifths": 1, "mode": "major" },
    "voices": [{
      "id": "rh-1",
      "staff": "treble",
      "hand": "right",
      "events": [
        { "kind": "note", "id": "n1", "at": [0, 1], "dur": [1, 4], "order": 0, "attackGroupId": "a1", "pitch": { "step": "F", "alter": 1, "octave": 4 }, "velocity": 0.7 },
        { "kind": "rest", "id": "r1", "at": [1, 4], "dur": [1, 8], "dots": 0 }
      ]
    }]
  }],
  "relations": [
    { "kind": "beam", "id": "b1", "eventIds": ["n1", "n2"] },
    { "kind": "slur", "id": "s1", "from": "n1", "to": "n4" }
  ]
}
```

AI authoring should use a smaller draft-command union, not the complete graph schema.

Commands should cover notes, named chords, power chords, sequences, and hand groups.

A normalizer should assign IDs, expand shorthand, infer only documented defaults, and return path-specific validation errors.

Only a strictly validated normalized graph should enter persisted song data.

### Evaluation

| Criterion | Assessment |
|---|---|
| Classical notation | High. The model explicitly represents written structure and relationships. |
| Falling notes | Excellent after compilation into sounding occurrences. |
| Chord projection | Excellent. Harmonic analysis reads events without rewriting them. |
| Playback highlighting | Excellent. Canonical IDs map to repeat-specific occurrence IDs. |
| Partial definitions | Excellent through a permissive draft schema and strict persisted schema. |
| AI validation | Excellent. Local schemas plus cross-reference validators produce actionable paths. |
| Import and export | High. Dedicated adapters can normalize MusicXML, MEI, and MIDI. |
| Editing complexity | Medium. Domain commands hide graph updates and invariant checks. |
| VexFlow | High through one score-to-VexFlow adapter. |
| OSMD | High through generated MusicXML, with an extra conversion boundary. |
| Verovio | High through generated MEI, with an extra conversion boundary. |
| Migration effort | Medium. Existing note events migrate cleanly, notation requires defaults. |
| Duplicate truth | Lowest when old progression arrays become projections only. |

### Advantages

- Matches application editing and AI workflows without copying an interchange format.
- Keeps score time exact while deriving real time from tempo.
- Makes incomplete AI content representable without weakening persisted invariants.
- Allows renderer replacement without changing stored songs.
- Supports source provenance and optional notation metadata cleanly.

### Disadvantages

- BreezyPiano owns the model, adapters, and validation rules.
- High-quality MusicXML round trips require a documented supported subset.
- Relation editing needs domain commands, not generic object mutation.

### Main repository changes

- Add a versioned score module with schemas, validators, migrations, and domain commands.
- Replace `buildSongNoteTimeline` with score-to-performance compilation.
- Convert chord UI fields into projections and editing commands.
- Rebuild VexFlow rendering from measures and voices.
- Add MusicXML import and export adapters.
- Expand AI tools around small draft fragments and repair feedback.

### Major risks

A custom model can quietly become an undocumented private standard.

Mitigate that risk with explicit MusicXML mappings, fixtures, round-trip tests, and a supported-feature table.

### Estimated size

Large, approximately six to ten developer-weeks for the core model, migration, rendering, playback, and AI validation.

Broad MusicXML fidelity would require later increments.

## Proposal 3: Standards-first MEI document

### Shape

Persist MEI 5.1 as the canonical score.

Use `xml:id` for stable identity and Verovio for engraving, timing queries, repeat expansion, and MIDI output.

Keep application-only metadata in a namespaced extension or a companion envelope.

```xml
<mei xmlns="http://www.music-encoding.org/ns/mei">
  <music><body><mdiv><score>
    <scoreDef meter.count="4" meter.unit="4" key.sig="1s" midi.bpm="96">
      <staffGrp symbol="brace">
        <staffDef n="1" clef.shape="G" clef.line="2"/>
        <staffDef n="2" clef.shape="F" clef.line="4"/>
      </staffGrp>
    </scoreDef>
    <section xml:id="verse"><measure xml:id="m1" n="1">
      <staff n="1"><layer n="1">
        <beam xml:id="b1"><note xml:id="n1" pname="f" accid="s" oct="4" dur="8"/></beam>
      </layer></staff>
      <staff n="2"><layer n="1"><rest xml:id="r1" dur="4"/></layer></staff>
    </measure></section>
  </score></mdiv></body></music>
</mei>
```

### Evaluation

| Criterion | Assessment |
|---|---|
| Classical notation | Excellent. MEI deeply represents notation, metadata, relationships, and scholarly variants. |
| Falling notes | Good. Derive events through Verovio timing APIs or an MEI parser. |
| Chord projection | Good. Requires a separate harmonic analyzer over MEI events. |
| Playback highlighting | Excellent with `xml:id`, SVG IDs, and Verovio timing queries. |
| Partial definitions | Weak to medium. Valid MEI expects substantial hierarchy. |
| AI validation | Medium. XML schema validation is strong, but repair prompts become verbose. |
| Import and export | Excellent for MEI; good for MusicXML through conversion. |
| Editing complexity | High. XML tree mutations must preserve order, references, and schema rules. |
| VexFlow | Medium. Requires an MEI adapter or a MusicXML conversion. |
| OSMD | Medium. Requires MusicXML conversion and may lose unsupported features. |
| Verovio | Excellent. MEI is Verovio's native input. |
| Migration effort | Largest. Current JSON, UI commands, and storage require replacement. |
| Duplicate truth | Medium. A companion app envelope can drift from MEI. |

### Advantages

- Uses a serious, extensible notation standard with excellent addressability.
- Verovio provides engraving, SVG identity, timing queries, MIDI, and repeat support.
- Rich metadata and provenance support future scholarly or archival needs.

### Disadvantages

- MEI's breadth greatly exceeds current product needs.
- JSON-first React editing becomes XML-centric.
- AI models generate smaller JSON fragments more reliably than complete linked XML documents.
- OSMD and direct VexFlow integration become indirect.
- Verovio ignores unsupported MEI elements during load and subsequent MEI output.

### Main repository changes

- Replace persisted song music with MEI text or an MEI document store.
- Replace the VexFlow renderer with Verovio, or maintain an MEI-to-VexFlow adapter.
- Add MEI query and mutation commands for every song edit.
- Add draft JSON fragments that compile into valid MEI.
- Convert existing songs into MEI with generated notation defaults.

### Major risks

Renderer behavior could shape canonical data choices too strongly.

Namespaced application metadata may reduce interoperability.

MusicXML conversion may lose unsupported MEI details.

### Estimated size

Extra-large, approximately ten to sixteen developer-weeks before production parity.

Full editor quality and conversion fidelity would extend that estimate.

## Why MusicXML should not be canonical

MusicXML is designed for score interchange and broad notation coverage.

Those strengths do not automatically make it a good application domain model.

Its ordered XML stream uses cursor-moving `backup` and `forward` elements for polyphony.

Simple edits can therefore require non-local serialization changes.

MusicXML also carries sounding, notated, and layout data in overlapping structures.

BreezyPiano needs explicit application concepts such as hand groups, AI drafts, guidance state, and chord projections.

Embedding those concepts inside MusicXML risks extensions or a second companion model.

That approach recreates duplicate truth while preserving XML editing complexity.

MusicXML remains the best primary interchange target for mainstream notation software and OSMD.

It can also serve as a notation boundary when OSMD provides better engraving than the direct VexFlow adapter.

It should become canonical only if lossless round trips with notation applications outrank BreezyPiano editing and AI ergonomics.

## Decision matrix

Scores range from 1, weakest, to 5, strongest.

| Criterion | Weight | Minimal | Balanced | MEI-first |
|---|---:|---:|---:|---:|
| Classical notation | 5 | 3 | 5 | 5 |
| Falling notes and playback | 5 | 5 | 5 | 4 |
| Chord projection | 4 | 4 | 5 | 4 |
| Stable highlighting | 5 | 4 | 5 | 5 |
| Partial AI definitions | 5 | 5 | 5 | 2 |
| Validation | 5 | 3 | 5 | 4 |
| Import and export | 4 | 3 | 4 | 5 |
| Editing simplicity | 5 | 4 | 4 | 2 |
| Renderer flexibility | 3 | 3 | 5 | 3 |
| Migration cost | 4 | 5 | 3 | 1 |
| Single-source safety | 5 | 2 | 5 | 3 |
| Weighted total |  | 176 | 226 | 166 |

The totals express product fit, not standard quality.

## Recommendation

Choose Proposal 2.

Keep the accepted timed-note decision, but deepen it into a structured score graph.

Use MusicXML 4.0 for import, export, and optional OSMD rendering.

Keep direct VexFlow initially, then compare OSMD using representative piano fixtures.

Use MEI and Verovio only if advanced engraving, scholarly metadata, or ID-driven SVG interaction becomes strategically important.

Keep MIDI at capture and playback boundaries.

## First three milestones

1. Define score version two, rational time, stable IDs, validation, and legacy migration.
2. Compile score data into playback, falling notes, highlighting occurrences, and chord projections.
3. Render explicit measures and voices, then add MusicXML import and export with round-trip fixtures.

## Owner decisions

- Decide whether exact external notation round trips are a core promise.
- Decide whether repeated passages retain one written note ID or materialize repeated note copies.
- Decide whether hand assignment belongs to notes, voices, groups, or all three with precedence rules.
- Decide whether chord edits rewrite notes or remain annotations until explicit conversion.
- Decide the supported MusicXML subset and acceptable import-loss policy.
- Decide whether direct VexFlow remains primary or OSMD becomes the notation boundary.
- Decide whether user performance timing stays separate from the written score.

## Suggested proof fixtures

- Two-voice grand staff with cross-staff notes.
- Dotted rhythms, tuplets, beams, ties, slurs, and dynamics.
- Key changes with courtesy accidentals.
- Nested sections with first and second endings.
- Simultaneous notes sharing pitch but differing voice and duration.
- AI drafts missing meter, voice, hand, or notation metadata.
- MusicXML import, edit, export, and reimport with stable musical IDs.
