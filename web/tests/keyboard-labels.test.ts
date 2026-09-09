import assert from 'node:assert/strict';
import test from 'node:test';

import { visibleKeyboardNoteLabel } from '../lib/keyboard-labels.ts';

void test('CHORD-EXPLORER-KEYBOARD-1: labels octave only on C keys', () => {
  assert.equal(visibleKeyboardNoteLabel(60), 'C4');
  assert.equal(visibleKeyboardNoteLabel(61), 'C#');
  assert.equal(visibleKeyboardNoteLabel(62), 'D');
  assert.equal(visibleKeyboardNoteLabel(71), 'B');
  assert.equal(visibleKeyboardNoteLabel(72), 'C5');
});
