'use client';

import { Hourglass, Metronome, Mic, MicOff, Minus, Music2, Play, Plus, RotateCcw, Square } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group';
import { transposeOffsetDisplay } from '@/lib/song-transpose';

type SongVisualMode = 'chords' | 'notes' | 'falling-notes';

const transposeTooltip = (offset: number) => {
  if (offset === 0) return 'No transposition';
  const { pitchClass, octaves } = transposeOffsetDisplay(offset);
  const sign = offset > 0 ? '+' : '';
  return octaves
    ? `Transposition: ${sign}${offset} semitones (pitch class ${pitchClass}, octave ${octaves > 0 ? '+' : ''}${octaves})`
    : `Transposition: ${sign}${offset} semitones`;
};

export function SongHeaderLayout({ settings, actions }: { settings: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex w-max min-w-max flex-nowrap items-center gap-1">
      <div className="flex shrink-0 flex-nowrap items-center gap-1">{settings}</div>
      <div className="flex shrink-0 flex-nowrap items-center gap-1">{actions}</div>
    </div>
  );
}

export function SongPlaybackSettings({
  id,
  bpm,
  onBpmChange,
  canPlay,
  playing,
  onTogglePlay,
  waitForNotes,
  onToggleWaitForNotes,
  metronomeEnabled,
  onToggleMetronome,
  microphoneTiming = false,
  onToggleMicrophoneTiming,
  bpmDisabled = false,
  transposeOffset,
  onTranspose,
  songKey,
  onEditSongKey,
  visualMode,
  visualModes = [],
  onVisualModeChange,
}: {
  id: string;
  bpm: number;
  onBpmChange: (bpm: number) => void;
  canPlay: boolean;
  playing: boolean;
  onTogglePlay: () => void;
  waitForNotes: boolean;
  onToggleWaitForNotes: () => void;
  metronomeEnabled: boolean;
  onToggleMetronome: () => void;
  microphoneTiming?: boolean;
  onToggleMicrophoneTiming?: () => void;
  bpmDisabled?: boolean;
  transposeOffset: number;
  onTranspose: (offset: number) => void;
  songKey?: string;
  onEditSongKey?: () => void;
  visualMode?: SongVisualMode;
  visualModes?: SongVisualMode[];
  onVisualModeChange?: (mode: SongVisualMode) => void;
}) {
  return (
    <div className="w-max shrink-0 rounded-lg border border-white/10" aria-label="Song playback">
      <div className="flex w-max flex-nowrap items-center gap-1 px-1 py-1 text-xs text-muted-foreground">
        <label htmlFor={id} className="whitespace-nowrap">BPM</label>
        <Input id={id} aria-label="Song BPM" type="number" min={40} max={240} step={1} value={bpm} disabled={bpmDisabled} onChange={(event) => onBpmChange(Number(event.target.value))} className="h-7 w-16 border-transparent bg-transparent px-1 text-center tabular-nums" />
        <Button type="button" variant={playing ? 'default' : 'outline'} size="icon-sm" aria-label={playing ? 'Stop song' : 'Play song'} aria-pressed={playing} onClick={onTogglePlay} disabled={!canPlay}>{playing ? <Square /> : <Play />}</Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label={waitForNotes ? 'Wait for correct notes' : 'Keep playing at tempo'} aria-pressed={waitForNotes} onClick={onToggleWaitForNotes} title={waitForNotes ? 'Wait for correct notes' : 'Keep playing at tempo'} className="aria-pressed:border-primary/30 aria-pressed:bg-primary/10 aria-pressed:text-foreground"><Hourglass /></Button>
        <Button type="button" variant="outline" size="icon-sm" aria-label={metronomeEnabled ? 'Turn metronome off' : 'Turn metronome on'} aria-pressed={metronomeEnabled} onClick={onToggleMetronome} title={metronomeEnabled ? 'Metronome on' : 'Metronome off'} className="aria-pressed:border-primary/30 aria-pressed:bg-primary/10 aria-pressed:text-foreground"><Metronome /></Button>
        {onToggleMicrophoneTiming ? <Button type="button" variant="outline" size="icon-sm" data-testid="guide-microphone-timing" aria-label={microphoneTiming ? 'Stop microphone timing' : 'Enable microphone timing'} aria-pressed={microphoneTiming} onClick={onToggleMicrophoneTiming} className="aria-pressed:border-primary/30 aria-pressed:bg-primary/10 aria-pressed:text-foreground">{microphoneTiming ? <MicOff /> : <Mic />}</Button> : null}
        {visualModes.length > 1 && visualMode && onVisualModeChange ? <ToggleGroup data-testid="song-view-toggles" multiple={false} value={[visualMode]} onValueChange={(value) => { const next = value[0]; if (next === 'chords' || next === 'notes' || next === 'falling-notes') onVisualModeChange(next); }} variant="outline" size="sm" spacing={0} aria-label="Song visual mode" className="shrink-0 items-center">
          {visualModes.map((mode) => <ToggleGroupItem key={mode} value={mode} aria-label={mode === 'chords' ? 'Show chords' : mode === 'notes' ? 'Show classical notes' : 'Show falling notes'} title={mode === 'chords' ? 'Chords' : mode === 'notes' ? 'Notes' : 'Falling notes'}>
            {mode === 'chords' ? <span aria-hidden="true" className="size-4 bg-current [mask:url('/icons/piano.svg')_center/contain_no-repeat]" /> : mode === 'notes' ? <Music2 /> : <span aria-hidden="true" className="size-4 bg-current [mask:url('/icons/falling-notes.svg')_center/contain_no-repeat]" />}
          </ToggleGroupItem>)}
        </ToggleGroup> : null}
      <div className="flex shrink-0 items-center gap-1 whitespace-nowrap border-l border-border pl-1 text-xs text-muted-foreground" aria-label="Song transpose">
        {songKey ? <Button type="button" variant="ghost" size="xs" data-testid="song-key-marker" aria-label={`Song key ${songKey}, edit`} title={`Song key ${songKey}. Click to edit the key.`} onClick={() => onEditSongKey ? onEditSongKey() : window.dispatchEvent(new CustomEvent('breezypiano-edit-song-key'))} className="px-1 font-mono text-xs text-amber-200">{songKey}</Button> : null}
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Transpose song down" title="Transpose down one semitone" onClick={() => onTranspose(transposeOffset - 1)}><Minus /></Button>
        <span aria-live="polite" aria-label={`Transposition ${transposeOffset > 0 ? '+' : ''}${transposeOffset} semitones`} title={transposeTooltip(transposeOffset)} className="px-1.5 tabular-nums">{transposeOffset > 0 ? '+' : ''}{transposeOffset}</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Transpose song up" title="Transpose up one semitone" onClick={() => onTranspose(transposeOffset + 1)}><Plus /></Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Reset song transpose" title="Reset transposition to the song key" onClick={() => onTranspose(0)} disabled={transposeOffset === 0}><RotateCcw /></Button>
      </div>
      </div>
    </div>
  );
}
