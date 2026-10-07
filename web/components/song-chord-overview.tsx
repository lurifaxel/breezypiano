'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

import { parseSongKey, type SongChordOverviewItem } from '@/lib/song-chord-overview';
import { visibleKeyboardNoteLabel } from '@/lib/keyboard-labels';
import { standardPianoWhiteKeyWidthClass } from '@/lib/piano-keyboard-layout';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

type SongChordOverviewProps = {
  songKey: string;
  chords: SongChordOverviewItem[];
  range: { startMidi: number; endMidi: number; tonicMidi: number };
  showNoteNames?: boolean;
  showSongKey?: boolean;
  expanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
  onSongKeyChange?: (songKey: string) => void;
  onInvalidSongKey?: (reason: 'invalid-key') => void;
  keyEditorCommand?: { id: number; operation: 'open' | 'fill' | 'save' | 'cancel'; songKey?: string | null };
  onKeyEditorCommandHandled?: (id: number) => void;
};

const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);

export function SongChordOverview({
  songKey,
  chords,
  range,
  showNoteNames = false,
  showSongKey = true,
  expanded: controlledExpanded,
  onExpandedChange,
  onSongKeyChange,
  onInvalidSongKey,
  keyEditorCommand,
  onKeyEditorCommandHandled,
}: SongChordOverviewProps) {
  const [internalExpanded, setInternalExpanded] = useState(true);
  const [editingKey, setEditingKey] = useState(false);
  const [keyDraft, setKeyDraft] = useState(songKey);
  const [keyError, setKeyError] = useState(false);
  const handledKeyEditorCommand = useRef(0);
  const keyEditorActions = useRef<{ begin: () => void; finish: (value?: string) => void }>({ begin: () => {}, finish: () => {} });
  const inputId = useId();
  const expanded = controlledExpanded ?? internalExpanded;
  const midiKeys = Array.from({ length: range.endMidi - range.startMidi + 1 }, (_, index) => range.startMidi + index);
  const whiteKeys = midiKeys.filter((midi) => !isBlackKey(midi));
  const keyPrecedingWhites = whiteKeys.filter((midi) => midi < range.tonicMidi).length;
  const labelGutter = `${Math.max(0, ...chords.map(({ name }) => name.length))}ch + 1rem`;
  const chordKeyboardLeft = (chord: SongChordOverviewItem) => {
    const rowStart = Math.min(range.tonicMidi, ...chord.midiNotes) - 2;
    const rowEnd = Math.max(range.tonicMidi, ...chord.midiNotes) + 2;
    const rowWhiteKeys = Array.from({ length: rowEnd - rowStart + 1 }, (_, index) => rowStart + index).filter((midi) => !isBlackKey(midi));
    const rowTonicOffset = rowWhiteKeys.filter((midi) => midi < range.tonicMidi).length + (isBlackKey(range.tonicMidi) ? 0 : 0.5);
    const songKeyAnchorUnits = keyPrecedingWhites + (isBlackKey(range.tonicMidi) ? 0 : 0.5);
    return ((songKeyAnchorUnits - rowTonicOffset) / whiteKeys.length) * 100;
  };
  const chordLabelLeft = chords.length ? Math.min(...chords.map(chordKeyboardLeft)) : 0;

  const setExpanded = (next: boolean) => {
    setInternalExpanded(next);
    onExpandedChange?.(next);
  };

  const beginKeyEdit = useCallback(() => {
    setKeyDraft(songKey);
    setKeyError(false);
    setEditingKey(true);
  }, [songKey]);

  const finishKeyEdit = useCallback((value = keyDraft) => {
    const parsed = parseSongKey(value);
    if (!parsed) {
      setKeyError(true);
      onInvalidSongKey?.('invalid-key');
      return;
    }
    onSongKeyChange?.(parsed.label);
    setEditingKey(false);
  }, [keyDraft, onInvalidSongKey, onSongKeyChange]);
  useEffect(() => {
    keyEditorActions.current = { begin: beginKeyEdit, finish: finishKeyEdit };
  }, [beginKeyEdit, finishKeyEdit]);

  useEffect(() => {
    if (!keyEditorCommand || handledKeyEditorCommand.current === keyEditorCommand.id) return;
    handledKeyEditorCommand.current = keyEditorCommand.id;
    const timeout = window.setTimeout(() => {
      if (keyEditorCommand.operation === 'open') keyEditorActions.current.begin();
      if (keyEditorCommand.operation === 'fill') {
        if (keyEditorCommand.songKey !== undefined && keyEditorCommand.songKey !== null) {
          setEditingKey(true);
          setKeyDraft(keyEditorCommand.songKey);
          setKeyError(false);
        }
      }
      if (keyEditorCommand.operation === 'save') keyEditorActions.current.finish(keyEditorCommand.songKey ?? undefined);
      if (keyEditorCommand.operation === 'cancel') {
        setEditingKey(false);
        setKeyError(false);
      }
      onKeyEditorCommandHandled?.(keyEditorCommand.id);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [keyEditorCommand, onKeyEditorCommandHandled]);

  useEffect(() => {
    const openEditor = () => keyEditorActions.current.begin();
    window.addEventListener('breezypiano-edit-song-key', openEditor);
    return () => window.removeEventListener('breezypiano-edit-song-key', openEditor);
  }, []);

  const miniKeyboard = (chord: SongChordOverviewItem) => {
    const rowStart = Math.min(range.tonicMidi, ...chord.midiNotes) - 2;
    const rowEnd = Math.max(range.tonicMidi, ...chord.midiNotes) + 2;
    const rowMidiKeys = Array.from(
      { length: rowEnd - rowStart + 1 },
      (_, index) => rowStart + index,
    );
    const rowWhiteKeys = rowMidiKeys.filter((midi) => !isBlackKey(midi));
    const rowTonicOffset = rowWhiteKeys.filter((midi) => midi < range.tonicMidi).length + (isBlackKey(range.tonicMidi) ? 0 : 0.5);
    const songKeyAnchorUnits = keyPrecedingWhites + (isBlackKey(range.tonicMidi) ? 0 : 0.5);
    const songKeyAnchor = songKeyAnchorUnits / whiteKeys.length;
    const left = `${((songKeyAnchorUnits - rowTonicOffset) / whiteKeys.length) * 100}%`;

    return (
      <div data-testid="song-chord-keyboard-track" className="relative h-[92px] w-max sm:h-[124px] lg:h-[140px]">
      <span data-testid="song-chord-label" className="absolute z-10 whitespace-nowrap font-mono text-sm font-medium leading-none text-foreground" style={{ left: `${chordLabelLeft}%`, top: '50%', transform: 'translate(-100%, -50%) translateX(-0.75rem)' }}>
        <span data-testid="song-chord-name">{chord.name}</span>
      </span>
        <div data-testid="song-chord-pitch-grid" className="relative flex h-full w-max">
          {whiteKeys.map((midi) => <span key={midi} aria-hidden="true" data-pitch-slot={midi} className={`h-full flex-none ${standardPianoWhiteKeyWidthClass}`} />)}
          <figure
            aria-label={`${chord.name} piano keys`}
            data-testid="song-chord-mini-keyboard"
            data-song-key-anchor={songKeyAnchor.toFixed(5)}
            className="absolute top-1 h-[88px] w-max overflow-hidden rounded-b border border-white/20 bg-zinc-950 sm:h-[120px] lg:h-[136px]"
            style={{ left }}
          >
            <div className="flex h-full">
            {rowWhiteKeys.map((midi) => {
              const active = chord.midiNotes.includes(midi);
              return (
                <span
                  key={midi}
                  aria-hidden="true"
                  data-midi={midi}
                  data-active={active ? 'true' : undefined}
                  className={cn(
                    `relative flex-none rounded-b-[2px] border border-stone-300 bg-gradient-to-b from-white to-stone-100 ${standardPianoWhiteKeyWidthClass}`,
                    active &&
                      'border-amber-300 bg-gradient-to-b from-amber-100 to-amber-400 shadow-[inset_0_-8px_12px_rgb(245_158_11/35%)]',
                  )}
                >
                  {showNoteNames ? (
                    <small className="pointer-events-none absolute inset-x-0 bottom-1 truncate text-center text-[8px] font-medium leading-none text-stone-500/80">
                      {visibleKeyboardNoteLabel(midi)}
                    </small>
                  ) : null}
                </span>
              );
            })}
            {rowMidiKeys.filter(isBlackKey).map((midi) => {
              const precedingWhiteCount = rowWhiteKeys.filter(
                (white) => white < midi,
              ).length;
              const active = chord.midiNotes.includes(midi);
              return (
                <span
                  key={midi}
                  aria-hidden="true"
                  data-midi={midi}
                  data-active={active ? 'true' : undefined}
                  className={cn(
                    'absolute top-0 z-10 h-[61%] -translate-x-1/2 rounded-b-[2px] border border-black bg-gradient-to-b from-zinc-700 via-zinc-900 to-black shadow-lg',
                    active &&
                      'border-amber-200 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-800 shadow-[0_0_12px_rgb(245_158_11/55%)]',
                  )}
                  style={{
                    left: `${(precedingWhiteCount / rowWhiteKeys.length) * 100}%`,
                    width: 'var(--piano-black-key-width)',
                  }}
                >
                  {showNoteNames ? (
                    <small className="pointer-events-none absolute inset-x-0 bottom-1 truncate text-center text-[6px] font-medium leading-none text-zinc-300/80">
                      {visibleKeyboardNoteLabel(midi)}
                    </small>
                  ) : null}
                </span>
              );
            })}
            </div>
          </figure>
        </div>
      </div>
    );
  };

  return <section data-testid="song-chord-overview" className="group/overview relative space-y-1">
    <div className="flex items-start justify-between gap-3">
      <div>
        <div data-testid="song-chord-overview-heading-row" className="flex items-center gap-2">
          <h3 className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">Chords overview</h3>
          <button type="button" data-testid="song-chord-overview-toggle" aria-label={`${expanded ? 'Collapse' : 'Expand'} chords overview`} aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="rounded p-1 text-muted-foreground hover:text-foreground lg:opacity-0 lg:transition-opacity lg:group-hover/overview:opacity-100 lg:focus-visible:opacity-100">
            <ChevronDown className={`size-4 transition-transform ${expanded ? '' : '-rotate-90'}`} />
          </button>
        </div>
        {showSongKey ? <Button type="button" variant="ghost" size="xs" aria-label={`Song key ${songKey}, edit`} data-testid="song-key-marker" onClick={beginKeyEdit} onDoubleClick={beginKeyEdit} className="mt-0.5 px-0 font-mono text-xs text-amber-200" title={`Song key ${songKey}`}>Song key: {songKey}</Button> : null}
      </div>
    </div>
    {expanded ? <div className="space-y-0">
      <div data-testid="song-chord-overview-scroll" className="min-w-0 overflow-x-auto overscroll-x-contain touch-pan-x">
      <div className="mx-auto w-max space-y-0" style={{ paddingLeft: `calc(${labelGutter})` }}>
      <div className="space-y-0">
        {chords.map((chord) => <fieldset
            key={chord.name}
            data-testid="song-chord-overview-row"
            className="relative w-max rounded-md bg-transparent text-left"
          >
            <legend className="sr-only">{chord.name} chord keyboard</legend>
            {miniKeyboard(chord)}
          </fieldset>)}
      </div>
      </div>
      </div>
    </div> : null}
    <Dialog open={editingKey} onOpenChange={(open) => { if (!open) { setEditingKey(false); setKeyError(false); } }}>
      <DialogContent data-testid="song-key-editor" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Edit song key</DialogTitle>
          <DialogDescription>Choose the song’s major or minor key.</DialogDescription>
        </DialogHeader>
        <label className="sr-only" htmlFor={inputId}>Song key</label>
        <Input id={inputId} aria-label="Song key" aria-invalid={keyError} value={keyDraft} onChange={(event) => { setKeyDraft(event.target.value); setKeyError(false); }} onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); finishKeyEdit(); }
        }} className="font-mono" />
        {keyError ? <p role="alert" className="text-xs text-destructive">Enter a major or minor key, such as D or Bm.</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" aria-label="Cancel key edit" onClick={() => { setEditingKey(false); setKeyError(false); }}>Cancel</Button>
          <Button type="button" onClick={() => finishKeyEdit()}>Save key</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </section>;
}
