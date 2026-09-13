# Pianopal Web

The active app provides chord exploration, saved songs, MIDI sequences, guided practice,
pinned chords, and preferences. Camera recognition is paused.

## Setup

From the repository root, activate the pinned runtime with `nvm use`.
Then in `web/`:

```sh
npm ci
npx --no-install playwright-core install chromium
nvm use
npm run dev
```

The local development server chooses a free port automatically to avoid workspace collisions.
The terminal prints the exact local URL. Override it when needed with `npm run dev -- --port 3011`.

On Linux CI, use `npx --no-install playwright-core install --with-deps chromium`.
An explicit `PIANOPAL_CHROME_PATH` can select another executable for local troubleshooting;
CI uses the browser revision pinned by playwright-core.

## Verification

```sh
npm run verify:quick
npm run test:e2e:song-dnd
npm run verify
```

`verify:quick` is for iteration. `verify` is the completion command; `verify:all`
is an alias. It runs harness/spec checks, unit tests, type-aware lint, a build,
every registered browser flow, and explorer screenshots once. The browser runner discovers
all `test:e2e:<feature>` commands and reports every failing scenario before exiting nonzero.

## Storybook pilot

The pilot covers Button and PianoKeyboard states.

```sh
npm --prefix web exec -- playwright install chromium
npm --prefix web run storybook
```

These commands run from the repository root. Open `http://localhost:6006` to browse
stories. Use the Storybook testing widget to run component and accessibility checks
interactively. Run the same checks headlessly with:

```sh
npm --prefix web run test:storybook
```

Capture named stories for review with desktop and mobile PNGs:

```sh
npm --prefix web run screenshot:storybook -- \
  --stories ui-button--default,piano-pianokeyboard--active-chord
```

The command writes PNGs and `report.json` under ignored `web/artifacts/storybook-*`.

Add a story when changing a reusable component. Include its important states, a `play`
assertion for interactive behavior, and accessibility coverage. These checks supplement,
but do not replace, the application verification suite.

Each browser scenario starts and cleans up its own server on an allocated port.
Servers from other checkouts are never reused. Browser errors fail the scenario.
The browser flows currently exercise the development server; build success is checked
separately and does not establish production-runtime behavior.

Evidence is written to unique directories under ignored `web/artifacts/`.
The verification report records source revision and fingerprint, stage exit codes,
artifact hashes, and a list of PNGs/GIFs to inspect. The final fingerprint must match
the initial fingerprint. CI uploads these files even when verification fails.

Inspect the changed states on desktop and mobile before reporting completion.
Generated artifacts and successful assertions are separate from visual inspection.
A green suite covers its assertions, not every statement in every spec.

## Focused visual evidence

```sh
npm run screenshot
npm run screenshot -- --scenario inversion
```

The screenshot command captures the explorer on desktop and mobile. For compatibility,
`--url` supplies only a pathname/query on the harness's own server; it never selects
an external preview. Other views have their own focused flows:

- `npm run test:e2e:sidebar`
- `npm run test:e2e:views` (pinned, settings, song creation)
- `npm run test:e2e:song-dnd`
- `npm run test:e2e:song-guide`
- `npm run test:e2e:song-midi-sequence`

## Paused camera integration

Only when changing camera/replay integration:

```sh
npm run verify -- --camera
```

This adds `npm run proof`, using Python and ImageMagick's `magick` command.
The proof starts an isolated fake vision service and checks a deterministic frame replay.
It does not measure recognition accuracy on real camera footage.
See `services/vision_api/README.md` for historical model setup.
