export const VOICE_ACTIVITY_THRESHOLD = 0.015;

export const isOpenAiTranscriptionEnabled = (setting: unknown) => setting !== false;

export const isVoiceActive = (
  samples: ArrayLike<number>,
  threshold = VOICE_ACTIVITY_THRESHOLD,
) => {
  if (!samples.length) return false;
  let energy = 0;
  for (let index = 0; index < samples.length; index += 1)
    energy += (samples[index] ?? 0) ** 2;
  return Math.sqrt(energy / samples.length) >= threshold;
};

export const canCaptureVoice = (_midiActive: boolean, voiceActive: boolean) =>
  voiceActive;
