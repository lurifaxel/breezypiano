export type VoiceRecordingFormat = { mimeType: string; extension: string };

const recordingFormats: VoiceRecordingFormat[] = [
  { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
  { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
  { mimeType: 'audio/mp4', extension: 'm4a' },
  { mimeType: 'audio/wav', extension: 'wav' },
];

export const chooseVoiceRecordingFormat = (isSupported: (mimeType: string) => boolean): VoiceRecordingFormat => recordingFormats.find(({ mimeType }) => isSupported(mimeType)) ?? { mimeType: '', extension: 'webm' };
