import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSystemOneRequest, resolveSystemOneDecision } from '../lib/ai-system-one.ts';

void test('AI-TRANSCRIBE-013: System One receives only the utterance and state needed for voice routing', () => {
  const built = buildSystemOneRequest('open settings', {
    activeView: 'songs',
    privateSettings: { apiKey: 'private' },
    activeDialog: { label: 'Save changes', text: 'private dialog text', controls: [{ role: 'button', label: 'Save' }] },
  });
  assert.deepEqual(built.body.state, {
    utterance: 'open settings',
    app: { activeView: 'songs', activeDialog: { controls: [{ role: 'button', label: 'Save' }] }, voiceExamples: [] },
  });
  assert.ok(built.actions.some(({ id }) => id === 'navigate_settings'));
  assert.doesNotMatch(JSON.stringify(built.body), /private|apiKey|dialog text/);
});

void test('AI-CHAT-141: System One can choose a named exercise from the current chat', () => {
  const built = buildSystemOneRequest('go to the finger warmup', {
    activeView: 'songs',
    voiceExamples: [{ index: 2, label: 'Finger warmup' }],
  });
  assert.deepEqual(built.body.state.app.voiceExamples, [{ index: 2, label: 'Finger warmup' }]);
  assert.ok(built.actions.some(({ id, action }) => id === 'chat_example_2'
    && action.type === 'manage_chat' && action.command === 'example' && action.exampleIndex === 2));
  const decision = resolveSystemOneDecision({ answers: {
    command_intent: { type: 'noul', noul: 0.98 },
    command: { type: 'choice', choice: 'chat_example_2', confidence: 0.94 },
  } }, built.actions);
  assert.deepEqual(decision, { kind: 'action', action: { type: 'manage_chat', command: 'example', exampleIndex: 2 }, commandConfidence: 0.98, actionConfidence: 0.94 });
});

void test('AI-CHAT-154: System One exposes chat position and page-scroll commands', () => {
  const built = buildSystemOneRequest('scroll up in the chat', { activeView: 'songs' });
  for (const id of ['chat_top', 'chat_up', 'chat_down', 'chat_bottom']) {
    assert.ok(built.actions.some((action) => action.id === id), `${id} is available`);
  }
});

void test('AI-TRANSCRIBE-013: System One only dispatches confident, supported commands', () => {
  const built = buildSystemOneRequest('open settings', { activeView: 'songs' });
  const confident = resolveSystemOneDecision({ answers: {
    command_intent: { type: 'noul', noul: 0.97 },
    command: { type: 'choice', choice: 'navigate_settings', confidence: 0.91 },
  } }, built.actions);
  assert.deepEqual(confident, { kind: 'action', action: { type: 'navigate', view: 'settings' }, commandConfidence: 0.97, actionConfidence: 0.91 });

  const uncertainAction = resolveSystemOneDecision({ answers: {
    command_intent: { type: 'noul', noul: 0.97 },
    command: { type: 'choice', choice: 'navigate_settings', confidence: 0.72 },
  } }, built.actions);
  assert.deepEqual(uncertainAction, { kind: 'fallback', commandConfidence: 0.97, actionConfidence: 0.72 });
});

void test('AI-TRANSCRIBE-037: System One represents ARIA options as activatable controls', () => {
  const built = buildSystemOneRequest('choose the song', {
    activeDialog: { label: 'Songs', text: '', controls: [{ role: 'option', label: 'Moonlight Sonata' }] },
  });
  assert.deepEqual(built.actions.find(({ id }) => id === 'dialog_0')?.action, {
    type: 'interact_with_dialog', operation: 'activate', label: 'Moonlight Sonata',
  });
});

void test('AI-TRANSCRIBE-014: Jev discards only highly confident unrelated background speech', () => {
  const built = buildSystemOneRequest('are you ready for dinner?', { activeView: 'songs' });
  assert.ok(Object.hasOwn(built.body.questions.command.criteria, 'discard_as_noise'));
  const discarded = resolveSystemOneDecision({ answers: {
    command_intent: { type: 'noul', noul: 0.02 },
    command: { type: 'choice', choice: 'discard_as_noise', confidence: 0.96 },
  } }, built.actions);
  assert.deepEqual(discarded, { kind: 'discard', commandConfidence: 0.02, actionConfidence: 0.96 });
  const uncertain = resolveSystemOneDecision({ answers: {
    command_intent: { type: 'noul', noul: 0.02 },
    command: { type: 'choice', choice: 'discard_as_noise', confidence: 0.72 },
  } }, built.actions);
  assert.deepEqual(uncertain, { kind: 'fallback', commandConfidence: 0.02, actionConfidence: 0.72 });
  const ordinarySpeech = resolveSystemOneDecision({ answers: {
    command_intent: { type: 'noul', noul: 0.02 },
    command: { type: 'choice', choice: 'no_app_command', confidence: 0.97 },
  } }, built.actions);
  assert.deepEqual(ordinarySpeech, { kind: 'fallback', commandConfidence: 0.02, actionConfidence: 0.97 });
  const appDirectedSpeech = resolveSystemOneDecision({ answers: {
    command_intent: { type: 'noul', noul: 0.94 },
    command: { type: 'choice', choice: 'discard_as_noise', confidence: 0.96 },
  } }, built.actions);
  assert.deepEqual(appDirectedSpeech, { kind: 'fallback', commandConfidence: 0.94, actionConfidence: 0.96 });
});
