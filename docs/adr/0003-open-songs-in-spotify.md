# 3. Open linked songs in Spotify

Date: 2026-09-20

## Status

Accepted

## Context

Songs may have one validated Spotify track link. Users want to leave Breezy
Piano and continue with the matching song in Spotify.

Spotify supports both `spotify:track:<id>` URIs and canonical HTTPS track URLs.
Desktop deep links can open Spotify but may select the wrong queue item or the
next track in an album context. The behavior is controlled by Spotify clients,
not by Breezy Piano.

## Decision

Store the canonical `https://open.spotify.com/track/<id>` URL.

Use that HTTPS URL for the desktop-first Spotify action. Spotify can route the
URL to its installed client, while browsers retain a usable web-player path.
Keep a separate web-player action using the same canonical URL.

Label this behavior as opening Spotify. Do not promise exact playback or queue
synchronization. Keep the song link available for users without Spotify app
routing or authenticated playback control.

## Considered Options

- Use `spotify:track:<id>` as the primary target: rejected because desktop
  clients can open the right content while starting the next queue item.
- Use only the HTTPS URL: rejected because users need an explicit web-player
  fallback and a clear desktop-first action.
- Use undocumented URI suffixes to force playback: rejected because Spotify
  does not document them and client behavior is inconsistent.
- Build a native desktop companion: rejected because it adds distribution,
  installation, and platform-specific maintenance.

## Consequences

The basic feature needs no Spotify account connection or token storage.
Users can still open linked songs on free Breezy Piano accounts.

Exact playback remains a separate authenticated capability covered by ADR 0004.
Deep-link behavior must be tested as best-effort client routing, not as a
guarantee of playback state.

