import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

type SpotifyAuthConfig = { clientId: string; clientSecret: string; redirectUri: string };
type SpotifyAuthorizeConfig = Omit<SpotifyAuthConfig, 'clientSecret'> & { state: string };
export type SpotifyTokenResponse = { access_token: string; refresh_token?: string; expires_in: number; token_type: string };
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

export const refreshSpotifyToken = async ({ clientId, clientSecret, refreshToken }: Omit<SpotifyAuthConfig, 'redirectUri'> & { refreshToken: string }, fetcher: SpotifyFetcher = fetch) => {
  const response = await fetcher('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  if (!response.ok) throw new Error('Spotify authorization expired. Reconnect Spotify.');
  return await response.json() as SpotifyTokenResponse;
};

const safeReturnPath = (returnTo: string) => {
  if (!returnTo.startsWith('/') || returnTo.startsWith('//') || returnTo.includes('\\')) return null;
  const parsed = new URL(returnTo, 'https://breezypiano.invalid');
  return parsed.origin === 'https://breezypiano.invalid' ? `${parsed.pathname}${parsed.search}${parsed.hash}` : null;
};

const base64Url = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const stateSignature = (payload: string, secret: string) => base64Url(createHmac('sha256', secret).update(payload).digest());

export const createSpotifyOAuthState = (userId: string, returnTo: string, secret: string, now = Date.now()) => {
  if (Buffer.byteLength(secret) < 32) throw new Error('Spotify OAuth state secret must be at least 32 bytes.');
  const safePath = safeReturnPath(returnTo);
  if (!safePath) throw new Error('Spotify OAuth return path must be same-origin.');
  const payload = base64Url(Buffer.from(JSON.stringify({ userId, returnTo: safePath, nonce: base64Url(randomBytes(24)), issuedAt: now })));
  return `${payload}.${stateSignature(payload, secret)}`;
};

export const verifySpotifyOAuthState = (state: string, secret: string, now = Date.now()) => {
  if (Buffer.byteLength(secret) < 32) return null;
  const [payload, signature, ...extra] = state.split('.');
  if (!payload || !signature || extra.length) return null;
  const expected = Buffer.from(stateSignature(payload, secret));
  const supplied = Buffer.from(signature);
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const result = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { userId?: unknown; returnTo?: unknown; issuedAt?: unknown };
    const returnTo = typeof result.returnTo === 'string' ? safeReturnPath(result.returnTo) : null;
    if (typeof result.userId !== 'string' || !result.userId || !returnTo || typeof result.issuedAt !== 'number' || now - result.issuedAt < 0 || now - result.issuedAt > 10 * 60_000) return null;
    return { userId: result.userId, returnTo };
  } catch {
    return null;
  }
};

export const hasSpotifyPlaybackEntitlement = (user: { id: string; email?: string | null }, allowlist: string) => {
  const entries = allowlist.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return entries.includes(user.id.toLowerCase()) || (user.email ? entries.includes(user.email.toLowerCase()) : false);
};
