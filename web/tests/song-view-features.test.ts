import assert from 'node:assert/strict';
import test from 'node:test';

import { enabledSongViewModes, readSongViewFeatures, resolveSongViewMode } from '../lib/song-view-features.ts';

void test('SONG-VIEW-013: notes-view flags default to disabled', () => {
  const features = readSongViewFeatures({});

  assert.deepEqual(features, { classicNotes: false, fallingNotes: false });
  assert.deepEqual(enabledSongViewModes(features), ['chords']);
});

void test('SONG-VIEW-013: each notes-view flag exposes only its mode', () => {
  assert.deepEqual(enabledSongViewModes(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '1' })), ['chords', 'notes']);
  assert.deepEqual(enabledSongViewModes(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_FALLING_NOTES: '1' })), ['chords', 'falling-notes']);
  assert.deepEqual(enabledSongViewModes(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '1', NEXT_PUBLIC_ENABLE_FALLING_NOTES: '1' })), ['chords', 'notes', 'falling-notes']);
});

void test('SONG-VIEW-014: unavailable persisted modes fall back to Chords', () => {
  const features = readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '1' });

  assert.equal(resolveSongViewMode('notes', features), 'notes');
  assert.equal(resolveSongViewMode('falling-notes', features), 'chords');
  assert.equal(resolveSongViewMode('falling-notes', readSongViewFeatures({})), 'chords');
});
