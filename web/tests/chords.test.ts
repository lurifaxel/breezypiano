import assert from 'node:assert/strict';
import test from 'node:test';

import {
  analyzeChord,
  chordInversions,
  chordTheory,
  chordTheoryEntries,
  identifyChord,
  identifyChordCandidates,
  inversionName,
  noteNames,
  parseChord,
  parseTone,
  parseToneAsChord,
  chordVoicingMatches,
  projectChordNotesToVoicing,
  notesInExpectedChord,
} from '../lib/chords.ts';
import { getAppLogs, resetAppLogsForTests } from '../lib/app-logger.ts';
import {
  demoFrameCount,
  demoOptions,
  repeatDemoFrame,
} from '../lib/demo-replay.ts';
import { createChordPlaybackPlan, findPianoSampleLoopPoints, resolveAudioSustainMode, scheduleChordNoteEnvelope } from '../lib/chord-audio.ts';
import { insertChordRowBreak, removeChordRowBreak, reorderChordRowBreaks, replaceProgressionChord, songChordEditName, songChordSelectionAfterClick } from '../lib/song-edit.ts';

void test('parses major and minor chord names', () => {
  assert.deepEqual(parseChord('C')?.midiNotes, [60, 64, 67]);
  assert.deepEqual(parseChord('Am')?.notes, ['A', 'C', 'E']);
  assert.deepEqual(parseChord('C5')?.midiNotes, [60, 67]);
  assert.equal(parseChord('not a chord'), null);
});

void test('PIA-28-035: original sample playback is default and both sustain modes remain selectable', () => {
  assert.equal(resolveAudioSustainMode(undefined), 'sample');
  assert.equal(resolveAudioSustainMode('sample'), 'sample');
  assert.equal(resolveAudioSustainMode('oscillator'), 'oscillator');
  assert.equal(resolveAudioSustainMode('loop'), 'loop');
  assert.equal(resolveAudioSustainMode('invalid'), 'sample');
});

void test('SONG-ADD-001: parses scientific pitch notation for individual tones', () => {
  assert.deepEqual(parseTone('c2'), { name: 'c2', midi: 36 });
  assert.deepEqual(parseTone('C#4'), { name: 'c#4', midi: 61 });
  assert.equal(parseTone('c9'), null);
  assert.equal(parseTone('C'), null);
  assert.deepEqual(parseToneAsChord('c2')?.midiNotes, [36]);
});

void test('accepts only voicings whose pitch classes belong to the named chord', () => {
  assert.equal(chordVoicingMatches(parseChord('C')!, [64, 67, 72]), true);
  assert.equal(chordVoicingMatches(parseChord('C')!, [64, 67, 71]), false);
});

void test('replaces one song chord without losing repeats', () => {
  assert.equal(
    replaceProgressionChord('C ×4 Dm G', 1, 'F#5'),
    'C ×4 F#5 G',
  );
  assert.equal(replaceProgressionChord('C ×4 Dm G', 1, 'not-a-chord'), 'C ×4 ? G');
});

void test('clicking an already selected song chord keeps it selected', () => {
  const location = { songId: 'song', sectionId: 'section', chordIndex: 1 };
  assert.deepEqual(songChordSelectionAfterClick(location, location), location);
});

void test('unparseable note edits are named with a question mark', () => {
  assert.equal(songChordEditName(null), '?');
});

void test('SONG-CHORD-ROW-003: row breaks preserve every chord except the one moved across rows', () => {
  assert.deepEqual(insertChordRowBreak([1], 3), [1, 3]);
  assert.deepEqual(removeChordRowBreak([1, 3, 4], 1), [2, 3]);
  assert.deepEqual(reorderChordRowBreaks([1, 3], [1, 2, 0, 3], 0, 2), [0, 3]);
  assert.deepEqual(reorderChordRowBreaks([1, 3], [1, 0, 2, 3], 1, 0), [2, 3]);
  assert.deepEqual(reorderChordRowBreaks([2], [0, 1, 3, 2], 2, 3), [2], 'SONG-DND-018: moving the first chord within the lower row keeps its break');
  assert.deepEqual(reorderChordRowBreaks([1, 2], [0, 1, 3, 2], 3, 2), [1, 2], 'SONG-DND-018: moving another chord within the bottom row keeps every break');
});

void test('only highlights held notes that belong to the target chord', () => {
  assert.deepEqual(notesInExpectedChord([60, 64, 66], [60, 64], false), [60, 64]);
});

void test('parses extended and added-note chords', () => {
  assert.deepEqual(parseChord('fadd9'), {
    midiNotes: [65, 69, 72, 79],
    name: 'Fadd9',
    notes: ['F', 'A', 'C', 'G'],
  });
  assert.deepEqual(parseChord('Dm7')?.notes, ['D', 'F', 'A', 'C']);
  assert.deepEqual(parseChord('Bbmaj7')?.notes, ['Bb', 'D', 'F', 'A']);
  assert.equal(parseChord('FΔ7')?.name, 'Fmaj7');
  assert.equal(parseChord('G7')?.displayName, 'G dominant seventh');
  assert.equal(chordTheory(parseChord('G7')!).formula, '1–3–5–♭7');
});

void test('parses spaces, unicode accidentals, and slash chords', () => {
  assert.equal(parseChord('f add 9')?.name, 'Fadd9');
  assert.equal(parseChord('B♭add9')?.name, 'Bbadd9');
  assert.deepEqual(parseChord('C/E'), {
    midiNotes: [52, 60, 67],
    name: 'C/E',
    notes: ['E', 'C', 'G'],
  });
});

void test('identifies detected triads across inversions', () => {
  assert.equal(identifyChord([64, 67, 72])?.name, 'C');
  assert.equal(identifyChord([57, 60, 64])?.name, 'Am');
  assert.equal(identifyChord([60, 61, 67]), null);
});

void test('identifies root-and-fifth power chords', () => {
  assert.equal(identifyChord([60, 67])?.name, 'C5');
  assert.equal(identifyChord([72, 79])?.name, 'C5');
  assert.equal(identifyChord([67, 72])?.name, 'C5');
  assert.deepEqual(parseChord('C5/G')?.midiNotes, [55, 60]);
  assert.equal(identifyChord([60, 64]), null);
  assert.equal(chordTheory(parseChord('C5')!).formula, '1–5');
  assert.match(chordTheory(parseChord('C5')!).character, /neither major nor minor/);
});

void test('projects guide highlights onto the octave being played', () => {
  assert.deepEqual(
    projectChordNotesToVoicing(parseChord('A#5')!.midiNotes, [46, 53]),
    [46, 53],
  );
});

void test('describes incomplete triads as likely chords', () => {
  const analysis = analyzeChord([64, 72, 76]);
  assert.equal(analysis?.chord.name, 'C');
  assert.equal(analysis?.confidence, 'likely');
  assert.equal(analysis?.inversion, 1);
  assert.deepEqual(analysis?.omittedNotes, ['G']);
  assert.equal(analyzeChord([60, 64])?.chord.name, 'C');
  assert.equal(analyzeChord([60, 64])?.confidence, 'likely');
});

void test('reports the inversion from the lowest pressed note', () => {
  const analysis = analyzeChord([67, 72, 76]);
  assert.equal(analysis?.chord.name, 'C');
  assert.equal(analysis?.inversion, 2);
  assert.deepEqual(analysis?.omittedNotes, []);
});

void test('identifies added-note chords', () => {
  assert.equal(identifyChord([69, 72, 77, 79])?.name, 'Fadd9');
});

void test('supports richer chord qualities and every chord-tone inversion', () => {
  assert.deepEqual(parseChord('C13')?.notes, ['C', 'E', 'G', 'Bb', 'D', 'A']);
  assert.deepEqual(parseChord('Cdim7')?.notes, ['C', 'Eb', 'Gb', 'Bbb']);
  assert.equal(parseChord('Cdim7')?.displayName, 'C diminished seventh');
  const inversions = chordInversions(parseChord('C7')!);
  assert.equal(inversions.length, 4);
  assert.deepEqual(inversions[1].midiNotes, [64, 67, 70, 72]);
  assert.equal(inversions[1].name, 'C7/E');
  assert.deepEqual(chordInversions(parseChord('C')!).map((chord) => chord.name), [
    'C',
    'C/E',
    'C/G',
  ]);
  assert.equal(inversionName(3), '3rd inversion');
  assert.deepEqual(
    identifyChordCandidates([60, 64, 67]).slice(0, 2).map((chord) => chord.name),
    ['C', 'Em+'],
  );
});

void test('explains chord structure and updates inversion guidance', () => {
  const rootPosition = parseChord('C')!;
  const firstInversion = chordInversions(rootPosition)[1];
  assert.equal(chordTheory(rootPosition).formula, '1–3–5');
  assert.match(chordTheory(rootPosition).history, /Major triads/);
  assert.match(chordTheory(rootPosition).commonUse, /tonic/);
  assert.match(chordTheory(rootPosition).voicing, /root position/);
  assert.match(chordTheory(firstInversion).voicing, /E is in the bass/);
  assert.match(chordTheory(firstInversion).voicing, /1st inversion/);
});

void test('CHORD-EXPLORER-THEORY-1: exposes every theory explanation in chord details', () => {
  assert.deepEqual(
    chordTheoryEntries(chordTheory(parseChord('C')!)),
    [
      ['Structure', '1–3–5'],
      ['Character', 'Bright and stable. Major chords often feel resolved or at rest.'],
      ['Voicing', 'C is in the bass, so this is root position.'],
      ['History', 'Major triads are foundational in Western tonal music, from classical harmony to modern songwriting.'],
      ['Common use', 'Often serves as a tonic or other stable point, and commonly moves to a related minor or dominant chord.'],
    ],
  );
});

void test('CHORD-EXPLORER-THEORY-2: covers extended qualities and logs missing theory coverage', () => {
  resetAppLogsForTests();
  assert.equal(chordTheory(parseChord('Caug7')!).formula, '1–3–♯5–♭7');
  assert.match(chordTheory(parseChord('Caug7')!).character, /augmented fifth/);

  assert.equal(chordTheory(chordInversions(parseChord('C7b9')!)[0]!).formula, '1–3–5–♭7–♭9');
  chordTheory(parseChord('C7b9')!);
  assert.equal(chordTheory(parseChord('C7b9')!).formula, '1–3–5–♭7–♭9');
  assert.equal(getAppLogs().at(-1)?.event, 'chord.theory.missing');
  assert.equal(getAppLogs().at(-1)?.context.quality, '7b9');
});

void test('explains alternate bass slash chords accurately', () => {
  const slashChord = parseChord('A/B')!;
  const theory = chordTheory(slashChord);
  assert.equal(theory.formula, 'A–C#–E over B');
  assert.match(theory.character, /alternate B bass/);
  assert.match(theory.voicing, /B is in the bass/);
  assert.match(theory.voicing, /alternate-bass slash chord/);
  assert.match(theory.history, /lead-sheet practice/);
  assert.match(theory.history, /jazz/);
});

void test('collapses octave duplicates into note names', () => {
  assert.deepEqual(noteNames([48, 60, 64, 67, 72]), ['C', 'E', 'G']);
});

void test('builds an exact deterministic replay batch', () => {
  const frames = repeatDemoFrame('jpeg-frame');
  assert.equal(frames.length, demoFrameCount);
  assert.deepEqual(new Set(frames), new Set(['jpeg-frame']));
});

void test('reads replay and chord options from the URL', () => {
  assert.deepEqual(demoOptions('?demo=1&chord=Bbsus2'), {
    chord: 'Bbsus2',
    enabled: true,
  });
});

void test('gives each MIDI chord preview a subtly varied three-to-four-second plan', () => {
  const randomValues = [0, 0, 0.25, 0.75, 0.5, 0.5, 0.75, 0.5, 1, 1, 0, 0.25];
  let randomIndex = 0;
  const plan = createChordPlaybackPlan([60, 64, 67], () => randomValues[randomIndex++ % randomValues.length]);

  assert.equal(plan.length, 3);
  assert.deepEqual(plan.map((note) => note.midi), [60, 64, 67]);
  assert.ok(plan.every((note) => note.duration >= 3 && note.duration <= 4));
  assert.notEqual(plan[0]?.duration, plan[1]?.duration);
  assert.notEqual(plan[0]?.detune, plan[1]?.detune);
  assert.ok(plan.every((note) => note.startOffset >= 0 && note.startOffset < 0.02));
  assert.ok(plan.every((note) => note.levelScale >= 0.96 && note.levelScale <= 1.04));
  assert.notDeepEqual(plan, createChordPlaybackPlan([60, 64, 67], () => 1));
});

void test('PIA-28-026: section chord audio honors the authored note duration', () => {
  const plan = createChordPlaybackPlan([60, 64, 67], () => 0.5, 6.25);
  assert.deepEqual(plan.map((note) => note.duration), [6.25, 6.25, 6.25]);
});

void test('PIA-28-026: chord envelope holds audible gain through note-off and releases', () => {
  const events: Array<[string, number, number]> = [];
  const gain = {
    setValueAtTime: (value: number, time: number) => events.push(['set', value, time]),
    exponentialRampToValueAtTime: (value: number, time: number) => events.push(['ramp', value, time]),
  };
  scheduleChordNoteEnvelope(gain as unknown as GainNode['gain'], 2, 4, 0.5, 0.2);
  assert.deepEqual(events, [
    ['set', 0.0001, 2],
    ['ramp', 0.5, 2.02],
    ['set', 0.5, 6],
    ['ramp', 0.0001, 6.2],
  ], 'PIA-28-026: envelope stays at its audible level until note-off');
});

void test('PIA-28-033: detects a seamless sustain loop in periodic piano audio', () => {
  const sampleRate = 44100;
  const data = Float32Array.from({ length: sampleRate * 3 }, (_, index) =>
    Math.sin(index * 2 * Math.PI * 220 / sampleRate) * (0.8 + index / sampleRate * 0.02));
  const buffer = {
    sampleRate,
    duration: 3,
    numberOfChannels: 1,
    getChannelData: () => data,
  } as unknown as AudioBuffer;
  const loop = findPianoSampleLoopPoints(buffer);
  assert.ok(loop, 'PIA-28-033: a stable repeated waveform has loop points');
  assert.ok(loop.end > loop.start, 'PIA-28-033: loop end follows loop start');
  assert.ok(loop.correlation >= 0.8, 'PIA-28-033: loop boundary waveforms align');
});
