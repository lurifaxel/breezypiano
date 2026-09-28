import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { clearAccountPracticeActivityCache, readAllPracticeActivity } from '../lib/practice-activity-store.ts';

void test('ACTIVITY-010: authenticated activity reads from Supabase and stays in memory', async () => {
  const userId = 'activity-store-test-user';
  const event = { id: 'remote-event', occurredAt: 100, kind: 'view_changed' as const, view: 'songs' };
  const calls: unknown[][] = [];
  const query = {
    select(value: string) { calls.push(['select', value]); return this; },
    eq(column: string, value: string) { calls.push(['eq', column, value]); return this; },
    order(column: string, options: object) { calls.push(['order', column, options]); return this; },
    range(from: number, to: number) {
      calls.push(['range', from, to]);
      return Promise.resolve({ data: [{ event }], error: null });
    },
  };
  const client = { from: (table: string) => { calls.push(['from', table]); return query; } } as unknown as SupabaseClient;

  try {
    assert.deepEqual(await readAllPracticeActivity(userId, client), [event]);
    assert.deepEqual(await readAllPracticeActivity(userId), [event]);
    assert.equal(calls.filter(([name]) => name === 'from').length, 1);
    assert.equal(calls.some(([name, table]) => name === 'from' && table === 'practice_activity_events'), true);
  } finally {
    clearAccountPracticeActivityCache(userId);
  }
});
