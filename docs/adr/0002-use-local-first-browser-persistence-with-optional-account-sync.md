# 2. Use local-first browser persistence with optional account sync

Date: 2026-09-17

## Status

Accepted

## Context

Anonymous users need a useful app without an account or network connection.
Authenticated users need recovery across reloads and devices.

## Decision

Keep browser storage as the immediate source for local use.
Synchronize non-secret account data to Supabase after authentication.

## Consequences

Anonymous use stays fast and resilient.
Account sync adds conflict, migration, and retry behavior.
