import { readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

const safeFields = new Set([
  'voiceSessionId', 'clipId', 'requestId', 'responseId', 'provider', 'capture',
  'state', 'reason', 'stage', 'status', 'errorName', 'durationMs',
  'uploadDurationMs', 'audioBytes', 'sampleRate', 'endReason', 'outcome',
  'actionType', 'succeeded', 'confirmed', 'transcriptLength', 'phase',
  'contentType', 'messageCount', 'decision', 'providerDurationMs',
]);

export const sanitizeVoiceTimeline = (entries) => entries.flatMap((entry) => {
  if (!entry || typeof entry.event !== 'string'
    || !/^(ai\.transcription|ai\.voice|ai\.request|ai\.response)\./.test(entry.event)) return [];
  const context = Object.fromEntries(Object.entries(entry.context ?? {}).filter(([key, value]) =>
    safeFields.has(key) && (typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) || (typeof value === 'string' && value.length <= 128))));
  return [{ timestamp: entry.timestamp, event: entry.event, context }];
});
export const voiceFailureClipId = (timeline, stage) => {
  const clipIndex = { 'first utterance': 0, 'between utterances': 0, 'second utterance': 1 }[stage];
  return clipIndex === undefined
    ? null
    : timeline.filter(({ event }) => event === 'ai.transcription.clip.ready')[clipIndex]?.context.clipId ?? null;
};
export async function writeVoiceRunArtifacts({ outputDir, scenario, outcome, timeline, failure, observations }) {
  const safeTimeline = sanitizeVoiceTimeline(timeline);
  const safeFailure = failure ? Object.fromEntries(Object.entries(failure).filter(([key, value]) =>
    ['stage', 'apiCall', 'errorName', 'clipId'].includes(key) && typeof value === 'string' && value.length <= 128)) : null;
  const report = {
    requirement: 'AI-TRANSCRIBE-041',
    scenario,
    outcome,
    completedAt: new Date().toISOString(),
    observations: Object.fromEntries(Object.entries(observations).filter(([key, value]) =>
      ['clipCount', 'actionCount', 'routeErrorCount', 'browserErrorCount'].includes(key) && Number.isFinite(value))),
    ...(safeFailure ? { failure: safeFailure } : {}),
  };
  await Promise.all([
    writeFile(resolve(outputDir, 'timeline.json'), `${JSON.stringify({ schemaVersion: 1, events: safeTimeline }, null, 2)}\n`),
    writeFile(resolve(outputDir, 'outcome-report.json'), `${JSON.stringify(report, null, 2)}\n`),
    ...(safeFailure ? [writeFile(resolve(outputDir, 'focused-failure-trace.json'), `${JSON.stringify({ ...safeFailure, events: safeTimeline.slice(-30) }, null, 2)}\n`)] : []),
  ]);
  const root = dirname(outputDir);
  const runs = (await readdir(root, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(`${scenario}-`))
    .map((entry) => resolve(root, entry.name));
  const dated = await Promise.all(runs.map(async (path) => ({ path, modified: (await stat(path)).mtimeMs })));
  dated.sort((a, b) => b.modified - a.modified || b.path.localeCompare(a.path));
  await Promise.all(dated.slice(5).map(({ path }) => rm(path, { recursive: true, force: true })));
}
