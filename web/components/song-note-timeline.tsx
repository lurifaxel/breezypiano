'use client';

import { buildSongNoteTimeline, type NoteTimelineSection, type NoteTimelineSong } from '@/lib/song-note-timeline';

type SongNoteTimelineProps = {
  song: NoteTimelineSong;
  section: NoteTimelineSection;
  playing?: boolean;
  guided?: boolean;
  playedNotes?: number[];
};

const pianoStart = 21;
const pianoEnd = 108;
const blackPitchClasses = new Set([1, 3, 6, 8, 10]);
const whiteKeyIndex = (pitch: number) => Array.from({ length: pitch - pianoStart + 1 }, (_, index) => pianoStart + index).filter((midi) => !blackPitchClasses.has(midi % 12)).length;
const fallingKeyGeometry = (pitch: number) => {
  const whiteKeys = 52;
  const black = blackPitchClasses.has(pitch % 12);
  const width = black ? (0.66 / whiteKeys) * 100 : (1 / whiteKeys) * 100;
  const left = black ? (whiteKeyIndex(pitch) - 0.33) / whiteKeys * 100 : (whiteKeyIndex(pitch) - 1) / whiteKeys * 100;
  return { left, width };
};

export function SongNoteTimeline({ song, section, playing = false, guided = false, playedNotes = [] }: SongNoteTimelineProps) {
  const notes = buildSongNoteTimeline({ ...song, sections: [section] });
  const duration = Math.max(1, ...notes.map((note) => note.start + note.duration));
  return <div className="mt-3 rounded-xl border border-teal-300/20 bg-zinc-950/70 p-3" data-testid="song-note-timeline" data-guided={guided ? 'true' : 'false'}>
    <div className="relative h-64 overflow-hidden rounded-lg border border-white/10 bg-[linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:100%_32px]">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-amber-300/20 via-teal-300/10 to-transparent" aria-hidden="true" />
      {notes.map((note, index) => { const geometry = fallingKeyGeometry(Math.max(pianoStart, Math.min(pianoEnd, note.pitch))); const active = playedNotes.includes(note.pitch); return <span key={note.id ?? `${note.pitch}-${note.start}-${index}`} aria-label={`Note ${pitchLabel(note.pitch)}`} className={`absolute top-0 overflow-hidden rounded-full border text-center text-[9px] font-medium leading-5 text-zinc-950 shadow-[0_0_14px_rgb(45_212_191/30%)] ${note.hand === 'left' ? 'border-teal-100/80 bg-gradient-to-b from-teal-100 via-cyan-300 to-teal-500' : 'border-amber-100/80 bg-gradient-to-b from-amber-100 via-yellow-300 to-amber-500'} ${active ? 'brightness-150 shadow-[0_0_22px_rgb(253_224_71/80%)]' : ''} ${playing ? 'animate-[note-fall_linear_infinite]' : ''}`} style={{ left: `${geometry.left}%`, width: `${geometry.width}%`, minWidth: '8px', height: `${Math.max(14, (note.duration / duration) * 240)}px`, top: playing ? '0px' : `${(note.start / duration) * 240}px`, animationDuration: `${Math.max(1200, duration)}ms`, animationDelay: playing ? `${-note.start}ms` : '0ms' }}>{pitchLabel(note.pitch)}</span>; })}
    </div>
  </div>;
}

const pitchLabel = (pitch: number) => {
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  return `${names[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
};

export function SongStaffNotation({ song, section, guided = false, playedNotes = [] }: SongNoteTimelineProps) {
  const notes = buildSongNoteTimeline({ ...song, sections: [section] });
  const duration = Math.max(1, ...notes.map((note) => note.start + note.duration));
  return <div className="mt-3 overflow-x-auto rounded-xl border border-amber-300/20 bg-[#17130e] p-3" data-testid="song-staff-notation" data-guided={guided ? 'true' : 'false'}>
    <div className="relative h-44 min-w-[34rem] overflow-hidden rounded-lg border border-white/10 bg-[#211b14] px-3">
      <div className="absolute inset-x-3 top-1/2 h-20 -translate-y-1/2 bg-[linear-gradient(to_bottom,transparent_0,transparent_19px,rgba(245,158,11,.28)_20px,transparent_21px,transparent_39px,rgba(245,158,11,.28)_40px,transparent_41px,transparent_59px,rgba(245,158,11,.28)_60px,transparent_61px,transparent_79px,rgba(245,158,11,.28)_80px)]" aria-hidden="true" />
      {notes.map((note) => {
        const left = 2 + (note.start / duration) * 94;
        const top = Math.max(12, Math.min(132, 92 - (note.pitch - 60) * 3.5));
        const active = playedNotes.includes(note.pitch);
        return <span key={note.id ?? `${note.pitch}-${note.start}`} aria-label={`Note ${pitchLabel(note.pitch)}`} className={`absolute h-3.5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-[50%] border ${active ? 'border-amber-100 bg-amber-200 shadow-[0_0_16px_rgb(253_224_71/85%)]' : 'border-amber-200/80 bg-amber-300/80'} ${note.hand === 'left' ? 'rotate-[-12deg]' : 'rotate-[12deg]'}`} style={{ left: `${left}%`, top: `${top}px` }}><span className="absolute bottom-1/2 left-1/2 h-8 w-px -translate-y-full bg-amber-100/70" aria-hidden="true" /></span>;
      })}
    </div>
  </div>;
}
