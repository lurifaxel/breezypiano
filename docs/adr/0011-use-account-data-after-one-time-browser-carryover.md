# 11. Use account data after one-time browser carryover

Date: 2026-10-13

## Status

Accepted

Revises account import policy [7. Normalize persisted domain data across storage backends](0007-normalize-account-backed-persistence-in-supabase.md)

## Context

The current import check can treat default or authenticated UI state as anonymous browser data. That can block account loading behind a repeated import choice after reload. Users also need one clear opportunity to bring anonymous browser data into an account.

## Decision

Each Breezy Piano account gets one browser-data carryover decision, recorded for that account and shared across devices. Existing accounts are marked complete during migration. If no browser data exists at first sign-in, mark the decision complete without prompting. If the user accepts carryover, account records win ID conflicts and browser records with new IDs are added. Mark the decision complete after a decline, or after an accepted carryover syncs successfully; keep it pending when sync fails.

After the decision is complete, signing in always loads Supabase account data as authoritative. Browser data created while signed out remains separate for signed-out use and never triggers another carryover prompt. Account loading must not classify default settings or loaded account state as anonymous browser data.

## Consequences

Returning users no longer choose a data source on each reload or device. The decision must be stored per account, and account activation must preserve any separate anonymous data. Failed initial imports remain recoverable and retryable.
