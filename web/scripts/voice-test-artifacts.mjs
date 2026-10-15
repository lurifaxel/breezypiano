import { readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export async function saveVoiceUpload(outputDir, contentType, body) {
  assert.ok(contentType?.startsWith('multipart/form-data;'), 'Expected multipart transcription upload');
  const form = await new Request('http://localhost/api/ai/transcribe', {
    method: 'POST', headers: { 'content-type': contentType }, body,
  }).formData();
  const clipId = form.get('clipId');
  assert.ok(typeof clipId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(clipId), 'Missing safe clip ID');
  const language = form.get('language');
  assert.ok(language === null || (typeof language === 'string' && /^[a-z]{2}$/i.test(language)), 'Invalid transcription language');
  const file = form.get('file');
  assert.ok(file instanceof File && file.type === 'audio/wav', 'Missing WAV upload');
  const bytes = Buffer.from(await file.arrayBuffer());
  assert.ok(bytes.length >= 44 && bytes.length <= 25_000_000
    && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE', 'Invalid WAV upload');
  const path = `upload-${clipId}.wav`;
  await writeFile(resolve(outputDir, path), bytes, { mode: 0o600 });
  return { clipId, path, language, audioBytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}

export function assertVoiceCorrelation(timeline, expectedClips) {
  const events = (event) => timeline.filter((entry) => entry.event === event);
  const clips = events('ai.transcription.clip.ready');
  assert.equal(clips.length, expectedClips, 'AI-TRANSCRIBE-041: clip count');
  assert.equal(new Set(clips.map(({ context }) => context.clipId)).size, clips.length, 'AI-TRANSCRIBE-041: unique clip IDs');
  for (const { context: clip } of clips) {
    assert.ok(events('ai.transcription.started').some(({ context }) => context.voiceSessionId === clip.voiceSessionId), 'AI-TRANSCRIBE-041: session link');
    assert.ok(events('ai.transcription.upload.started').some(({ context }) => context.clipId === clip.clipId
      && context.voiceSessionId === clip.voiceSessionId), 'AI-TRANSCRIBE-041: upload link');
  }
  const links = events('ai.voice.turn.request_linked');
  assert.equal(new Set(links.map(({ context }) => context.clipId)).size, links.length, 'AI-TRANSCRIBE-041: duplicate routed clip');
  assert.equal(new Set(links.map(({ context }) => context.requestId)).size, links.length, 'AI-TRANSCRIBE-041: duplicate request');
  let previousClipIndex = -1;
  for (const { context: link } of links) {
    assert.ok(clips.some(({ context }) => context.clipId === link.clipId && context.voiceSessionId === link.voiceSessionId), 'AI-TRANSCRIBE-041: request session link');
    assert.ok(link.requestId, 'AI-TRANSCRIBE-041: request ID');
    const clipIndex = clips.findIndex(({ context }) => context.clipId === link.clipId);
    assert.ok(clipIndex > previousClipIndex, 'AI-TRANSCRIBE-041: routing follows clip capture order');
    previousClipIndex = clipIndex;
  }
  for (const { context: action } of [...events('ai.voice.command.completed'), ...events('ai.voice.command.failed')]) {
    assert.ok(events('ai.voice.turn.request_linked').some(({ context }) => context.requestId === action.requestId), 'AI-TRANSCRIBE-041: action request link');
  }
}

const safeFields = new Set([
  'voiceSessionId', 'clipId', 'requestId', 'responseId', 'provider', 'capture',
  'state', 'reason', 'stage', 'status', 'errorName', 'durationMs',
  'uploadDurationMs', 'audioBytes', 'sampleRate', 'endReason', 'outcome',
  'actionType', 'succeeded', 'confirmed', 'transcriptLength', 'phase',
  'contentType', 'messageCount', 'decision', 'providerDurationMs',
  'decisionLatencyMs', 'providerLatencyMs', 'sequence', 'resultIndex',
]);
const numericFields = new Set(['durationMs', 'uploadDurationMs', 'audioBytes', 'sampleRate', 'transcriptLength',
  'messageCount', 'providerDurationMs', 'decisionLatencyMs', 'providerLatencyMs', 'sequence', 'resultIndex', 'status']);

export const sanitizeVoiceTimeline = (entries) => entries.flatMap((entry) => {
  if (!entry || typeof entry.event !== 'string'
    || !/^(ai\.transcription|ai\.voice|ai\.request|ai\.response)\./.test(entry.event)) return [];
  const context = Object.fromEntries(Object.entries(entry.context ?? {}).filter(([key, value]) =>
    safeFields.has(key) && (numericFields.has(key) ? typeof value === 'number' && Number.isFinite(value)
      : typeof value === 'boolean' || (typeof value === 'string' && value.length <= 128 && /^[A-Za-z0-9_.:/ -]*$/.test(value)))));
  return [{ timestamp: entry.timestamp, event: entry.event, context }];
});
export async function writeVoiceRunArtifacts({ outputDir, scenario, outcome, timeline, failure, observations }) {
  const safeTimeline = sanitizeVoiceTimeline(timeline);
  const linked = safeTimeline.findLast(({ context }) => failure?.requestId
    ? context.requestId === failure.requestId && context.clipId
    : failure?.clipId && context.clipId === failure.clipId);
  const correlatedFailure = failure ? { ...linked?.context, ...failure } : null;
  const safeFailure = correlatedFailure ? Object.fromEntries(Object.entries(correlatedFailure).filter(([key, value]) =>
    ['stage', 'apiCall', 'errorName', 'clipId', 'requestId', 'voiceSessionId'].includes(key)
      && typeof value === 'string' && value.length <= 128 && /^[A-Za-z0-9_.:/ -]*$/.test(value))) : null;
  const stageTimings = safeTimeline.filter(({ context }) => context.durationMs !== undefined || context.uploadDurationMs !== undefined || context.decisionLatencyMs !== undefined)
    .map(({ timestamp, event, context }) => ({ timestamp, event, ...context }));
  const report = {
    requirement: 'AI-TRANSCRIBE-041',
    scenario,
    outcome,
    completedAt: new Date().toISOString(),
    stageTimings,
    observations: Object.fromEntries(Object.entries(observations).filter(([key, value]) =>
      ['clipCount', 'actionCount', 'routeErrorCount', 'browserErrorCount', 'scenarioCount', 'passedCount', 'failedCount', 'pendingRecordingCount', 'diagnosticScenarioCount'].includes(key) && Number.isFinite(value))),
    ...(safeFailure ? { failure: safeFailure } : {}),
  };
  await Promise.all([
    writeFile(resolve(outputDir, 'timeline.json'), `${JSON.stringify({ schemaVersion: 1, events: safeTimeline }, null, 2)}\n`),
    writeFile(resolve(outputDir, 'outcome-report.json'), `${JSON.stringify(report, null, 2)}\n`),
    ...(safeFailure && (safeFailure.clipId || safeFailure.requestId || safeFailure.voiceSessionId) ? [writeFile(resolve(outputDir, 'focused-failure-trace.json'), `${JSON.stringify({ ...safeFailure, events: safeTimeline.filter(({ context }) =>
      safeFailure.clipId || safeFailure.requestId
        ? (Boolean(safeFailure.clipId) && context.clipId === safeFailure.clipId) || (Boolean(safeFailure.requestId) && context.requestId === safeFailure.requestId)
        : !safeFailure.voiceSessionId || context.voiceSessionId === safeFailure.voiceSessionId).slice(-100) }, null, 2)}\n`)] : []),
  ]);
  const root = dirname(outputDir);
  const runs = (await readdir(root, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(`${scenario}-`))
    .map((entry) => resolve(root, entry.name));
  const dated = await Promise.all(runs.map(async (path) => ({ path, modified: (await stat(path)).mtimeMs })));
  dated.sort((a, b) => b.modified - a.modified || b.path.localeCompare(a.path));
  await Promise.all(dated.slice(5).map(({ path }) => rm(path, { recursive: true, force: true })));
}
