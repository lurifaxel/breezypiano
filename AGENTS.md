# BreezyPiano

Help people become proficient at piano through joyful practice and a short time to fun.
Active work is the web app. Camera recognition and its Python implementation are paused.

## Runtime

Use Node from the root `.nvmrc`. Source `${NVM_DIR:-$HOME/.nvm}/nvm.sh` if needed,
then run `nvm use` at the repository root. In `web/`, install with `npm ci`.
Install the pinned test browser with `npx --no-install playwright-core install chromium`.

## Work sequence

1. Start from current main on a task branch. Read `web/app/SPEC.md` and the relevant
   `web/app/views/<view>/SPEC.md` before changing behavior. If asked to use worktrees
   instead, use a suitable name, set it up and get to work immediately.
2. Add a focused regression and observe it fail for the intended reason before
   implementing the fix. Record the failing command/result.
3. Implement the change and update the relevant acceptance statements and tests together.
4. Iterate with `npm run verify:quick` or a focused `test:e2e:<feature>` command in `web/`.
   For reusable UI component changes, run `npm run test:storybook` in `web/` and use
   `npm run storybook` when inspecting or debugging component states.
   Capture changed stories with `npm run screenshot:storybook -- --stories <story-id>`
   and inspect the desktop and mobile PNGs before reporting the UI work complete.
5. Before reporting implementation complete, run `cd web && npm run verify` on the final
   source. A nonzero exit means verification failed. After further edits, rerun.
6. Open and inspect the fresh desktop/mobile PNGs and relevant interaction GIFs listed
   in that run's report. Check state correctness, clipping, wrapping, spacing, and contrast.
   Artifact capture alone does not count as inspection.
7. Report the source revision, verification report, observed results, inspected artifacts,
   and any remaining gaps. Inline relevant visual proof when the interface supports it.
8. Commit small coherent changes and open a PR. Do not push directly to main or merge
   unless explicitly requested. Keep generated evidence and large assets out of Git.
9. After any merge to `main`, check the resulting Vercel deployment until it is ready.
   Inspect deployment logs and run a production smoke check for the changed behavior.
   If anything breaks, fix it on a task branch, rerun verification, merge the fix, and
   push `main` again. Do not report the merge complete until the Vercel check passes.

## Specifications

Keep short, atomic statements of user-visible behavior in each view's SPEC.md.
An explicit user request to change behavior authorizes revising its spec.
Ask only when the intended behavior is ambiguous; do not silently weaken existing
requirements or tests to make verification pass.

For each changed requirement, identify a focused assertion or label the gap as manual.
Use stable requirement IDs for new statements and include IDs in test failures.
Existing specs are being migrated incrementally; a spec file's existence does not prove coverage.

## Verification contract

`npm run verify` runs harness/spec checks, unit tests, type-aware lint, build,
all registered browser tests, and explorer screenshots once. `verify:all` is an alias.
Browser tests start their own local servers and never reuse an arbitrary preview.
Add browser flows to `web/scripts/`, expose a focused command, and name it
`test:e2e:<feature>`; the aggregate discovers these commands and the spec checker rejects omissions.

Storybook is the component-level UI harness. When changing a reusable component, update
its stories with important states, interaction assertions, and accessibility checks. Keep
`npm run test:storybook` and `npm run screenshot:storybook` separate from `npm run verify`
until the pilot proves stable.

The report under `web/artifacts/verify-*/report.json` records source fingerprints,
stage exit codes, artifact hashes, and pending visual inspection. It does not certify
visual quality, complete product coverage, production-runtime behavior, or real hardware.

For an explicitly requested camera/replay integration change, also run
`npm run verify -- --camera` (Python and ImageMagick required). `npm run proof`
runs that legacy integration scenario alone; do not treat it as the completion gate.

If setup, tests, or inspection are blocked, fix what is in scope and report the exact
blocker and unverified behavior. Keep the PR draft; do not claim completion or substitute
a weaker command. A missing tool or dependency is not a passing test.
