# Pinned chords specification

- PINNED-1: Saved pinned chords can be selected to show their chord details and update the global bottom keyboard.
- PINNED-2: When no chords are pinned, explain how to pin a chord from the Chord explorer.
- PINNED-3: The Pinned chords view does not render a second keyboard inside its content area.
- PINNED-4: Pinned chords and selected chord details render without enclosing panels.
- PINNED-5: Pinned chords content uses the same top margin as the selected Songs view.

## Verification

Run `npm run test:components` and `npm run verify`. PINNED-1 and PINNED-2 remain
manual view-level checks because the former browser journey was removed.
