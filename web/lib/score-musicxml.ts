import type { ScoreGraph, ScoreMeasure, ScoreNote, ScoreRest } from './score-graph.ts';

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
  let lastStart = -1;
  for (const note of notes) {
    content.push(noteXml(note, score.ticksPerQuarter, note.startTick === lastStart));
    lastStart = note.startTick;
  }
  for (const rest of rests) content.push(restXml(rest, score.ticksPerQuarter));
  return `<measure number="${number}">${content.join('')}</measure>`;
};

export const scoreToMusicXml = (score: ScoreGraph) => {
  const measures = score.measures.map((measure, index) => measureXml(score, measure, index + 1)).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><work><work-title>${escapeXml(score.title)}</work-title></work><part-list><score-part id="P1"><part-name>${escapeXml(score.title || 'Piano')}</part-name></score-part></part-list><part id="P1">${measures}</part></score-partwise>`;
};
