# Musical Theory Primer for Song Timing

## Notes and chords

A **note** is one pitched sound. A score note has a pitch, a start time, and a duration.

A **chord** is a group of notes heard together as a harmony. Its name describes the harmony, while its notes determine what sounds.

A **chord annotation** names a harmony over a time span. The annotation has its own start and duration. Its linked chord tones can have separate timing details.

A **sequence** is a chord whose tones sound at different times. Each sequence note has a timing offset relative to the chord. Moving the chord keeps those offsets and durations.

An **unlinked melody note** is not part of a chord annotation. Moving or resizing a chord does not move that note.

## Musical time

The **timeline** orders events from beginning to end. Notes and chord annotations can both occupy it, but they describe different things: notes describe sounds, and annotations describe harmony.

A **beat** is a regular pulse used to count music. A **measure**, also called a **bar**, groups beats according to a time signature.

A **time signature** has a numerator and denominator. The numerator counts denominator units in a measure. The denominator names the note value used as one unit.

For example, **6/8** contains six eighth-note units per measure. This editor counts each eighth-note unit for timing controls. Musicians may also feel two larger dotted-quarter pulses in a 6/8 measure.

A **quarter note** lasts one quarter-note unit. An **eighth note** lasts half as long as a quarter note. A duration can span part of a measure, one measure, or multiple measures.

A **tick** is the score graph's small integer unit for precise timing. Breezy Piano stores 960 ticks per quarter note. Ticks are an internal measurement, not a note value musicians need to count.

## Chord order and spans

A **chord span** is the interval from a chord annotation's start to its end. Chord spans in one section cannot overlap, but the score can contain a gap with no chord annotation.

A **contiguous progression** has no gaps: each chord starts when the previous chord ends. The Chords view edits these progressions contiguously.

The visible chord order is playback order. Reordering chords rearranges the song's harmony sequence. Each chord keeps its duration, then starts are recomputed to make the reordered progression contiguous.

**Duration controls** change how long a chord lasts. They shift later chords to preserve a contiguous progression. Shortening a chord removes empty measures at the section's end.

**Boundary controls** move a chord's start by resizing the preceding chord. The selected chord keeps its duration, and later chords stay in place.

## Song structure

A **section** is a named part of a song, such as a verse or chorus. A **section repeat** is a playback instruction; it repeats the section without copying its written notes.

The **score graph** is the canonical song model. Views such as Chords, Notes, and Falling notes project different information from that model.
