'use client';

import { PianoKeyboard } from '@/components/piano-keyboard';
import { buildSongNoteTimeline, type NoteTimelineSection, type NoteTimelineSong } from '@/lib/song-note-timeline';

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
  const minPitch = Math.min(36, ...notes.map((note) => note.pitch));
  const maxPitch = Math.max(84, ...notes.map((note) => note.pitch));
  const pitchRange = Math.max(1, maxPitch - minPitch + 1);
  return <div className="mt-3 rounded-xl border border-teal-300/20 bg-zinc-950/70 p-3" data-testid="song-note-timeline" data-guided={guided ? 'true' : 'false'}>
    <div className="relative h-64 overflow-hidden rounded-lg border border-white/10 bg-[linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:100%_32px]">
      {notes.map((note, index) => <span key={`${note.pitch}-${note.start}-${index}`} aria-label={`Note ${note.pitch}`} className={`absolute top-0 rounded-t-md bg-amber-300/80 shadow-[0_0_12px_rgb(245_158_11/35%)] ${playing ? 'animate-[note-fall_linear_infinite]' : ''}`} style={{ left: `${((note.pitch - minPitch) / pitchRange) * 100}%`, width: `${Math.max(8, 100 / pitchRange * 1.5)}%`, height: `${Math.max(10, (note.duration / duration) * 240)}px`, top: playing ? '0px' : `${(note.start / duration) * 240}px`, animationDuration: `${Math.max(1200, duration)}ms`, animationDelay: playing ? `${-note.start}ms` : '0ms' }} />)}
    </div>
    <PianoKeyboard activeNotes={[]} playedNotes={playedNotes} fitToWidth centerActiveNotes={false} ariaLabel={`${section.name || 'Section'} note timeline keyboard`} className="mt-2 h-16" />
  </div>;
}
