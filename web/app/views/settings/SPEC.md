# Settings specification

- SETTINGS-1: The Show note names preference retains its value after reload.
- SETTINGS-2: When MIDI is unavailable, the MIDI input selector is disabled and other preferences remain usable.

## Verification

Run `npm run test:e2e:views` for SETTINGS-1 and SETTINGS-2, then `npm run verify`.
The focused flow captures desktop and mobile PNGs with MIDI unavailable.
Inspect both for accessible controls, readable text, and overflow.
