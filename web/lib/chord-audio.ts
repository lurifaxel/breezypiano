const SAMPLE_BASE_URL = 'https://tonejs.github.io/audio/salamander/';

// Salamander's browser example provides one sample every minor third.
type SamplePoint = readonly [string, number];

const SAMPLE_POINTS: readonly SamplePoint[] = [
  ['A0', 21], ['C1', 24], ['Ds1', 27], ['Fs1', 30],
  ['A1', 33], ['C2', 36], ['Ds2', 39], ['Fs2', 42],
  ['A2', 45], ['C3', 48], ['Ds3', 51], ['Fs3', 54],
  ['A3', 57], ['C4', 60], ['Ds4', 63], ['Fs4', 66],
  ['A4', 69], ['C5', 72], ['Ds5', 75], ['Fs5', 78],
  ['A5', 81], ['C6', 84], ['Ds6', 87], ['Fs6', 90],
  ['A6', 93], ['C7', 96],
] as const;

const sampleCache = new Map<number, Promise<AudioBuffer>>();
let playbackRequest = 0;
let activePlayback: {
  context: AudioContext;
  masters: GainNode[];
  sources: AudioScheduledSourceNode[];
} | null = null;

export function scheduleChordNoteEnvelope(
  gain: GainNode['gain'],
  start: number,
  duration: number,
  peak: number,
  release: number,
  attack = 0.02,
) {
  gain.setValueAtTime(0.0001, start);
  gain.exponentialRampToValueAtTime(peak, start + attack);
  gain.setValueAtTime(peak, start + duration);
  gain.exponentialRampToValueAtTime(0.0001, start + duration + release);
}

export type ChordPlaybackNote = {
  midi: number;
  startOffset: number;
  duration: number;
  detune: number;
  levelScale: number;
};

const randomBetween = (random: () => number, minimum: number, maximum: number) =>
  minimum + (maximum - minimum) * random();

export function createChordPlaybackPlan(
  midiNotes: number[],
  random: () => number = Math.random,
  durationSeconds?: number,
): ChordPlaybackNote[] {
  return midiNotes.map((midi, index) => ({
    midi,
    startOffset: Math.max(
      0,
      index * 0.006 + randomBetween(random, -0.004, 0.004),
    ),
    duration: durationSeconds ?? randomBetween(random, 3, 4),
    detune: (index % 2 === 0 ? -2 : 2) + randomBetween(random, -1.2, 1.2),
    levelScale: randomBetween(random, 0.96, 1.04),
  }));
}

const nearestSampleMidi = (midi: number) => {
  let nearest = SAMPLE_POINTS[0][1];
  for (const [, sampleMidi] of SAMPLE_POINTS) {
    if (Math.abs(sampleMidi - midi) < Math.abs(nearest - midi)) nearest = sampleMidi;
  }
  return nearest;
};

const sampleUrl = (midi: number) => {
  const point = SAMPLE_POINTS.find(([, sampleMidi]) => sampleMidi === midi);
  if (!point) throw new Error(`No piano sample for MIDI ${midi}`);
  return `${SAMPLE_BASE_URL}${point[0]}.mp3`;
};

export const loadPianoSample = async (
  context: BaseAudioContext,
  midi: number,
) => {
  const sampleMidi = nearestSampleMidi(midi);
  let pending = sampleCache.get(sampleMidi);
  if (!pending) {
    logAppEvent('audio.sample.requested', { sampleMidi });
    pending = fetch(sampleUrl(sampleMidi))
      .then((response) => {
        if (!response.ok) {
          logAppEvent('audio.sample.failed', { sampleMidi, status: response.status }, 'warn');
          throw new Error(`Piano sample request failed: ${response.status}`);
        }
        logAppEvent('audio.sample.received', { sampleMidi, status: response.status });
        return response.arrayBuffer();
      })
      .then((data) => context.decodeAudioData(data));
    sampleCache.set(sampleMidi, pending);
  }
  return { buffer: await pending, sampleMidi };
};

const createRoomImpulse = (context: BaseAudioContext, duration = 1.2) => {
  const length = Math.floor(context.sampleRate * duration);
  const impulse = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let index = 0; index < length; index += 1) {
      data[index] = (Math.random() * 2 - 1) * (1 - index / length) ** 2;
    }
  }
  return impulse;
};

const stopActivePlayback = (reason: 'replaced' | 'requested' = 'replaced') => {
  if (!activePlayback) return;
  const now = activePlayback.context.currentTime;
  logAppEvent('audio.playback.stopped', { reason, sourceCount: activePlayback.sources.length });
  activePlayback.masters.forEach((master) => {
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(Math.max(master.gain.value, 0.0001), now);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
  });
  activePlayback.sources.forEach((source) => {
    try {
      source.stop(now + 0.08);
    } catch {
      // Sources that already ended do not need another stop call.
    }
  });
  activePlayback = null;
};

export const stopPianoPlayback = () => {
  ++playbackRequest;
  if (activePlayback) stopActivePlayback('requested');
};

export async function playSampledChord(
  context: AudioContext,
  midiNotes: number[],
  durationSeconds?: number,
  overlap = false,
) {
  if (!midiNotes.length) return;
  const request = overlap ? playbackRequest : ++playbackRequest;
  await context.resume();
  if (request !== playbackRequest) return;
  if (!overlap) stopActivePlayback();
  const compressor = context.createDynamicsCompressor();
  compressor.threshold.value = -18;
  compressor.knee.value = 18;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.25;
  const dry = context.createGain();
  const reverb = context.createConvolver();
  const wet = context.createGain();
  dry.gain.value = 0.82;
  wet.gain.value = 0.16;
  reverb.buffer = createRoomImpulse(context);
  dry.connect(compressor);
  reverb.connect(wet).connect(compressor);
  compressor.connect(context.destination);

  const level = 0.34 / Math.sqrt(midiNotes.length);
  const plan = createChordPlaybackPlan(midiNotes, Math.random, durationSeconds);
  const samples = await Promise.all(plan.map(({ midi }) => loadPianoSample(context, midi)));
  if (request !== playbackRequest) {
    logAppEvent('audio.playback.cancelled', { reason: 'superseded', route: 'sampled' });
    return;
  }
  await context.resume();
  const now = context.currentTime;
  const master = context.createGain();
  master.gain.value = 0.82;
  master.connect(compressor);
  dry.disconnect(compressor);
  dry.connect(master);
  wet.disconnect(compressor);
  wet.connect(master);
  const sources: AudioScheduledSourceNode[] = [];
  if (!activePlayback || activePlayback.context !== context) activePlayback = { context, masters: [], sources: [] };
  activePlayback.masters.push(master);
  logAppEvent('audio.playback.started', { route: 'sampled', noteCount: plan.length, durationSeconds: durationSeconds ?? null, overlap });
  samples.forEach(({ buffer, sampleMidi }, index) => {
    const note = plan[index];
    if (!note) return;
    const source = context.createBufferSource();
    const envelope = context.createGain();
    const pan = context.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = 2 ** ((note.midi - sampleMidi) / 12);
    source.detune.value = note.detune;
    pan.pan.value = midiNotes.length === 1 ? 0 : (index / (midiNotes.length - 1)) * 0.5 - 0.25;
    const start = now + note.startOffset;
    scheduleChordNoteEnvelope(envelope.gain, start, note.duration, level * note.levelScale, 0.25, 0.012);
    source.connect(envelope).connect(pan).connect(dry);
    pan.connect(reverb);
    source.start(start);
    source.stop(start + note.duration + 0.55);
    sources.push(source);

    // Piano samples decay naturally; a quiet held tone bridges long authored durations.
    const sustainDelay = Math.min(0.5, note.duration * 0.25);
    if (note.duration > sustainDelay + 0.05) {
      const sustain = context.createOscillator();
      const sustainEnvelope = context.createGain();
      sustain.type = 'triangle';
      sustain.frequency.value = 440 * 2 ** ((note.midi - 69) / 12);
      sustain.detune.value = note.detune;
      scheduleChordNoteEnvelope(
        sustainEnvelope.gain,
        start + sustainDelay,
        note.duration - sustainDelay,
        0.04 / Math.sqrt(midiNotes.length),
        0.2,
        Math.min(0.5, (note.duration - sustainDelay) * 0.5),
      );
      sustain.connect(sustainEnvelope).connect(dry);
      sustain.start(start + sustainDelay);
      sustain.stop(start + note.duration + 0.25);
      sources.push(sustain);
    }
  });
  activePlayback?.sources.push(...sources);
}

export async function playFallbackChord(context: AudioContext, midiNotes: number[], durationSeconds?: number, overlap = false) {
  if (!midiNotes.length) return;
  const request = overlap ? playbackRequest : ++playbackRequest;
  await context.resume();
  if (request !== playbackRequest) return;
  if (!overlap) stopActivePlayback();
  const now = context.currentTime;
  const plan = createChordPlaybackPlan(midiNotes, Math.random, durationSeconds);
  const master = context.createGain();
  master.gain.value = 0.18 / Math.sqrt(midiNotes.length);
  master.connect(context.destination);
  const sources: AudioScheduledSourceNode[] = [];
  if (!activePlayback || activePlayback.context !== context) activePlayback = { context, masters: [], sources: [] };
  activePlayback.masters.push(master);
  logAppEvent('audio.playback.started', { route: 'fallback', noteCount: plan.length, durationSeconds: durationSeconds ?? null, overlap });
  plan.forEach((note) => {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 440 * 2 ** ((note.midi - 69) / 12);
    oscillator.detune.value = note.detune;
    const start = now + note.startOffset;
    scheduleChordNoteEnvelope(envelope.gain, start, note.duration, note.levelScale, 0.25);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(start + note.duration + 0.55);
    sources.push(oscillator);
  });
  activePlayback?.sources.push(...sources);
}

export async function playFallbackSequence(
  context: AudioContext,
  notes: readonly { pitch: number; start: number; duration: number }[],
) {
  if (!notes.length) return;
  const request = ++playbackRequest;
  await context.resume();
  if (request !== playbackRequest) return;
  stopActivePlayback();
  const now = context.currentTime;
  const master = context.createGain();
  master.gain.value = 0.18;
  master.connect(context.destination);
  const sources: AudioScheduledSourceNode[] = [];
  activePlayback = { context, masters: [master], sources };
  logAppEvent('audio.playback.started', { route: 'fallback-sequence', noteCount: notes.length });
  notes.forEach((note) => {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.value = 440 * 2 ** ((note.pitch - 69) / 12);
    const start = now + note.start / 1000;
    const end = start + note.duration / 1000;
    scheduleChordNoteEnvelope(envelope.gain, start, note.duration / 1000, 0.22, 0.04, 0.01);
    oscillator.connect(envelope).connect(master);
    oscillator.start(start);
    oscillator.stop(end + 0.06);
    sources.push(oscillator);
  });
}
import { logAppEvent } from './app-logger.ts';
