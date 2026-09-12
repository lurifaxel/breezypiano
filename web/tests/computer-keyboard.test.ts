import assert from 'node:assert/strict';
import test from 'node:test';

import { computerKeyboardNote } from '../lib/computer-keyboard.ts';

void test('CHORD-EXPLORER-PIANO-1: maps the computer keyboard chromatically from C4', () => {
  assert.equal(computerKeyboardNote('KeyA', true, false), 60);
  assert.equal(computerKeyboardNote('KeyW', true, false), 61);
  assert.equal(computerKeyboardNote('KeyK', true, false), 72);
  assert.equal(computerKeyboardNote('KeyA', false, false), null);
});

void test('CHORD-EXPLORER-PIANO-2: shift raises the mapped note by one semitone', () => {
  assert.equal(computerKeyboardNote('KeyA', true, true), 61);
  assert.equal(computerKeyboardNote('KeyW', true, true), 62);
});

void test('CHORD-EXPLORER-PIANO-4: unmapped keys return no note', () => {
  assert.equal(computerKeyboardNote('KeyQ', true, false), null);
});
