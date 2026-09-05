# Pianopal Working Agreement

## Delivery

- Commit and push `main` after implementing each new functionality.
- Keep commits small, coherent, and independently verifiable.
- Do not commit large files, including recordings, models, or generated media.
- Store reproducible references for large assets outside Git.

## Collaboration

- Sol plans work and verifies completed development.
- Delegate bounded implementation tasks to Luna or Terra when practical.
- Return concise evidence to Sol for every completed delegated task.

## Verification

- Use the focused command while iterating: `cd web && npm run test:e2e:song-dnd` for song drag/drop, or `npm run test:unit` for pure logic.
- Use `cd web && npm run verify` before reporting a normal implementation complete: unit tests, lint, build, and all registered E2E flows.
- Use `cd web && npm run verify:all` before merge/release when fresh screenshots and proof artifacts are required.
- Add every new browser flow to `web/scripts/`, expose it as `test:e2e:<feature>`, and include it in `test:e2e` so aggregate verification cannot silently omit it.
- Keep the product contract for every page or app view in `web/app/views/<view>/VIEW.md`; update it whenever that view changes. `npm run verify` checks that every registered view has its spec.
- A `VIEW.md` must explain what the user should see and be able to do: purpose, visible states/layout, interactions and state transitions, keyboard/accessibility expectations, audio or external effects, persistence, and important edge cases.
- Write view specs as behavior requirements, not implementation notes. Describe outcomes and user-facing meaning; avoid prescribing React component names, CSS classes, or internal state unless they are externally observable requirements.
- Put reusable domain rules in `web/lib/` tests and put browser interaction proof in `web/scripts/test-e2e-*.mjs`; link the commands and artifacts from the relevant `VIEW.md`.
- For a view change, update the colocated spec first or in the same change, then add focused assertions for each new or changed requirement. A spec without corresponding test coverage is documentation only; a test without a spec is an undocumented contract.
- Keep proof artifacts feature-specific and deterministic; assertions decide pass/fail, while screenshots, GIFs, and HTML reports explain and document the result.

- Use the smallest check that covers the changed surface. Do not run `scripts/verify.py` for simple, non-vision changes.
- Every browser-visible change must include fresh desktop and mobile screenshots of the affected state.
- Compare those screenshots with the pre-change baseline or supplied reference at the same viewport.
- After creating each screenshot, inspect it with the image viewer before reporting success.
- For visual regressions, verify proportions, density, and interaction state directly. A screenshot command passing is not visual verification.
- Check the inspected image for clipping, overflow, wrapping, spacing, contrast, and state correctness.
- For web layout or styling changes, run `cd web && npm run lint && npm run screenshot`.
- For web behavior changes, also run `cd web && npm run test` and `npm run build`.
- For backend or vision changes, run focused Python tests. Use `scripts/verify.py` for camera, replay, API, or release-level integration changes.
- Keep verification proportional to the change while preserving honest, repeatable evidence.
- Prove functionality with honest, repeatable checks.
- Do not claim a feature works without recorded verification evidence.
- Add or improve harness coverage when a failure exposes a gap.
- Attach the PNG for every browser-visible change, not only layout changes.
- Inline the visual proof in the final response for changed functionality whenever the app supports inline rendering; link the underlying artifact as well when useful.
- Run `cd web && npm run proof` when browser camera, replay, API, or integration behavior changes.

## Durable Documentation

- Maintain this file as the operating agreement.
- Maintain `README.md` with the prototype goal and short description.
- Maintain `lessons.md` with concise, durable lessons from development.
