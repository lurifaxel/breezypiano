import assert from 'node:assert/strict';
import test from 'node:test';

import { createGuideLogEntry, createGuideRunId, sanitizeInteractionContext, serializeGuideLogs } from '../lib/guide-logger.ts';

void test('SONG-LOG-024: creates structured log entries', () => {
  const entry = createGuideLogEntry('guideStart', { songId: 'song-1', bpm: 100 }, {
    sessionId: 'session-1',
    timestamp: '2026-09-10T10:00:00.000Z',
  });
  assert.deepEqual(entry, {
    timestamp: '2026-09-10T10:00:00.000Z',
    sessionId: 'session-1',
    namespace: 'pianopal:guide',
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
