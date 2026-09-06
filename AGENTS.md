# Pianopal

This is an app for helping people get proficient in playing the piano as fast as possible.

The goal is not perfectionism, rather time-to-fun and joyful piano playing.

## Node runtime

- Use NVM for Node commands. Run `nvm use` from the repository root before installing dependencies, running tests, building, or starting the web app.
- The repository `.nvmrc` selects Node 22. If NVM is not loaded, source `${NVM_DIR:-$HOME/.nvm}/nvm.sh` first.

## Scope

The vision-recognition work is paused. Ignore its Python code and documentation.
The active development branch is the web app.

## Delivery

- Use TDD. Failing tests precede functionality.
- Ensure start from latest main, commit and push `main` after each new functionality.
- Keep commits small, coherent, independently verifiable, and free of large generated assets.
- Store reproducible references for large assets outside Git.

## Specifications

- Keep one colocated `SPEC.md` for each user-facing view under `web/app/views/<view>/`.
- Write short, atomic statements of user-visible truths, without implementation details.
- Treat specs as the product source of truth. Read the relevant spec before changing behavior.
- If a request conflicts with a spec, stop and ask whether to preserve or revise it.
- Update the spec and focused tests together whenever behavior changes.

## Verification

- Iterate with focused checks: `npm run test:unit` or the relevant `test:e2e:<feature>` command.
- Run `cd web && npm run verify` or  `cd web && npm run verify:all` before reporting implementation complete.
- Add browser flows to `web/scripts/`, expose them as scripts, and include them in aggregate `test:e2e`.
- Test reusable rules in `web/lib/`; test browser interactions in `web/scripts/test-e2e-*.mjs`.
- Link focused commands and proof artifacts from the relevant spec.
- Keep proof deterministic and feature-specific. Assertions determine pass or fail.
- For browser-visible changes, capture and inspect fresh desktop and mobile PNGs and gifs. Inspect them to verify results before reporting back to the user.
- Run lint, screenshots, tests, builds, and proof commands required by the changed surface.
- Do not claim success without repeatable evidence. Improve harness coverage when it exposes a gap.
- Inline visual proof in final responses, and link the artifact when useful.
- Run `cd web && npm run proof` for camera, replay, API, or integration behavior changes.
