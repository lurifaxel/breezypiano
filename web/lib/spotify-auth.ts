type SpotifyAuthConfig = { clientId: string; clientSecret: string; redirectUri: string };
type SpotifyAuthorizeConfig = Omit<SpotifyAuthConfig, 'clientSecret'> & { state: string };
type SpotifyTokenResponse = { access_token: string; refresh_token?: string; expires_in: number; token_type: string };
type SpotifyFetcher = typeof fetch;

const scopes = 'user-read-playback-state user-modify-playback-state';

export const buildSpotifyAuthorizeUrl = ({ clientId, redirectUri, state }: SpotifyAuthorizeConfig) => {
  const url = new URL('https://accounts.spotify.com/authorize');
  url.search = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirectUri, state, scope: scopes }).toString();
  return url.toString();
};

export const exchangeSpotifyCode = async ({ clientId, clientSecret, code, redirectUri }: SpotifyAuthConfig & { code: string }, fetcher: SpotifyFetcher = fetch) => {
  const response = await fetcher('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
  });
  if (!response.ok) throw new Error('Spotify authorization failed.');
  return await response.json() as SpotifyTokenResponse;
};

export const hasSpotifyPlaybackEntitlement = (user: { id: string; email?: string | null }, allowlist: string) => {
  const entries = allowlist.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return entries.includes(user.id.toLowerCase()) || (user.email ? entries.includes(user.email.toLowerCase()) : false);
};
