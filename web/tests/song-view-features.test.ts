import assert from 'node:assert/strict';
import test from 'node:test';

import { enabledSongViewModes, readSongViewFeatures, resolveSongViewMode } from '../lib/song-view-features.ts';

void test('SONG-VIEW-015/034: notes views default to hidden behind explicit flags', () => {
  const features = readSongViewFeatures({});

  assert.deepEqual(features, { classicNotes: false, fallingNotes: false, sectionRepeatControls: false });
  assert.deepEqual(enabledSongViewModes(features), ['chords']);
});

void test('SONG-VIEW-015: only explicit one enables either notes view', () => {
  assert.deepEqual(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '1', NEXT_PUBLIC_ENABLE_FALLING_NOTES: '1' }), { classicNotes: true, fallingNotes: true, sectionRepeatControls: false });
});

void test('SONG-VIEW-015: an explicit zero disables either notes view', () => {
  assert.deepEqual(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '0', NEXT_PUBLIC_ENABLE_FALLING_NOTES: '0' }), { classicNotes: false, fallingNotes: false, sectionRepeatControls: false });
});

void test('SONG-LAYOUT-032: section repeat controls can be restored by feature flag', () => {
  assert.equal(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_SECTION_REPEAT_CONTROLS: '1' }).sectionRepeatControls, true);
});

void test('SONG-VIEW-013: each notes-view flag exposes only its mode', () => {
  assert.deepEqual(enabledSongViewModes(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '1', NEXT_PUBLIC_ENABLE_FALLING_NOTES: '0' })), ['chords', 'notes']);
  assert.deepEqual(enabledSongViewModes(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '0', NEXT_PUBLIC_ENABLE_FALLING_NOTES: '1' })), ['chords', 'falling-notes']);
  assert.deepEqual(enabledSongViewModes(readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '1', NEXT_PUBLIC_ENABLE_FALLING_NOTES: '1' })), ['chords', 'notes', 'falling-notes']);
});

void test('SONG-VIEW-014: unavailable persisted modes fall back to Chords', () => {
  const features = readSongViewFeatures({ NEXT_PUBLIC_ENABLE_CLASSIC_NOTES: '1', NEXT_PUBLIC_ENABLE_FALLING_NOTES: '0' });

  assert.equal(resolveSongViewMode('notes', features), 'notes');
  assert.equal(resolveSongViewMode('falling-notes', features), 'chords');
  assert.equal(resolveSongViewMode('falling-notes', readSongViewFeatures({ NEXT_PUBLIC_ENABLE_FALLING_NOTES: '0' })), 'chords');
});
