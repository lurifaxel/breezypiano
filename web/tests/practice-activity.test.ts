import test from 'node:test';
import assert from 'node:assert/strict';
import { buildActivitySummary, comparePracticeAttempts, performedNotes, queryPracticeActivity, type PracticeActivityEvent } from '../lib/practice-activity.ts';
import { ACTIVITY_SUMMARY_SETTING_KEY, includeActivitySummary, showActivitySummarySetting } from '../lib/practice-activity-settings.ts';
import { activityIntervalForTurn, advanceActivityCursor, type ChatConversation } from '../lib/ai-chat.ts';

const events: PracticeActivityEvent[] = [
  { id: 'view', occurredAt: 100, kind: 'view_selected', details: { view: 'songs' } },
  { id: 'selection', occurredAt: 105, kind: 'note_selection', source: 'screen', pitch: 60 },
  { id: 'song', occurredAt: 110, kind: 'song_selected', songId: 'song-1', songTitle: 'Blue Skies' },
  { id: 'on-1', occurredAt: 120, kind: 'note_on', noteId: 'note-1', pitch: 60, velocity: 84, source: 'midi', songId: 'song-1', attemptId: 'attempt-1' },
  { id: 'off-1', occurredAt: 320, kind: 'note_off', noteId: 'note-1', pitch: 60, velocity: 0, source: 'midi', songId: 'song-1', attemptId: 'attempt-1' },
  { id: 'attempt-1-end', occurredAt: 400, kind: 'attempt_ended', attemptId: 'attempt-1', songId: 'song-1' },
  { id: 'on-2', occurredAt: 600, kind: 'note_on', noteId: 'note-2', pitch: 62, velocity: 72, source: 'computer-keyboard', songId: 'song-1', attemptId: 'attempt-2' },
  { id: 'off-2', occurredAt: 740, kind: 'note_off', noteId: 'note-2', pitch: 62, velocity: 0, source: 'computer-keyboard', songId: 'song-1', attemptId: 'attempt-2' },
  { id: 'attempt-2-end', occurredAt: 800, kind: 'attempt_ended', attemptId: 'attempt-2', songId: 'song-1' },
];

void test('ACTIVITY-001: performed notes pair source-matched press and release events', () => {
  assert.deepEqual(performedNotes(events).map(({ pitch, source, velocity, startAt, endAt }) => ({ pitch, source, velocity, startAt, endAt })), [
    { pitch: 60, source: 'midi', velocity: 84, startAt: 120, endAt: 320 },
    { pitch: 62, source: 'computer-keyboard', velocity: 72, startAt: 600, endAt: 740 },
  ], 'ACTIVITY-001: note input must preserve source, pitch, velocity, and duration');
});

void test('AI-ACTIVITY-004: activity queries return a bounded chronological range', () => {
  assert.deepEqual(queryPracticeActivity(events, { from: 110, to: 401, songId: 'song-1', attemptId: 'attempt-1', limit: 10 }).map(({ id }) => id), [
    'on-1', 'off-1', 'attempt-1-end',
  ], 'AI-ACTIVITY-004: AI queries must be scoped by time, song, attempt, and limit');
  assert.deepEqual(queryPracticeActivity(events, { attemptId: 'attempt-1', limit: 2 }).map(({ id }) => id), [
    'off-1', 'attempt-1-end',
  ], 'AI-ACTIVITY-004: attempt filters still honor the requested event limit');
  assert.equal(queryPracticeActivity(events, { attemptId: 'attempt-1', limit: 2, allAttemptEvents: true }).length, 3,
    'AI-ACTIVITY-014: attempt comparisons can explicitly read all events');
});

void test('AI-ACTIVITY-002: a new chat gets all-time totals and recent activity, not the full timeline', () => {
  const summary = buildActivitySummary(events, { since: null, through: 800, recentWindowMs: 300 });
  assert.equal(summary.allTime?.performedNoteCount, 2, 'AI-ACTIVITY-002: first turns need an all-time performance summary');
  assert.equal(summary.allTime?.eventCount, events.length, 'AI-ACTIVITY-002: selections stay in the timeline without becoming performed notes');
  assert.equal(summary.recent.eventCount, 3, 'AI-ACTIVITY-002: recent summaries count events within the recent window');
  assert.equal(summary.recent.performedNoteCount, 1, 'AI-ACTIVITY-002: recent summaries compactly describe note activity');
  assert.deepEqual(summary.recent.songs.map(({ id, performedNoteCount }) => ({ id, performedNoteCount })), [{ id: 'song-1', performedNoteCount: 1 }], 'AI-ACTIVITY-002: recent summaries identify songs without sending the detailed timeline');
  assert.equal('events' in summary.recent, false, 'AI-ACTIVITY-002: detailed events stay queryable instead of being sent whole');
});

void test('AI-ACTIVITY-004: the coach can compare explicit attempts without inferring free-play boundaries', () => {
  assert.deepEqual(comparePracticeAttempts(events, 'attempt-1', 'attempt-2'), {
    first: { attemptId: 'attempt-1', performedNoteCount: 1, pitches: [60], notes: [{ pitch: 60, velocity: 84, startOffsetMs: 0, durationMs: 200 }], interOnsetIntervalsMs: [], averageVelocity: 84, averageDurationMs: 200 },
    second: { attemptId: 'attempt-2', performedNoteCount: 1, pitches: [62], notes: [{ pitch: 62, velocity: 72, startOffsetMs: 0, durationMs: 140 }], interOnsetIntervalsMs: [], averageVelocity: 72, averageDurationMs: 140 },
    addedPitches: [62],
    removedPitches: [60],
  }, 'AI-ACTIVITY-004: comparison uses recorded attempt IDs and note events');
});

void test('AI-ACTIVITY-008: empty activity is represented as no recorded activity', () => {
  const summary = buildActivitySummary([], { since: 100, through: 500 });
  assert.equal(summary.recent.noRecordedActivity, true, 'AI-ACTIVITY-008: silence must not be described as a confirmed break');
});

void test('SETTINGS-50: the activity toggle is local-development-only and defaults on there', () => {
  const storage = { getItem: (key: string) => key === ACTIVITY_SUMMARY_SETTING_KEY ? null : null };
  assert.equal(showActivitySummarySetting('development', 'localhost'), true, 'SETTINGS-50: localhost development exposes the toggle');
  assert.equal(showActivitySummarySetting('production', 'localhost'), false, 'SETTINGS-50: production hides the toggle');
  assert.equal(includeActivitySummary(storage, 'development'), true, 'SETTINGS-50: local development enables summaries by default');
  assert.equal(includeActivitySummary({ getItem: () => 'false' }, 'development'), false, 'SETTINGS-50: local toggle can disable summaries');
  assert.equal(includeActivitySummary({ getItem: () => 'false' }, 'production'), true, 'AI-ACTIVITY-005: production always includes summaries');
});

void test('AI-ACTIVITY-003: retries reuse the original activity interval and only successful replies advance it', () => {
  const chat: ChatConversation = { id: 'chat-1', name: 'Practice', messages: [], createdAt: 1, updatedAt: 1 };
  const firstTurn = activityIntervalForTurn(chat, undefined, 100);
  assert.deepEqual(firstTurn, { from: null, through: 100 }, 'AI-ACTIVITY-002: new chats start with all-time context');
  const retry = activityIntervalForTurn(chat, firstTurn, 200);
  assert.deepEqual(retry, firstTurn, 'AI-ACTIVITY-003: retries keep their original cutoff');
  assert.equal(advanceActivityCursor(chat, 100, false), chat, 'AI-ACTIVITY-003: failed turns do not advance the cursor');
  assert.deepEqual(advanceActivityCursor(chat, 100, true), { ...chat, activityCursor: 100 }, 'AI-ACTIVITY-003: successful turns advance only their chat');
});
