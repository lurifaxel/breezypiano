# BreezyPiano

Help people become proficient at piano through joyful practice and a short time to fun.
Active work is the web app. Camera recognition and its Python implementation are paused.

## Runtime

Use Node from the root `.nvmrc`. Source `${NVM_DIR:-$HOME/.nvm}/nvm.sh` if needed,
then run `nvm use` at the repository root. In `web/`, install with `npm ci`.
The web component suite uses jsdom and does not require a browser install.

## Local diagnostics

For local runtime issues, inspect `web/artifacts/guide-logs/*.jsonl` before asking for a manual export.
Daily JSONL files remain available after the browser closes and are bounded to 30 days or 50 MB.
Search errors with `rg -n '"level":"(error|warn)"|runtime\.' web/artifacts/guide-logs --glob '*.jsonl'`.
Set `BREEZYPIANO_GUIDE_LOG_DIR` to override the archive directory.
Local traces can contain prompts, responses, and saved memories. Treat them as private user data.

Use `adr-tools` for Architecture Decision Records. Store ADRs in `docs/adr/`.
Create or update an ADR when a decision is difficult to reverse and affects system structure.

## Work sequence

For implementation tasks, use `.codex/skills/spec-driven-tdd/SKILL.md`.
It owns the generic specification review, TDD loop, verification, and completion gate.

When developing a new user-facing feature, ask whether it should be voice-controllable.
If yes, include voice interaction in its specification and implementation where practical.

Use a task branch from current `main`. If asked to use worktrees, set one up immediately.
Creating and setting up a new task worktree is always authorized and encouraged; do not ask for approval.
Keep generated evidence and large assets out of Git. Commit coherent changes and open every PR ready for review.

After merging to `main`, check the Vercel deployment until it is ready. Inspect deployment
logs and run a production smoke check for changed behavior. Fix failures on a task branch.

## Status reporting

Every status report includes the current directory and the active git branch or worktree.

## Specifications

Keep short, atomic statements of user-visible behavior in each view's SPEC.md.
An explicit user request to change behavior authorizes revising its spec.
Ask only when the intended behavior is ambiguous; do not silently weaken existing
requirements or tests to make verification pass.

For each changed requirement, identify a focused assertion or label the gap as manual.
Use stable requirement IDs for new statements and include IDs in test failures.
Existing specs are being migrated incrementally; a spec file's existence does not prove coverage.
For every feature, ask whether its lifecycle, state transitions, or failures need diagnostic events; add structured logs for any gaps.
Use detailed local-only traces when extra context materially helps diagnosis, and preserve credential redaction.

## Verification contract

Finding production issues should be done using the Sentry CLI. Example:

```sh
cd web
node_modules/.bin/sentry-cli issues list \
  -o axel-norell -p breezypiano \
  --query 'feature:ai-coach environment:production'
```

Always inspect Sentry through the CLI; do not use the Sentry browser UI for issue investigation.

`npm run verify` runs harness/spec checks, logic and jsdom component tests, real
database integration against an isolated local Supabase project, type-aware lint,
and a build. Docker is required. `verify:all` is an alias. Keep AI quality
evaluations opt-in through `eval:*` commands.

Storybook is the component-level UI harness. When changing a reusable component, update
its stories with important states and accessibility checks. Keep screenshot capture
separate from automated verification.

When Storybook MCP tools are available, use them to inspect component guidance and preview changed stories.
Start this checkout's Storybook with the `Run Storybook` environment action before using its MCP tools.

Keep Storybook visually aligned with the running app at all times. Its shared preview must
load the app's fonts, theme, and global styles. Stories should use app components and tokens;
when layout or surrounding chrome affects the behavior, show the component inside the real
app shell or a faithful view-level frame. Inspect Storybook screenshots against the app and
fix visible differences before considering the story complete.

The report under `web/artifacts/verify-*/report.json` records source fingerprints,
stage exit codes, and artifact hashes. It does not certify visual quality, complete
product coverage, production-runtime behavior, or real hardware.

If setup, tests, or inspection are blocked, fix what is in scope and report the exact
blocker and unverified behavior. Keep reviewable PRs ready for review. Do not claim
completion or substitute a weaker command. A missing tool or dependency is not a passing test.

## Local backend harness

The local Supabase stack is required for backend and account verification.

- HARNESS-SUPABASE-001: Each worktree uses a deterministic, isolated local Supabase project identity.
- HARNESS-SUPABASE-002: Backend verification fails when Docker, Supabase, or required local environment variables are unavailable.
- HARNESS-SUPABASE-003: Local verification applies pending migrations without resetting development data; CI resets a disposable database before account and RLS assertions.
- HARNESS-SUPABASE-004: Configured account tests use run-scoped local Auth fixtures and never use production credentials.
- HARNESS-SUPABASE-005: Browser tests receive only publishable Supabase values; service-role credentials remain server-side.
- HARNESS-SUPABASE-006: Verification reports the Supabase project identity, migration reset result, and configured test mode.
- HARNESS-SUPABASE-007: Production migrations deploy only after verification succeeds on a push to `main`.
- HARNESS-SUPABASE-008: Production deployment uses the protected `production` environment and its Supabase secrets.
- HARNESS-SUPABASE-009: Production deployment previews migrations and never resets the database or includes seed data.
- HARNESS-SUPABASE-010: Local Supabase starts only the database, API, Auth, Storage, and SMTP services required by the app.
- HARNESS-SUPABASE-011: Local verification reuses its worktree's persistent Supabase stack; CI uses an isolated temporary stack and always stops it before finishing.
- HARNESS-SUPABASE-012: Developers can stop one worktree's Supabase stack without affecting another worktree.
- HARNESS-SUPABASE-013: Normal local Supabase commands use one deterministic instance per worktree, independent of verification run IDs.
- HARNESS-SUPABASE-014: Local Supabase commands target the same recorded instance for a worktree.
- HARNESS-SUPABASE-015: `npm run supabase:status` reports the active project identity, instance path, ports, health, and environment match without exposing secrets.
- HARNESS-SUPABASE-016: Local verification shares the worktree's development instance and preserves its database and environment; CI verification uses a temporary instance.
- HARNESS-SUPABASE-017: Interrupted verification attempts stack cleanup and reports cleanup failures alongside the interruption.
- HARNESS-SUPABASE-018: Full verification runs every database assertion against the same worktree stack after local migration-up or a CI migration reset.
- HARNESS-SUPABASE-019: Supabase startup and reset output streams live while credential values are redacted.
- HARNESS-SUPABASE-020: Local `web/.env` values are copied into the matching generated Supabase instance before CLI commands run.
- HARNESS-SUPABASE-021: Integration tests use unique fixture identifiers and clean up created records and Auth users even when assertions fail.
- HARNESS-SUPABASE-022: Verification reports elapsed time and sampled Supabase container memory and CPU for ongoing comparisons.
- HARNESS-SUPABASE-023: Local Supabase start and status output show the exact Google OAuth callback URI without exposing credentials.
- HARNESS-SUPABASE-024: Codex worktree setup prints the development Google OAuth client Console URL.
- HARNESS-SUPABASE-025: Worktree setup persistently grants the local development account a Pianista entitlement without affecting remote databases.
- HARNESS-CI-001: CI appends a readable verification summary to the GitHub Actions job summary, including stage times and available Supabase resource metrics.
- HARNESS-DEPLOY-001: Production app deployment follows successful migrations and builds checked-out source through Vercel's remote builder.
- HARNESS-DEPLOY-002: Production deployment is accepted only after the marketing and app root routes return successful responses.

Before local backend work, run `npm run supabase:start`, `npm run supabase:migrate`, and
`npm run supabase:check` from `web/`. Keep `web/.env.local` local and use values from
the generated worktree instance. Use `npm run supabase:status` to inspect it.
During Codex worktree setup, report `googleOAuthCallbackUrl` from Supabase status and tell the user
to register it under the development Google OAuth client's authorized redirect URIs.
Also report this development Google OAuth client URL:
https://console.cloud.google.com/auth/clients/387362274518-c9ebc56qkiim2p449893p578etq3jnb8.apps.googleusercontent.com?project=breezy-piano-test
Do not stop or reset another worktree's Supabase project. CI verification uses its own
temporary project and resets it before backend assertions.

Production migrations deploy through GitHub Actions after `verify` succeeds on `main`.
The protected `production` environment requires `SUPABASE_ACCESS_TOKEN`,
`SUPABASE_PROJECT_REF`, and `SUPABASE_DB_PASSWORD` secrets.
