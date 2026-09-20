import assert from 'node:assert/strict';
import test from 'node:test';
import { createSpotifyPlaybackClient } from '../lib/spotify-playback.ts';

const response = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json' },
});

const urlOf = (input: RequestInfo | URL) => typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
const bodyOf = (body: BodyInit | null | undefined) => typeof body === 'string' ? body : body == null ? '' : '[body]';

void test('SONG-SPOTIFY-008: starts the exact linked track on the selected device', async () => {
  let request: { url: string; method?: string; body?: string; authorization?: string } | undefined;
  const client = createSpotifyPlaybackClient('access-token', async (input, init) => {
    request = { url: urlOf(input), method: init?.method, body: bodyOf(init?.body), authorization: new Headers(init?.headers).get('authorization') ?? undefined };
    return response(null, 204);
  });

  await client.startTrack('spotify:track:track-1', 'device-1');

  assert.deepEqual(request, {
    url: 'https://api.spotify.com/v1/me/player/play?device_id=device-1',
    method: 'PUT',
    body: JSON.stringify({ uris: ['spotify:track:track-1'] }),
    authorization: 'Bearer access-token',
  });
});

void test('SONG-SPOTIFY-009: sends pause and five-second seek commands', async () => {
  const requests: string[] = [];
  const client = createSpotifyPlaybackClient('access-token', async (input, init) => {
    requests.push(`${init?.method ?? 'GET'} ${urlOf(input)} ${bodyOf(init?.body)}`);
    return response(null, 204);
  });

  await client.pause('device-1');
  await client.seek(5_000, 'device-1');

  assert.deepEqual(requests, [
    'PUT https://api.spotify.com/v1/me/player/pause?device_id=device-1 ',
    'PUT https://api.spotify.com/v1/me/player/seek?position_ms=5000&device_id=device-1 ',
  ]);
});

void test('SONG-SPOTIFY-010: reads devices and current playback state', async () => {
  const requests: string[] = [];
  const client = createSpotifyPlaybackClient('access-token', async (input, init) => {
    requests.push(`${init?.method ?? 'GET'} ${urlOf(input)}`);
    return response(urlOf(input).endsWith('/devices') ? { devices: [{ id: 'device-1', name: 'Piano Mac', type: 'Computer', is_active: true }] } : { is_playing: true });
  });

  assert.deepEqual(await client.getDevices(), [{ id: 'device-1', name: 'Piano Mac', type: 'Computer', is_active: true }]);
  assert.deepEqual(await client.getPlaybackState(), { is_playing: true });
  assert.deepEqual(requests, [
    'GET https://api.spotify.com/v1/me/player/devices',
    'GET https://api.spotify.com/v1/me/player',
  ]);
});

void test('SONG-SPOTIFY-011: maps playback API failures to actionable errors', async () => {
  const client = createSpotifyPlaybackClient('access-token', async () => response({ error: { status: 403, message: 'Premium required' } }, 403));
  await assert.rejects(() => client.pause('device-1'), { code: 'premium_required', status: 403 });
});
