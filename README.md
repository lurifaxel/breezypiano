# BreezyPiano

BreezyPiano helps people learn piano through chord exploration and joyful practice.

Live project: [breezypiano.com](https://breezypiano.com/).

The active application is in `web/`: chord lookup, interactive keyboards, MIDI input,
saved songs and sequences, guided practice, pinned chords, and preferences.
Camera-recognition experiments and Python services are paused.

## How it works

The browser app connects music theory tools with hands-on practice. Players explore chords,
play them on an interactive keyboard or MIDI device, and build songs or sequences for guided
practice. The app stores work locally and supports account-backed sync through Supabase.

## Repo overview

```
.
├── .github/
│   └── workflows/
│       └── web-verify.yml            # CI gate: verify + upload evidence
├── .claude/skills/                    # Claude Code agent skills
├── .codex/skills/
│   └── spec-driven-tdd/              # Codex agent skill
├── AGENTS.md                          # Agent work contract and rules
├── .nvmrc                             # Pinned Node version (22.23.2)
├── vercel.json                        # Vercel deploy config
├── lessons.md                         # Historical dev lessons
│
└── web/                               # Active web app (Next/Vite/React)
    ├── package.json                   # Deps, npm scripts, engine constraint
    ├── vite.config.ts                 # Vite + Vinext + Cloudflare + Tailwind
    ├── tsconfig.json                  # TypeScript project config
    ├── components.json                # Shadcn UI generator config
    ├── .oxlintrc.json                 # Linter rules
    ├── .oxfmtrc.json                  # Formatter rules
    ├── .openai/
    │   └── hosting.json               # Cloudflare D1/R2 binding names
    │
    ├── app/                           # Next-style routes and layouts
    │   ├── SPEC.md                    # Top-level product requirements
    │   ├── layout.tsx                 # Root layout, providers, metadata
    │   ├── page.tsx                   # Home route entry
    │   ├── globals.css                # Tailwind base + custom tokens
    │   └── views/                     # One subdir per navigable view
    │       ├── chord-explorer/
    │       │   └── SPEC.md            # Acceptance spec for this view
    │       ├── pinned/
    │       │   └── SPEC.md
    │       ├── settings/
    │       │   └── SPEC.md
    │       ├── songs/
    │       │   └── SPEC.md
    │       └── songs-create/
    │           └── SPEC.md
    │
    ├── components/                    # React components
    │   ├── chord-explorer.tsx         # Main explorer UI (large)
    │   ├── piano-keyboard.tsx         # Interactive keyboard renderer
    │   └── ui/                        # Shadcn primitives used by the app
    │       └── button.tsx             # Example: reusable button variants
    │
    ├── lib/                           # Pure logic, no React
    │   ├── chords.ts                  # Chord definitions and lookups
    │   ├── chord-audio.ts             # Web Audio playback
    │   ├── midi.ts                    # WebMIDI input handling
    │   ├── midi-sequence.ts           # MIDI sequence recording/replay
    │   ├── song-groups.ts             # Song grouping and ordering
    │   ├── song-edit.ts               # Song mutation helpers
    │   ├── demo-replay.ts            # Camera demo replay helpers
    │   ├── vision-client.ts           # Vision API fetch wrapper
    │   └── utils.ts                   # Tailwind cn() helper
    │
    ├── public/                        # Static assets served at /
    │   ├── favicon.svg                # Site icon
    │   ├── og.png                     # Open Graph preview image
    │   └── demo-keyboard.jpg          # Demo keyboard photo
    │
    ├── scripts/                       # CLI scripts for dev/test/CI
    │   ├── verify.mjs                 # Orchestrates full verification
    │   ├── browser-harness.mjs        # Optional screenshot launcher
    │   ├── capture-ui.mjs             # Desktop/mobile screenshot capture
    │   ├── check-view-specs.mjs       # Validates spec/test coverage
    │   └── eval-ai-inline-keyboard-live.mjs # Opt-in live AI quality evaluation
    │
    └── tests/                         # Logic, component, and harness tests
        ├── chords.test.ts             # Unit: chord logic
        ├── midi.test.ts               # Unit: MIDI input parsing
        ├── midi-sequence.test.ts      # Unit: sequence recording
        ├── song-groups.test.ts        # Unit: song grouping
        ├── chord-drop-preview.test.ts # Unit: drop preview positioning
        ├── components.test.tsx        # Fast rendered UI behavior tests
        ├── harness.test.mjs           # Test registration checks
        └── browser-harness.test.mjs   # Screenshot server lifecycle checks
```

## Development

Read [AGENTS.md](AGENTS.md), then [web/README.md](web/README.md) for setup.
Use the Node version in the root `.nvmrc` and `npm ci` in `web/`.

The completion command is:

```sh
cd web
npm run verify
```

It runs fast automated checks and creates a verification report. Open a PR; GitHub Actions
runs the same gate and uploads the report. Generated files stay under ignored
`web/artifacts/`.

Product requirements live in [web/app/SPEC.md](web/app/SPEC.md) and colocated view specs.
See [web/README.md](web/README.md) for focused commands and verification limitations.

## Local Supabase

The local backend uses an isolated Supabase CLI project for each worktree.
Install dependencies, then start the local Postgres, Auth, Storage, and Mailpit services:

```sh
cd web
npm ci
npm run supabase:start
npm run supabase:check
```

The harness derives a unique project identity and port block from the worktree path.
It records the instance identity and writes local URL and key values to the ignored
`web/.env.local` file.
The service-role key remains server-side and is never passed to browser contexts.
The web app defaults to port 3000. Local Auth also permits localhost redirect ports
when `BREEZYPIANO_PORT` is set.

Inspect the active worktree stack with:

```sh
npm run supabase:status
```

Use this command instead of plain `supabase status`, which reads the tracked template
configuration rather than the generated worktree instance.

Apply pending migrations before local backend tests:

```sh
cd web
npm run supabase:start
npm run supabase:migrate
npm run supabase:check
npm run test:integration:supabase
```

Use `npm run supabase:reset` only when you intentionally want to rebuild this
worktree's development database and replace its data.

`npm run supabase:check` fails when Docker, the Supabase CLI, the local stack,
or required local environment variables are unavailable.
The local Mailpit URL captures magic links.

Stop this worktree's stack when finished:

```sh
npm run supabase:stop
```

Local full verification reuses this worktree's persistent stack and preserves its
data. CI verification uses a temporary isolated stack, resets migrations, and stops
that stack automatically.

Create schema changes with `supabase migration new <name>`, then run
`npm run supabase:migrate` to apply them without clearing development data.
Do not run `supabase db reset --linked` against production.

## Production Supabase deployment

GitHub Actions deploys committed migrations after `verify` succeeds on a push to `main`.
The job links the production project, previews pending migrations, then runs `supabase db push`.
It never resets the production database or includes seed data.

Create a protected GitHub environment named `production` and add these secrets:

- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_PROJECT_REF`
- `SUPABASE_DB_PASSWORD`
- `VERCEL_TOKEN`

Add these environment variables to `production`:

- `VERCEL_ORG_ID`
- `VERCEL_PROJECT_ID`

Require approval for the environment before enabling automatic production releases.

## Historical camera work

The paused prototype explored held-chord recognition from prerecorded keyboard video.
Its code remains in `src/breezypiano/`, `services/vision_api/`, and `experiments/`.
The [vision service notes](services/vision_api/README.md) and [lessons](lessons.md)
retain historical context; they do not override the active verification contract.

Keep recordings, weights, and generated videos outside Git. Fake camera replay proves
integration only; real recognition accuracy requires labeled footage and hardware validation.

## Copyright and use

Copyright © 2026 Axel Norell. All rights reserved. This repository is shared publicly for viewing and evaluation. No permission is granted to use, copy, modify, distribute, or create derivative works from its contents.
