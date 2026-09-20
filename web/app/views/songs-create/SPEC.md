# Song creation specification

- CREATE-1: Saving a song requires a nonblank title and artist.
- CREATE-2: Saving opens the song, and its title and artist persist after reload.
- CREATE-SPOTIFY-001: A song created by B.B. may include a validated Spotify track URL that persists with the song.

## Verification

Run `npm run test:e2e:views` for CREATE-1 and CREATE-2, then `npm run verify`.
The focused flow captures desktop and mobile PNGs of the completed creation form.
Inspect both for usable inputs, visible save control, and overflow.
