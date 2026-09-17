'use client';

import type { NoteTimelineNote } from '@/lib/song-note-timeline';

type SongClassicalNotationProps = {
  notes: NoteTimelineNote[];
  bpm?: number;
  playedNotes?: number[];
  heldNotes?: number[];
};

const pitchNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const letterSteps = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const beatWidth = 72;
const lineGap = 12;
const staffTop = 54;
const staffBottom = 166;
const midiName = (midi: number) => pitchNames[((midi % 12) + 12) % 12]!;
const staffStep = (midi: number, hand: 'left' | 'right') => {
  const octave = Math.floor(midi / 12) - 1;
  const diatonic = octave * 7 + letterSteps[((midi % 12) + 12) % 12]!;
  const reference = hand === 'right' ? 4 * 7 + 2 : 2 * 7 + 4;
  return diatonic - reference;
};

const noteY = (midi: number, hand: 'left' | 'right') => (hand === 'right' ? 102 : 214) - staffStep(midi, hand) * (lineGap / 2);

const noteDuration = (durationMs: number, beatMs: number) => {
  const beats = durationMs / beatMs;
  if (beats >= 3.5) return 'whole';
  if (beats >= 1.5) return 'half';
  return 'quarter';
};

export function SongClassicalNotation({ notes, bpm = 100, playedNotes = [], heldNotes = [] }: SongClassicalNotationProps) {
  const beatMs = 60000 / Math.max(40, bpm);
  const totalBeats = Math.max(4, ...notes.map((note) => (note.start + note.duration) / beatMs));
  const measureCount = Math.ceil(totalBeats / 4);
  const width = Math.max(680, 96 + measureCount * beatWidth * 4);
  const isHighlighted = (pitch: number) => playedNotes.includes(pitch) || heldNotes.includes(pitch);

  return <div data-testid="song-classical-notation" aria-label="Classical piano notation" className="overflow-x-auto rounded-xl border border-amber-300/20 bg-[#11100e] p-3">
    <svg aria-label="Classical piano notation in 4/4" width={width} height={270} viewBox={`0 0 ${width} 270`} className="min-w-full">
      <rect width={width} height="270" rx="12" fill="rgba(255,255,255,.015)" />
      <text x="18" y="30" fill="rgba(253,230,138,.8)" fontSize="12" fontFamily="ui-monospace, monospace">4/4</text>
      <text x="34" y="96" fill="rgba(245,158,11,.9)" fontSize="42" fontFamily="serif">𝄞</text>
      <text x="34" y="208" fill="rgba(45,212,191,.9)" fontSize="38" fontFamily="serif">𝄢</text>
      {[staffTop, staffTop + lineGap, staffTop + lineGap * 2, staffTop + lineGap * 3, staffTop + lineGap * 4, staffBottom, staffBottom + lineGap, staffBottom + lineGap * 2, staffBottom + lineGap * 3, staffBottom + lineGap * 4].map((y) => <line key={y} x1="84" x2={width - 18} y1={y} y2={y} stroke="rgba(231,229,228,.38)" strokeWidth="1" />)}
      {Array.from({ length: measureCount + 1 }, (_, index) => {
        const x = 84 + index * beatWidth * 4;
        return <line key={`bar-${index}`} x1={x} x2={x} y1={staffTop} y2={staffBottom + lineGap * 4} stroke="rgba(231,229,228,.24)" strokeWidth={index === 0 || index === measureCount ? 2 : 1} />;
      })}
      {notes.map((note, index) => {
        const hand = note.pitch < 60 ? 'left' : 'right';
        const x = 84 + (note.start / beatMs) * beatWidth;
        const y = noteY(note.pitch, hand);
        const highlighted = isHighlighted(note.pitch);
        const duration = noteDuration(note.duration, beatMs);
        const stemUp = y > (hand === 'right' ? 102 : 214);
        return <g key={`${note.pitch}-${note.start}-${index}`} data-hand={hand} data-highlighted={highlighted ? 'true' : 'false'} aria-label={`${midiName(note.pitch)} ${hand} hand`}>
          {midiName(note.pitch).includes('#') ? <text x={x - 15} y={y + 5} fill={highlighted ? '#fde68a' : '#c4b5fd'} fontSize="14">♯</text> : null}
          <ellipse cx={x} cy={y} rx="8" ry="5.5" transform={`rotate(-18 ${x} ${y})`} fill={highlighted ? '#fef3c7' : hand === 'left' ? '#67e8f9' : '#fbbf24'} stroke={highlighted ? '#f59e0b' : 'none'} strokeWidth="3" />
          {duration !== 'whole' ? <line x1={x + (stemUp ? 7 : -7)} x2={x + (stemUp ? 7 : -7)} y1={y} y2={y + (stemUp ? -34 : 34)} stroke={highlighted ? '#fef3c7' : '#e7e5e4'} strokeWidth="2" /> : null}
          {duration === 'half' ? <ellipse cx={x} cy={y} rx="5" ry="3" fill="#11100e" transform={`rotate(-18 ${x} ${y})`} /> : null}
        </g>;
      })}
    </svg>
  </div>;
}
