# 10. Persist song keys separately from measure key signatures

Date: 2026-10-06

## Status

Accepted

## Context

Measure key signatures describe notation and may change within a score. The song overview also needs an editable tonal center. Reusing the first measure signature would overwrite notation intent and make edits ambiguous.

## Decision

Persist an optional normalized song key on each song. Derive the initial value from the first measure signature when absent. Keep later measure signatures independent. Apply song transposition to the displayed song key, while edits update only the song-level value.

## Consequences

The overview can preserve its chosen key across reloads without altering score notation. Account snapshots and the songs table gain a nullable field. Older songs continue deriving a default from their score or C major when no signature exists.
