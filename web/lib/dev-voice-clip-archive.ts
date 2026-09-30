import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export const MAX_DEV_VOICE_CLIP_BYTES = 100 * 1024 * 1024;
export const MAX_DEV_VOICE_CLIP_AGE_MS = 30 * 24 * 60 * 60 * 1_000;

export type DevVoiceClipMetadata = {
  capturedAt: string;
  durationMs: number;
  sampleRate: number;
  endReason: string;
  outcome: 'transcribed' | 'failed';
  status: number | null;
  failureStage: string | null;
  transcript: string;
};

const clipDirectory = () => resolve(process.env.BREEZYPIANO_VOICE_CLIP_DIR ?? 'artifacts/voice-clips');
const isClipId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
let pendingWrite = Promise.resolve();

export async function pruneDevVoiceClips(directory = clipDirectory(), now = Date.now(), maxBytes = MAX_DEV_VOICE_CLIP_BYTES) {
  let names: string[];
  try { names = await readdir(directory); } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const clips: Array<{ path: string; modified: number; size: number }> = [];
  for (const name of names) {
    if (name.startsWith('.voice-clip-')) {
      await rm(join(directory, name), { recursive: true, force: true });
      continue;
    }
    if (!isClipId(name)) continue;
    const path = join(directory, name);
    const info = await stat(path);
    if (!info.isDirectory()) continue;
    const modified = info.mtimeMs;
    if (now - modified > MAX_DEV_VOICE_CLIP_AGE_MS) {
      await rm(path, { recursive: true, force: true });
      continue;
    }
    let size = 0;
    for (const file of await readdir(path)) size += (await stat(join(path, file))).size;
    clips.push({ path, modified, size });
  }

  clips.sort((left, right) => left.modified - right.modified);
  let total = clips.reduce((sum, clip) => sum + clip.size, 0);
  while (total > maxBytes && clips.length) {
    const oldest = clips.shift()!;
    await rm(oldest.path, { recursive: true, force: true });
    total -= oldest.size;
  }
}

async function writeDevVoiceClip(clipId: string, audio: Uint8Array, metadata: DevVoiceClipMetadata, directory: string) {
  if (!isClipId(clipId)) throw new TypeError('Invalid voice clip identifier.');
  if (!audio.byteLength || audio.byteLength > 25_000_000) throw new RangeError('Invalid voice clip size.');
  if (!Number.isFinite(metadata.durationMs) || metadata.durationMs <= 0 || !Number.isFinite(metadata.sampleRate) || metadata.sampleRate <= 0) throw new TypeError('Invalid voice clip details.');
  if (metadata.transcript.length > 25_000) throw new RangeError('Voice transcript is too long.');

  await mkdir(directory, { recursive: true });
  const target = join(directory, clipId);
  const temporary = join(directory, `.voice-clip-${clipId}-${randomUUID()}.tmp`);
  try {
    await mkdir(temporary);
    await writeFile(join(temporary, 'audio.wav'), audio, { flag: 'wx' });
    await writeFile(join(temporary, 'metadata.json'), `${JSON.stringify(metadata, null, 2)}\n`, { flag: 'wx' });
    await rename(temporary, target);
    await pruneDevVoiceClips(directory);
  } catch (error) {
    await rm(temporary, { recursive: true, force: true });
    throw error;
  }
}

export function saveDevVoiceClip(clipId: string, audio: Uint8Array, metadata: DevVoiceClipMetadata, directory = clipDirectory()) {
  const next = pendingWrite.then(() => writeDevVoiceClip(clipId, audio, metadata, directory));
  pendingWrite = next.catch(() => undefined);
  return next;
}
