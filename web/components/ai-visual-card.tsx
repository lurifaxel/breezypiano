'use client';

import { useRef, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChordExplorerDetails } from './chord-explorer';
import { PianoKeyboard } from './piano-keyboard';
import { parseChord, chordTheory } from '@/lib/chords';
import { playFallbackChord } from '@/lib/chord-audio';
import { playMidiSequence } from '@/lib/midi-sequence';
import type { AiVisual } from '@/lib/ai-visuals';
import { scientificToneLabel } from '@/lib/keyboard-labels';

const getAudioContext = () => {
  const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AudioContextConstructor ? new AudioContextConstructor() : null;
};

export function AiVisualCard({ visual }: { visual: AiVisual }) {
  const [playing, setPlaying] = useState(false);
  const playbackRef = useRef(0);
  if (visual.type === 'chord') {
    const chord = parseChord(visual.chord);
    if (!chord) return null;
    return <ChordExplorerDetails chord={chord} theory={chordTheory(chord)} pinned={false} compact onPlay={() => { const context = getAudioContext(); if (context) void playFallbackChord(context, chord.midiNotes); }} />;
  }
  const notes = visual.notes;
  const playSequence = async () => {
    const context = getAudioContext();
    if (!context || !notes.length) return;
    const playbackId = playbackRef.current + 1;
    playbackRef.current = playbackId;
    setPlaying(true);
    await playMidiSequence(notes, async (pitch, _duration) => {
      const noteChord = [pitch];
      await playFallbackChord(context, noteChord);
    }, (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds)), () => playbackRef.current === playbackId);
    if (playbackRef.current === playbackId) setPlaying(false);
  };
  return <div className="rounded-xl border border-white/8 bg-black/15 p-3" data-testid="ai-sequence-visual">
    <div className="flex items-center justify-between gap-3"><p className="font-medium">{visual.name || 'Sequence'}</p><Button type="button" variant="ghost" size="icon-sm" onClick={() => void playSequence()} aria-label={`Replay ${visual.name || 'sequence'}`}><Volume2 /></Button></div>
    <PianoKeyboard activeNotes={[...new Set(notes.map((note) => note.pitch))]} ariaLabel="AI sequence keyboard" showNoteNames className="mt-3 h-24" />
    <div className="mt-3 flex flex-wrap gap-1.5" aria-label="AI sequence notes">{notes.map((note, index) => <span key={`${note.pitch}-${note.start}-${index}`} className="rounded border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs">{scientificToneLabel(note.pitch)} <span className="text-muted-foreground">+{Math.round(note.start)}ms · {Math.round(note.duration)}ms</span></span>)}</div>
    <p className="mt-2 text-xs text-muted-foreground">{playing ? 'Playing' : 'Click the speaker to replay'}</p>
  </div>;
}
