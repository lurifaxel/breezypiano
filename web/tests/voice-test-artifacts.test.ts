import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, readdir, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { sanitizeVoiceTimeline, voiceFailureClipId, writeVoiceRunArtifacts } from '../scripts/voice-test-artifacts.mjs';

void test('AI-TRANSCRIBE-041: failure artifacts associate the failed utterance with its clip', () => {
  const timeline = [
    { timestamp: 'now', event: 'ai.transcription.clip.ready', context: { clipId: 'clip-1' } },
    { timestamp: 'later', event: 'ai.transcription.clip.ready', context: { clipId: 'clip-2' } },
  ];
  assert.equal(voiceFailureClipId(timeline, 'first utterance'), 'clip-1');
  assert.equal(voiceFailureClipId(timeline, 'second utterance'), 'clip-2');
  assert.equal(voiceFailureClipId(timeline, 'app startup'), null);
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
      failure: { stage: 'upload', errorName: 'Error', message: 'TRANSCRIPT_LEAK' },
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
