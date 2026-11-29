import type { AiCreatedSongSection } from './ai-actions.ts';

type ChordToken = { value: string; index: number };

const sameLoop = (tokens: ChordToken[], start: number, length: number) => {
  const first = tokens.slice(start, start + length).map((token) => token.value.toLowerCase());
  const second = tokens.slice(start + length, start + length * 2);
  return new Set(first).size > 1 && first.every((chord, index) => chord === second[index].value.toLowerCase());
};

const findLoop = (tokens: ChordToken[]) => {
  for (let length = 2; length <= tokens.length / 2; length += 1) {
    for (let start = 0; start + length * 2 <= tokens.length; start += 1) {
      if (sameLoop(tokens, start, length)) return { start, length };
    }
  }
  return null;
};

const compactSection = (section: AiCreatedSongSection): AiCreatedSongSection => {
  if (!section.progression || section.noteEvents || section.lyrics || section.chordModes || section.midiSequences || section.chordGroups || section.repeatRegions?.length) return section;
  const parts = section.progression.trim().split(/\s+/);
  if (parts.some((part) => !/^[A-Ga-g][#♯b♭]?(?:[^\s|,]*)$/.test(part))) return section;
  const tokens = parts.map((value, index) => ({ value, index }));
  let loop = findLoop(tokens);
  while (loop) {
    tokens.splice(loop.start + loop.length, loop.length);
    loop = findLoop(tokens);
  }
  if (tokens.length === parts.length && (section.repeats ?? 1) === 1) return section;
  const breaks = section.chordRowBreaks?.map((index) => tokens.filter((token) => token.index < index).length)
    .filter((index, position, all) => index > 0 && index < tokens.length && all.indexOf(index) === position);
  return { ...section, progression: tokens.map((token) => token.value).join(' '), ...(breaks ? { chordRowBreaks: breaks } : {}), ...(section.repeats ? { repeats: 1 } : {}) };
};

export const compactAiSongSections = (sections: AiCreatedSongSection[]) => {
  const seen = new Set<string>();
  return sections.map(compactSection).filter((section) => {
    if (!section.progression || section.noteEvents || section.lyrics || section.chordModes || section.midiSequences || section.chordGroups || section.repeatRegions?.length) return true;
    const name = section.name.trim().toLowerCase().replace(/\s+(?:\d+|[ivx]+)$/i, '');
    const signature = `${name}:${section.progression.toLowerCase().trim().replace(/\s+/g, ' ')}`;
    if (seen.has(signature)) return false;
    seen.add(signature);
    return true;
  });
};
