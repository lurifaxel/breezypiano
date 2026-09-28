export const VOICE_ACTIVITY_THRESHOLD = 0.015;

const MINIMUM_SPEECH_RMS = 0.0002;
const NOISE_MULTIPLIER = 2.5;
const NOISE_SAMPLE_COUNT = 6;

export const isOpenAiTranscriptionEnabled = (setting: unknown) => setting !== false;

export const getAudioRms = (samples: ArrayLike<number>) => {
  if (!samples.length) return 0;
  let energy = 0;
  for (let index = 0; index < samples.length; index += 1)
    energy += (samples[index] ?? 0) ** 2;
  return Math.sqrt(energy / samples.length);
};

export const getMicInputLevel = (samples: ArrayLike<number>) =>
  Math.round(Math.min(1, getAudioRms(samples) / 0.08) * 1000) / 1000;

export const isVoiceActive = (
  samples: ArrayLike<number>,
  threshold = VOICE_ACTIVITY_THRESHOLD,
) => getAudioRms(samples) >= threshold;

/** Learns the room's steady noise before deciding whether a frame is speech. */
export const createVoiceActivityDetector = () => {
  const noiseFrames: number[] = [];

  return {
    isSpeech(samples: ArrayLike<number>) {
      const rms = getAudioRms(samples);
      if (rms >= VOICE_ACTIVITY_THRESHOLD) return true;
      if (noiseFrames.length < NOISE_SAMPLE_COUNT) {
        noiseFrames.push(rms);
        return false;
      }

      const sortedNoise = [...noiseFrames].sort((left, right) => left - right);
      const noiseFloor = sortedNoise[Math.floor(sortedNoise.length * 0.2)] ?? 0;
      const isSpeech = rms >= Math.max(MINIMUM_SPEECH_RMS, noiseFloor * NOISE_MULTIPLIER);
      if (!isSpeech) {
        noiseFrames.shift();
        noiseFrames.push(rms);
      }
      return isSpeech;
    },
  };
};

export const canCaptureVoice = (_midiActive: boolean, voiceActive: boolean) =>
  voiceActive;
