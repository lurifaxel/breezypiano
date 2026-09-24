# 5. Use isolated Supabase worktrees and CI migration deployment

Date: 2026-09-17

## Status

Accepted

## Context

Concurrent worktrees need independent local databases and ports.
Production schema changes need reviewable, repeatable automation.

## Decision

Each worktree receives an isolated local Supabase project.
CI resets local databases for verification and applies production migrations after `main` verification.
Production deployment uses a protected GitHub environment.

## Consequences

Backend tests become reproducible across worktrees.
Production changes require configured secrets and environment approval.
Local Docker resource usage remains a development constraint.
