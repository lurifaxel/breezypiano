# BreezyPiano

Help people become proficient at piano through joyful practice and a short time to fun.
Active work is the web app. Camera recognition and its Python implementation are paused.

## Runtime

Use Node from the root `.nvmrc`. Source `${NVM_DIR:-$HOME/.nvm}/nvm.sh` if needed,
then run `nvm use` at the repository root. In `web/`, install with `npm ci`.
Install the pinned test browser with `npx --no-install playwright-core install chromium`.

## Work sequence

For implementation tasks, use `.codex/skills/spec-driven-tdd/SKILL.md`.
It owns the generic specification review, TDD loop, verification, and completion gate.

Use a task branch from current `main`. If asked to use worktrees, set one up immediately.
Creating and setting up a new task worktree is always authorized and encouraged; do not ask for approval.
Keep generated evidence and large assets out of Git. Commit coherent changes and open a PR.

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

## Verification contract

Finding production issues should be done using the Sentry CLI. Example:

```sh
cd web
node_modules/.bin/sentry-cli issues list \
  -o axel-norell -p breezypiano \
  --query 'feature:ai-coach environment:production'
```

`npm run verify` runs harness/spec checks, unit tests, type-aware lint, build,
all registered browser tests, and explorer screenshots once. `verify:all` is an alias.
Browser tests start their own local servers and never reuse an arbitrary preview.
Add browser flows to `web/scripts/`, expose a focused command, and name it
`test:e2e:<feature>`; the aggregate discovers these commands and the spec checker rejects omissions.

Storybook is the component-level UI harness. When changing a reusable component, update
its stories with important states, interaction assertions, and accessibility checks. Keep
`npm run test:storybook` and `npm run screenshot:storybook` separate from `npm run verify`
until the pilot proves stable.

Keep Storybook visually aligned with the running app at all times. Its shared preview must
load the app's fonts, theme, and global styles. Stories should use app components and tokens;
when layout or surrounding chrome affects the behavior, show the component inside the real
app shell or a faithful view-level frame. Inspect Storybook screenshots against the app and
fix visible differences before considering the story complete.

The report under `web/artifacts/verify-*/report.json` records source fingerprints,
stage exit codes, artifact hashes, and pending visual inspection. It does not certify
visual quality, complete product coverage, production-runtime behavior, or real hardware.

For an explicitly requested camera/replay integration change, also run
`npm run verify -- --camera` (Python and ImageMagick required). `npm run proof`
runs that legacy integration scenario alone; do not treat it as the completion gate.

If setup, tests, or inspection are blocked, fix what is in scope and report the exact
blocker and unverified behavior. Keep the PR draft; do not claim completion or substitute
a weaker command. A missing tool or dependency is not a passing test.
