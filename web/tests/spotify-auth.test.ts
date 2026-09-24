import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSpotifyAuthorizeUrl, createSpotifyOAuthState, exchangeSpotifyCode, hasSpotifyPlaybackEntitlement, refreshSpotifyToken, verifySpotifyOAuthState } from '../lib/spotify-auth.ts';

const urlOf = (input: RequestInfo | URL) => typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
const bodyOf = (body: BodyInit | null | undefined) => body instanceof URLSearchParams ? body.toString() : typeof body === 'string' ? body : '';

void test('SPOTIFY-AUTH-001: builds a Spotify authorization URL with playback scopes', () => {
  const url = buildSpotifyAuthorizeUrl({ clientId: 'client-id', redirectUri: 'https://piano.test/api/spotify/callback', state: 'state-1' });
  const parsed = new URL(url);
  assert.equal(parsed.origin, 'https://accounts.spotify.com');
  assert.equal(parsed.pathname, '/authorize');
  assert.equal(parsed.searchParams.get('client_id'), 'client-id');
  assert.equal(parsed.searchParams.get('redirect_uri'), 'https://piano.test/api/spotify/callback');
  assert.equal(parsed.searchParams.get('state'), 'state-1');
  assert.equal(parsed.searchParams.get('scope'), 'user-read-playback-state user-modify-playback-state');
  assert.equal(parsed.searchParams.get('response_type'), 'code');
});

void test('SPOTIFY-AUTH-002: exchanges an authorization code without exposing client credentials', async () => {
  let request: { url: string; body: string; authorization: string | null } | undefined;
  const tokens = await exchangeSpotifyCode({ clientId: 'client-id', clientSecret: 'client-secret', code: 'code-1', redirectUri: 'https://piano.test/api/spotify/callback' }, async (input, init) => {
    request = { url: urlOf(input), body: bodyOf(init?.body), authorization: new Headers(init?.headers).get('authorization') };
    return new Response(JSON.stringify({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600, token_type: 'Bearer' }), { status: 200 });
  });
  assert.deepEqual(tokens, { access_token: 'access', refresh_token: 'refresh', expires_in: 3600, token_type: 'Bearer' });
  assert.deepEqual(request, { url: 'https://accounts.spotify.com/api/token', body: 'grant_type=authorization_code&code=code-1&redirect_uri=https%3A%2F%2Fpiano.test%2Fapi%2Fspotify%2Fcallback', authorization: `Basic ${Buffer.from('client-id:client-secret').toString('base64')}` });
});

void test('SPOTIFY-AUTH-003: grants playback only to configured paid users', () => {
  assert.equal(hasSpotifyPlaybackEntitlement({ id: 'user-1', email: 'one@example.com' }, 'user-1'), true);
  assert.equal(hasSpotifyPlaybackEntitlement({ id: 'user-2', email: 'one@example.com' }, 'one@example.com'), true);
  assert.equal(hasSpotifyPlaybackEntitlement({ id: 'user-2', email: 'two@example.com' }, 'user-1'), false);
});

void test('SPOTIFY-CONNECTION-002: OAuth state signs the user and a same-origin return path', () => {
  const state = createSpotifyOAuthState('user-1', '/app?view=songs#song-1', 'x'.repeat(32), 1000);
  assert.deepEqual(verifySpotifyOAuthState(state, 'x'.repeat(32), 2000), { userId: 'user-1', returnTo: '/app?view=songs#song-1' });
  assert.equal(verifySpotifyOAuthState(state, 'y'.repeat(32), 2000), null);
  assert.equal(verifySpotifyOAuthState(`${state}x`, 'x'.repeat(32), 2000), null);
  assert.equal(verifySpotifyOAuthState(state, 'x'.repeat(32), 601_001), null);
  assert.throws(() => createSpotifyOAuthState('user-1', 'https://evil.test', 'x'.repeat(32)));
});

void test('SPOTIFY-AUTH-004: refreshes access tokens server-side without rotating away a retained refresh token', async () => {
  let request: { body: string; authorization: string | null } | undefined;
  const result = await refreshSpotifyToken({ clientId: 'client-id', clientSecret: 'client-secret', refreshToken: 'refresh-1' }, async (_input, init) => {
    request = { body: bodyOf(init?.body), authorization: new Headers(init?.headers).get('authorization') };
    return new Response(JSON.stringify({ access_token: 'new-access', expires_in: 3600, token_type: 'Bearer' }), { status: 200 });
  });
  assert.deepEqual(result, { access_token: 'new-access', expires_in: 3600, token_type: 'Bearer' });
  assert.deepEqual(request, { body: 'grant_type=refresh_token&refresh_token=refresh-1', authorization: `Basic ${Buffer.from('client-id:client-secret').toString('base64')}` });
});
