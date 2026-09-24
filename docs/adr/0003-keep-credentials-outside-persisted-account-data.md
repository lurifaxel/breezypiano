# 3. Keep credentials outside persisted account data

Date: 2026-09-17

## Status

Accepted

## Context

The app supports browser-provided OpenAI keys and server-managed AI access.
Persisting credentials would increase exposure and complicate deletion.

## Decision

Keep user-provided API keys in browser storage only.
Keep server credentials in server configuration.
Exclude credentials from Supabase rows, messages, logs, exports, and diagnostics.

## Consequences

Account backups remain safe to synchronize.
Users must re-enter browser-local credentials on another device.
