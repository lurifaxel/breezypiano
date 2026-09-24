# 6. Use spec-driven verification as the completion gate

Date: 2026-09-17

## Status

Accepted

## Context

The product has many user-visible behaviors across local and backend boundaries.
Passing one test cannot establish complete behavior.

## Decision

Treat specifications as the behavioral contract.
Require focused failing tests, full verification, and visual artifact inspection before completion.
Record unverified behavior instead of weakening requirements.

## Consequences

Regression coverage becomes traceable to requirements.
Full verification costs more time and depends on local services.
