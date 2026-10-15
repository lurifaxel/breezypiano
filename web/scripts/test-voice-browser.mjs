import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { startBrowser, webRoot } from './browser-harness.mjs';
import { assertVoiceCorrelation, saveVoiceUpload, sanitizeVoiceTimeline, writeVoiceRunArtifacts } from './voice-test-artifacts.mjs';
import { loadVoiceScenarios, materializeVoiceScenario } from './voice-scenarios.mjs';
import { encodeMonoPcmWav } from '../lib/voice-clip.ts';

const scenarios = [
  { id: 'two-utterances', audio: 'two-utterances' },
  { id: 'out-of-order', audio: 'two-utterances' },
  { id: 'pending-request', audio: 'two-utterances' },
  { id: 'pending-confirmation', audio: 'two-utterances' },
  { id: 'three-queued', audio: 'three-utterances' },
  { id: 'queued-delete', audio: 'three-utterances', transcripts: ['Open my songs', 'Open chord explorer', 'Open my songs'] },
  { id: 'queued-cancel', audio: 'three-utterances', transcripts: ['Open my songs', 'Open chord explorer', 'Cancel the latest queued message'] },
  { id: 'chat-reset', audio: 'two-utterances' },
  { id: 'chat-switch', audio: 'two-utterances' },
  { id: 'stop-restart', audio: 'two-utterances' },
  { id: 'transcription-failure', audio: 'two-utterances' },
  { id: 'empty-transcript', audio: 'two-utterances' },
  { id: 'long-split', audio: 'long-speech' },
  { id: 'natural-pause', audio: 'natural-pause' },
  { id: 'long-silence', audio: 'speech-then-long-silence' },
  { id: 'silence', audio: 'silence' },
  { id: 'unmount', audio: 'two-utterances' },
  { id: 'background-gaming', audio: 'background-gaming', diagnosticOnly: true },
  { id: 'background-laughter', audio: 'background-laughter', diagnosticOnly: true },
  { id: 'nearby-conversation', audio: 'nearby-conversation' },
  { id: 'speech-with-piano', audio: 'speech-with-piano' },
  { id: 'authentic-long-speech', audio: 'authentic-long-speech' },
];
const selection = process.argv.indexOf('--scenario');
const selected = selection < 0 ? scenarios.filter(({ diagnosticOnly }) => !diagnosticOnly) : scenarios.filter(({ id }) => id === process.argv[selection + 1]);
assert.ok(selected.length, 'Unknown voice scenario');
const manifest = await loadVoiceScenarios();
const artifactRoot = process.env.BREEZYPIANO_RUN_DIR || resolve(webRoot, 'artifacts');
await mkdir(artifactRoot, { recursive: true });
const results = [];
const failed = [];
const previousSharedUrl = process.env.BREEZYPIANO_SHARED_SERVER_URL;
let suite;
try {
  if (selected.length > 1 && !previousSharedUrl) {
    suite = await startBrowser('voice-suite');
    process.env.BREEZYPIANO_SHARED_SERVER_URL = suite.baseUrl;
  }
  for (const scenario of selected) {
    try { results.push(await runScenario(scenario)); }
    catch (error) { failed.push(scenario.id); console.error(`FAIL: ${scenario.id}: ${error.message}`); process.exitCode = 1; }
  }
} finally {
  if (previousSharedUrl === undefined) delete process.env.BREEZYPIANO_SHARED_SERVER_URL;
  else process.env.BREEZYPIANO_SHARED_SERVER_URL = previousSharedUrl;
  await suite?.close();
  if (suite) await writeVoiceRunArtifacts({ outputDir: suite.outputDir, scenario: 'voice-suite',
    outcome: process.exitCode ? 'failed' : 'passed', timeline: [], observations: { scenarioCount: selected.length,
      passedCount: results.filter(({ outcome }) => outcome === 'passed').length, failedCount: failed.length,
      pendingRecordingCount: results.filter(({ outcome }) => outcome === 'awaiting_recording').length,
      diagnosticScenarioCount: scenarios.filter(({ diagnosticOnly }) => diagnosticOnly).length } });
}
console.log(JSON.stringify({ scenarios: selected.length, passed: results.filter(({ outcome }) => outcome === 'passed').length, failed,
  acousticDiagnostics: scenarios.filter(({ diagnosticOnly }) => diagnosticOnly).map(({ id }) => id),
  pendingRecordings: manifest.filter(({ status }) => status === 'awaiting_recording').map(({ id }) => id) }));

async function runScenario(scenario) {
  const name = `voice-${scenario.id}`;
  const outputDir = await mkdtemp(resolve(artifactRoot, `${name}-`));
  const source = manifest.find(({ id }) => id === scenario.audio);
  if (source.status === 'awaiting_recording') {
    await writeFile(resolve(outputDir, 'recording-needed.json'), JSON.stringify({ scenario: source.id, instructions: source.recordingInstructions, expected: source.expected }, null, 2) + '\n');
    await writeVoiceRunArtifacts({ outputDir, scenario: name, outcome: 'awaiting_recording', timeline: [], observations: {} });
    console.log(`PENDING RECORDING: ${scenario.id}: ${outputDir}`);
    return { scenario: scenario.id, outputDir, outcome: 'awaiting_recording' };
  }
  let page;
  let harness;
  let outcome = 'failed';
  let stage = 'fixture';
  let failure = null;
  let timeline = [];
  let shutdownError;
  let runError;
  const uploads = [];
  const routed = [];
  const errors = [];
  const held = [];
  const completions = [];
  const transcripts = scenario.transcripts ?? source.mockTranscripts ?? source.expected.clips.map((_, index) => index === 1 ? 'Open chord explorer' : 'Open my songs');
  const actions = source.expected.actions ?? source.expected.clips.map((_, index) => ({ type: 'navigate', view: index === 1 ? 'chord-explorer' : 'songs' }));
  const eventList = async () => sanitizeVoiceTimeline(await page.evaluate(() =>
    JSON.parse(localStorage.getItem('breezypiano-diagnostics') ?? '[]')));
  const countEvent = async (event) => (await eventList()).filter((entry) => entry.event === event).length;
  const waitFor = async (predicate, label) => {
    stage = label;
    const deadline = Date.now() + 35_000;
    while (Date.now() < deadline) {
      if (errors.length) throw errors[0];
      if (await predicate()) return;
      await delay(40);
    }
    throw new Error(`AI-TRANSCRIBE-046: timed out at ${label}`);
  };
  const stop = async () => {
    await page.locator('button[aria-label^="Stop transcription"]').click();
    await page.getByRole('button', { name: 'Start transcription', exact: true }).waitFor();
    await assertCleanup();
  };
  const assertCleanup = async () => {
    await page.waitForFunction(() => window.__voiceProbe.streams.every((stream) => stream.getTracks().every((track) => track.readyState === 'ended'))
      && window.__voiceProbe.contexts.every((context) => context.state === 'closed')
      && window.__voiceProbe.nodes.every((node) => node.port.onmessage === null));
  };
  const capture = async (file) => page.screenshot({ path: resolve(outputDir, file), fullPage: true,
    mask: [page.getByTestId('user-message'), page.getByTestId('assistant-message'), page.locator('input,textarea,[contenteditable="true"]')],
  });
  try {
    const audio = await materializeVoiceScenario(source);
    // Keep Chromium's looping fake microphone silent after each scenario finishes.
    const samples = new Float32Array(audio.samples.length + audio.sampleRate * 40);
    samples.set(audio.samples);
    const fixture = resolve(outputDir, 'fixture.wav');
    await writeFile(fixture, Buffer.from(await encodeMonoPcmWav(samples, audio.sampleRate).arrayBuffer()), { mode: 0o600 });
    stage = 'harness setup';
    harness = await startBrowser(name, { virtualMicrophonePath: fixture, outputDir,
      expectedHttpErrors: [
        ...(scenario.id === 'transcription-failure' ? [{ path: '/api/ai/transcribe', status: 429 }] : []),
        ...(transcripts.some((text) => !text.trim()) ? [{ path: '/api/ai/transcribe', status: 422 }] : []),
      ],
    });
    const context = await harness.browser.newContext({ permissions: ['microphone'], viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => {
      if (location.origin === 'null') return;
      localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: 'playwright-voice-harness' }));
      const probe = window.__voiceProbe = { streams: [], contexts: [], nodes: [] };
      const getUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (...args) => {
        const stream = await getUserMedia(...args);
        probe.streams.push(stream);
        return stream;
      };
      window.AudioContext = new Proxy(window.AudioContext, { construct(Target, args) {
        const audioContext = new Target(...args);
        probe.contexts.push(audioContext);
        return audioContext;
      } });
      window.AudioWorkletNode = new Proxy(window.AudioWorkletNode, { construct(Target, args) {
        const node = new Target(...args);
        probe.nodes.push(node);
        return node;
      } });
    });
    page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error));
    await page.route('**/api/ai/transcribe', async (route) => {
      try {
        const index = uploads.length;
        const evidence = await saveVoiceUpload(outputDir, route.request().headers()['content-type'], route.request().postDataBuffer());
        uploads.push(evidence);
        const fulfill = async () => {
          const failed = scenario.id === 'transcription-failure' && index === 0;
          const empty = scenario.id === 'empty-transcript' && index === 0;
          const text = transcripts[index] ?? 'Unexpected extra utterance';
          const noSpeech = !empty && !text.trim();
          await route.fulfill({ status: failed ? 429 : noSpeech ? 422 : 200, contentType: 'application/json',
            body: JSON.stringify(failed ? { error: 'OpenAI transcription is unavailable. Check your quota or try again shortly.' }
              : noSpeech ? { error: 'No speech was detected. Please try again.' } : { text: empty ? '' : text }) });
          completions.push(index);
        };
        if (index === 0 && ['out-of-order', 'chat-reset', 'chat-switch'].includes(scenario.id)) held.push(fulfill);
        else await fulfill();
      } catch (error) { errors.push(error); await route.abort().catch(() => {}); }
    });
    await page.route('**/api/ai', async (route) => {
      try {
        const request = route.request().postDataJSON();
        if (!request.latestUserText) {
          await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ text: 'Voice test' }) });
          return;
        }
        const index = routed.length;
        const transcriptIndex = transcripts.indexOf(request.latestUserText);
        if (source.expected.decision === 'discarded_noise') {
          routed.push({ text: request.latestUserText, decision: 'discarded_noise' });
          await route.fulfill({ contentType: 'application/json', headers: { 'x-voice-routing-outcome': 'discarded_noise' }, body: '{}' });
          return;
        }
        const action = scenario.id === 'pending-confirmation' && index === 0
          ? { type: 'pin_chord', chord: 'C' } : actions[transcriptIndex] ?? { type: 'navigate', view: 'songs' };
        const { type, ...args } = action;
        routed.push({ text: request.latestUserText, type, args });
        const fulfill = () => {
          const id = `voice-action-${index}`;
          const events = [
            { type: 'response.output_item.added', item: { type: 'function_call', id, call_id: id, name: type } },
            { type: 'response.function_call_arguments.done', item_id: id, call_id: id, arguments: JSON.stringify(args) },
            { type: 'response.completed', response: { id: `voice-response-${index}`, output: [{ type: 'function_call', call_id: id, name: type, arguments: JSON.stringify(args) }] } },
          ];
          return route.fulfill({ contentType: 'text/event-stream; charset=utf-8', body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') });
        };
        if (index === 0 && ['pending-request', 'three-queued', 'queued-delete', 'queued-cancel'].includes(scenario.id)) held.push(fulfill);
        else await fulfill();
      } catch (error) { errors.push(error); await route.abort().catch(() => {}); }
    });
    stage = 'app startup';
    await page.goto(`${harness.baseUrl}/app`, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Chord name').waitFor();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-diagnostics') ?? '[]').some((entry) => entry.event === 'app.storage.hydrated'));
    await page.getByRole('button', { name: 'Open AI coach', exact: true }).click();
    await page.locator('[aria-label="AI coach"][data-chat-hydrated="true"]').waitFor();
    if (scenario.id === 'chat-switch') await page.getByRole('button', { name: 'New chat', exact: true }).click();
    await page.getByRole('button', { name: 'Start transcription', exact: true }).click();
    await waitFor(async () => await countEvent('ai.transcription.started') === 1, 'capture started');

    if (['chat-reset', 'chat-switch'].includes(scenario.id)) {
      await waitFor(() => uploads.length === 1 && held.length === 1, 'first upload held');
      if (scenario.id === 'chat-reset') await page.getByRole('button', { name: 'New chat', exact: true }).click();
      else {
        await page.getByRole('button', { name: 'Open chat list' }).click();
        await page.getByRole('menuitem').first().click();
      }
      await held.shift()();
    }
    if (scenario.id === 'out-of-order') {
      await waitFor(() => uploads.length === 2 && completions.includes(1), 'second transcription completed first');
      assert.equal(routed.length, 0, 'AI-TRANSCRIBE-034: later clip must wait');
      await held.shift()();
      assert.deepEqual(completions, [1, 0]);
    }
    if (scenario.id === 'queued-cancel') {
      await waitFor(async () => uploads.length === 2 && await countEvent('ai.transcription.completed') === 2 && held.length === 1, 'queued transcription before spoken cancellation');
      assert.equal(routed.length, 1, 'AI-TRANSCRIBE-033: queued turns must wait for active request');
      assert.equal(await page.getByTestId('user-message').count(), 1, 'AI-CHAT-168: active voice transcript is immediately visible');
      assert.equal(await page.getByTestId('queued-voice-message').count(), 1, 'AI-CHAT-169: queued transcript is visible before cancellation');
      assert.equal(await page.getByText('Working on this request…').count(), 0, 'AI-CHAT-169: active voice status copy is omitted');
      assert.equal(await page.getByTestId('queued-voice-message').getByText('Queued').count(), 1, 'AI-CHAT-169: queued turn uses the requested label');
      await capture('queue-pending.png');
      await waitFor(async () => uploads.length === 3 && await countEvent('ai.transcription.completed') === 3 && await countEvent('ai.voice.queue.message_removed') === 1, 'spoken queue cancellation');
      assert.equal(await page.getByTestId('queued-voice-message').count(), 0, 'AI-CHAT-170: spoken cancellation removes the latest queued item');
      await held.shift()();
    }
    if (['pending-request', 'three-queued', 'queued-delete'].includes(scenario.id)) {
      const count = scenario.id === 'pending-request' ? 2 : 3;
      await waitFor(async () => uploads.length === count && await countEvent('ai.transcription.completed') === count && held.length === 1, 'queued transcription');
      assert.equal(routed.length, 1, 'AI-TRANSCRIBE-033: queued turns must wait for active request');
      if (scenario.id === 'queued-delete') {
        assert.equal(await page.getByTestId('user-message').count(), 1, 'AI-CHAT-168: active voice transcript is immediately visible');
        assert.equal(await page.getByTestId('queued-voice-message').count(), 2, 'AI-CHAT-169: later transcripts are visible while queued');
        assert.equal(await page.getByText('Working on this request…').count(), 0, 'AI-CHAT-169: active voice status copy is omitted');
        assert.equal(await page.getByText('Queued').count(), 2, 'AI-CHAT-169: queued turns use the requested label');
        await capture('queue-pending.png');
        await page.getByRole('button', { name: 'Delete queued voice message 2' }).click();
        await page.getByTestId('queued-voice-message').waitFor({ state: 'visible' });
        assert.equal(await page.getByTestId('queued-voice-message').count(), 1, 'AI-CHAT-170: deleting one queue item preserves the earlier item');
      }
      await held.shift()();
    }
    if (scenario.id === 'pending-confirmation') {
      await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
      await waitFor(async () => uploads.length === 2 && await countEvent('ai.transcription.completed') === 2, 'queued confirmation');
      assert.equal(routed.length, 1, 'AI-TRANSCRIBE-033: queued turn waits for confirmation');
      await capture('confirmation-pending.png');
      await page.getByRole('dialog', { name: 'Confirm AI action' }).getByRole('button', { name: 'Confirm', exact: true }).click();
    }
    let expectedClips = source.expected.clips.length;
    let expectedTexts = transcripts.slice(0, expectedClips).filter((text) => text.trim());
    if (scenario.id === 'queued-delete') expectedTexts = transcripts.slice(0, 2);
    if (scenario.id === 'queued-cancel') expectedTexts = transcripts.slice(0, 1);
    if (['chat-reset', 'chat-switch', 'transcription-failure', 'empty-transcript'].includes(scenario.id)) expectedTexts = expectedTexts.slice(1);
    if (scenario.id === 'stop-restart') {
      await waitFor(async () => await countEvent('ai.voice.command.completed') === 1, 'first session action');
      await stop();
      await page.getByRole('button', { name: 'Start transcription', exact: true }).click();
      await waitFor(async () => await countEvent('ai.transcription.started') === 2, 'restarted capture');
      await waitFor(async () => await countEvent('ai.voice.command.completed') === 2, 'restarted session action');
      await stop();
      expectedClips = 2;
      expectedTexts = transcripts.slice(0, 2);
    } else if (scenario.id === 'unmount') {
      await waitFor(async () => await countEvent('ai.voice.command.completed') === 1, 'action before unmount');
      // Route navigation unmounts the coach while preserving the page's capture probes.
      await page.evaluate(() => { window.history.pushState({}, '', '/landing'); window.dispatchEvent(new PopStateEvent('popstate')); });
      await page.locator('[aria-label="AI coach"]').waitFor({ state: 'detached' });
      await assertCleanup();
      expectedClips = 1;
      expectedTexts = transcripts.slice(0, 1);
    } else {
      await waitFor(async () => await countEvent('ai.voice.command.completed') === (source.expected.decision === 'discarded_noise' ? 0 : expectedTexts.length)
        && await countEvent('ai.voice.routing.completed') === expectedTexts.length, 'expected outcomes completed');
      const observeUntil = source.expected.clips.length
        ? source.expected.clips.at(-1).endMs / 1000 + (scenario.id === 'long-silence' ? 10 : 2.5)
        : audio.samples.length / audio.sampleRate + 0.5;
      await page.waitForFunction((seconds) => window.__voiceProbe.contexts.some((context) => context.state === 'running' && context.currentTime >= seconds), observeUntil, { timeout: 35000 });
      if (actions.some(({ type, command }) => type === 'manage_chat' && command === 'close')) {
        await page.getByRole('button', { name: 'Open AI coach. Dictation is active.', exact: true }).waitFor();
        await capture('chat-closed-by-voice.png');
        await page.getByRole('button', { name: 'Open AI coach. Dictation is active.', exact: true }).click();
      }
      assert.equal(await page.locator('button[aria-label^="Stop transcription"]').getAttribute('aria-pressed'), 'true', 'AI-TRANSCRIBE-040: listening remains active');
      await capture('listening.png');
      await stop();
    }
    if (['stop-restart', 'unmount'].includes(scenario.id)) await capture('outcome.png');
    timeline = await eventList();
    assertVoiceCorrelation(timeline, expectedClips);
    assert.equal(uploads.length, expectedClips, 'AI-TRANSCRIBE-040: no phantom uploads');
    assert.deepEqual(routed.map(({ text }) => text), expectedTexts, 'AI-TRANSCRIBE-034: exact routing order');
    assert.deepEqual(routed.filter(({ type }) => type).map(({ type, args }) => ({ type, ...args })), source.expected.decision === 'discarded_noise' ? [] : expectedTexts.map((text, index) =>
      scenario.id === 'pending-confirmation' && index === 0 ? { type: 'pin_chord', chord: 'C' } : actions[transcripts.indexOf(text)]), 'AI-TRANSCRIBE-046: scenario actions match their labels');
    if (source.expected.decision) assert.equal(timeline.filter(({ event, context }) => event === 'ai.voice.routing.completed'
      && context.decision === source.expected.decision).length, expectedTexts.length, 'AI-TRANSCRIBE-046: expected routing decision');
    if (transcripts.some((text) => !text.trim())) {
      assert.equal(timeline.filter(({ event, context }) => event === 'ai.transcription.upload.failed' && context.status === 422).length,
        transcripts.filter((text) => !text.trim()).length, 'AI-TRANSCRIBE-046: empty speech follows the real route failure response');
      if (scenario.id === 'authentic-long-speech') {
        assert.equal(await page.getByRole('alert').filter({ hasText: "I didn't quite catch that. Please try again." }).count(), 0,
          'AI-TRANSCRIBE-050: empty background clips do not interrupt continuous listening');
      } else {
        await page.getByRole('alert').filter({ hasText: "I didn't quite catch that. Please try again." }).waitFor();
      }
    }
    assert.equal(timeline.filter(({ event }) => event === 'ai.voice.turn.request_linked').length, expectedTexts.length);
    if (scenario.id === 'long-split') {
      const clips = timeline.filter(({ event }) => event === 'ai.transcription.clip.ready');
      assert.equal(clips[0].context.endReason, 'max_duration');
      assert.equal(clips[0].context.durationMs, 15000);
      assert.equal(clips[1].context.endReason, 'silence');
    }
    if (scenario.id === 'stop-restart') assert.equal(new Set(timeline.filter(({ event }) => event === 'ai.transcription.started').map(({ context }) => context.voiceSessionId)).size, 2);
    assert.ok(timeline.filter(({ event }) => event === 'ai.voice.command.completed').every(({ context }) => context.succeeded === true), 'AI-TRANSCRIBE-046: every action succeeds');
    assert.deepEqual(errors, []);
    outcome = 'passed';

  } catch (error) {
    if (page) {
      timeline = await eventList().catch(() => []);
      await capture('failure.png').catch(() => {});
    }
    const failed = timeline.findLast(({ event }) => event.endsWith('.failed'))
      ?? timeline.findLast(({ event }) => event === 'ai.voice.turn.request_linked')
      ?? timeline.findLast(({ event }) => event === 'ai.transcription.clip.ready');
    failure = { ...failed?.context, stage, errorName: error.name,
      apiCall: failed ? (failed.event.startsWith('ai.transcription') ? 'POST /api/ai/transcribe' : 'POST /api/ai') : null };
    runError = error;
  } finally {
    try { await harness?.close(); }
    catch (error) { shutdownError = error; outcome = 'failed'; failure ??= { stage: 'harness shutdown', errorName: error.name }; }
    await writeFile(resolve(outputDir, 'audio-evidence.json'), JSON.stringify({ sourceScenario: scenario.audio, evidence: uploads }, null, 2) + '\n');
    await writeVoiceRunArtifacts({ outputDir, scenario: name, outcome, timeline, failure,
      observations: { clipCount: uploads.length, actionCount: timeline.filter(({ event }) => event === 'ai.voice.command.completed').length, routeErrorCount: errors.length } });
    const report = await readFile(resolve(outputDir, 'outcome-report.json'), 'utf8');
    assert.doesNotMatch(report, /playwright-voice-harness|Open my songs|Open chord explorer/, 'AI-TRANSCRIBE-043: reports omit credentials and words');
    console.log(`${outcome.toUpperCase()}: ${scenario.id}: ${outputDir}`);
  }
  if (runError || shutdownError) throw runError ?? shutdownError;
  return { scenario: scenario.id, outputDir, outcome };
}
