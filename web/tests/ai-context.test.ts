import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAiContext, type AiAppContext } from '../lib/ai-context.ts';

void test('AI-CONTEXT-003: excludes unrelated songs and private settings', () => {
  const context: AiAppContext = {
    activeView: 'songs',
    selectedSongId: 'song-1',
    selectedSong: { id: 'song-1', title: 'Blue', artist: 'User', sections: [] },
    songs: [
      { id: 'song-1', title: 'Blue', artist: 'User', sections: [] },
      { id: 'song-2', title: 'Private draft', artist: 'User', sections: [] },
    ],
    guidedResults: [{ songId: 'song-1', targetChord: 'C', matched: true }],
    guidedPractice: { targetChord: 'C', progress: 1, total: 4 },
    privateSettings: { openAiKey: 'secret', midiDevice: 'piano' },
  };

  assert.deepEqual(buildAiContext(context), {
    activeView: 'songs',
    selectedSongId: 'song-1',
    selectedSong: context.selectedSong,
    guidedResults: context.guidedResults,
    guidedPractice: context.guidedPractice,
  });
});

void test('AI-GUIDE-003/004: exposes safe timing analysis to the coach', () => {
  const context: AiAppContext = {
    activeView: 'songs', selectedSongId: 'song-1', selectedSong: null, songs: [], guidedResults: [],
    timingAnalysis: { count: 4, averageOffsetMs: 18, earlyCount: 0, lateCount: 2, onTimeCount: 2, assessment: 'Mostly on time, with small timing drift.' },
    privateSettings: { openAiKey: 'secret' },
  };
  assert.deepEqual(buildAiContext(context).timingAnalysis, context.timingAnalysis);
});
