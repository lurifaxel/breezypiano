# Pinned chords specification

- PINNED-1: Saved pinned chords can be selected to show their chord details and keyboard notes.
- PINNED-2: When no chords are pinned, explain how to pin a chord from the Chord explorer.

## Verification

Run `npm run test:e2e:views` for PINNED-1 and PINNED-2, then `npm run verify`.
The focused flow captures desktop and mobile PNGs of the selected pinned chord.
Inspect both for readable details, visible keys, and overflow.
