import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildSongChordOverview,
  parseSongKey,
  songChordOverviewKeyboardRange,
  songKeyForEdit,
  songKeyFromSignature,
  transposeSongKey,
} from '../lib/song-chord-overview.ts';

void test('PIA-30-OVERVIEW-005/008: song key derives from the measure signature and follows transposition', () => {
  assert.equal(songKeyFromSignature(2, 'major'), 'D');
  assert.equal(songKeyFromSignature(2, 'minor'), 'Bm');
  assert.equal(songKeyFromSignature(-7, 'major'), 'Cb');
  assert.equal(transposeSongKey('C', 2), 'D');
  assert.equal(transposeSongKey('Am', 2), 'Bm');
  assert.equal(songKeyForEdit('E', 2), 'D');
  assert.equal(transposeSongKey(songKeyForEdit('E', 2)!, 2), 'E');
  assert.equal(songKeyForEdit('Bb', 2), 'Ab');
  assert.equal(transposeSongKey(songKeyForEdit('Bb', 2)!, 2), 'Bb');
});

void test('PIA-30-OVERVIEW-006: song key input accepts major and minor forms only', () => {
  assert.equal(parseSongKey('D')?.label, 'D');
  assert.equal(parseSongKey('B minor')?.label, 'Bm');
  assert.equal(parseSongKey('C# minor')?.label, 'C#m');
  assert.equal(parseSongKey('H'), null);
  assert.equal(parseSongKey('D dorian'), null);
});

void test('PIA-30-OVERVIEW-002/003/009: overview preserves chord identities and places aligned root-position notes', () => {
  const overview = buildSongChordOverview(['C', 'Dm', 'C/E', 'C', 'E7', 'A/B'], 'C');
  assert.deepEqual(overview.chords.map((chord) => chord.name), ['C', 'Dm', 'C/E', 'E7', 'A/B']);
  assert.deepEqual(overview.chords[0]?.midiNotes, overview.chords[2]?.midiNotes);
  assert.equal(overview.chords[0]?.romanNumeral, 'I');
  assert.equal(overview.chords[1]?.romanNumeral, 'ii');
  assert.equal(overview.chords[2]?.romanNumeral, 'I⁶');
  assert.equal(overview.chords[4]?.romanNumeral, 'VI/VII');
  assert.ok(overview.chords[0]!.midiNotes.every((note) => note >= 48 && note <= 72));
  assert.ok(overview.startMidi <= overview.tonicMidi - 2);
  assert.ok(overview.endMidi >= overview.tonicMidi + 2);
  assert.ok(overview.chords.every((chord) => chord.midiNotes.every((note) => note >= overview.startMidi && note <= overview.endMidi)));
});

void test('PIA-30-OVERVIEW-003: saved chord voicings are used by the overview keyboard', () => {
  const overview = buildSongChordOverview(['D', 'F#m', 'Bm', 'G'], 'C', new Map([
    ['F#m', [61, 66, 69]],
  ]));
  assert.deepEqual(overview.chords[1]?.midiNotes, [61, 66, 69]);
});

void test('SONG-CHORD-OVERVIEW-022: overview keyboard bounds keep edge black keys fully visible', () => {
  const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
  for (const chord of buildSongChordOverview(['C', 'G', 'Am', 'F#dim7'], 'C').chords) {
    const { startMidi, endMidi } = songChordOverviewKeyboardRange(60, chord.midiNotes);
    assert.equal(isBlack(startMidi), false);
    assert.equal(isBlack(endMidi), false);
    assert.ok(endMidi - startMidi >= 12);
  }
});

void test('SONG-CHORD-OVERVIEW-024: overview adds one white key of context before its calculated range', () => {
  const { startMidi, endMidi } = songChordOverviewKeyboardRange(60, [60, 64, 67]);
  assert.equal(startMidi, 53);
  assert.equal(endMidi, 71);
});

void test('PIA-30-OVERVIEW-009: chromatic chord roots use accidental Roman numerals', () => {
  const overview = buildSongChordOverview(['Db', 'C#'], 'C');
  assert.equal(overview.chords[0]?.romanNumeral, '♭II');
  assert.equal(overview.chords[1]?.romanNumeral, '♯I');
});

void test('PIA-30-OVERVIEW-009: chromatic roots, bass notes, chord qualities, and inversions retain theory', () => {
  const overview = buildSongChordOverview(['C'], 'Cb');
  assert.equal(overview.chords[0]?.romanNumeral, '♯I');
  assert.equal(buildSongChordOverview(['C/F#'], 'C').chords[0]?.romanNumeral, 'I/♯IV');
  assert.equal(buildSongChordOverview(['Bdim7'], 'C').chords[0]?.romanNumeral, 'vii°7');
  assert.equal(buildSongChordOverview(['Cm7b5'], 'C').chords[0]?.romanNumeral, 'iø7');
  assert.equal(buildSongChordOverview(['Caug'], 'C').chords[0]?.romanNumeral, 'I+');
  assert.equal(buildSongChordOverview(['Caug7'], 'C').chords[0]?.romanNumeral, 'I+7');
  assert.equal(buildSongChordOverview(['C7/E'], 'F').chords[0]?.romanNumeral, 'V⁶⁵');
});

void test('PIA-30-OVERVIEW-014: one normalized chord analysis retains spelling, quality, bass, inversion, pitches, and theory', () => {
  const overview = buildSongChordOverview(['Dbmaj7/F', 'C7/E', 'C/F#'], 'F');
  assert.deepEqual(overview.chords.map(({ name, root, quality, bass, inversion }) => ({ name, root, quality, bass, inversion })), [
    { name: 'Dbmaj7/F', root: 'Db', quality: 'maj7', bass: 'F', inversion: 1 },
    { name: 'C7/E', root: 'C', quality: '7', bass: 'E', inversion: 1 },
    { name: 'C/F#', root: 'C', quality: '', bass: 'F#', inversion: undefined },
  ]);
  assert.deepEqual(overview.chords.map(({ romanNumeral }) => romanNumeral), ['♭VImaj⁶⁵', 'V⁶⁵', 'V/♯I']);
});
