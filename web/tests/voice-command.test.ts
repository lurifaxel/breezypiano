import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-expect-error jsdom is a test runtime dependency without bundled declarations.
import { JSDOM } from 'jsdom';
import { performVoiceDialogAction, voiceDecisionMetric, voiceDialogContext } from '../lib/voice-command.ts';

void test('AI-TRANSCRIBE-012: voice decision telemetry reports nonnegative latency and decision type', () => {
  assert.deepEqual(voiceDecisionMetric(12.2, 55.8, 'action'), { decision: 'action', decisionLatencyMs: 44 });
  assert.deepEqual(voiceDecisionMetric(55, 12, 'reply'), { decision: 'reply', decisionLatencyMs: 0 });
});

void test('AI-TRANSCRIBE-011: voice dialog commands use only accessible active controls', () => {
  const { window } = new JSDOM('<dialog open aria-label="Confirm change"><p>Apply this change?</p><button>Confirm</button><button>Cancel</button></dialog>');
  const { document } = window;
  const dialog = document.querySelector('dialog')!;
  const confirm = dialog.querySelector('button')!;
  let clicked = false;
  confirm.addEventListener('click', () => { clicked = true; });
  assert.deepEqual(voiceDialogContext(document)?.controls.map(({ label }) => label), ['Confirm', 'Cancel']);
  assert.equal(performVoiceDialogAction(document, { type: 'interact_with_dialog', operation: 'activate', label: 'Confirm' }), true);
  assert.equal(clicked, true);
  assert.equal(performVoiceDialogAction(document, { type: 'interact_with_dialog', operation: 'activate', label: 'Delete all' }), false);
});

void test('AI-TRANSCRIBE-011: voice dialog commands fill only the requested labelled input', () => {
  const { window } = new JSDOM('<div role="dialog" aria-label="Song link"><label for="url">Spotify URL</label><input id="url" value="" /></div>');
  const { document } = window;
  const input = document.querySelector('input')!;
  let inputEvents = 0;
  input.addEventListener('input', () => { inputEvents += 1; });
  assert.equal(performVoiceDialogAction(document, { type: 'interact_with_dialog', operation: 'fill', label: 'Spotify URL', value: 'https://example.test' }), true);
  assert.equal(input.value, 'https://example.test');
  assert.equal(inputEvents, 1);
  assert.equal(performVoiceDialogAction(document, { type: 'interact_with_dialog', operation: 'fill', label: 'Other field', value: 'no' }), false);
});
