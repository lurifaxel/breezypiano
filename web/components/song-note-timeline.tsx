'use client';

import { buildSongNoteTimeline, type NoteTimelineSection, type NoteTimelineSong } from '@/lib/song-note-timeline';
import { visibleKeyboardNoteLabel } from '@/lib/keyboard-labels';

type SongNoteTimelineProps = {
  song: NoteTimelineSong;
  section: NoteTimelineSection;
  playing?: boolean;
  guided?: boolean;
  playedNotes?: number[];
};

export function SongNoteTimeline({ song, section, playing = false, guided = false, playedNotes = [] }: SongNoteTimelineProps) {
  const notes = buildSongNoteTimeline({ ...song, sections: [section] });
  const duration = Math.max(1, ...notes.map((note) => note.start + note.duration));
  const whiteCount = 52;
  const whiteIndex = (pitch: number) => Math.max(0, Math.min(whiteCount - 1, Array.from({ length: pitch - 21 + 1 }, (_, index) => 21 + index).filter((midi) => ![1, 3, 6, 8, 10].includes(midi % 12)).length - (pitch % 12 === 0 ? 1 : 0)));
  const isBlack = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
  const noteLeft = (pitch: number) => `${((whiteIndex(pitch) + (isBlack(pitch) ? 0.5 : 0.17)) / whiteCount) * 100}%`;
  const noteWidth = `${(0.66 / whiteCount) * 100}%`;
  return <div className="mt-3 rounded-xl border border-teal-300/20 bg-zinc-950/70 p-3" data-testid="song-note-timeline" data-guided={guided ? 'true' : 'false'}>
    <div className="relative h-64 overflow-hidden rounded-lg border border-white/10 bg-[linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:100%_32px]">
      {notes.map((note, index) => <span key={`${note.pitch}-${note.start}-${index}`} aria-label={`Note ${visibleKeyboardNoteLabel(note.pitch)}`} className={`absolute top-0 flex items-center justify-center overflow-hidden rounded-full px-0.5 text-[9px] font-semibold text-zinc-950 shadow-[0_0_12px_rgb(45_212_191/35%)] ${note.pitch < 60 ? 'bg-sky-300' : 'bg-teal-200'} ${playedNotes.includes(note.pitch) ? 'ring-2 ring-amber-100 brightness-125' : ''} ${playing ? 'animate-[note-fall_linear_infinite]' : ''}`} style={{ left: noteLeft(note.pitch), width: noteWidth, height: `${Math.max(18, (note.duration / duration) * 240)}px`, top: playing ? '0px' : `${(note.start / duration) * 240}px`, animationDuration: `${Math.max(1200, duration)}ms`, animationDelay: playing ? `${-note.start}ms` : '0ms' }}>{visibleKeyboardNoteLabel(note.pitch)}</span>)}
    </div>
  </div>;
}
