export const VOICE_CLIP_PRE_ROLL_MS = 150;
export const VOICE_CLIP_TAIL_MS = 150;
export const VOICE_CLIP_END_SILENCE_MS = 1_200;
export const VOICE_CLIP_MAX_DURATION_MS = 15_000;

export type VoiceClipEndReason = 'silence' | 'max_duration' | 'manual_stop';
export type VoiceAudioClip = { samples: Float32Array; reason: VoiceClipEndReason };

const concatenate = (frames: readonly Float32Array[], sampleCount: number) => {
  const result = new Float32Array(sampleCount);
  let destinationOffset = 0;
  for (const frame of frames) {
    const copyLength = Math.min(frame.length, sampleCount - destinationOffset);
    if (copyLength <= 0) break;
    result.set(frame.subarray(0, copyLength), destinationOffset);
    destinationOffset += copyLength;
  }
  return destinationOffset === sampleCount ? result : result.slice(0, destinationOffset);
};

const takeLastSamples = (frames: readonly Float32Array[], sampleCount: number) => {
  const total = frames.reduce((length, frame) => length + frame.length, 0);
  let skip = Math.max(0, total - sampleCount);
  const result: Float32Array[] = [];
  for (const frame of frames) {
    if (skip >= frame.length) {
      skip -= frame.length;
      continue;
    }
    result.push(frame.subarray(skip));
    skip = 0;
  }
  return concatenate(result, Math.min(total, sampleCount));
};

/** Keeps only a short in-memory lead-in while cutting upload clips around detected speech. */
export const createVoiceClipSegmenter = (sampleRate: number) => {
  const preRollSamples = Math.round(sampleRate * VOICE_CLIP_PRE_ROLL_MS / 1_000);
  const tailSamples = Math.round(sampleRate * VOICE_CLIP_TAIL_MS / 1_000);
  const endSilenceSamples = Math.round(sampleRate * VOICE_CLIP_END_SILENCE_MS / 1_000);
  const maxClipSamples = Math.round(sampleRate * VOICE_CLIP_MAX_DURATION_MS / 1_000);
  let history: Float32Array[] = [];
  let historyLength = 0;
  let candidateFrames: Float32Array[] | null = null;
  let candidateLength = 0;
  let activeFrames: Float32Array[] | null = null;
  let activeLength = 0;
  let lastSpeechEnd = 0;
  let continuingAfterLimit = false;

  const remember = (samples: Float32Array) => {
    history.push(samples.slice());
    historyLength += samples.length;
    if (historyLength <= preRollSamples) return;
    history = [takeLastSamples(history, preRollSamples)];
    historyLength = preRollSamples;
  };

  const startActive = () => {
    activeFrames = candidateFrames ?? [takeLastSamples(history, preRollSamples)];
    activeLength = candidateFrames ? candidateLength : preRollSamples;
    candidateFrames = null;
    candidateLength = 0;
    lastSpeechEnd = activeLength;
  };

  const makeClip = (frames: readonly Float32Array[], sampleCount: number, reason: VoiceClipEndReason): VoiceAudioClip => ({
    samples: concatenate(frames, sampleCount),
    reason,
  });

  const finishActive = (reason: VoiceClipEndReason) => {
    if (!activeFrames || lastSpeechEnd <= 0) return null;
    const length = Math.min(activeLength, lastSpeechEnd + tailSamples);
    const clip = makeClip(activeFrames, length, reason);
    activeFrames = null;
    activeLength = 0;
    lastSpeechEnd = 0;
    return clip;
  };

  return {
    get isRecording() { return activeFrames !== null; },
    push(samples: Float32Array, speechCandidate: boolean, speechDetected: boolean) {
      const clips: VoiceAudioClip[] = [];
      if (!activeFrames && continuingAfterLimit) {
        continuingAfterLimit = false;
        if (speechDetected) {
          activeFrames = [];
          activeLength = 0;
          lastSpeechEnd = 0;
        }
      }
      if (activeFrames) {
        let offset = 0;
        while (offset < samples.length && activeFrames) {
          const available = maxClipSamples - activeLength;
          const length = Math.min(available, samples.length - offset);
          const slice = samples.subarray(offset, offset + length);
          activeFrames.push(slice.slice());
          activeLength += slice.length;
          offset += slice.length;
          if (speechDetected) lastSpeechEnd = activeLength;

          if (activeLength >= maxClipSamples) {
            const clip = finishActive('max_duration');
            if (clip) clips.push(clip);
            continuingAfterLimit = speechDetected;
            if (speechDetected && offset < samples.length) {
              activeFrames = [samples.subarray(offset).slice()];
              activeLength = samples.length - offset;
              lastSpeechEnd = activeLength;
              continuingAfterLimit = false;
              offset = samples.length;
            }
          } else if (!speechDetected && activeLength - lastSpeechEnd >= endSilenceSamples) {
            const clip = finishActive('silence');
            if (clip) clips.push(clip);
          }
        }
      } else {
        if (speechCandidate) {
          if (!candidateFrames) {
            const preRoll = takeLastSamples(history, preRollSamples);
            candidateFrames = preRoll.length ? [preRoll] : [];
            candidateLength = preRoll.length;
          }
          candidateFrames.push(samples.slice());
          candidateLength += samples.length;
          if (speechDetected) startActive();
        } else {
          candidateFrames = null;
          candidateLength = 0;
        }
      }
      remember(samples);
      return clips;
    },
    finish() {
      candidateFrames = null;
      candidateLength = 0;
      return finishActive('manual_stop');
    },
  };
};

export const encodeMonoPcmWav = (samples: Float32Array, sampleRate: number) => {
  const bytesPerSample = 2;
  const dataLength = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index));
  };
  writeText(0, 'RIFF');
  view.setUint32(4, 36 + dataLength, true);
  writeText(8, 'WAVE');
  writeText(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, bytesPerSample * 8, true);
  writeText(36, 'data');
  view.setUint32(40, dataLength, true);
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index] ?? 0));
    view.setInt16(44 + index * bytesPerSample, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Blob([buffer], { type: 'audio/wav' });
};
