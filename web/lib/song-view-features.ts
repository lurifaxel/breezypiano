export type SongViewFeatures = {
  classicNotes: boolean;
  fallingNotes: boolean;
  sectionRepeatControls: boolean;
};

export const readSongViewFeatures = (env: Record<string, string | undefined>): SongViewFeatures => ({
  classicNotes: env.NEXT_PUBLIC_ENABLE_CLASSIC_NOTES === '1',
  fallingNotes: env.NEXT_PUBLIC_ENABLE_FALLING_NOTES === '1',
  sectionRepeatControls: env.NEXT_PUBLIC_ENABLE_SECTION_REPEAT_CONTROLS === '1',
});

export const songViewFeatures = readSongViewFeatures(process.env);

export const enabledSongViewModes = (features: SongViewFeatures): Array<'chords' | 'notes' | 'falling-notes'> => [
  'chords',
  ...(features.classicNotes ? ['notes' as const] : []),
  ...(features.fallingNotes ? ['falling-notes' as const] : []),
];

export const resolveSongViewMode = (mode: string | undefined, features: SongViewFeatures): 'chords' | 'notes' | 'falling-notes' => {
  if (mode === 'notes' && features.classicNotes) return 'notes';
  if (mode === 'falling-notes' && features.fallingNotes) return 'falling-notes';
  return 'chords';
};
