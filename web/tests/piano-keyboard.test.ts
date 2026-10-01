import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRecenterKeyboard } from '../lib/keyboard-navigation.ts';

void test('AI-CHAT-116: keyboard recentering waits for meaningful movement', () => {
  const viewport = { viewportLeft: 100, viewportWidth: 800, now: 500, lastRecenterAt: 300 };
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: false, activeLeft: 500, activeRight: 520 }), true);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeLeft: 400, activeRight: 600 }), false);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeLeft: 150, activeRight: 170 }), true);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeLeft: 150, activeRight: 170, lastRecenterAt: 450 }), false);
});

void test('SONG-VIEW-034: recenter only when active notes approach either visible edge', () => {
  const viewport = { viewportLeft: 100, viewportWidth: 800, now: 500, lastRecenterAt: 300 };
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeLeft: 400, activeRight: 600 }), false);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeLeft: 150, activeRight: 850 }), true);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeLeft: 150, activeRight: 850, lastRecenterAt: 450 }), false);
});
