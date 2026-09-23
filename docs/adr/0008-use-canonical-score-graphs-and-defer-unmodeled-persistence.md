# 8. Use canonical score graphs and defer unmodeled persistence

Date: 2026-09-23

## Status

Accepted

## Context

ADR-0007 proposed normalized persistence for every domain, but its detailed table list predates adoption of the canonical versioned score graph and includes structures without a current product requirement. Storage boundaries should follow domain invariants, not normalize projections of one canonical document or speculate about future features.

## Decision

Persist each song's validated, versioned score graph in `songs.score`; keep scalar song metadata, including the Spotify track URL, in song columns. Derive display sections from the graph rather than storing duplicate section, chord, lyric, or sequence tables. Continue normalized tables for independently addressable domains such as groups and membership, practice results, conversations and messages, memories, pins, account-wide settings, entitlements, and AI credits. Device-specific preferences, including selected MIDI ports, remain local to each device.

Keep the collapsed sidebar preference device-local. Persist individual practice results without a practice-run table or run identifier until a product specification defines grouped practice sessions. Keep chat image bytes in browser-local IndexedDB; defer Supabase Storage until a durable-file requirement exists. Free-tier records remain normalized in browser storage, while paid accounts use Supabase as their sole persistence backend.

## Consequences

The schema follows the canonical score model and avoids unused tables and duplicated projections. New persistence structures require a defined domain and specification before implementation. ADR-0007 remains valid on normalized storage boundaries, account ownership, sync behavior, and RLS; this decision supersedes its premature table inventory.
