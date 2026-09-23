# BreezyPiano Web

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

The local development server tries port 3000 first, then chooses the next free port when needed.
This keeps concurrent worktrees isolated. Set `BREEZYPIANO_PORT` or use `npm run dev -- --port 3011` to override it.

Locally, the app remains available at the printed root URL. The marketing page is also
available at `/landing`. In production, `breezypiano.com` serves marketing and
`app.breezypiano.com` serves the app.

On Linux CI, use `npx --no-install playwright-core install --with-deps chromium`.
An explicit `BREEZYPIANO_CHROME_PATH` can select another executable for local troubleshooting;
CI uses the browser revision pinned by playwright-core.

## Managed AI access

Set `OPENAI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in the server environment.
Registered users receive 100 managed AI credits each month. Browser-supplied OpenAI
keys remain supported and do not consume managed credits. Add registered user IDs or
email addresses to `BREEZYPIANO_AI_ALLOWLIST` for unlimited managed access.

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

- VERIFICATION-001: `npm run test:e2e:smoke` runs the landing and views journeys.
- VERIFICATION-002: The full browser command remains unchanged and excludes the smoke alias.
- VERIFICATION-003: Browser runs print elapsed time for every scenario.
- VERIFICATION-004: Route aliases, account fallback, chat-part ordering, and transpose behavior share existing browser journeys or focused unit tests instead of adding separate browser boots.

For UI-only work, use the shortest relevant loop first:

```sh
npm run verify:quick
npm run test:e2e:smoke
npm run test:e2e -- --scenario views
```

The E2E runner accepts one or more scenario names. It keeps the full suite unchanged:

```sh
npm run test:e2e -- --scenario views,landing
npm run test:e2e -- --scenario views --scenario sidebar
```

Run `npm run verify` before handing off or pushing a release-sensitive change.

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
