# 7. Normalize persisted domain data across storage backends

Date: 2026-09-17

## Status

Superseded by [ADR-0008](0008-use-canonical-score-graphs-and-defer-unmodeled-persistence.md)

Policy revised by [11. Use account data after one-time browser carryover](0011-use-account-data-after-one-time-browser-carryover.md)

## Context

The current `account_data` table stores several domains in one JSON document.
The product specs require account recovery, RLS, ordering, deletion, and cross-device chat persistence.
One document cannot enforce those invariants or support safe partial updates.
Free-tier data remains browser-local, but it still needs the same domain boundaries and invariants.

## Decision

Use normalized domain records for every persisted app domain, regardless of its storage backend.
Anonymous users use separate browser-local IndexedDB collections.
Authenticated Pianista and Virtuoso users use Supabase as their sole persistence backend.

The proposed tables are:

- `user_settings` for safe account settings.
- `account_entitlements` for tier and managed-AI access.
- `songs`, `song_sections`, and `section_chords` for musical content.
- `song_groups` and `song_group_members` for song organization.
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

Browser-local storage remains authoritative only for anonymous use and import staging.
That data includes settings, songs, practice history, chats, and memories.
Each domain remains separately addressable and follows the same identity, ordering, deletion, and redaction rules.
On sign-in, if both sources contain data, the user chooses account data, browser data, or both.
When combining sources, the user chooses whether account or browser records win conflicts.
After successful synchronization, browser domain data is removed and is no longer used for persistence.
If synchronization fails, browser data remains available for retry.
OpenAI keys remain browser-local and are never persisted as domain data.
Diagnostics, raw transcripts, and temporary media remain browser-local and are never synchronized.
Supabase Storage is out of scope until a spec requires durable files.

## Consequences

Partial updates, RLS testing, cross-device recovery, and future querying become clearer.
The migration requires explicit conflict handling while importing anonymous browser data.
The schema adds more migrations and synchronization code than the current JSON blob.
`ai_usage` should be removed unless a daily usage requirement is added.
