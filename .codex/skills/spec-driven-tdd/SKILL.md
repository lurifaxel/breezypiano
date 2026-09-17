---
name: spec-driven-tdd
description: Implement coding tasks with specification review, test-driven development, and required repository verification.
---

# Spec-Driven TDD

- Read `AGENTS.md` and all relevant specifications before editing.
- Check specifications for gaps, conflicts, and ambiguities.
- Ask the user about material issues before writing specs, tests or code.
- Add or update the relevant acceptance statement and requirement ID.
- Write a focused regression test and confirm it fails for the intended reason. DO NOT START IMPLEMENTING UNTIL THE TEST FAILS.
- Implement the smallest change that makes the test pass. Use /box to find alternatives and /ponytail to keep it simple.
- Run focused tests, then the verification commands required by `AGENTS.md`.
- Inspect required visual artifacts and report any unverified behavior. CHANGE MUST BE PROVEN BY SCREENSHOT OR GIF. DO NOT CLAIM COMPLETION WITHOUT INSPECTION.
- Commit changes in semantic chunks and push each chunk to `main` immediately, unless instructed otherwise.
- After each push, follow the Vercel deployment until ready, inspect its logs, and fix any issues when possible. Rerun verification and push the fix.
- Do not report completion unless the required verification passes.
