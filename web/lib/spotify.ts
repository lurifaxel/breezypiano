const SPOTIFY_TRACK_ID = /^[A-Za-z0-9]+$/;

export const normalizeSpotifyTrackUrl = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const input = value.trim();
  const uriMatch = input.match(/^spotify:track:([A-Za-z0-9]+)$/);
  if (uriMatch && SPOTIFY_TRACK_ID.test(uriMatch[1])) return `https://open.spotify.com/track/${uriMatch[1]}`;

  try {
    const url = new URL(input);
    if (url.protocol !== 'https:' || url.hostname !== 'open.spotify.com') return null;
    const match = url.pathname.match(/^\/track\/([^/]+)$/);
    if (!match || !SPOTIFY_TRACK_ID.test(match[1])) return null;
    return `https://open.spotify.com/track/${match[1]}`;
  } catch {
    return null;
  }
};

export const spotifyTrackUri = (value: unknown): string | null => {
  const normalized = normalizeSpotifyTrackUrl(value);
  const trackId = normalized?.match(/\/track\/([^/]+)$/)?.[1];
  return trackId ? `spotify:track:${trackId}` : null;
};
