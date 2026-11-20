'use client';

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { ChevronDown } from 'lucide-react';

import { parseSongKey, type SongChordOverviewItem } from '@/lib/song-chord-overview';
import { visibleKeyboardNoteLabel } from '@/lib/keyboard-labels';
import { standardPianoWhiteKeyWidthClass } from '@/lib/piano-keyboard-layout';
import { blackPianoKeyHover, blackPianoKeyLabelHover, primaryPianoKeyHover, whitePianoKeyHover, whitePianoKeyLabelHover } from '@/lib/piano-key-hover-styles';
import { cn } from '@/lib/utils';
import { chordOverviewZoomEvent, defaultChordOverviewZoom, readChordOverviewZoom, setChordOverviewZoom } from '@/lib/chord-overview-zoom';
import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { Input } from './ui/input';

type SongChordOverviewProps = {
  songKey: string;
  chords: SongChordOverviewItem[];
  range: { startMidi: number; endMidi: number; tonicMidi: number };
  defaultZoom?: number;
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
  defaultZoom = defaultChordOverviewZoom,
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
  const [zoom, setZoom] = useState(defaultZoom);
  const [zoomReady, setZoomReady] = useState(false);
  const zoomRef = useRef(defaultZoom);
  const overviewRef = useRef<HTMLElement>(null);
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
  const songKeyAnchorUnits = keyPrecedingWhites + (isBlackKey(range.tonicMidi) ? 0 : 0.5);
  const labelGutter = `${Math.max(0, ...chords.map(({ name }) => name.length))}ch + 1rem`;

  useEffect(() => {
    const element = overviewRef.current;
    if (!element) return;
    const update = (next: number) => { zoomRef.current = next; setZoom(next); };
    update(readChordOverviewZoom(defaultZoom));
    setZoomReady(true);
    const onZoom = (event: Event) => update((event as CustomEvent<number>).detail);
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      setChordOverviewZoom(zoomRef.current * Math.exp(-event.deltaY * 0.002), Math.min(0.5, defaultZoom, zoomRef.current));
    };
    let pinch: { distance: number; zoom: number } | null = null;
    const distance = (touches: TouchList) => Math.hypot(touches[0]!.clientX - touches[1]!.clientX, touches[0]!.clientY - touches[1]!.clientY);
    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length === 2) pinch = { distance: distance(event.touches), zoom: zoomRef.current };
    };
    const onTouchMove = (event: TouchEvent) => {
      if (!pinch || event.touches.length !== 2 || !pinch.distance) return;
      event.preventDefault();
      setChordOverviewZoom(pinch.zoom * distance(event.touches) / pinch.distance, Math.min(0.5, defaultZoom, zoomRef.current));
    };
    const onTouchEnd = () => { pinch = null; };
    let gestureZoom = 1;
    const onGestureStart = (event: Event) => { event.preventDefault(); gestureZoom = zoomRef.current; };
    const onGestureChange = (event: Event) => {
      event.preventDefault();
      if (!pinch) setChordOverviewZoom(gestureZoom * (event as Event & { scale: number }).scale, Math.min(0.5, defaultZoom, zoomRef.current));
    };
    window.addEventListener(chordOverviewZoomEvent, onZoom);
    element.addEventListener('wheel', onWheel, { passive: false });
    element.addEventListener('touchstart', onTouchStart, { passive: true });
    element.addEventListener('touchmove', onTouchMove, { passive: false });
    element.addEventListener('touchend', onTouchEnd);
    element.addEventListener('touchcancel', onTouchEnd);
    element.addEventListener('gesturestart', onGestureStart);
    element.addEventListener('gesturechange', onGestureChange);
    return () => {
      window.removeEventListener(chordOverviewZoomEvent, onZoom);
      element.removeEventListener('wheel', onWheel);
      element.removeEventListener('touchstart', onTouchStart);
      element.removeEventListener('touchmove', onTouchMove);
      element.removeEventListener('touchend', onTouchEnd);
      element.removeEventListener('touchcancel', onTouchEnd);
      element.removeEventListener('gesturestart', onGestureStart);
      element.removeEventListener('gesturechange', onGestureChange);
    };
  }, [defaultZoom]);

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
    const rowMidiKeys = midiKeys;
    const rowWhiteKeys = whiteKeys;
    const songKeyAnchor = songKeyAnchorUnits / whiteKeys.length;

    return (
      <div data-testid="song-chord-keyboard-track" className="relative h-[96px] w-max [zoom:var(--overview-zoom)] sm:h-[128px] lg:h-[144px]">
        <div data-testid="song-chord-pitch-grid" className="relative flex h-full w-max">
          {whiteKeys.map((midi) => <span key={midi} aria-hidden="true" data-pitch-slot={midi} className={`h-full flex-none ${standardPianoWhiteKeyWidthClass}`} />)}
          <figure
            aria-label={`${chord.name} piano keys`}
            data-testid="song-chord-mini-keyboard"
            data-song-key-anchor={songKeyAnchor.toFixed(5)}
            className="absolute top-0 h-full w-max overflow-hidden rounded-b bg-zinc-950"
            style={{ left: '0%' }}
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
                    cn('group/piano-key relative flex-none rounded-b-[2px] border border-stone-300 bg-white bg-linear-to-b from-white to-stone-100', active ? primaryPianoKeyHover : whitePianoKeyHover, standardPianoWhiteKeyWidthClass),
                    active &&
                      'border-amber-300 bg-linear-to-b from-amber-100 to-amber-400 shadow-[inset_0_-8px_12px_rgb(245_158_11/35%)]',
                  )}
                >
                  {showNoteNames ? (
                    <small className={cn('pointer-events-none absolute inset-x-0 bottom-1 truncate text-center text-[8px] font-medium leading-none text-stone-500/80', whitePianoKeyLabelHover)}>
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
                    cn('group/piano-key absolute top-0 z-10 h-[61%] -translate-x-1/2 rounded-b-[2px] border border-black bg-linear-to-b from-zinc-700 via-zinc-900 to-black shadow-lg', active ? primaryPianoKeyHover : blackPianoKeyHover),
                    active &&
                      'border-amber-200 bg-linear-to-b from-amber-300 via-amber-500 to-amber-800 shadow-[0_0_12px_rgb(245_158_11/55%)]',
                  )}
                  style={{
                    left: `${(precedingWhiteCount / rowWhiteKeys.length) * 100}%`,
                    width: 'var(--piano-black-key-width)',
                  }}
                >
                  {showNoteNames ? (
                    <small className={cn('pointer-events-none absolute inset-x-0 bottom-1 truncate text-center text-[6px] font-medium leading-none text-zinc-300/80', blackPianoKeyLabelHover)}>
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

  return <section ref={overviewRef} data-testid="song-chord-overview" style={{ '--overview-zoom': zoom, visibility: zoomReady ? 'visible' : 'hidden' } as CSSProperties} className="group/overview relative space-y-1 touch-pan-x touch-pan-y">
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
        <div className="flex min-w-0">
          <div data-testid="song-chord-overview-labels" className="flex-none space-y-1" style={{ width: `calc(${labelGutter})` }}>
            {chords.map((chord) => <div key={chord.name} data-testid="song-chord-label" className="flex h-[calc(96px*var(--overview-zoom))] items-center justify-end pr-3 font-mono text-sm font-medium leading-none text-foreground sm:h-[calc(128px*var(--overview-zoom))] lg:h-[calc(144px*var(--overview-zoom))]">
              <span data-testid="song-chord-name">{chord.name}</span>
            </div>)}
          </div>
          <div data-testid="song-chord-overview-scroll" className="ml-1 min-w-0 flex-1 overflow-x-auto overscroll-x-contain touch-pan-x">
            <div className="w-max space-y-1">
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
