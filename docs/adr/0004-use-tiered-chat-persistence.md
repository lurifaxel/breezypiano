# 4. Use tiered chat persistence

Date: 2026-09-17

## Status

Accepted

## Context

Free users need local chat persistence without an account.
Paid users need chat recovery across authenticated devices.
Chat messages also require stable identity, ordering, and idempotent writes.

## Decision

Keep free-tier chats in browser storage.
Store paid-tier conversations and messages in normalized Supabase tables.
Keep complete SDK-shaped message values in a protected JSON payload.

## Consequences

Local use remains available without network access.
Paid chat sync requires entitlement checks, conflict handling, and row-level security.
The current account blob is transitional and must not define the final model.
