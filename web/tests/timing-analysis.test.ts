import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeTiming, type TimingEvent } from '../lib/timing-analysis.ts';

void test('AI-GUIDE-003/004: evaluates live timing against a beat grid', () => {
  const events: TimingEvent[] = [
    { time: 520, source: 'midi' },
    { time: 1010, source: 'midi' },
    { time: 1480, source: 'microphone' },
  ];

  assert.deepEqual(analyzeTiming(events, { bpm: 120, startedAt: 0 }), {
    count: 3,
    averageOffsetMs: 3,
    earlyCount: 1,
    lateCount: 1,
    onTimeCount: 1,
    assessment: 'Mostly on time, with small timing drift.',
  });
});
