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
    app: { activeView: 'songs', activeDialog: { controls: [{ role: 'button', label: 'Save' }] } },
  });
  assert.ok(built.actions.some(({ id }) => id === 'navigate_settings'));
  assert.doesNotMatch(JSON.stringify(built.body), /private|apiKey|dialog text/);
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
