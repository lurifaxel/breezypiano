const pitchNames = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

export const visibleKeyboardNoteLabel = (midi: number) => {
  const pitchName = pitchNames[((midi % 12) + 12) % 12];
  return pitchName === 'C' ? `${pitchName}${Math.floor(midi / 12) - 1}` : pitchName;
};

export const scientificToneLabel = (midi: number) => `${pitchNames[((midi % 12) + 12) % 12]!.toLowerCase()}${Math.floor(midi / 12) - 1}`;
