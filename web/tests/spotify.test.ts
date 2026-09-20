import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeSpotifyTrackUrl, spotifyTrackUri } from '../lib/spotify.ts';
import { describeAiAction, validateAiAction } from '../lib/ai-actions.ts';

void test('SONG-SPOTIFY-004: normalizes Spotify track URLs and URIs', () => {
  assert.equal(normalizeSpotifyTrackUrl('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=test'), 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC');
  assert.equal(normalizeSpotifyTrackUrl('spotify:track:4uLU6hMCjMI75M1A2tKUQC'), 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC');
  assert.equal(normalizeSpotifyTrackUrl('https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC'), null);
  assert.equal(normalizeSpotifyTrackUrl('not a Spotify link'), null);
  assert.equal(spotifyTrackUri('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'), 'spotify:track:4uLU6hMCjMI75M1A2tKUQC');
  assert.equal(spotifyTrackUri('not a Spotify link'), null);
});

void test('AI-SPOTIFY-001/002: validates and describes Spotify song actions', () => {
  const create = { type: 'create_song', title: 'Song', artist: 'Artist', spotifyTrackUrl: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC' } as const;
  const set = { type: 'set_song_spotify', songId: 'song-1', spotifyTrackUrl: 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC' } as const;
  assert.deepEqual(validateAiAction(create), create);
  assert.deepEqual(validateAiAction(set), set);
  assert.match(describeAiAction(set), /Spotify/);
});
