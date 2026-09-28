# Retain practice activity as append-only events

Store practice activity as append-only events, locally and in a separate account-owned store. The account JSON snapshot is rewritten after state changes, so adding every note there would repeatedly upload the full snapshot. Retain the detailed timeline indefinitely and derive compact summaries for AI context.

Amended by [ADR 9](0009-store-authenticated-practice-activity-in-supabase.md).
