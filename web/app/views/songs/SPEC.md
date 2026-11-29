# Song view specification

## Purpose

Song view is the editable, playable representation of a song. A section contains canonical timed note events, optional chord labels, and one section-level playback control.

- SONG-SPOTIFY-001: A song may persist one validated Spotify track URL independently of its guide playback data.
- SONG-SPOTIFY-002: A song with a Spotify track URL shows one Spotify icon menu with app and web actions; the app action includes the Spotify icon.
- SONG-SPOTIFY-003: A song without a Spotify track URL shows a muted Spotify menu whose `Add Spotify link` action opens an in-app URL prompt.
- SONG-SPOTIFY-004: Saving a Spotify URL normalizes it to the canonical `https://open.spotify.com/track/<id>` form and persists it after reload.
- SONG-SPOTIFY-005: Activating a linked Spotify action opens the track URL in a separate browser context without starting or synchronizing Breezy Piano guide playback.
- SONG-SPOTIFY-008: Paid connected users can start the linked track through Spotify playback control without changing Breezy Piano guide playback.
- SONG-SPOTIFY-009: Paid connected users can pause, rewind five seconds, and advance five seconds through Spotify playback control.
- SONG-SPOTIFY-010: Paid connected users can view playback state and choose an available Spotify Connect device; the last device choice is remembered on that device.
- SONG-SPOTIFY-011: Spotify control icons show disconnected, Breezy Piano plan, Spotify Premium, unavailable-device, rate-limit, and playback errors with their specified color and message states.
- SONG-SPOTIFY-012: [manual] A paid account with Spotify Premium can control a real active Spotify device while Breezy Piano guide playback remains unchanged.
- SONG-SPOTIFY-013: Playback controls pause only when the linked song is the track currently playing; otherwise their primary action starts the linked song.
- SONG-SPOTIFY-014: The Songs view performs at most one recurring Spotify playback poll at a time, regardless of linked-song count.
- SONG-SPOTIFY-015: Disconnected playback, including signed-out users, keeps its controls visible and muted without requesting playback; the muted Spotify icon opens Settings, while unconfigured connection errors stay hidden.
- SONG-SPOTIFY-016: Connected playback uses compact device, rewind, play/pause, and forward icons beside the song's Spotify links; the track title and elapsed time appear below them without a progress bar.
- SONG-SPOTIFY-017: Users without Breezy Piano playback entitlement see disabled controls with a Breezy Piano plan hint; Spotify Premium restrictions name Spotify Premium.
- SONG-SPOTIFY-018: Spotify playback stories show each state inside a representative app shell and song view.
- SONG-SPOTIFY-019: State hints open on hover, keyboard focus, or tap; they remain available without blocking the control's action.
- SONG-SPOTIFY-020: Spotify stories include distinct playback states and omit duplicate reconnect and unconfigured-playback variants.
- SONG-SPOTIFY-021: The Songs story uses the production BPM, guide playback, and transpose controls.
- SONG-SPOTIFY-022: A stale remembered Spotify device warns users but leaves the device picker available when replacement devices exist.
- SONG-LAYOUT-005: [manual] Song BPM and guided play controls appear before the transpose control, with Spotify actions to their right.

- SONG-MUSIC-001: Every note event stores an id, pitch, start, duration, and hand assignment.
- SONG-MUSIC-002: Note-event timing is stored in beats; playback derives seconds from the song BPM.
- SONG-MUSIC-003: Note events preserve velocity when supplied, while velocity may remain unset during editing.
- SONG-MUSIC-004: Note events are the source of truth for pitched note playback; chord annotations define harmony spans independently.
- SONG-MUSIC-005: A chord label may describe note events without replacing them or discarding their timing.

- The section name input expands to fit its current text.
- SONG-SECTION-001: Song sections have a compact insert divider after each section; its subtle themed plus button appears on hover or keyboard focus and inserts a new section at that position without adding excess vertical spacing.
- SONG-SECTION-002: A song with no sections displays an editable blank `New section` and its Add chord input without saving a section until the user edits it.
- SONG-LAYOUT-039: Focusing the song title, artist, or section name input does not change its position or surrounding layout.

## Lyrics

- PIA-9-LYRICS-001: Every chord line in a song section has one editable lyrics field directly above that line.
- PIA-9-LYRICS-004: Editing a lyrics field changes only that line's lyrics text.
- PIA-9-LYRICS-007: Lyrics fields contain lyrics text only; clicking or dragging a chord never inserts chord labels into lyrics.
- PIA-9-LYRICS-008: Each lyrics field defaults to one line and expands naturally when its lyrics wrap.
- PIA-9-LYRICS-009: The lyrics editor has no separate helper row and shows `Lyrics` as its empty-state placeholder.
- PIA-9-LYRICS-015: Lyrics editors use the theme's standard rounded corners.
- PIA-9-LYRICS-014: [manual] The empty `Lyrics` placeholder is visible only while its lyrics editor is hovered.
- PIA-9-LYRICS-010: Sequential typing in the lyrics editor preserves the typed character order.
- PIA-9-LYRICS-011: Pressing Enter in a lyrics field preserves the newline in the saved lyrics text.
- PIA-9-LYRICS-013: Adding a newline to one lyrics field does not create, remove, or change another chord line's lyrics field.
- PIA-9-LYRICS-012: Blurring multiple lyrics fields preserves every field's latest text.

## Deletion

- SONG-DELETE-001: Deleting a song or section from its controls opens a confirmation dialog; cancel preserves it, confirm deletes it, and a prompt closes if its target disappears.
- SONG-DELETE-002: Confirmation copy identifies targeted songs, sections, groups, and practice results, and describes field changes, chord counts, and measure ranges accurately.
- SONG-DELETE-003: With voice input active before a deletion prompt opens, spoken “confirm” or the matching delete button label applies the current deletion; mismatched labels do not delete, spoken “cancel” preserves it, unrelated speech cannot start another action, and browser speech results and clips captured before the prompt cannot confirm it, and ordered clips retain their own capture state.

## Creation

- The Songs view has an Add chord text input.
- The user can type a chord name into the input.
- SONG-ADD-001: Add chord parsing accepts standard scientific pitch notation for an individual tone, including its octave.
- SONG-ADD-002: An individual tone is displayed in lowercase with its octave, such as `c2` or `c#2`.
- SONG-ADD-003: The octave in an individual-tone label identifies its scientific pitch octave, not its ordinal position on the keyboard.
- Typing shows autocomplete suggestions for known chords.
- The user can select an autocomplete suggestion.
- Pressing Enter creates a chord from the selected chord.
- Pressing Command/Ctrl-Enter creates a sequence from the selected chord.
- SONG-CHORD-ROW-001: Pressing Enter in an empty Add chord input creates the next chord line and focuses that line's Add chord input.
- SONG-CHORD-ROW-013: Command/Ctrl-Enter on a focused chord shard starts a new chord line after that shard.
- SONG-CHORD-ROW-002: Chord row breaks persist as visual layout metadata and do not change playback, timing, repeats, Notes view, or Falling notes view.
- SONG-CHORD-ROW-003: Removing a chord removes its row break; reordering preserves every chord's row except the chord explicitly moved across rows.
- SONG-CHORD-ROW-004: Each chord line has its own Add chord input at the end of that line.
- SONG-CHORD-ROW-008: An Add chord input is visible only while hovering its chord line; inputs for other lines remain hidden.
- SONG-CHORD-ROW-012: Resizing the song pane narrower does not wrap an Add chord input onto a new line; the chord shards retain their existing minimum width, and the input may extend slightly beyond the pane.
- SONG-CHORD-ROW-010: Adding a chord clears the Add chord input used for that insertion.
- SONG-CHORD-ROW-011: Removing the first chord of a lower line keeps that line break when the line still has chords.
- SONG-CHORD-ROW-005: Pressing Backspace in an empty Add chord input removes the previous chord in that line without removing the line break.
- SONG-CHORD-ROW-006: Pressing Backspace on the first chord of a lower line removes that line break and brings the line's chords into the preceding line.
- SONG-CHORD-ROW-007: Reordering a chord across a row break preserves each shard's display mode and does not convert chord-mode shards into sequences.
- SONG-UNDO-001: Command/Ctrl-Z undoes the latest song edit, including chord additions, removals, reorders, groups, and row breaks.
- SONG-UNDO-002: Command/Ctrl-Shift-Z redoes the latest undone song edit.
- Chord and sequence creation use the same input and autocomplete behavior.
- SONG-ADD-004: When Add chord parses a captured MIDI entry, its preview shows every recorded tone in played order.
- SONG-ADD-005: The captured-entry preview shows simultaneous tones together and exposes each tone's relative start and duration.
- SONG-ADD-006: When one MIDI tone or computer-keyboard key is played while Add chord is focused, the shard is added as a lowercase scientific tone label with its octave.
- SONG-ADD-007: When MIDI tones are parsed as a chord, the shard also retains the captured sequence's starts and durations.
- SONG-ADD-008: A chord parsed from captured MIDI can switch to Sequence mode and play its retained captured timing.
- SONG-ADD-009: Two simultaneously held MIDI tones that form a power chord are added as that power chord, not as a single tone.
- SONG-ADD-010: Add chord waits until all captured MIDI tones are released before parsing, so delayed finger additions become one chord or sequence.
- SONG-ADD-011: Add chord accepts uppercase or lowercase scientific single tones and named power chords, and stores both in the section progression.
- SONG-ADD-012: A captured MIDI shard in chord mode gives every chord tone one score onset; retained capture timing affects Notes view only when Sequence mode is selected.
- SONG-ADD-013: A chord created from played MIDI keys stores those exact pitches, including the played octave and inversion.
- SONG-ADD-014: Releasing MIDI or computer-keyboard notes while Add chord is focused adds the detected chord with its captured pitches after the 900 ms settle period.
- SONG-ADD-015: While Add chord is focused, note-on immediately replaces any draft with the detected chord or latest key, highlights the input while notes are held, and retains the preview until commit.
- SONG-ADD-016: Notes played without overlap inside the 900 ms settle period add as a sequence; overlapping notes can form a chord.

## Chords

- A chord represents notes played together.
- PIA-30-OVERVIEW-001: In Chords mode, `Chords overview` appears before the song sections and can be collapsed; existing songs are expanded by default.
- PIA-30-OVERVIEW-022: A new song starts with `Chords overview` collapsed, and adding chords does not automatically expand it.
- PIA-30-OVERVIEW-002: The overview shows each distinct chord identity once across the song, ordered by first appearance; chord quality, extensions, and slash bass distinguish identities, while octave and voicing do not.
- PIA-30-OVERVIEW-003: Each overview row shows its chord name and saved voicing, or root position. Chord tones have two-semitone padding, keyboards span an octave, and the song tonic aligns.
- PIA-30-OVERVIEW-004: The editable `Song key: <key>` label appears below the overview heading; no key label or vertical guide line appears above the keyboards.
- PIA-30-OVERVIEW-005: A song without an explicitly edited song key derives its key from the first measure's key signature, then applies the song transpose offset.
- PIA-30-OVERVIEW-006: Double-clicking or tapping the song-key label opens an accessible key editor; Enter or Save commits a valid major or minor key, Escape or Cancel discards the draft, and invalid input preserves the prior key.
- PIA-30-OVERVIEW-007: The editable song key persists separately from measure key signatures and affects overview theory only; it does not change song notes or playback.
- PIA-30-OVERVIEW-008: Editing a transposed song key sets the currently displayed key; later transpose changes shift the displayed key.
- PIA-30-OVERVIEW-009: Chord rows show chord names without Roman numerals.
- PIA-30-OVERVIEW-010: Note names appear only when the global `Show note names` setting is enabled.
- PIA-30-OVERVIEW-011: Voice commands can expand or collapse the overview and can open, fill, save, or cancel the key editor.
- PIA-30-OVERVIEW-012: Structured diagnostics record overview expand/collapse, accepted song-key edits with the normalized `songKey`, and invalid-key rejection reasons without raw invalid input.
- PIA-30-OVERVIEW-013: The overview reflects saved chord changes and transposition after browser or account data reload.
- PIA-30-OVERVIEW-014: One normalized chord analysis supplies each overview chord's identity, root spelling, quality, slash bass, inversion, piano notes, and Roman numeral.
- PIA-30-OVERVIEW-015: Chord names stay visible in a fixed far-left column while the overview keyboards scroll horizontally.
- PIA-30-OVERVIEW-016: Each expanded chord keyboard fits within its overview row.
- PIA-30-OVERVIEW-017: Narrow chord overviews scroll keyboard rows and their note labels together while chord names stay fixed at the far left.
- PIA-30-OVERVIEW-018: At 100% zoom on both pianos, every overview key matches the global piano key width at the same viewport size.
- PIA-30-OVERVIEW-020: At 100% zoom on both pianos, overview keys retain at least 95% of the global piano key height at each breakpoint.
- PIA-30-OVERVIEW-021: Overview keyboard rows have at most 8px of vertical gap, and the first keyboard begins within 8px of the song-key label.
- SONG-CHORD-OVERVIEW-022: Each overview keyboard starts and ends on a white key so its edge black keys are fully visible.
- SONG-CHORD-OVERVIEW-023: Every chord keyboard in one overview displays the same number of keys, aligned to the song key.
- SONG-CHORD-OVERVIEW-024: Each overview keyboard adds one white key of context before its chord-based range; chord tones, one-octave minimum span, and fully visible edge black keys remain in view.
- SONG-CHORD-OVERVIEW-025: Pinching or Ctrl-scrolling scales overview keyboards to 200%, or down to the smaller of 50% and the global piano size. Chord labels retain their size.
- SONG-CHORD-OVERVIEW-026: Overview zoom persists across songs and visits in the same browser.
- SONG-CHORD-OVERVIEW-029: Overview keys initially match the global piano's key size. A saved overview zoom takes precedence; voice reset matches the global piano.
- SONG-CHORD-OVERVIEW-027: Voice commands can increase, decrease, or reset overview zoom.
- SONG-CHORD-OVERVIEW-028: [manual] Pinch zoom works on Mac and Windows trackpads and mobile touchscreens without zooming the rest of the page.
- SONG-LAYOUT-001: On desktop, the selected song content fills the available middle pane width without reserving an empty secondary column.
- SONG-LAYOUT-002: [manual] The selected song has no enclosing card; its controls, overview, and sections sit directly in the centered middle pane.
- SONG-LAYOUT-003: When a song is selected, the Songs page header shows its editable title and `By` artist, while the main song card does not duplicate those fields.
- SONG-LAYOUT-025: Section names and section speaker controls have transparent backgrounds at rest, focus, and hover.
- SONG-LAYOUT-032: Section repeat multiplier controls are hidden by default; `NEXT_PUBLIC_ENABLE_SECTION_REPEAT_CONTROLS=1` restores them without changing repeat behavior.
- SONG-LAYOUT-033: Disabling classic notes and falling notes leaves Chords as the only visible song view; the other implementations remain available when enabled.
- SONG-LAYOUT-034: Section headers omit the clone icon and place collapse, speaker, and remove controls close to the section name; controls appear on hover or keyboard focus.
- SONG-LAYOUT-038: The vertical gap between a section's lyrics and the next section uses the standard compact section padding.
- SONG-LAYOUT-035: Section drag handles appear on hover or focus and float just left of the section name without entering the sidebar; the name begins at the former handle's left edge.
- SONG-CHORD-REMOVE-001: Chord shard delete controls remain fully opaque on hover and use a subtle theme destructive color for the icon, border, and surface.
- SONG-LAYOUT-004: The selected song title and artist use the same header typography and spacing as other middle-pane page headers.
- SONG-LAYOUT-018: The selected song header contains BPM, playback, transpose, Spotify, and display controls.
- SONG-LAYOUT-036: Song key and transpose controls are inside the same playback control group as BPM and playback.
- SONG-LAYOUT-037: Section header controls order collapse before speaker and sit immediately after the section name.
- SONG-LAYOUT-006: The editable song key appears beside the selected song title and artist, outside the overview body.
- SONG-LAYOUT-007: The song key appears without a label at the left edge of the transpose control group.
- SONG-LAYOUT-008: Song playback shows play and stop icons; BPM digits have no separate border, and Spotify controls share one bordered group.
- SONG-LAYOUT-009: Song display modes use a zero-gap segmented toggle group, with Spotify and display controls vertically centered.
- SONG-LAYOUT-012: Song visual modes appear as icon-only, tooltip-labeled segments inside the song playback control group.
- SONG-LAYOUT-013: The transpose group shows the song key, semitone decrement, current semitone offset, increment, and reset icons without a `Transpose` label.
- SONG-LAYOUT-014: The song key editor opens in a centered modal from every song display mode, with accessible save, cancel, and validation behavior.
- SONG-LAYOUT-015: The transpose offset has a tooltip that states the current semitone shift, including when the offset is zero.
- SONG-LAYOUT-016: The Songs index uses the same maximum width as Chord Explorer and Pinned chords; selected song content fills the available middle pane.
- SONG-LAYOUT-017: The Chords overview heading uses neutral uppercase tracked subsection styling, with its collapse chevron on the same baseline.
- SONG-LAYOUT-026: In Chords mode, song chords and lyrics occupy the left desktop pane, and the expanded overview occupies the right pane. The default split is equal, with a vertical divider when the song pane is at least 820px wide; narrower panes stack the overview before the sections. Voice commands collapse or expand the overview.
- SONG-LAYOUT-029: On wide screens, users resize the expanded overview and song panes by dragging their divider, using its arrow-key controls, or asking the voice coach. The default split is equal, each pane retains at least 320px, and voice resize requests set the overview share between 30% and 70%.
- SONG-LAYOUT-040: The expanded chord pane divider remains operable by pointer and keyboard with a compact gutter and a muted theme-colored hover or focus indicator.
- SONG-LAYOUT-041: Active wait-for-notes, metronome, and microphone timing toggles use a subtle theme-colored tint instead of a solid primary fill.
- SONG-LAYOUT-042: Song playback, transpose, and Spotify controls stay in one row with compact spacing; as the middle pane narrows, the AI chat pane covers controls that extend beneath it.
- SONG-LAYOUT-043: The final song section can scroll fully into view in the independently scrolling sections pane.
- SONG-LAYOUT-044: Focusing a lyrics line does not scroll the outer song pane; the sections pane handles its own focus scrolling.
- SONG-LAYOUT-030: Section repeat multipliers align directly after section content instead of at the far right.
- SONG-LAYOUT-031: With the overview minimized, the song content forms a horizontally centered, content-width column capped by the available pane width.
- SONG-LAYOUT-027: Main page content uses the shared 12–16px responsive page gutter; selected song content fills the available pane width so the overview and sections are not narrowed by a centered max-width cap.
- SONG-LAYOUT-028: The chord overview keyboard strip starts at the pane gutter instead of centering in the available width.
- SONG-LAYOUT-010: The selected song chord overview begins close below the page header.
- SONG-LAYOUT-011: The chord overview chevron matches section chevrons and appears on hover or keyboard focus.
- SONG-CHORD-REMOVE-001: Each chord remove control is attached to its top-right corner and overlaps the chord by about one quarter of the control's width and height.

## Transposition

- [SONG-TRANSPOSE-001] The Songs view shows a transpose control for the current song.
- [SONG-TRANSPOSE-002] Transposition stores a song-level semitone offset without rewriting the original chord or sequence data.
- [SONG-TRANSPOSE-003] The user can increase or decrease the offset by one semitone.
- [SONG-TRANSPOSE-004] The offset may contain any integer number of semitones.
- [SONG-TRANSPOSE-005] The displayed pitch-class offset wraps after twelve semitones and remains normalized from 0 through 11.
- [SONG-TRANSPOSE-006] Whole-octave displacement remains represented by the persisted offset and is indicated separately when nonzero.
- [SONG-TRANSPOSE-007] Resetting transpose sets the persisted offset to zero.
- [SONG-TRANSPOSE-008] Transposing a chord changes its root by the persisted offset.
- [SONG-TRANSPOSE-009] Transposing a slash chord changes its chord root and bass note by the same offset.
- [SONG-TRANSPOSE-010] Chord quality, extensions, inversions, and repeat counts remain unchanged.
- [SONG-TRANSPOSE-011] Transposed chord names use a consistent accidental spelling.
- [SONG-TRANSPOSE-012] Chord input represents the currently displayed transposed key.
- [SONG-TRANSPOSE-013] Saving an edited chord stores the equivalent untransposed chord while preserving the existing song offset.
- [SONG-TRANSPOSE-014] Transposing a recorded sequence shifts every recorded pitch by the persisted offset.
- [SONG-TRANSPOSE-015] Transposing a sequence preserves timing, duration, order, and simultaneous-note relationships.
- [SONG-TRANSPOSE-016] Section playback uses transposed chord and sequence pitches.
- [SONG-TRANSPOSE-017] MIDI output uses transposed chord and sequence pitches when MIDI output is enabled.
- [SONG-TRANSPOSE-018] The transpose offset applies to every section in the current song.
- [SONG-TRANSPOSE-019] The transpose offset persists after saving and reopening the song.
- [SONG-TRANSPOSE-020] Reordering, grouping, removing, and repeating chords remain unchanged by transposition.
- [SONG-TRANSPOSE-021] A song with no chords remains valid and shows a zero transposition.

## Sequences

- SONG-AI-SEQ-001: When an explicitly requested song part depends on ordered note pitches or timing, the AI adds it as one sequence shard, preserving the requested note order and timing.
- While the Add chord input is focused, Command/Ctrl-Enter captures the attached MIDI keyboard events since focus.
- A sequence records each note's pitch, duration, and relative start.
- A sequence preserves the relative timing between notes in beat units.
- A sequence preserves simultaneous notes and note order.
- A sequence is named after its first played note.
- A sequence name ends with an asterisk.
- The sequence name keeps its asterisk in the song shard list; the Chord Explorer also shows the active display mode.
- A sequence can be placed, grouped, reordered, and removed like a chord.
- During playback, a sequence plays notes with their recorded relative timing.
- A sequence keeps its timing after the song is saved and reopened.

## Chord shard timing data

- SONG-SHARD-001: Every chord shard stores its note pitches and timing metadata for every stored tone.
- SONG-SHARD-002: Timing metadata remains stored when the shard is displayed or played as a chord.
- SONG-SHARD-003: Linked chord tones follow their chord annotation's start and duration for harmony playback.
- SONG-SHARD-004: Sequence notes move with their chord while preserving internal offsets and durations; unlinked melody notes retain timing.
- SONG-SHARD-005: Saving and reopening a song preserves shard pitches, timing, duration, and display mode.
- SONG-CHORD-EDIT-001: Double-clicking a chord chip opens inline name editing; Enter saves a valid chord, and Escape cancels.

## Sequence preview in Chord Explorer

- The Chord Explorer shows the active sequence's recorded notes in their stored order and relative timing.
- Simultaneous recorded notes appear together.
- The preview remains idle while the sequence is active.
- The sequence does not autoplay or repeat while its shard remains active.
- Clicking the Chord Explorer speaker icon starts the active sequence from its first recorded note.
- Speaker playback shows each recorded key as it sounds, using its stored timing and duration.
- Starting playback again restarts the active sequence from its first recorded note.

## Chord and sequence display mode

- SONG-MODE-001: The Chord Explorer provides a `Chord` and `Sequence` toggle for the active chord shard.
- SONG-MODE-002: Changing the toggle changes only the active shard's display and playback mode.
- SONG-MODE-003: Changing display mode preserves the shard's pitches, timing metadata, and durations.
- SONG-MODE-004: Switching a sequence to chord mode plays all stored tones simultaneously for the app's standard chord duration.
- SONG-MODE-005: Switching back to sequence mode restores the stored relative starts and durations.
- SONG-MODE-006: A shard created as a chord has simultaneous stored starts and the app's standard chord duration.
- SONG-MODE-007: The selected display mode persists after saving and reopening the song.

## Chord grouping

- Chords remain in song order.
- A section may contain zero, one, or two implicit chord groups.
- The first group is the left-hand group and the second group is the right-hand group; this is positional meaning only.
- Do not render `L`, `R`, `left`, or `right` labels in the chord UI.
- A group is visually indicated by one subtle teal box around exactly two chords.
- SONG-GROUP-001: Each chord group contains at most two distinct chords; invalid legacy data is normalized before display.
- SONG-GROUP-002: Dropping a grouped chord onto a single chord creates a group from those two chords.
- SONG-GROUP-003: Regrouping a member of an existing hand group reuses that hand and preserves the other group.
- SONG-GROUP-004: Dropping a grouped shard in the lane removes it from its group and preserves other groups.
- SONG-GROUP-005: Dropping a grouped shard onto a single chord forms a group before the hover preview delay expires.
- A single chord never has a grouping box.
- Groups have clearly visible internal padding and a larger gap from neighboring groups/single chords.

## Drag and drop

- Dragging one single chord onto another creates a group.
- Chords can be reordered within a group.
- A chord can move between groups.
- A whole group can be reordered among single chords and other groups.
- Dragging a grouped chord to the single-chord lane removes it from its group.
- Reordering and grouping persist after reload.
- While dragging, the source shard leaves its original visible position and follows the browser drag image. There is no original widget in addition to the previewed end-state.
- When a shard rests over another chord, the target visibly takes on the finished group shape.
- When a shard leaves a group target, the temporary group shape disappears immediately.
- [SONG-DND-001] Reordering accepts a broad lane target and places only the dragged chord in the live insertion slot as the pointer moves.
- [SONG-DND-002] A reorder preview hides the dragged chord's original position and does not highlight the chords on either side of the insertion slot.
- [SONG-DND-003] A reorder preview remains stable when the pointer pauses on one side of a chord; adjacent chords do not repeatedly exchange places.
- [SONG-DND-004] The dragged chord's browser drag image follows the pointer throughout the drag.
- [SONG-DND-045] The browser drag image matches the dragged shard or whole group at its rendered size, including duration markers, current theme, and pointer grab position.
- [SONG-DND-046] Reordering within a group slides the sibling into the vacated slot and commits the previewed before/after order.
- [SONG-DND-047] Moving one shard outside its group collapses the source group and reorders only that shard; pointer-stationary reflow preserves the destination.
- [SONG-DND-048] The native drag source stays mounted until drop or cancellation, so preview changes cannot interrupt dragging.
- [SONG-DND-005] During reordering, the source slot collapses, remaining chords close the gap, and no second in-lane preview of the dragged chord is rendered.
- [SONG-DND-006] During reordering, the lane keeps its width, and each chord passed by the pointer slides quickly into the dragged chord's previous slot.
- [SONG-DND-007] Repeated left-to-right pointer updates replace the prior sibling transition, so passed chords settle without accumulating competing animations.
- [SONG-DND-008] Moving the left-most chord to the right side of the middle chord shifts that middle chord into the source slot as soon as the pointer crosses the middle chord, without waiting for the next gap.
- [SONG-DND-009] A pointer one pixel past the middle chord's midpoint is sufficient to settle the middle chord into the left chord's source slot.
- [SONG-DND-010] After crossing a chord midpoint, repeated drag events on the element under the stationary pointer keep the insertion slot stable.
- [SONG-DND-011] Reversing a reorder moves a passed chord back only after crossing its new slot midpoint, independent of animation progress.
- [SONG-DND-012] When dragging a chord over another chord, grouping is previewed only after resting over the target chord for at least 450 ms.
- [SONG-DND-013] In a section with more than three chords, a chord that has already been passed stays settled in its slid-into slot as the pointer continues across later chords; it does not snap back while the pointer approaches the next chord.
- [SONG-DND-014] A passed chord's slide-into-place animation keeps playing (rather than being cut short and snapping to its end position) when a later, unrelated preview update occurs elsewhere in the lane while it is still running, including the very first slide of a drag.
- [SONG-DND-015] Dragging a chord rightward across several later chords does not move or animate the chords that began to its left when each later chord is passed.
- [SONG-DND-016] After the first chord passes a later chord, that passed chord stays in its settled slot while the pointer travels toward the next chord.
- [SONG-DND-017] Reordering a chord within a multi-line row does not move it across the row break or target another row.
- [SONG-DND-018] Reordering the first chord within any lower row preserves that row's line break.
- [SONG-DND-019] Dropping a chord onto a chord in another row reorders it there instead of creating a group across row boundaries.
- [SONG-DND-020] Dropping a chord onto its row's Add chord input moves it to that row's end without editing or focusing the input.
- [SONG-DND-021] Reordering within one chord row does not temporarily move chords in another row.
- [SONG-DND-022] Reordering a chord right-to-left keeps it in its original row unless the pointer targets another row.
- [SONG-DND-023] Chords added to a multi-line canonical song persist after browser reload.
- [SONG-DND-024] Moving the first chord to its row's end keeps other rows stable and shifts only intervening chords.
- [SONG-DND-025] Dropping a row's last chord before the next row's first chord moves only the dragged chord across the row break.
- [SONG-DND-026] Dropping before the first chord of a lower row places only the dragged chord in that row.
- [SONG-DND-027] Dropping onto a grouped chord in another row reorders across rows without changing group membership.
- [SONG-DND-028] Active reorder targeting uses settled shard bounds while sibling slide animations are running.
- [SONG-DND-029] Group creation remains previewed during midpoint jitter, while a rightward crossing past the target midpoint starts reorder immediately.
- [SONG-DND-030] Group previews hide the dragged shard at its source while retaining the target group preview.
- [SONG-DND-031] Reordering a chord inside a group retains the target sibling and an adjacent, shard-sized empty source slot until drop.
- [SONG-DND-032] A group creation preview shows the target chord and an empty shard slot inside the finished group box.
- [SONG-DND-033] A whole-group reorder preview hides the source group while showing its destination slot.
- [SONG-DND-034] Group creation over a chord inside a compact repeat shows the finished group preview.
- [SONG-DND-035] Moving a shard out of a chord group collapses the source group when one shard remains.
- [SONG-DND-036] When a shard leaves a noncontiguous group, the remaining shard stays at its own lane position.
- [SONG-DND-037] After a stationary pointer starts an ungroup preview at the source group's edge, lane reflow does not retarget it and restore the source group.
- [SONG-DND-038] A grouped shard's preview over a single chord collapses its source group.
- [SONG-DND-039] Ungrouping one member inside a compact repeat keeps the repeat region around the remaining shard.
- [SONG-DND-040] A group hover preview applies only to its hovered chord; crossing the next chord's midpoint previews reorder.
- [SONG-DND-041] Dropping a grouped shard in the lane commits the ungroup preview.
- The live arrangement uses the same spacing and grouping shape as the finished result.
- A chord group is draggable from its outer area; it has no separate drag handle.

## Audio controls

- SONG-MIDI-1: When MIDI speaker output is enabled and an output is connected, the song speaker action sends its chord and sequence notes to that output.
- SONG-MIDI-2: When no MIDI output is available, the song speaker action always plays chords and recorded sequences through app audio.
- SONG-MIDI-3: If the selected MIDI output disappears during playback, subsequent song playback uses app audio.
- SONG-MIDI-4: If the selected MIDI output remains listed but is disconnected or closed, song playback uses app audio.

## Section repeats

- A section repeat control includes every repeat count from 1 through 8.
- The repeat control uses a neutral resting appearance.
- The repeat control may use a highlighted appearance only while focused or hovered.

- The section has one speaker control that plays the section's chords.
- Chords and groups do not have speaker controls.
- Empty chord areas do not show speaker controls.

## Musical repeat regions

- SONG-REPEAT-001: A repeat region references a contiguous measure range and a total play count of at least two without duplicating or deleting written notes.
- SONG-REPEAT-002: Playback and guided projections expand repeat regions into occurrences that retain source note IDs and occurrence indexes.
- SONG-REPEAT-003: Section repeats and inner measure-range repeats remain distinct and compose without changing written score data.
- SONG-REPEAT-004: Chords mode displays an inner repeated pattern compactly with a repeat count while section repeats retain their section-level control.
- SONG-REPEAT-005: Classical Notes mode renders standard repeat barlines for repeat regions; falling notes and playback expand those regions.
- SONG-REPEAT-006: An ambiguous AI repeat request asks for clarification; a confirmed repeat edit applies atomically and never deletes duplicate notes or chords.
- SONG-REPEAT-007: Guided targets map to the first inner-repeat occurrence within their selected section-repeat pass.

## Guided song playback

## Song display controls

- SONG-VIEW-001: The Songs view provides three adjacent display controls: Chords, Notes, and Falling notes.
- SONG-VIEW-002: Exactly one display control is visibly active at all times.
- SONG-VIEW-003: Chords is the default display mode when no mode was previously selected.
- SONG-VIEW-004: Chords mode shows the editable chord and sequence arrangement.
- SONG-VIEW-005: Notes mode shows classical staff notation flowing from left to right.
- SONG-NOTES-006: The classical Notes surface uses a dark Songs-view canvas with white notation and amber highlighting only for currently played notes.
- SONG-NOTES-007: The classical Notes surface presents separate treble and bass staves, with note positions and durations derived from canonical note timing.
- SONG-NOTES-008: Notes-specific styling is scoped to the notation surface and does not redesign the surrounding Songs view or application shell.
- SONG-NOTES-009: Beams connect the stem endpoints of adjacent short notes in the same rhythmic group, instead of floating independently above the noteheads.
- SONG-NOTES-010: Hollow half notes retain a stem, while only whole notes are hollow and stemless.
- SONG-NOTES-011: Classical Notes presents treble and bass as one grand-staff system with a connecting brace and shared vertical barlines.
- SONG-NOTES-012: Grand-staff measure lines align both hands to the same canonical timing boundaries.
- SONG-NOTES-013: The classical Notes surface renders inferred rests, dotted noteheads, and tuplet labels from canonical timing gaps and subdivisions.
- SONG-NOTES-014: The classical Notes surface renders slurs only for source-authored phrase relations and never infers them from note count.
- SONG-NOTES-015: During playback or active guidance, a translucent vertical playhead aligns with the active canonical note time.
- SONG-NOTES-016: Notes outside either five-line staff receive ledger lines at the correct pitch positions.
- SONG-NOTES-017: Canonical note velocity can produce a restrained dynamic marking without changing note timing or pitch.
- SONG-NOTES-018: The classical Notes surface uses a notation engraving renderer for note, beam, slur, rest, and barline geometry instead of independently positioned decorative shapes.
- SONG-NOTES-019: Narrow sheet music surfaces keep the full score horizontally scrollable and show a visible cue that more score is available.
- SONG-NOTES-021: Notes view aligns same-time notes for one hand, preserving independent durations.
- SONG-NOTES-022: [manual] Guided target noteheads are outlined; correctly played target notes brighten and glow individually, while unrelated notes remain unlit.
- SONG-NOTES-023: [manual] The playhead reaches the end of the final bar before song playback and its metronome stop; it remains visible and scrolls with the score.
- SONG-PLAY-027: [manual] Song guidance ignores played notes during a two-bar count-in, then begins tracking at the first target.
- SONG-PLAY-028: During the two-bar count-in, the Notes playhead moves at playback speed and may begin outside the visible score.
- SONG-PLAY-029: In guided playback, every matched chord or note cluster requires all notes from that press to be released before another target can match or show correct-note feedback, in either playback mode.
- SONG-NOTES-024: The playhead remains visible during count-in and after note-feedback redraws of the score.
- SONG-NOTES-025: Playback cursor updates move the playhead without re-engraving unchanged score notation.
- SONG-NOTES-026: Playback note changes update active-note highlighting without re-engraving the score.
- SONG-NOTES-027: Long scores allocate at least 180 pixels per measure and remain horizontally scrollable.
- SONG-NOTES-028: The playhead begins at the score's left edge during an opening rest.
- SONG-NOTES-029: Guided notehead feedback applies only to the current note occurrence.
- SONG-NOTES-030: Section playheads stop when the next section begins.
- SONG-PLAY-031: Song BPM cannot change during count-in.
- SONG-NOTES-STORY-002: Sheet music stories reproduce the Songs view keyboard shell and guided keyboard feedback.
- SONG-PLAY-024: [manual] Sheet guided play offers wait-for-notes and tempo-following modes; tempo mode advances through missed targets without counting them correct, and the choice lasts for the app session.
- SONG-PLAY-026: [manual] Voice commands can start or stop song playback and explicitly enable or disable wait-for-notes mode.
- SONG-NOTES-STORY-001: Storybook shows the sheet music in a Songs-view frame with empty, engraved, guided-highlight, and repeated-passage states; Notes is selected in its display-mode controls.
- SONG-VIEW-006: Falling notes mode shows timed vertical notes falling toward the global bottom keyboard.
- SONG-VIEW-007: Switching display modes changes presentation only and never changes song data.
- SONG-VIEW-008: The Songs view does not show a separate song keyboard or Chord Explorer panel.
- SONG-VIEW-009: Selecting a song chord updates the global bottom keyboard.
- SONG-VIEW-010: Song playback and sequence playback highlight their sounding notes on the global bottom keyboard.
- SONG-VIEW-011: The global bottom keyboard remains visible in every display mode.
- SONG-VIEW-012: The Songs view remains usable when no chord is selected.
- SONG-VIEW-013: Classical Notes and Falling notes are independently controlled by build-time feature flags, and disabled modes are not rendered or selectable.
- SONG-VIEW-014: When both optional notes-view flags are disabled, the Songs view hides the display-mode toggle while Chords remains the active presentation.
- SONG-VIEW-015: Classical Notes and Falling notes are disabled by default; each appears only when its build-time flag is set to `1`.
- SONG-VIEW-034: When Chords is the only enabled song view, the three-mode toggle is hidden.
- SONG-VIEW-016 [manual]: Falling notes fill the available space directly above the global keyboard, and note columns stay aligned with its visible keys while scrolling.
- SONG-VIEW-017: Falling notes follow the shared playback cursor, touch and pass through the keyboard at their scheduled time, then continue downward behind it.
- SONG-VIEW-018: A note highlights as correctly played only when its matching key is held during that note's scheduled time.
- SONG-VIEW-019: The global keyboard highlights every user-held key during Falling Notes playback, alongside playback notes.
- SONG-VIEW-020: Starting Falling notes playback begins with one empty 4/4 bar at the song BPM, then advances automatically whether chords are hit or missed.
- SONG-VIEW-021: Correct notes held during their scheduled occurrence highlight the falling note in both song-wide and section timelines while all user-held notes remain highlighted on the global keyboard.
- SONG-VIEW-022: Voice commands can start or stop the selected song's Falling notes playback.
- SONG-VIEW-023: Chords without authored note durations use the established 1200 ms chord length in Falling notes.
- SONG-VIEW-024: When Falling notes playback is stopped, its timeline opens at the first notes' count-in start position and scrolls upward through later notes; guided playback keeps the viewport fixed.
- SONG-VIEW-025: The one-bar Falling count-in appears as an empty runway before the first chord reaches the keyboard.
- SONG-VIEW-026: The paused Falling timeline reserves one empty 4/4 bar between the first notes and the keyboard.
- SONG-VIEW-027: Keyboard-aligned falling notes keep accessible pitch labels but do not print pitch names inside note blocks.
- SONG-VIEW-028: The global keyboard dock paints an opaque background through the bottom edge of the screen.
- SONG-VIEW-029: Falling playback reuses its derived note timeline while the song and section remain unchanged.
- SONG-VIEW-030: Guided Falling playback renders notes near the playback cursor and omits notes outside its visible runway.
- SONG-VIEW-031: Reloading Songs restores the selected song's visual mode, and Falling notes starts at the song beginning.
- SONG-VIEW-032: Paused Falling notes includes the one-bar count-in runway, placing the first notes where they appear when guided playback starts.
- SONG-VIEW-033: Starting Falling notes centers the global keyboard and note lanes on the selected song's pitch range.
- SONG-VIEW-034: The global keyboard centers the song pitch range on entry and ignores stale previews while waiting for active notes near visible edges.
- SONG-VIEW-035: Falling playback uses the selected song BPM for canonical and projected score notes.
- SONG-VIEW-036: Changing BPM during Falling playback preserves the current musical position.
- SONG-VIEW-037: Voice playback selects the requested song and rejects Falling playback when that mode is disabled.
- SONG-VIEW-038: Falling keyboard hints show the currently sounding note cluster.
- SONG-VIEW-039: Preview audio never counts as a user's correctly played Falling note.
- SONG-VIEW-040: Song display changes do not pause or rewind active Falling playback.
- SONG-VIEW-041: Generated score notes and chord annotations use the same selected chord sequence.
- SONG-VIEW-042: Falling playback derives frames only for the active song.
- SONG-VIEW-043: Falling benchmark task measurements include only tasks inside its sampling window, and clean up Storybook if browser launch fails.
- SONG-VIEW-044: Song centering includes pitch ranges made entirely of black keys.

## Chord projection

- SONG-PROJECTION-001: Chords mode can project canonical note events into readable chord labels without modifying the note events.
- SONG-PROJECTION-002: Projection recognizes inversions, slash chords, sevenths, extensions, suspended chords, and power chords when supported by the notes.
- SONG-PROJECTION-003: Projection chooses the simplest accurate chord label for each harmonic span.
- SONG-PROJECTION-004: Projection uses explicit timing boundaries and splits labels when the harmony materially changes.
- SONG-PROJECTION-005: When multiple chord labels are plausible, projection chooses the highest-confidence label and exposes alternatives in details.
- SONG-PROJECTION-006: A sequential passage with no meaningful harmony uses the first chronological tone followed by an asterisk.
- SONG-PROJECTION-007: A non-sequential passage with no meaningful harmony uses a neutral melody or note indicator.
- SONG-PROJECTION-008: Derived chord labels visibly identify their inferred provenance without cluttering the primary arrangement.
- SONG-PROJECTION-009: Editing a derived chord previews its effect and requires explicit confirmation before rewriting note events.
- SONG-PROJECTION-010: An explicit lossy conversion may simplify note events into chords, and the conversion supports undo or version history.

## Shared playback representation

## Canonical score graph

- SONG-SCORE-001: Every persisted song stores a versioned score graph with an explicit schema version and ticks-per-quarter resolution.
- SONG-SCORE-002: Score notes preserve stable IDs, sounding MIDI pitch, written pitch spelling, exact rational time metadata plus renderer ticks, optional hand, staff, voice, attack-group, and velocity metadata.
- SONG-SCORE-003: Score measures, staves, voices, rests, chord annotations, and notation relations use stable IDs and validated cross-references.
- SONG-SCORE-004: Score graph normalization assigns missing IDs and documented defaults but rejects missing essential musical fields with path-specific errors.
- SONG-SCORE-005: Score graph validation rejects duplicate IDs, invalid timing, invalid pitch, unknown references, and inconsistent measure boundaries.
- SONG-SCORE-006: Score graph changes are applied through domain commands and never mutate projections directly.
- SONG-SCORE-007: Chord annotations reference note IDs and never replace or discard note truth.
- SONG-SCORE-008: Repeat definitions remain playback instructions and do not duplicate written score notes.
- SONG-SCORE-009: Legacy progression, voicing, sequence, and mode fields are not written to newly persisted songs.
- SONG-SCORE-010: Valid score graphs compile into performance, notation, falling-note, and chord projections without mutating canonical score data.
- SONG-SCORE-011: AI song instructions describe compact chord, power-chord, sequence, and note-event drafts as inputs normalized into the validated score graph, including retrying path-specific validation failures.
- SONG-SCORE-012: Canonical score sections preserve lyrics and chord hand-group metadata, while sequence durations normalize into score ticks and project back to the established playback units.
- SONG-SCORE-013: The supported MusicXML 4.0 subset imports into a validated score graph and exports without discarding supported note timing, pitch, or repeat-barline data.
- SONG-SCORE-014: Chord annotations store independent start and duration ticks; gaps are valid, while annotations within a section may not overlap.
- SONG-SCORE-015: Existing stored songs migrate forward to canonical chord spans; invalid songs report their ID and validation paths without silent omission.
- SONG-SCORE-016: Legacy chord progressions migrate to one measure per chord using the measure time signature at each chord start.
- SONG-SCORE-017: Chord span edits preserve linked sequence-note offsets and durations, while unlinked melody timing remains unchanged.
- SONG-SCORE-018: Reload projection preserves explicit chord groups and never infers visual grouping from note hand assignments.
- PIA-28-001: Chord duration markers are the only visible timing controls; dragging their right edge adjusts duration in denominator-unit increments, with a one-unit minimum.
- PIA-28-002: Duration edits shift following chords to remain contiguous; shortening removes empty trailing measures.
- PIA-28-003: Chord timing edits keep the progression contiguous; the Chords view does not expose controls for creating gaps or moving chord starts independently.
- PIA-28-004: Chord order equals playback order; reordering carries each span and makes progression spans contiguous.
- PIA-28-005: Timing drag feedback shows the exact bar and beat while editing; duration dots, bars, and multipliers reflect the committed span.
- PIA-28-006: Timing edits update all song views immediately and commit as one undoable action.
- PIA-28-007: Chord duration widths are visually independent; dots count denominator units, a line marks one measure, and multipliers mark multiple measures.
- PIA-28-008: Timing control lifecycle events are logged when existing diagnostics do not cover edit start, commit, and failure.
- PIA-28-009: Chord duration markers expose a right-edge resize cursor and keyboard adjustment, without visible picker, slider, or start-position controls.
- PIA-28-010: Duration changes only during a pressed pointer drag; bar-and-beat feedback appears only after dragging begins, and the marker never starts chord reordering.
- PIA-28-011: Reordering chords carries each chord's duration with it.
- PIA-28-012: Duration edit feedback does not change chord lane layout or vertically move the chord while dragging.
- PIA-28-013: Multi-measure duration markers show the measure line, multiplier, and remaining beat dots.
- PIA-28-014: Chord shards are at least as wide as the minor-chord label, and duration markers remain within their shard width.
- PIA-28-015: Duration markers and their readouts show the chord's total bars and remaining beats, not its ending position.
- PIA-28-016: The duration tooltip and live edit feedback use the label "Chord duration:" followed by the current bars and beats.
- PIA-28-017: Chord shards are at least as wide as Gsus2, and duration markers are inset slightly from both shard edges.
- PIA-28-018: Beat-only duration dots are centered and spread across the marker; duration markers have clear vertical spacing below chord shards.
- PIA-28-019: A vertical resize cue appears while hovering over the duration marker's right-edge drag target.
- PIA-28-020: Each chord shard shows one remove control.
- PIA-28-021: Two beat dots use the same center spacing as three beat dots.
- PIA-28-022: The vertical resize cue aligns with the chord shard's right edge.
- PIA-28-023: The add-chord control aligns with the top of chord shards in its row, independent of duration-marker height.
- PIA-28-024: Duration multipliers are vertically centered on their measure line.
- PIA-28-025: The duration resize cue is taller than the marker while remaining below the chord shard.
- PIA-28-026: Section speaker playback honors each chord's configured duration through MIDI note-off or app-audio envelope timing, then releases promptly; direct sample mode retains natural sample decay.
- PIA-28-027: The Add chord input aligns with the chord chip top, not the combined chip-and-duration block.
- PIA-28-028: Lyrics render below their chord row and its duration markers.
- PIA-28-029: Chord duration markers sit half as far below their shards as before the spacing adjustment.
- PIA-28-030: The visible Add chord input aligns with the chord chip top.
- PIA-28-034: Hovering below the final lyrics row reveals an Add chord input; focusing it opens a pending chord row without a lyrics editor, and entered chords are added there with a lyrics editor appearing only after a chord is added.
- SONG-SPOTIFY-025: Spotify controls do not show an idle message when no track is playing.
- PIA-28-031: Sequence-backed section playback keeps every tone audible through its configured chord span, preserves overlapping tones, and advances at that span's end.
- PIA-28-032: In oscillator or loop sustain mode, app-audio chord playback keeps the rendered level within 3 dB through the chord body and across the next chord attack.
- PIA-28-033: When BREEZYPIANO_AUDIO_SUSTAIN_MODE=loop at build time, app audio loops detected sustain regions when every chord note supports one, then releases at note-off; otherwise the entire chord uses the oscillator bridge.
- PIA-28-035: App audio defaults to direct piano-sample playback with natural decay; `BREEZYPIANO_AUDIO_SUSTAIN_MODE=oscillator` selects the oscillator bridge, and `loop` selects looped sample sustain with oscillator fallback.

- SONG-NOTES-001: Chords, Notes, and Falling notes render from the same canonical note events.
- SONG-NOTES-002: Every display preserves pitch, timing, duration, velocity, hand assignment, simultaneous notes, ordering, and section boundaries.
- SONG-NOTES-003: Note events include transposition and configured repeats when deriving the playable arrangement.
- SONG-NOTES-004: Playback exposes one canonical cursor and active note-occurrence set; Chords, Notes, and Falling notes derive highlights from that state and retain its position when views change.
- SONG-NOTES-005: During guided playback, the current target and user progress overlay the selected representation rather than creating a fourth display mode.
- SONG-NOTES-006: Note-level guidance requires every simultaneous note in the current note cluster before advancing.
- SONG-NOTES-007: Chord-level guidance uses the existing chord-matching rules against the canonical note events.
- SONG-NOTES-020: Completing the final note-guidance cluster preserves the terminal chord-guide index when switching to Chords.

- `SONG-PLAY-001`: Each song has a persisted BPM setting, defaulting to 100 BPM when absent.
- `SONG-PLAY-002`: The Songs view provides a BPM control that accepts values from 40 through 240 BPM.
- `SONG-PLAY-003`: Changing the BPM control updates and persists only the current song's BPM.
- `SONG-PLAY-004`: The Songs view provides a toggleable `Play` control for guided song playback.
- `SONG-PLAY-005`: Activating `Play` starts a two-bar metronome lead-in before guided chord tracking begins at the first playable chord.
- `SONG-PLAY-006`: The metronome ticks on every beat at the configured BPM and accents beats 1 and 3 in each four-beat measure.
- `SONG-PLAY-007`: Guided playback identifies the current chord and the following chord in song order.
- `SONG-PLAY-008`: Guided playback uses the existing chord-matching rules to evaluate the user's played notes.
- `SONG-PLAY-009`: An incorrect chord leaves the current chord active and allows unlimited retries.
- `SONG-PLAY-010`: Guided playback advances only after the current chord matches successfully.
- `SONG-PLAY-011`: Repeated chords advance once for every configured chord repeat.
- `SONG-PLAY-012`: Repeated sections play every configured section repeat before guided playback advances onward.
- `SONG-PLAY-013`: Deactivating `Play` stops the metronome and guided chord tracking.
- `SONG-PLAY-014`: Reactivating `Play` restarts guided playback at the first playable chord.
- `SONG-PLAY-015`: Guided playback uses the song's displayed transposed chords.
- `SONG-PLAY-016`: Completing the final repeated chord shows the song as complete and does not advance further.
- `SONG-PLAY-017`: Completing the final repeated chord automatically deactivates the Play control and stops guided playback.
- `SONG-PLAY-018`: During guided playback, only the current chord shard has a primary-color yellow outline.
- `SONG-PLAY-019`: During guided playback, following chord shards keep their usual appearance, including when another section contains the same chord name.
- `SONG-PLAY-020`: Before the current chord matches, it has a primary outline while the following shard keeps its usual appearance.
- `SONG-PLAY-021`: After the current chord matches successfully, its shard uses the primary golden fill while the following shard keeps its usual appearance.
- `SONG-PLAY-022`: Releasing any note from the successfully matched chord removes its golden fill.
- `SONG-PLAY-023`: Guided current and matched chord shards do not use a golden bloom or glow.
- `SONG-PLAY-024`: When a repeated guide occurrence maps to the same physical shard as the current occurrence, current styling takes precedence over matched styling.
- SONG-PLAY-032: The audible metronome starts enabled and can be toggled independently for each song beside the wait-for-notes control.
- SONG-PLAY-033: Voice commands can turn the selected song's audible metronome on or off.
- SONG-PLAY-034: Matching a guided chord immediately changes the global keyboard hint to the next chord; matching the penultimate chord advances to the final chord.
- SONG-PLAY-037: After all notes from a matched press are released, subsequent presses can match targets sharing those pitches.

## Keyboard guidance

- SONG-KEYBOARD-001: When keyboard note names are shown, only C keys include an octave label, such as `C4`.
- SONG-KEYBOARD-002: Other displayed keyboard keys show only their pitch class, such as `D`, `F#`, or `B`.
- SONG-KEYBOARD-003: The global keyboard highlights currently held MIDI keys instead of stale selected chord notes while MIDI keys are held.
- SONG-KEYBOARD-004: With no MIDI keys held, the global piano and its Playing indicator remain inactive even when a chord is selected; held MIDI keys alone drive both.
- SONG-GUIDE-001: Guided practice uses the global bottom keyboard without a separate heading or status header above the keyboard.
- SONG-KEYBOARD-005: During guided chord playback, current chord keys use the same grey fill as selected chord keys outside guided play, without outlines.
- SONG-KEYBOARD-006: The global keyboard does not highlight upcoming chord notes during guided chord playback.
- SONG-KEYBOARD-007: Guided chord hints suppress selected-key previews during count-in and all active playback, including the final chord tail, then restore them after playback stops.
- SONG-KEYBOARD-008: After a guided chord matches, the grey global-keyboard hint shows the next chord while held notes retain their separate styling.
- SONG-KEYBOARD-009: The global piano dock contains only the keyboard; active guide microphone timing appears in song playback controls as an accessible icon button.
- During guided practice and song playback, every target key must belong to the named chord, including inversions and slash-chord bass notes.
- A saved voicing may change the octave or inversion, but if its pitch classes no longer match the chord name it is ignored and the named chord's default voicing is shown.
- Theme primary outlines identify the current chord shard; following shards retain their usual appearance; held keys use separate keyboard-state styling.

- SONG-LAYOUT-038: In the side-by-side Chords view, the chord overview and song sections fill the space down to the global piano and scroll independently within their panes.
- SONG-PLAY-035: Metronome on/off changes are recorded in guided-play diagnostics.
- SONG-PLAY-036: Muting the audible metronome preserves the active guide's beat phase when sound is re-enabled.

## Guided diagnostics logging

- `SONG-LOG-060`: Each guided run receives a unique `guideRunId`.
- `SONG-LOG-061`: Guide logs include song, section, chord, repeat, and guide indexes.
- `SONG-LOG-062`: Play controls log clicks, disabled state, requested action, and resulting state.
- `SONG-LOG-063`: Guided state transitions log previous and next playback, progress, target, following chord, and visual mode.
- `SONG-LOG-064`: Guide evaluations log expected notes, actual notes, matching mode, result, and rejection reason.
- `SONG-LOG-065`: Aggregate MIDI attempts include start, end, ordered notes, duration, detected chord, and result.
- `SONG-LOG-066`: Verbose mode logs every raw MIDI note-on and note-off event.
- `SONG-LOG-067`: Verbose mode logs every raw click with target role, accessible name, element ID, view, coordinates, and modifiers.
- `SONG-LOG-068`: Verbose mode logs every raw keyboard press with key, code, repeat, modifiers, target, and editable-field status.
- `SONG-LOG-069`: Keyboard logs record whether the application handled, ignored, or prevented each key.
- `SONG-LOG-070`: Sensitive input values and unnecessary personal data are never logged.
- `SONG-LOG-071`: Pointer movement and other high-frequency events are excluded.
- `SONG-LOG-072`: Normal React renders do not create log entries.
- `SONG-LOG-073`: Targeted React state logs identify the action causing each relevant state transition.
- `SONG-LOG-074`: Log transport records queued, acknowledged, failed, and retried batches.
- `SONG-LOG-075`: Aggregate diagnostics remain enabled; verbose raw input diagnostics are enabled by default and can be disabled.
- `SONG-LOG-076`: Guided visual snapshots record the complete semantic state of every guide occurrence, keyed by section, section repeat, chord, and chord repeat indexes.
- `SONG-LOG-077`: Guided visual snapshots are emitted after guide start, stop, advance, completion, restart, and MIDI release state changes.
- `SONG-LOG-078`: Guide start and state logs include the song title, artist, section names, target modes, and a safe target fingerprint.
- `SONG-PLAY-025`: Guided playback uses each shard's persisted display mode when deriving its playable targets.
- `SONG-PLAY-026`: Section speaker playback highlights the current chord with the theme primary fill, previews the next chord with a theme primary outline, and marks the sounding notes gray on the global piano.

## Verification contract

Every change to this view must preserve or update this specification, add focused assertions for changed behavior, and produce fresh visual evidence. The canonical commands are:

```sh
npm run test:components
npm run test:unit
npm run verify
```

Drag/drop, MIDI sequence editing, transpose persistence, and chord display remain
manual view-level checks because their former browser journeys were removed.

- [SONG-DND-042] Dropping a whole chord group commits the before/after insertion position shown by its reorder preview.
- [SONG-DND-043] A chord group drag belongs to its source song and section; dropping in another section or song leaves both unchanged.
- [SONG-DND-044] Self drops and invalid reorder targets preserve chord order and group membership, including noncontiguous groups.
