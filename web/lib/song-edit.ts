import { parseChord } from './chords.ts';

type ProgressionChord = { name: string; repeats?: number };
export type SongChordLocation = { songId: string; sectionId: string; chordIndex: number };
export type LyricChordPlacement = { index: number; chord: string };

export const removeChordRowBreak = (breaks: readonly number[], chordIndex: number) => breaks
  .filter((index) => index !== chordIndex)
  .map((index) => index > chordIndex ? index - 1 : index);

export const insertChordRowBreak = (breaks: readonly number[], chordIndex: number) => [...new Set([...breaks, chordIndex])].sort((a, b) => a - b);

export const reorderChordRowBreaks = (
  breaks: readonly number[],
  order: readonly number[],
  movedIndex: number,
  targetIndex: number,
  movedIndexes: readonly number[] = [movedIndex],
) => {
  const rowAt = (index: number) => breaks.filter((rowBreak) => rowBreak <= index).length;
  const rows = order.map((oldIndex) => movedIndexes.includes(oldIndex) ? rowAt(targetIndex) : rowAt(oldIndex));
  return rows.flatMap((row, index) => index === 0 ? row > 0 ? [0] : [] : row !== rows[index - 1] ? [index] : []);
};

export const adjustLyricChordPlacements = (
  previousText: string,
  nextText: string,
  placements: readonly LyricChordPlacement[],
) => {
  let prefix = 0;
  while (prefix < previousText.length && prefix < nextText.length && previousText[prefix] === nextText[prefix]) prefix += 1;
  let previousSuffix = previousText.length;
  let nextSuffix = nextText.length;
  while (previousSuffix > prefix && nextSuffix > prefix && previousText[previousSuffix - 1] === nextText[nextSuffix - 1]) {
    previousSuffix -= 1;
    nextSuffix -= 1;
  }
  const delta = (nextSuffix - prefix) - (previousSuffix - prefix);
  return placements.map((placement) => ({
    ...placement,
    index: placement.index < prefix ? placement.index : placement.index >= previousSuffix ? placement.index + delta : prefix,
  })).filter((placement) => placement.index >= 0 && placement.index <= nextText.length);
};

export const songChordSelectionAfterClick = (
  _current: SongChordLocation | null,
  clicked: SongChordLocation,
) => clicked;

export const songChordEditName = (parsedName: string | null | undefined) =>
  parsedName?.trim() || '?';

const parseProgression = (progression: string): ProgressionChord[] => {
  const tokens = progression.replace(/[×✕]/g, 'x').split(/[\s,|]+/).filter(Boolean);
  const chords: ProgressionChord[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.toLowerCase() === 'x') {
      const repeats = Number(tokens[index + 1]);
      if (chords.length && Number.isFinite(repeats)) {
        chords[chords.length - 1] = { ...chords.at(-1)!, repeats };
        index += 1;
      }
      continue;
    }
    const compact = token.match(/^(.*?)x(\d+)$/i);
    if (compact && !compact[1]) {
      const repeats = Number(compact[2]);
      if (chords.length && Number.isFinite(repeats)) chords[chords.length - 1] = { ...chords.at(-1)!, repeats };
      continue;
    }
    const parsed = parseChord(compact?.[1] ?? token);
    if (parsed) chords.push({ name: parsed.name, repeats: compact ? Number(compact[2]) : undefined });
    else if ((compact?.[1] ?? token) === '?') chords.push({ name: '?', repeats: compact ? Number(compact[2]) : undefined });
  }
  return chords;
};

export const progressionChordCount = (progression?: string) => progression ? parseProgression(progression).length : 0;

const serializeProgression = (chords: ProgressionChord[]) =>
  chords.map((chord) => `${chord.name}${chord.repeats ? ` ×${chord.repeats}` : ''}`).join(' ');

export const replaceProgressionChord = (
  progression: string,
  chordIndex: number,
  nextName: string,
) => {
  const parsed = parseChord(nextName);
  const chords = parseProgression(progression);
  if (!chords[chordIndex]) return null;
  chords[chordIndex] = { ...chords[chordIndex], name: songChordEditName(parsed?.name) };
  return serializeProgression(chords);
};
