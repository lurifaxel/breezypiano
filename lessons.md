# Lessons

Use one entry per durable lesson.
Keep entries concise and evidence-based.

## Entry format

### YYYY-MM-DD: Short title

- Observation: What happened or was confirmed.
- Impact: Why it matters for the prototype.
- Decision: What the team will do next.
- Evidence: Command, test, or artifact that supports the lesson.

## 2026-09-02: Start with a clean repository foundation

- Observation: The repository contains no tracked project files or commits.
- Impact: The initial structure can be small and intentional.
- Decision: Establish documentation and a deterministic harness before feature code.
- Evidence: `git status --short --branch` reported no commits on `main`.

## 2026-09-02: Treat capture media as external development data

- Observation: Phone videos and MIDI captures can become large quickly.
- Impact: Committing captures would bloat history and slow collaboration.
- Decision: Ignore capture media and retain only small, reproducible fixtures in Git.
- Evidence: `.gitignore` excludes common video and MIDI capture formats.

## 2026-09-02: Anchor geometry to chromatic intervals

- Observation: Adjacent white keys can be one or two semitones apart.
- Impact: White-key indices cannot represent pitch offsets by themselves.
- Decision: Derive offsets from detected black-key intervals and an explicit anchor.
- Evidence: `uv run --extra dev python scripts/verify.py` passed 167 tests.

## 2026-09-02: The harness must execute feature tests

- Observation: Repository checks passed without exercising the chord inference tests.
- Impact: Compilation alone cannot prove feature behavior.
- Decision: The primary harness must compile all Python code and execute the full test suite.
- Evidence: Direct `python3 -m pytest -q` failed because the harness had not provisioned or invoked pytest.
