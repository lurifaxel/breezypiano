import assert from 'node:assert/strict';
import test from 'node:test';
// @ts-expect-error jsdom is a test runtime dependency without bundled declarations.
import { JSDOM } from 'jsdom';
import { dispatchAiCoachAction, performVoiceDialogAction, voiceActionForLocalTrace, voiceCommandSucceeded, voiceDecisionMetric, voiceDialogContext, voiceRoutingTrace } from '../lib/voice-command.ts';

void test('AI-CHAT-143: text chat dispatches chat and dialog controls locally while app actions use the app handler', () => {
  const calls: string[] = [];
  const dispatch = (action: { type: string }) => dispatchAiCoachAction(
    action as never,
    false,
    () => calls.push('coach'),
    () => calls.push('app'),
  );
  dispatch({ type: 'manage_chat' });
  dispatch({ type: 'interact_with_dialog' });
  dispatch({ type: 'navigate' });
  assert.deepEqual(calls, ['coach', 'coach', 'app']);
});

void test('AI-TRANSCRIBE-012: voice decision telemetry reports nonnegative latency and decision type', () => {
  assert.deepEqual(voiceDecisionMetric(12.2, 55.8, 'action'), { decision: 'action', decisionLatencyMs: 44 });
  assert.deepEqual(voiceDecisionMetric(55, 12, 'reply'), { decision: 'reply', decisionLatencyMs: 0 });
  assert.deepEqual(voiceDecisionMetric(10, 40, 'discarded_noise'), { decision: 'discarded_noise', decisionLatencyMs: 30 });
  assert.deepEqual(voiceDecisionMetric(10, 40, 'no_response'), { decision: 'no_response', decisionLatencyMs: 30 });
  assert.deepEqual(voiceDecisionMetric(10, 40, 'failed'), { decision: 'failed', decisionLatencyMs: 30 });
});

void test('AI-TRANSCRIBE-015: local voice traces correlate transcript, decision, and command outcome', () => {
  const action = { type: 'manage_chat', command: 'close' } as const;
  assert.deepEqual(voiceRoutingTrace({ requestId: 'request-1', transcript: 'close the chat', decisionLatencyMs: 42, decision: 'action', action }), {
    requestId: 'request-1', transcript: 'close the chat', decisionLatencyMs: 42, decision: 'action', action,
  });
  assert.equal(voiceCommandSucceeded({ ok: true, summary: 'Chat closed' }), true);
  assert.equal(voiceCommandSucceeded({ ok: false, error: 'No example found' }), false);
  assert.deepEqual(voiceActionForLocalTrace({ type: 'interact_with_dialog', operation: 'fill', label: 'API key', value: 'sk-secret' }), {
    type: 'interact_with_dialog', operation: 'fill', label: 'API key', value: '[redacted]',
  });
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

void test('AI-TRANSCRIBE-011: voice dialog commands select a requested native option and dispatch change events', () => {
  const { window } = new JSDOM('<dialog open aria-label="Choose tempo"><label for="tempo">Tempo</label><select id="tempo"><option value="90">Slow</option><option value="120">Fast</option></select></dialog>');
  const { document } = window;
  const select = document.querySelector('select')!;
  let changed = 0;
  select.addEventListener('change', () => { changed += 1; });
  assert.equal(performVoiceDialogAction(document, { type: 'interact_with_dialog', operation: 'select', label: 'Tempo', value: 'Fast' }), true);
  assert.equal(select.value, '120');
  assert.equal(changed, 1);
});

void test('AI-TRANSCRIBE-037: System One activates the selected ARIA option', () => {
  const { window } = new JSDOM('<div role="dialog" aria-label="Songs"><div role="option" aria-label="Moonlight Sonata"></div></div>');
  const { document } = window;
  const option = document.querySelector('[role="option"]') as HTMLElement;
  let activated = false;
  option.addEventListener('click', () => { activated = true; });
  assert.equal(performVoiceDialogAction(document, { type: 'interact_with_dialog', operation: 'activate', label: 'Moonlight Sonata' }), true);
  assert.equal(activated, true);
});
