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
- Add or update Storybook entries for new reusable functionality, including interaction and accessibility assertions where relevant.
- Run focused tests to keep verification useful and fast.
- Capture the relevant Storybook entries as pictures and post those pictures inline for the user to inspect. Inspect required visual artifacts and report any unverified behavior. CHANGE MUST BE PROVEN BY SCREENSHOT OR GIF. DO NOT CLAIM COMPLETION WITHOUT INSPECTION.
- Commit changes in semantic chunks and push each chunk to `main` immediately, unless instructed otherwise.
- After each push, follow the Vercel deployment until ready, inspect its logs, and fix any issues when possible. Rerun verification and push the fix.
- Do not report completion unless the required verification passes.

## Backend and Supabase work

- Classify each requirement before writing the test: unit, route integration, SQL/RLS, configured browser, or anonymous browser.
- For backend behavior, start the isolated local Supabase project and reset migrations before the focused test.
- Treat unavailable Docker, Supabase, or required local environment variables as a failing prerequisite.
- Record the Supabase project identity, migration revision, fixture identity, and configured test mode in the verification report.
- Never expose service-role credentials to browser contexts or committed files.
- Deploy production migrations through the protected GitHub Actions `production` environment.
- Gate deployment on successful verification, preview with `supabase db push --linked --dry-run`,
  then apply with `supabase db push --linked --yes`.
- Never use `supabase db reset --linked` or `--include-seed` in production deployment.
- Keep unused local Supabase services disabled to reduce Docker memory usage.
