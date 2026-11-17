# Chord Explorer view specification

## Purpose

Chord explorer is the primary workspace for naming, hearing, inspecting, and editing chords. It supports typed chord lookup, keyboard construction, MIDI/camera detection, inversion exploration, music-theory explanation, and pinning chords for later recall.

## Navigation and layout

- The navigation item is labelled `Chord explorer`.
- The page heading is `Chord explorer` with the subheading `Your personal chord explorer`.
- The view has a chord-exploration panel and, when enabled, a camera/detection panel.
- CHORD-EXPLORER-LAYOUT-1: The view does not render a separate inline piano keyboard above its chord details.
- CHORD-EXPLORER-LAYOUT-2: Chord selection and chord construction update the global bottom keyboard.
- CHORD-EXPLORER-LAYOUT-3: Chord lookup and selected chord details render without an enclosing panel.
- CHORD-EXPLORER-LAYOUT-4: Selected chord details have no additional bordered or filled container.
- CHORD-EXPLORER-LAYOUT-5: Chord Explorer content uses the same top margin as the selected Songs view.
- The layout must remain usable on desktop and mobile without horizontal overflow.

## Chord lookup

- The chord-name field is labelled `Chord name` and accepts names such as `Fadd9`, `Dm7`, `C/E`, and `G9`.
- A valid chord selection updates the keyboard, chord name, display name, theory, and playable notes.
- While the field is focused, a recognized completion may be shown; `Tab` accepts it.
- An invalid or unrecognized chord shows a clear error state rather than stale chord details.
- `Escape` first leaves the field and then clears the chord selection.

## Keyboard and MIDI interaction

- The global piano keyboard is interactive: clicking a key toggles that MIDI note in the selected voicing.
- CHORD-EXPLORER-KEYBOARD-1: When keyboard note names are shown, only C keys include an octave label, such as `C4`.
- CHORD-EXPLORER-KEYBOARD-2: Other displayed keyboard keys show only their pitch class, such as `D`, `F#`, or `B`.
- CHORD-EXPLORER-KEYBOARD-6: The global keyboard does not display the currently played chord or tone above its keys.
- CHORD-EXPLORER-KEYBOARD-7: The global piano dock uses only minimal framing around the keyboard.
- CHORD-EXPLORER-KEYBOARD-8: Selected chord tones appear as gray previews on the global keyboard, matching AI chord keyboards.
- CHORD-EXPLORER-KEYBOARD-9: Global keyboard centering includes selected gray chord tones alongside currently played notes, using its existing deadband and throttle.
- CHORD-EXPLORER-KEYBOARD-11: Selecting a song chord shard centers the global keyboard around that shard's stored pitches.
- CHORD-EXPLORER-KEYBOARD-10: The global piano opens with C4 centered unless a song pitch range determines its initial view.
- The selected notes are highlighted and can be converted into a detected chord.
- A single selected note is shown as a detected note, not as a chord.
- An unrecognized collection of notes shows an explicit not-recognized state.
- Incoming MIDI can update held notes, detected chord, selected keys, and optional app playback.
- CHORD-EXPLORER-MIDI-1: When MIDI speaker output is enabled and an output is connected, the Chord Explorer speaker action sends the selected notes to that output by default.
- CHORD-EXPLORER-MIDI-2: When MIDI speaker output is disabled or unavailable, the Chord Explorer speaker action always falls back to app audio.
- CHORD-EXPLORER-MIDI-4: If the selected MIDI output disappears during playback, subsequent Chord Explorer playback uses app audio.
- CHORD-EXPLORER-MIDI-5: If the selected MIDI output remains listed but is disconnected or closed, Chord Explorer playback uses app audio.
- Detected notes show the detected chord, note names, and confidence when available.

## Chord details and actions

When a chord is selected, show:

- chord name and display name;
- a speaker action that plays the current voicing;
- a pin/unpin action;
- inversion choices when the chord has multiple inversions;
- music theory including structure, character, and voicing;
- history and common use in every chord details card, including compact cards.
- CHORD-EXPLORER-THEORY-2: Every parsable chord quality receives theory text; uncovered qualities emit a diagnostic warning for later refinement.

Selecting an inversion changes the selected voicing and keyboard highlights. Slash chords do not expose the ordinary inversion selector.

## Song chord shard mode

- CHORD-EXPLORER-SHARD-1: When a song chord shard is active, the explorer provides a `Chord` and `Sequence` toggle.
- CHORD-EXPLORER-SHARD-2: The toggle applies only to the currently active chord shard.
- CHORD-EXPLORER-SHARD-3: Both modes use the shard's stored pitches, timing metadata, and durations.
- CHORD-EXPLORER-SHARD-4: Chord mode plays all shard tones simultaneously for the app's standard chord duration.
- CHORD-EXPLORER-SHARD-5: Sequence mode plays the shard tones using their stored relative starts and durations.
- CHORD-EXPLORER-SHARD-6: Switching modes does not discard or rewrite the shard's stored timing metadata.
- CHORD-EXPLORER-SHARD-7: The selected mode persists when the song is saved and reopened.
- CHORD-EXPLORER-SHARD-8: An active sequence shard does not autoplay or repeat.
- CHORD-EXPLORER-SHARD-9: The Chord Explorer speaker action is the sole trigger for active sequence playback.
- CHORD-EXPLORER-SHARD-10: During speaker playback, the global keyboard shows each sequence key as it sounds.
- CHORD-EXPLORER-SHARD-11: During speaker playback, simultaneous sequence keys appear together.
- CHORD-EXPLORER-SHARD-12: The speaker action defaults to chord playback for chord-parsed shards and sequence playback for sequence-parsed shards, including legacy shards without explicit mode metadata.
- CHORD-EXPLORER-SHARD-13: Playing a chord on the global or MIDI piano highlights matching chord shards in Songs view.
- CHORD-EXPLORER-GUIDE-1: Active guides retain microphone timing; the control is hidden after the final chord.
- CHORD-EXPLORER-GUIDE-2: After the final guided chord, the bottom guide status row is hidden.

## Camera detection

- Before camera/replay starts, explain that the physical keyboard should be aligned inside the visible camera frame.
- Provide a `Start camera` action when inactive and `Stop camera`/`Stop replay` when active.
- Show detection status, detected chord, detected notes, and model confidence when available.
- Keep camera processing local-first; do not imply that video is uploaded unless the implementation explicitly changes.

## AI coach chat

- CHORD-EXPLORER-AI-CHAT-1: The AI chat content area has a solid gray background, excluding the top bar; assistant messages have no individual box or background fill.
- CHORD-EXPLORER-AI-CHAT-2: For song edits, the AI uses a chord for simultaneous harmony and a sequence whenever ordered notes or note timing are needed, including melodies, runs, riffs, and flourishes.
- CHORD-EXPLORER-AI-CHAT-3: The open chat panel reaches the top and right viewport edges while ending at the global piano.
- CHORD-EXPLORER-AI-CHAT-4: User message text matches the foreground color, while user message backgrounds remain unchanged.

## Preferences and shortcuts

- Respect the global `Show note names` setting on keyboards.
- `K` toggles note names, `I` advances the current chord inversion, `Space` plays the current chord, and `Escape` clears or leaves the active input.
- CHORD-EXPLORER-PIANO-1: `Alt+A W S E D F T G Y H U J K` plays chromatic notes starting at C.
- CHORD-EXPLORER-PIANO-2: Holding `Alt+Shift` raises a computer keyboard note by one semitone.
- CHORD-EXPLORER-PIANO-3: Computer keyboard notes update selected notes, detected chord state, guide matching, audio, and visual feedback like MIDI notes.
- CHORD-EXPLORER-PIANO-4: Typing in text inputs does not trigger computer keyboard notes, except mapped Option-key notes in chord-entry inputs.
- CHORD-EXPLORER-PIANO-5: Repeated browser keydown events neither retrigger a held computer keyboard note nor type characters into chord-entry inputs.
- CHORD-EXPLORER-PIANO-6: Releasing all played computer or MIDI notes clears held-note feedback but retains the last recognized chord and its theory.
- CHORD-EXPLORER-PIANO-7: The computer keyboard can play at least four mapped notes at once.
- CHORD-EXPLORER-PIANO-8: Releasing an unrecognized computer or MIDI note with no prior recognized chord clears transient selection and pending analysis.
- CHORD-EXPLORER-PIANO-9: Mapped Option-key notes play while a chord-entry input is focused without inserting characters, and highlight on the global piano.
- Preferences must remain usable when MIDI is unavailable or denied.
- CHORD-EXPLORER-MIDI-3: The MIDI speaker output preference is visible, labelled Prefer connected MIDI piano for playback, enabled by default when an output is connected, and independent from app sound for incoming MIDI.

## Persistence and boundaries

- Pinned chords persist in local storage and are available from `Pinned chords`.
- PINNED-VOICING-1: A pinned inversion restores the selected MIDI keys when reopened; existing pins without saved keys fall back to their chord name.
- PINNED-6: When the app starts in `Pinned chords` with pinned chords available, the first chord is selected after storage and navigation restore.
- PINNED-7: A user's pinned chord selection remains selected for the app session when navigating away and returning.
- Settings persist through the settings mechanism.
- The view must not claim a chord when the input is incomplete or unrecognized.
- Audio failure should leave the UI usable through the available fallback behavior.

## Verification

- Domain behavior belongs in `web/tests/chords.test.ts` and related unit tests.
- Browser behavior belongs in the focused scripts under `web/scripts/`.
- Run `npm run verify` for the web application suite.
