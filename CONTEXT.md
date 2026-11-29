# Practice activity

Practice activity records how a player uses Breezy Piano and what they play. It gives the AI coach continuity across practice and conversations.

## Language

**Browser data**:
Data created by an unsigned-in user and stored in that browser. It remains separate from account data.
_Avoid_: Local account data

**Data carryover**:
The one-time choice to add browser data to a Breezy Piano account.
_Avoid_: Import choice, sync choice

**Account data**:
The data associated with a signed-in Breezy Piano account and shared across its devices.
_Avoid_: Browser data

**Appearance theme**:
A visual color palette chosen for the app's presentation.

**Practice activity**:
An ordered record of player note input and meaningful Breezy Piano actions.
_Avoid_: Session log, telemetry

**Performed note**:
A note the player enters through MIDI or the computer keyboard, with its pitch and timing.
_Avoid_: Playback note, selected note

**Note selection**:
A piano key the player toggles on screen while constructing or changing a voicing.
_Avoid_: Performed note

**Practice attempt**:
An explicitly bounded guided-practice run or song playback run.
_Avoid_: Inferred attempt

**Activity summary**:
A concise account of practice activity supplied privately to the AI coach.
_Avoid_: Chat message, transcript

## Song timing

**Score graph**:
The canonical, versioned song model containing sections, measures, notes, and chord annotations.

**Note event**:
A pitched sound with its own start and duration on the playback timeline.

**Chord annotation**:
A named harmony span with an independent start, duration, and links to its chord tones.

**Chord voicing**:
The ordering, octave placement, and spacing of a chord's tones. An inversion is one kind of voicing.

**Song key**:
The song's tonal center and mode used as the reference for chord relationships. It is distinct from a measure's key signature.

**Key signature**:
The notated sharp or flat pattern that applies within a measure.

**Linked chord tone**:
A note assigned to a chord annotation; its harmony playback follows that annotation's span.

**Sequence note**:
A chord tone with timing relative to its chord; moving the chord preserves that internal timing.

**Unlinked melody**:
A note not assigned to a chord annotation; chord edits leave its timing unchanged.

**Gap**:
A span of score time with no chord annotation. The score model permits gaps.

**Contiguous progression**:
An ordered chord sequence where each chord begins when the preceding chord ends.

**Compact arrangement**:
A song arrangement that presents each named section once and preserves its distinct chord changes. Playback plays each section once.

**Lyric line**:
Text associated with one chord row and displayed beneath that row.

**Chord duration marker**:
The dots, bar, and optional multiplier beneath a chord chip; dragging its right edge changes the chord's duration in denominator units. Section playback sustains chord notes for that duration through MIDI or app audio.

App audio defaults to direct piano samples with natural decay. `BREEZYPIANO_AUDIO_SUSTAIN_MODE=oscillator` adds a quiet sustained tone beneath the sample, while `loop` sustains detected portions of the piano sample. Sequence tones may overlap in one playback run; a new preview or explicit stop cancels the active run.

Speaker playback tuning compares 50 ms RMS windows: chord-body dips and transition attack peaks should stay within 3 dB of the preceding level. Set `BREEZYPIANO_AUDIO_SUSTAIN_MODE` to `oscillator` or `loop` before building or starting the dev server to select either sustain implementation. Loop mode uses loops only when every chord note supports one for its duration; otherwise the whole chord uses the oscillator bridge.

**Overlap**:
Two chord annotation spans sharing score time. Chord annotations in one section cannot overlap.

**Beat**:
A musical pulse unit. Its notation value depends on the time signature's denominator.

**Measure (bar)**:
A time-signature-defined group of beats. One measure's length follows its numerator and denominator.

**Time signature**:
Two numbers: the numerator gives denominator-unit count per measure; the denominator names the unit.

**Denominator unit**:
The note value named by the time-signature denominator. In 6/8, one measure contains six eighth-note units.

**Tick**:
The score graph's small integer timing unit. This project stores 960 ticks per quarter note.

**Bar and beat position**:
A readable measure-and-beat location for a chord span on the song timeline.

**Section repeat**:
A playback instruction that repeats a section without duplicating its written score notes.

## Continuous voice

**Voice session**:
One uninterrupted period of microphone listening, from starting capture until stopping it.

**Speech clip**:
One bounded segment of captured audio submitted for transcription. One voice session can produce several clips.

**Voice turn**:
A transcribed utterance awaiting or receiving an app action, conversational reply, or discard decision.

**Audio scenario**:
A labeled recording or audio composition with expected speech boundaries and clip behavior.

**Reference transcript**:
Reviewed words actually spoken in an audio scenario. A mocked transcription response is not a reference transcript.

## Song organization

**Song group**:
A named collection of songs that can remain empty until deleted.
