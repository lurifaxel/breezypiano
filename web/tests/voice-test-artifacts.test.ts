import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, readdir, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { assertVoiceCorrelation, saveVoiceUpload, sanitizeVoiceTimeline, writeVoiceRunArtifacts } from '../scripts/voice-test-artifacts.mjs';
import { encodeMonoPcmWav } from '../lib/voice-clip.ts';

void test('AI-TRANSCRIBE-043: audio evidence contains only the uploaded WAV, never multipart credentials', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'voice-wav-'));
  try {
    const form = new FormData();
    form.set('apiKey', 'PRIVATE_CREDENTIAL');
    form.set('clipId', 'clip-1');
    form.set('language', 'en');
    form.set('file', encodeMonoPcmWav(new Float32Array(320), 16000), 'dictation.wav');
    const request = new Request('http://localhost/api/ai/transcribe', { method: 'POST', body: form });
    const evidence = await saveVoiceUpload(root, request.headers.get('content-type'), Buffer.from(await request.arrayBuffer()));
    const audio = await readFile(resolve(root, evidence.path));
    assert.equal(new TextDecoder().decode(audio.subarray(0, 4)), 'RIFF');
    assert.equal(audio.length, 684);
    assert.equal(evidence.clipId, 'clip-1');
    assert.equal(evidence.language, 'en');
    assert.equal(evidence.sha256.length, 64);
    assert.doesNotMatch(audio.toString(), /PRIVATE_CREDENTIAL/);
    await assert.rejects(saveVoiceUpload(root, 'text/plain', Buffer.from('not audio')), /multipart/i);
    form.set('language', 'PRIVATE_CREDENTIAL');
    const invalid = new Request('http://localhost/api/ai/transcribe', { method: 'POST', body: form });
    await assert.rejects(saveVoiceUpload(root, invalid.headers.get('content-type'), Buffer.from(await invalid.arrayBuffer())), /language/i);
  } finally { await rm(root, { recursive: true, force: true }); }
});

void test('AI-TRANSCRIBE-041: correlation assertions reject missing or mismatched session, clip, and request links', () => {
  const timeline = [
    { event: 'ai.transcription.started', context: { voiceSessionId: 'session-1' } },
    { event: 'ai.transcription.clip.ready', context: { voiceSessionId: 'session-1', clipId: 'clip-1' } },
    { event: 'ai.transcription.upload.started', context: { voiceSessionId: 'session-1', clipId: 'clip-1' } },
    { event: 'ai.voice.turn.request_linked', context: { voiceSessionId: 'wrong-session', clipId: 'clip-1', requestId: 'request-1' } },
    { event: 'ai.voice.command.completed', context: { requestId: 'request-1' } },
  ];
  assert.throws(() => assertVoiceCorrelation(timeline, 1), /session/i);
  timeline[3].context.voiceSessionId = 'session-1';
  assert.doesNotThrow(() => assertVoiceCorrelation(timeline, 1));
  assert.throws(() => assertVoiceCorrelation(timeline.filter((entry) => entry.event !== 'ai.transcription.upload.started'), 1), /upload/i);
  assert.throws(() => assertVoiceCorrelation([...timeline, timeline[3]], 1), /duplicate/i);
});

void test('AI-TRANSCRIBE-042: failure traces follow request correlation rather than recent unrelated clips', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'voice-correlated-'));
  try {
    const timeline = [
      { timestamp: '2026-10-15T00:00:00.000Z', event: 'ai.transcription.clip.ready', context: { voiceSessionId: 'session-1', clipId: 'clip-1' } },
      { timestamp: '2026-10-15T00:00:00.010Z', event: 'ai.voice.turn.request_linked', context: { voiceSessionId: 'session-1', clipId: 'clip-1', requestId: 'request-1' } },
      { timestamp: '2026-10-15T00:00:00.020Z', event: 'ai.transcription.clip.ready', context: { voiceSessionId: 'session-1', clipId: 'clip-2' } },
      { timestamp: '2026-10-15T00:00:00.030Z', event: 'ai.voice.command.failed', context: { requestId: 'request-1' } },
    ];
    await writeVoiceRunArtifacts({ outputDir: root, scenario: 'voice-failure', outcome: 'failed', timeline,
      failure: { stage: 'action', requestId: 'request-1', apiCall: 'POST /api/ai' }, observations: {} });
    const trace: { clipId: string; requestId: string; voiceSessionId: string; events: { context: { clipId?: string; requestId?: string } }[] } = JSON.parse(await readFile(resolve(root, 'focused-failure-trace.json'), 'utf8'));
    assert.equal(trace.clipId, 'clip-1');
    assert.equal(trace.requestId, 'request-1');
    assert.equal(trace.voiceSessionId, 'session-1');
    assert.equal(trace.events.some((entry) => entry.context.clipId === 'clip-2'), false);
    assert.ok(trace.events.some((entry) => entry.context.requestId === 'request-1'));
  } finally { await rm(root, { recursive: true, force: true }); }
});

void test('AI-TRANSCRIBE-042: an unrelated failure keeps its stage without a fabricated focused trace', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'voice-unlinked-'));
  try {
    const timeline = [{ timestamp: '2026-10-15T00:00:00.000Z', event: 'ai.transcription.clip.ready', context: { voiceSessionId: 'session-1', clipId: 'clip-1' } }];
    await writeVoiceRunArtifacts({ outputDir: root, scenario: 'voice-failure', outcome: 'failed', timeline,
      failure: { stage: 'assertion', errorName: 'AssertionError' }, observations: {} });
    const report = JSON.parse(await readFile(resolve(root, 'outcome-report.json'), 'utf8'));
    assert.deepEqual(report.failure, { stage: 'assertion', errorName: 'AssertionError' });
    assert.equal((await readdir(root)).includes('focused-failure-trace.json'), false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

void test('AI-TRANSCRIBE-042: safe timelines include routing latency and reject text hidden in numeric fields', () => {
  const timeline = sanitizeVoiceTimeline([{ timestamp: '2026-10-15T00:00:00.000Z', event: 'ai.voice.routing.completed',
    context: { requestId: 'request-1', decisionLatencyMs: 25, providerLatencyMs: 10, durationMs: 'PRIVATE_TEXT', transcript: 'PRIVATE_TEXT' } }]);
  assert.equal(timeline[0].context.decisionLatencyMs, 25);
  assert.doesNotMatch(JSON.stringify(timeline), /PRIVATE_TEXT/);
});

void test('AI-TRANSCRIBE-041: saved voice timelines retain correlation without user content', () => {
  const timeline = sanitizeVoiceTimeline([
    { timestamp: '2026-10-14T10:00:00.000Z', event: 'ai.transcription.clip.ready', context: { voiceSessionId: 'session-1', clipId: 'clip-1', durationMs: 240, transcript: 'private words', audioBytes: 1024 } },
    { timestamp: '2026-10-14T10:00:01.000Z', event: 'ai.request.started', context: { voiceSessionId: 'session-1', clipId: 'clip-1', requestId: 'request-1', messageLength: 12, apiKey: 'secret' } },
    { timestamp: '2026-10-14T10:00:02.000Z', event: 'unrelated.event', context: {} },
  ]);
  assert.deepEqual(timeline, [
    { timestamp: '2026-10-14T10:00:00.000Z', event: 'ai.transcription.clip.ready', context: { voiceSessionId: 'session-1', clipId: 'clip-1', durationMs: 240, audioBytes: 1024 } },
    { timestamp: '2026-10-14T10:00:01.000Z', event: 'ai.request.started', context: { voiceSessionId: 'session-1', clipId: 'clip-1', requestId: 'request-1' } },
  ]);
});

void test('AI-TRANSCRIBE-041: every run writes safe reports and retains only five runs', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'voice-artifacts-'));
  try {
    for (let index = 0; index < 6; index += 1) {
      const oldRun = resolve(root, `voice-two-utterances-${index}`);
      await mkdir(oldRun);
      const oldTime = new Date(Date.now() - (10 - index) * 60_000);
      await utimes(oldRun, oldTime, oldTime);
    }
    const outputDir = resolve(root, 'voice-two-utterances-current');
    await mkdir(outputDir);
    await writeVoiceRunArtifacts({
      outputDir,
      scenario: 'voice-two-utterances',
      outcome: 'failed',
      timeline: [{ timestamp: 'now', event: 'ai.transcription.completed', context: { clipId: 'clip-1', transcript: 'TRANSCRIPT_LEAK' } }],
      failure: { stage: 'upload', clipId: 'clip-1', errorName: 'Error', message: 'TRANSCRIPT_LEAK' },
      observations: { clipCount: 1, transcript: 'TRANSCRIPT_LEAK' },
    });
    const report = await readFile(resolve(outputDir, 'outcome-report.json'), 'utf8');
    const trace = await readFile(resolve(outputDir, 'focused-failure-trace.json'), 'utf8');
    const timeline = await readFile(resolve(outputDir, 'timeline.json'), 'utf8');
    assert.equal(JSON.parse(report).observations.clipCount, 1);
    assert.equal(JSON.parse(trace).stage, 'upload');
    assert.equal(JSON.parse(timeline).events[0].context.clipId, 'clip-1');
    assert.doesNotMatch(`${report}${trace}${timeline}`, /TRANSCRIPT_LEAK/);
    assert.equal((await readdir(root)).filter((name) => name.startsWith('voice-two-utterances-')).length, 5);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
