# BreezyPiano Web

The active app provides chord exploration, saved songs, MIDI sequences, guided practice,
pinned chords, and preferences. Camera recognition is paused.

## Setup

From the repository root, activate the pinned runtime with `nvm use`. In `web/`:

```sh
npm ci
npm run dev
```

The local server tries port 3000 first, then chooses the next free port. Set
`BREEZYPIANO_PORT` to override it. The marketing page is available at `/landing`.

## Product analytics

Create a PostHog project, then set `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and
`NEXT_PUBLIC_POSTHOG_HOST` in local and Vercel environments. Analytics stay disabled
without the project token. PostHog records page views, interaction events, and all session
replays with visible app text and input values. Password inputs remain masked.
Signed-in events use Supabase user IDs. Detailed practice events include note pitches and
song content. Keep this collection scope in mind when configuring your PostHog project.
Sentry remains responsible for errors and performance traces.

Playwright is only needed for optional screenshots. Install its pinned browser with
`npx --no-install playwright install chromium` when capturing images.

## Managed AI access

Set `OPENAI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` in the server environment.
Registered users receive 100 managed AI credits each month. Browser-supplied OpenAI
keys remain supported and do not consume managed credits. Add registered user IDs or
email addresses to `BREEZYPIANO_AI_ALLOWLIST` for unlimited managed access.

Set `VOICE_ROUTING_PROVIDER=openai` or `jev` to select the continuous-dictation
command router. Regular chat remains on OpenAI. Jev also requires the server-only
`TYPESAFE_API_KEY`; uncertain and unsupported voice requests fall back to OpenAI.
Run `npm run eval:ai-voice-routing-live` with either provider selected to compare
synthetic command fixtures, latency, token usage, and estimated cost.

## Local backend verification

From `web/`, use the persistent Supabase project assigned to this worktree:

```sh
npm run supabase:start
npm run supabase:migrate
npm run supabase:check
npm run supabase:status
npm run test:integration:supabase
```

The start command creates `web/.env.local` from local Supabase status values.
The status command reports the generated worktree instance without exposing keys.
The migration command applies only pending migrations and preserves local data.
Use `npm run supabase:reset` only when you intentionally want to rebuild this database.
The integration test verifies Auth sessions, account-data RLS, and AI credit exhaustion.
These commands fail when Docker, the Supabase CLI, or required local credentials are unavailable.
Local full verification reuses the worktree's persistent stack and applies pending
migrations without resetting data. CI uses a temporary stack and resets it before
backend assertions, then stops it automatically.

## Verification

```sh
npm run verify:quick
npm run verify
```

`verify:quick` runs logic tests and lint. `verify` also checks harness and view specs,
runs jsdom component tests, checks the worktree Supabase instance, runs its database
integration tests, and builds the app. Docker is required. Routine verification does
not launch a browser or call paid AI services.

## AppMap traces

Generate the committed guided playback trace with:

```sh
npm run trace:appmap -- -t "reaches the final chord after releasing each press in C D G" tests/song-guide.component.test.tsx
```

AppMap writes working recordings under `tmp/appmap/`. The curated, sanitized baseline
lives in `gold_traces/baseline/appmaps/` and is version controlled. Review it with the
AppMap editor extension. AppMap captures runtime values, so sanitize traces before
committing them. The Node agent is launched directly to avoid `nvm` incompatibility
inside npm scripts.

Before using the gold-trace MCP server, build its query database with:

```sh
npm run appmap:index:gold
```

Run this again after adding or updating a baseline. The server configuration sets its
working directory to `web/`, so both trace and database paths resolve consistently.

APPMAP-MCP-001: The gold-trace MCP server has a documented command to index committed
baselines into its query database before use.

To refresh this baseline, record the focused test above and sanitize its recording:

```sh
npx --yes @appland/appmap@3.204.1 sanitize tmp/appmap/vitest/SONG-PLAY-034-037-_reaches_the_final_chord_after_releasing_each_press_in_C_D_G.appmap.json --output-dir gold_traces/baseline/appmaps/vitest
```

Avoid pruning this trace by size: it can remove the caller chain under review.
Reduce recording noise through `appmap.yml` exclusions, then record and inspect again.

Open the sanitized `.appmap.json` in VS Code with the AppMap extension to explore its
trace diagram. Update `gold_traces/manifest.yaml` when adding or renaming a baseline.

- TEST-ARCH-001: Routine verification runs fast logic and jsdom component tests without Playwright or AI evaluations.
- TEST-ARCH-002: Component behavior is asserted through rendered output and user events, with external APIs and hardware faked.
- TEST-ARCH-003: Routine verification runs the real AI route against isolated local Supabase Auth and PostgreSQL.
- AI-EVAL-001: Live AI quality evaluation is an explicit `eval:*` command and never runs during verification.

Run the focused rendered UI suite with `npm run test:components`. Run
`npm run verify` before handing off or pushing a release-sensitive change.

## Continuous voice browser test

Install Chromium once with `npx --no-install playwright install chromium`, then run
`npm run test:voice-browser`. Use `-- --scenario out-of-order` to select one scenario.
The suite exercises real microphone capture and segmentation with deterministic transcription and command responses.
It needs no physical microphone or provider key and remains opt-in outside routine verification.
Ignored `web/artifacts/voice-<scenario>-*` folders contain sanitized timelines, reports, masked screenshots, and fixture-derived uploaded WAVs.
Five runs per scenario are retained. Credentials and transcript text stay out of reports.
See [voice scenarios](../docs/voice-scenarios.md) for coverage, recording gaps, and evidence limits.

## Storybook and screenshots

Storybook documents reusable component states. Start it with `npm run storybook`.
Capture named stories with `npm run screenshot:storybook -- --stories <story-id>`.
The command writes images and a report under ignored `web/artifacts/`.

`npm run screenshot` captures the chord explorer on desktop and mobile. Screenshot
commands are optional visual tools and are not part of automated verification.

## AI evaluations

`npm run eval:ai-inline-keyboard-live` generates sequences, checks explicit timing rules,
and sends each result to an independent LLM judge. It is opt-in because it requires an API
key, makes multiple live model calls, and may incur cost. Set `OPENAI_EVAL_MODEL` to choose
the judge model; it defaults to `OPENAI_MODEL` or the app's configured default.

The Python camera-recognition prototype remains paused and outside routine web verification.
