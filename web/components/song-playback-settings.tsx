'use client';

import { Hand, Minus, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';

export function SongHeaderLayout({ settings, actions }: { settings: ReactNode; actions: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-wrap items-center gap-2">{settings}</div>
      <div className="flex flex-wrap items-start gap-3">{actions}</div>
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
  bpmDisabled = false,
  transposeLabel,
  transposeOffset,
  onTranspose,
}: {
  id: string;
  bpm: number;
  onBpmChange: (bpm: number) => void;
  canPlay: boolean;
  playing: boolean;
  onTogglePlay: () => void;
  waitForNotes: boolean;
  onToggleWaitForNotes: () => void;
  bpmDisabled?: boolean;
  transposeLabel: string;
  transposeOffset: number;
  onTranspose: (offset: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-xs text-muted-foreground" aria-label="Song playback">
        <label htmlFor={id} className="whitespace-nowrap">BPM</label>
        <Input id={id} aria-label="Song BPM" type="number" min={40} max={240} step={1} value={bpm} disabled={bpmDisabled} onChange={(event) => onBpmChange(Number(event.target.value))} className="h-7 w-16 border-white/10 bg-black/20 px-2 text-center tabular-nums" />
        <Button type="button" variant={playing ? 'default' : 'outline'} size="sm" aria-label={playing ? 'Stop song' : 'Play song'} aria-pressed={playing} onClick={onTogglePlay} disabled={!canPlay}>{playing ? 'Stop' : 'Play'}</Button>
        <Button type="button" variant={waitForNotes ? 'default' : 'outline'} size="icon-sm" aria-label={waitForNotes ? 'Wait for correct notes' : 'Keep playing at tempo'} aria-pressed={waitForNotes} onClick={onToggleWaitForNotes} title={waitForNotes ? 'Wait for correct notes' : 'Keep playing at tempo'}><Hand /></Button>
      </div>
      <div className="flex items-center gap-1 rounded-lg border border-white/10 px-1 py-1 text-xs text-muted-foreground" aria-label="Song transpose">
        <span aria-live="polite" className="px-1.5 tabular-nums">{transposeLabel}</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Transpose song down" onClick={() => onTranspose(transposeOffset - 1)}><Minus /></Button>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Transpose song up" onClick={() => onTranspose(transposeOffset + 1)}><Plus /></Button>
        <Button type="button" variant="ghost" size="sm" aria-label="Reset song transpose" onClick={() => onTranspose(0)} disabled={transposeOffset === 0}>Reset</Button>
      </div>
    </div>
  );
}
