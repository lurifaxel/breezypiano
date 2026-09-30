export const VOICE_ACTIVITY_THRESHOLD = 0.015;

const MINIMUM_SPEECH_RMS = 0.0002;
const NOISE_MULTIPLIER = 2.5;
const NOISE_SAMPLE_COUNT = 6;
const MINIMUM_SPEECH_DURATION_MS = 200;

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
export const createVoiceActivityDetector = (sampleRate = 16_000) => {
  const noiseFrames: number[] = [];
  let candidateSpeechDurationMs = 0;
  let speechCandidate = false;

  return {
    get speechCandidate() { return speechCandidate; },
    isSpeech(samples: ArrayLike<number>) {
      const rms = getAudioRms(samples);
      if (rms >= VOICE_ACTIVITY_THRESHOLD) {
        candidateSpeechDurationMs = MINIMUM_SPEECH_DURATION_MS;
        speechCandidate = true;
        return true;
      }
      if (noiseFrames.length < NOISE_SAMPLE_COUNT) {
        noiseFrames.push(rms);
        speechCandidate = false;
        return false;
      }

      const sortedNoise = [...noiseFrames].sort((left, right) => left - right);
      const noiseFloor = sortedNoise[Math.floor(sortedNoise.length * 0.2)] ?? 0;
      if (rms >= Math.max(MINIMUM_SPEECH_RMS, noiseFloor * NOISE_MULTIPLIER)) {
        candidateSpeechDurationMs += (samples.length / sampleRate) * 1000;
        speechCandidate = true;
        return candidateSpeechDurationMs >= MINIMUM_SPEECH_DURATION_MS;
      }
      candidateSpeechDurationMs = 0;
      speechCandidate = false;
      noiseFrames.shift();
      noiseFrames.push(rms);
      return false;
    },
  };
};

export const canCaptureVoice = (_midiActive: boolean, voiceActive: boolean) =>
  voiceActive;

export const transcriptionFailureLogContext = ({
  stage,
  status,
  audioBytes,
  audioType,
  durationMs,
  errorName,
  responseError,
}: {
  stage: string;
  status?: number;
  audioBytes?: number;
  audioType?: string;
  durationMs?: number;
  errorName?: string;
  responseError?: string;
}) => {
  const standard = {
    provider: 'openai',
    stage,
    ...(status === undefined ? {} : { status }),
    ...(audioBytes === undefined ? {} : { audioBytes }),
    ...(audioType === undefined ? {} : { audioType }),
    ...(durationMs === undefined ? {} : { durationMs }),
    ...(errorName === undefined ? {} : { errorName }),
  };
  return {
    standard,
    local: { ...standard, ...(responseError ? { responseError: responseError.slice(0, 500) } : {}) },
  };
};
