import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { POST } from '../app/api/debug-logs/voice-clips/route.ts';
import { pruneDevVoiceClips } from '../lib/dev-voice-clip-archive.ts';

void test('AI-VOICE-009: local clip archive preserves exact audio and transcript', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'breezypiano-voice-clips-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const previous = process.env.BREEZYPIANO_VOICE_CLIP_DIR;
  process.env.BREEZYPIANO_VOICE_CLIP_DIR = directory;
  t.after(() => previous === undefined ? delete process.env.BREEZYPIANO_VOICE_CLIP_DIR : process.env.BREEZYPIANO_VOICE_CLIP_DIR = previous);

  const crossOrigin = await POST(new Request('http://localhost/api/debug-logs/voice-clips', { method: 'POST', headers: { origin: 'https://attacker.example' }, body: new FormData() }));
  assert.equal(crossOrigin.status, 403);
  const form = new FormData();
  form.set('clipId', '550e8400-e29b-41d4-a716-446655440000');
  form.set('audio', new File([new Uint8Array([1, 2, 3])], 'dictation.wav', { type: 'audio/wav' }));
  form.set('metadata', JSON.stringify({ capturedAt: '2026-09-29T12:00:00.000Z', durationMs: 300, sampleRate: 16000, endReason: 'silence', outcome: 'transcribed', status: 200, failureStage: null, transcript: 'Play a C major chord' }));
  const response = await POST(new Request('http://localhost/api/debug-logs/voice-clips', { method: 'POST', headers: { origin: 'http://localhost' }, body: form }));
  assert.equal(response.status, 200);

  const [clipDirectory] = await readdir(directory);
  assert.equal(await readFile(join(directory, clipDirectory, 'audio.wav')).then((audio) => Buffer.from(audio).toString('hex')), '010203');
  const metadata = JSON.parse(await readFile(join(directory, clipDirectory, 'metadata.json'), 'utf8')) as { transcript: string; outcome: string };
  assert.equal(metadata.transcript, 'Play a C major chord');
  assert.equal(metadata.outcome, 'transcribed');
});

void test('AI-VOICE-009: production never writes local voice clips', async () => {
  const previous = process.env.NODE_ENV;
  Reflect.set(process.env, 'NODE_ENV', 'production');
  try {
    const response = await POST(new Request('http://localhost/api/debug-logs/voice-clips', { method: 'POST' }));
    assert.equal(response.status, 404);
  } finally {
    if (previous === undefined) Reflect.deleteProperty(process.env, 'NODE_ENV');
    else Reflect.set(process.env, 'NODE_ENV', previous);
  }
});

void test('AI-VOICE-009: clip retention removes expired and oldest clips over the size cap', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'breezypiano-voice-retention-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const oldId = '550e8400-e29b-41d4-a716-446655440001';
  const newId = '550e8400-e29b-41d4-a716-446655440002';
  const expiredId = '550e8400-e29b-41d4-a716-446655440003';
  const now = Date.now();
  for (const id of [oldId, newId, expiredId]) {
    await mkdir(join(directory, id));
    await writeFile(join(directory, id, 'audio.wav'), new Uint8Array([1, 2, 3]));
  }
  await utimes(join(directory, oldId), new Date(now - 2_000), new Date(now - 2_000));
  await utimes(join(directory, newId), new Date(now - 1_000), new Date(now - 1_000));
  await utimes(join(directory, expiredId), new Date(now - 31 * 24 * 60 * 60 * 1_000), new Date(now - 31 * 24 * 60 * 60 * 1_000));
  await pruneDevVoiceClips(directory, now, 3);
  assert.deepEqual(await readdir(directory), [newId]);
});
