export const transcriptionProviders = ['openai', 'voxtral', 'browser'] as const;
export type TranscriptionProvider = typeof transcriptionProviders[number];

export const resolveTranscriptionProvider = (value: unknown, legacyEnabled?: boolean): TranscriptionProvider => {
  if (transcriptionProviders.includes(value as TranscriptionProvider)) return value as TranscriptionProvider;
  return legacyEnabled === false ? 'browser' : 'openai';
};

const normalize = (text: string) => text.toLocaleLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);

const editDistance = (expected: string[], actual: string[]) => {
  let previous = Array.from({ length: actual.length + 1 }, (_, index) => index);
  for (let row = 1; row <= expected.length; row += 1) {
    const current = [row];
    for (let column = 1; column <= actual.length; column += 1) {
      current[column] = Math.min(current[column - 1] + 1, previous[column] + 1,
        previous[column - 1] + (expected[row - 1] === actual[column - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[actual.length];
};

export const transcriptionErrorRates = (reference: string, transcript: string) => {
  const referenceWords = normalize(reference);
  const transcriptWords = normalize(transcript);
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  const referenceCharacters = Array.from(segmenter.segment(referenceWords.join('')), ({ segment }) => segment);
  const transcriptCharacters = Array.from(segmenter.segment(transcriptWords.join('')), ({ segment }) => segment);
  return {
    wer: editDistance(referenceWords, transcriptWords) / Math.max(referenceWords.length, 1),
    cer: editDistance(referenceCharacters, transcriptCharacters) / Math.max(referenceCharacters.length, 1),
  };
};
