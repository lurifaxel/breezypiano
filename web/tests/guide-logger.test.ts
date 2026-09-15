import assert from 'node:assert/strict';
import test from 'node:test';

import { buildGuideVisualShardStates, createGuideLogEntry, createGuideRunContext, createGuideRunId, isGuideLoggerVerbose, sanitizeInteractionContext, serializeGuideLogs } from '../lib/guide-logger.ts';

void test('SONG-LOG-024: creates structured log entries', () => {
  const entry = createGuideLogEntry('guideStart', { songId: 'song-1', bpm: 100 }, {
    sessionId: 'session-1',
    timestamp: '2026-09-10T10:00:00.000Z',
  });
  assert.deepEqual(entry, {
    timestamp: '2026-09-10T10:00:00.000Z',
    sessionId: 'session-1',
    namespace: 'breezypiano:guide',
    level: 'info',
    event: 'guideStart',
    context: { songId: 'song-1', bpm: 100 },
  });
});

void test('SONG-LOG-023: serializes logs as JSON Lines', () => {
  const logs = [createGuideLogEntry('guideStop', { reason: 'complete' }, {
    sessionId: 'session-1',
    timestamp: '2026-09-10T10:00:01.000Z',
  })];
  assert.equal(serializeGuideLogs(logs), `${JSON.stringify(logs[0])}\n`);
});

void test('SONG-LOG-060/070: creates distinct guide runs and strips sensitive interaction values', () => {
  assert.notEqual(createGuideRunId(), createGuideRunId());
  assert.deepEqual(sanitizeInteractionContext({ key: 'a', value: 'secret', target: 'input' }), {
    key: 'a',
    target: 'input',
  });
});

void test('SONG-LOG-076: visual states distinguish repeated guide occurrences', () => {
  const shards = buildGuideVisualShardStates([
    { sectionId: 'verse', sectionIndex: 0, chordIndex: 0, sectionRepeat: 0, chordRepeat: 0, name: 'C' },
    { sectionId: 'verse', sectionIndex: 0, chordIndex: 0, sectionRepeat: 1, chordRepeat: 0, name: 'C' },
    { sectionId: 'verse', sectionIndex: 0, chordIndex: 1, sectionRepeat: 1, chordRepeat: 0, name: 'Em' },
  ], 2, 1, true);
  assert.deepEqual(shards.map((shard) => shard.state), ['idle', 'matched', 'current']);
  assert.equal(shards[1]?.sectionRepeat, 1);
  assert.equal(shards[2]?.chordIndex, 1);
});

void test('SONG-LOG-075: verbose diagnostics default to enabled', () => {
  assert.equal(isGuideLoggerVerbose(), true);
});

void test('SONG-LOG-078: guide run context identifies the displayed song and targets safely', () => {
  assert.deepEqual(createGuideRunContext({
    songId: 'song-1',
    title: 'Let It Be',
    artist: 'The Beatles',
    sections: [{ name: 'Intro', targets: [{ name: 'C', mode: 'chord' }, { name: 'G', mode: 'chord' }] }],
  }), {
    songId: 'song-1',
    songTitle: 'Let It Be',
    songArtist: 'The Beatles',
    sectionNames: ['Intro'],
    targets: [{ sectionIndex: 0, chordIndex: 0, name: 'C', mode: 'chord' }, { sectionIndex: 0, chordIndex: 1, name: 'G', mode: 'chord' }],
    targetFingerprint: 'Intro:C:chord|G:chord',
  });
});
