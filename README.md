# Pianopal

Pianopal helps people learn piano through chord exploration and joyful practice.

The active application is in `web/`: chord lookup, interactive keyboards, MIDI input,
saved songs and sequences, guided practice, pinned chords, and preferences.
Camera-recognition experiments and Python services are paused.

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
    │   └── ui/                        # Shadcn primitives (~60 files)
    │       └── button.tsx             # Example: reusable button variants
    │
    ├── hooks/
    │   └── use-mobile.ts              # Responsive breakpoint hook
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
    │   ├── run-e2e.mjs                # Discovers and runs all e2e suites
    │   ├── browser-harness.mjs        # Shared Playwright launcher
    │   ├── capture-ui.mjs             # Desktop/mobile screenshot capture
    │   ├── capture-proof.mjs          # Camera integration proof capture
    │   ├── check-view-specs.mjs       # Validates spec/test coverage
    │   ├── test-e2e-views.mjs         # E2e: view navigation
    │   ├── test-e2e-sidebar.mjs       # E2e: sidebar interactions
    │   ├── test-song-dnd.mjs          # E2e: song drag-and-drop
    │   ├── test-song-guide.mjs        # E2e: guided practice flow
    │   └── test-song-midi-sequence.mjs # E2e: MIDI sequence recording
    │
    └── tests/                         # Unit and harness tests
        ├── chords.test.ts             # Unit: chord logic
        ├── midi.test.ts               # Unit: MIDI input parsing
        ├── midi-sequence.test.ts      # Unit: sequence recording
        ├── song-groups.test.ts        # Unit: song grouping
        ├── chord-drop-preview.test.ts # Unit: drop preview positioning
        ├── harness.test.mjs           # Harness self-test (pre-install)
        └── browser-harness.test.mjs   # Harness server-identity test
```

## Development

Read [AGENTS.md](AGENTS.md), then [web/README.md](web/README.md) for setup.
Use the Node version in the root `.nvmrc` and `npm ci` in `web/`.

The completion command is:

```sh
cd web
npm run verify
```

It runs automated checks and creates fresh evidence. Inspect the relevant desktop/mobile
images and interaction GIFs listed in the verification report before claiming completion.
Open a PR; GitHub Actions runs the same gate and uploads evidence. Generated files
stay under ignored `web/artifacts/`.

Product requirements live in [web/app/SPEC.md](web/app/SPEC.md) and colocated view specs.
See [web/README.md](web/README.md) for focused commands and verification limitations.

## Historical camera work

The paused prototype explored held-chord recognition from prerecorded keyboard video.
Its code remains in `src/pianopal/`, `services/vision_api/`, and `experiments/`.
The [vision service notes](services/vision_api/README.md) and [lessons](lessons.md)
retain historical context; they do not override the active verification contract.

Keep recordings, weights, and generated videos outside Git. Fake camera replay proves
integration only; real recognition accuracy requires labeled footage and hardware validation.
