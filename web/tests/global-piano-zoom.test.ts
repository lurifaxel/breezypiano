import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { pianoFitZoom, clampPianoZoom, pianoZoomScrollLeft, pianoZoomAfterResize } from '../lib/global-piano-zoom.ts';

void test('GLOBAL-KEYBOARD-019: fit zoom follows viewport width and clamps to the available range', () => {
  assert.equal(pianoFitZoom(520, 20), 0.5);
  assert.equal(clampPianoZoom(0.1, 520, 20), 0.5);
  assert.equal(clampPianoZoom(3, 520, 20), 2);
  assert.equal(clampPianoZoom(0.5, 780, 20), 0.75);
});

void test('GLOBAL-KEYBOARD-018: zoom preserves the pitch under the gesture', () => {
  assert.equal(pianoZoomScrollLeft(100, 200, 1, 1.5), 250);
});

void test('GLOBAL-KEYBOARD-019: resizing preserves fit mode or clamps zoom when needed', () => {
  assert.equal(pianoZoomAfterResize(0.5, 0.5, 0.3), 0.3);
  assert.equal(pianoZoomAfterResize(0.8, 0.5, 0.3), 0.8);
  assert.equal(pianoZoomAfterResize(0.8, 0.5, 0.9), 0.9);
});
