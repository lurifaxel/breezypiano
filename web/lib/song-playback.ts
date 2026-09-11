export const DEFAULT_SONG_BPM = 100;
export const SONG_BPM_MIN = 40;
export const SONG_BPM_MAX = 240;

export type GuideChordMode = 'chord' | 'sequence';

export function guideChordMode(mode: GuideChordMode | undefined, sequenceLength: number): GuideChordMode {
  return mode ?? (sequenceLength > 0 ? 'sequence' : 'chord');
}

export function normalizeSongBpm(value: unknown): number {
  const bpm = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : DEFAULT_SONG_BPM;
  return Math.min(SONG_BPM_MAX, Math.max(SONG_BPM_MIN, bpm));
}

export function metronomeBeat(index: number): { beat: number; accented: boolean } {
  const beat = ((index % 4) + 4) % 4 + 1;
  return { beat, accented: beat === 1 || beat === 3 };
}
