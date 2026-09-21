'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ChordExplorerDetails } from './chord-explorer';
import { PianoKeyboard } from './piano-keyboard';
import { parseChord, chordTheory } from '@/lib/chords';
import { playFallbackChord, playFallbackSequence, stopPianoPlayback } from '@/lib/chord-audio';
import { activeSequenceNotesAt, sequenceDuration, type AiVisual } from '@/lib/ai-visuals';
import { scientificToneLabel } from '@/lib/keyboard-labels';

const getAudioContext = () => {
  const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AudioContextConstructor ? new AudioContextConstructor() : null;
};

let activeVisualStop: (() => void) | null = null;

export const stopActiveAiVisualPlayback = () => activeVisualStop?.();

export function AiVisualCard({ visual }: { visual: AiVisual }) {
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState(false);
  const [activeNotes, setActiveNotes] = useState<number[]>([]);
  const playbackRef = useRef(0);
  const frameRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const pausedAtRef = useRef(0);
  const stopRef = useRef<(() => void) | null>(null);
  const notes = visual.type === 'sequence' ? visual.notes : [];
  const clearPlayback = useCallback(() => {
    stopPianoPlayback();
    playbackRef.current += 1;
    if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    setPlaying(false);
    setPaused(false);
    setActiveNotes([]);
    if (activeVisualStop === stopRef.current) activeVisualStop = null;
  }, []);
  useEffect(() => () => clearPlayback(), [clearPlayback, visual]);
  if (visual.type === 'chord') {
    const chord = parseChord(visual.chord);
    if (!chord) return null;
    return <div data-testid="ai-chord-visual"><PianoKeyboard activeNotes={chord.midiNotes} ariaLabel={`${chord.name} AI keyboard`} showNoteNames className="mb-3 h-24" /><ChordExplorerDetails chord={chord} theory={chordTheory(chord)} pinned={false} compact onPlay={() => { const context = getAudioContext(); if (!context) return; activeVisualStop?.(); const stop = () => { stopPianoPlayback(); }; activeVisualStop = stop; void playFallbackChord(context, chord.midiNotes).finally(() => window.setTimeout(() => { if (activeVisualStop === stop) activeVisualStop = null; }, 1200)); }} /></div>;
  }
  const playSequence = async (restart = false) => {
    const context = getAudioContext();
    if (!context || !notes.length) return;
    if (playing && !restart) { pausedAtRef.current = performance.now() - startedAtRef.current; stopPianoPlayback(); setPaused(true); setPlaying(false); return; }
    activeVisualStop?.();
    const playbackId = playbackRef.current + 1;
    playbackRef.current = playbackId;
    const duration = sequenceDuration(notes);
    const resumeAt = restart ? 0 : pausedAtRef.current;
    startedAtRef.current = performance.now() - resumeAt;
    setPaused(false);
    setPlaying(true);
    const stop = () => clearPlayback();
    stopRef.current = stop;
    activeVisualStop = stop;
    void playFallbackSequence(context, notes
      .filter((note) => note.start + note.duration > resumeAt)
      .map((note) => ({
        pitch: note.pitch,
        start: Math.max(0, note.start - resumeAt),
        duration: Math.max(1, note.start + note.duration - Math.max(resumeAt, note.start)),
      })));
    const animate = () => {
      if (playbackRef.current !== playbackId) return;
      const elapsed = performance.now() - startedAtRef.current;
      const nextNotes = activeSequenceNotesAt(notes, elapsed);
      setActiveNotes(nextNotes);
      if (elapsed >= duration) { clearPlayback(); return; }
      frameRef.current = window.requestAnimationFrame(animate);
    };
    animate();
  };
  return <div className="rounded-xl border border-white/8 bg-black/15 p-3" data-testid="ai-sequence-visual">
    <div className="flex items-center justify-between gap-3"><p className="font-medium">{visual.name || 'Sequence'}</p><div className="flex items-center"><Button type="button" variant="ghost" size="icon-sm" onClick={() => void playSequence()} aria-label={playing ? `Pause ${visual.name || 'sequence'}` : paused ? `Play ${visual.name || 'sequence'}` : `Replay ${visual.name || 'sequence'}`}>{playing ? <Pause /> : <Play />}</Button><Button type="button" variant="ghost" size="icon-sm" onClick={() => void playSequence(true)} aria-label={`Restart ${visual.name || 'sequence'}`}><RotateCcw /></Button><Volume2 className="ml-1 size-4 text-muted-foreground" aria-hidden="true" /></div></div>
    <PianoKeyboard activeNotes={activeNotes} ariaLabel="AI sequence keyboard" showNoteNames centerActiveNotes className="mt-3 h-24" />
    <div className="mt-3 flex flex-wrap gap-1.5" aria-label="AI sequence notes">{notes.map((note, index) => <span key={`${note.pitch}-${note.start}-${index}`} className="rounded border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs">{scientificToneLabel(note.pitch)} <span className="text-muted-foreground">+{Math.round(note.start)}ms · {Math.round(note.duration)}ms</span></span>)}</div>
    <p className="mt-2 text-xs text-muted-foreground">{playing ? 'Playing' : paused ? 'Paused' : 'Ready to play'}</p>
  </div>;
}
