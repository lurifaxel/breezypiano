# 5. Use isolated Supabase worktrees and CI migration deployment

Date: 2026-09-17

## Status

Accepted

## Context

Concurrent worktrees need independent local databases and ports.
Production schema changes need reviewable, repeatable automation.

## Decision

Each worktree receives one persistent local Supabase project shared by development and
verification. Local verification applies pending migrations without resetting data.
CI uses a temporary Supabase project and resets migrations before verification.
Production migrations deploy after `main` verification.
Production deployment uses a protected GitHub environment.

## Consequences

Backend tests remain isolated across worktrees and clean their own uniquely named fixtures.
Local verification avoids a second Docker stack and preserves developer data; CI still
proves that migrations rebuild a clean database.
Production changes require configured secrets and environment approval.
Local Docker resource usage remains a development constraint.
