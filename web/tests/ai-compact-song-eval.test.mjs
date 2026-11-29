import assert from 'node:assert/strict';
import { test } from 'node:test';
import { evaluateCompactSong } from '../scripts/ai-compact-song-eval.mjs';

const compactSong = () => ({
  title: 'Sand',
  artist: 'Molly Sandén',
  groupId: 'swedish-songs',
  sections: [
    { name: 'Vers', progression: 'Am F C G' },
    { name: 'Refräng', progression: 'Am F C G' },
  ],
});

void test('AI-EVAL-010/011: accepts compact named sections with identical progressions', () => {
  assert.deepEqual(evaluateCompactSong(compactSong(), 'swedish-songs'), []);
});

void test('AI-EVAL-010: checks identity, group placement, and both song sections', () => {
  const song = { title: 'Other', artist: 'Someone', groupId: 'wrong', sections: [{ name: 'Vers', progression: 'C G' }] };
  const failures = evaluateCompactSong(song, 'swedish-songs');
  for (const value of ['title', 'artist', 'group', 'chorus']) assert.ok(failures.some((failure) => failure.includes(value)), value);
});

void test('AI-EVAL-011: rejects repeated sections, loops, and playback repeats', () => {
  const song = compactSong();
  song.sections[0].progression = 'Am F C G | Am F C G';
  song.sections[0].repeats = 2;
  song.sections[1].repeatRegions = [{ times: 2 }];
  song.sections.push({ name: 'Vers 2', progression: 'Am F C G' });
  const failures = evaluateCompactSong(song, 'swedish-songs');
  for (const value of ['sequence', 'section', 'playback']) assert.ok(failures.some((failure) => failure.includes(value)), value);
});

void test('AI-EVAL-011: retains repeated single chords and rejects empty sections', () => {
  const song = compactSong();
  song.sections[0].progression = 'C C G G';
  assert.deepEqual(evaluateCompactSong(song, 'swedish-songs'), []);
  song.sections[1].progression = '';
  assert.ok(evaluateCompactSong(song, 'swedish-songs').some((failure) => failure.includes('empty')));
});

void test('AI-EVAL-011: distinguishes major and minor chord-quality aliases', () => {
  const song = compactSong();
  song.sections[0].progression = 'CM7 G Cm7 G';
  song.sections.push({ name: 'Vers 2', progression: 'CM7 G' }, { name: 'Vers 3', progression: 'Cm7 G' });
  assert.deepEqual(evaluateCompactSong(song, 'swedish-songs'), []);
});

void test('AI-EVAL-011: rejects an arrangement as extensive as the original failure', () => {
  const song = compactSong();
  song.sections[0].progression = Array(125).fill('C').join(' ');
  assert.ok(evaluateCompactSong(song, 'swedish-songs').some((failure) => failure.includes('too many')));
});

void test('AI-EVAL-011: recognizes repeated verse sections across language and numbering', () => {
  const song = compactSong();
  song.sections.push({ name: 'Verse 2', progression: 'Am F C G' });
  assert.ok(evaluateCompactSong(song, 'swedish-songs').some((failure) => failure.includes('duplicates')));
});
