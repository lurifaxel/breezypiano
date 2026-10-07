import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAiContextPulse, readAiCapability, type AiCapabilityState } from '../lib/ai-capabilities.ts';
import { normalizeScoreDraft } from '../lib/score-graph.ts';

const state: AiCapabilityState = {
  activeView: 'songs',
  selectedSongId: 'song-1',
  selectedChord: 'Cmaj7',
  songs: [
    { id: 'song-1', title: 'Autumn Leaves', artist: 'Joseph Kosma', sections: [{ id: 'section-1', name: 'A', progression: 'Am7 D7' }], bpm: 90, songKey: 'F#m', transposeOffset: 2 },
    { id: 'song-2', title: 'Private song', artist: 'Someone', sections: [] },
  ],
  songGroups: [{ id: 'group-1', name: 'Jazz', songIds: ['song-1'] }],
  pinnedChords: ['Cmaj7'],
  guidedResults: [{ id: 'result-1', songId: 'song-1', targetChord: 'Am7', matched: true }],
  timingAnalysis: { count: 1, averageOffsetMs: 12, earlyCount: 0, lateCount: 1, onTimeCount: 0, assessment: 'late' },
  settings: { showNoteNames: true, aiVoiceEnabled: false, selectedMidiInputId: 'input-1', openAiKey: 'secret' },
  midiInputs: [{ id: 'input-1', name: 'Piano input' }],
  midiOutputs: [{ id: 'output-1', name: 'Piano output' }],
  midiStatus: 'connected',
  midiConnectedName: 'Piano output',
};

void test('AI-CONTEXT-004: pulse excludes full state and secrets', () => {
  assert.deepEqual(buildAiContextPulse(state), {
    activeView: 'songs',
    selectedSongId: 'song-1',
    selectedChord: 'Cmaj7',
    counts: { songs: 2, groups: 1, pinnedChords: 1, guidedResults: 1 },
    guidedPractice: undefined,
  });
});

void test('AI-CONTEXT-005/006: reads return only requested safe scope', () => {
  assert.deepEqual(readAiCapability(state, { query: 'songs' }), {
    songs: [
      { id: 'song-1', title: 'Autumn Leaves', artist: 'Joseph Kosma', sectionCount: 1, bpm: 90 },
      { id: 'song-2', title: 'Private song', artist: 'Someone', sectionCount: 0, bpm: undefined },
    ],
  });
  assert.deepEqual(readAiCapability(state, { query: 'song', songId: 'song-1' }), { song: { id: 'song-1', title: 'Autumn Leaves', artist: 'Joseph Kosma', sections: state.songs[0].sections, bpm: 90, songKey: 'F#m', transposeOffset: 2 } });
  assert.deepEqual(readAiCapability(state, { query: 'settings' }), { settings: { showNoteNames: true, aiVoiceEnabled: false, selectedMidiInputId: 'input-1' }, midiInputs: [{ id: 'input-1', name: 'Piano input' }], midiOutputs: [{ id: 'output-1', name: 'Piano output' }], midiStatus: 'connected', midiConnectedName: 'Piano output' });
  assert.equal(JSON.stringify(readAiCapability(state, { query: 'settings' })).includes('secret'), false);
  assert.equal(JSON.stringify(readAiCapability(state, { query: 'song', songId: 'song-1' })).includes('secret'), false);
});

void test('AI-CONTEXT-010: canonical songs expose the score graph to the coach', () => {
  const result = normalizeScoreDraft({ title: 'Canonical', sections: [{ id: 'verse', name: 'Verse', notes: [{ id: 'n1', pitch: 60, startTick: 0, durationTicks: 960 }] }] });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const canonicalState: AiCapabilityState = { ...state, songs: [{ id: 'song-1', title: 'Canonical', artist: 'Artist', sections: [], score: result.value }] };
  const response = readAiCapability(canonicalState, { query: 'song', songId: 'song-1' });
  assert.deepEqual((response.song as { score: unknown }).score, result.value);
  assert.equal((response.song as { sections: Array<{ id: string }> }).sections[0]?.id, 'verse');
});
