import { normalizeScoreDraft, validateScoreGraph, type ScoreGraph, type ScoreGraphDraft, type ScoreMeasure, type ScoreNote, type ScoreRest, type NormalizedScoreResult } from './score-graph.ts';

const escapeXml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
const durationType = (ticks: number, divisions: number) => {
  const beats = ticks / divisions;
  if (beats >= 4) return 'whole';
  if (beats >= 2) return 'half';
  if (beats >= 1) return 'quarter';
  if (beats >= 0.5) return 'eighth';
  return '16th';
};
const pitchXml = (note: ScoreNote) => `<pitch><step>${note.pitch.written.step}</step>${note.pitch.written.alter ? `<alter>${note.pitch.written.alter}</alter>` : ''}<octave>${note.pitch.written.octave}</octave></pitch>`;
const noteXml = (note: ScoreNote, divisions: number, chord: boolean) => `<note>${chord ? '<chord/>' : ''}${pitchXml(note)}<duration>${note.durationTicks}</duration><voice>${note.voiceId}</voice><type>${durationType(note.durationTicks, divisions)}</type><staff>${note.staffId.includes('left') ? 2 : 1}</staff></note>`;
const restXml = (rest: ScoreRest, divisions: number) => `<note><rest/><duration>${rest.durationTicks}</duration><voice>${rest.voiceId}</voice><type>${durationType(rest.durationTicks, divisions)}</type><staff>${rest.staffId.includes('left') ? 2 : 1}</staff></note>`;

const measureXml = (score: ScoreGraph, measure: ScoreMeasure, number: number) => {
  const notes = score.notes.filter((note) => note.sectionId === measure.sectionId && note.startTick >= measure.startTick && note.startTick < measure.startTick + measure.durationTicks).sort((a, b) => a.startTick - b.startTick || a.id.localeCompare(b.id));
  const rests = score.rests.filter((rest) => rest.sectionId === measure.sectionId && rest.startTick >= measure.startTick && rest.startTick < measure.startTick + measure.durationTicks);
  const content: string[] = [];
  if (number === 1) content.push(`<attributes><divisions>${score.ticksPerQuarter}</divisions><key><fifths>0</fifths><mode>major</mode></key><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>`);
  if (score.repeats.some((repeat) => repeat.startMeasureId === measure.id)) content.push('<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>');
  let lastStart = -1;
  for (const note of notes) {
    content.push(noteXml(note, score.ticksPerQuarter, note.startTick === lastStart));
    lastStart = note.startTick;
  }
  for (const rest of rests) content.push(restXml(rest, score.ticksPerQuarter));
  if (score.repeats.some((repeat) => repeat.endMeasureId === measure.id)) content.push('<barline location="right"><bar-style>light-heavy</bar-style><repeat direction="backward"/></barline>');
  return `<measure number="${number}">${content.join('')}</measure>`;
};

export const scoreToMusicXml = (score: ScoreGraph) => {
  const measures = score.measures.map((measure, index) => measureXml(score, measure, index + 1)).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${escapeXml(score.title)}</work-title></work><part-list><score-part id="P1"><part-name>${escapeXml(score.title || 'Piano')}</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
};

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1];
const blocks = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)</${name}>`, 'g'))].map((match) => match[1]!);
const xmlPitch = (noteXmlText: string) => {
  const step = tag(noteXmlText, 'step') as ScoreNote['pitch']['written']['step'] | undefined;
  const octave = Number(tag(noteXmlText, 'octave'));
  const alter = Number(tag(noteXmlText, 'alter') ?? 0);
  if (!step || !Number.isInteger(octave) || !Number.isInteger(alter)) return null;
  const base = ({ C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as Record<string, number>)[step];
  return { midi: (octave + 1) * 12 + base + alter, written: { step, octave, alter } };
};

/** Imports the supported MusicXML subset emitted by scoreToMusicXml. Unsupported XML is rejected. */
export const musicXmlToScore = (xml: string): NormalizedScoreResult => {
  if (!xml.includes('<score-partwise') || !xml.includes('version="4.0"')) return { ok: false, errors: [{ path: 'xml', message: 'expected MusicXML 4.0 score-partwise document' }] };
  const title = tag(xml, 'work-title') ?? 'Imported score';
  const notes: ScoreGraphDraft['notes'] = [];
  const rests: ScoreRest[] = [];
  const measures = blocks(xml, 'measure');
  let noteId = 1;
  let restId = 1;
  const repeatStarts: number[] = [];
  const repeatEnds: number[] = [];
  measures.forEach((measureXmlText, measureIndex) => {
    if (measureXmlText.includes('<repeat direction="forward"')) repeatStarts.push(measureIndex);
    if (measureXmlText.includes('<repeat direction="backward"')) repeatEnds.push(measureIndex);
    const divisions = Number(tag(measureXmlText, 'divisions') ?? 960);
    const cursors = new Map<number, number>();
    let previousStart = -1;
    for (const noteXmlText of blocks(measureXmlText, 'note')) {
      const staff = Number(tag(noteXmlText, 'staff') ?? 1);
      const hand = staff === 2 ? 'left' as const : 'right' as const;
      const duration = Number(tag(noteXmlText, 'duration'));
      if (!Number.isInteger(duration) || duration <= 0 || !Number.isInteger(divisions) || divisions <= 0) continue;
      const startTick = measureIndex * 3840 + (noteXmlText.includes('<chord/>') ? previousStart : cursors.get(staff) ?? 0);
      if (noteXmlText.includes('<rest/>')) {
        rests.push({ id: `rest-${restId++}`, sectionId: 'musicxml', startTick, durationTicks: Math.round(duration * 960 / divisions), staffId: hand === 'left' ? 'staff-left-musicxml' : 'staff-right-musicxml', voiceId: hand === 'left' ? 'voice-left-musicxml' : 'voice-right-musicxml' });
      } else {
        const pitch = xmlPitch(noteXmlText);
        if (pitch) notes.push({ id: `note-${noteId++}`, pitch: pitch.midi, startTick, durationTicks: Math.max(1, Math.round(duration * 960 / divisions)), hand });
      }
      previousStart = startTick;
      if (!noteXmlText.includes('<chord/>')) cursors.set(staff, (cursors.get(staff) ?? 0) + Math.round(duration * 960 / divisions));
    }
  });
  const repeats = repeatStarts.map((startMeasureIndex, index) => {
    const endMeasureIndex = repeatEnds[index];
    return endMeasureIndex === undefined ? null : { id: `repeat-${index + 1}`, startMeasureId: `musicxml-measure-${startMeasureIndex + 1}`, endMeasureId: `musicxml-measure-${endMeasureIndex + 1}`, times: 2 };
  }).filter((repeat): repeat is NonNullable<typeof repeat> => Boolean(repeat));
  const result = normalizeScoreDraft({ title, sections: [{ id: 'musicxml', name: 'Imported score', notes }], repeats });
  if (!result.ok) return result;
  const score = { ...result.value, rests };
  const errors = validateScoreGraph(score);
  return errors.length ? { ok: false, errors } : { ok: true, value: score };
};
