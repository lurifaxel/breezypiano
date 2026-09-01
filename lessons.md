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
