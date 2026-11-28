const normalize = (value) => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

const sectionKind = (name) => normalize(name)
  .replace(/(?:\s*\d+|\s+[ivx]+)\s*$/, '')
  .replace(/^vers$/, 'verse')
  .replace(/^refrang$/, 'chorus')
  .trim();

const chordsFor = (section) => String(section.progression ?? '')
  .replace(/[×✕]/g, 'x')
  .split(/[\s,|]+/)
  .filter((token) => token && !/^x\d*$/i.test(token))
  .map((token) => normalize(token.replace(/x\d+$/i, '')));

function hasRepeatedSequence(chords) {
  for (let length = 2; length <= chords.length / 2; length += 1) {
    for (let start = 0; start + length * 2 <= chords.length; start += 1) {
      const first = chords.slice(start, start + length);
      const second = chords.slice(start + length, start + length * 2);
      if (new Set(first).size > 1 && first.every((chord, index) => chord === second[index])) return true;
    }
  }
  return false;
}

function sectionFailures(section, index, seen) {
  const failures = [];
  const name = sectionKind(section?.name);
  const chords = chordsFor(section ?? {});
  if (!name || !chords.length) failures.push(`section ${index + 1} is empty`);
  const signature = `${name}:${chords.join('|')}`;
  if (seen.has(signature)) failures.push(`section ${index + 1} duplicates a section`);
  seen.add(signature);
  if (hasRepeatedSequence(chords)) failures.push(`section ${index + 1} repeats a chord sequence`);
  if ((section?.repeats ?? 1) !== 1 || section?.repeatRegions?.some((region) => region.times > 1)) {
    failures.push(`section ${index + 1} has playback repeats`);
  }
  return failures;
}

export function evaluateCompactSong(song, groupId) {
  const failures = [];
  if (normalize(song?.title) !== 'sand') failures.push('title must be Sand');
  if (normalize(song?.artist) !== 'molly sanden') failures.push('artist must be Molly Sandén');
  if (song?.groupId !== groupId) failures.push('group must match the requested group');
  const sections = Array.isArray(song?.sections) ? song.sections : [];
  const names = sections.map((section) => sectionKind(section?.name));
  if (!names.some((name) => /^verse\b/.test(name))) failures.push('verse section is missing');
  if (!names.some((name) => /^chorus\b/.test(name))) failures.push('chorus section is missing');
  if (sections.reduce((count, section) => count + chordsFor(section ?? {}).length, 0) > 64) failures.push('too many chord events for compact Sand');
  const seen = new Set();
  sections.forEach((section, index) => failures.push(...sectionFailures(section, index, seen)));
  return failures;
}
