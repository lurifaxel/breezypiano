# 12. Make account-data synchronization reliable

Date: 2026-11-08

## Status

Proposed

## Context and Problem Statement

Paid accounts persist normalized data in Supabase, but account and chat saves replace snapshots against a shared revision. The app reads the account across several requests, and failed saves need browser-side recovery. During the November 2026 incident, account sync and entitlement checks timed out waiting for a database connection; a local reproduction showed that retries after a stale-revision conflict can cause contention, but does not by itself prove the production cause. A failed entitlement lookup must not be presented as proof that a paid plan changed.

How should we synchronize edits across tabs and devices without silently losing data, retrying conflicts indefinitely, or making normal account use depend on an unreliable connection?

Any choice must preserve [one-time browser carryover and account authority](0011-use-account-data-after-one-time-browser-carryover.md), [tiered chat persistence](0004-use-tiered-chat-persistence.md), [separate practice-activity events](0009-store-authenticated-practice-activity-in-supabase.md), and [credential boundaries](0003-keep-credentials-outside-persisted-account-data.md). It must isolate users and specify existing-client writes during migration. Preserving unsynced edits through sign-out is a proposed change to current behavior; define its privacy and account-switching rules. Decide whether offline editing itself is required or preserving unsent work is sufficient.

## Considered Options

1. **Atomic account snapshot with compare-and-swap.** Keep conditional replacement, but read one consistent snapshot with its revision and coordinate account and chat writes against the base revision that produced the edited data. Preserve each tab's unsynced work and require an explicit choice on conflict. **+** Closest to the current model; one atomic boundary. **−** Unrelated edits still conflict, replacements grow with the account, and offline merges remain coarse.
2. **Versioned domain or entity operations.** Write settings, songs, groups and individual chats independently with conditional versions; use server transactions for cross-entity invariants and tombstones for deletes. **+** Smaller writes and fewer unrelated conflicts. **−** More APIs, version tracking and conflict cases; multi-record changes and migration need explicit semantics.
3. **Local-first operation log with domain-specific merge.** Persist idempotent operations locally, replay them across devices, and use merge rules or CRDTs where appropriate. **+** Strong offline workflow and incremental synchronization. **−** Highest migration and operational complexity; ordering, deletions, compaction, privacy and semantic conflicts remain product decisions.
4. **Online-first account editing with local drafts.** The server is authoritative for edits; keep unsent changes as recoverable, exportable local drafts and ask the user to retry or reconcile. **+** Simpler synchronization contract and fewer implicit merges. **−** Account editing is less useful offline; draft durability and concurrent edits still require conflict handling.

## Decision Outcome

**Not yet decided.** Evaluate the options before implementation; do not treat the experimental sync changes as an accepted design. In particular, inventory legacy RPC and direct-table write paths and decide whether older clients must be gated or remain compatible: any path that bypasses concurrency checks can invalidate the chosen guarantees, while blocking it may require users to reload an old tab.

Acceptance evidence for the chosen option must cover simultaneous account/chat edits, two tabs and devices, offline changes and restart, failed or ambiguous writes, delete and replay, sign-out and account switching, carryover, and mixed old/new clients. Verify bounded conflict retries, per-user authorization and recovery without silent data loss, plus the full login → create song → sign out → clear browser data → sign in → recover song flow. Measure conflict frequency, request volume and connection-pool pressure.
