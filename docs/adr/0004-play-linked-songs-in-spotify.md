# 4. Control Spotify playback for linked songs

Date: 2026-09-20

## Status

Accepted

## Context

Opening a Spotify link does not provide reliable control over the exact track,
device, queue, pause state, or seek position. Paid Breezy Piano users need a
play-along workflow with play, pause, five-second rewind, and five-second
forward controls.

Spotify exposes these controls through its Web API. Playback control requires
Spotify OAuth, the `user-read-playback-state` and
`user-modify-playback-state` scopes, a Premium account, and an available device.

## Decision

Add an authenticated Spotify playback integration for paid Breezy Piano tiers.
Require a signed-in Breezy Piano account and gate access through a reusable
server-side entitlement function.

Use server routes for Spotify authorization, token exchange, device discovery,
playback commands, and playback state. Store one encrypted Spotify refresh
token per Breezy Piano account in a dedicated table, with a versioned encryption
key. Never store tokens in account snapshots, browser storage, logs, or URLs.

Let users choose an available Spotify device. Remember its ID and display label,
retry it first, and show the chooser when it disappears. Playback uses the
exact linked track URI. The UI provides play or pause, five-second rewind,
five-second forward, progress, current track, current state, and device choice.

Use specific reconnect, Premium, device, expiry, and rate-limit messages.
Preserve song links when disconnecting or downgrading. Return from Settings and
OAuth to the originating app location using a same-origin return path.

Gratis users retain the unauthenticated open-in-Spotify behavior. Pianista and
Virtuoso receive the authenticated playback capability. Missing configuration
fails closed and preserves deep-link behavior.

## Considered Options

- Continue with deep links only: rejected because Spotify controls the resulting
  playback context and does not expose reliable pause or seek control.
- Use the Spotify Web Playback SDK: rejected for the first version because it
  creates a new browser playback device instead of controlling the user's
  existing desktop device.
- Store OAuth tokens in browser storage: rejected because refresh tokens are
  long-lived credentials and would be exposed to browser scripts.
- Store tokens in the existing account snapshot: rejected because snapshots are
  designed to exclude secrets and sync application data.
- Give every Breezy Piano tier playback control: rejected because it creates a
  costly connected-service feature without a paid entitlement boundary.

## Consequences

The feature requires Spotify developer credentials, OAuth redirect URLs, token
encryption configuration, entitlement configuration, database migration, and
Premium-capable test accounts for live verification.

The first implementation must include mocked provider tests and an opt-in live
smoke test. It must not claim real-device support from automated browser tests.

The web server requires `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`,
`SPOTIFY_TOKEN_ENCRYPTION_KEY` (32 random bytes encoded as base64), and a separate
`SPOTIFY_OAUTH_STATE_SECRET` (at least 32 random bytes). Configure these only in
local ignored environment files or the Vercel environment. Register each app
origin's `/api/spotify/callback` URL in the Spotify developer application.
