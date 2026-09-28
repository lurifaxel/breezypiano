# 9. Store Authenticated Practice Activity in Supabase

Date: 2026-09-28

## Status

Accepted

Amends [Retain practice activity as append-only events](0005-retain-practice-activity-as-append-only-events.md)

## Context

Account data is authoritative in Supabase after sign-in. Persisting a second copy of authenticated practice activity in IndexedDB can trigger repeated import choices and leaves stale local data after sync.

## Decision

Anonymous practice activity remains in IndexedDB. After sign-in, activity reads come from Supabase and newly recorded events remain in local storage only until Supabase accepts them. Confirmed anonymous imports preserve event IDs and remove the local copy after successful sync. Choosing account data discards anonymous activity during account activation.

## Consequences

Authenticated activity no longer has an offline browser mirror. Failed writes retain local recovery events until retry succeeds.
