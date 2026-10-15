import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createVoiceActivityDetector } from '../lib/voice-activity.ts';
import { createVoiceClipSegmenter } from '../lib/voice-clip.ts';

const fixtureRoot = new URL('../tests/fixtures/voice-activity/', import.meta.url);
const safePath = (path) => typeof path === 'string' && /^[a-z0-9_-]+\.wav$/.test(path);

export function validateVoiceManifest(manifest) {
  assert.equal(manifest.schemaVersion, 1, 'Unsupported audio manifest schema');
  assert.ok(Array.isArray(manifest.scenarios), 'Missing audio scenarios');
  const ids = new Set();
  for (const scenario of manifest.scenarios) {
    assert.ok(/^[a-z0-9-]+$/.test(scenario.id) && !ids.has(scenario.id), 'Invalid or duplicate scenario ID');
    ids.add(scenario.id);
    assert.ok(scenario.localOnly === undefined || (scenario.localOnly === true && safePath(scenario.file)), `${scenario.id}: invalid private recording`);
    assert.ok(['ready', 'awaiting_recording'].includes(scenario.status), `${scenario.id}: invalid status`);
    assert.ok(scenario.sampleRate === 16000 && scenario.channels === 1 && scenario.bitsPerSample === 16, `${scenario.id}: invalid sample format`);
    assert.ok(scenario.referenceTranscripts === null || (Array.isArray(scenario.referenceTranscripts)
      && scenario.referenceTranscripts.every((text) => typeof text === 'string')), `${scenario.id}: invalid reference transcripts`);
    if (scenario.file !== undefined) assert.ok(safePath(scenario.file), `${scenario.id}: invalid fixture path`);
    assert.ok(Boolean(scenario.file) !== Boolean(scenario.segments), `${scenario.id}: supply a file or composition`);
    if (scenario.segments) {
      assert.ok(Array.isArray(scenario.segments) && scenario.segments.length > 0, `${scenario.id}: missing segments`);
      for (const segment of scenario.segments) {
        assert.ok(segment.repeat === undefined || (Number.isInteger(segment.repeat) && segment.repeat > 0 && segment.repeat <= 100), `${scenario.id}: invalid repeat`);
        if (segment.file) {
          assert.ok(safePath(segment.file), `${scenario.id}: invalid segment path`);
          assert.ok(Number.isFinite(segment.startMs) && segment.startMs >= 0
            && Number.isFinite(segment.endMs) && segment.endMs > segment.startMs, `${scenario.id}: invalid segment bounds`);
          assert.ok(segment.gain === undefined || (Number.isFinite(segment.gain) && segment.gain > 0 && segment.gain <= 100), `${scenario.id}: invalid gain`);
        } else assert.ok(Number.isFinite(segment.silenceMs) && segment.silenceMs > 0, `${scenario.id}: invalid silence`);
      }
    }
    assert.ok(Array.isArray(scenario.expected?.clips), `${scenario.id}: missing clip expectations`);
    for (const clip of scenario.expected.clips) {
      assert.ok(Number.isFinite(clip.startMs) && clip.startMs >= 0 && Number.isFinite(clip.endMs) && clip.endMs > clip.startMs
        && Number.isFinite(clip.toleranceMs) && clip.toleranceMs > 0
        && ['silence', 'max_duration', 'manual_stop'].includes(clip.reason), `${scenario.id}: invalid clip expectation`);
    }
    if (scenario.mockTranscripts !== undefined) {
      assert.ok(Array.isArray(scenario.mockTranscripts) && scenario.mockTranscripts.length === scenario.expected.clips.length
        && scenario.mockTranscripts.every((text) => typeof text === 'string'), `${scenario.id}: invalid mocked transcripts`);
      assert.equal(scenario.expected.actions?.length, scenario.expected.decision === 'discarded_noise' ? 0 : scenario.mockTranscripts.filter((text) => text.trim()).length, `${scenario.id}: missing expected actions`);
    }
    if (scenario.status === 'awaiting_recording') assert.ok(scenario.recordingInstructions, `${scenario.id}: missing recording instructions`);
  }
  return manifest.scenarios;
}

export async function loadVoiceScenarios({ recordingDirectory = fileURLToPath(new URL('../artifacts/voice-fixtures/', import.meta.url)) } = {}) {
  const scenarios = validateVoiceManifest(JSON.parse(await readFile(new URL('manifest.json', fixtureRoot), 'utf8')));
  return Promise.all(scenarios.map(async (scenario) => {
    if (!scenario.localOnly) return scenario;
    try {
      await access(resolve(recordingDirectory, scenario.file));
      return { ...scenario, status: 'ready', recordingDirectory };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return { ...scenario, status: 'awaiting_recording' };
    }
  }));
}

async function readWav(file, scenario) {
  assert.ok(safePath(file), 'Invalid fixture path');
  const bytes = await readFile(scenario.localOnly ? resolve(scenario.recordingDirectory, file) : new URL(file, fixtureRoot));
  assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file);
  assert.equal(bytes.toString('ascii', 8, 12), 'WAVE', file);
  let format;
  let data;
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = bytes.readUInt32LE(offset + 4);
    const end = offset + 8 + size;
    assert.ok(end <= bytes.length, `${file}: truncated WAV`);
    const name = bytes.toString('ascii', offset, offset + 4);
    if (name === 'fmt ') {
      assert.ok(size >= 16, `${file}: truncated format`);
      format = bytes.subarray(offset + 8, end);
    }
    if (name === 'data') data = bytes.subarray(offset + 8, end);
    offset = end + size % 2;
  }
  assert.ok(format && data, `${file}: missing WAV chunks`);
  assert.equal(format.readUInt16LE(0), 1, `${file}: PCM required`);
  assert.equal(format.readUInt16LE(2), scenario.channels, file);
  assert.equal(format.readUInt32LE(4), scenario.sampleRate, file);
  assert.equal(format.readUInt16LE(14), scenario.bitsPerSample, file);
  assert.equal(data.length % 2, 0, `${file}: incomplete sample`);
  return Float32Array.from({ length: data.length / 2 }, (_, index) => data.readInt16LE(index * 2) / 32768);
}

export async function materializeVoiceScenario(scenario) {
  assert.equal(scenario.status, 'ready', `${scenario.id}: awaiting_recording`);
  const parts = scenario.file ? [await readWav(scenario.file, scenario)] : (await Promise.all(scenario.segments.map(async (segment) => {
    if (!segment.file) return new Float32Array(Math.round(segment.silenceMs * scenario.sampleRate / 1000));
    const samples = await readWav(segment.file, scenario);
    const start = Math.round(segment.startMs * scenario.sampleRate / 1000);
    const end = Math.round(segment.endMs * scenario.sampleRate / 1000);
    assert.ok(end <= samples.length, `${scenario.id}: segment exceeds source audio`);
    return samples.slice(start, end).map((value) => Math.max(-1, Math.min(1, value * (segment.gain ?? 1))));
  }))).flatMap((samples, index) => Array.from({ length: scenario.segments[index].repeat ?? 1 }, () => samples));
  const samples = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { samples.set(part, offset); offset += part.length; }
  return { samples, sampleRate: scenario.sampleRate };
}

export function inspectVoiceScenario({ samples, sampleRate }) {
  const detector = createVoiceActivityDetector(sampleRate);
  const segmenter = createVoiceClipSegmenter(sampleRate);
  const clips = [];
  const frameSize = sampleRate / 50;
  let activeStart = null;
  for (let offset = 0; offset < samples.length; offset += frameSize) {
    const frame = samples.subarray(offset, offset + frameSize);
    const speech = detector.isSpeech(frame);
    if (detector.speechCandidate && activeStart === null) activeStart = Math.max(0, offset - sampleRate * 0.15);
    for (const clip of segmenter.push(frame, detector.speechCandidate, speech)) {
      const start = activeStart ?? offset;
      clips.push({ startMs: Math.round(start / sampleRate * 1000), endMs: Math.round((start + clip.samples.length) / sampleRate * 1000), reason: clip.reason });
      activeStart = clip.reason === 'max_duration' && speech ? start + clip.samples.length : null;
    }
    if (!segmenter.isRecording && !detector.speechCandidate) activeStart = null;
  }
  const finalClip = segmenter.finish();
  if (finalClip) {
    const start = activeStart ?? 0;
    clips.push({ startMs: Math.round(start / sampleRate * 1000), endMs: Math.round((start + finalClip.samples.length) / sampleRate * 1000), reason: finalClip.reason });
  }
  return clips;
}
