'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PianoKeyboard } from './piano-keyboard';
import { parseChord } from '@/lib/chords';
import { playFallbackChord, playFallbackSequence, stopPianoPlayback } from '@/lib/chord-audio';
import { activeSequenceNotesAt, sequenceDuration, type AiVisual } from '@/lib/ai-visuals';
import type { AiPracticeFeedback } from '@/lib/ai-practice';

export const AiVisualFeedbackContext = createContext<WeakMap<object, AiPracticeFeedback>>(new WeakMap());

const getAudioContext = () => {
  const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return AudioContextConstructor ? new AudioContextConstructor() : null;
};

let activeVisualStop: (() => void) | null = null;

export const stopActiveAiVisualPlayback = () => activeVisualStop?.();

export function AiVisualCard({ visual, userActiveNotes = [], feedback: feedbackProp }: { visual: AiVisual; userActiveNotes?: number[]; feedback?: AiPracticeFeedback }) {
  const contextualFeedback = useContext(AiVisualFeedbackContext).get(visual);
  const feedback = feedbackProp ?? contextualFeedback;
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
    const description = visual.description ?? `A ${chord.name} chord played as one voicing.`;
    const benefit = visual.benefit ?? 'It helps you hear the notes together and build a reliable chord shape.';
    const playChord = () => {
      const context = getAudioContext();
      if (!context) return;
      activeVisualStop?.();
      const stop = () => { stopPianoPlayback(); setPlaying(false); };
      stopRef.current = stop;
      activeVisualStop = stop;
      setPlaying(true);
      void playFallbackChord(context, chord.midiNotes).finally(() => window.setTimeout(() => {
        if (activeVisualStop === stop) {
          activeVisualStop = null;
          setPlaying(false);
        }
      }, 4500));
    };
    return <div data-testid="ai-chord-visual" className="group/ai-visual">
      <div className="mb-2 flex items-center gap-2"><p className="font-medium">{chord.name}</p><Button type="button" variant="ghost" size="icon-sm" className="pointer-events-none opacity-0 transition-opacity group-hover/ai-visual:pointer-events-auto group-hover/ai-visual:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100" onClick={playChord} aria-label={`Play ${chord.name} chord`}><Play /></Button></div>
      <PianoKeyboard activeNotes={[...(playing ? chord.midiNotes : []), ...userActiveNotes]} previewNotes={chord.midiNotes} ariaLabel={`${chord.name} AI keyboard`} showNoteNames className="mb-3 h-24 bg-transparent shadow-none" />
      <div aria-label="AI keyboard explanation" className="mb-3 space-y-1 text-sm text-foreground">
        <p>{description}</p>
        <p>{benefit}</p>
      </div>
      {feedback ? <output aria-live="polite" data-testid="ai-visual-feedback" className={`mb-3 block animate-in fade-in-0 zoom-in-95 rounded-lg border px-3 py-2 text-sm ${feedback.kind === 'success' ? 'border-teal-300/30 bg-teal-300/10 text-teal-100' : feedback.kind === 'near' ? 'border-amber-200/20 bg-amber-200/10 text-amber-50' : 'border-sky-300/20 bg-sky-300/10 text-sky-100'}`}><span className="mr-2" aria-hidden="true">{feedback.kind === 'success' ? '✦' : feedback.kind === 'near' ? '↺' : '•'}</span>{feedback.text}</output> : null}
    </div>;
  }
  const playSequence = async (restart = false) => {
    const context = getAudioContext();
    if (!context || !notes.length) return;
    if (playing && !restart) {
      pausedAtRef.current = performance.now() - startedAtRef.current;
      playbackRef.current += 1;
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      stopPianoPlayback();
      setPaused(true);
      setPlaying(false);
      return;
    }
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
  return <div data-testid="ai-sequence-visual" className="group/ai-visual">
    <div className="flex items-center gap-2"><p className="font-medium">{visual.name || 'Sequence'}</p><div className="flex items-center"><Button type="button" variant="ghost" size="icon-sm" className="pointer-events-none opacity-0 transition-opacity group-hover/ai-visual:pointer-events-auto group-hover/ai-visual:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100" onClick={() => void playSequence()} aria-label={playing ? `Pause ${visual.name || 'sequence'}` : paused ? `Play ${visual.name || 'sequence'}` : `Replay ${visual.name || 'sequence'}`}>{playing ? <Pause /> : <Play />}</Button><Button type="button" variant="ghost" size="icon-sm" className="pointer-events-none opacity-0 transition-opacity group-hover/ai-visual:pointer-events-auto group-hover/ai-visual:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100" onClick={() => void playSequence(true)} aria-label={`Restart ${visual.name || 'sequence'}`}><RotateCcw /></Button></div></div>
    <PianoKeyboard activeNotes={[...new Set([...activeNotes, ...userActiveNotes])]} previewNotes={[...new Set(notes.map((note) => note.pitch))]} ariaLabel="AI sequence keyboard" showNoteNames centerActiveNotes className="mt-3 h-24 bg-transparent shadow-none" />
    <div aria-label="AI keyboard explanation" className="mt-3 space-y-1 text-sm text-foreground">
      <p>{visual.description ?? 'A guided melody that moves through the notes one at a time.'}</p>
      <p>{visual.benefit ?? 'It builds finger control, timing, and confidence before you play faster.'}</p>
    </div>
    {feedback ? <output aria-live="polite" data-testid="ai-visual-feedback" className={`mt-3 block animate-in fade-in-0 zoom-in-95 rounded-lg border px-3 py-2 text-sm ${feedback.kind === 'success' ? 'border-teal-300/30 bg-teal-300/10 text-teal-100' : feedback.kind === 'near' ? 'border-amber-200/20 bg-amber-200/10 text-amber-50' : 'border-sky-300/20 bg-sky-300/10 text-sky-100'}`}><span className="mr-2" aria-hidden="true">{feedback.kind === 'success' ? '✦' : feedback.kind === 'near' ? '↺' : '•'}</span>{feedback.text}</output> : null}
  </div>;
}
