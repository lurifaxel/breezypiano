import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const url = process.env.BREEZYPIANO_TEST_SUPABASE_URL;
const anonKey = process.env.BREEZYPIANO_TEST_SUPABASE_ANON_KEY;
const serviceKey = process.env.BREEZYPIANO_TEST_SUPABASE_SERVICE_ROLE_KEY;
assert.ok(url && anonKey && serviceKey, 'SPOTIFY-CONNECTION-001: integration test requires isolated local Supabase credentials');

const auth = { persistSession: false, autoRefreshToken: false };
const admin = createClient(url, serviceKey, { auth });
const access = createClient(url, anonKey, { auth });
const password = 'Local-Spotify-integration-1';
const fixtureId = process.env.BREEZYPIANO_TEST_FIXTURE_ID ?? randomUUID();
const created = [];
const originalFetch = globalThis.fetch;
const spotifyRequests = [];
const bodyText = (body) => typeof body === 'string' ? body : JSON.stringify(body ?? '');

process.env.NEXT_PUBLIC_SUPABASE_URL = url;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
process.env.SUPABASE_SERVICE_ROLE_KEY = serviceKey;
process.env.SPOTIFY_CLIENT_ID = 'spotify-client-test';
process.env.SPOTIFY_CLIENT_SECRET = 'spotify-secret-test';
process.env.SPOTIFY_TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
process.env.SPOTIFY_OAUTH_STATE_SECRET = 's'.repeat(40);

globalThis.fetch = async (input, init) => {
  const requestUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (requestUrl.startsWith('https://accounts.spotify.com/api/token')) {
    spotifyRequests.push({ url: requestUrl, body: bodyText(init?.body) });
    return new Response(JSON.stringify({ access_token: 'spotify-access-secret', refresh_token: 'spotify-refresh-secret', expires_in: 3600, token_type: 'Bearer' }), { status: 200 });
  }
  if (requestUrl.startsWith('https://api.spotify.com/v1/me/player')) {
    spotifyRequests.push({ url: requestUrl, body: bodyText(init?.body), method: init?.method ?? 'GET' });
    if (requestUrl.endsWith('/devices')) return new Response(JSON.stringify({ devices: [{ id: 'device-1', name: 'Mac', type: 'Computer', is_active: true }] }), { status: 200 });
    if (requestUrl.endsWith('/me/player')) return new Response(JSON.stringify({ is_playing: true, progress_ms: 12000, item: { name: 'Autumn Leaves' } }), { status: 200 });
    return new Response(null, { status: 204 });
  }
  return originalFetch(input, init);
};

try {
  const paidUser = await admin.auth.admin.createUser({ email: `spotify-paid-${randomUUID()}@example.test`, password, email_confirm: true });
  assert.equal(paidUser.error, null);
  created.push(paidUser.data.user.id);
  const freeUser = await admin.auth.admin.createUser({ email: `spotify-free-${randomUUID()}@example.test`, password, email_confirm: true });
  assert.equal(freeUser.error, null);
  created.push(freeUser.data.user.id);
  const { error: entitlementError } = await admin.from('account_entitlements').insert({ user_id: paidUser.data.user.id, tier: 'pianista' });
  assert.equal(entitlementError, null);

  const paidSession = await access.auth.signInWithPassword({ email: paidUser.data.user.email, password });
  const freeSession = await access.auth.signInWithPassword({ email: freeUser.data.user.email, password });
  assert.equal(paidSession.error, null);
  assert.equal(freeSession.error, null);
  const paidHeaders = { authorization: `Bearer ${paidSession.data.session.access_token}` };
  const freeHeaders = { authorization: `Bearer ${freeSession.data.session.access_token}` };
  const { GET: connect } = await import('../app/api/spotify/connect/route.ts');
  const { GET: callback } = await import('../app/api/spotify/callback/route.ts');
  const { GET: getConnection, DELETE: disconnect } = await import('../app/api/spotify/connection/route.ts');
  const { GET: getPlayback, POST: controlPlayback } = await import('../app/api/spotify/playback/route.ts');

  const connectResponse = await connect(new Request('https://piano.test/api/spotify/connect?returnTo=%2Fapp%3Fview%3Dsongs', { headers: paidHeaders }));
  assert.equal(connectResponse.status, 200, 'SPOTIFY-CONNECTION-001: paid account may start Spotify OAuth');
  const authorizeUrl = new URL((await connectResponse.json()).url);
  assert.equal(authorizeUrl.hostname, 'accounts.spotify.com');
  assert.equal(authorizeUrl.searchParams.get('scope'), 'user-read-playback-state user-modify-playback-state');
  const oauthState = authorizeUrl.searchParams.get('state');
  const oauthCookie = connectResponse.headers.get('set-cookie').split(';')[0];

  const tampered = await callback(new Request(`https://piano.test/api/spotify/callback?code=auth-code&state=${oauthState}x`, { headers: { cookie: oauthCookie } }));
  assert.equal(new URL(tampered.headers.get('location')).searchParams.get('spotify'), 'error', 'SPOTIFY-CONNECTION-002: callback rejects tampered OAuth state');

  const callbackResponse = await callback(new Request(`https://piano.test/api/spotify/callback?code=auth-code&state=${oauthState}`, { headers: { cookie: oauthCookie } }));
  assert.equal(callbackResponse.status, 303);
  assert.match(callbackResponse.headers.get('set-cookie') ?? '', /^bp_spotify_oauth_state=; Max-Age=0/, 'SPOTIFY-CONNECTION-006: callback consumes its OAuth state cookie');
  assert.equal(new URL(callbackResponse.headers.get('location')).pathname, '/app');
  assert.equal(new URL(callbackResponse.headers.get('location')).searchParams.get('spotify'), 'connected', 'SETTINGS-28: callback preserves the app path safely');

  const stored = await admin.from('spotify_connections').select('*').eq('user_id', paidUser.data.user.id).single();
  assert.equal(stored.error, null, 'SPOTIFY-CONNECTION-003: refresh token is stored server-side');
  assert.notEqual(stored.data.refresh_token_encrypted, 'spotify-refresh-secret');
  assert.notEqual(stored.data.access_token_encrypted, 'spotify-access-secret');
  const privateRead = await access.from('spotify_connections').select('*').eq('user_id', paidUser.data.user.id);
  assert.ok(privateRead.error, 'SPOTIFY-CONNECTION-003: authenticated browser cannot read Spotify tokens');

  const status = await getConnection(new Request('https://piano.test/api/spotify/connection', { headers: paidHeaders }));
  assert.deepEqual(await status.json(), { connected: true });
  const playback = await getPlayback(new Request('https://piano.test/api/spotify/playback', { headers: paidHeaders }));
  assert.deepEqual(await playback.json(), { devices: [{ id: 'device-1', name: 'Mac', type: 'Computer', is_active: true }], playback: { is_playing: true, progress_ms: 12000, item: { name: 'Autumn Leaves' } } });
  const play = await controlPlayback(new Request('https://piano.test/api/spotify/playback', { method: 'POST', headers: { ...paidHeaders, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'play', deviceId: 'device-1', trackUrl: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC' }) }));
  assert.equal(play.status, 200, 'SONG-SPOTIFY-008: starts the exact linked track on the selected device');
  assert.equal(spotifyRequests.at(-1).body, JSON.stringify({ uris: ['spotify:track:4uLU6hMCjMI75M1A2tKUQC'] }));
  const seek = await controlPlayback(new Request('https://piano.test/api/spotify/playback', { method: 'POST', headers: { ...paidHeaders, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'seek', deviceId: 'device-1', positionMs: 17000 }) }));
  assert.equal(seek.status, 200, 'SONG-SPOTIFY-009: applies seek commands server-side');
  const pause = await controlPlayback(new Request('https://piano.test/api/spotify/playback', { method: 'POST', headers: { ...paidHeaders, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'pause', deviceId: 'device-1' }) }));
  assert.equal(pause.status, 200, 'SONG-SPOTIFY-009: pauses Spotify playback');

  const songId = `${fixtureId}-linked-song`;
  const { error: linkError } = await admin.from('songs').insert({ user_id: paidUser.data.user.id, id: songId, title: 'Linked song', artist: 'Test', score: {}, spotify_track_url: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC' });
  assert.equal(linkError, null);

  const freeResponse = await getPlayback(new Request('https://piano.test/api/spotify/playback', { headers: freeHeaders }));
  assert.equal(freeResponse.status, 403, 'SPOTIFY-CONNECTION-001: free accounts cannot use connected playback');
  const invalidReturn = await connect(new Request('https://piano.test/api/spotify/connect?returnTo=https%3A%2F%2Fevil.test', { headers: paidHeaders }));
  assert.equal(invalidReturn.status, 400, 'SETTINGS-28: external OAuth return paths are rejected');
  const disconnected = await disconnect(new Request('https://piano.test/api/spotify/connection', { method: 'DELETE', headers: paidHeaders }));
  assert.deepEqual(await disconnected.json(), { connected: false }, 'SPOTIFY-CONNECTION-004: disconnect deletes the token row');
  const remaining = await admin.from('spotify_connections').select('user_id').eq('user_id', paidUser.data.user.id);
  assert.deepEqual(remaining.data, []);
  const retainedSong = await admin.from('songs').select('spotify_track_url').eq('user_id', paidUser.data.user.id).eq('id', songId).single();
  assert.equal(retainedSong.data.spotify_track_url, 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC', 'SPOTIFY-CONNECTION-004: disconnect retains saved song links');
} finally {
  globalThis.fetch = originalFetch;
  await Promise.all(created.map((id) => admin.auth.admin.deleteUser(id)));
}
