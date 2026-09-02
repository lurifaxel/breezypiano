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

- Run `uv run --isolated --extra dev --extra vision python scripts/verify.py` before every commit.
- Keep the verification harness central to every change.
- Prove functionality with honest, repeatable checks.
- Do not claim a feature works without recorded verification evidence.
- Add or improve harness coverage when a failure exposes a gap.
- Regenerate visual proof for browser-visible functionality.

## Durable Documentation

- Maintain this file as the operating agreement.
- Maintain `README.md` with the prototype goal and short description.
- Maintain `lessons.md` with concise, durable lessons from development.
