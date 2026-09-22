import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRecenterKeyboard } from '../lib/keyboard-navigation.ts';

void test('AI-CHAT-116: keyboard recentering waits for meaningful movement', () => {
  const viewport = { viewportLeft: 100, viewportWidth: 800, now: 500, lastRecenterAt: 300 };
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: false, activeCenter: 500 }), true);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeCenter: 500 }), false);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeCenter: 150 }), true);
  assert.equal(shouldRecenterKeyboard({ ...viewport, hasCentered: true, activeCenter: 150, lastRecenterAt: 450 }), false);
});
