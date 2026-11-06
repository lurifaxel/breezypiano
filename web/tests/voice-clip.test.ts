import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

import { createVoiceClipSegmenter, encodeMonoPcmWav, type VoiceAudioClip } from '../lib/voice-clip.ts';

const frame = (value: number, length = 100) => new Float32Array(length).fill(value);

void test('AI-TRANSCRIBE-030: worklet transfers continuous PCM frames to local VAD', async () => {
  const source = await readFile(new URL('../public/voice-capture-processor.js', import.meta.url), 'utf8');
  let Processor: new () => { process: (inputs: Float32Array[][]) => boolean; port: { postMessage: (...args: unknown[]) => void } } = class {} as never;
  const posted: Float32Array[] = [];
  vm.runInNewContext(source, {
    AudioWorkletProcessor: class { port = { postMessage: (frame: Float32Array) => posted.push(frame) }; },
    sampleRate: 16_000,
    registerProcessor: (_name: string, processor: typeof Processor) => { Processor = processor; },
  });
  const processor = new Processor();
  processor.process([[new Float32Array(128).fill(0.25)]]);
  processor.process([[new Float32Array(128).fill(0.25)]]);
  assert.equal(posted.length, 0);
  processor.process([[new Float32Array(64).fill(0.25)]]);
  assert.equal(posted.length, 1);
  assert.equal(posted[0]?.length, 320);
  assert.ok(posted[0]?.every((sample) => sample === 0.25));
});

void test('AI-TRANSCRIBE-030: unconfirmed sound candidates never become transcription clips', () => {
  const segmenter = createVoiceClipSegmenter(1_000);
  for (let index = 0; index < 3; index += 1) segmenter.push(frame(0), false, false);
  segmenter.push(frame(0.02), true, false);
  segmenter.push(frame(0), false, false);
  let clips: VoiceAudioClip[] = [];
  for (let index = 0; index < 13; index += 1) clips = segmenter.push(frame(0), false, false);
  assert.equal(clips.length, 0);
  assert.equal(segmenter.isRecording, false);
});

void test('AI-TRANSCRIBE-030/031: retains onset pre-roll and a short tail, then trims the one-second end pause', () => {
  const segmenter = createVoiceClipSegmenter(1_000);
  for (let index = 0; index < 3; index += 1) segmenter.push(frame(0), false, false);
  segmenter.push(frame(0.5), true, false);
  segmenter.push(frame(0.5), true, false);
  segmenter.push(frame(0.5), true, true);
  segmenter.push(frame(0.5), true, true);

  let clips: VoiceAudioClip[] = [];
  for (let index = 0; index < 9; index += 1) clips = segmenter.push(frame(0), false, false);
  assert.equal(clips.length, 0);
  clips = segmenter.push(frame(0), false, false);

  assert.equal(clips.length, 1);
  assert.equal(clips[0]?.reason, 'silence');
  assert.equal(clips[0]?.samples.length, 700, 'clip has 150 ms pre-roll, 400 ms speech, and 150 ms tail');
  assert.ok(clips[0]?.samples.slice(0, 150).every((sample) => sample === 0));
  assert.ok(clips[0]?.samples.slice(150, 550).every((sample) => sample === 0.5));
  assert.ok(clips[0]?.samples.slice(550).every((sample) => sample === 0));
});

void test('AI-TRANSCRIBE-031: keeps pauses shorter than one second inside one clip', () => {
  const segmenter = createVoiceClipSegmenter(1_000);
  for (let index = 0; index < 3; index += 1) segmenter.push(frame(0), false, false);
  segmenter.push(frame(0.5), true, false);
  segmenter.push(frame(0.5), true, false);
  segmenter.push(frame(0.5), true, true);
  segmenter.push(frame(0.5), true, true);
  for (let index = 0; index < 8; index += 1) segmenter.push(frame(0), false, false);
  for (let index = 0; index < 5; index += 1) segmenter.push(frame(0.5), true, true);

  let clips: VoiceAudioClip[] = [];
  for (let index = 0; index < 10; index += 1) clips = segmenter.push(frame(0), false, false);

  assert.equal(clips.length, 1);
  assert.equal(clips[0]?.samples.length, 2_000);
  assert.ok(clips[0]?.samples.slice(550, 1_350).every((sample) => sample === 0));
});

void test('AI-TRANSCRIBE-031: splits continuous speech into 15 second clips without a capture gap', () => {
  const segmenter = createVoiceClipSegmenter(1_000);
  for (let index = 0; index < 3; index += 1) segmenter.push(frame(0), false, false);
  segmenter.push(frame(0.5), true, false);
  segmenter.push(frame(0.5), true, false);
  segmenter.push(frame(0.5), true, true);
  segmenter.push(frame(0.5), true, true);
  const clips: VoiceAudioClip[] = [];
  for (let index = 0; index < 144; index += 1) clips.push(...segmenter.push(frame(0.5), true, true));
  clips.push(...segmenter.push(frame(0.5, 50), true, true));
  assert.equal(clips.length, 1);
  assert.equal(clips[0]?.reason, 'max_duration');
  assert.equal(clips[0]?.samples.length, 15_000);

  segmenter.push(frame(0.5), true, true);
  segmenter.push(frame(0.5), true, true);
  let finalClips: VoiceAudioClip[] = [];
  for (let index = 0; index < 10; index += 1) finalClips = segmenter.push(frame(0), false, false);
  assert.equal(finalClips.length, 1);
  assert.equal(finalClips[0]?.samples.length, 350, 'next clip continues exactly at the split without repeating pre-roll');
});

void test('AI-TRANSCRIBE-035: silence after a 15 second split does not start another clip', () => {
  const segmenter = createVoiceClipSegmenter(1_000);
  for (let index = 0; index < 3; index += 1) segmenter.push(frame(0), false, false);
  segmenter.push(frame(0.5), true, true);
  for (let index = 0; index < 147; index += 1) segmenter.push(frame(0.5), true, true);
  segmenter.push(frame(0.5, 50), true, true);
  assert.equal(segmenter.isRecording, false);
  for (let index = 0; index < 20; index += 1) assert.deepEqual(segmenter.push(frame(0), false, false), []);
  assert.equal(segmenter.isRecording, false);
});

void test('AI-TRANSCRIBE-005/030: encodes the selected speech samples as mono PCM WAV', async () => {
  const wav = encodeMonoPcmWav(new Float32Array([0, 0.5, -0.5, 1, -1]), 16_000);
  assert.equal(wav.type, 'audio/wav');
  const bytes = new Uint8Array(await wav.arrayBuffer());
  const view = new DataView(bytes.buffer);
  assert.equal(new TextDecoder().decode(bytes.slice(0, 4)), 'RIFF');
  assert.equal(new TextDecoder().decode(bytes.slice(8, 12)), 'WAVE');
  assert.equal(view.getUint32(24, true), 16_000);
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint16(34, true), 16);
  assert.deepEqual(Array.from({ length: 5 }, (_, index) => view.getInt16(44 + index * 2, true)), [0, 16383, -16384, 32767, -32768]);
});
