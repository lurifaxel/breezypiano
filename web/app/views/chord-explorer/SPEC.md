# Chord Explorer view specification

## Purpose

Chord explorer is the primary workspace for naming, hearing, inspecting, and editing chords. It supports typed chord lookup, keyboard construction, MIDI/camera detection, inversion exploration, music-theory explanation, and pinning chords for later recall.

## Navigation and layout

- The navigation item is labelled `Chord explorer`.
- The page heading is `Chord explorer` with the subheading `Your personal chord explorer`.
- The view has a chord-exploration panel and, when enabled, a camera/detection panel.
- The layout must remain usable on desktop and mobile without horizontal overflow.

## Chord lookup

- The chord-name field is labelled `Chord name` and accepts names such as `Fadd9`, `Dm7`, `C/E`, and `G9`.
- A valid chord selection updates the keyboard, chord name, display name, theory, and playable notes.
- While the field is focused, a recognized completion may be shown; `Tab` accepts it.
- An invalid or unrecognized chord shows a clear error state rather than stale chord details.
- `Escape` first leaves the field and then clears the chord selection.

## Keyboard and MIDI interaction

- The piano keyboard is interactive: clicking a key toggles that MIDI note in the selected voicing.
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
- full theory details such as history and common use when the non-compact explorer card is shown.

Selecting an inversion changes the selected voicing and keyboard highlights. Slash chords do not expose the ordinary inversion selector.

## Camera detection

- Before camera/replay starts, explain that the keyboard should be aligned inside the visible frame.
- Provide a `Start camera` action when inactive and `Stop camera`/`Stop replay` when active.
- Show detection status, detected chord, detected notes, and model confidence when available.
- Keep camera processing local-first; do not imply that video is uploaded unless the implementation explicitly changes.

## Preferences and shortcuts

- Respect the global `Show note names` setting on keyboards.
- `K` toggles note names, `I` advances the current chord inversion, `Space` plays the current chord, and `Escape` clears or leaves the active input.
- Preferences must remain usable when MIDI is unavailable or denied.
- CHORD-EXPLORER-MIDI-3: The MIDI speaker output preference is visible, labelled Prefer connected MIDI piano for playback, enabled by default when an output is connected, and independent from app sound for incoming MIDI.

## Persistence and boundaries

- Pinned chords persist in local storage and are available from `Pinned chords`.
- Settings persist through the settings mechanism.
- The view must not claim a chord when the input is incomplete or unrecognized.
- Audio failure should leave the UI usable through the available fallback behavior.

## Verification

- Domain behavior belongs in `web/tests/chords.test.ts` and related unit tests.
- Browser behavior belongs in the focused scripts under `web/scripts/`.
- Run `npm run verify` for the web application suite.
