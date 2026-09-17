# 7. Normalize persisted domain data across storage backends

Date: 2026-09-17

## Status

Proposed

## Context

The current `account_data` table stores several domains in one JSON document.
The product specs require account recovery, RLS, ordering, deletion, and cross-device chat persistence.
One document cannot enforce those invariants or support safe partial updates.
Free-tier data remains browser-local, but it still needs the same domain boundaries and invariants.

## Decision

Use normalized domain records for every persisted app domain, regardless of its storage backend.
Supabase account data will use user-owned tables.
Browser-local data will use equivalent separate collections or records rather than one account-wide blob.

The proposed tables are:

- `user_settings` for safe account settings.
- `account_entitlements` for tier and managed-AI access.
- `songs`, `song_sections`, and `section_chords` for musical content.
- `section_lyric_chords` for lyric placement.
- `section_chord_groups` and `section_chord_group_members` for hand groups.
- `section_sequences` and `section_sequence_notes` for recorded MIDI data.
- `pinned_chords` for user chord pins.
- `practice_runs` and `practice_results` for guided practice history.
- `conversations` and `messages` for chat persistence, with the browser-local adapter serving free-tier chats.
- `ai_credit_accounts` and `ai_credit_ledger` for managed AI credits.

Every user-owned table will reference `auth.users` and enforce ownership with RLS.
Messages will retain complete SDK-shaped values in a protected JSON payload.
Stable identifiers, ordering constraints, and idempotency constraints will be database-backed.

Browser-local storage remains authoritative for anonymous use and free-tier data.
That data includes settings, songs, practice history, chats, memories, diagnostics, and temporary media.
Each domain remains separately addressable and follows the same identity, ordering, deletion, and redaction rules.
OpenAI keys remain browser-local and are never persisted as domain data.
Supabase Storage is out of scope until a spec requires durable files.

The migration will temporarily support importing existing `account_data` snapshots.

## Consequences

Partial updates, RLS testing, cross-device recovery, and future querying become clearer.
The migration requires explicit conflict handling and compatibility with existing browser data.
The schema adds more migrations and synchronization code than the current JSON blob.
`ai_usage` should be removed unless a daily usage requirement is added.
