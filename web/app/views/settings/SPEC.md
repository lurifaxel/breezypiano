# Settings specification

- SETTINGS-1: The Show note names preference retains its value after reload.
- SETTINGS-2: When MIDI is unavailable, the MIDI input selector is disabled and other preferences remain usable.
- SETTINGS-3: When a MIDI output is connected and no saved preference exists, Play speaker sounds through MIDI keyboard is enabled by default.
- SETTINGS-4: While a MIDI output is connected, the user can enable or disable Play speaker sounds through MIDI keyboard.
- SETTINGS-5: Play speaker sounds through MIDI keyboard remains visible and disabled when no MIDI output is connected.
- SETTINGS-6: The Play speaker sounds through MIDI keyboard preference retains its value after reload.

## Verification

Run `npm run test:e2e:views` for SETTINGS-1 and SETTINGS-2, then `npm run verify`.
The focused flow captures desktop and mobile PNGs with MIDI unavailable.
Inspect both for accessible controls, readable text, and overflow.
