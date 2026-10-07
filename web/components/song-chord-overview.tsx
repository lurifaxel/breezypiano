'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

import { parseSongKey, type SongChordOverviewItem } from '@/lib/song-chord-overview';
import { visibleKeyboardNoteLabel } from '@/lib/keyboard-labels';
import { standardPianoWhiteKeyWidthClass } from '@/lib/piano-keyboard-layout';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Input } from './ui/input';

type SongChordOverviewProps = {
  songKey: string;
  chords: SongChordOverviewItem[];
  range: { startMidi: number; endMidi: number; tonicMidi: number };
  showNoteNames?: boolean;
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
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [focusedRow, setFocusedRow] = useState<number | null>(null);
  const [tappedRow, setTappedRow] = useState<number | null>(null);
  const [pointerType, setPointerType] = useState<'mouse' | 'touch' | 'keyboard'>('mouse');
  const handledKeyEditorCommand = useRef(0);
  const keyEditorActions = useRef<{ begin: () => void; finish: (value?: string) => void }>({ begin: () => {}, finish: () => {} });
  const inputId = useId();
  const expanded = controlledExpanded ?? internalExpanded;
  const midiKeys = Array.from({ length: range.endMidi - range.startMidi + 1 }, (_, index) => range.startMidi + index);
  const whiteKeys = midiKeys.filter((midi) => !isBlackKey(midi));
  const keyPrecedingWhites = whiteKeys.filter((midi) => midi < range.tonicMidi).length;
  const keyLeft = `${((keyPrecedingWhites + (isBlackKey(range.tonicMidi) ? 0 : 0.5)) / whiteKeys.length) * 100}%`;
  const gridTemplateColumns = `calc(${Math.max(0, ...chords.map(({ name }) => name.length))}ch + 1rem) max-content`;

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

  const miniKeyboard = (chord: SongChordOverviewItem) => {
    const rowStart = Math.min(range.tonicMidi, ...chord.midiNotes) - 2;
    const rowEnd = Math.max(range.tonicMidi, ...chord.midiNotes) + 2;
    const rowMidiKeys = Array.from(
      { length: rowEnd - rowStart + 1 },
      (_, index) => rowStart + index,
    );
    const rowWhiteKeys = rowMidiKeys.filter((midi) => !isBlackKey(midi));
    const rowKeyPrecedingWhites = rowWhiteKeys.filter(
      (midi) => midi < range.tonicMidi,
    ).length;
    const rowTonicOffset =
      rowKeyPrecedingWhites + (isBlackKey(range.tonicMidi) ? 0 : 0.5);
    const songKeyAnchorUnits =
      keyPrecedingWhites + (isBlackKey(range.tonicMidi) ? 0 : 0.5);
    const songKeyAnchor = songKeyAnchorUnits / whiteKeys.length;
    const left = `${((songKeyAnchorUnits - rowTonicOffset) / whiteKeys.length) * 100}%`;
    const width = `${(rowWhiteKeys.length / whiteKeys.length) * 100}%`;
    const rowBlackKeyWidth = `${(0.66 / rowWhiteKeys.length) * 100}%`;

    return (
      <div
        data-testid="song-chord-keyboard-track"
        className="relative h-[70px] w-max"
      >
        <div data-testid="song-chord-pitch-grid" className="relative flex h-full w-max">
          {whiteKeys.map((midi) => <span key={midi} aria-hidden="true" data-pitch-slot={midi} className={`h-full flex-none ${standardPianoWhiteKeyWidthClass}`} />)}
          <span data-testid="song-chord-name" className="absolute z-10 whitespace-nowrap font-mono text-sm font-medium leading-none text-foreground" style={{ left, top: 'calc(50% + 7px)', transform: 'translate(-100%, -50%) translateX(-0.5rem)' }}>{chord.name}</span>
          <figure
            aria-label={`${chord.name} piano keys`}
            data-testid="song-chord-mini-keyboard"
            data-song-key-anchor={songKeyAnchor.toFixed(5)}
            className="absolute top-3.5 h-14 overflow-hidden rounded-b border border-white/20 bg-zinc-950"
            style={{ left, width }}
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
                    width: rowBlackKeyWidth,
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

  return <section data-testid="song-chord-overview" className="space-y-2 rounded-xl border border-white/8 bg-black/10 p-3 sm:p-4">
    <div className="flex items-center justify-between gap-3">
      <h3 className="text-sm font-medium text-foreground">Chords in this song</h3>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={`${expanded ? 'Collapse' : 'Expand'} chords in this song`} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? <ChevronUp /> : <ChevronDown />}
      </Button>
    </div>
    {expanded ? <div className="space-y-2">
      <div data-testid="song-chord-overview-scroll" className="min-w-0 overflow-x-auto overscroll-x-contain touch-pan-x">
      <div className="mx-auto w-max space-y-2">
      <div className="grid w-max items-end gap-x-3" style={{ gridTemplateColumns }}>
        <span aria-hidden="true" />
        <div className="relative h-8 w-max">
          <div data-testid="song-chord-pitch-grid" className="relative flex h-full w-max">
            {whiteKeys.map((midi) => <span key={midi} aria-hidden="true" data-pitch-slot={midi} className={`h-full flex-none ${standardPianoWhiteKeyWidthClass}`} />)}
          {editingKey ? <dialog open aria-label="Edit song key" className="absolute top-0 z-20 m-0 flex max-w-none items-center gap-1 rounded-lg border border-amber-300/30 bg-zinc-900 p-1 text-foreground shadow-xl" style={{ left: keyLeft, transform: 'translateX(-50%)' }}>
            <label className="sr-only" htmlFor={inputId}>Song key</label>
            <Input id={inputId} aria-label="Song key" aria-invalid={keyError} value={keyDraft} onChange={(event) => { setKeyDraft(event.target.value); setKeyError(false); }} onKeyDown={(event) => {
              if (event.key === 'Enter') { event.preventDefault(); finishKeyEdit(); }
              if (event.key === 'Escape') { event.preventDefault(); setEditingKey(false); setKeyError(false); }
            }} className="h-7 w-20 px-2 text-center font-mono text-xs" autoFocus />
            <Button type="button" size="xs" onClick={() => finishKeyEdit()}>Save key</Button>
            <Button type="button" variant="ghost" size="xs" aria-label="Cancel key edit" onClick={() => { setEditingKey(false); setKeyError(false); }}>Cancel</Button>
          </dialog> : <Button type="button" variant="ghost" size="xs" aria-label={`Song key ${songKey}, edit`} data-testid="song-key-marker" onClick={beginKeyEdit} onDoubleClick={beginKeyEdit} className="absolute top-0 z-10 -translate-x-1/2 px-1 font-mono text-xs font-semibold text-amber-200" style={{ left: keyLeft }} title={`Song key ${songKey}`}>
            {songKey}
          </Button>}
          </div>
        </div>
      </div>
      {keyError ? <p role="alert" className="text-xs text-destructive">Enter a major or minor key, such as D or Bm.</p> : null}
      <div className="space-y-2">
        {chords.map((chord, index) => {
          const detailVisible = hoveredRow === index || focusedRow === index || (pointerType === 'touch' && tappedRow === index);
          return <button
            key={chord.name}
            data-testid="song-chord-overview-row"
            aria-label={`${chord.name} chord keyboard`}
            type="button"
            className="relative grid w-max items-center gap-x-3 rounded-md bg-transparent text-left outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
            style={{ gridTemplateColumns }}
            onPointerEnter={() => setHoveredRow(index)}
            onPointerLeave={() => setHoveredRow((current) => current === index ? null : current)}
            onPointerDown={(event) => { if (event.pointerType === 'touch') { setPointerType('touch'); setFocusedRow(null); } else setPointerType('mouse'); }}
            onClick={() => { if (pointerType === 'touch') setTappedRow((current) => current === index ? null : index); }}
            onKeyDown={() => { setPointerType('keyboard'); }}
            onFocus={() => setFocusedRow(index)}
            onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusedRow(null); }}
          >
            <span aria-hidden="true" />
            {miniKeyboard(chord)}
            {detailVisible ? <span role="tooltip" className="absolute -top-5 left-1 z-20 rounded bg-zinc-950 px-1.5 py-0.5 text-xs font-medium text-amber-200 shadow">{chord.romanNumeral}</span> : null}
          </button>;
        })}
      </div>
      </div>
      </div>
    </div> : null}
  </section>;
}
