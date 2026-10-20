import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SCORE_TICKS_PER_QUARTER,
  normalizeScoreDraft,
  validateScoreGraph,
  type ScoreGraphDraft,
} from '../lib/score-graph.ts';
import { compileChordProjection, compileFallingNoteProjection, compileNotationProjection, compilePerformanceProjection } from '../lib/score-projections.ts';
import { musicXmlToScore, scoreToMusicXml } from '../lib/score-musicxml.ts';
import { applyScoreCommand } from '../lib/score-commands.ts';
import { prepareSongsForStorage, projectScoreToSongSections } from '../lib/score-song-storage.ts';

void test('SONG-SCORE-001/002/004: normalizes a partial score draft into a versioned graph', () => {
  const draft: ScoreGraphDraft = {
    title: 'Sketch',
    sections: [{
      id: 'verse',
      name: 'Verse',
      notes: [{ pitch: 60, startTick: 0, durationTicks: SCORE_TICKS_PER_QUARTER, hand: 'right' }],
    }],
  };
  const result = normalizeScoreDraft(draft);
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.value.schemaVersion, 1);
  assert.equal(result.value.ticksPerQuarter, SCORE_TICKS_PER_QUARTER);
  assert.equal(result.value.notes.length, 1);
  assert.equal(result.value.notes[0]?.pitch.midi, 60);
  assert.equal(result.value.notes[0]?.pitch.written.step, 'C');
  assert.equal(result.value.notes[0]?.staffId, 'staff-right-verse');
  assert.equal(result.value.notes[0]?.voiceId, 'voice-right-verse');
  assert.deepEqual(result.value.measures[0]?.timeSignature, { beats: 4, beatType: 4 });
  assert.deepEqual(result.value.measures[0]?.keySignature, { fifths: 0, mode: 'major' });
  assert.deepEqual(result.value.repeats, []);
  assert.equal(validateScoreGraph(result.value).length, 0);
});

void test('SONG-SCORE-002: preserves arbitrary rational note duration alongside renderer ticks', () => {
  const result = normalizeScoreDraft({ title: 'Tuplet', sections: [{ id: 'verse', name: 'Verse', notes: [{ id: 'n1', pitch: 60, startTick: 0, durationRational: { numerator: 1, denominator: 7 } }] }] });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.value.notes[0]?.durationTime, { numerator: 1, denominator: 7 });
  assert.equal(result.value.notes[0]?.durationTicks, 137);
});

void test('SONG-SCORE-006/007: applies immutable score commands and protects references', () => {
  const normalized = normalizeScoreDraft({ title: 'Commands', sections: [{ id: 'verse', name: 'Verse' }] });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  const added = applyScoreCommand(normalized.value, {
    type: 'add_note',
    note: { id: 'n1', sectionId: 'verse', pitch: { midi: 60 }, startTick: 0, durationTicks: 960, staffId: 'staff-right-verse', voiceId: 'voice-right-verse' },
  });
  assert.equal(added.ok, true);
  if (!added.ok) return;
  assert.equal(normalized.value.notes.length, 0);
  const linked = applyScoreCommand(added.value, { type: 'add_chord_annotation', annotation: { id: 'c1', label: 'C', noteIds: ['n1'], startTick: 0, durationTicks: 960, provenance: 'authored' } });
  assert.equal(linked.ok, true);
  if (!linked.ok) return;
  const removed = applyScoreCommand(linked.value, { type: 'remove_note', noteId: 'n1' });
  assert.equal(removed.ok, false);
});

void test('SONG-SCORE-006/010: compiles immutable score projections for every display mode', () => {
  const normalized = normalizeScoreDraft({ title: 'Projection', sections: [{ id: 'verse', name: 'Verse', notes: [
    { id: 'c', pitch: 60, startTick: 0, durationTicks: 960, hand: 'left' },
    { id: 'e', pitch: 64, startTick: 0, durationTicks: 960, hand: 'right' },
  ] }] });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  const score = normalized.value;
  assert.equal(compilePerformanceProjection(score)[0]?.startMs, 0);
  assert.equal(compileFallingNoteProjection(score)[1]?.pitchLabel, 'E4');
  assert.equal(compileNotationProjection(score).length, 1);
  assert.deepEqual(compileChordProjection(score)[0]?.noteIds, ['c', 'e']);
  assert.equal(score.notes[0]?.startTick, 0);
  const musicXml = scoreToMusicXml(score);
  assert.match(musicXml, /score-partwise version="4.0"/);
  assert.match(musicXml, /<sign>F<\/sign>/);
  assert.match(musicXml, /<step>C<\/step>/);
  const imported = musicXmlToScore(musicXml);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.equal(imported.value.notes.length, score.notes.length);
    assert.equal(imported.value.repeats.length, 0);
  }
});

void test('SONG-REPEAT-001/002/003: preserves written notes and expands measure repeats into occurrences', () => {
  const normalized = normalizeScoreDraft({
    title: 'Repeated pattern',
    sections: [{ id: 'verse', name: 'Verse', notes: [
      { id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 },
      { id: 'n2', pitch: 64, startTick: 960, durationTicks: 960 },
    ] }],
    repeats: [{ id: 'repeat-verse', startMeasureId: 'verse-measure-1', endMeasureId: 'verse-measure-1', times: 2 }],
  });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  assert.equal(normalized.value.notes.length, 2);
  assert.equal(normalized.value.repeats[0]?.times, 2);
  assert.deepEqual(projectScoreToSongSections(normalized.value)[0]?.repeatRegions, [{ id: 'repeat-verse', startMeasureIndex: 0, endMeasureIndex: 0, times: 2 }]);
  const performance = compilePerformanceProjection(normalized.value);
  assert.deepEqual(performance.map((note) => [note.pitch.midi, note.startTick, note.occurrenceId]), [
    [60, 0, 'n1:1'],
    [64, 960, 'n2:1'],
    [60, 3840, 'n1:2'],
    [64, 4800, 'n2:2'],
  ]);
  const musicXml = scoreToMusicXml(normalized.value);
  assert.match(musicXml, /direction="forward"/);
  assert.match(musicXml, /direction="backward"/);
  const imported = musicXmlToScore(musicXml);
  assert.equal(imported.ok, true);
  if (imported.ok) assert.equal(imported.value.repeats.length, 1);
  const applied = applyScoreCommand(normalized.value, { type: 'set_repeat_region', repeat: { id: 'repeat-verse', startMeasureId: 'verse-measure-1', endMeasureId: 'verse-measure-1', times: 2 } });
  assert.equal(applied.ok, true);
});

void test('SONG-SCORE-007: authored chord annotations remain the chord projection label', () => {
  const normalized = normalizeScoreDraft({
    title: 'Authored chord',
    sections: [{ id: 'verse', name: 'Verse', notes: [{ id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 }] }],
    chordAnnotations: [{ id: 'a1', label: 'Cadd9', noteIds: ['n1'], startTick: 0, durationTicks: 960, provenance: 'authored' }],
  });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  assert.equal(compileChordProjection(normalized.value)[0]?.label, 'Cadd9');
  assert.equal(compileChordProjection(normalized.value)[0]?.provenance, 'authored');
  assert.deepEqual(projectScoreToSongSections(normalized.value)[0]?.chordTimings[0], { startTick: 0, durationTicks: 960, noteIds: ['n1'] });
});

void test('SONG-SCORE-014: chord gaps are valid and overlaps are rejected', () => {
  const normalized = normalizeScoreDraft({ title: 'Gapped harmony', sections: [{ id: 'verse', name: 'Verse', notes: [
    { id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 },
    { id: 'n2', pitch: 62, startTick: 2880, durationTicks: 960 },
  ] }], chordAnnotations: [
    { id: 'c1', label: 'C', noteIds: ['n1'], startTick: 0, durationTicks: 960, provenance: 'authored' },
    { id: 'c2', label: 'D', noteIds: ['n2'], startTick: 2880, durationTicks: 960, provenance: 'authored' },
  ] });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  const overlapping = { ...normalized.value, chordAnnotations: normalized.value.chordAnnotations.map((item) => item.id === 'c2' ? { ...item, startTick: 480 } : item) };
  assert.ok(validateScoreGraph(overlapping).some((item) => item.message.includes('cannot overlap')));
});

void test('SONG-SHARD-003/004: linked chord tones follow spans and sequences retain relative timing', () => {
  const normalized = normalizeScoreDraft({ title: 'Harmony timing', sections: [{ id: 'verse', name: 'Verse', notes: [
    { id: 'c', pitch: 60, startTick: 0, durationTicks: 480 },
    { id: 'e', pitch: 64, startTick: 0, durationTicks: 480 },
    { id: 'g', pitch: 67, startTick: 0, durationTicks: 120 },
    { id: 'a', pitch: 69, startTick: 480, durationTicks: 240 },
    { id: 'b', pitch: 71, startTick: 720, durationTicks: 120 },
  ] }], chordAnnotations: [
    { id: 'chord', label: 'C', noteIds: ['c', 'e', 'g'], startTick: 960, durationTicks: 1920, provenance: 'authored' },
    { id: 'sequence', label: 'Sequence', noteIds: ['a', 'b'], startTick: 2880, durationTicks: 1920, provenance: 'authored' },
  ] });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  assert.deepEqual(compilePerformanceProjection(normalized.value).map(({ startTick, durationTicks }) => [startTick, durationTicks]), [[960, 1920], [960, 1920], [960, 1920], [2880, 240], [3120, 120]]);
});

void test('SONG-SCORE-009: canonical songs persist the score, not duplicate legacy sections', () => {
  const normalized = normalizeScoreDraft({ title: 'Stored', sections: [{ id: 'verse', name: 'Verse', notes: [{ id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 }] }] });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  const stored = prepareSongsForStorage([{ id: 'song-1', sections: [{ id: 'legacy' }], score: normalized.value }]);
  assert.equal('sections' in stored[0]!, false);
  assert.equal(projectScoreToSongSections(normalized.value)[0]?.noteEvents[0]?.pitch, 60);
  assert.deepEqual(projectScoreToSongSections(normalized.value)[0]?.chordGroups, { left: [], right: [] });
  assert.deepEqual(projectScoreToSongSections(normalized.value)[0]?.repeatRegions, []);
});

void test('SONG-SCORE-018: reload projection does not turn note hands into chord groups', () => {
  const normalized = normalizeScoreDraft({
    title: 'Separate chords',
    sections: [{ id: 'new-section', name: 'New section', notes: [
      { id: 'am-left', pitch: 57, startTick: 0, durationTicks: 3840, hand: 'left' },
      { id: 'am-right', pitch: 60, startTick: 0, durationTicks: 3840, hand: 'right' },
      { id: 'f-left', pitch: 53, startTick: 3840, durationTicks: 3840, hand: 'left' },
      { id: 'f-right', pitch: 60, startTick: 3840, durationTicks: 3840, hand: 'right' },
    ] }],
    chordAnnotations: [
      { id: 'am', label: 'Am', noteIds: ['am-left', 'am-right'], startTick: 0, durationTicks: 3840, provenance: 'authored' },
      { id: 'f', label: 'F', noteIds: ['f-left', 'f-right'], startTick: 3840, durationTicks: 3840, provenance: 'authored' },
    ],
  });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  assert.deepEqual(projectScoreToSongSections(normalized.value)[0]?.chordGroups, { left: [], right: [] }, 'SONG-SCORE-018: only explicit chord groups create merged shards');

  const grouped = normalizeScoreDraft({
    title: 'Grouped chords',
    sections: [{ id: 'grouped-section', name: 'Grouped section', chordGroups: { left: [0, 1], right: [] }, notes: [
      { id: 'g1', pitch: 55, startTick: 0, durationTicks: 3840, hand: 'left' },
      { id: 'g2', pitch: 59, startTick: 3840, durationTicks: 3840, hand: 'left' },
    ] }],
    chordAnnotations: [
      { id: 'g-chord-1', label: 'G', noteIds: ['g1'], startTick: 0, durationTicks: 3840, provenance: 'authored' },
      { id: 'g-chord-2', label: 'B', noteIds: ['g2'], startTick: 3840, durationTicks: 3840, provenance: 'authored' },
    ],
  });
  assert.equal(grouped.ok, true);
  if (grouped.ok) assert.deepEqual(projectScoreToSongSections(grouped.value)[0]?.chordGroups, { left: [0, 1], right: [] });
});

void test('SONG-SCORE-003/005: rejects duplicate IDs and unknown references', () => {
  const draft: ScoreGraphDraft = {
    title: 'Broken',
    sections: [{ id: 'verse', name: 'Verse', notes: [{ id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 }] }],
    notes: [{ id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 }],
    chordAnnotations: [{ id: 'chord-1', label: 'C', noteIds: ['missing-note'], startTick: 0, durationTicks: 960, provenance: 'authored' }],
  };
  const result = normalizeScoreDraft(draft);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.errors.some((error) => error.path.includes('notes')));
  assert.ok(result.errors.some((error) => error.path.includes('chordAnnotations')));
});

void test('SONG-SCORE-004/005: rejects invalid structural timing and cross references', () => {
  const normalized = normalizeScoreDraft({ title: 'Invalid', sections: [{ id: 'verse', name: 'Verse' }] });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  const invalid = {
    ...normalized.value,
    measures: [{ ...normalized.value.measures[0]!, sectionId: 'missing', durationTicks: 0 }],
    rests: [{ id: 'rest-1', sectionId: 'verse', startTick: 0, durationTicks: 0, staffId: 'missing', voiceId: 'missing' }],
    tempoMap: [{ startTick: 960, bpm: 100 }, { startTick: 0, bpm: 100 }],
  };
  const errors = validateScoreGraph(invalid);
  assert.ok(errors.some((error) => error.path === 'measures[0].sectionId'));
  assert.ok(errors.some((error) => error.path === 'rests[0].staffId'));
  assert.ok(errors.some((error) => error.path === 'tempoMap[1].startTick'));
});

void test('SONG-SCORE-003/005: validates notation metadata references and ranges', () => {
  const normalized = normalizeScoreDraft({ title: 'Notation metadata', sections: [{ id: 'verse', name: 'Verse', notes: [{ id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 }] }] });
  assert.equal(normalized.ok, true);
  if (!normalized.ok) return;
  const invalid = {
    ...normalized.value,
    measures: [{ ...normalized.value.measures[0]!, timeSignature: { beats: 0, beatType: 4 } }],
    notes: [{ ...normalized.value.notes[0]!, id: 'n1', dots: 4 }],
    repeats: [{ id: 'repeat-1', startMeasureId: 'missing', endMeasureId: normalized.value.measures[0]!.id, times: 1 }],
    dynamics: [{ id: 'dynamic-1', noteId: 'missing', value: 'f' as const }],
  };
  const errors = validateScoreGraph(invalid);
  assert.ok(errors.some((error) => error.path === 'measures[0].timeSignature'));
  assert.ok(errors.some((error) => error.path === 'notes[0].dots'));
  assert.ok(errors.some((error) => error.path === 'repeats[0].startMeasureId'));
  assert.ok(errors.some((error) => error.path === 'dynamics[0].noteId'));
});
