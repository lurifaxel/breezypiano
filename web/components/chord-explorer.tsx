'use client';

import {
  Fragment,
  type CSSProperties,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import Image from 'next/image';
import { createPortal } from 'react-dom';
import { SidebarBrand } from '@/components/sidebar-brand';
import { reportAppError } from '@/lib/app-diagnostics';
import {
  Camera,
  CameraOff,
  ChevronDown,
  CircleAlert,
  GripVertical,
  Library,
  Menu,
  MoreHorizontal,
  Music2,
  PanelLeft,
  Pencil,
  Pin,
  Plus,
  ScanLine,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  chordInversions,
  chordTheory,
  chordTheoryEntries,
  chordVoicingMatches,
  analyzeChord,
  identifyChord,
  inversionName,
  noteNames,
  notesInExpectedChord,
  parseChord,
  parseTone,
  parseToneAsChord,
  projectChordNotesToVoicing,
} from '@/lib/chords';
import { insertChordRowBreak, removeChordRowBreak, reorderChordRowBreaks, replaceProgressionChord, songChordEditName, songChordSelectionAfterClick } from '@/lib/song-edit';
import { loadDemoFrames, waitForDemo } from '@/lib/demo-replay';
import { inferFrames } from '@/lib/vision-client';
import { playFallbackChord, playSampledChord } from '@/lib/chord-audio';
import { heldKeyboardNotes, MidiChordLatch, MidiNoteHoldShortcut, parseMidiNoteMessage, sendMidiChord, sendMidiNote, shouldUseMidiPlayback, type MidiOutputLike } from '@/lib/midi';
import { captureMidiSequence, playMidiSequence, sequenceName, type MidiSequenceNote, type TimedMidiEvent } from '@/lib/midi-sequence';
import { transposeChordName, transposeMidiNotes, transposeMidiSequence } from '@/lib/song-transpose';
import { chordShardScoreNotes, chordShardSequence, defaultChordShardMode, type ChordShardMode } from '@/lib/song-shards';
import { chordDropIntent, chordDropPreview, chordIndexesForHand, chordLaneDropIntent, emptyChordHandGroups, groupChordPair, moveChordToHand, removeChordFromGroups, reorderChordInHand, reorderChordItems, reorderChordTimings, settledDragBounds, type ChordHand, type ChordDropPreview } from '@/lib/song-groups';
import { DEFAULT_SONG_BPM, guideChordMode, normalizeSongBpm, metronomeBeat, rescaleSongPlaybackCursor, scoreChordAnnotationAt, songFallingCountInMs, songFallingCursorAt, songLeadInDurationMs, songGuideHasReleasedNotes, songNoteStartAtSectionRepeat, songPlaybackContainingIndexAt, songPlaybackCursorAfterTarget, songPlaybackCursorAt, songPlaybackEndMs, songPlaybackFrameAt, songPlaybackIndexAfterNoteCluster } from '@/lib/song-playback';
import { analyzeTiming, type TimingEvent } from '@/lib/timing-analysis';
import { buildGuideVisualShardStates, createGuideRunContext, logGuideEvent, logGuideVerboseEvent, setGuideLoggerVerbose, startGuideRun } from '@/lib/guide-logger';
import { logAppEvent } from '@/lib/app-logger';
import { buildSongNoteTimeline, noteTimelineClusters, projectNoteEventsToChordLabels } from '@/lib/song-note-timeline';
import { buildAiContextPulse, readAiCapability, type AiCapabilityState, type AiReadRequest } from '@/lib/ai-capabilities';
import { createAiActionRejection } from '@/lib/ai-diagnostics';
import { appendSequenceShardData } from '@/lib/ai-song-sequence';
import { deleteMemory, readStoredMemories, writeStoredMemories, type AiMemory } from '@/lib/ai-memory';
import { enabledSongViewModes, resolveSongViewMode, songViewFeatures } from '@/lib/song-view-features';
import { appendPracticeActivity, readPracticeActivity, readPracticeActivitySummary, syncPracticeActivity, flushPracticeActivity, countPracticeActivity, clearAccountPracticeActivityCache } from '@/lib/practice-activity-store';
import { capturePracticeAnalytics } from '@/lib/product-analytics';
import type { PracticeActivityEvent } from '@/lib/practice-activity';
import { includeActivitySummary, showActivitySummarySetting, ACTIVITY_SUMMARY_SETTING_KEY } from '@/lib/practice-activity-settings';
import { getSupabase } from '@/lib/supabase';
import { readBrowserData, writeBrowserData } from '@/lib/browser-persistence';
import { isOpenAiTranscriptionEnabled } from '@/lib/voice-activity';
import { isInteractiveShortcutTarget, shouldClearChordOnEscape } from '@/lib/global-keyboard-shortcuts';

import { PianoKeyboard } from './piano-keyboard';
import { useGlobalPianoZoom } from './use-global-piano-zoom';
import { SongChordOverview } from './song-chord-overview';
import { readChordOverviewZoom, setChordOverviewZoom } from '@/lib/chord-overview-zoom';
import { PracticeActivitySetting } from './practice-activity-setting';
import { computerKeyboardNote } from '@/lib/computer-keyboard';
import { scientificToneLabel } from '@/lib/keyboard-labels';
import { AiCoach } from './ai-coach';
import { SongNoteTimeline, SongStaffNotation } from './song-note-timeline';
import { createEmptyScoreGraph, normalizeScoreDraft, SCORE_TICKS_PER_QUARTER, type ScoreGraph } from '@/lib/score-graph';
import { prepareSongsForStorage, projectScoreToSongSections } from '@/lib/score-song-storage';
import { buildSongChordOverview, parseSongKey, songKeyForEdit, songKeyFromSignature, transposeSongKey } from '@/lib/song-chord-overview';
import { describeAiAction, type AiAction } from '@/lib/ai-actions';
import { handleSongDeletionVoiceConfirmation } from '@/lib/voice-turn';
import { normalizeSpotifyTrackUrl, spotifyTrackUri } from '@/lib/spotify';
import { applyScoreCommand } from '@/lib/score-commands';
import { AccountSettings } from '@/app/components/account-settings';
import { AccountAuthDialog } from './account-auth-dialog';
import { SidebarAccountMenu } from './sidebar-account-menu';
import { writeBrowserCredentials } from '@/lib/browser-persistence';
import { parseNavigationState, serializeNavigationState, shouldShowNewSongShortcut, shouldCloseSettingsOnEscape, type AppView, type SongVisualMode } from '@/lib/navigation-state';
import { SpotifyTrackControls, type SpotifyPlaybackAccess } from './spotify-track-controls';
import { SongHeaderLayout, SongPlaybackSettings } from './song-playback-settings';
import { SpotifyTrackMenu } from './spotify-track-menu';
import { SettingsDialogFrame, type SettingsSection } from './settings-sidebar-menu';
import { AppearanceSettingsPanel } from './appearance-settings-panel';
import { applyAppearanceTheme, readAppearanceTheme, saveAppearanceTheme } from '@/lib/appearance-theme';
import { DiagnosticsSettingsPanel } from './diagnostics-settings-panel';
import type { AccountData } from '@/lib/account-persistence';
import { isBrowserPersistenceMode, updateAccountPersistenceMode } from '@/lib/account-persistence-mode';

const currentTimestamp = () => Date.now();

type ChordExplorerProps = {
  initialChord?: string;
  initialDemoMode?: boolean;
  initialAuthOpen?: boolean;
};

const settingsKey = 'breezypiano-settings';
const pinnedChordsKey = 'breezypiano-pinned-chords';
const sidebarWidthKey = 'breezypiano-sidebar-width';
const sidebarWidthEvent = 'breezypiano-sidebar-width-change';
const minSidebarWidth = 220;
const maxSidebarWidth = 520;
const minMainPaneWidth = 320;
let sidebarWidthInMemory = 256;
const subscribeSidebarWidth = (callback: () => void) => {
  window.addEventListener('storage', callback);
  window.addEventListener(sidebarWidthEvent, callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener(sidebarWidthEvent, callback);
  };
};
const readSidebarWidthPreference = () => {
  try {
    const value = Number(window.localStorage.getItem(sidebarWidthKey));
    return Number.isFinite(value) && value > 0 ? value : sidebarWidthInMemory;
  } catch {
    return sidebarWidthInMemory;
  }
};
const saveSidebarWidthPreference = (width: number) => {
  sidebarWidthInMemory = width;
  try { window.localStorage.setItem(sidebarWidthKey, String(width)); } catch { /* Storage can be disabled by browser policy. */ }
  window.dispatchEvent(new Event(sidebarWidthEvent));
};
const subscribeViewportWidth = (callback: () => void) => {
  window.addEventListener('resize', callback);
  return () => window.removeEventListener('resize', callback);
};
const constrainSidebarWidth = (preferred: number, viewportWidth: number) => {
  const maximum = Math.max(minSidebarWidth, Math.min(maxSidebarWidth, viewportWidth - minMainPaneWidth - 32));
  return Math.max(minSidebarWidth, Math.min(preferred, maximum));
};
const songsKey = 'breezypiano-songs';
const songGroupsKey = 'breezypiano-song-groups';
const scrollPositionKey = 'breezypiano-scroll-position';
const navigationKey = 'breezypiano-navigation';
const sidebarCollapsedKey = 'breezypiano-sidebar-collapsed';
const guidedResultsKey = 'breezypiano-guided-results';
const MIDI_ANALYSIS_DEBOUNCE_MS = 400;
const MIDI_CAPTURE_SETTLE_MS = 900;
const EMPTY_PITCHES: number[] = [];
let accountSettings: Record<string, unknown> = {};

type SongSection = { id: string; name: string; progression: string; lyrics?: string; lyricsByRow?: string[]; lyricChords?: Array<{ index: number; chord: string }>; repeats?: number; chordVoicings?: number[][]; midiSequences?: MidiSequenceNote[][]; chordModes?: ChordShardMode[]; chordGroups?: { left: number[]; right: number[] }; chordRowBreaks?: number[]; chordTimings?: Array<{ startTick: number; durationTicks: number; noteIds?: string[] }>; noteEvents?: Array<{ id: string; pitch: number; start: number; duration: number; hand: 'left' | 'right'; velocity?: number }>; repeatRegions?: Array<{ id: string; startMeasureIndex: number; endMeasureIndex: number; times: number }> };
const emptySongSection = (songId: string): SongSection => ({ id: `empty-${songId}`, name: 'New section', progression: '', repeats: 1 });
type Song = { id: string; title: string; artist: string; sections: SongSection[]; score?: ScoreGraph; songKey?: string; transposeOffset?: number; bpm?: number; spotifyTrackUrl?: string };
type SongGroup = { id: string; name: string; songIds: string[] };
type GuidedResult = { id: string; songId: string; sectionId: string; targetChord: string; playedNotes: number[]; matched: boolean; timestamp: number; timingOffsetMs?: number; timingSource?: 'midi' | 'microphone' };
type ActiveChordInput = { songId: string; sectionId: string; rowStartIndex: number };
type SelectedSongChord = { songId: string; sectionId: string; chordIndex: number };
type InlineSongChordEdit = SelectedSongChord & { value: string };
type SongHistory = { present: string | null; past: string[]; future: string[]; undoTarget: string | null; redoTarget: string | null; groupedEditStart: string | null };
type ProgressionChord = { name: string; repeats?: number; midiNotes?: number[]; midiSequence?: MidiSequenceNote[]; mode: ChordShardMode };
type SongGuideChord = ProgressionChord & {
  sectionId: string;
  sectionIndex: number;
  chordIndex: number;
  sectionName: string;
  sectionRepeat: number;
  chordRepeat: number;
};

const lyricEditorText = (root: HTMLElement) => (root.innerText ?? root.textContent ?? '').replace(/\r\n/g, '\n');
const sectionTimingGrid = (song: Song | undefined, sectionId: string) => {
  const signature = song?.score?.measures.find((measure) => measure.sectionId === sectionId)?.timeSignature ?? { beats: 4, beatType: 4 };
  return { unitsPerMeasure: signature.beats, unitTicks: SCORE_TICKS_PER_QUARTER * 4 / signature.beatType };
};

type SongSectionNameInputProps = {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
};

const SongSectionNameInput = ({ ariaLabel, value, onChange }: SongSectionNameInputProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const resizeToContent = useCallback(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.width = '0px';
    input.style.width = `${Math.max(48, input.scrollWidth + 20)}px`;
  }, []);

  useLayoutEffect(resizeToContent, [resizeToContent, value]);

  return <Input
    ref={inputRef}
    data-section-name
    aria-label={ariaLabel}
    value={value}
    onFocus={(event) => {
      event.currentTarget.select();
      window.requestAnimationFrame(resizeToContent);
    }}
    onChange={(event) => onChange(event.target.value)}
    style={{ width: `${Math.max(6, value.length + 1)}ch` }}
    className="h-7 w-auto min-w-0 flex-none border-transparent bg-transparent px-0 text-xs font-medium uppercase tracking-[0.14em] text-amber-200/80 focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none"
  />;
};

const parseProgressionChord = (chordValue: string, repeats: number | undefined, voicing: number[] | undefined, sequence: MidiSequenceNote[] | undefined, transposeOffset: number, chordMode: ChordShardMode | undefined): ProgressionChord | undefined => {
  const mode = guideChordMode(chordMode, sequence?.length ?? 0);
  const shiftedSequence = sequence?.length ? transposeMidiSequence(sequence, transposeOffset) : sequence;
  const displayedChordValue = transposeChordName(chordValue, transposeOffset);
  const savedVoicing = transposeMidiNotes(voicing ?? [], transposeOffset);
  const parsedCandidate = parseChord(displayedChordValue.replace(/\*$/, ''));
  const isPowerChord = chordValue[0] === chordValue[0]?.toUpperCase()
    && /^[A-G][#b]?5(?:\/[A-G][#b]?)?$/.test(chordValue.replace(/\*$/, ''));
  const tone = parseTone(displayedChordValue) && (savedVoicing.length === 1 || !isPowerChord)
    ? parseTone(displayedChordValue) : null;
  const parsed = tone ? null : parsedCandidate;
  if (parsed) {
    const midiNotes = savedVoicing.length && chordVoicingMatches(parsed, savedVoicing) ? savedVoicing : undefined;
    return { name: shiftedSequence?.length && mode === 'sequence' ? sequenceName(shiftedSequence) : parsed.name, repeats, midiNotes, midiSequence: shiftedSequence, mode };
  }
  if (tone) return { name: tone.name, repeats, midiNotes: [tone.midi], midiSequence: shiftedSequence, mode };
  if (chordValue === '?') return { name: '?', repeats, midiNotes: voicing, mode };
  return undefined;
};

const applyProgressionRepeat = (chords: ProgressionChord[], value: string | undefined) => {
  const repeats = Number(value);
  if (!chords.length || !Number.isFinite(repeats)) return false;
  chords[chords.length - 1] = { ...chords.at(-1)!, repeats };
  return true;
};

const parseProgression = (progression: string, chordVoicings: number[][] = [], midiSequences: MidiSequenceNote[][] = [], transposeOffset = 0, chordModes: ChordShardMode[] = []): ProgressionChord[] => {
  const tokens = progression.replace(/[×✕]/g, 'x').split(/[\s,|]+/).filter(Boolean);
  const chords: ProgressionChord[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token.toLowerCase() === 'x') {
      if (applyProgressionRepeat(chords, tokens[index + 1])) index += 1;
      continue;
    }
    const compact = token.match(/^(.*?)x(\d+)$/i);
    if (compact && !compact[1]) {
      applyProgressionRepeat(chords, compact[2]);
      continue;
    }
    const chordValue = compact?.[1] ?? token;
    const chord = parseProgressionChord(chordValue, compact ? Number(compact[2]) : undefined, chordVoicings[chords.length], midiSequences[chords.length], transposeOffset, chordModes[chords.length]);
    if (chord) chords.push(chord);
  }
  return chords;
};

const serializeProgression = (chords: ProgressionChord[]) =>
  chords.map((chord) => `${chord.name}${chord.repeats ? ` ×${chord.repeats}` : ''}`).join(' ');

const buildScoreForSections = (title: string, artist: string, sections: SongSection[]) => normalizeScoreDraft({
  title,
  artist,
  sections: sections.map((section) => ({
    id: section.id,
    name: section.name,
    repeatCount: section.repeats,
    lyrics: section.lyrics,
    lyricsByRow: section.lyricsByRow,
    chordGroups: section.chordGroups,
    chordRowBreaks: section.chordRowBreaks,
    notes: section.noteEvents?.map((note) => ({
      id: note.id,
      pitch: note.pitch,
      startTick: Math.round(note.start * SCORE_TICKS_PER_QUARTER),
      durationTicks: Math.max(1, Math.round(note.duration * SCORE_TICKS_PER_QUARTER)),
      hand: note.hand,
      velocity: note.velocity,
    })) ?? parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes).flatMap((chord, chordIndex) => {
      const startTick = section.chordTimings?.[chordIndex]?.startTick ?? chordIndex * SCORE_TICKS_PER_QUARTER * 4;
      const notes = chordShardScoreNotes(chord.midiNotes ?? parseChord(chord.name.replace(/\*$/, ''))?.midiNotes ?? [], chord.mode, chord.midiSequence);
      return notes.map((note, noteIndex) => ({
        id: `${section.id}-note-${chordIndex}-${noteIndex}`,
        pitch: note.pitch,
        startTick: startTick + Math.round(note.startBeat * SCORE_TICKS_PER_QUARTER),
        durationTicks: Math.max(1, Math.round(note.durationBeats * SCORE_TICKS_PER_QUARTER)),
        hand: note.pitch < 60 ? 'left' as const : 'right' as const,
      }));
    }),
  })),
  chordAnnotations: sections.flatMap((section) => parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes).map((chord, chordIndex) => {
    const prefix = `${section.id}-note-${chordIndex}-`;
    const midiSequence = chord.midiSequence ?? [];
    const pitches = chord.midiNotes ?? parseChord(chord.name.replace(/\*$/, ''))?.midiNotes ?? [];
    const sequence = chordShardSequence(pitches, defaultChordShardMode(chord.mode, midiSequence), midiSequence);
    const noteIds = section.chordTimings?.[chordIndex]?.noteIds ?? section.noteEvents
      ?.filter((note) => Math.round(note.start * SCORE_TICKS_PER_QUARTER) === chordIndex * SCORE_TICKS_PER_QUARTER * 4)
      .map((note) => note.id)
      ?? sequence.map((_, noteIndex) => `${prefix}${noteIndex}`);
    return { id: `${section.id}-chord-${chordIndex}`, label: chord.name, noteIds, startTick: section.chordTimings?.[chordIndex]?.startTick ?? chordIndex * SCORE_TICKS_PER_QUARTER * 4, durationTicks: section.chordTimings?.[chordIndex]?.durationTicks ?? SCORE_TICKS_PER_QUARTER * 4, provenance: 'authored' as const };
  }).filter((annotation) => annotation.noteIds.length)),
  repeats: sections.flatMap((section) => (section.repeatRegions ?? []).map((repeat) => ({ id: repeat.id, startMeasureId: `${section.id}-measure-${repeat.startMeasureIndex + 1}`, endMeasureId: `${section.id}-measure-${repeat.endMeasureIndex + 1}`, times: repeat.times }))),
});

const retimeLinkedChordNotes = (section: SongSection, chords: ProgressionChord[], timings: NonNullable<SongSection['chordTimings']>) => {
  if (!section.noteEvents) return section.noteEvents;
  return section.noteEvents.map((note) => {
    const chordIndex = timings.findIndex((timing) => timing.noteIds?.includes(note.id));
    if (chordIndex < 0) return note;
    const timing = timings[chordIndex]!;
    const linked = section.noteEvents!.filter((candidate) => timing.noteIds?.includes(candidate.id));
    const isSequence = chords[chordIndex]?.mode === 'sequence';
    const sequenceStart = Math.min(...linked.map((item) => item.start));
    const relativeStart = note.start - sequenceStart;
    return {
      ...note,
      start: timing.startTick / SCORE_TICKS_PER_QUARTER + (isSequence ? relativeStart : 0),
      duration: isSequence ? note.duration : timing.durationTicks / SCORE_TICKS_PER_QUARTER,
    };
  });
};

const songGuideChords = (song: Song): SongGuideChord[] =>
  song.sections.flatMap((section, sectionIndex) =>
    Array.from({ length: Math.max(1, section.repeats ?? 1) }, (_, sectionRepeat) =>
        parseProgression(section.progression, section.chordVoicings, section.midiSequences, song.transposeOffset ?? 0, section.chordModes).flatMap((chord, chordIndex) =>
        Array.from({ length: Math.max(1, chord.repeats ?? 1) }, (_, chordRepeat) => ({
          ...chord,
          sectionId: section.id,
          sectionIndex,
          chordIndex,
          sectionName: section.name,
          sectionRepeat,
          chordRepeat,
        })),
      ),
    ).flat(),
  );

const songGuideIndexAfterChord = (song: Song, location: SelectedSongChord) => {
  const selectedIndex = songGuideChords(song).findIndex(
    (chord) => chord.sectionId === location.sectionId && chord.chordIndex === location.chordIndex,
  );
  return selectedIndex >= 0 ? selectedIndex + 1 : 0;
};

const songGuideTargetStart = (song: Song, target: SongGuideChord, notes: ReturnType<typeof buildSongNoteTimeline>) => {
  const annotation = song.score ? scoreChordAnnotationAt(song.score, target.sectionId, target.chordIndex) : undefined;
  if (annotation && song.score) {
    const firstSourceNote = song.score.notes
      .filter((note) => note.sectionId === target.sectionId && annotation.noteIds.includes(note.id))
      .sort((a, b) => a.startTick - b.startTick)[0];
    if (firstSourceNote) {
      const occurrenceStart = songNoteStartAtSectionRepeat(notes, target.sectionId, firstSourceNote.id, target.sectionRepeat);
      if (occurrenceStart !== undefined) return occurrenceStart;
      const occurrences = [...new Set(notes.filter((note) => note.sectionId === target.sectionId && note.id === firstSourceNote.id).map((note) => note.start))].sort((a, b) => a - b);
      return occurrences[target.sectionRepeat] ?? occurrences[0] ?? 0;
    }
  }
  const firstSequenceNote = target.midiSequence?.[0];
  const firstPitch = firstSequenceNote?.pitch ?? target.midiNotes?.[0];
  const starts = [...new Set(notes
    .filter((note) => note.sectionId === target.sectionId && note.chordIndex === target.chordIndex && (firstPitch === undefined || note.pitch === firstPitch))
    .map((note) => note.start - (firstSequenceNote?.start ?? 0)))].sort((a, b) => a - b);
  const occurrence = target.sectionRepeat * Math.max(1, target.repeats ?? 1) + target.chordRepeat;
  return starts[occurrence] ?? starts[0] ?? 0;
};

const normalizeMidiPitch = (midi: number) => ((midi % 12) + 12) % 12;

const matchesSongGuideChord = (
  chordName: string,
  playedNotes: number[],
  lenient: boolean,
  savedVoicing?: number[],
) => {
  const chord = parseChord(chordName);
  if (!chord || !playedNotes.length) return false;
  const expectedNotes = savedVoicing?.length ? savedVoicing : chord.midiNotes;

  if (lenient) {
    const playedPitches = new Set(playedNotes.map(normalizeMidiPitch));
    return expectedNotes.every((note) => playedPitches.has(normalizeMidiPitch(note)));
  }

  const expected = new Set(expectedNotes);
  const lowestExpected = Math.min(...expectedNotes);
  return expectedNotes.every((note) => playedNotes.includes(note))
    && playedNotes.every((note) => expected.has(note) || note < lowestExpected);
};

const getChordCompletion = (value: string) => {
  const compact = value.trim().replaceAll(' ', '');
  if (compact.length < 2) return null;
  const roots = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const suffixes = [
    '5', 'm', 'dim', 'dim7', 'aug', 'sus2', 'sus4', 'add9', '6', '7',
    'm7', 'maj7', '9', 'm9', 'maj9', '11', 'm11', '13', 'm13',
  ];
  return roots.flatMap((root) => suffixes.map((suffix) => `${root}${suffix}`)).find(
    (candidate) => candidate.toLowerCase().startsWith(compact.toLowerCase()) && candidate.length > compact.length && parseChord(candidate),
  ) ?? null;
};

const readStored = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const value = window.localStorage.getItem(key);
    const parsed = value ? JSON.parse(value) as T : fallback;
    return key === settingsKey && parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? { ...(parsed as Record<string, unknown>), ...accountSettings } as T
      : parsed;
  } catch {
    return fallback;
  }
};

const readStoredNoteNameSetting = () => {
  const settings = readStored<Record<string, unknown>>(settingsKey, {});
  return settings.showNoteNames === true || settings.showNoteNames === undefined;
};

const readStoredMidiSoundSetting = () => {
  const settings = readStored<Record<string, unknown>>(settingsKey, {});
  return settings?.playMidiSounds === true;
};

const readStoredMidiOutputSetting = () => {
  const settings = readStored<Record<string, unknown>>(settingsKey, {});
  return settings?.playSpeakerThroughMidi === true;
};

const hasStoredMidiOutputSetting = () => {
  const settings = readStored<Record<string, unknown>>(settingsKey, {});
  return typeof settings?.playSpeakerThroughMidi === 'boolean';
};

const readStoredLenientMidiMatchSetting = () => {
  const settings = readStored<Record<string, unknown>>(settingsKey, {});
  return settings?.lenientMidiMatching === true;
};

const readStoredVerboseGuideLoggingSetting = () => readStored<Record<string, unknown>>(settingsKey, {}).verboseGuideLogging !== false;

const subscribeToSettings = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  window.addEventListener('breezypiano-settings-change', onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('breezypiano-settings-change', onChange);
  };
};

const readSidebarCollapsedSetting = () => {
  if (typeof window === 'undefined') return false;
  try { return window.localStorage.getItem(sidebarCollapsedKey) === 'true'; } catch { return false; }
};

const subscribeToSidebarCollapsed = (onChange: () => void) => {
  window.addEventListener('storage', onChange);
  window.addEventListener('breezypiano-sidebar-change', onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener('breezypiano-sidebar-change', onChange);
  };
};

const saveSettings = (update: Record<string, unknown>) => {
  accountSettings = { ...accountSettings, ...update };
  try {
    const current = readStored<Record<string, unknown>>(settingsKey, {});
    if (isBrowserPersistenceMode()) window.localStorage.setItem(settingsKey, JSON.stringify({ ...current, ...update }));
    if (['openAiKey', 'selectedMidiInputId', 'selectedMidiOutputId'].some((key) => key in update)) {
      writeBrowserCredentials(Object.fromEntries(['openAiKey', 'selectedMidiInputId', 'selectedMidiOutputId'].filter((key) => key in update).map((key) => [key, update[key]])));
    }
    logAppEvent('settings.updated', { changedKeys: Object.keys(update), hasOpenAiKey: 'openAiKey' in update ? Boolean(update.openAiKey) : undefined });
  } catch {
    // Keep the setting usable for this session when storage is unavailable.
  }
  window.dispatchEvent(new Event('breezypiano-settings-change'));
};

const setAccountPersistenceMode = (mode: 'browser' | 'account') => {
  if (mode === 'browser') accountSettings = {};
  window.dispatchEvent(new Event('breezypiano-settings-change'));
};

const saveNoteNameSetting = (showNoteNames: boolean) => saveSettings({ showNoteNames });
const saveMidiSoundSetting = (playMidiSounds: boolean) => saveSettings({ playMidiSounds });
const saveMidiOutputSetting = (playSpeakerThroughMidi: boolean) => saveSettings({ playSpeakerThroughMidi });
const saveLenientMidiMatchSetting = (lenientMidiMatching: boolean) => saveSettings({ lenientMidiMatching });
const saveVerboseGuideLoggingSetting = (verboseGuideLogging: boolean) => saveSettings({ verboseGuideLogging });
const saveAiVoiceSetting = (aiVoiceEnabled: boolean) => saveSettings({ aiVoiceEnabled });
const saveAiRealtimeSetting = (aiRealtimeEnabled: boolean) => saveSettings({ aiRealtimeEnabled });
const saveAiTranscriptionSetting = (aiTranscriptionEnabled: boolean) => saveSettings({ aiTranscriptionEnabled });
const saveAiAutoSendSetting = (aiAutoSendEnabled: boolean) => saveSettings({ aiAutoSendEnabled });
const saveVerboseGuideSetting = saveVerboseGuideLoggingSetting;

type ParsedChord = NonNullable<ReturnType<typeof parseChord>>;
type ChordTheory = NonNullable<ReturnType<typeof chordTheory>>;

type ChordExplorerDetailsProps = {
  chord: ParsedChord;
  theory: ChordTheory | null;
  pinned: boolean;
  onPlay: () => void;
  onTogglePin?: () => void;
  midiAnalysis?: ReturnType<typeof analyzeChord>;
  inversions?: ParsedChord[];
  selectedInversion?: number;
  onSelectInversion?: (index: number) => void;
  sequence?: MidiSequenceNote[];
  onPlaySequence?: (sequence: MidiSequenceNote[]) => Promise<void>;
  mode?: ChordShardMode;
  onToggleMode?: (mode: ChordShardMode) => void;
  compact?: boolean;
};

function SongHeaderPortal({ targetId, children }: { targetId: string | null; children: ReactNode }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const timeout = window.setTimeout(() => setTarget(targetId ? document.getElementById(targetId) : null), 0);
    return () => window.clearTimeout(timeout);
  }, [targetId]);
  if (!targetId) return children;
  return target ? createPortal(children, target) : null;
}

export function ChordExplorerDetails({
  chord,
  theory,
  pinned,
  onPlay,
  onTogglePin,
  midiAnalysis,
  inversions = [],
  selectedInversion = 0,
  onSelectInversion,
  sequence,
  onPlaySequence,
  mode = 'chord',
  onToggleMode,
  compact = false,
}: ChordExplorerDetailsProps) {
  const canShowInversions = Boolean(onSelectInversion && inversions.length > 1);
  const playbackMode = defaultChordShardMode(mode, sequence);
  const [sequencePlaying, setSequencePlaying] = useState(false);
  const onPlaySequenceRef = useRef(onPlaySequence);
  const sequencePlaybackRef = useRef(0);
  useEffect(() => { onPlaySequenceRef.current = onPlaySequence; }, [onPlaySequence]);

  useEffect(() => {
    return () => {
      sequencePlaybackRef.current += 1;
      setSequencePlaying(false);
    };
  }, [sequence]);

  const playSequence = async () => {
    if (!sequence?.length || !onPlaySequenceRef.current) return;
    const playbackId = sequencePlaybackRef.current + 1;
    sequencePlaybackRef.current = playbackId;
    setSequencePlaying(true);
    const wait = (milliseconds: number) => new Promise<void>((resolve) => window.setTimeout(resolve, milliseconds));
    await playMidiSequence(
      chordShardSequence(chord.midiNotes, playbackMode, sequence),
      (pitch, duration) => onPlaySequenceRef.current?.([{ pitch, start: 0, duration }]),
      wait,
      () => sequencePlaybackRef.current === playbackId,
    );
    if (sequencePlaybackRef.current === playbackId) setSequencePlaying(false);
  };

  const renderTheory = () => (theory ? (
        <div className="mt-5 grid gap-2 rounded-lg border border-teal-300/12 bg-teal-300/5 p-3 text-sm">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-teal-200/80">Music theory</p>
          {chordTheoryEntries(theory).map(([label, value]) => (
            <p key={label} className="text-muted-foreground"><span className="font-medium text-foreground">{label}:</span>{' '}{value}</p>
          ))}
        </div>
      ) : null);
  const renderInversions = () => (canShowInversions ? (
        <div className="mt-4">
          <span className="mb-2 block text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Inversion
          </span>
          <ToggleGroup
            multiple={false}
            value={[String(selectedInversion)]}
            onValueChange={(value) => {
              const nextValue = value[0];
              if (nextValue) onSelectInversion?.(Number(nextValue));
            }}
            variant="outline"
            size="sm"
            spacing={0}
            className="grid w-[calc(100%-1px)] max-w-full grid-cols-4 sm:grid-cols-7"
          >
            {inversions.map((_, index) => (
              <ToggleGroupItem
                key={index}
                value={String(index)}
                aria-label={inversionName(index)}
                className="min-w-0 px-1 text-xs"
              >
                {inversionName(index).replace(' position', '').replace(' inversion', '')}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ) : null);

  return (
    <div data-testid="chord-details" className={compact ? 'p-3' : 'p-4'}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-1">
            <p className={`${compact ? 'text-3xl' : 'text-4xl'} font-heading font-semibold tracking-tight`}>
              {chord.name}
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 text-muted-foreground hover:text-foreground"
              aria-label={`Play ${chord.name}`}
              onClick={() => { if (playbackMode === 'sequence' && sequence?.length && onPlaySequence) void playSequence(); else onPlay(); }}
            >
              <Volume2 className="size-4" />
            </Button>
            {onTogglePin ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={`size-8 ${pinned ? 'text-amber-300' : 'text-muted-foreground hover:text-foreground'}`}
                aria-label={pinned ? `Unpin ${chord.name}` : `Pin ${chord.name}`}
                onClick={onTogglePin}
              >
                <Pin className="size-4" />
              </Button>
            ) : null}
          </div>
          {chord.displayName ? (
            <p className="mt-1 text-sm text-muted-foreground">{chord.displayName}</p>
          ) : null}
          {midiAnalysis?.confidence === 'likely' ? (
            <p className="mt-2 max-w-xl text-sm text-amber-200/80">
              Likely voicing. Missing chord tone: {midiAnalysis.omittedNotes.join(' and ')}. Add it to confirm this chord.
            </p>
          ) : null}
        </div>
        <div />
      </div>
      {onToggleMode ? (
        <ToggleGroup
          multiple={false}
          value={[playbackMode]}
          onValueChange={(value) => {
            const nextMode = value[0];
            if (nextMode === 'chord' || nextMode === 'sequence') onToggleMode(nextMode);
          }}
          variant="outline"
          size="sm"
          aria-label="Song chord display mode"
          className="mt-4"
        >
          <ToggleGroupItem value="chord" aria-label="Play as chord" onClick={() => onToggleMode('chord')}>Chord</ToggleGroupItem>
          <ToggleGroupItem value="sequence" aria-label="Play as sequence" onClick={() => onToggleMode('sequence')}>Sequence</ToggleGroupItem>
        </ToggleGroup>
      ) : null}
      {playbackMode === 'sequence' && sequence?.length ? (
        <div className="mt-4 rounded-lg border border-amber-300/15 bg-amber-300/5 p-3" data-testid="sequence-preview">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-amber-200/80">Sequence preview</p>
            <span className="text-xs text-muted-foreground">{sequencePlaying ? 'Playing' : 'Ready to play'}</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Recorded sequence notes">
            {sequence.map((note, index) => <span key={`${note.pitch}-${note.start}-${index}`} className="rounded border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs">{scientificToneLabel(note.pitch)} <span className="text-muted-foreground">+{Math.round(note.start)}ms · {Math.round(note.duration)}ms</span></span>)}
          </div>
        </div>
      ) : null}
      {renderInversions()}
      {renderTheory()}
    </div>
  );
}

const isChordRowSplitShortcut = (target: EventTarget | null, event: KeyboardEvent) =>
  target instanceof HTMLElement
  && Boolean(target.closest('[data-chord-shard]'))
  && (event.metaKey || event.ctrlKey)
  && event.key === 'Enter';

export function ChordExplorer({
  initialChord = 'C',
  initialDemoMode = false,
  initialAuthOpen = false,
}: ChordExplorerProps) {
  const liveCameraEnabled = process.env.NEXT_PUBLIC_ENABLE_LIVE_CAMERA === '1';
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraActive, setCameraActive] = useState(
    initialDemoMode,
  );
  const [demoMode, setDemoMode] = useState(
    initialDemoMode,
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [chordQuery, setChordQuery] = useState(initialChord);
  const showNoteNames = useSyncExternalStore(
    subscribeToSettings,
    readStoredNoteNameSetting,
    () => true,
  );
  const playMidiSounds = useSyncExternalStore(
    subscribeToSettings,
    readStoredMidiSoundSetting,
    () => false,
  );
  const playSpeakerThroughMidi = useSyncExternalStore(
    subscribeToSettings,
    readStoredMidiOutputSetting,
    () => false,
  );
  const lenientMidiMatching = useSyncExternalStore(
    subscribeToSettings,
    readStoredLenientMidiMatchSetting,
    () => false,
  );
  const verboseGuideLogging = useSyncExternalStore(subscribeToSettings, readStoredVerboseGuideLoggingSetting, () => true);
  useEffect(() => { setGuideLoggerVerbose(verboseGuideLogging); }, [verboseGuideLogging]);
  const playMidiSoundsRef = useRef(playMidiSounds);
  useEffect(() => {
    playMidiSoundsRef.current = playMidiSounds;
  }, [playMidiSounds]);
  const [selectedInversion, setSelectedInversion] = useState(0);
  const [selectedKeys, setSelectedKeys] = useState<number[]>(
    () => parseChord(initialChord)?.midiNotes ?? [],
  );
  const calculateSelectedSingleNote = () => (selectedKeys.length === 1 && !chordQuery.trim()
    ? noteNames(selectedKeys)[0] ?? null
    : null);
  const selectedSingleNote = calculateSelectedSingleNote();
  const selectedKeysRef = useRef(selectedKeys);
  const initialSelectedChord = parseToneAsChord(initialChord) ?? parseChord(initialChord);
  const lastRecognizedChordRef = useRef(initialSelectedChord && initialSelectedChord.quality !== 'tone'
    ? { notes: selectedKeys, name: initialSelectedChord.name, inversion: 0 }
    : null);
  const recordActivityRef = useRef<(input: Omit<PracticeActivityEvent, 'id' | 'occurredAt'>, occurredAt?: number) => void>(() => {});
  const applyMidiNotesRef = useRef<(notes: Iterable<number>, latestNote?: number) => void>(() => undefined);
  const [detectedNotes, setDetectedNotes] = useState<number[]>([]);
  const [midiAnalysis, setMidiAnalysis] = useState<ReturnType<typeof analyzeChord>>(null);
  const [recognitionStatus, setRecognitionStatus] = useState(
    initialDemoMode ? 'Collecting 25 frames' : 'Waiting for camera',
  );
  const [confidence, setConfidence] = useState(0);
  const midiAccessRef = useRef<MIDIAccess | null>(null);
  const midiInputRef = useRef<MIDIInput | null>(null);
  const midiOutputRef = useRef<MidiOutputLike | null>(null);
  const midiConnectPromiseRef = useRef<Promise<void> | null>(null);
  const attachFirstMidiInputRef = useRef<(access: MIDIAccess) => void>(() => {});
  const midiChordLatchRef = useRef(new MidiChordLatch());
  const activateCoachDictationRef = useRef<() => void>(() => {});
  const midiDictationShortcutRef = useRef(new MidiNoteHoldShortcut(() => activateCoachDictationRef.current()));
  const midiSequenceEventsRef = useRef<TimedMidiEvent[]>([]);
  const midiSequenceRecordingRef = useRef(false);
  const selectedMidiInputIdRef = useRef<string>('');
  const activeChordInputRef = useRef<ActiveChordInput | null>(null);
  const activeViewRef = useRef<AppView>('chord-explorer');
  const [selectedSongChordLocation, setSelectedSongChordLocation] = useState<SelectedSongChord | null>(null);
  const [inlineSongChordEdit, setInlineSongChordEdit] = useState<InlineSongChordEdit | null>(null);
  const chordNameInputRef = useRef<HTMLInputElement>(null);
  const splitSelectedSongChordRowRef = useRef<() => void>(() => {});
  const removeSelectedSongChordRowRef = useRef<() => boolean>(() => false);
  const undoSongEditRef = useRef<() => void>(() => {});
  const redoSongEditRef = useRef<() => void>(() => {});
  const editingSongChordLocationRef = useRef<SelectedSongChord | null>(null);
  const persistSongChordEditRef = useRef<(location: SelectedSongChord, name: string, voicing?: number[]) => void>(() => {});
  const focusedMidiChordKeyRef = useRef<string | null>(null);
  const lyricsFocusScrollRef = useRef<{ region: HTMLElement; top: number } | null>(null);
  const songChordEditMidiKeyRef = useRef<string | null>(null);
  const addChordNameToSectionRef = useRef<(songId: string, sectionId: string, chordNames: string, capturedSequence?: MidiSequenceNote[], mode?: ChordShardMode, rowBreakAfter?: boolean, insertAtIndex?: number) => void>(() => {});
  const setChordInputPreviewRef = useRef<(sectionId: string, rowStartIndex: number, value: string) => void>(() => {});
  const midiAnalysisTimerRef = useRef<number | null>(null);
  const midiHighlightTimerRef = useRef<number | null>(null);
  const midiCaptureFinalizeTimerRef = useRef<number | null>(null);
  const scheduleMidiCaptureFinalizeRef = useRef<() => void>(() => {});
  const midiHeldNotesRef = useRef<number[]>([]);
  const songGuideReleaseGateRef = useRef<Record<string, number[]>>({});
  const clearSongGuideReleaseNotesRef = useRef<(activeNotes: number[]) => void>(() => {});
  const pendingMidiCaptureRef = useRef<{ notes: number[]; key: string } | null>(null);
  const [midiMatchedChord, setMidiMatchedChord] = useState<string | null>(null);
  // Matched chips stay visible while the MIDI highlight is active.
  const midiFadingChord: string | null = null;
  const [midiActiveNotes, setMidiActiveNotes] = useState<number[]>([]);
  const [midiHeldNotes, setMidiHeldNotes] = useState<number[]>([]);
  const [songGuideTailPlaying, setSongGuideTailPlaying] = useState<Record<string, boolean>>({});
  const [songSequencePlayedNotes, setSongSequencePlayedNotes] = useState<number[]>([]);
  const songSequencePlayedNotesTimerRef = useRef<number | null>(null);
  const [songGuideAdvanceKey, setSongGuideAdvanceKey] = useState<string | null>(null);
  const [midiAnalysisPending, setMidiAnalysisPending] = useState(false);
  const [midiInputs, setMidiInputs] = useState<Array<{ id: string; name: string }>>([]);
  const [midiOutputs, setMidiOutputs] = useState<Array<{ id: string; name: string }>>([]);
  const [midiStatus, setMidiStatus] = useState<'connecting' | 'connected' | 'none' | 'unsupported' | 'denied'>(() => typeof navigator !== 'undefined' && 'requestMIDIAccess' in navigator ? 'connecting' : 'unsupported');
  const [midiConnectedName, setMidiConnectedName] = useState<string | null>(null);
  const [selectedMidiInputId, setSelectedMidiInputId] = useState(() => {
    const settings = readStored<Record<string, unknown>>(settingsKey, {});
    return typeof settings.selectedMidiInputId === 'string' ? settings.selectedMidiInputId : '';
  });
  const [selectedMidiOutputId, setSelectedMidiOutputId] = useState(() => {
    const settings = readStored<Record<string, unknown>>(settingsKey, {});
    return typeof settings.selectedMidiOutputId === 'string' ? settings.selectedMidiOutputId : '';
  });
  const [midiRefreshToken, setMidiRefreshToken] = useState(0);
  useEffect(() => {
    selectedMidiInputIdRef.current = selectedMidiInputId;
  }, [selectedMidiInputId]);
  const selectedMidiOutputIdRef = useRef(selectedMidiOutputId);
  useEffect(() => {
    selectedMidiOutputIdRef.current = selectedMidiOutputId;
  }, [selectedMidiOutputId]);
  const baseChord = useMemo(() => parseToneAsChord(chordQuery.replace(/\*$/, '')) ?? parseChord(chordQuery.replace(/\*$/, '')), [chordQuery]);
  const inversions = useMemo(
    () => (baseChord ? chordInversions(baseChord) : []),
    [baseChord],
  );
  const selectedChord = useMemo(() => {
    if (!baseChord || baseChord.name.includes('/')) return baseChord;
    const selected = inversions[selectedInversion] ?? baseChord;
    return chordQuery.trim().endsWith('*') ? { ...selected, name: `${selected.name}*` } : selected;
  }, [baseChord, chordQuery, inversions, selectedInversion]);
  const selectedTheory = useMemo(
    () => (selectedChord && selectedChord.quality !== 'tone' ? chordTheory(selectedChord) : null),
    [selectedChord],
  );
  const detectedChord = useMemo(
    () => identifyChord(detectedNotes),
    [detectedNotes],
  );
  const detectedNames = useMemo(
    () => detectedChord?.notes ?? noteNames(detectedNotes),
    [detectedChord, detectedNotes],
  );
  const [chordInputFocused, setChordInputFocused] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const chordCompletion = useMemo(() => {
    if (!chordInputFocused) return null;
    return getChordCompletion(chordQuery);
  }, [chordInputFocused, chordQuery]);
  const calculateHasChordQuery = () => (chordQuery.trim().length > 0 || (!selectedChord && selectedKeys.length > 0 && !midiAnalysisPending));
  const hasChordQuery = calculateHasChordQuery();

  const rememberRecognizedChord = useCallback((notes: number[], name: string, inversion = 0) => {
    const normalizedName = name.replace(/\*$/, '');
    const chord = parseToneAsChord(normalizedName) ?? parseChord(normalizedName);
    lastRecognizedChordRef.current = chord && chord.quality !== 'tone' ? { notes: [...notes], name, inversion } : null;
  }, []);

  const restoreLastRecognizedChord = () => {
    const chord = lastRecognizedChordRef.current;
    if (midiAnalysisTimerRef.current !== null) window.clearTimeout(midiAnalysisTimerRef.current);
    midiAnalysisTimerRef.current = null;
    setMidiAnalysisPending(false);
    if (!chord) {
      selectedKeysRef.current = [];
      setSelectedKeys([]);
      setChordQuery('');
      setSelectedInversion(0);
      setMidiAnalysis(null);
      return;
    }
    selectedKeysRef.current = chord.notes;
    setSelectedKeys(chord.notes);
    setChordQuery(chord.name);
    setSelectedInversion(chord.inversion);
    setMidiAnalysis(analyzeChord(chord.notes));
  };

  const finishKeyboardNotes = () => {
    setMidiMatchedChord(null);
    if (midiHighlightTimerRef.current !== null) window.clearTimeout(midiHighlightTimerRef.current);
    midiHighlightTimerRef.current = null;
    restoreLastRecognizedChord();
  };

  const handleChordNameChange = useCallback((value: string) => {
    setMidiAnalysisPending(false);
    setMidiAnalysis(null);
    setChordQuery(value);
    setSelectedInversion(0);
    const nextChord = parseToneAsChord(value.replace(/\*$/, '')) ?? parseChord(value.replace(/\*$/, ''));
    selectedKeysRef.current = nextChord?.midiNotes ?? [];
    setSelectedKeys(nextChord?.midiNotes ?? []);
    rememberRecognizedChord(nextChord?.midiNotes ?? [], value, 0);
  }, [rememberRecognizedChord]);

  const clearChord = useCallback(() => {
    setMidiAnalysisPending(false);
    setMidiAnalysis(null);
    setSelectedKeys([]);
    setChordQuery('');
    setSelectedInversion(0);
    lastRecognizedChordRef.current = null;
  }, []);

  const advanceInversion = useCallback(() => {
    if (!baseChord || baseChord.name.includes('/') || inversions.length < 2)
      return;
    const nextInversion = (selectedInversion + 1) % inversions.length;
    const nextKeys = inversions[nextInversion]?.midiNotes ?? selectedKeys;
    setSelectedInversion(nextInversion);
    setSelectedKeys(nextKeys);
    rememberRecognizedChord(nextKeys, baseChord.name, nextInversion);
  }, [baseChord, inversions, rememberRecognizedChord, selectedInversion, selectedKeys]);

  const toggleSelectedKey = (midi: number) => {
    recordActivityRef.current({ kind: 'note_selection', source: 'screen', pitch: midi });
    setMidiAnalysisPending(false);
    const currentKeys = selectedKeysRef.current;
    const nextKeys = currentKeys.includes(midi)
      ? currentKeys.filter((note) => note !== midi)
      : [...currentKeys, midi].sort((a, b) => a - b);
    selectedKeysRef.current = nextKeys;
    setSelectedKeys(nextKeys);
    const nextAnalysis = analyzeChord(nextKeys);
    setMidiAnalysis(nextAnalysis);
    setChordQuery(nextAnalysis?.chord.name ?? '?');
    setSelectedInversion(nextAnalysis?.inversion ?? 0);
    rememberRecognizedChord(nextKeys, nextAnalysis?.chord.name ?? '', nextAnalysis?.inversion ?? 0);
    const selectedSongChord = selectedSongChordLocation;
    if (selectedSongChord) persistSongChordEditRef.current(selectedSongChord, nextAnalysis?.chord.name ?? '?', nextKeys);
  };

  const commitMidiChordAnalysis = (notes: number[]) => {
    const nextAnalysis = analyzeChord(notes);
    setMidiAnalysis(nextAnalysis);
    setChordQuery(nextAnalysis?.chord.name ?? '');
    setSelectedInversion(nextAnalysis?.inversion ?? 0);
    if (nextAnalysis) rememberRecognizedChord(notes, nextAnalysis.chord.name, nextAnalysis.inversion);
  };

  const playChord = useCallback(async (midiNotes: number[], durationMs?: number, overlap = false) => {
    if (!midiNotes.length) return;
    const output = midiOutputRef.current;
    if (shouldUseMidiPlayback(playSpeakerThroughMidi, output)) {
      try {
        sendMidiChord(output, midiNotes, durationMs ?? 1200);
        return;
      } catch {
        // Fall through to app audio when the MIDI output disappears.
      }
    }
    const AudioContextConstructor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return;
    const context = audioContextRef.current ?? new AudioContextConstructor();
    audioContextRef.current = context;
    try {
      await playSampledChord(context, midiNotes, durationMs === undefined ? undefined : durationMs / 1000, overlap);
    } catch {
      // Keep the preview usable when the external sample host is unavailable.
      await playFallbackChord(context, midiNotes, durationMs === undefined ? undefined : durationMs / 1000, overlap);
    }
  }, [playSpeakerThroughMidi]);

  const playSequenceNote = async (notes: MidiSequenceNote[], overlap = false) => {
    const output = midiOutputRef.current;
    if (shouldUseMidiPlayback(playSpeakerThroughMidi, output)) {
      try {
        for (const note of notes) {
          sendMidiNote(output, note.pitch, 100, 'noteon');
          window.setTimeout(() => sendMidiNote(output, note.pitch, 0, 'noteoff'), Math.max(1, note.duration));
        }
        return;
      } catch {
        // Fall through to app audio when the MIDI output disappears.
      }
    }
    await playChord(notes.map((note) => note.pitch), Math.max(1, ...notes.map((note) => note.duration)), overlap);
  };

  const applyMidiNotes = (notes: Iterable<number>, latestNote?: number) => {
    const nextKeys = [...new Set(notes)].sort((a, b) => a - b);
    setMidiActiveNotes(nextKeys);
    if (!nextKeys.length) {
      finishKeyboardNotes();
      return;
    }
    setMidiAnalysisPending(true);
    selectedKeysRef.current = nextKeys;
    setSelectedKeys(nextKeys);
    const detected = identifyChord(nextKeys);
    const analysis = analyzeChord(nextKeys);
    if (detected && detected.quality !== 'tone') rememberRecognizedChord(nextKeys, detected.name, analysis?.inversion ?? 0);
    logGuideEvent('midiAttempt', { notes: nextKeys, detectedChord: detected?.name ?? null });
    setMidiMatchedChord(detected?.name ?? null);
    const focusedInput = activeChordInputRef.current;
    const editingSongChord = editingSongChordLocationRef.current;
    const midiChordKey = nextKeys.join(',');
    if (focusedInput) {
      pendingMidiCaptureRef.current = { notes: nextKeys, key: midiChordKey };
      const preview = detected && detected.quality !== 'tone' ? detected.name : scientificToneLabel(latestNote ?? nextKeys.at(-1)!);
      setChordInputPreviewRef.current(focusedInput.sectionId, focusedInput.rowStartIndex, preview);
    }
    if (focusedInput && midiCaptureFinalizeTimerRef.current !== null) {
      window.clearTimeout(midiCaptureFinalizeTimerRef.current);
      midiCaptureFinalizeTimerRef.current = null;
    }
    if (!detected) {
      focusedMidiChordKeyRef.current = null;
    }
    if (playMidiSoundsRef.current) void playChord(nextKeys);
    if (midiHighlightTimerRef.current !== null) window.clearTimeout(midiHighlightTimerRef.current);
    midiHighlightTimerRef.current = window.setTimeout(() => {
      setMidiMatchedChord(null);
      midiHighlightTimerRef.current = null;
    }, 3400);
    if (midiAnalysisTimerRef.current !== null) {
      window.clearTimeout(midiAnalysisTimerRef.current);
    }
    if (focusedInput) return;
    midiAnalysisTimerRef.current = window.setTimeout(() => {
      if (editingSongChord && songChordEditMidiKeyRef.current !== midiChordKey) {
        persistSongChordEditRef.current(editingSongChord, songChordEditName(detected?.name), nextKeys);
        songChordEditMidiKeyRef.current = midiChordKey;
      }
      commitMidiChordAnalysis(nextKeys);
      setMidiAnalysisPending(false);
      midiAnalysisTimerRef.current = null;
    }, MIDI_ANALYSIS_DEBOUNCE_MS);
  };
  useEffect(() => {
    applyMidiNotesRef.current = applyMidiNotes;
  });

  const scheduleMidiCaptureFinalize = () => {
    const pendingCapture = pendingMidiCaptureRef.current;
    const focusedInput = activeChordInputRef.current;
    if (!pendingCapture || !focusedInput || !midiSequenceRecordingRef.current) return;
    if (midiCaptureFinalizeTimerRef.current !== null) window.clearTimeout(midiCaptureFinalizeTimerRef.current);
    midiCaptureFinalizeTimerRef.current = window.setTimeout(() => {
      const capturedSequence = captureMidiSequence(midiSequenceEventsRef.current);
      const capturedNotes = [...new Set(pendingCapture.notes)].sort((a, b) => a - b);
      const detected = identifyChord(capturedNotes);
      const powerChord = capturedNotes.length === 2
        ? (() => {
            const root = capturedNotes.find((note) => capturedNotes.some((other) => (other - note + 12) % 12 === 7));
            return root === undefined ? null : parseChord(`${noteNames([root])[0]}5`);
          })()
        : null;
      const detectedChord = detected?.quality !== 'tone' ? detected : powerChord;
      const parsedName = detectedChord?.name ?? (capturedSequence.length === 1 ? scientificToneLabel(capturedSequence[0]!.pitch) : sequenceName(capturedSequence));
      const mode = detectedChord ? 'chord' : capturedSequence.length === 1 ? 'chord' : 'sequence';
      const currentFocus = activeChordInputRef.current;
      if (currentFocus && parsedName && capturedSequence.length) {
        addChordNameToSectionRef.current(currentFocus.songId, currentFocus.sectionId, parsedName, capturedSequence, mode);
        commitMidiChordAnalysis(pendingCapture.notes);
        pendingMidiCaptureRef.current = null;
        midiSequenceEventsRef.current = [];
        setMidiAnalysisPending(false);
      }
      midiCaptureFinalizeTimerRef.current = null;
    }, MIDI_CAPTURE_SETTLE_MS);
  };
  useEffect(() => {
    scheduleMidiCaptureFinalizeRef.current = scheduleMidiCaptureFinalize;
  });

  const releaseMidiNotes = (nextHeldNotes: number[]) => {
    setMidiActiveNotes(nextHeldNotes);
    clearSongGuideReleaseNotesRef.current([...new Set([...nextHeldNotes, ...computerHeldNotesRef.current.values()])]);
    focusedMidiChordKeyRef.current = null;
    // A repeated target can have the same MIDI signature as the previous target.
    setSongGuideAdvanceKey(null);
    if (!nextHeldNotes.length && !computerHeldNotesRef.current.size) scheduleMidiCaptureFinalizeRef.current();
  };

  const handleMidiMessage = (event: MIDIMessageEvent) => {
    const message = parseMidiNoteMessage(event.data ?? []);
    if (!message) return;
    midiDictationShortcutRef.current.handle(message);
    if (message.type === 'noteoff') {
      const noteId = midiActivityNotesRef.current.get(message.note);
      if (noteId) recordActivityRef.current({ kind: 'note_off', source: 'midi', noteId, pitch: message.note, velocity: message.velocity }, performance.timeOrigin + event.timeStamp);
      midiActivityNotesRef.current.delete(message.note);
    } else {
      const noteId = crypto.randomUUID();
      midiActivityNotesRef.current.set(message.note, noteId);
      recordActivityRef.current({ kind: 'note_on', source: 'midi', noteId, pitch: message.note, velocity: message.velocity }, performance.timeOrigin + event.timeStamp);
    }
    logGuideVerboseEvent('midiEvent', { type: message.type, note: message.note, velocity: message.velocity, timestamp: event.timeStamp });
    if (midiSequenceRecordingRef.current) midiSequenceEventsRef.current.push({ ...message, time: event.timeStamp });
    const nextHeldNotes = message.type === 'noteoff'
      ? midiHeldNotesRef.current.filter((note) => note !== message.note)
      : [...new Set([...midiHeldNotesRef.current, message.note])].sort((a, b) => a - b);
    midiHeldNotesRef.current = nextHeldNotes;
    setMidiHeldNotes([...new Set([...nextHeldNotes, ...computerHeldNotesRef.current.values()])].sort((a, b) => a - b));
    if (message.type === 'noteoff') releaseMidiNotes(nextHeldNotes);
    const nextNotes = midiChordLatchRef.current.handle(message);
    if (message.type === 'noteoff') {
      if (!nextHeldNotes.length && !computerHeldNotesRef.current.size) finishKeyboardNotes();
    } else if (nextNotes) applyMidiNotes(nextNotes, message.note);
  };

  const attachFirstMidiInput = (access: MIDIAccess) => {
    const inputs = [...access.inputs.values()];
    const outputs = access.outputs ? [...access.outputs.values()] : [];
    setMidiInputs(inputs.map((input) => ({ id: input.id, name: input.name || 'Unnamed MIDI input' })));
    setMidiOutputs(outputs.map((output) => ({ id: output.id, name: output.name || 'Unnamed MIDI output' })));
    const selectedInput = inputs.find((input) => input.id === selectedMidiInputIdRef.current);
    const nextInput = selectedInput ?? inputs[0];
    if (midiInputRef.current !== nextInput) midiDictationShortcutRef.current.reset();
    if (midiInputRef.current && midiInputRef.current !== nextInput) {
      midiInputRef.current.onmidimessage = null;
    }
    midiInputRef.current = nextInput ?? null;
    if (nextInput) {
      nextInput.onmidimessage = handleMidiMessage;
      setMidiConnectedName(nextInput.name || 'MIDI piano');
      setMidiStatus('connected');
    } else {
      setMidiConnectedName(null);
      setMidiStatus('none');
    }
    const selectedOutput = outputs.find((output) => output.id === selectedMidiOutputIdRef.current);
    const nextOutput = selectedOutput ?? outputs[0];
    midiOutputRef.current = nextOutput ?? null;
    if (nextOutput && !hasStoredMidiOutputSetting()) saveMidiOutputSetting(true);
  };
  useEffect(() => {
    attachFirstMidiInputRef.current = attachFirstMidiInput;
  });

  useEffect(() => {
    if (!('requestMIDIAccess' in navigator)) {
      return;
    }
    let cancelled = false;

    const connectMidi = () => {
      if (midiConnectPromiseRef.current) return midiConnectPromiseRef.current;
      const connection = (async () => {
       try {
        const access = await navigator.requestMIDIAccess();
        if (cancelled) return;
        midiAccessRef.current = access;
        attachFirstMidiInputRef.current(access);
        access.onstatechange = () => attachFirstMidiInputRef.current(access);
      } catch {
        setMidiStatus('denied');
        // MIDI is optional, so keep the rest of the Chord Explorer usable.
       } finally {
        midiConnectPromiseRef.current = null;
       }
      })();
      midiConnectPromiseRef.current = connection;
      return connection;
    };

    const retryFromUserInteraction = () => {
      void connectMidi();
    };

    void connectMidi();
    window.addEventListener('pointerdown', retryFromUserInteraction, {
      once: true,
    });
    window.addEventListener('keydown', retryFromUserInteraction, { once: true });
    window.addEventListener('focus', retryFromUserInteraction);
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', retryFromUserInteraction);
      window.removeEventListener('keydown', retryFromUserInteraction);
      window.removeEventListener('focus', retryFromUserInteraction);
      if (midiAccessRef.current) midiAccessRef.current.onstatechange = null;
      if (midiInputRef.current) midiInputRef.current.onmidimessage = null;
      midiDictationShortcutRef.current.reset();
      midiOutputRef.current = null;
      if (midiAnalysisTimerRef.current !== null) {
        window.clearTimeout(midiAnalysisTimerRef.current);
      }
      midiAccessRef.current = null;
      midiInputRef.current = null;
      midiConnectPromiseRef.current = null;
    };
  }, [midiRefreshToken]);

  const selectMidiInput = (inputId: string) => {
    selectedMidiInputIdRef.current = inputId;
    setSelectedMidiInputId(inputId);
    saveSettings({ selectedMidiInputId: inputId });
    if (midiAccessRef.current) attachFirstMidiInput(midiAccessRef.current);
  };

  const selectMidiOutput = (outputId: string) => {
    selectedMidiOutputIdRef.current = outputId;
    setSelectedMidiOutputId(outputId);
    saveSettings({ selectedMidiOutputId: outputId });
    if (midiAccessRef.current) attachFirstMidiInput(midiAccessRef.current);
  };

  useEffect(() => {
    const describeTarget = (target: EventTarget | null) => {
      const element = target instanceof HTMLElement ? target : null;
      const label = element?.getAttribute('aria-label') ?? element?.getAttribute('title') ?? '';
      const secretInput = element instanceof HTMLInputElement
        && (element.type === 'password' || /api.?key|password|secret|token|credential/i.test(`${label} ${element.name} ${element.id}`));
      return {
        target: element?.tagName.toLowerCase() ?? 'unknown',
        role: element?.getAttribute('role') ?? null,
        name: label || null,
        id: element?.id || null,
        editable: Boolean(element?.matches('input, textarea, select, [contenteditable="true"]')),
        secretInput,
      };
    };
    const handleClick = (event: MouseEvent) => logGuideVerboseEvent('rawClick', { ...describeTarget(event.target), x: Math.round(event.clientX), y: Math.round(event.clientY), modifiers: { alt: event.altKey, ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey } });
    const handleKeydown = (event: KeyboardEvent) => {
      const target = describeTarget(event.target);
      logGuideVerboseEvent('rawKeyboardPress', {
        ...target,
        key: target.secretInput ? '[redacted]' : event.key,
        code: target.secretInput ? '[redacted]' : event.code,
        repeat: event.repeat,
        modifiers: { alt: event.altKey, ctrl: event.ctrlKey, meta: event.metaKey, shift: event.shiftKey },
      });
    };
    document.addEventListener('click', handleClick, true);
    document.addEventListener('keydown', handleKeydown, true);
    const handleSongEditingShortcut = (event: KeyboardEvent, isChordInput: boolean) => {
      if (activeViewRef.current === 'songs' && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redoSongEditRef.current();
        else undoSongEditRef.current();
        return true;
      }
      if (!isChordInput && (event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        splitSelectedSongChordRowRef.current();
        return true;
      }
      if (activeViewRef.current === 'songs' && !isChordInput && event.key === 'Backspace' && removeSelectedSongChordRowRef.current()) {
        event.preventDefault();
        return true;
      }
      return false;
    };
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const target = event.target;
        if (target instanceof HTMLElement && target.matches('input, textarea, select, [contenteditable="true"]')) {
          target.blur();
          return;
        }
        if (!shouldClearChordOnEscape(target)) return;
        clearChord();
        return;
      }
      const target = event.target;
      const isChordInput = target instanceof HTMLInputElement && target.getAttribute('aria-label')?.startsWith('Add chord to ');
      if (isInteractiveShortcutTarget(target) && !isChordInput && !isChordRowSplitShortcut(target, event)) return;
      if (handleSongEditingShortcut(event, Boolean(isChordInput))) return;
      if (event.key.toLowerCase() === 'i') {
        event.preventDefault();
        logGuideEvent('keyboardAction', { key: event.key, action: 'advanceInversion', handled: true, prevented: true });
        advanceInversion();
      } else if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        logGuideEvent('keyboardAction', { key: event.key, action: 'toggleNoteNames', handled: true, prevented: true });
        saveNoteNameSetting(!readStoredNoteNameSetting());
      } else if (event.key === ' ' && !event.repeat) {
        event.preventDefault();
        logGuideEvent('keyboardAction', { key: event.key, action: 'playChord', handled: true, prevented: true });
        void playChord(selectedKeysRef.current);
      }
    };
    const handleComputerNoteDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) return;
      const target = event.target;
      const isChordInput = target instanceof HTMLInputElement && (target.id === 'chord-name' || target.getAttribute('aria-label')?.startsWith('Add chord to '));
      if (isInteractiveShortcutTarget(target) && !isChordInput) return;
      const note = computerKeyboardNote(event.code, event.altKey, event.shiftKey);
      if (note === null) return;
      event.preventDefault();
      if (event.repeat) return;
      computerHeldNotesRef.current.set(event.code, note);
      setMidiHeldNotes([...new Set([...midiHeldNotesRef.current, ...computerHeldNotesRef.current.values()])].sort((a, b) => a - b));
      const activityNote = { id: crypto.randomUUID(), pitch: note, velocity: 100 };
      computerActivityNotesRef.current.set(event.code, activityNote);
      recordActivityRef.current({ kind: 'note_on', source: 'computer-keyboard', noteId: activityNote.id, pitch: note, velocity: activityNote.velocity }, performance.timeOrigin + event.timeStamp);
      if (midiSequenceRecordingRef.current) midiSequenceEventsRef.current.push({ type: 'noteon', note, time: event.timeStamp });
      applyMidiNotesRef.current(computerHeldNotesRef.current.values(), note);
    };
    const handleComputerNoteUp = (event: KeyboardEvent) => {
      const note = computerHeldNotesRef.current.get(event.code);
      if (note === undefined) return;
      computerHeldNotesRef.current.delete(event.code);
      setMidiHeldNotes([...new Set([...midiHeldNotesRef.current, ...computerHeldNotesRef.current.values()])].sort((a, b) => a - b));
      const activityNote = computerActivityNotesRef.current.get(event.code);
      if (activityNote) recordActivityRef.current({ kind: 'note_off', source: 'computer-keyboard', noteId: activityNote.id, pitch: activityNote.pitch, velocity: 0 }, performance.timeOrigin + event.timeStamp);
      computerActivityNotesRef.current.delete(event.code);
      if (midiSequenceRecordingRef.current) midiSequenceEventsRef.current.push({ type: 'noteoff', note, time: event.timeStamp });
      const remainingNotes = [...new Set([...midiHeldNotesRef.current, ...computerHeldNotesRef.current.values()])].sort((a, b) => a - b);
      setMidiActiveNotes(remainingNotes);
      clearSongGuideReleaseNotesRef.current(remainingNotes);
      if (!remainingNotes.length) finishKeyboardNotes();
      if (!remainingNotes.length) scheduleMidiCaptureFinalizeRef.current();
    };
    window.addEventListener('keydown', handleShortcut);
    window.addEventListener('keydown', handleComputerNoteDown);
    window.addEventListener('keyup', handleComputerNoteUp);
    return () => {
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('keydown', handleKeydown, true);
      window.removeEventListener('keydown', handleShortcut);
      window.removeEventListener('keydown', handleComputerNoteDown);
      window.removeEventListener('keyup', handleComputerNoteUp);
    };
  }, [advanceInversion, clearChord, playChord]);

  useEffect(() => {
    selectedKeysRef.current = selectedKeys;
  }, [selectedKeys]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setDemoMode(false);
    setDetectedNotes([]);
    setConfidence(0);
    setRecognitionStatus('Waiting for camera');
  };

  useEffect(() => stopCamera, []);

  useEffect(() => {
    if (!cameraActive) return;
    const controller = new AbortController();

    if (demoMode) {
      const runReplay = async () => {
        try {
          const batch = await loadDemoFrames(controller.signal);
          await waitForDemo(900, controller.signal);
          setRecognitionStatus('Analyzing one second');
          await waitForDemo(900, controller.signal);
          const result = await inferFrames(batch, controller.signal);
          setDetectedNotes(result.notes);
          setConfidence(result.confidence);
          setRecognitionStatus(
            result.notes.length ? 'Live result' : 'No held notes',
          );
        } catch (error) {
          if (!controller.signal.aborted) {
            setRecognitionStatus(
              error instanceof Error
                ? error.message
                : 'Replay service unavailable',
            );
          }
        }
      };
      void runReplay();
      return () => controller.abort();
    }

    const frames: string[] = [];
    let requestActive = false;

    const timer = window.setInterval(async () => {
      if (requestActive) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (
        !video ||
        !canvas ||
        video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA
      ) {
        return;
      }
      const context = canvas.getContext('2d');
      if (!context || !video.videoWidth || !video.videoHeight) return;

      const sourceX = video.videoWidth * 0.06;
      const sourceWidth = video.videoWidth * 0.88;
      const sourceHeight = sourceWidth / (50 / 9);
      const sourceY = (video.videoHeight - sourceHeight) / 2;
      context.drawImage(
        video,
        sourceX,
        sourceY,
        sourceWidth,
        sourceHeight,
        0,
        0,
        canvas.width,
        canvas.height,
      );
      frames.push(canvas.toDataURL('image/jpeg', 0.72).split(',')[1]);
      if (frames.length < 25) return;

      const batch = frames.splice(0, 25);
      requestActive = true;
      setRecognitionStatus('Analyzing one second');
      try {
        const result = await inferFrames(batch, controller.signal);
        setDetectedNotes(result.notes);
        setConfidence(result.confidence);
        setRecognitionStatus(
          result.notes.length ? 'Live result' : 'No held notes',
        );
      } catch (error) {
        if (!controller.signal.aborted) {
          setRecognitionStatus(
            error instanceof Error
              ? error.message
              : 'Recognition service unavailable',
          );
        }
      } finally {
        requestActive = false;
      }
    }, 40);

    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [cameraActive, demoMode]);

  const startCamera = async () => {
    setCameraError(null);
    setDemoMode(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
      setRecognitionStatus('Collecting 25 frames');
    } catch {
      setCameraError(
        'Camera access failed. Check browser permission and try again.',
      );
    }
  };

  const [activeView, setActiveView] = useState<AppView>('chord-explorer');
  const [authDialogOpen, setAuthDialogOpen] = useState(initialAuthOpen);
  const [authDialogStatus, setAuthDialogStatus] = useState('');
  const handleAuthDialogChange = useCallback((open: boolean) => {
    setAuthDialogOpen(open);
    if (!open) setAuthDialogStatus('');
    if (!open && initialAuthOpen) {
      const url = new URL(window.location.href);
      url.searchParams.delete('auth');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [initialAuthOpen]);
  const handleAuthSignInComplete = useCallback(() => handleAuthDialogChange(false), [handleAuthDialogChange]);
  const handleOAuthCallbackError = useCallback((message: string) => {
    setAuthDialogStatus(message);
    setAuthDialogOpen(true);
  }, []);
  const [settingsReturnView, setSettingsReturnView] = useState<Exclude<AppView, 'settings'>>('chord-explorer');
  const [activityUserId, setActivityUserId] = useState<string | null>(null);
  const [activitySummaryEnabled, setActivitySummaryEnabled] = useState(() => typeof window === 'undefined' || includeActivitySummary(window.localStorage, process.env.NODE_ENV));
  const [activityEventCount, setActivityEventCount] = useState(0);
  const activityUserIdRef = useRef<string | null>(null);
  const midiActivityNotesRef = useRef(new Map<number, string>());
  const computerActivityNotesRef = useRef(new Map<string, { id: string; pitch: number; velocity: number }>());
  const activityAttemptsRef = useRef(new Map<string, string>());
  const readCapability = async (request: AiReadRequest) => {
    const client = getSupabase() ?? undefined;
    if (request.query === 'activity_summary') return { activitySummary: await readPracticeActivitySummary(request.since, request.through, activityUserId, client) };
    if (request.query === 'activity_events') return { activityEvents: await readPracticeActivity({ from: request.from ?? undefined, to: request.to ?? undefined, songId: request.songId ?? undefined, attemptId: request.attemptId ?? undefined, limit: request.limit ?? undefined }, activityUserId, client) };
    if (request.query === 'compare_attempts') {
      const groups = await Promise.all([request.firstAttemptId, request.secondAttemptId].map((attemptId) => readPracticeActivity({ attemptId, allAttemptEvents: true }, activityUserId, client)));
      const events = [...new Map(groups.flat().map((event) => [event.id, event])).values()];
      return readAiCapability(aiCapabilityState, request, events);
    }
    return readAiCapability(aiCapabilityState, request);
  };
  const activitySyncTimerRef = useRef<number | null>(null);
  const [aiCoachOpen, setAiCoachOpen] = useState(false);
  const [coachDictationRequest, setCoachDictationRequest] = useState(0);
  useEffect(() => {
    activateCoachDictationRef.current = () => {
      setAiCoachOpen(true);
      setCoachDictationRequest((request) => request + 1);
    };
  }, []);
  const preferredSidebarWidth = useSyncExternalStore(subscribeSidebarWidth, readSidebarWidthPreference, () => 256);
  const viewportWidth = useSyncExternalStore(subscribeViewportWidth, () => window.innerWidth, () => 0);
  const calculateSidebarWidth = () => (viewportWidth ? constrainSidebarWidth(preferredSidebarWidth, viewportWidth) : 256);
  const sidebarWidth = calculateSidebarWidth();
  const sidebarResizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('general');
  const [appearanceTheme, setAppearanceTheme] = useState(() =>
    typeof window === 'undefined' ? 'light' : readAppearanceTheme(window.localStorage),
  );
  useEffect(() => applyAppearanceTheme(document, appearanceTheme), [appearanceTheme]);
  const updateAppearanceTheme = (darkMode: boolean) => {
    const theme = darkMode ? 'dark' : 'light';
    setAppearanceTheme(theme);
    saveAppearanceTheme(window.localStorage, theme);
    applyAppearanceTheme(document, theme);
  };
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarCollapsed = useSyncExternalStore(
    subscribeToSidebarCollapsed,
    readSidebarCollapsedSetting,
    () => false,
  );
  const storageHydratedRef = useRef(false);
  const browserPersistTimerRef = useRef<number | null>(null);
  const [accountMode, setAccountMode] = useState<'browser' | 'account'>('browser');
  const [sidebarAccount, setSidebarAccount] = useState({ signedIn: false, email: '', name: '', plan: 'Gratis' });
  const updateSidebarAccount = useCallback((summary: { signedIn: boolean; email: string; name: string; plan: string }) => {
    setSidebarAccount((current) => current.signedIn === summary.signedIn && current.email === summary.email && current.name === summary.name && current.plan === summary.plan ? current : summary);
  }, []);
  const handleAccountSignOut = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) throw new Error('Supabase is not configured.');
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      logAppEvent('account.sign_out.completed', { feature: 'account', operation: 'sign-out', stage: 'account-menu' });
    } catch (error) {
      reportAppError(error, { feature: 'account', operation: 'sign-out', stage: 'account-menu' });
      logAppEvent('account.sign_out.failed', { feature: 'account', operation: 'sign-out', stage: 'account-menu' }, 'error');
      throw new Error('Sign out failed.');
    }
  }, []);
  const [settingsRevision, setSettingsRevision] = useState(0);
  const [persistedSettings, setPersistedSettings] = useState<Record<string, unknown>>(() => readStored(settingsKey, {}));
  const setPersistenceMode = useCallback((mode: 'browser' | 'account') => {
    if (mode === 'account' && browserPersistTimerRef.current !== null) {
      window.clearTimeout(browserPersistTimerRef.current);
      browserPersistTimerRef.current = null;
    }
    updateAccountPersistenceMode(mode, (next) => {
      setAccountPersistenceMode(next);
      setAccountMode(next);
    });
  }, []);
  const openSettings = () => {
    navigationRestoredRef.current = true;
    if (activeView !== 'settings') setSettingsReturnView(activeView);
    setSettingsSection('general');
    setActiveView('settings');
    setSidebarOpen(false);
  };
  const closeSettings = useCallback(() => {
    setActiveView(settingsReturnView);
    setSidebarOpen(false);
  }, [settingsReturnView, setActiveView, setSidebarOpen]);
  useEffect(() => {
    if (activeView !== 'settings') return;
    const handleEscape = (event: KeyboardEvent) => {
      if (shouldCloseSettingsOnEscape(event.key, authDialogOpen)) {
        event.preventDefault();
        closeSettings();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [activeView, authDialogOpen, closeSettings]);
  useEffect(() => {
    const refresh = () => {
      setSettingsRevision((revision) => revision + 1);
      setPersistedSettings(readStored(settingsKey, {}));
    };
    window.addEventListener('breezypiano-settings-change', refresh);
    return () => window.removeEventListener('breezypiano-settings-change', refresh);
  }, []);
  const [pinnedChords, setPinnedChords] = useState<string[]>([]);
  const [pinnedChordVoicings, setPinnedChordVoicings] = useState<Record<string, unknown>>({});
  const [selectedPinnedChord, setSelectedPinnedChord] = useState<string | null>(null);
  const pinnedSelectionInitializedRef = useRef(false);
  const [songs, setSongs] = useState<Song[]>([]);
  const songHistoryRef = useRef<SongHistory>({ present: null, past: [], future: [], undoTarget: null, redoTarget: null, groupedEditStart: null });
  const [durationDrag, setDurationDrag] = useState<{ songId: string; sectionId: string; chordIndex: number; units: number } | null>(null);
  const [hoveredDurationHandle, setHoveredDurationHandle] = useState<string | null>(null);
  const durationDragStartRef = useRef<{ clientX: number; units: number; songId: string; section: SongSection; chordIndex: number; pointerId: number } | null>(null);
  const [songGroups, setSongGroups] = useState<SongGroup[]>([]);
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const selectedSongIdRef = useRef<string | null>(null);
  const suppressSongActivityRef = useRef(false);
  const recordActivity = useCallback((input: Omit<PracticeActivityEvent, 'id' | 'occurredAt'>, occurredAt = Date.now()) => {
    const event: PracticeActivityEvent = {
      ...input,
      id: crypto.randomUUID(),
      occurredAt,
      ...(input.attemptId || !activityAttemptsRef.current.has(input.songId ?? selectedSongIdRef.current ?? '') ? {} : { attemptId: activityAttemptsRef.current.get(input.songId ?? selectedSongIdRef.current ?? '') }),
      ...(input.songId || !selectedSongIdRef.current ? {} : { songId: selectedSongIdRef.current }),
      ...(input.songTitle || !selectedSongIdRef.current ? {} : { songTitle: songs.find((song) => song.id === selectedSongIdRef.current)?.title }),
    };
    void appendPracticeActivity(event, activityUserIdRef.current)
      .then(() => {
        capturePracticeAnalytics(event);
        if (!activityUserIdRef.current) setActivityEventCount((count) => count + 1);
        const client = getSupabase();
        const userId = activityUserIdRef.current;
        if (client && userId) {
          if (activitySyncTimerRef.current !== null) window.clearTimeout(activitySyncTimerRef.current);
          activitySyncTimerRef.current = window.setTimeout(() => {
            activitySyncTimerRef.current = null;
            void flushPracticeActivity(client, userId).catch(() => logAppEvent('activity.sync.failed', {}, 'warn'));
          }, 1500);
        }
      })
      .catch(() => logAppEvent('activity.persist.failed', { kind: event.kind }, 'warn'));
  }, [songs]);
  useEffect(() => { recordActivityRef.current = recordActivity; }, [recordActivity]);
  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    let alive = true;
    const adoptUser = async (userId: string | null) => {
      if (!alive) return;
      const previousUserId = activityUserIdRef.current;
      if (previousUserId && previousUserId !== userId) clearAccountPracticeActivityCache(previousUserId);
      activityUserIdRef.current = userId;
      setActivityUserId(userId);
      if (userId) {
        try { await syncPracticeActivity(client, userId); }
        catch { logAppEvent('activity.sync.failed', {}, 'warn'); }
      }
    };
    void client.auth.getUser().then(({ data }) => adoptUser(data.user?.id ?? null));
    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => { void adoptUser(session?.user.id ?? null); });
    return () => { alive = false; subscription.subscription.unsubscribe(); };
  }, []);
  const [songMenuOpen, setSongMenuOpen] = useState(false);
  const [draggedSongId, setDraggedSongId] = useState<string | null>(null);
  const [songDropPreview, setSongDropPreview] = useState<{ songId: string; after: boolean; group?: boolean } | null>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupDraftName, setGroupDraftName] = useState('');
  const [mobileGroupMenuId, setMobileGroupMenuId] = useState<string | null>(null);
  const groupLongPressTimerRef = useRef<number | null>(null);
  const [songTitle, setSongTitle] = useState('');
  const [songArtist, setSongArtist] = useState('');
  const [pendingSongDeletion, setPendingSongDeletion] = useState<{ songId: string; sectionId?: string } | null>(null);
  const [aiActionConfirmationPending, setAiActionConfirmationPending] = useState(false);
  const [spotifyPromptSongId, setSpotifyPromptSongId] = useState<string | null>(null);
  const [spotifyUrlDraft, setSpotifyUrlDraft] = useState('');
  const [spotifyUrlError, setSpotifyUrlError] = useState<string | null>(null);
  const [spotifyPlaybackAccess, setSpotifyPlaybackAccess] = useState<Record<string, SpotifyPlaybackAccess>>({});
  const [spotifyEligibility, setSpotifyEligibility] = useState<'signed-out' | 'checking' | 'allowed' | 'breezy-plan-restricted'>('signed-out');
  const [newChordBySection, setNewChordBySection] = useState<Record<string, string>>({});
  const [activeChordInput, setActiveChordInput] = useState<ActiveChordInput | null>(null);
  useEffect(() => {
    setChordInputPreviewRef.current = (sectionId, rowStartIndex, value) => setNewChordBySection((current) => ({ ...current, [`${sectionId}:${rowStartIndex}`]: value }));
  });
  const [pendingChordRowBreakBySection, setPendingChordRowBreakBySection] = useState<Record<string, number | null>>({});
  const chordInputFocusRef = useRef<{ sectionId: string; rowStartIndex: number } | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [songVisualModes, setSongVisualModes] = useState<Record<string, SongVisualMode>>({});
  const [songChordOverviewExpanded, setSongChordOverviewExpanded] = useState<Record<string, boolean>>({});
  const [songOverviewShare, setSongOverviewShare] = useState(0.5);
  const songPaneResizeRef = useRef<{ pointerId: number; songId: string; share: number } | null>(null);
  const [songKeyEditorCommand, setSongKeyEditorCommand] = useState<{ songId: string; id: number; operation: 'open' | 'fill' | 'save' | 'cancel'; songKey?: string | null } | null>(null);
  const songKeyEditorCommandIdRef = useRef(0);
  const [globalKeyboardScrollLeft, setGlobalKeyboardScrollLeft] = useState<number>();
  const { dockRef: globalPianoDockRef, zoom: globalPianoZoom, ready: globalPianoReady, changeZoom: changeGlobalPianoZoom } = useGlobalPianoZoom();
  const [songPlaybackCursorMs, setSongPlaybackCursorMs] = useState<Record<string, number>>({});
  const [songGuideTargetIndexes, setSongGuideTargetIndexes] = useState<Record<string, number>>({});
  const [songWaitForNotes, setSongWaitForNotes] = useState<Record<string, boolean>>({});
  const [songMetronomeEnabled, setSongMetronomeEnabled] = useState<Record<string, boolean>>({});
  const [songGuidePlaying, setSongGuidePlaying] = useState<Record<string, boolean>>({});
  const [songGuideCountingIn, setSongGuideCountingIn] = useState<Record<string, boolean>>({});
  const [songSectionPlayback, setSongSectionPlayback] = useState<Record<string, { currentIndex: number; followingIndex: number | null } | null>>({});
  const [songGuideLastMatched, setSongGuideLastMatched] = useState<Record<string, { guideIndex: number; sectionId: string; chordIndex: number; notes: number[] } | null>>({});
  const [microphoneTiming, setMicrophoneTiming] = useState(false);
  const [songGuideReleaseNotes, setSongGuideReleaseNotes] = useState<Record<string, number[]>>({});
  useEffect(() => {
    songGuideReleaseGateRef.current = songGuideReleaseNotes;
    clearSongGuideReleaseNotesRef.current = (activeNotes) => {
      const releasedSongIds = Object.entries(songGuideReleaseGateRef.current)
        .filter(([, notes]) => notes.length && songGuideHasReleasedNotes(notes, activeNotes))
        .map(([songId]) => songId);
      if (!releasedSongIds.length) return;
      const released = Object.fromEntries(releasedSongIds.map((songId) => [songId, []]));
      songGuideReleaseGateRef.current = { ...songGuideReleaseGateRef.current, ...released };
      setSongGuideReleaseNotes((current) => ({ ...current, ...released }));
    };
  }, [songGuideReleaseNotes]);
  const [guidedResults, setGuidedResults] = useState<GuidedResult[]>([]);
  const [timingEvents, setTimingEvents] = useState<Record<string, TimingEvent[]>>({});
  const [guideStartedAt, setGuideStartedAt] = useState<Record<string, number>>({});
  const [openAiKey, setOpenAiKey] = useState('');
  const [accountReady, setAccountReady] = useState(false);
  const [aiVoiceEnabled, setAiVoiceEnabled] = useState(false);
  const [aiRealtimeEnabled, setAiRealtimeEnabled] = useState(false);
  const [aiTranscriptionEnabled, setAiTranscriptionEnabled] = useState(() => isOpenAiTranscriptionEnabled(undefined));
  const [aiAutoSendEnabled, setAiAutoSendEnabled] = useState(false);
  const [aiMemories, setAiMemories] = useState<AiMemory[]>([]);
  const [draggedChord, setDraggedChord] = useState<{ songId: string; sectionId: string; index: number } | null>(null);
  const [draggedGroup, setDraggedGroup] = useState<{ songId: string; sectionId: string; hand: ChordHand } | null>(null);
  const [draggedSection, setDraggedSection] = useState<{ songId: string; index: number } | null>(null);
  const [dragPreview, setDragPreview] = useState<{ songId: string; sectionId: string; index: number | null; hand: ChordHand | null; kind: ChordDropPreview; position: 'before' | 'after' | 'over' } | null>(null);
  const [dragPlaceholderSize, setDragPlaceholderSize] = useState<{ width: number; height: number; marginLeft: number; marginRight: number; marginTop: number; marginBottom: number } | null>(null);
  const dragLayoutRef = useRef(new Map<number, { left: number; right: number; top: number; bottom: number }>());
  const dragShardLayoutRef = useRef(new Map<number, { left: number; right: number; top: number; bottom: number }>());
  const dragMotionRectsRef = useRef(new Map<string, { left: number; right: number; top: number }>());
  const dragMotionAnimationsRef = useRef(new Map<string, Animation>());
  const dragImageRef = useRef<HTMLElement | null>(null);
  const lastChordDragPointRef = useRef<{ x: number; y: number } | null>(null);
  const groupPreviewTimerRef = useRef<{ targetKey: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const navigationRestoredRef = useRef(false);
  const metronomeTimerRef = useRef<number | null>(null);
  const songCountInTimersRef = useRef(new Map<string, number>());
  const metronomeBeatRef = useRef(0);
  const selectedSongMetronomeEnabledRef = useRef(true);
  const fallingPlaybackElapsedRef = useRef<Record<string, number>>({});
  const fallingPlaybackBpmRef = useRef<Record<string, number>>({});
  const fallingPlaybackCursorRef = useRef<Record<string, number>>({});
  const fallingPlaybackActiveRef = useRef<Record<string, boolean>>({});
  const guideStartedAtRef = useRef(0);
  const microphoneStreamRef = useRef<MediaStream | null>(null);
  const microphoneTimerRef = useRef<number | null>(null);
  const microphoneAboveThresholdRef = useRef(false);
  const computerHeldNotesRef = useRef(new Map<string, number>());

  useEffect(() => () => {
    if (groupPreviewTimerRef.current) {
      clearTimeout(groupPreviewTimerRef.current.timer);
      groupPreviewTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    if (microphoneTimerRef.current !== null) window.clearInterval(microphoneTimerRef.current);
    microphoneStreamRef.current?.getTracks().forEach((track) => track.stop());
    songCountInTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    songCountInTimersRef.current.clear();
  }, []);

  useLayoutEffect(() => {
    const sourceIndex = draggedChord?.index;
    const movingRightAfterMidpoint = sourceIndex !== undefined
      && dragPreview?.kind === 'reorder'
      && dragPreview.position === 'after'
      && dragPreview.index !== null
      && dragPreview.index > sourceIndex;
    const nextRects = new Map<string, { left: number; right: number; top: number }>();
    const items = [...document.querySelectorAll<HTMLElement>('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item]):not([data-drag-hidden])')]
      .flatMap((item) => item.querySelector('[data-drag-source-placeholder]') ? [...item.querySelectorAll<HTMLElement>('[data-lane-item]')] : [item]);
    items.forEach((item) => {
      if (item.dataset.dragging === 'true') return;
      const sectionId = item.closest<HTMLElement>('[data-section-id]')?.dataset.sectionId;
      const chordIndex = item.dataset.chordIndex;
      if (!sectionId || chordIndex === undefined) return;
      const bounds = settledDragBounds(item.getBoundingClientRect(), getComputedStyle(item).transform);
      const nested = Boolean(item.parentElement?.closest('[data-lane-item]'));
      const motionKey = `${sectionId}:${nested ? 'shard:' : ''}${chordIndex}`;
      nextRects.set(motionKey, { left: bounds.left, right: bounds.right, top: bounds.top });
      // Fall back to the pre-drag bounds captured at drag start when no prior render of
      // this drag has recorded a motion rect yet, so the very first crossing still slides.
      const previous = dragMotionRectsRef.current.get(motionKey)
        ?? (nested ? dragShardLayoutRef : dragLayoutRef).current.get(Number(chordIndex))
        ?? dragShardLayoutRef.current.get(Number(chordIndex));
      // Only the newly crossed target should receive a new slide. Items already
      // before the insertion target keep their settled position and animation.
      const isSettledBeforeCurrentTarget = movingRightAfterMidpoint
        && !nested
        && dragPreview.index !== null
        && Number(chordIndex) < dragPreview.index;
      if (dragPreview?.kind === 'reorder' && previous && !isSettledBeforeCurrentTarget
        && Math.max(Math.abs(previous.left - bounds.left), Math.abs(previous.top - bounds.top)) > 1) {
        // Only replace this element's own competing transition; an unrelated chord's
        // preview update must not cut short a sibling's still-playing slide.
        dragMotionAnimationsRef.current.get(motionKey)?.cancel();
        const animation = item.animate(
          [{ transform: `translate(${previous.left - bounds.left}px, ${previous.top - bounds.top}px)` }, { transform: 'translate(0, 0)' }],
          { duration: 150, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
        );
        dragMotionAnimationsRef.current.set(motionKey, animation);
        void animation.finished.then(() => {
          if (dragMotionAnimationsRef.current.get(motionKey) === animation) dragMotionAnimationsRef.current.delete(motionKey);
        }).catch(() => undefined);
      }
    });
    dragMotionRectsRef.current = nextRects;
  }, [dragPreview, draggedChord?.index]);

  const selectedSong = useMemo(
    () => songs.find((song) => song.id === selectedSongId) ?? null,
    [selectedSongId, songs],
  );
  const selectedSongGuideChords = useMemo(
    () => (selectedSong ? songGuideChords(selectedSong) : []),
    [selectedSong],
  );
  const songNoteTimelines = useMemo(() => new Map(songs.map((song) => [song.id, buildSongNoteTimeline(song)])), [songs]);
  const songPlaybackFrames = useMemo(() => new Map(songs.map((song) => [song.id, songPlaybackFrameAt(songNoteTimelines.get(song.id) ?? [], songPlaybackCursorMs[song.id] ?? 0)])), [songNoteTimelines, songPlaybackCursorMs, songs]);
  const selectedSongNoteEvents = useMemo(() => selectedSong ? songNoteTimelines.get(selectedSong.id) ?? [] : [], [selectedSong, songNoteTimelines]);
  const calculateSelectedSongPlaybackCursorMs = () => (selectedSongId ? songPlaybackCursorMs[selectedSongId] ?? 0 : 0);
  const selectedSongPlaybackCursorMs = calculateSelectedSongPlaybackCursorMs();
  const selectedSongPlaybackFrame = useMemo(
    () => songPlaybackFrameAt(selectedSongNoteEvents, selectedSongPlaybackCursorMs),
    [selectedSongNoteEvents, selectedSongPlaybackCursorMs],
  );
  const selectedSongGuideTargetStarts = useMemo(() => selectedSong
    ? selectedSongGuideChords.map((target) => songGuideTargetStart(selectedSong, target, selectedSongNoteEvents))
    : [], [selectedSong, selectedSongGuideChords, selectedSongNoteEvents]);
  const calculateSelectedSongGuideIndex = () => (songPlaybackContainingIndexAt(
    selectedSongGuideTargetStarts,
    selectedSongPlaybackCursorMs,
    (songWaitForNotes[selectedSongId ?? ''] ?? true) && (songVisualModes[selectedSongId ?? ''] ?? 'chords') === 'chords' ? songGuideTargetIndexes[selectedSongId ?? ''] : undefined,
  ));
  const selectedSongGuideIndex = calculateSelectedSongGuideIndex();
  const selectedSongUpcomingChord = selectedSongGuideChords[selectedSongGuideIndex] ?? null;
  const selectedSongMetronomeEnabled = !selectedSongId || songMetronomeEnabled[selectedSongId] !== false;
  const selectedSongBpm = normalizeSongBpm(selectedSong?.bpm);
  const calculateSelectedSongGuideIsPlaying = () => (Boolean(selectedSongId && songGuidePlaying[selectedSongId])
    && ((songVisualModes[selectedSongId ?? ''] ?? 'chords') === 'falling-notes' && selectedSongNoteEvents.length > 0
      || selectedSongGuideIndex < selectedSongGuideChords.length
      || Boolean(selectedSongId && songGuideTailPlaying[selectedSongId])));
  const selectedSongGuideIsPlaying = calculateSelectedSongGuideIsPlaying();
  const selectedTimingAnalysis = useMemo(() => selectedSongId
    ? analyzeTiming(timingEvents[selectedSongId] ?? [], { bpm: normalizeSongBpm(selectedSong?.bpm), startedAt: guideStartedAt[selectedSongId] ?? 0 })
    : null, [guideStartedAt, selectedSong, selectedSongId, timingEvents]);
  const selectedSongFollowingChord = selectedSongGuideChords[selectedSongGuideIndex + 1] ?? null;
  const selectedSongNoteClusters = useMemo(() => noteTimelineClusters(selectedSongNoteEvents), [selectedSongNoteEvents]);
  const selectedSongNoteGuideIndex = songPlaybackContainingIndexAt(selectedSongNoteClusters.map((cluster) => cluster[0]?.start ?? 0), selectedSongPlaybackCursorMs);
  const selectedSongNoteGuideCluster = selectedSongNoteClusters[selectedSongNoteGuideIndex] ?? null;
  const selectedSongNoteGuidePitchesBySection = useMemo(() => {
    const pitches = new Map<string, number[]>();
    for (const note of selectedSongNoteGuideCluster ?? []) pitches.set(note.sectionId, [...(pitches.get(note.sectionId) ?? []), note.pitch]);
    return pitches;
  }, [selectedSongNoteGuideCluster]);
  const calculateSelectedSongGuideMatched = () => (Boolean(
    selectedSongUpcomingChord
    && songGuideHasReleasedNotes(songGuideReleaseNotes[selectedSongId ?? ''] ?? [], midiActiveNotes)
    && matchesSongGuideChord(selectedSongUpcomingChord.name, midiActiveNotes, lenientMidiMatching, selectedSongUpcomingChord.midiNotes),
  ));
  const selectedSongGuideMatched = calculateSelectedSongGuideMatched();
  useEffect(() => {
    if (!selectedSongId || !selectedSong || !songGuidePlaying[selectedSongId] || songGuideCountingIn[selectedSongId] || (songWaitForNotes[selectedSongId] !== false && !songGuideTailPlaying[selectedSongId])) return;
    let lastTime = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - lastTime;
      lastTime = now;
      setSongPlaybackCursorMs((current) => {
        const next = songPlaybackCursorAt(current[selectedSongId] ?? 0, elapsed, false);
        const end = songPlaybackEndMs(selectedSongNoteEvents, normalizeSongBpm(selectedSong.bpm));
        if (next >= end) {
          window.setTimeout(() => {
            setSongGuidePlaying((playing) => ({ ...playing, [selectedSongId]: false }));
            setSongGuideTailPlaying((tail) => ({ ...tail, [selectedSongId]: false }));
            logGuideEvent('guideComplete', { songId: selectedSongId, automaticStop: true });
          }, 0);
          return { ...current, [selectedSongId]: end };
        }
        return { ...current, [selectedSongId]: next };
      });
    }, 50);
    return () => window.clearInterval(timer);
  }, [selectedSong, selectedSongId, selectedSongNoteEvents, songGuideCountingIn, songGuidePlaying, songGuideTailPlaying, songWaitForNotes]);
  const previousGuideStateRef = useRef<string | null>(null);
  const previousGuideVisualSnapshotRef = useRef<string | null>(null);
  useEffect(() => {
    const guideContext = selectedSong ? createGuideRunContext({
      songId: selectedSong.id,
      title: selectedSong.title,
      artist: selectedSong.artist,
      sections: selectedSong.sections.map((section) => ({
        name: section.name,
        targets: selectedSongGuideChords.filter((target) => target.sectionId === section.id).map((target) => ({ name: target.name, mode: target.mode })),
      })),
    }) : null;
    const nextState = JSON.stringify({
      playing: selectedSongGuideIsPlaying,
      progress: selectedSongGuideIndex,
      current: selectedSongUpcomingChord?.name ?? null,
      following: selectedSongFollowingChord?.name ?? null,
      mode: selectedSongId ? songVisualModes[selectedSongId] ?? 'chords' : null,
    });
    if (previousGuideStateRef.current !== null && previousGuideStateRef.current !== nextState) {
      logGuideEvent('guideStateTransition', { ...guideContext, previous: JSON.parse(previousGuideStateRef.current), next: JSON.parse(nextState) });
    }
    previousGuideStateRef.current = nextState;
    if (!selectedSongId || !selectedSong) return;
    const lastMatched = songGuideLastMatched[selectedSongId];
    const matchedIndex = lastMatched && lastMatched.notes.length > 0 && lastMatched.notes.every((note) => midiHeldNotes.includes(note))
      ? lastMatched.guideIndex
      : null;
    const snapshot = {
      playing: selectedSongGuideIsPlaying,
      progress: selectedSongGuideIndex,
      current: selectedSongUpcomingChord ? {
        sectionId: selectedSongUpcomingChord.sectionId,
        sectionIndex: selectedSongUpcomingChord.sectionIndex,
        chordIndex: selectedSongUpcomingChord.chordIndex,
        sectionRepeat: selectedSongUpcomingChord.sectionRepeat,
        chordRepeat: selectedSongUpcomingChord.chordRepeat,
        name: selectedSongUpcomingChord.name,
      } : null,
      following: selectedSongFollowingChord ? {
        sectionId: selectedSongFollowingChord.sectionId,
        sectionIndex: selectedSongFollowingChord.sectionIndex,
        chordIndex: selectedSongFollowingChord.chordIndex,
        sectionRepeat: selectedSongFollowingChord.sectionRepeat,
        chordRepeat: selectedSongFollowingChord.chordRepeat,
        name: selectedSongFollowingChord.name,
      } : null,
      heldNotes: midiHeldNotes,
      shards: buildGuideVisualShardStates(selectedSongGuideChords.map((chord) => ({
        sectionId: chord.sectionId,
        sectionIndex: chord.sectionIndex,
        chordIndex: chord.chordIndex,
        sectionRepeat: chord.sectionRepeat,
        chordRepeat: chord.chordRepeat,
        name: chord.name,
      })), selectedSongGuideIndex, matchedIndex, selectedSongGuideIsPlaying),
    };
    const serializedSnapshot = JSON.stringify(snapshot);
    if (previousGuideVisualSnapshotRef.current !== serializedSnapshot) {
      logGuideEvent('guideVisualSnapshot', { ...guideContext, ...snapshot });
      previousGuideVisualSnapshotRef.current = serializedSnapshot;
    }
  }, [midiHeldNotes, selectedSong, selectedSongGuideChords, selectedSongGuideIndex, selectedSongGuideIsPlaying, selectedSongId, selectedSongFollowingChord, selectedSongUpcomingChord, songGuideLastMatched, songVisualModes]);

  const playMetronomeTick = useCallback((accented: boolean) => {
    const AudioContextConstructor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return;
    const context = audioContextRef.current ?? new AudioContextConstructor();
    audioContextRef.current = context;
    void context.resume?.();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = accented ? 1200 : 800;
    gain.gain.setValueAtTime(accented ? 0.12 : 0.07, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.06);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.06);
  }, []);

  useEffect(() => {
    selectedSongMetronomeEnabledRef.current = selectedSongMetronomeEnabled;
  }, [selectedSongMetronomeEnabled]);

  useEffect(() => {
    if (!selectedSongId || !selectedSongGuideIsPlaying) {
      if (metronomeTimerRef.current !== null) window.clearInterval(metronomeTimerRef.current);
      metronomeTimerRef.current = null;
      return;
    }
    const bpm = selectedSongBpm;
    metronomeBeatRef.current = 0;
    const tick = () => {
      const beat = metronomeBeat(metronomeBeatRef.current);
      if (selectedSongMetronomeEnabledRef.current) {
        logGuideEvent('metronomeBeat', { songId: selectedSongId, beat: beat.beat, accented: beat.accented });
        playMetronomeTick(beat.accented);
      }
      metronomeBeatRef.current += 1;
    };
    tick();
    logGuideEvent('metronomeStart', { songId: selectedSongId, bpm });
    metronomeTimerRef.current = window.setInterval(tick, 60000 / bpm);
    return () => {
      if (metronomeTimerRef.current !== null) window.clearInterval(metronomeTimerRef.current);
      metronomeTimerRef.current = null;
      logGuideEvent('metronomeCleanup', { songId: selectedSongId });
    };
  }, [playMetronomeTick, selectedSongBpm, selectedSongGuideIsPlaying, selectedSongId]);

  useEffect(() => {
    if (!selectedSongId || !selectedSong || !songGuidePlaying[selectedSongId] || !fallingPlaybackActiveRef.current[selectedSongId]) return;
    const songId = selectedSongId;
    const bpm = normalizeSongBpm(selectedSong.bpm);
    const countInMs = songFallingCountInMs(bpm);
    const endOfTimeline = selectedSongNoteEvents.reduce((end, note) => Math.max(end, note.start + note.duration), 0);
    const previousBpm = fallingPlaybackBpmRef.current[songId];
    if (previousBpm && previousBpm !== bpm) {
      const cursor = rescaleSongPlaybackCursor(fallingPlaybackCursorRef.current[songId] ?? 0, previousBpm, bpm);
      fallingPlaybackCursorRef.current[songId] = cursor;
      fallingPlaybackElapsedRef.current[songId] = cursor + countInMs;
      setSongPlaybackCursorMs((current) => ({ ...current, [songId]: cursor }));
    }
    fallingPlaybackBpmRef.current[songId] = bpm;
    let previousFrame: number | undefined;
    let frame = 0;
    const advance = (time: number) => {
      if (previousFrame !== undefined) fallingPlaybackElapsedRef.current[songId] = (fallingPlaybackElapsedRef.current[songId] ?? 0) + time - previousFrame;
      previousFrame = time;
      const elapsed = fallingPlaybackElapsedRef.current[songId] ?? 0;
      if (elapsed >= countInMs + endOfTimeline) {
        fallingPlaybackCursorRef.current[songId] = endOfTimeline;
        setSongPlaybackCursorMs((current) => ({ ...current, [songId]: endOfTimeline }));
        logGuideEvent('guideComplete', { songId, guideLength: selectedSongNoteClusters.length, automaticStop: true });
        setSongGuidePlaying((current) => ({ ...current, [songId]: false }));
        return;
      }
      const cursor = songFallingCursorAt(elapsed, bpm);
      fallingPlaybackCursorRef.current[songId] = cursor;
      setSongPlaybackCursorMs((current) => ({ ...current, [songId]: cursor }));
      frame = window.requestAnimationFrame(advance);
    };
    frame = window.requestAnimationFrame(advance);
    return () => window.cancelAnimationFrame(frame);
  }, [selectedSong, selectedSongId, selectedSongNoteClusters.length, selectedSongNoteEvents, songGuidePlaying, songVisualModes]);

  useEffect(() => {
    if (
      activeView !== 'songs'
      || !selectedSongId
      || !songGuidePlaying[selectedSongId]
      || songGuideCountingIn[selectedSongId]
      || (songVisualModes[selectedSongId] ?? 'chords') !== 'chords'
      || !selectedSongUpcomingChord
      || !selectedSongGuideMatched
    ) return;

    const advanceKey = `${selectedSongId}:${selectedSongGuideIndex}:${midiActiveNotes.join(',')}`;
    if (songGuideAdvanceKey === advanceKey) return;
    const frame = window.requestAnimationFrame(() => {
      setSongGuideAdvanceKey(advanceKey);
      setSongGuideLastMatched((current) => ({
        ...current,
        [selectedSongId]: { guideIndex: selectedSongGuideIndex, sectionId: selectedSongUpcomingChord.sectionId, chordIndex: selectedSongUpcomingChord.chordIndex, notes: midiActiveNotes },
      }));
      setSongGuideReleaseNotes((current) => ({ ...current, [selectedSongId]: midiActiveNotes }));
      const timingEvent = { time: Date.now(), source: 'midi' as const };
      setTimingEvents((current) => ({ ...current, [selectedSongId]: [...(current[selectedSongId] ?? []), timingEvent] }));
      logGuideEvent('guideEvaluation', { songId: selectedSongId, guideIndex: selectedSongGuideIndex, chord: selectedSongUpcomingChord.name, detectedNotes: midiActiveNotes, matched: true });
       setGuidedResults((current) => [...current, {
         id: `guide-result-${Date.now()}-${current.length}`,
         songId: selectedSongId,
        sectionId: selectedSongUpcomingChord.sectionId,
        targetChord: selectedSongUpcomingChord.name,
        playedNotes: [...midiActiveNotes],
         matched: true,
         timestamp: Date.now(),
         timingOffsetMs: guideStartedAtRef.current ? Math.round(timingEvent.time - (guideStartedAtRef.current + (60000 / normalizeSongBpm(selectedSong?.bpm)) * (selectedSongGuideIndex + 1))) : undefined,
         timingSource: 'midi',
      }]);
      if (songWaitForNotes[selectedSongId] !== false) {
        const nextGuideIndex = selectedSongGuideIndex + 1;
        setSongGuideTargetIndexes((current) => ({ ...current, [selectedSongId]: nextGuideIndex }));
        if (nextGuideIndex < selectedSongGuideChords.length) {
          setSongPlaybackCursorMs((current) => ({ ...current, [selectedSongId]: songPlaybackCursorAfterTarget(selectedSongGuideTargetStarts, nextGuideIndex, current[selectedSongId] ?? 0) }));
        }
        if (selectedSongGuideIndex + 1 >= selectedSongGuideChords.length) {
          setSongGuideTailPlaying((current) => ({ ...current, [selectedSongId]: true }));
        }
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    activeView,
    lenientMidiMatching,
    midiActiveNotes,
    songGuideAdvanceKey,
    selectedSongGuideIndex,
    selectedSongGuideMatched,
    selectedSongId,
    selectedSongGuideTargetStarts,
    selectedSongNoteEvents,
    selectedSongGuideChords.length,
    selectedSong?.bpm,
    selectedSongUpcomingChord,
    songGuidePlaying,
    songGuideCountingIn,
    songVisualModes,
    songWaitForNotes,
  ]);

  useEffect(() => {
    if (!selectedSongId || !selectedSong || (songVisualModes[selectedSongId] ?? 'chords') === 'chords' || (songVisualModes[selectedSongId] ?? 'chords') === 'falling-notes' || !songGuidePlaying[selectedSongId] || songGuideCountingIn[selectedSongId] || !selectedSongNoteGuideCluster) return;
    const expected = new Set(selectedSongNoteGuideCluster.map((note) => note.pitch));
    const played = new Set(midiActiveNotes);
    if (!songGuideHasReleasedNotes(songGuideReleaseNotes[selectedSongId] ?? [], midiActiveNotes)) return;
    if (expected.size !== played.size || [...expected].some((note) => !played.has(note))) return;
    const matchKey = `notes:${selectedSongId}:${selectedSongNoteGuideIndex}:${[...expected].join(',')}`;
    if (songGuideAdvanceKey === matchKey) return;
    const frame = window.requestAnimationFrame(() => {
      setSongGuideAdvanceKey(matchKey);
      setSongGuideReleaseNotes((current) => ({ ...current, [selectedSongId]: midiActiveNotes }));
      if (songWaitForNotes[selectedSongId] === false) {
        const targetChord = selectedSongUpcomingChord?.name ?? [...expected].join('+');
        setGuidedResults((current) => [...current, { id: `guide-result-${Date.now()}-${current.length}`, songId: selectedSongId, sectionId: selectedSongNoteGuideCluster[0]!.sectionId, targetChord, playedNotes: [...midiActiveNotes], matched: true, timestamp: Date.now(), timingSource: 'midi' }]);
        logGuideEvent('guideEvaluation', { songId: selectedSongId, guideIndex: selectedSongNoteGuideIndex, detectedNotes: midiActiveNotes, matched: true, mode: 'tempo-following' });
        return;
      }
      const nextCluster = selectedSongNoteClusters[selectedSongNoteGuideIndex + 1];
      setSongGuideTargetIndexes((current) => ({ ...current, [selectedSongId]: songPlaybackIndexAfterNoteCluster(selectedSongGuideTargetStarts, nextCluster?.[0]?.start) }));
      if (nextCluster) setSongPlaybackCursorMs((current) => ({ ...current, [selectedSongId]: nextCluster[0]!.start }));
      else setSongGuideTailPlaying((current) => ({ ...current, [selectedSongId]: true }));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [midiActiveNotes, selectedSong, selectedSongGuideTargetStarts, selectedSongId, selectedSongNoteClusters, selectedSongNoteEvents, selectedSongNoteGuideCluster, selectedSongNoteGuideIndex, selectedSongUpcomingChord, songGuideAdvanceKey, songGuideCountingIn, songGuidePlaying, songGuideReleaseNotes, songVisualModes, songWaitForNotes]);

  useEffect(() => {
    activeViewRef.current = activeView;
  }, [activeView]);

  useEffect(() => {
    let active = true;
    void readBrowserData().then((stored) => {
      if (!active) return;
      setPinnedChords(stored.pinnedChords as string[]);
      const voicings = stored.settings.pinnedChordVoicings;
      setPinnedChordVoicings(voicings && typeof voicings === 'object' && !Array.isArray(voicings) ? voicings as Record<string, unknown> : {});
      setPersistedSettings(stored.settings);
      const storedSongs = stored.songs as Array<Omit<Song, 'sections'> & { sections?: SongSection[] }>;

      setSongs(storedSongs.map((song) => {
        if (song.score) return !song.sections ? { ...song, sections: projectScoreToSongSections(song.score) } as Song : song as Song;
        const legacySong = song as Song;
        const migrated = buildScoreForSections(legacySong.title, legacySong.artist, legacySong.sections ?? []);
        if (!migrated.ok) {
          logAppEvent('song.score.migration.failed', { songId: legacySong.id, validationPaths: migrated.errors.map((item) => item.path) }, 'error');
          return legacySong;
        }
        logAppEvent('song.score.migrated', { songId: legacySong.id, chordCount: migrated.value.chordAnnotations.length });
        return { ...legacySong, score: migrated.value, sections: projectScoreToSongSections(migrated.value) };
      }));
      setSongGroups(stored.songGroups as SongGroup[]);
      setGuidedResults(stored.guidedResults as GuidedResult[]);
      setOpenAiKey(stored.settings.openAiKey as string ?? '');
      setSelectedMidiInputId(stored.settings.selectedMidiInputId as string ?? '');
      setSelectedMidiOutputId(stored.settings.selectedMidiOutputId as string ?? '');
      setAiVoiceEnabled(stored.settings.aiVoiceEnabled === true);
      setAiRealtimeEnabled(stored.settings.aiRealtimeEnabled === true);
      setAiTranscriptionEnabled(isOpenAiTranscriptionEnabled(stored.settings.aiTranscriptionEnabled));
      setAiAutoSendEnabled(stored.settings.aiAutoSendEnabled === true);
      setAiMemories(stored.memories as AiMemory[]);
      storageHydratedRef.current = true;
      logAppEvent('app.storage.hydrated', { pinnedChordCount: stored.pinnedChords.length, songCount: stored.songs.length, guidedResultCount: stored.guidedResults.length });
    });
    return () => { active = false; };
  }, []);
  useEffect(() => { void countPracticeActivity().then(setActivityEventCount).catch(() => {}); }, []);

  const lastActivityViewRef = useRef<AppView | null>(null);
  const lastActivitySongsRef = useRef<Song[] | null>(null);
  const lastActivityResultsRef = useRef<GuidedResult[] | null>(null);
  const lastActivityPlaybackRef = useRef<Record<string, boolean>>({});
  const lastActivityChordRef = useRef<string | null>(null);
  useEffect(() => {
    const chord = parseChord(chordQuery.trim());
    if (!storageHydratedRef.current || !chord || chord.name === lastActivityChordRef.current) return;
    lastActivityChordRef.current = chord.name;
    recordActivity({ kind: 'chord_selected', source: 'app', details: { chord: chord.name } });
  }, [chordQuery, recordActivity]);
  useEffect(() => {
    if (!storageHydratedRef.current) return;
    if (lastActivityViewRef.current !== activeView) {
      if (lastActivityViewRef.current !== null) recordActivity({ kind: 'view_selected', source: 'app', details: { view: activeView } });
      lastActivityViewRef.current = activeView;
    }
  }, [activeView, recordActivity]);
  useEffect(() => {
    if (!storageHydratedRef.current) return;
    if (selectedSongIdRef.current !== selectedSongId) {
      selectedSongIdRef.current = selectedSongId;
      if (selectedSongId) recordActivity({ kind: 'song_selected', source: 'app', songId: selectedSongId, songTitle: songs.find((song) => song.id === selectedSongId)?.title });
    }
  }, [recordActivity, selectedSongId, songs]);
  useEffect(() => {
    if (!storageHydratedRef.current) return;
    if (suppressSongActivityRef.current) {
      lastActivitySongsRef.current = songs;
      suppressSongActivityRef.current = false;
      return;
    }
    const previous = lastActivitySongsRef.current;
    if (!previous) { lastActivitySongsRef.current = songs; return; }
    const oldById = new Map(previous.map((song) => [song.id, song]));
    const newById = new Map(songs.map((song) => [song.id, song]));
    for (const song of songs) {
      const old = oldById.get(song.id);
      if (!old) recordActivity({ kind: 'song_created', source: 'app', songId: song.id, songTitle: song.title, details: { change: 'Song created' } });
      else if (JSON.stringify(old) !== JSON.stringify(song)) recordActivity({ kind: 'song_edited', source: 'app', songId: song.id, songTitle: song.title, details: { change: 'Song content changed' } });
    }
    for (const song of previous) if (!newById.has(song.id)) recordActivity({ kind: 'song_deleted', source: 'app', songId: song.id, songTitle: song.title, details: { change: 'Song deleted' } });
    lastActivitySongsRef.current = songs;
  }, [recordActivity, songs]);
  useEffect(() => {
    if (!storageHydratedRef.current) return;
    const previous = lastActivityResultsRef.current;
    if (!previous) { lastActivityResultsRef.current = guidedResults; return; }
    const known = new Set(previous.map((result) => result.id));
    for (const result of guidedResults) if (!known.has(result.id)) recordActivity({ kind: 'guide_result', source: 'app', songId: result.songId, songTitle: songs.find((song) => song.id === result.songId)?.title, attemptId: activityAttemptsRef.current.get(result.songId), details: { guidedResultId: result.id, completed: true } });
    lastActivityResultsRef.current = guidedResults;
  }, [guidedResults, recordActivity, songs]);
  useEffect(() => {
    if (!storageHydratedRef.current) return;
    const current = Object.fromEntries(Object.entries(songGuidePlaying).map(([songId, playing]) => [songId, Boolean(playing)]));
    for (const [songId, playing] of Object.entries(current)) {
      if (playing === lastActivityPlaybackRef.current[songId]) continue;
      if (playing) {
        const attemptId = crypto.randomUUID();
        activityAttemptsRef.current.set(songId, attemptId);
        recordActivity({ kind: 'attempt_started', source: 'app', songId, attemptId, songTitle: songs.find((song) => song.id === songId)?.title });
      } else {
        const attemptId = activityAttemptsRef.current.get(songId);
        recordActivity({ kind: 'attempt_ended', source: 'app', songId, attemptId, songTitle: songs.find((song) => song.id === songId)?.title });
        activityAttemptsRef.current.delete(songId);
      }
    }
    lastActivityPlaybackRef.current = current;
  }, [recordActivity, songGuidePlaying, songs]);

  useEffect(() => {
    const refreshMemories = () => {
      if (accountMode !== 'account') setAiMemories(readStoredMemories(window.localStorage));
    };
    window.addEventListener('breezypiano-memory-change', refreshMemories);
    return () => window.removeEventListener('breezypiano-memory-change', refreshMemories);
  }, [accountMode]);

  const updateAiMemories = useCallback((next: AiMemory[]) => {
    setAiMemories(next);
    if (accountMode === 'browser') writeStoredMemories(window.localStorage, next);
  }, [accountMode]);

  const removeAiMemory = (id: string) => updateAiMemories(deleteMemory(aiMemories, id));

  const clearAiMemories = () => {
    if (!window.confirm('Clear all saved AI memories?')) return;
    updateAiMemories([]);
  };

  useEffect(() => {
    if (!storageHydratedRef.current || accountMode === 'account') return;
    if (browserPersistTimerRef.current !== null) window.clearTimeout(browserPersistTimerRef.current);
    browserPersistTimerRef.current = window.setTimeout(() => {
      void writeBrowserData({ pinnedChords, songs, songGroups, guidedResults, memories: aiMemories, settings: readStored<Record<string, unknown>>(settingsKey, {}) });
      browserPersistTimerRef.current = null;
    }, 50);
    try { window.localStorage.setItem(pinnedChordsKey, JSON.stringify(pinnedChords)); logAppEvent('storage.updated', { key: pinnedChordsKey, itemCount: pinnedChords.length }); } catch { logAppEvent('storage.update_failed', { key: pinnedChordsKey }, 'warn'); }
  }, [accountMode, aiMemories, guidedResults, pinnedChords, settingsRevision, songs, songGroups]);

  useEffect(() => {
    if (!storageHydratedRef.current || accountMode === 'account') return;
    try { window.localStorage.setItem(songsKey, JSON.stringify(prepareSongsForStorage(songs))); logAppEvent('storage.updated', { key: songsKey, itemCount: songs.length }); } catch { logAppEvent('storage.update_failed', { key: songsKey }, 'warn'); }
  }, [accountMode, songs]);

  useLayoutEffect(() => {
    const pending = chordInputFocusRef.current;
    if (!pending) return;
    const input = [...document.querySelectorAll<HTMLInputElement>('[data-chord-input] input')].find((candidate) => {
      const section = candidate.closest<HTMLElement>('[data-section-id]');
      return section?.dataset.sectionId === pending.sectionId && candidate.dataset.chordRowStart === String(pending.rowStartIndex);
    });
    if (!input) return;
    input.focus();
    chordInputFocusRef.current = null;
  });

  useEffect(() => {
    if (!storageHydratedRef.current) return;
    const serialized = JSON.stringify(songs);
    const history = songHistoryRef.current;
    if (history.present === null) {
      history.present = serialized;
      return;
    }
    if (history.undoTarget === serialized) {
      history.present = serialized;
      history.undoTarget = null;
      return;
    }
    if (history.redoTarget === serialized) {
      history.present = serialized;
      history.redoTarget = null;
      return;
    }
    if (history.groupedEditStart) { history.present = serialized; return; }
    if (history.present === serialized) return;
    history.past = [...history.past, history.present].slice(-50);
    history.future = [];
    history.present = serialized;
  }, [songs]);

  useEffect(() => {
    if (!storageHydratedRef.current || accountMode === 'account') return;
    try { window.localStorage.setItem(songGroupsKey, JSON.stringify(songGroups)); logAppEvent('storage.updated', { key: songGroupsKey, itemCount: songGroups.length }); } catch { logAppEvent('storage.update_failed', { key: songGroupsKey }, 'warn'); }
  }, [accountMode, songGroups, pinnedChords, songs, guidedResults, aiMemories]);

  useEffect(() => {
    if (!storageHydratedRef.current || accountMode === 'account') return;
    try { window.localStorage.setItem(guidedResultsKey, JSON.stringify(guidedResults)); logAppEvent('storage.updated', { key: guidedResultsKey, itemCount: guidedResults.length }); } catch { logAppEvent('storage.update_failed', { key: guidedResultsKey }, 'warn'); }
  }, [accountMode, guidedResults, pinnedChords, songs, songGroups, aiMemories]);

  useEffect(() => {
    const storedPosition = window.sessionStorage.getItem(scrollPositionKey);
    if (storedPosition) window.setTimeout(() => window.scrollTo(0, Number(storedPosition)), 0);
    const savePosition = () => window.sessionStorage.setItem(scrollPositionKey, String(window.scrollY));
    window.addEventListener('scroll', savePosition, { passive: true });
    return () => window.removeEventListener('scroll', savePosition);
  }, []);

  const toggleSidebarCollapsed = () => {
    const next = !sidebarCollapsed;
    try { window.localStorage.setItem(sidebarCollapsedKey, String(next)); } catch { /* storage is optional */ }
    if (next) document.documentElement.dataset.breezypianoSidebar = 'collapsed';
    else delete document.documentElement.dataset.breezypianoSidebar;
    window.dispatchEvent(new Event('breezypiano-sidebar-change'));
  };

  useEffect(() => {
    let storedNavigation: string | null = null;
    try {
      storedNavigation = window.sessionStorage.getItem(navigationKey);
    } catch { /* session storage is optional */ }
    window.setTimeout(() => {
      if (storedNavigation) {
        const navigation = parseNavigationState(storedNavigation);
        if (navigation) {
          const { selectedSongId: restoredSongId, selectedSongVisualMode: restoredVisualMode } = navigation;
          setActiveView(navigation.activeView);
          setSelectedSongId(restoredSongId);
          setSettingsReturnView(navigation.settingsReturnView);
          if (restoredSongId && restoredVisualMode) {
            setSongVisualModes((current) => ({ ...current, [restoredSongId]: restoredVisualMode }));
          }
        }
      }
      navigationRestoredRef.current = true;
    }, 0);
  }, []);

  useEffect(() => {
    if (!navigationRestoredRef.current) return;
    try {
      window.sessionStorage.setItem(navigationKey, serializeNavigationState({
        activeView,
        selectedSongId,
        settingsReturnView,
        ...(selectedSongId ? { selectedSongVisualMode: songVisualModes[selectedSongId] ?? 'chords' } : {}),
      }));
    } catch { /* session storage is optional */ }
  }, [activeView, selectedSongId, settingsReturnView, songVisualModes]);

  useEffect(() => {
    logAppEvent('navigation.view_changed', { view: activeView, hasSelectedSong: Boolean(selectedSongId) });
  }, [activeView, selectedSongId]);

  const selectPinnedChord = useCallback((chord: string) => {
    if (selectedPinnedChord === chord) {
      setSelectedPinnedChord(null);
      clearChord();
      return;
    }
    setSelectedPinnedChord(chord);
    const parsed = parseChord(chord);
    const notes = pinnedChordVoicings[chord];
    if (parsed && Array.isArray(notes) && notes.every((note) => Number.isInteger(note) && Number(note) >= 21 && Number(note) <= 108) && chordVoicingMatches(parsed, notes as number[])) {
      const voicing = notes as number[];
      const analysis = analyzeChord(voicing);
      selectedKeysRef.current = voicing;
      setSelectedKeys(voicing);
      setChordQuery(chord);
      setMidiAnalysis(analysis);
      setSelectedInversion(analysis?.inversion ?? 0);
      rememberRecognizedChord(voicing, chord, analysis?.inversion ?? 0);
      return;
    }
    handleChordNameChange(chord);
  }, [selectedPinnedChord, clearChord, handleChordNameChange, pinnedChordVoicings, rememberRecognizedChord]);

  useEffect(() => {
    if (!storageHydratedRef.current || pinnedSelectionInitializedRef.current || activeView !== 'pinned' || !pinnedChords.length) return;
    pinnedSelectionInitializedRef.current = true;
    selectPinnedChord(pinnedChords[0]!);
  }, [activeView, pinnedChords, selectPinnedChord]);

  const togglePinnedChord = (chord: string) => {
    const unpin = pinnedChords.includes(chord);
    setPinnedChords((current) => unpin ? current.filter((item) => item !== chord) : [...current, chord]);
    const savedVoicings = { ...pinnedChordVoicings };
    if (unpin) delete savedVoicings[chord];
    else {
      const parsed = parseChord(chord);
      const notes = selectedChord?.name === chord && parsed && chordVoicingMatches(parsed, selectedKeys)
        ? selectedKeys
        : parsed?.midiNotes;
      if (notes?.length && parsed && chordVoicingMatches(parsed, notes)) savedVoicings[chord] = [...notes];
    }
    setPinnedChordVoicings(savedVoicings);
    saveSettings({ pinnedChordVoicings: savedVoicings });
    if (selectedPinnedChord === chord) setSelectedPinnedChord(null);
  };

  const updateSong = (songId: string, update: Partial<Song>) => {
    if (update.bpm !== undefined) {
      const previous = songs.find((song) => song.id === songId)?.bpm;
      logGuideEvent('bpmChange', { songId, previousBpm: normalizeSongBpm(previous), bpm: normalizeSongBpm(update.bpm) });
    }
    setSongs((current) => current.map((song) => {
      if (song.id !== songId) return song;
      const next = { ...song, ...update };
      if (!song.score || (update.title === undefined && update.artist === undefined)) return next;
      const scoreResult = buildScoreForSections(next.title, next.artist, next.sections);
      return scoreResult.ok ? { ...next, score: scoreResult.value } : next;
    }));
  };

  const setSongChordOverviewExpandedState = (songId: string, expanded: boolean) => {
    setSongChordOverviewExpanded((current) => ({ ...current, [songId]: expanded }));
    logAppEvent(`song.chord_overview.${expanded ? 'expanded' : 'collapsed'}`, { songId });
  };

  const songOverviewShareBounds = (layout: HTMLElement) => {
    const availableWidth = Math.max(1, layout.getBoundingClientRect().width - 16);
    const minShare = Math.max(0.3, Math.min(0.5, 320 / availableWidth));
    return { min: minShare, max: Math.min(0.7, 1 - minShare) };
  };
  const songOverviewShareFromPointer = (layout: HTMLElement, clientX: number) => {
    const bounds = songOverviewShareBounds(layout);
    const availableWidth = Math.max(1, layout.getBoundingClientRect().width - 16);
    const requestedShare = 1 - (clientX - layout.getBoundingClientRect().left - 8) / availableWidth;
    return Math.max(bounds.min, Math.min(bounds.max, requestedShare));
  };
  const setSongOverviewShareFromKeyboard = (songId: string, layout: HTMLElement, share: number) => {
    const bounds = songOverviewShareBounds(layout);
    const nextShare = Math.max(bounds.min, Math.min(bounds.max, share));
    setSongOverviewShare(nextShare);
    logAppEvent('song.chord_panes.resized', { songId, overviewPercent: Math.round(nextShare * 100), source: 'keyboard' });
  };
  const commitSongOverviewShare = (songId: string, share: number, source: 'drag' | 'voice') => {
    const nextShare = Math.max(0.3, Math.min(0.7, share));
    setSongOverviewShare(nextShare);
    logAppEvent('song.chord_panes.resized', { songId, overviewPercent: Math.round(nextShare * 100), source });
  };

  const consumeSongKeyEditorCommand = useCallback((id: number) => {
    setSongKeyEditorCommand((current) => current?.id === id ? null : current);
  }, []);

  const songChordOverviewFor = (song: Song, transposeOffset: number) => {
    const firstSection = song.score?.sections[0];
    const firstMeasure = (firstSection
      ? song.score?.measures.find((measure) => measure.id === firstSection.measureIds[0])
      : undefined) ?? song.score?.measures[0];
    const signature = firstMeasure?.keySignature ?? { fifths: 0, mode: 'major' as const };
    const storedKey = song.songKey ?? songKeyFromSignature(signature.fifths, signature.mode);
    const displayedKey = transposeSongKey(storedKey, transposeOffset);
    const chords = song.sections.flatMap((section) => parseProgression(
      section.progression,
      section.chordVoicings,
      section.midiSequences,
      transposeOffset,
      section.chordModes,
    ).filter((chord) => chord.mode === 'chord'));
    const voicings = new Map<string, number[]>();
    for (const chord of chords) if (chord.midiNotes?.length && !voicings.has(chord.name)) voicings.set(chord.name, chord.midiNotes);
    return { key: displayedKey, ...buildSongChordOverview(chords.map((chord) => chord.name), displayedKey, voicings) };
  };

  const openSpotifyTrack = (song: Song) => {
    if (song.spotifyTrackUrl) {
      window.open(song.spotifyTrackUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    setSpotifyPromptSongId(song.id);
    setSpotifyUrlDraft('');
    setSpotifyUrlError(null);
  };

  const openSpotifyApp = (song: Song) => {
    const uri = spotifyTrackUri(song.spotifyTrackUrl);
    if (uri) window.open(uri, '_blank', 'noopener,noreferrer');
  };

  const saveSpotifyTrack = () => {
    if (!spotifyPromptSongId) return;
    const normalized = normalizeSpotifyTrackUrl(spotifyUrlDraft);
    if (!normalized) {
      setSpotifyUrlError('Enter a Spotify track URL or spotify:track URI.');
      return;
    }
    updateSong(spotifyPromptSongId, { spotifyTrackUrl: normalized });
    setSpotifyPromptSongId(null);
    setSpotifyUrlDraft('');
    setSpotifyUrlError(null);
  };

  const toggleMicrophoneTiming = async (songId: string) => {
    if (microphoneTiming) {
      if (microphoneTimerRef.current !== null) window.clearInterval(microphoneTimerRef.current);
      microphoneTimerRef.current = null;
      microphoneStreamRef.current?.getTracks().forEach((track) => track.stop());
      microphoneStreamRef.current = null;
      setMicrophoneTiming(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextConstructor) throw new Error('Audio timing is not supported in this browser.');
      const audioContext = new AudioContextConstructor();
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 512;
      audioContext.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);
      microphoneAboveThresholdRef.current = false;
      microphoneStreamRef.current = stream;
      microphoneTimerRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(samples);
        const level = Math.sqrt(samples.reduce((sum, sample) => sum + ((sample - 128) / 128) ** 2, 0) / samples.length);
        const above = level > 0.08;
        if (above && !microphoneAboveThresholdRef.current) setTimingEvents((current) => ({ ...current, [songId]: [...(current[songId] ?? []), { time: Date.now(), source: 'microphone' }] }));
        microphoneAboveThresholdRef.current = above;
      }, 25);
      setMicrophoneTiming(true);
      logAppEvent('guide.microphone_timing_started');
    } catch (error) {
      setMicrophoneTiming(false);
      logAppEvent('guide.microphone_timing_failed', { errorName: error instanceof Error ? error.name : 'unknown' }, 'warn');
    }
  };

  const setSongGuidePlayback = (song: Song, shouldPlay: boolean, forceFalling = false) => {
    const playing = songGuidePlaying[song.id] ?? false;
    if (playing === shouldPlay) return;
    if (!shouldPlay) {
      const countInTimer = songCountInTimersRef.current.get(song.id);
      if (countInTimer !== undefined) window.clearTimeout(countInTimer);
      songCountInTimersRef.current.delete(song.id);
      setSongGuideCountingIn((current) => ({ ...current, [song.id]: false }));
      logGuideEvent('guideStop', { songId: song.id, reason: 'user' });
      if (microphoneTiming) {
        if (microphoneTimerRef.current !== null) window.clearInterval(microphoneTimerRef.current);
        microphoneTimerRef.current = null;
        microphoneStreamRef.current?.getTracks().forEach((track) => track.stop());
        microphoneStreamRef.current = null;
        setMicrophoneTiming(false);
      }
      setSongGuideTargetIndexes((current) => ({ ...current, [song.id]: 0 }));
      setSongGuideTailPlaying((current) => ({ ...current, [song.id]: false }));
      setSongPlaybackCursorMs((current) => ({ ...current, [song.id]: 0 }));
      setSongGuidePlaying((current) => ({ ...current, [song.id]: false }));
      fallingPlaybackActiveRef.current[song.id] = false;
      return;
    }
    startGuideRun();
    const bpm = normalizeSongBpm(song.bpm);
    const falling = forceFalling || songVisualModes[song.id] === 'falling-notes';
    const countInDuration = falling ? songFallingCountInMs(bpm) : songLeadInDurationMs(bpm);
    const startedAt = currentTimestamp() + countInDuration;
    guideStartedAtRef.current = startedAt;
    setGuideStartedAt((current) => ({ ...current, [song.id]: startedAt }));
    setTimingEvents((current) => ({ ...current, [song.id]: [] }));
    const targets = songGuideChords(song);
    logGuideEvent('guideStart', {
      bpm: normalizeSongBpm(song.bpm),
      guideLength: targets.length,
      ...createGuideRunContext({
        songId: song.id,
        title: song.title,
        artist: song.artist,
        sections: song.sections.map((section) => ({
          name: section.name,
          targets: targets.filter((target) => target.sectionId === section.id).map((target) => ({ name: target.name, mode: target.mode })),
        })),
      }),
    });
    const initialCursor = falling ? songFallingCursorAt(0, bpm) : 0;
    setSongPlaybackCursorMs((current) => ({ ...current, [song.id]: initialCursor }));
    fallingPlaybackElapsedRef.current[song.id] = 0;
    fallingPlaybackBpmRef.current[song.id] = bpm;
    fallingPlaybackCursorRef.current[song.id] = initialCursor;
    fallingPlaybackActiveRef.current[song.id] = falling;
    setSongGuideTargetIndexes((current) => ({ ...current, [song.id]: 0 }));
    setSongGuideLastMatched((current) => ({ ...current, [song.id]: null }));
    setSongGuideReleaseNotes((current) => ({ ...current, [song.id]: [] }));
    setSongGuideTailPlaying((current) => ({ ...current, [song.id]: false }));
    const previousCountInTimer = songCountInTimersRef.current.get(song.id);
    if (previousCountInTimer !== undefined) window.clearTimeout(previousCountInTimer);
    setSongGuideCountingIn((current) => ({ ...current, [song.id]: true }));
    const countInTimer = window.setTimeout(() => {
      songCountInTimersRef.current.delete(song.id);
      setSongGuideCountingIn((current) => ({ ...current, [song.id]: false }));
      midiHeldNotesRef.current = [];
      selectedKeysRef.current = [];
      setMidiActiveNotes([]);
      setMidiHeldNotes([]);
      setSelectedKeys([]);
      logGuideEvent('guideCountInComplete', { songId: song.id, bars: 2 });
    }, countInDuration);
    songCountInTimersRef.current.set(song.id, countInTimer);
    logGuideEvent('guideCountInStart', { songId: song.id, bars: 2, durationMs: countInDuration });
    setSongGuideAdvanceKey(null);
    setSongGuidePlaying((current) => ({ ...current, [song.id]: true }));
  };

  const toggleSongGuidePlayback = (song: Song, forceFalling = false) => {
    const shouldPlay = !(songGuidePlaying[song.id] ?? false);
    if (!shouldPlay) {
      setSongGuidePlayback(song, false);
      return;
    }
    setSongGuidePlayback(song, true, forceFalling);
  };

  const setSongWaitForNotesMode = (song: Song, waitForNotes: boolean) => {
    if (waitForNotes && songGuidePlaying[song.id]) {
      const timeline = buildSongNoteTimeline(song);
      const starts = (songVisualModes[song.id] ?? 'chords') === 'chords'
        ? songGuideChords(song).map((target) => songGuideTargetStart(song, target, timeline))
        : noteTimelineClusters(timeline).map((cluster) => cluster[0]?.start ?? 0);
      setSongGuideTargetIndexes((current) => ({ ...current, [song.id]: songPlaybackContainingIndexAt(starts, songPlaybackCursorMs[song.id] ?? 0) }));
    }
    setSongWaitForNotes((current) => ({ ...current, [song.id]: waitForNotes }));
    logGuideEvent('guideWaitModeChanged', { songId: song.id, waitForNotes });
  };

  const setSongMetronome = (songId: string, enabled: boolean) => {
    if ((songMetronomeEnabled[songId] ?? true) === enabled) return;
    setSongMetronomeEnabled((current) => ({ ...current, [songId]: enabled }));
    logGuideEvent('metronomeToggle', { songId, enabled });
  };

  const updateSongSection = (songId: string, sectionId: string, update: Partial<SongSection> | ((section: SongSection) => Partial<SongSection>)) => {
    setSongs((current) => current.map((song) => {
      if (song.id !== songId) return song;
      let timingEdit = false;
      const existingSection = song.sections.find((section) => section.id === sectionId);
      const sections = existingSection ? song.sections.map((section) => {
        if (section.id !== sectionId) return section;
        const sectionUpdate = typeof update === 'function' ? update(section) : update;
        timingEdit = sectionUpdate.chordTimings !== undefined || sectionUpdate.noteEvents !== undefined;
        return { ...section, ...sectionUpdate, ...(sectionUpdate.progression === undefined ? {} : { noteEvents: undefined, chordTimings: (sectionUpdate.chordTimings ?? section.chordTimings)?.map(({ noteIds: _noteIds, ...timing }) => timing) }) };
      }) : sectionId === emptySongSection(song.id).id && song.sections.length === 0 ? (() => {
        const section = emptySongSection(song.id);
        const sectionUpdate = typeof update === 'function' ? update(section) : update;
        timingEdit = sectionUpdate.chordTimings !== undefined || sectionUpdate.noteEvents !== undefined;
        const nextSection = { ...section, ...sectionUpdate };
        const hasContent = nextSection.name !== section.name || Boolean(nextSection.progression.trim() || nextSection.lyrics?.trim() || nextSection.lyricsByRow?.some((line) => line.trim()) || (nextSection.repeats ?? 1) !== 1 || nextSection.noteEvents?.length || nextSection.chordVoicings?.length || nextSection.midiSequences?.length);
        return hasContent ? [nextSection] : song.sections;
      })() : song.sections;
      if (!existingSection && sections === song.sections) return song;
      if (!song.score) return { ...song, sections };
      const scoreResult = buildScoreForSections(song.title, song.artist, sections);
      if (!scoreResult.ok && timingEdit) logAppEvent('song.chord_timing.validation_failed', { songId, sectionId, validationPaths: scoreResult.errors.map((item) => item.path) }, 'error');
      return scoreResult.ok ? { ...song, sections, score: scoreResult.value } : { ...song, sections };
    }));
  };

  const updateChordDuration = (songId: string, section: SongSection, chordIndex: number, durationUnits: number, committed = true) => {
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const { unitsPerMeasure, unitTicks } = sectionTimingGrid(songs.find((song) => song.id === songId), section.id);
    const timings = chords.map((_, index) => section.chordTimings?.[index] ?? { startTick: index * unitsPerMeasure * unitTicks, durationTicks: unitsPerMeasure * unitTicks });
    let cursor = 0;
    timings.forEach((timing, index) => {
      timing.startTick = cursor;
      if (index === chordIndex) timing.durationTicks = Math.max(1, durationUnits) * unitTicks;
      cursor = timing.startTick + timing.durationTicks;
    });
    if (committed) logAppEvent('song.chord_timing.committed', { songId, sectionId: section.id, chordIndex, durationUnits });
    updateSongSection(songId, section.id, { chordTimings: timings, noteEvents: retimeLinkedChordNotes(section, chords, timings) });
  };

  const beginChordDurationDrag = (songId: string, section: SongSection, chordIndex: number, units: number) => {
    const history = songHistoryRef.current;
    history.groupedEditStart ??= history.present ?? JSON.stringify(songs);
    logAppEvent('song.chord_timing.drag_started', { songId, sectionId: section.id, chordIndex, durationUnits: units });
  };

  const endChordDurationDrag = () => {
    const history = songHistoryRef.current;
    const start = history.groupedEditStart;
    if (start && history.present && start !== history.present) {
      history.past = [...history.past, start].slice(-50);
      history.future = [];
      logAppEvent('song.chord_timing.committed', { source: 'drag' });
    }
    history.groupedEditStart = null;
    durationDragStartRef.current = null;
    setDurationDrag(null);
  };

  const undoSongEdit = () => {
    const history = songHistoryRef.current;
    const previous = history.past.pop();
    if (!previous) return;
    if (history.present) history.future.push(history.present);
    history.undoTarget = previous;
    setSongs(JSON.parse(previous) as Song[]);
  };

  const redoSongEdit = () => {
    const history = songHistoryRef.current;
    const next = history.future.pop();
    if (!next) return;
    if (history.present) history.past.push(history.present);
    history.redoTarget = next;
    setSongs(JSON.parse(next) as Song[]);
  };

  useEffect(() => {
    undoSongEditRef.current = undoSongEdit;
    redoSongEditRef.current = redoSongEdit;
  });

  function persistSongChordEdit(location: SelectedSongChord, name: string, voicing?: number[]) {
    const song = songs.find((candidate) => candidate.id === location.songId);
    const section = song?.sections.find((candidate) => candidate.id === location.sectionId);
    if (!song || !section) return;
    const progression = replaceProgressionChord(section.progression, location.chordIndex, transposeChordName(name, -(song.transposeOffset ?? 0)));
    if (progression === null) return;
    const chordVoicings = [...(section.chordVoicings ?? [])];
    if (voicing?.length) chordVoicings[location.chordIndex] = transposeMidiNotes(voicing, -(song.transposeOffset ?? 0));
    updateSongSection(location.songId, location.sectionId, { progression, chordVoicings });
  }

  useEffect(() => {
    persistSongChordEditRef.current = persistSongChordEdit;
  });

  const beginSongChordEdit = (chord: string, location: SelectedSongChord) => {
    setSelectedSongChordLocation(location);
    editingSongChordLocationRef.current = location;
    songChordEditMidiKeyRef.current = null;
    loadSongChord(chord, location);
  };

  const beginSongChordNameEdit = (chord: string, location: SelectedSongChord) => {
    setInlineSongChordEdit({ ...location, value: chord });
  };

  useEffect(() => { chordNameInputRef.current?.focus(); chordNameInputRef.current?.select(); }, [inlineSongChordEdit?.songId, inlineSongChordEdit?.sectionId, inlineSongChordEdit?.chordIndex]);

  const finishSongChordNameEdit = (save: boolean) => {
    if (save && inlineSongChordEdit) {
      const chord = parseChord(inlineSongChordEdit.value);
      if (chord) persistSongChordEdit(inlineSongChordEdit, chord.name);
    }
    setInlineSongChordEdit(null);
  };

  const loadSongChord = (chord: string, location: SelectedSongChord) => {
    const song = songs.find((item) => item.id === location.songId);
    const section = song?.sections.find((item) => item.id === location.sectionId);
    const storedChord = section && song ? parseProgression(section.progression, section.chordVoicings, section.midiSequences, song.transposeOffset ?? 0, section.chordModes)[location.chordIndex] : null;
    if (storedChord?.midiSequence?.length) {
      const notes = [...new Set(storedChord.midiSequence.map((note) => note.pitch))];
      const analysis = analyzeChord(notes);
      selectedKeysRef.current = notes;
      setSelectedKeys(notes);
      setChordQuery(chord);
      setMidiAnalysis(analysis);
      setSelectedInversion(analysis?.inversion ?? 0);
      rememberRecognizedChord(notes, chord, analysis?.inversion ?? 0);
      return;
    }
    if (!storedChord?.midiNotes?.length) {
      handleChordNameChange(chord);
      return;
    }
    selectedKeysRef.current = storedChord.midiNotes;
    const analysis = analyzeChord(storedChord.midiNotes);
    setSelectedKeys(storedChord.midiNotes);
    setChordQuery(chord);
    setMidiAnalysis(analysis);
    setSelectedInversion(analysis?.inversion ?? 0);
    rememberRecognizedChord(storedChord.midiNotes, chord, analysis?.inversion ?? 0);
  };

  const chordRowEndIndex = (section: SongSection, rowStartIndex: number, chordCount: number) =>
    (section.chordRowBreaks ?? []).filter((index) => index > rowStartIndex && index < chordCount).sort((a, b) => a - b)[0] ?? chordCount;

  const addChordToSection = (songId: string, section: SongSection, rowStartIndex = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes).length) => {
    const song = songs.find((item) => item.id === songId);
    const chords = parseProgression(newChordBySection[`${section.id}:${rowStartIndex}`] ?? '', [], [], -(song?.transposeOffset ?? 0));
    if (!chords.length) return;
    addChordNameToSectionRef.current(songId, section.id, chords.map((chord) => chord.name).join(' '), [], 'chord', pendingChordRowBreakBySection[section.id] === rowStartIndex, chordRowEndIndex(section, rowStartIndex, parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes).length));
  };

  const addSequenceToSection = (songId: string, section: SongSection, rowStartIndex = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes).length) => {
    const song = songs.find((item) => item.id === songId);
    const sequence = transposeMidiSequence(captureMidiSequence(midiSequenceEventsRef.current), -(song?.transposeOffset ?? 0));
    if (!sequence.length) return;
    if (midiCaptureFinalizeTimerRef.current !== null) {
      window.clearTimeout(midiCaptureFinalizeTimerRef.current);
      midiCaptureFinalizeTimerRef.current = null;
    }
    const name = sequenceName(sequence);
    const currentChords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const insertAtIndex = chordRowEndIndex(section, rowStartIndex, currentChords.length);
    const nextChords = [...currentChords.slice(0, insertAtIndex), { name, midiSequence: sequence, mode: 'sequence' as const }, ...currentChords.slice(insertAtIndex)];
    const insertedBreaks = (section.chordRowBreaks ?? []).map((index) => index >= insertAtIndex ? index + 1 : index);
    const rowBreaks = pendingChordRowBreakBySection[section.id] === rowStartIndex ? insertChordRowBreak(insertedBreaks, insertAtIndex) : insertedBreaks;
    updateSongSection(songId, section.id, {
      progression: serializeProgression(nextChords),
      midiSequences: [...(section.midiSequences ?? []).slice(0, insertAtIndex), sequence, ...(section.midiSequences ?? []).slice(insertAtIndex)],
      chordModes: [...(section.chordModes ?? []).slice(0, insertAtIndex), 'sequence', ...(section.chordModes ?? []).slice(insertAtIndex)],
      chordRowBreaks: rowBreaks,
    });
    setNewChordBySection((current) => ({ ...current, [`${section.id}:${rowStartIndex}`]: '' }));
    setPendingChordRowBreakBySection((current) => ({ ...current, [section.id]: null }));
    midiSequenceEventsRef.current = [];
    midiSequenceRecordingRef.current = false;
    activeChordInputRef.current = null;
    setActiveChordInput(null);
    midiChordLatchRef.current.reset();
    if (midiAnalysisTimerRef.current !== null) {
      window.clearTimeout(midiAnalysisTimerRef.current);
      midiAnalysisTimerRef.current = null;
    }
    setMidiAnalysisPending(false);
  };

  const addChordNameToSection = (songId: string, sectionId: string, chordNames: string, capturedSequence: MidiSequenceNote[] = [], mode: ChordShardMode = 'chord', _rowBreakAfter = false, insertAtIndex?: number) => {
    const song = songs.find((item) => item.id === songId);
    const capturedPitchCount = new Set(capturedSequence.map((note) => note.pitch)).size;
    const parsedCapturedChord = capturedSequence.length && mode === 'chord'
      ? capturedPitchCount === 1 ? parseToneAsChord(chordNames) : parseChord(chordNames)
      : null;
    const capturedChord = parsedCapturedChord && capturedSequence.length
      ? { ...parsedCapturedChord, midiNotes: [...new Set(capturedSequence.map((note) => note.pitch))].sort((a, b) => a - b) }
      : null;
    const chords: ProgressionChord[] = capturedChord
      ? [{ name: capturedChord.name, midiNotes: capturedChord.midiNotes, mode }]
      : parseProgression(chordNames, [], [], -(song?.transposeOffset ?? 0));
    if (!chords.length) return;
    const section = song?.sections.find((item) => item.id === sectionId)
      ?? (song && song.sections.length === 0 && sectionId === emptySongSection(songId).id ? emptySongSection(songId) : undefined);
    if (!section) return;
    const currentChords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const insertionIndex = Math.min(insertAtIndex ?? currentChords.length, currentChords.length);
    const nextChords = [...currentChords.slice(0, insertionIndex), ...chords, ...currentChords.slice(insertionIndex)];
    const insertedBreaks = (section.chordRowBreaks ?? []).map((index) => index >= insertionIndex ? index + chords.length : index);
    const rowBreaks = _rowBreakAfter ? insertChordRowBreak(insertedBreaks, insertionIndex) : insertedBreaks;
    updateSongSection(songId, sectionId, {
      progression: serializeProgression(nextChords),
      chordVoicings: [...(section.chordVoicings ?? []).slice(0, insertionIndex), ...chords.map((chord) => chord.midiNotes ?? []), ...(section.chordVoicings ?? []).slice(insertionIndex)],
      midiSequences: [...(section.midiSequences ?? []).slice(0, insertionIndex), ...chords.map((chord, index) => index === 0 && capturedSequence.length ? capturedSequence : chord.midiSequence ?? chordShardSequence(chord.midiNotes ?? [], 'chord')), ...(section.midiSequences ?? []).slice(insertionIndex)],
      chordModes: [...(section.chordModes ?? []).slice(0, insertionIndex), ...chords.map(() => mode), ...(section.chordModes ?? []).slice(insertionIndex)],
      chordTimings: [...currentChords.map((_, index) => section.chordTimings?.[index] ?? { startTick: index * 4 * SCORE_TICKS_PER_QUARTER, durationTicks: 4 * SCORE_TICKS_PER_QUARTER }).slice(0, insertionIndex), ...chords.map(() => ({ startTick: 0, durationTicks: 4 * SCORE_TICKS_PER_QUARTER })), ...currentChords.map((_, index) => section.chordTimings?.[index] ?? { startTick: index * 4 * SCORE_TICKS_PER_QUARTER, durationTicks: 4 * SCORE_TICKS_PER_QUARTER }).slice(insertionIndex)].reduce<Array<{ startTick: number; durationTicks: number }>>((items, timing) => { items.push({ ...timing, startTick: items.reduce((cursor, prior) => cursor + prior.durationTicks, 0) }); return items; }, []),
      chordRowBreaks: rowBreaks,
    });
    setNewChordBySection((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== sectionId && !key.startsWith(`${sectionId}:`))));
    setPendingChordRowBreakBySection((current) => ({ ...current, [sectionId]: null }));
  };

  const openNextChordRow = (songId: string, section: SongSection, rowStartIndex: number) => {
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const rowEndIndex = chordRowEndIndex(section, rowStartIndex, chords.length);
    chordInputFocusRef.current = { sectionId: section.id, rowStartIndex: rowEndIndex };
    if (rowEndIndex === chords.length) setPendingChordRowBreakBySection((current) => ({ ...current, [section.id]: rowEndIndex }));
    else if (!(section.chordRowBreaks ?? []).includes(rowEndIndex)) updateSongSection(songId, section.id, { chordRowBreaks: insertChordRowBreak(section.chordRowBreaks ?? [], rowEndIndex) });
  };

  const removeChordOnEmptyBackspace = (event: ReactKeyboardEvent<HTMLInputElement>, songId: string, section: SongSection, rowStartIndex: number) => {
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    if (!chords.length) return;
    event.preventDefault();
    const pendingRowStart = pendingChordRowBreakBySection[section.id];
    setPendingChordRowBreakBySection((current) => ({ ...current, [section.id]: null }));
    if (pendingRowStart === rowStartIndex && rowStartIndex === chords.length) return;
    removeChordFromSection(songId, section, chordRowEndIndex(section, rowStartIndex, chords.length) - 1);
  };

  const handleSongChordInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>, songId: string, section: SongSection, rowStartIndex: number) => {
    const currentChord = newChordBySection[`${section.id}:${rowStartIndex}`] ?? '';
    const completion = getChordCompletion(currentChord);
    if (event.key === 'Tab' && completion) {
      event.preventDefault();
      setNewChordBySection((current) => ({ ...current, [section.id]: completion }));
      return;
    }
    if (event.key === 'Backspace' && !currentChord.trim()) {
      removeChordOnEmptyBackspace(event, songId, section, rowStartIndex);
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const hasSequence = captureMidiSequence(midiSequenceEventsRef.current).length > 0;
    if (!currentChord.trim() && !hasSequence) {
      openNextChordRow(songId, section, rowStartIndex);
      return;
    }
    if (event.metaKey || event.ctrlKey) {
      if (hasSequence) addSequenceToSection(songId, section, rowStartIndex);
      else addChordToSection(songId, section, rowStartIndex);
    } else addChordToSection(songId, section, rowStartIndex);
  };

  useEffect(() => {
    addChordNameToSectionRef.current = addChordNameToSection;
  });

  const focusChordInput = (songId: string, sectionId: string, rowStartIndex: number) => {
    const focusedInput = { songId, sectionId, rowStartIndex };
    activeChordInputRef.current = focusedInput;
    setActiveChordInput(focusedInput);
    focusedMidiChordKeyRef.current = null;
    midiChordLatchRef.current.reset();
    midiHeldNotesRef.current = [];
    pendingMidiCaptureRef.current = null;
    setMidiActiveNotes([]);
    setMidiHeldNotes([]);
    midiSequenceEventsRef.current = [];
    midiSequenceRecordingRef.current = true;
  };

  const blurChordInput = (songId: string, section: SongSection, rowStartIndex: number) => {
    if (activeChordInputRef.current?.songId === songId && activeChordInputRef.current.sectionId === section.id && activeChordInputRef.current.rowStartIndex === rowStartIndex) {
      activeChordInputRef.current = null;
      setActiveChordInput(null);
    }
    pendingMidiCaptureRef.current = null;
    midiSequenceEventsRef.current = [];
    midiSequenceRecordingRef.current = false;
    addChordToSection(songId, section, rowStartIndex);
  };

  const removeChordFromSection = (songId: string, section: SongSection, chordIndex: number) => {
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const groups = section.chordGroups ?? emptyChordHandGroups();
    const chordRowBreaks = (section.chordRowBreaks ?? []).flatMap((index) => {
      if (index === chordIndex) return chordIndex + 1 < chords.length ? [chordIndex] : [];
      return [index > chordIndex ? index - 1 : index];
    });
    const shiftedGroups = {
      left: groups.left.filter((index) => index !== chordIndex).map((index) => index > chordIndex ? index - 1 : index),
      right: groups.right.filter((index) => index !== chordIndex).map((index) => index > chordIndex ? index - 1 : index),
    };
    updateSongSection(songId, section.id, {
      progression: serializeProgression(chords.filter((_, index) => index !== chordIndex)),
      chordVoicings: section.chordVoicings?.filter((_, index) => index !== chordIndex),
      midiSequences: section.midiSequences?.filter((_, index) => index !== chordIndex),
      chordModes: section.chordModes?.filter((_, index) => index !== chordIndex),
      chordTimings: section.chordTimings?.filter((_, index) => index !== chordIndex).reduce<Array<{ startTick: number; durationTicks: number }>>((items, timing) => { items.push({ ...timing, startTick: items.reduce((cursor, prior) => cursor + prior.durationTicks, 0) }); return items; }, []),
      chordRowBreaks,
      chordGroups: shiftedGroups,
    });
  };

  const moveDraggedChordToGroup = (songId: string, section: SongSection, targetHand: ChordHand, targetIndex?: number) => {
    if (!draggedChord || draggedChord.songId !== songId || draggedChord.sectionId !== section.id) return;
    const groups = section.chordGroups ?? emptyChordHandGroups();
    const targetPosition = targetIndex === undefined
      ? groups[targetHand].length
      : Math.max(0, groups[targetHand].indexOf(targetIndex));
    updateSongSection(songId, section.id, {
      chordGroups: moveChordToHand(groups, draggedChord.index, targetHand, targetPosition),
    });
    setDraggedChord(null);
  };

  const reorderGroupedChord = (songId: string, section: SongSection, hand: ChordHand, targetIndex: number, position: 'before' | 'after') => {
    if (!draggedChord || draggedChord.songId !== songId || draggedChord.sectionId !== section.id) return;
    const groups = section.chordGroups ?? emptyChordHandGroups();
    const fromPosition = groups[hand].indexOf(draggedChord.index);
    const toPosition = groups[hand].indexOf(targetIndex);
    if (fromPosition >= 0 && toPosition >= 0) {
      updateSongSection(songId, section.id, { chordGroups: reorderChordInHand(groups, hand, fromPosition, toPosition, position) });
    }
    setDraggedChord(null);
  };

  const groupDraggedChordWith = (songId: string, section: SongSection, targetIndex: number) => {
    if (!draggedChord || draggedChord.songId !== songId || draggedChord.sectionId !== section.id || draggedChord.index === targetIndex) return;
    const groups = section.chordGroups ?? emptyChordHandGroups();
    const sourceHand = groups.left.includes(draggedChord.index) ? 'left' : groups.right.includes(draggedChord.index) ? 'right' : undefined;
    updateSongSection(songId, section.id, {
      chordGroups: groupChordPair(groups, draggedChord.index, targetIndex, sourceHand),
    });
    setDraggedChord(null);
  };

  const ungroupDraggedChord = (songId: string, section: SongSection) => {
    if (!draggedChord || draggedChord.songId !== songId || draggedChord.sectionId !== section.id) return;
    updateSongSection(songId, section.id, { chordGroups: removeChordFromGroups(section.chordGroups ?? emptyChordHandGroups(), draggedChord.index) });
    setDraggedChord(null);
  };

  const reorderSectionItems = (songId: string, section: SongSection, sourceIndex: number, targetIndex: number, position: 'before' | 'after' | 'auto' = 'auto') => {
    if (!draggedGroup || draggedGroup.songId !== songId || draggedGroup.sectionId !== section.id) return;
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const groups = section.chordGroups ?? emptyChordHandGroups();
    const movedIndexes = chordIndexesForHand(groups, draggedGroup.hand, chords.length);
    const result = reorderChordItems(groups, chords.length, sourceIndex, targetIndex, position);
    updateSongSection(songId, section.id, {
      progression: serializeProgression(result.order.map((index) => chords[index]!)),
      chordVoicings: result.order.map((index) => chords[index]?.midiNotes ?? []),
      midiSequences: result.order.map((index) => chords[index]?.midiSequence ?? []),
      chordModes: result.order.map((index) => chords[index]?.mode ?? 'chord'),
      chordTimings: reorderChordTimings(result.order, section.chordTimings ?? [], 4 * SCORE_TICKS_PER_QUARTER),
      chordRowBreaks: reorderChordRowBreaks(section.chordRowBreaks ?? [], result.order, draggedChord?.index ?? sourceIndex, targetIndex, movedIndexes),
      chordGroups: result.groups,
    });
    setDraggedChord(null);
    setDraggedGroup(null);
  };

  const reorderChords = (songId: string, section: SongSection, targetIndex: number, position: 'before' | 'after' = 'before') => {
    if (!draggedChord || draggedChord.songId !== songId || draggedChord.sectionId !== section.id || draggedChord.index === targetIndex) return;
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const groups = removeChordFromGroups(section.chordGroups ?? emptyChordHandGroups(), draggedChord.index);
    const result = reorderChordItems(groups, chords.length, draggedChord.index, targetIndex, position);
    const reorderedChords = result.order.map((index) => chords[index]!);
    updateSongSection(songId, section.id, {
      progression: serializeProgression(reorderedChords),
      chordVoicings: reorderedChords.map((chord) => chord.midiNotes ?? []),
      midiSequences: reorderedChords.map((chord) => chord.midiSequence ?? []),
      chordModes: reorderedChords.map((chord) => chord.mode),
      chordTimings: reorderChordTimings(result.order, section.chordTimings ?? [], 4 * SCORE_TICKS_PER_QUARTER),
      chordRowBreaks: reorderChordRowBreaks(section.chordRowBreaks ?? [], result.order, draggedChord.index, targetIndex),
      chordGroups: result.groups,
    });
    setDraggedChord(null);
  };

  const reorderSections = (songId: string, targetIndex: number) => {
    if (!draggedSection || draggedSection.songId !== songId || draggedSection.index === targetIndex) return;
    setSongs((current) => current.map((song) => {
      if (song.id !== songId) return song;
      const sections = [...song.sections];
      const [moved] = sections.splice(draggedSection.index, 1);
      if (!moved) return song;
      sections.splice(draggedSection.index < targetIndex ? targetIndex - 1 : targetIndex, 0, moved);
      const scoreResult = song.score ? buildScoreForSections(song.title, song.artist, sections) : null;
      return scoreResult?.ok ? { ...song, sections, score: scoreResult.value } : { ...song, sections };
    }));
    setDraggedSection(null);
  };

  const addExistingSongSection = (songId: string, insertAtIndex?: number) => {
    setSongs((current) => current.map((song) => {
      if (song.id !== songId) return song;
      const sections = [...song.sections];
      sections.splice(insertAtIndex ?? sections.length, 0, { id: `section-${crypto.randomUUID()}`, name: 'New section', progression: '', repeats: 1 });
      return { ...song, sections };
    }).map((song) => {
      if (song.id !== songId || !song.score) return song;
      const scoreResult = buildScoreForSections(song.title, song.artist, song.sections);
      return scoreResult.ok ? { ...song, score: scoreResult.value } : song;
    }));
  };

  const renderSongSectionInsert = (song: Song, section: SongSection, sectionIndex: number) => (
    <div className="group/section-insert relative flex h-3 items-center" data-testid="song-section-insert">
      <div aria-hidden="true" className="h-px w-full bg-border opacity-0 transition-opacity group-hover/section-insert:opacity-100 group-focus-within/section-insert:opacity-100" />
      <Button
        type="button"
        variant="outline"
        size="icon-xs"
        aria-label={`Insert section after ${section.name || 'section'}`}
        title="Insert section"
        onClick={(event) => {
          addExistingSongSection(song.id, sectionIndex + 1);
          if (event.detail > 0) event.currentTarget.blur();
        }}
        className="absolute left-0 z-10 rounded-full border-border bg-background text-muted-foreground opacity-0 transition-all group-hover/section-insert:opacity-100 group-focus-within/section-insert:opacity-100 hover:border-primary/40 hover:bg-background hover:text-primary focus-visible:opacity-100"
      ><Plus /></Button>
    </div>
  );

  const renderEmptySongSections = (song: Song) => renderSongSection(song, emptySongSection(song.id), 0, true);

  const removeSongSection = (songId: string, sectionId: string) => {
    setSongs((current) => current.map((song) => {
      if (song.id !== songId) return song;
      const sections = song.sections.filter((section) => section.id !== sectionId);
      if (!song.score) return { ...song, sections };
      const scoreResult = buildScoreForSections(song.title, song.artist, sections);
      return scoreResult.ok ? { ...song, sections, score: scoreResult.value } : { ...song, sections };
    }));
  };

  const cloneSongSection = (songId: string, section: SongSection) => {
    setSongs((current) => current.map((song) => song.id === songId ? {
      ...song,
      sections: [...song.sections.slice(0, song.sections.findIndex((item) => item.id === section.id) + 1), { ...section, id: `${section.id}-copy-${Date.now()}`, name: `${section.name || 'Section'} copy` }, ...song.sections.slice(song.sections.findIndex((item) => item.id === section.id) + 1)],
    } : song).map((song) => {
      if (song.id !== songId || !song.score) return song;
      const scoreResult = buildScoreForSections(song.title, song.artist, song.sections);
      return scoreResult.ok ? { ...song, score: scoreResult.value } : song;
    }));
  };

  const selectSongChord = (chord: string, clickedLocation?: SelectedSongChord) => {
    if (!clickedLocation) {
      handleChordNameChange(chord);
      return;
    }
    const nextLocation = songChordSelectionAfterClick(selectedSongChordLocation, clickedLocation);
    setSelectedSongChordLocation(nextLocation);
    editingSongChordLocationRef.current = null;
    const song = songs.find((item) => item.id === nextLocation.songId);
    if (song) {
      const targets = songGuideChords(song);
      const guideIndex = songGuideIndexAfterChord(song, nextLocation);
      const timeline = buildSongNoteTimeline(song);
      const targetStarts = targets.map((target) => songGuideTargetStart(song, target, timeline));
      const endOfTimeline = timeline.reduce((end, note) => Math.max(end, note.start + note.duration), 0) + 1;
      const cursorMs = songPlaybackCursorAfterTarget(targetStarts, guideIndex, endOfTimeline);
      setSongGuideTargetIndexes((current) => ({ ...current, [nextLocation.songId]: guideIndex }));
      setSongPlaybackCursorMs((current) => ({ ...current, [nextLocation.songId]: cursorMs }));
    }
    loadSongChord(chord, nextLocation);
  };

  const splitSelectedSongChordRow = () => {
    const selected = selectedSongChordLocation;
    const song = selected ? songs.find((candidate) => candidate.id === selected.songId) : undefined;
    const section = song?.sections.find((candidate) => candidate.id === selected?.sectionId);
    if (!selected || !song || !section) return;
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
    const nextIndex = selected.chordIndex + 1;
    if (nextIndex >= chords.length) {
      setPendingChordRowBreakBySection((current) => ({ ...current, [section.id]: chords.length }));
      return;
    }
    updateSongSection(song.id, section.id, { chordRowBreaks: insertChordRowBreak(section.chordRowBreaks ?? [], nextIndex) });
    selectSongChord(chords[nextIndex]!.name, { songId: song.id, sectionId: section.id, chordIndex: nextIndex });
  };

  const removeSelectedSongChordRow = () => {
    const selected = selectedSongChordLocation;
    const song = selected ? songs.find((candidate) => candidate.id === selected.songId) : undefined;
    const section = song?.sections.find((candidate) => candidate.id === selected?.sectionId);
    if (!selected || !song || !section || !section.chordRowBreaks?.includes(selected.chordIndex)) return false;
    updateSongSection(song.id, section.id, { chordRowBreaks: removeChordRowBreak(section.chordRowBreaks, selected.chordIndex) });
    return true;
  };

  useEffect(() => {
    splitSelectedSongChordRowRef.current = splitSelectedSongChordRow;
    removeSelectedSongChordRowRef.current = removeSelectedSongChordRow;
  });

  const handleSongChordBlur = (event: ReactFocusEvent<HTMLDivElement>) => {
    const relatedTarget = event.relatedTarget;
    if (relatedTarget instanceof HTMLElement && (
      relatedTarget.closest('[data-song-id]')
      || relatedTarget.closest('[aria-label="Song chord keyboard"]')
      || relatedTarget.closest('[aria-label="Edit selected song chord"]')
      || relatedTarget.closest('[aria-label="Song chord display mode"]')
      || relatedTarget.closest('[aria-label^="Play "]')
    )) return;
    setSelectedSongChordLocation(null);
    editingSongChordLocationRef.current = null;
  };

  const isSelectedSongChord = (songId: string, sectionId: string, chordIndex: number) => {
    const selected = selectedSongChordLocation;
    return selected?.songId === songId && selected.sectionId === sectionId && selected.chordIndex === chordIndex;
  };

  const midiChordMatches = (chordName: string) => {
    if (midiMatchedChord === chordName) return true;
    const chord = parseChord(chordName);
    if (!chord || midiActiveNotes.length < 2) return false;
    const expected = new Set(chord.midiNotes.map((note) => note % 12));
    const played = new Set(midiActiveNotes.map((note) => note % 12));
    return expected.size === played.size && [...expected].every((note) => played.has(note));
  };

  const songGuideChipState = (song: Song, sectionId: string, chordIndex: number) => {
    if (song.id !== selectedSongId || !songGuidePlaying[song.id]) return null;
    const matchesLocation = (guideChord: SongGuideChord | null) => guideChord?.sectionId === sectionId && guideChord.chordIndex === chordIndex;
    if (matchesLocation(selectedSongUpcomingChord)) return 'current';
    return null;
  };

  const songSectionPlaybackChipState = (sectionId: string, chordIndex: number) => {
    const playback = songSectionPlayback[sectionId];
    if (!playback) return null;
    if (playback.currentIndex === chordIndex) return 'current';
    if (playback.followingIndex === chordIndex) return 'following';
    return null;
  };

  const sectionPlaybackRef = useRef(0);
  const playSongSection = async (section: SongSection) => {
    const playbackId = sectionPlaybackRef.current + 1;
    sectionPlaybackRef.current = playbackId;
    const song = songs.find((item) => item.sections.some((candidate) => candidate.id === section.id));
    const timeline = song ? buildSongNoteTimeline(song) : [];
    const guideTargets = song ? songGuideChords(song) : [];
    const attemptId = crypto.randomUUID();
    if (song) activityAttemptsRef.current.set(song.id, attemptId);
    recordActivityRef.current({ kind: 'attempt_started', source: 'app', songId: song?.id, songTitle: song?.title, attemptId });
    recordActivityRef.current({ kind: 'playback_started', source: 'app', songId: song?.id, songTitle: song?.title, attemptId, details: { sectionId: section.id } });
    const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, song?.transposeOffset ?? 0, section.chordModes);
    const playSectionChord = async (chord: ProgressionChord, index: number) => {
      const target = guideTargets.find((item) => item.sectionId === section.id && item.chordIndex === index);
      if (song) {
        if (target) {
          const targetIndex = guideTargets.indexOf(target);
          const chordStart = songGuideTargetStart(song, target, timeline);
          setSongGuideTargetIndexes((current) => ({ ...current, [song.id]: targetIndex }));
          setSongPlaybackCursorMs((current) => ({ ...current, [song.id]: chordStart }));
        }
      }
      setSongSectionPlayback((current) => ({
        ...current,
        [section.id]: { currentIndex: index, followingIndex: index + 1 < chords.length ? index + 1 : null },
      }));
      setSongSequencePlayedNotes(chord.midiSequence?.length ? [...new Set(chord.midiSequence.map((note) => note.pitch))] : parseChord(chord.name.replace(/\*$/, ''))?.midiNotes ?? chord.midiNotes ?? []);
      if (songSequencePlayedNotesTimerRef.current !== null) window.clearTimeout(songSequencePlayedNotesTimerRef.current);
      const durationTicks = section.chordTimings?.[index]?.durationTicks ?? SCORE_TICKS_PER_QUARTER * 4;
      const durationMs = durationTicks / SCORE_TICKS_PER_QUARTER * 60_000 / (song?.bpm ?? 100);
      songSequencePlayedNotesTimerRef.current = window.setTimeout(() => { setSongSequencePlayedNotes([]); songSequencePlayedNotesTimerRef.current = null; }, durationMs);
      if (chord.midiSequence?.length) {
        await playMidiSequence(
          chord.midiSequence,
          (pitch, duration, start) => {
            if (song && target) setSongPlaybackCursorMs((current) => ({ ...current, [song.id]: songGuideTargetStart(song, target, timeline) + start }));
            return playSequenceNote([{ pitch, start: 0, duration }], true);
          },
          (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds)),
          () => sectionPlaybackRef.current === playbackId,
          durationMs,
        );
        return;
      } else {
        const parsedChord = parseChord(chord.name.replace(/\*$/, ''));
        if (!parsedChord) return;
        await playChord(parsedChord.midiNotes, durationMs);
        await new Promise((resolve) => window.setTimeout(resolve, durationMs));
        return;
      }
    };
    for (const [index, chord] of chords.entries()) {
      if (sectionPlaybackRef.current !== playbackId) break;
      await playSectionChord(chord, index);
    }
    if (sectionPlaybackRef.current === playbackId) setSongSectionPlayback((current) => ({ ...current, [section.id]: null }));
    recordActivityRef.current({ kind: 'playback_stopped', source: 'app', songId: song?.id, songTitle: song?.title, attemptId, details: { sectionId: section.id } });
    recordActivityRef.current({ kind: 'attempt_ended', source: 'app', songId: song?.id, songTitle: song?.title, attemptId });
    if (song) activityAttemptsRef.current.delete(song.id);
  };

  const saveSong = () => {
    if (!songTitle.trim() || !songArtist.trim()) return;
    const songId = `song-${Date.now()}`;
    setSongs((current) => [...current, {
      id: songId,
      title: songTitle.trim(),
      artist: songArtist.trim(),
      sections: [],
      score: createEmptyScoreGraph(songTitle.trim(), songArtist.trim()),
      bpm: DEFAULT_SONG_BPM,
    }]);
    setSongChordOverviewExpandedState(songId, false);
    setSongTitle('');
    setSongArtist('');
    setSelectedSongId(songId);
    setActiveView('songs');
    setSidebarOpen(false);
  };

  const deleteSong = (songId: string) => {
    setSongs((current) => current.filter((song) => song.id !== songId));
    setSongGroups((current) => current.map((group) => ({ ...group, songIds: group.songIds.filter((id) => id !== songId) })));
    if (selectedSongId === songId) setSelectedSongId(null);
    setSongMenuOpen(false);
  };

  const requestSongDeletion = (songId: string) => {
    setPendingSongDeletion({ songId });
    setSongMenuOpen(false);
    logAppEvent('song.delete.confirmation_requested', { songId });
  };

  const requestSectionDeletion = (songId: string, sectionId: string) => {
    setPendingSongDeletion({ songId, sectionId });
    logAppEvent('song.section.delete.confirmation_requested', { songId, sectionId });
  };

  const cancelSongDeletion = () => {
    if (pendingSongDeletion) logAppEvent(pendingSongDeletion.sectionId ? 'song.section.delete.cancelled' : 'song.delete.cancelled', { songId: pendingSongDeletion.songId, sectionId: pendingSongDeletion.sectionId });
    setPendingSongDeletion(null);
  };

  const confirmSongDeletion = () => {
    if (!pendingSongDeletion) return;
    const { songId, sectionId } = pendingSongDeletion;
    if (sectionId) removeSongSection(songId, sectionId);
    else deleteSong(songId);
    logAppEvent(sectionId ? 'song.section.delete.confirmed' : 'song.delete.confirmed', { songId, sectionId });
    setPendingSongDeletion(null);
  };

  const describeActionForConfirmation = (action: AiAction) => describeAiAction(action, (id, songId) => {
    const song = songs.find((item) => item.id === id);
    if (song) return song.title || 'Untitled song';
    const targetSong = songs.find((item) => item.id === songId);
    const section = songId
      ? targetSong?.sections.find((item) => item.id === id)
      : songs.flatMap((item) => item.sections).find((item) => item.id === id);
    if (section) return section.name || 'Section';
    const midiDevice = [...midiInputs, ...midiOutputs].find((device) => device.id === id);
    if (midiDevice) return midiDevice.name || id;
    const measure = targetSong?.score?.measures.find((item) => item.id === id);
    if (measure) return `${targetSong?.sections.find((item) => item.id === measure.sectionId)?.name || 'Section'}, measure ${measure.index + 1}`;
    const result = guidedResults.find((item) => item.id === id);
    if (result) {
      const resultSong = songs.find((item) => item.id === result.songId);
      const resultSection = resultSong?.sections.find((item) => item.id === result.sectionId);
      return `${resultSong?.title ?? 'Song'}, ${resultSection?.name || 'Section'}, ${result.targetChord}, ${new Date(result.timestamp).toLocaleString()}`;
    }
    return songGroups.find((group) => group.id === id)?.name;
  });

  const applyAiAction = (action: AiAction, diagnosticContext: { requestId?: string; responseId?: string } = {}) => {
    const done = () => ({ ok: true as const, summary: describeAiAction(action) });
    const fail = (error: string, details: Record<string, string | number | boolean | null> = {}) => {
      const violation = error.includes('chord groups') ? 'invalid_chord_groups' : error.includes('was not found') ? 'referenced_resource_not_found' : 'action_rejected';
      const diagnostic = createAiActionRejection({
        ...diagnosticContext,
        actionType: action.type,
        validator: 'ai-action-domain-v1',
        violation,
        expectedResult: action.type === 'create_song' ? 'create a song with valid sections and chord groups' : 'apply a valid supported action',
        details,
      });
      const diagnosticError = new Error('AI action rejected');
      diagnosticError.name = diagnostic.violation;
      reportAppError(diagnosticError, {
        feature: 'ai-coach', operation: 'apply-action', stage: 'domain-validation',
        errorCode: diagnostic.violation, requestId: diagnostic.requestId,
      });
      return { ok: false as const, error };
    };
    const song = 'songId' in action ? songs.find((item) => item.id === action.songId) : undefined;
    const validChordGroups = (groups: { left: number[]; right: number[] }, chordCount: number) => {
      const indexes = [...groups.left, ...groups.right];
      return indexes.every((index) => Number.isInteger(index) && index >= 0 && index < chordCount)
        && new Set(indexes).size === indexes.length
        && groups.left.length <= 2 && groups.right.length <= 2
        && (groups.left.length === 0 || groups.left.length >= 2)
        && (groups.right.length === 0 || groups.right.length >= 2)
        ? groups
        : null;
    };
    logAppEvent('ai.action.received', { actionType: action.type, destructive: action.type.startsWith('delete_') });
    const applyNavigate = () => {
      if (action.type === 'navigate') {
        if (!['chord-explorer', 'pinned', 'songs', 'songs-create', 'settings'].includes(action.view)) return fail(`Unknown app view ${action.view}`);
        if (action.songId && !songs.some((item) => item.id === action.songId)) return fail(`Song ${action.songId} was not found`);
        if (action.view === 'settings') openSettings();
        else setActiveView(action.view as typeof activeView);
        if (action.songId) setSelectedSongId(action.songId);
        return done();
      }
      return undefined;
    };

    const applyCreateSong = () => {
      if (action.type === 'create_song') {
        if (action.groupId && !songGroups.some((group) => group.id === action.groupId)) return fail('The requested song group was not found');
        const songId = `song-${crypto.randomUUID()}`;
        const sections: SongSection[] = action.sections?.length ? action.sections.map((section, index) => {
          const progression = section.progression ?? '';
          const chordCount = parseProgression(progression).length;
          const chordGroups = section.chordGroups ? validChordGroups(section.chordGroups, chordCount) : undefined;
          if (section.chordGroups && !chordGroups) return null;
          return { id: `section-${crypto.randomUUID()}-${index}`, name: section.name.trim(), progression: progression.trim(), noteEvents: section.noteEvents, lyrics: section.lyrics, repeats: section.repeats ?? 1, chordModes: section.chordModes, midiSequences: section.midiSequences, chordRowBreaks: section.chordRowBreaks, repeatRegions: section.repeatRegions, ...(chordGroups ? { chordGroups } : {}) };
        }).filter((section): section is NonNullable<typeof section> => section !== null) : [];
        const invalidChordGroupSection = action.sections?.find((section) => section.chordGroups && !validChordGroups(section.chordGroups, parseProgression(section.progression ?? '').length));
        if (invalidChordGroupSection?.chordGroups) {
          return fail('The requested chord groups were invalid', {
            chordCount: parseProgression(invalidChordGroupSection.progression ?? '').length,
            leftGroupCount: invalidChordGroupSection.chordGroups.left.length,
            rightGroupCount: invalidChordGroupSection.chordGroups.right.length,
          });
        }
        const scoreResult = buildScoreForSections(action.title.trim(), action.artist.trim(), sections);
        if (!scoreResult.ok) return fail('The requested score graph was invalid', { errorCount: scoreResult.errors.length });
        setSongs((current) => [...current, { id: songId, title: action.title.trim(), artist: action.artist.trim(), sections, score: scoreResult.value, ...(action.spotifyTrackUrl ? { spotifyTrackUrl: normalizeSpotifyTrackUrl(action.spotifyTrackUrl) ?? undefined } : {}) }]);
        if (action.groupId) moveSongToGroup(songId, action.groupId);
        setSongChordOverviewExpandedState(songId, false);
        setSelectedSongId(songId);
        setActiveView('songs');
        return done();
      }
      return undefined;
    };

    const applySetSongSpotifyOrRenameSong = () => {
      if (action.type === 'set_song_spotify') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        const spotifyTrackUrl = normalizeSpotifyTrackUrl(action.spotifyTrackUrl);
        if (!spotifyTrackUrl) return fail('The Spotify track URL was invalid');
        updateSong(action.songId, { spotifyTrackUrl });
        setSelectedSongId(action.songId);
        setActiveView('songs');
        return done();
      }
      if (action.type === 'rename_song') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        updateSong(action.songId, { ...(action.title === undefined ? {} : { title: action.title }), ...(action.artist === undefined ? {} : { artist: action.artist }) });
        return done();
      }
      return undefined;
    };

    const applyAddSectionOrSetSectionLyrics = () => {
      if (action.type === 'add_section') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        const section = { id: `section-${crypto.randomUUID()}`, name: action.name, progression: action.progression ?? '', lyrics: action.lyrics, repeats: 1 };
        const sections = [...song.sections, section];
        const scoreResult = song.score ? buildScoreForSections(song.title, song.artist, sections) : null;
        setSongs((current) => current.map((candidate) => candidate.id !== action.songId ? candidate : scoreResult?.ok ? { ...candidate, sections, score: scoreResult.value } : { ...candidate, sections }));
        setSelectedSongId(action.songId);
        setActiveView('songs');
        return done();
      }
      if (action.type === 'set_section_lyrics') {
        if (!song?.sections.some((item) => item.id === action.sectionId)) return fail(`Section ${action.sectionId} was not found in song ${action.songId}`);
        updateSongSection(action.songId, action.sectionId, { lyrics: action.lyrics, lyricsByRow: undefined, lyricChords: [] });
        setSelectedSongId(action.songId);
        setActiveView('songs');
        return done();
      }
      return undefined;
    };

    const applySetChordGroupsOrCloneSection = () => {
      if (action.type === 'set_chord_groups') {
        const section = song?.sections.find((item) => item.id === action.sectionId);
        const chordGroups = section ? validChordGroups({ left: action.left, right: action.right }, parseProgression(section.progression).length) : null;
        if (!section || !chordGroups) return fail(`The requested chord groups were invalid for section ${action.sectionId}`, section ? {
          chordCount: parseProgression(section.progression).length,
          leftGroupCount: action.left.length,
          rightGroupCount: action.right.length,
        } : {});
        updateSongSection(action.songId, action.sectionId, { chordGroups });
        setSelectedSongId(action.songId);
        setActiveView('songs');
        return done();
      }
      if (action.type === 'clone_section') {
        const song = songs.find((item) => item.id === action.songId);
        const section = song?.sections.find((item) => item.id === action.sectionId);
        if (!section) return fail(`Section ${action.sectionId} was not found in song ${action.songId}`);
        cloneSongSection(action.songId, section);
        return done();
      }
      return undefined;
    };

    const applyEditSongChordOrAddChord = () => {
      if (action.type === 'edit_song_chord') {
        const song = songs.find((item) => item.id === action.songId);
        const section = song?.sections.find((item) => item.id === action.sectionId);
        const progression = section ? replaceProgressionChord(section.progression, action.chordIndex, action.chord) : null;
        if (!section || !progression) return fail(`Section ${action.sectionId} was not found or chord index was invalid`);
        updateSongSection(action.songId, action.sectionId, { progression });
        return done();
      }
      if (action.type === 'add_chord') {
        if (!song?.sections.some((item) => item.id === action.sectionId)) return fail(`Section ${action.sectionId} was not found`);
        addChordNameToSection(action.songId, action.sectionId, action.chord);
        return done();
      }
      return undefined;
    };

    const applyAddSequenceOrPinChord = () => {
      if (action.type === 'add_sequence') {
        const section = song?.sections.find((item) => item.id === action.sectionId);
        if (!song || !section) return fail(`Section ${action.sectionId} was not found`);
        const notes = transposeMidiSequence(action.notes, -(song.transposeOffset ?? 0));
        const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
        const sequenceChord: ProgressionChord = { name: sequenceName(notes), midiSequence: notes, mode: 'sequence' };
        const data = appendSequenceShardData(section, chords.length, serializeProgression(chords), sequenceChord.name, notes);
        updateSongSection(action.songId, action.sectionId, data);
        setSelectedSongId(action.songId);
        setActiveView('songs');
        return done();
      }
      if (action.type === 'pin_chord') {
        const parsed = parseChord(action.chord);
        if (!parsed) return fail(`Chord ${action.chord} was not recognized`);
        if (!pinnedChords.includes(parsed.name)) togglePinnedChord(parsed.name);
        return done();
      }
      return undefined;
    };

    const applyTransposeSongOrSetSectionRepeats = () => {
      if (action.type === 'transpose_song') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        updateSong(action.songId, { transposeOffset: (song.transposeOffset ?? 0) + action.semitones });
        return done();
      }
      if (action.type === 'set_section_repeats') {
        if (!song?.sections.some((item) => item.id === action.sectionId)) return fail(`Section ${action.sectionId} was not found`);
        updateSongSection(action.songId, action.sectionId, { repeats: action.repeats });
        return done();
      }
      return undefined;
    };

    const applySetRepeatRegionOrSetChordMode = () => {
      if (action.type === 'set_repeat_region') {
        if (!song?.score) return fail(`Song ${action.songId} has no canonical score`);
        const result = applyScoreCommand(song.score, { type: 'set_repeat_region', repeat: { id: action.repeatId, startMeasureId: action.startMeasureId, endMeasureId: action.endMeasureId, times: action.times } });
        if (!result.ok) return fail('The requested repeat region was invalid', { errorCount: result.errors.length, firstError: result.errors[0]?.path ?? null });
        setSongs((current) => current.map((candidate) => candidate.id === action.songId ? { ...candidate, score: result.value, sections: projectScoreToSongSections(result.value) } : candidate));
        setSelectedSongId(action.songId);
        setActiveView('songs');
        return done();
      }
      if (action.type === 'set_chord_mode') {
        const song = songs.find((item) => item.id === action.songId);
        const section = song?.sections.find((item) => item.id === action.sectionId);
        if (!section || action.chordIndex < 0 || action.chordIndex >= parseProgression(section.progression).length) return fail(`Chord ${action.chordIndex + 1} was not found`);
        {
          const chordModes = [...(section.chordModes ?? [])];
          chordModes[action.chordIndex] = action.mode;
          updateSongSection(action.songId, action.sectionId, { chordModes });
        }
        return done();
      }
      return undefined;
    };

    const applyRenameSectionOrRenameSongGroup = () => {
      if (action.type === 'rename_section') {
        if (!song?.sections.some((item) => item.id === action.sectionId)) return fail(`Section ${action.sectionId} was not found`);
        updateSongSection(action.songId, action.sectionId, { name: action.name });
        return done();
      }
      if (action.type === 'rename_song_group') {
        if (!songGroups.some((group) => group.id === action.groupId)) return fail(`Song group ${action.groupId} was not found`);
        setSongGroups((current) => current.map((group) => group.id === action.groupId ? { ...group, name: action.name } : group));
        return done();
      }
      return undefined;
    };

    const applyReorderChordsOrGroupChords = () => {
      if (action.type === 'reorder_chords') {
        const song = songs.find((item) => item.id === action.songId);
        const section = song?.sections.find((item) => item.id === action.sectionId);
        if (!section || action.sourceIndex < 0 || action.targetIndex < 0 || action.sourceIndex >= parseProgression(section.progression).length || action.targetIndex >= parseProgression(section.progression).length) return fail('The requested chord positions were invalid');
        {
          const chords = parseProgression(section.progression, section.chordVoicings, section.midiSequences, 0, section.chordModes);
          const result = reorderChordItems(section.chordGroups ?? emptyChordHandGroups(), chords.length, action.sourceIndex, action.targetIndex, action.position ?? 'before');
          const reordered = result.order.map((index) => chords[index]!);
          updateSongSection(action.songId, action.sectionId, { progression: serializeProgression(reordered), chordVoicings: reordered.map((chord) => chord.midiNotes ?? []), midiSequences: reordered.map((chord) => chord.midiSequence ?? []), chordModes: reordered.map((chord) => chord.mode), chordGroups: result.groups });
        }
        return done();
      }
      if (action.type === 'group_chords') {
        const song = songs.find((item) => item.id === action.songId);
        const section = song?.sections.find((item) => item.id === action.sectionId);
        if (!section || action.firstIndex === action.secondIndex) return fail('The requested chord group was invalid');
        updateSongSection(action.songId, action.sectionId, { chordGroups: groupChordPair(section.chordGroups ?? emptyChordHandGroups(), action.firstIndex, action.secondIndex) });
        return done();
      }
      return undefined;
    };

    const applySelectChordOrPlayChord = () => {
      if (action.type === 'select_chord') {
        if (!parseChord(action.chord)) return fail(`Chord ${action.chord} was not recognized`);
        handleChordNameChange(action.chord);
        return done();
      }
      if (action.type === 'play_chord') {
        const chord = parseChord(action.chord);
        if (!chord) return fail(`Chord ${action.chord} was not recognized`);
        void playChord(chord.midiNotes);
        return done();
      }
      return undefined;
    };

    const applySetPreferenceOrSetSongBpm = () => {
      if (action.type === 'set_preference') {
        if (action.name === 'sidebarCollapsed') {
          try { window.localStorage.setItem(sidebarCollapsedKey, String(action.value)); } catch { /* storage is optional */ }
          window.dispatchEvent(new Event('breezypiano-sidebar-change'));
        } else if (action.name === 'aiVoiceEnabled') {
          setAiVoiceEnabled(action.value);
          saveAiVoiceSetting(action.value);
        } else if (action.name === 'aiTranscriptionEnabled') {
          setAiTranscriptionEnabled(action.value);
          saveAiTranscriptionSetting(action.value);
        } else saveSettings({ [action.name]: action.value });
        return done();
      }
      if (action.type === 'set_song_bpm') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        updateSong(action.songId, { bpm: normalizeSongBpm(action.bpm) });
        return done();
      }
      return undefined;
    };

    const applySetSongPlayingOrSetSongWaitForNotes = () => {
      if (action.type === 'set_song_playing') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        if (action.playing) {
          setActiveView('songs');
          setSelectedSongId(song.id);
          setSidebarOpen(false);
        }
        setSongGuidePlayback(song, action.playing);
        return done();
      }
      if (action.type === 'set_song_wait_for_notes') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        setSongWaitForNotesMode(song, action.waitForNotes);
        return done();
      }
      return undefined;
    };

    const applySetSongMetronomeOrSetMidiDevice = () => {
      if (action.type === 'set_song_metronome') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        setSongMetronome(song.id, action.enabled);
        return done();
      }
      if (action.type === 'set_midi_device') {
        const devices = action.kind === 'input' ? midiInputs : midiOutputs;
        if (action.deviceId && !devices.some((device) => device.id === action.deviceId)) return fail(`MIDI ${action.kind} ${action.deviceId} was not found`);
        if (action.kind === 'input') selectMidiInput(action.deviceId);
        else selectMidiOutput(action.deviceId);
        return done();
      }
      return undefined;
    };

    const applyRefreshMidiOrSetSongVisualMode = () => {
      if (action.type === 'refresh_midi') {
        setMidiRefreshToken((current) => current + 1);
        return done();
      }
      if (action.type === 'set_song_visual_mode') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        setSongVisualModes((current) => ({ ...current, [action.songId]: action.mode }));
        return done();
      }
      return undefined;
    };

    const applySetSongChordOverviewOrZoomGlobalPiano = () => {
      if (action.type === 'set_song_chord_overview') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        if (action.expanded) {
          setActiveView('songs');
          setSelectedSongId(song.id);
          setSidebarOpen(false);
          setSongVisualModes((current) => ({ ...current, [song.id]: 'chords' }));
        }
        setSongChordOverviewExpandedState(song.id, action.expanded);
        return done();
      }
      if (action.type === 'zoom_global_piano') {
        changeGlobalPianoZoom(action.operation);
        logAppEvent('global_piano.zoom_changed', { source: 'voice', operation: action.operation });
        return done();
      }
      return undefined;
    };

    const applyZoomSongChordOverviewOrSetSongChordPaneSplit = () => {
      if (action.type === 'zoom_song_chord_overview') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        setActiveView('songs');
        setSelectedSongId(song.id);
        setSidebarOpen(false);
        setSongVisualModes((current) => ({ ...current, [song.id]: 'chords' }));
        setSongChordOverviewExpandedState(song.id, true);
        const current = readChordOverviewZoom(globalPianoZoom);
        setChordOverviewZoom(action.operation === 'reset' ? globalPianoZoom : current * (action.operation === 'in' ? 1.2 : 1 / 1.2), Math.min(0.5, globalPianoZoom, current));
        logAppEvent('song.chord_overview.zoom_changed', { songId: song.id, source: 'voice' });
        return done();
      }
      if (action.type === 'set_song_chord_pane_split') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        setActiveView('songs');
        setSelectedSongId(song.id);
        setSidebarOpen(false);
        setSongVisualModes((current) => ({ ...current, [song.id]: 'chords' }));
        setSongChordOverviewExpandedState(song.id, true);
        commitSongOverviewShare(song.id, action.overviewPercent / 100, 'voice');
        return done();
      }
      return undefined;
    };

    const applySetSongKeyEditor = () => {
      if (action.type === 'set_song_key_editor') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        if (action.operation === 'fill' && typeof action.songKey !== 'string') return fail('Filling the song key editor requires a key');
        if (action.operation === 'save' && action.songKey != null && !parseSongKey(action.songKey)) return fail('Song key must be a valid major or minor key');
        setActiveView('songs');
        setSelectedSongId(song.id);
        setSidebarOpen(false);
        setSongVisualModes((current) => ({ ...current, [song.id]: 'chords' }));
        setSongChordOverviewExpandedState(song.id, true);
        songKeyEditorCommandIdRef.current += 1;
        setSongKeyEditorCommand({ songId: song.id, id: songKeyEditorCommandIdRef.current, operation: action.operation, songKey: action.songKey });
        return done();
      }
      return undefined;
    };

    const applySetSongPlayback = () => {
      if (action.type === 'set_song_playback') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        if (action.playing) {
          if (!songViewFeatures.fallingNotes) return fail('Falling notes playback is disabled');
          setActiveView('songs');
          setSelectedSongId(song.id);
          setSidebarOpen(false);
          fallingPlaybackActiveRef.current[song.id] = true;
          setSongVisualModes((current) => ({ ...current, [action.songId]: 'falling-notes' }));
          if (songGuidePlaying[action.songId]) {
            const bpm = normalizeSongBpm(song.bpm);
            const cursor = songFallingCursorAt(0, bpm);
            fallingPlaybackElapsedRef.current[song.id] = 0;
            fallingPlaybackBpmRef.current[song.id] = bpm;
            fallingPlaybackCursorRef.current[song.id] = cursor;
            setSongPlaybackCursorMs((current) => ({ ...current, [song.id]: cursor }));
          } else toggleSongGuidePlayback(song, true);
        } else if (songGuidePlaying[action.songId]) toggleSongGuidePlayback(song);
        return done();
      }
      return undefined;
    };

    const applyReorderSongInGroupOrRemoveSongFromGroup = () => {
      if (action.type === 'reorder_song_in_group') {
        if (!songs.some((item) => item.id === action.songId) || !songs.some((item) => item.id === action.targetSongId)) return fail('The requested song was not found');
        groupSongs(action.songId, action.targetSongId, action.position === 'after');
        return done();
      }
      if (action.type === 'remove_song_from_group') {
        if (!songs.some((song) => song.id === action.songId)) return fail('The requested song was not found');
        moveSongToGroup(action.songId, null);
        return done();
      }
      return undefined;
    };

    const applyMoveSongToGroupOrGroupSongs = () => {
      if (action.type === 'move_song_to_group') {
        if (!song || !songGroups.some((group) => group.id === action.groupId)) return fail('The requested song or group was not found');
        moveSongToGroup(action.songId, action.groupId);
        return done();
      }
      if (action.type === 'group_songs') {
        if (!songs.some((item) => item.id === action.firstSongId) || !songs.some((item) => item.id === action.secondSongId)) return fail('One of the requested songs was not found');
        groupSongs(action.firstSongId, action.secondSongId);
        return done();
      }
      return undefined;
    };

    const applyDeleteSongOrDeleteSection = () => {
      if (action.type === 'delete_song') {
        if (!song) return fail(`Song ${action.songId} was not found`);
        deleteSong(action.songId);
        return done();
      }
      if (action.type === 'delete_section') {
        if (!song?.sections.some((item) => item.id === action.sectionId)) return fail(`Section ${action.sectionId} was not found`);
        removeSongSection(action.songId, action.sectionId);
        return done();
      }
      return undefined;
    };

    const applyDeleteChordOrDeleteSongGroup = () => {
      if (action.type === 'delete_chord') {
        const section = song?.sections.find((item) => item.id === action.sectionId);
        if (!section || action.chordIndex < 0 || action.chordIndex >= parseProgression(section.progression).length) return fail('The requested chord was not found');
        removeChordFromSection(action.songId, section, action.chordIndex);
        return done();
      }
      if (action.type === 'delete_song_group') {
        if (!songGroups.some((group) => group.id === action.groupId)) return fail(`Song group ${action.groupId} was not found`);
        setSongGroups((current) => current.filter((group) => group.id !== action.groupId));
        return done();
      }
      return undefined;
    };

    const applyDeleteGuidedResult = () => {
      if (action.type === 'delete_guided_result') {
        if (!guidedResults.some((result) => result.id === action.resultId)) return fail(`Practice result ${action.resultId} was not found`);
        setGuidedResults((current) => current.filter((result) => result.id !== action.resultId));
        return done();
      }
      return undefined;
    };
    return applyNavigate() ??
      applyCreateSong() ??
      applySetSongSpotifyOrRenameSong() ??
      applyAddSectionOrSetSectionLyrics() ??
      applySetChordGroupsOrCloneSection() ??
      applyEditSongChordOrAddChord() ??
      applyAddSequenceOrPinChord() ??
      applyTransposeSongOrSetSectionRepeats() ??
      applySetRepeatRegionOrSetChordMode() ??
      applyRenameSectionOrRenameSongGroup() ??
      applyReorderChordsOrGroupChords() ??
      applySelectChordOrPlayChord() ??
      applySetPreferenceOrSetSongBpm() ??
      applySetSongPlayingOrSetSongWaitForNotes() ??
      applySetSongMetronomeOrSetMidiDevice() ??
      applyRefreshMidiOrSetSongVisualMode() ??
      applySetSongChordOverviewOrZoomGlobalPiano() ??
      applyZoomSongChordOverviewOrSetSongChordPaneSplit() ??
      applySetSongKeyEditor() ??
      applySetSongPlayback() ??
      applyReorderSongInGroupOrRemoveSongFromGroup() ??
      applyMoveSongToGroupOrGroupSongs() ??
      applyDeleteSongOrDeleteSection() ??
      applyDeleteChordOrDeleteSongGroup() ??
      applyDeleteGuidedResult() ?? fail('Unsupported AI action');
  };

  const moveSongToGroup = (songId: string, groupId: string | null) => {
    setSongGroups((current) => current.map((group) => ({
      ...group,
      songIds: group.id === groupId
        ? [...group.songIds.filter((id) => id !== songId), songId]
        : group.songIds.filter((id) => id !== songId),
    })));
    setDraggedSongId(null);
  };

  const groupSongs = (sourceSongId: string, targetSongId: string, after?: boolean) => {
    if (sourceSongId === targetSongId) return;
    const targetGroup = songGroups.find((group) => group.songIds.includes(targetSongId));
    if (targetGroup && after !== undefined) {
      setSongGroups((current) => current.map((group) => {
        const songIds = group.songIds.filter((id) => id !== sourceSongId);
        if (group.id !== targetGroup.id) return { ...group, songIds };
        songIds.splice(songIds.indexOf(targetSongId) + (after ? 1 : 0), 0, sourceSongId);
        return { ...group, songIds };
      }));
      setDraggedSongId(null);
      return;
    }
    if (!targetGroup && after !== undefined) {
      setSongGroups((current) => current.map((group) => ({ ...group, songIds: group.songIds.filter((id) => id !== sourceSongId) })));
      setSongs((current) => {
        const source = current.find((song) => song.id === sourceSongId);
        if (!source) return current;
        const reordered = current.filter((song) => song.id !== sourceSongId);
        reordered.splice(reordered.findIndex((song) => song.id === targetSongId) + (after ? 1 : 0), 0, source);
        return reordered;
      });
      setDraggedSongId(null);
      return;
    }
    if (targetGroup) {
      moveSongToGroup(sourceSongId, targetGroup.id);
      return;
    }
    const groupId = `group-${crypto.randomUUID()}`;
    setSongGroups((current) => [
      ...current.map((group) => ({ ...group, songIds: group.songIds.filter((id) => id !== sourceSongId) })),
      { id: groupId, name: 'New group', songIds: [targetSongId, sourceSongId] },
    ]);
    setDraggedSongId(null);
  };

  const startGroupRename = (group: SongGroup) => {
    setEditingGroupId(group.id);
    setGroupDraftName(group.name);
    setMobileGroupMenuId(null);
  };

  const commitGroupRename = (groupId: string) => {
    const name = groupDraftName.trim();
    if (name) setSongGroups((current) => current.map((group) => group.id === groupId ? { ...group, name } : group));
    setEditingGroupId(null);
  };

  const deleteSongGroup = (groupId: string) => {
    setSongGroups((current) => current.filter((group) => group.id !== groupId));
    if (editingGroupId === groupId) setEditingGroupId(null);
    setMobileGroupMenuId(null);
  };

  const stopGroupLongPress = () => {
    if (groupLongPressTimerRef.current !== null) window.clearTimeout(groupLongPressTimerRef.current);
    groupLongPressTimerRef.current = null;
  };

  const aiCapabilityState: AiCapabilityState = {
    activeView,
    selectedSongId,
    selectedChord: selectedChord?.name ?? null,
    songs,
    songGroups,
    pinnedChords,
    guidedResults,
    guidedPractice: { targetChord: selectedSongUpcomingChord?.name ?? null, progress: selectedSongGuideIndex, total: selectedSongGuideChords.length },
    timingAnalysis: selectedTimingAnalysis,
      settings: {
      showNoteNames,
      playMidiSounds,
      playSpeakerThroughMidi,
      lenientMidiMatching,
      verboseGuideLogging,
      aiVoiceEnabled,
      aiTranscriptionEnabled,
      sidebarCollapsed,
      selectedMidiInputId,
        selectedMidiOutputId,
      },
      midiInputs,
      midiOutputs,
      midiStatus,
      midiConnectedName,
    };
  const aiContextPulse = buildAiContextPulse(aiCapabilityState);

  const navItems = [
    { id: 'chord-explorer' as const, label: 'Chord explorer', icon: Music2 },
    { id: 'pinned' as const, label: 'Pinned chords', icon: Pin },
    { id: 'songs' as const, label: 'Songs', icon: Library },
  ];

  const calculateDisplayedView = () => (activeView === 'settings' ? settingsReturnView : activeView);
  const displayedView = calculateDisplayedView();
  const renderSongMenuItem = (song: Song) => <div key={song.id} className={`group/song relative flex w-full items-center rounded-lg py-px ${songDropPreview?.songId === song.id ? songDropPreview.group ? 'bg-primary/15' : songDropPreview.after ? 'after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-primary' : 'after:absolute after:inset-x-0 after:-top-px after:h-0.5 after:bg-primary' : ''} ${displayedView === 'songs' && selectedSongId === song.id ? 'bg-white/10' : 'hover:bg-white/5'}`} draggable onPointerDown={(event) => event.stopPropagation()} onDragStart={() => setDraggedSongId(song.id)} onDragEnd={() => { setDraggedSongId(null); setSongDropPreview(null); }} onDragOver={(event) => { event.preventDefault(); const group = songGroups.find((item) => item.songIds.includes(song.id)); if (draggedSongId && draggedSongId !== song.id) { const bounds = event.currentTarget.getBoundingClientRect(); const offset = (event.clientY - bounds.top) / bounds.height; setSongDropPreview({ songId: song.id, after: offset >= 0.5, group: !group && offset > 0.25 && offset < 0.75 }); } else setSongDropPreview(null); }} onDragLeave={() => setSongDropPreview(null)} onDrop={(event) => { event.stopPropagation(); const bounds = event.currentTarget.getBoundingClientRect(); const offset = (event.clientY - bounds.top) / bounds.height; const targetGroup = songGroups.some((group) => group.songIds.includes(song.id)); if (draggedSongId) groupSongs(draggedSongId, song.id, !targetGroup && offset > 0.25 && offset < 0.75 ? undefined : offset >= 0.5); setSongDropPreview(null); }}>
    <button type="button" aria-current={displayedView === 'songs' && selectedSongId === song.id ? 'page' : undefined} onClick={() => { setActiveView('songs'); setSelectedSongId(song.id); setSidebarOpen(false); }} className={`min-w-0 flex-1 truncate rounded-lg px-2 py-1.5 text-left text-xs ${displayedView === 'songs' && selectedSongId === song.id ? 'text-foreground' : 'text-muted-foreground hover:text-foreground'}`}><span className="block truncate">{song.title}</span>{song.artist ? <span className="block truncate text-[0.7rem] text-muted-foreground/70">By {song.artist}</span> : null}</button>
    <button type="button" aria-label={`Delete ${song.title}`} onClick={() => requestSongDeletion(song.id)} className="mr-1 rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-red-300 focus-visible:opacity-100 group-hover/song:opacity-100"><Trash2 className="size-3.5" /></button>
  </div>;

  const renderSongGroup = (group: SongGroup) => {
    const groupedSongs = group.songIds.map((songId) => songs.find((song) => song.id === songId)).filter((song): song is Song => Boolean(song));
    return <div key={group.id} className="group/group rounded-md" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.stopPropagation(); if (draggedSongId) moveSongToGroup(draggedSongId, group.id); }} onPointerDown={(event) => { if (event.pointerType === 'touch') { stopGroupLongPress(); groupLongPressTimerRef.current = window.setTimeout(() => setMobileGroupMenuId(group.id), 550); } }} onPointerUp={stopGroupLongPress} onPointerCancel={stopGroupLongPress} onPointerLeave={stopGroupLongPress}>
      <div className="relative flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-foreground hover:bg-white/5">
        {editingGroupId === group.id ? <input ref={(input) => { if (input && document.activeElement !== input) input.focus(); }} aria-label={`Rename ${group.name}`} value={groupDraftName} onChange={(event) => setGroupDraftName(event.target.value)} onFocus={(event) => event.currentTarget.select()} onBlur={() => commitGroupRename(group.id)} onKeyDown={(event) => { if (event.key === 'Enter') commitGroupRename(group.id); if (event.key === 'Escape') setEditingGroupId(null); }} className="min-w-0 flex-1 bg-transparent p-0 text-inherit outline-none" /> : <span className="min-w-0 flex-1 truncate">{group.name}</span>}
        <div className="ml-auto hidden items-center gap-0.5 lg:flex lg:opacity-0 lg:transition-opacity lg:group-hover/group:opacity-100">
          <button type="button" aria-label={`Rename ${group.name}`} onClick={() => startGroupRename(group)} className="rounded p-1 text-muted-foreground hover:text-foreground"><Pencil className="size-3" /></button>
          <button type="button" aria-label={`Delete ${group.name}`} onClick={() => deleteSongGroup(group.id)} className="rounded p-1 text-muted-foreground hover:text-red-300"><Trash2 className="size-3" /></button>
        </div>
        {mobileGroupMenuId === group.id ? <div className="absolute right-1 top-full z-40 mt-1 w-32 rounded-lg border border-white/10 bg-zinc-950 p-1 shadow-xl lg:hidden"><button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-white/10" onClick={() => startGroupRename(group)}><Pencil className="size-3" /> Rename</button><button type="button" className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs text-red-300 hover:bg-white/10" onClick={() => deleteSongGroup(group.id)}><Trash2 className="size-3" /> Delete</button></div> : null}
      </div>
      <div className="ml-2">{groupedSongs.map(renderSongMenuItem)}</div>
    </div>;
  };

  const groupedSongIds = new Set(songGroups.flatMap((group) => group.songIds));
  const ungroupedSongs = songs.filter((song) => !groupedSongIds.has(song.id));

  const startSidebarResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    sidebarResizeRef.current = { startX: event.clientX, startWidth: sidebarWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveSidebarResize = (event: React.PointerEvent<HTMLButtonElement>) => {
    const start = sidebarResizeRef.current;
    if (!start) return;
    const next = constrainSidebarWidth(start.startWidth + event.clientX - start.startX, window.innerWidth);
    saveSidebarWidthPreference(next);
  };
  const endSidebarResize = () => { sidebarResizeRef.current = null; };
  const renderSidebar = () => ((
    <aside data-testid="sidebar" data-collapsed={sidebarCollapsed} style={{ '--sidebar-width': `${sidebarWidth}px` } as CSSProperties} className={`fixed inset-y-0 left-0 z-30 flex min-h-0 w-64 flex-none flex-col border-r border-white/8 bg-zinc-950/95 p-4 pb-[calc(var(--global-piano-dock-height)_+_0.5rem)] backdrop-blur-xl transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} ${sidebarCollapsed ? 'lg:w-20 lg:px-2' : 'lg:w-[var(--sidebar-width)]'}`}>
      <div className={`flex items-center pb-7 ${sidebarCollapsed ? 'justify-between gap-1 px-2 lg:px-0' : 'justify-between px-2'}`}>
        <div className="flex items-center gap-3">
          <SidebarBrand collapsed={sidebarCollapsed} />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button data-testid="sidebar-toggle" type="button" variant="ghost" size="icon-sm" className="hidden !text-muted-foreground hover:bg-white/5 hover:!text-foreground lg:inline-flex" onClick={toggleSidebarCollapsed} aria-expanded={!sidebarCollapsed} aria-label={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'} title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}><PanelLeft data-testid="sidebar-toggle-icon" /></Button>
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X /></Button>
        </div>
      </div>
      <>
      <nav className="flex min-h-0 flex-1 flex-col space-y-1 overflow-y-auto">
        {navItems.map(({ id, label, icon: Icon }) => {
const renderSongList = () => (id === 'songs' && (songs.length > 0 || songGroups.length > 0) ? <div data-sidebar-expanded className={`ml-7 mt-1 space-y-1 ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{songGroups.map(renderSongGroup)}{ungroupedSongs.length ? <div>{ungroupedSongs.map(renderSongMenuItem)}</div> : null}</div> : null);
const renderSongsNav = () => (<div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (draggedSongId) moveSongToGroup(draggedSongId, null); }} className={`flex min-w-0 flex-1 items-center px-3 py-2.5 text-sm ${sidebarCollapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'}`}>
                <Icon className="size-4 shrink-0" /> <span data-sidebar-label className={sidebarCollapsed ? 'lg:sr-only' : ''}>{label}</span>
              </div>);
const renderOtherNav = () => (<button type="button" aria-label={sidebarCollapsed ? label : undefined} title={sidebarCollapsed ? label : undefined} onClick={() => { setActiveView(id); setSidebarOpen(false); }} className={`flex min-w-0 flex-1 items-center px-3 py-2.5 text-sm ${sidebarCollapsed ? 'gap-3 lg:justify-center lg:gap-0' : 'gap-3'}`}>
                <Icon className="size-4 shrink-0" /> <span data-sidebar-label className={sidebarCollapsed ? 'lg:sr-only' : ''}>{label}</span>
                {id === 'pinned' && pinnedChords.length ? <span className={`ml-auto text-xs text-muted-foreground ${sidebarCollapsed ? 'lg:hidden' : ''}`}>{pinnedChords.length}</span> : null}
              </button>);
const renderNavTarget = () => id === 'songs' ? renderSongsNav() : renderOtherNav();
return (
          <div key={id}>
            <div className={`group flex w-full items-center rounded-lg transition-colors ${id !== 'songs' && displayedView === id ? 'bg-white/10 text-foreground' : id === 'songs' ? 'text-muted-foreground' : 'text-muted-foreground hover:bg-white/5 hover:text-foreground'}`}>
              {renderNavTarget()}
                {id === 'songs' ? <button type="button" aria-label="Create song" className={`mr-2 rounded p-1 opacity-0 transition-opacity hover:bg-white/10 focus-visible:opacity-100 group-hover:opacity-100 ${sidebarCollapsed ? 'lg:hidden' : ''}`} onClick={() => { setActiveView('songs-create'); setSelectedSongId(null); setSidebarOpen(false); }}><Plus className="size-3.5" /></button> : null}
            </div>
            {renderSongList()}
          </div>
        );
})}
        <div aria-label="Ungroup songs" className="min-h-1 flex-1" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); if (draggedSongId) moveSongToGroup(draggedSongId, null); }} />
      </nav>
      </>
      <SidebarAccountMenu {...sidebarAccount} collapsed={sidebarCollapsed} onAccountClick={openSettings} onLogin={() => setAuthDialogOpen(true)} onLogout={handleAccountSignOut} />
      {!sidebarCollapsed ? <button type="button" data-testid="sidebar-resize-handle" aria-label="Resize menu" className="absolute inset-y-0 right-0 z-40 hidden w-1 cursor-col-resize touch-none hover:bg-amber-300/50 lg:block" onPointerDown={startSidebarResize} onPointerMove={moveSidebarResize} onPointerUp={endSidebarResize} onPointerCancel={endSidebarResize} /> : null}
    </aside>
  ));
  const sidebar = renderSidebar();

  const renderSongSection = (song: Song, section: SongSection, sectionIndex: number, virtual = false) => {
    const calculateDraggedGroupHand = () => (draggedGroup?.songId === song.id && draggedGroup.sectionId === section.id ? draggedGroup.hand : null);
      const draggedGroupHand = calculateDraggedGroupHand();
    const transposeOffset = song.transposeOffset ?? 0;
    const calculateProjectedProgression = () => (section.noteEvents?.length && !section.progression.trim()
      ? projectNoteEventsToChordLabels(buildSongNoteTimeline({ ...song, sections: [section] })).join(' ')
      : '');
      const projectedProgression = calculateProjectedProgression();
    const chords = parseProgression(section.progression || projectedProgression, section.chordVoicings, section.midiSequences, transposeOffset, section.chordModes);
    const rowStarts = [0, ...(section.chordRowBreaks ?? []).filter((index) => index > 0 && index < chords.length)].filter((index, indexPosition, values) => values.indexOf(index) === indexPosition).sort((a, b) => a - b);
    const pendingRowStart = pendingChordRowBreakBySection[section.id];
    const calculateRowCount = () => (Math.max(1, rowStarts.length + (pendingRowStart !== null && pendingRowStart !== undefined ? 1 : 0)));
      const rowCount = calculateRowCount();
    const calculateLyricLines = () => (section.lyricsByRow
      ? Array.from({ length: rowCount }, (_, index) => section.lyricsByRow?.[index] ?? '')
      : rowCount === 1 ? [section.lyrics ?? ''] : (section.lyrics ?? '').split('\n'));
      const lyricLines = calculateLyricLines();
    const chordGroups = section.chordGroups ?? emptyChordHandGroups();
    const collapsed = collapsedSections[section.id];
    const rawMode: string = resolveSongViewMode(songVisualModes[song.id], songViewFeatures);
    const mode = rawMode === 'falling-notes' ? 'notes' : rawMode;
    const renderChordInput = (rowStartIndex: number, rowIndex: number, openOnFocus = false) => {
      const inputValue = newChordBySection[`${section.id}:${rowStartIndex}`] ?? '';
      const inputCompletion = getChordCompletion(inputValue);
      const captureActive = activeChordInput?.songId === song.id && activeChordInput.sectionId === section.id && activeChordInput.rowStartIndex === rowStartIndex && midiHeldNotes.length > 0;
      return <div data-chord-input className={`relative w-24 shrink-0 ${chords.length ? 'opacity-0 group-hover/chord-row:opacity-100 focus-within:opacity-100' : 'opacity-100'}`}>
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 flex items-center px-2 font-mono text-sm text-muted-foreground/45">{inputValue}{inputCompletion?.slice(inputValue.trim().length)}</span>
        <Input data-chord-row-start={rowStartIndex} data-capture-active={captureActive ? 'true' : undefined} aria-label={`Add chord to ${section.name || 'section'} line ${rowIndex + 1}`} placeholder="Add chord" value={inputValue} onChange={(event) => setNewChordBySection((current) => ({ ...current, [`${section.id}:${rowStartIndex}`]: event.target.value }))} onFocus={() => { focusChordInput(song.id, section.id, rowStartIndex); if (openOnFocus) openNextChordRow(song.id, section, rowStartIndex); }} onBlur={() => blurChordInput(song.id, section, rowStartIndex)} onKeyDown={(event) => handleSongChordInputKeyDown(event, song.id, section, rowStartIndex)} className={`relative z-10 h-8 w-full border-dashed bg-transparent px-2 text-sm ${inputCompletion ? 'text-transparent caret-foreground' : ''} ${captureActive ? 'border-primary bg-primary/10 ring-2 ring-primary/50' : ''}`} />
      </div>;
    };
    const repeatEditor = <span className="relative block min-w-[3.5rem]">
        <select aria-label={`Repeat section ${section.name || 'section'}`} value={section.repeats ?? chords.at(-1)?.repeats ?? 1} onChange={(event) => updateSongSection(song.id, section.id, { repeats: Number(event.target.value) })} className="h-9 w-full appearance-none rounded-lg border border-white/10 bg-black/20 pl-2 pr-5 text-center text-sm font-semibold tracking-wide text-muted-foreground transition-colors hover:border-white/20 hover:bg-white/5 hover:text-foreground focus-visible:border-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/20"><option value="1">×1</option><option value="2">×2</option><option value="3">×3</option><option value="4">×4</option><option value="5">×5</option><option value="6">×6</option><option value="7">×7</option><option value="8">×8</option></select>
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      </span>;
    const renderLyricsEditor = (lineIndex: number) => {
      const lineText = lyricLines[lineIndex] ?? '';
      return <div
        key={`lyrics-${lineIndex}`}
        data-testid="lyrics-editor"
        data-lyric-song-id={song.id}
        data-lyric-section-id={section.id}
        data-lyric-line-index={lineIndex}
        aria-label={`${section.name || 'Section'} lyrics line ${lineIndex + 1}`}
        contentEditable
        suppressContentEditableWarning
        onPointerDown={(event) => {
          const region = event.currentTarget.closest<HTMLElement>('[data-testid="main-scroll-region"]');
          if (region) lyricsFocusScrollRef.current = { region, top: region.scrollTop };
        }}
        onFocus={(event) => {
          const region = event.currentTarget.closest<HTMLElement>('[data-testid="main-scroll-region"]');
          if (!region) return;
          const saved = lyricsFocusScrollRef.current?.region === region
            ? lyricsFocusScrollRef.current
            : { region, top: region.scrollTop };
          window.requestAnimationFrame(() => {
            region.scrollTop = saved.top;
            if (lyricsFocusScrollRef.current === saved) lyricsFocusScrollRef.current = null;
          });
        }}
        onBlur={(event) => {
          const nextLine = lyricEditorText(event.currentTarget);
          updateSongSection(song.id, section.id, (currentSection) => {
            const nextLyrics = [...(currentSection.lyricsByRow ?? (rowCount === 1 ? [currentSection.lyrics ?? ''] : (currentSection.lyrics ?? '').split('\n')))];
            nextLyrics[lineIndex] = nextLine;
            return { lyrics: nextLyrics.join('\n'), lyricsByRow: nextLyrics };
          });
        }}
        className="min-h-8 whitespace-pre-wrap rounded-lg bg-transparent p-1 font-mono text-base leading-8 outline-none empty:before:pointer-events-none empty:before:text-muted-foreground/50 empty:before:content-[attr(data-placeholder)] empty:before:transition-opacity empty:before:duration-150 empty:before:opacity-0 hover:empty:before:opacity-100 focus-visible:ring-2 focus-visible:ring-primary/20"
        data-placeholder="Lyrics"
      >{lineText}</div>;
    };
    const chordRowIndex = (index: number) => rowStarts.findLastIndex((rowStart) => rowStart <= index);
    const previewFor = (index: number, hand: ChordHand | null = null) => {
      const preview = chordDropPreview(chordGroups, chords.length, draggedChord?.index ?? null, draggedGroupHand, index, hand);
      return draggedChord && chordRowIndex(draggedChord.index) !== chordRowIndex(index) && (preview === 'group' || preview === 'move') ? 'reorder' : preview;
    };
    const clearGroupPreviewTimer = () => {
      if (groupPreviewTimerRef.current) {
        clearTimeout(groupPreviewTimerRef.current.timer);
        groupPreviewTimerRef.current = null;
      }
    };
    const clearDragPreview = () => {
      clearGroupPreviewTimer();
      setDraggedChord(null);
      setDraggedGroup(null);
      setDragPreview(null);
      lastChordDragPointRef.current = null;
      setDragPlaceholderSize(null);
      dragLayoutRef.current.clear();
      dragShardLayoutRef.current.clear();
      dragMotionAnimationsRef.current.forEach((animation) => animation.cancel());
      dragMotionAnimationsRef.current.clear();
      dragImageRef.current?.remove();
      dragImageRef.current = null;
    };
    const startChordDrag = (event: React.DragEvent<HTMLElement>, label: string) => {
      event.stopPropagation();
      lastChordDragPointRef.current = null;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', label);
      const lane = event.currentTarget.closest<HTMLElement>('[data-chord-lane]');
      dragShardLayoutRef.current = new Map(
        [...(lane?.querySelectorAll<HTMLElement>('[data-lane-item]:not([data-testid$="-hand-group"])') ?? [])]
          .map((item) => [Number(item.dataset.chordIndex), item.getBoundingClientRect()] as const),
      );
      dragLayoutRef.current = new Map(
        [...(lane?.querySelectorAll<HTMLElement>('[data-lane-item]:not([data-lane-item] [data-lane-item]):not([data-drag-hidden])') ?? [])]
          .map((item) => [Number(item.dataset.chordIndex), item.getBoundingClientRect()] as const)
          .filter(([index]) => Number.isInteger(index))
          .map(([index, bounds]) => [index, { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom }] as const),
      );
      const sectionId = lane?.closest<HTMLElement>('[data-section-id]')?.dataset.sectionId;
      if (sectionId) {
        dragMotionRectsRef.current = new Map(
          [...dragLayoutRef.current.entries()].map(([index, bounds]) => [`${sectionId}:${index}`, { left: bounds.left, right: bounds.right, top: bounds.top }]),
        );
      }
      const sourceBounds = event.currentTarget.closest('[data-testid$="-hand-group"]')
        ? event.currentTarget.getBoundingClientRect()
        : dragLayoutRef.current.get(Number(event.currentTarget.dataset.chordIndex));
      if (sourceBounds) {
        const sourceStyles = getComputedStyle(event.currentTarget);
        setDragPlaceholderSize({
          width: Math.max(1, sourceBounds.right - sourceBounds.left),
          height: Math.max(1, sourceBounds.bottom - sourceBounds.top),
          marginLeft: Number.parseFloat(sourceStyles.marginLeft) || 0,
          marginRight: Number.parseFloat(sourceStyles.marginRight) || 0,
          marginTop: Number.parseFloat(sourceStyles.marginTop) || 0,
          marginBottom: Number.parseFloat(sourceStyles.marginBottom) || 0,
        });
      }
      const source = event.currentTarget;
      const bounds = source.getBoundingClientRect();
      const dragImage = source.cloneNode(true) as HTMLElement;
      const originals = [source, ...source.querySelectorAll<HTMLElement>('*')];
      const copies = [dragImage, ...dragImage.querySelectorAll<HTMLElement>('*')];
      originals.forEach((element, index) => {
        const copy = copies[index]!;
        // Keep inherited theme and layout styles when the copy moves outside the song lane.
        const styles = getComputedStyle(element);
        for (const property of Array.from(styles)) copy.style.setProperty(property, styles.getPropertyValue(property));
        copy.removeAttribute('id');
      });
      Object.assign(dragImage.style, { position: 'fixed', left: '-10000px', top: '-10000px', width: `${bounds.width}px`, height: `${bounds.height}px`, margin: '0', transform: 'none', pointerEvents: 'none' });
      dragImage.setAttribute('data-chord-drag-image', '');
      dragImage.setAttribute('aria-hidden', 'true');
      dragImage.inert = true;
      document.body.appendChild(dragImage);
      dragImageRef.current = dragImage;
      event.dataTransfer.setDragImage(dragImage, Math.max(0, Math.min(bounds.width, event.clientX - bounds.left)), Math.max(0, Math.min(bounds.height, event.clientY - bounds.top)));
    };
    const stableBoundsFor = (index: number, element: HTMLElement) => {
      const stableBounds = dragShardLayoutRef.current.get(index);
      return stableBounds ?? element.getBoundingClientRect();
    };
    const updateDragPreview = (next: NonNullable<typeof dragPreview>) => {
      if (next.kind !== 'group') clearGroupPreviewTimer();
      setDragPreview((current) => current && current.songId === next.songId && current.sectionId === next.sectionId && current.index === next.index && current.hand === next.hand && current.kind === next.kind && current.position === next.position ? current : next);
    };
    const preserveStationaryUngroupPreview = (event: React.DragEvent<HTMLElement>) => {
      const previous = lastChordDragPointRef.current;
      lastChordDragPointRef.current = { x: event.clientX, y: event.clientY };
      return dragPreview?.kind === 'ungroup'
        && previous?.x === event.clientX
        && previous.y === event.clientY;
    };
    const updateActiveReorder = (event: React.DragEvent<HTMLElement>, targetIndex?: number) => {
      if (dragPreview?.kind !== 'reorder' || dragPreview.songId !== song.id
        || dragPreview.sectionId !== section.id || !draggedChord
        || (isGroupedChord(draggedChord.index) && !sourceGroupCollapsing)) return false;
      if (targetIndex !== undefined) {
        const original = dragLayoutRef.current.get(targetIndex);
        const current = dragMotionRectsRef.current.get(`${section.id}:${targetIndex}`);
        // Unmoved chords retain their normal grouping target.
        if (original && current && Math.abs(original.left - current.left) < 1) return false;
      }
      // These rectangles describe settled slots, excluding animation transforms.
      const row = (event.target as HTMLElement).closest<HTMLElement>('[data-chord-row]')
        ?? event.currentTarget.closest<HTMLElement>('[data-chord-row]');
      const items = [...(row?.querySelectorAll<HTMLElement>('[data-lane-item]:not([data-lane-item] [data-lane-item]):not([data-drag-hidden])') ?? [])]
        .filter((item) => Number(item.dataset.chordIndex) !== draggedChord.index)
        .map((item) => {
          const index = Number(item.dataset.chordIndex);
          const bounds = dragMotionRectsRef.current.get(`${section.id}:${index}`) ?? item.getBoundingClientRect();
          return { index, left: bounds.left, right: bounds.right };
        });
      const intent = chordLaneDropIntent(items, event.clientX);
      if (!intent) return false;
      clearGroupPreviewTimer();
      updateDragPreview({ songId: song.id, sectionId: section.id, index: intent.targetIndex,
        hand: baseOrderedItems.find((item) => item.index === intent.targetIndex)?.hand ?? null,
        kind: 'reorder', position: intent.position });
      return true;
    };
    const updateGroupReorder = (event: React.DragEvent<HTMLElement>, hand: ChordHand) => {
      if (!draggedChord || draggedChord.songId !== song.id || draggedChord.sectionId !== section.id) return false;
      const indexes = chordIndexesForHand(chordGroups, hand, chords.length);
      if (!indexes.includes(draggedChord.index)) return false;
      const targetIndex = indexes.find((index) => index !== draggedChord.index);
      const bounds = targetIndex === undefined ? undefined : dragShardLayoutRef.current.get(targetIndex);
      if (!bounds || targetIndex === undefined) return false;
      const sourceBounds = dragShardLayoutRef.current.get(draggedChord.index);
      const vertical = sourceBounds && Math.abs(sourceBounds.top - bounds.top) > 1;
      const intent = vertical
        ? chordDropIntent(bounds.top, bounds.bottom - bounds.top, event.clientY, 'reorder')
        : chordDropIntent(bounds.left, bounds.right - bounds.left, event.clientX, 'reorder');
      updateDragPreview({ songId: song.id, sectionId: section.id, index: targetIndex, hand, kind: 'reorder', position: intent.position });
      return true;
    };
    const renderChordChip = (chord: ProgressionChord, index: number, groupHand?: ChordHand, groupTargetPreview = false, groupOrder?: number) => {
      const { unitsPerMeasure, unitTicks } = sectionTimingGrid(song, section.id);
      const targetKey = `${song.id}:${section.id}:${index}`;
      const calculatePreview = () => (dragPreview?.songId === song.id && dragPreview.sectionId === section.id && dragPreview.index === index ? dragPreview.kind : null);
      const preview = calculatePreview();
      const isDragged = draggedChord?.songId === song.id && draggedChord.sectionId === section.id && draggedChord.index === index;
      const calculatePreviewGroupHand = () => (chordGroups.left.length === 0 ? 'left' : chordGroups.right.length === 0 ? 'right' : 'left');
      const previewGroupHand = calculatePreviewGroupHand();
      const guideState = songGuideChipState(song, section.id, index);
      const sectionPlaybackState = songSectionPlaybackChipState(section.id, index);
      const lastMatched = songGuideLastMatched[song.id];
      const calculateIsLastMatched = () => (guideState !== 'current'
        && lastMatched?.sectionId === section.id
        && lastMatched.chordIndex === index
        && lastMatched.notes.length > 0
        && lastMatched.notes.every((note) => midiHeldNotes.includes(note)));
      const isLastMatched = calculateIsLastMatched();
      const calculatePreviewClass = () => {
        if (groupTargetPreview) return 'px-2 py-2 -mx-2 -my-2';
        if (preview === 'group') return `rounded-xl bg-teal-300/10 shadow-[0_0_18px_rgb(45_212_191/20%)] ring-2 ring-inset ring-teal-300 ${previewGroupHand === 'left' ? 'ring-offset-1 ring-offset-sky-300/40' : ''}`;
        if (preview === 'move') return 'rounded-xl bg-teal-300/10 ring-2 ring-inset ring-teal-300';
        if (preview === 'ungroup') return 'ring-2 ring-inset ring-amber-300/80';
        return groupHand ? '' : 'px-2 -mx-2';
      };
      const previewClass = calculatePreviewClass();
      const durationUnits = Math.max(1, Math.round((section.chordTimings?.[index]?.durationTicks ?? unitTicks * unitsPerMeasure) / unitTicks));
      const isEditingDuration = durationDrag?.songId === song.id && durationDrag.sectionId === section.id && durationDrag.chordIndex === index;
      const displayedDurationUnits = isEditingDuration ? durationDrag.units : durationUnits;
      const durationBars = Math.floor(displayedDurationUnits / unitsPerMeasure);
      const durationBeats = displayedDurationUnits % unitsPerMeasure;
      const durationMultiplier = durationBars > 1 ? durationBars : null;
      const calculateDurationDescription = () => (`${durationBars} ${durationBars === 1 ? 'bar' : 'bars'} and ${durationBeats} ${durationBeats === 1 ? 'beat' : 'beats'}`);
      const durationDescription = calculateDurationDescription();
      const editingName = inlineSongChordEdit?.songId === song.id && inlineSongChordEdit.sectionId === section.id && inlineSongChordEdit.chordIndex === index;
      const calculateDurationColor = () => (sectionPlaybackState === 'current' || isLastMatched ? 'text-amber-200' : sectionPlaybackState === 'following' ? 'text-teal-300' : guideState === 'current' || midiChordMatches(chord.name) || isSelectedSongChord(song.id, section.id, index) ? 'text-amber-300' : selectedChord?.name === chord.name ? 'text-amber-300/45' : 'text-white/20');
      const durationColor = calculateDurationColor();
      const dropOnHandGroup = (hand: ChordHand) => {
        if ((section.chordGroups?.[hand] ?? []).includes(draggedChord?.index ?? -1)) reorderGroupedChord(song.id, section, hand, dragPreview?.index ?? index, dragPreview?.position === 'after' ? 'after' : 'before');
        else if (draggedChord && dragPreview?.kind === 'reorder') reorderChords(song.id, section, dragPreview.index ?? index, dragPreview.position === 'after' ? 'after' : 'before');
        else moveDraggedChordToGroup(song.id, section, hand, index);
      };
      const dropOnChord = (isPendingGroup: boolean) => {
        if (!draggedChord) return;
        if (dragPreview?.kind === 'reorder' && !isPendingGroup) reorderChords(song.id, section, dragPreview.index ?? index, dragPreview.position === 'after' ? 'after' : 'before');
        else if (isGroupedChord(draggedChord.index) && (dragPreview?.kind === 'group' || isPendingGroup)) groupDraggedChordWith(song.id, section, index);
        else if (isGroupedChord(draggedChord.index)) ungroupDraggedChord(song.id, section);
        else groupDraggedChordWith(song.id, section, index);
      };
      const calculateChordLabelColor = () => {
      if (sectionPlaybackState === 'current') return 'border-primary bg-primary text-primary-foreground';
      if (sectionPlaybackState === 'following') return 'border-primary bg-transparent text-primary';
      if (isLastMatched) return 'border-amber-200 bg-amber-300 text-zinc-950';
      if (guideState === 'current' || (!guideState && !songGuidePlaying[song.id] && midiChordMatches(chord.name))) return 'border-amber-200 bg-transparent text-amber-100';
      if (isSelectedSongChord(song.id, section.id, index)) return 'border-amber-300 bg-amber-300/15 text-amber-100';
      if (selectedChord?.name === chord.name) return 'border-amber-300/35 bg-white/5 text-amber-100';
      return 'border-white/10 bg-white/5 hover:border-amber-300/50';
    };
  const renderChordLabel = () => (editingName ? <Input ref={chordNameInputRef} aria-label={`Edit chord ${chord.name}`} value={inlineSongChordEdit.value} onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} onChange={(event) => setInlineSongChordEdit((current) => current ? { ...current, value: event.target.value } : null)} onBlur={() => finishSongChordNameEdit(true)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); finishSongChordNameEdit(true); } if (event.key === 'Escape') { event.preventDefault(); finishSongChordNameEdit(false); } }} className="h-8 w-20 rounded-md border border-amber-300 bg-zinc-900 px-2 text-center font-mono text-sm" /> : <button type="button" data-chord-shard onFocus={() => selectSongChord(chord.name, { songId: song.id, sectionId: section.id, chordIndex: index })} onClick={() => selectSongChord(chord.name, { songId: song.id, sectionId: section.id, chordIndex: index })} onDoubleClick={(event) => { event.stopPropagation(); beginSongChordNameEdit(chord.name, { songId: song.id, sectionId: section.id, chordIndex: index }); }} data-section-playback={sectionPlaybackState ?? undefined} className={`min-w-[4.25rem] rounded-md border px-2.5 py-1 font-mono text-sm transition-all ${midiFadingChord === chord.name ? 'opacity-0 duration-[3400ms]' : 'opacity-100 duration-150'} ${calculateChordLabelColor()}`}>{chord.name}</button>);
    const renderDurationControl = () => (<button type="button" draggable={false} data-duration-handle aria-label={`Duration for ${chord.name}, ${durationDescription}`} aria-keyshortcuts="ArrowLeft ArrowRight" data-duration-units={durationUnits} title={`Chord duration:\n${durationDescription}`} onDragStart={(event) => { event.preventDefault(); event.stopPropagation(); }} onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const bounds = event.currentTarget.getBoundingClientRect();
        if (event.button !== 0 || event.clientX < bounds.right - 12) return;
        durationDragStartRef.current = { clientX: event.clientX, units: durationUnits, songId: song.id, section, chordIndex: index, pointerId: event.pointerId };
        beginChordDurationDrag(song.id, section, index, durationUnits);
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch {}
      }} onPointerMove={(event) => {
        const start = durationDragStartRef.current;
        if (!start || start.pointerId !== event.pointerId) return;
        if (!(event.buttons & 1)) { endChordDurationDrag(); return; }
        event.stopPropagation();
        const units = Math.max(1, Math.min(16, start.units + Math.round((event.clientX - start.clientX) / 12)));
        if (event.clientX === start.clientX) return;
        setDurationDrag({ songId: start.songId, sectionId: start.section.id, chordIndex: start.chordIndex, units });
        if (units === durationDrag?.units || units === durationUnits) return;
        updateChordDuration(start.songId, start.section, start.chordIndex, units, false);
      }} onPointerUp={(event) => { event.stopPropagation(); if (durationDragStartRef.current?.pointerId === event.pointerId) endChordDurationDrag(); }} onPointerCancel={endChordDurationDrag} onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        event.stopPropagation();
        const units = Math.max(1, Math.min(16, durationUnits + (event.key === 'ArrowRight' ? 1 : -1)));
        if (units === durationUnits) return;
        beginChordDurationDrag(song.id, section, index, durationUnits);
        updateChordDuration(song.id, section, index, units, false);
        endChordDurationDrag();
      }} className={`relative mx-auto flex h-3 items-center border-0 bg-transparent p-0 ${durationColor} cursor-default touch-none outline-none focus-visible:ring-1 focus-visible:ring-amber-300 ${durationBars === 0 ? 'justify-center gap-[7px]' : 'justify-start gap-0.5'}`} style={{ width: 'calc(100% - 24px)' }}>
        {durationBars > 0 ? <span aria-hidden="true" data-duration-bar className="h-0 min-w-0 flex-1 border-t-2 border-current" /> : null}
        {durationMultiplier ? <span aria-hidden="true" data-duration-multiplier className="shrink-0 text-[9px] leading-none">×{durationMultiplier}</span> : null}
        {Array.from({ length: durationBeats || (durationBars === 0 ? durationUnits : 0) }, (_, dot) => <span key={dot} aria-hidden="true" data-duration-dot className="size-1.5 shrink-0 rounded-full bg-current" />)}
        <span aria-hidden="true" data-duration-resize-edge onPointerEnter={() => setHoveredDurationHandle(targetKey)} onPointerLeave={() => setHoveredDurationHandle((current) => current === targetKey ? null : current)} className="absolute -right-3 top-0 h-5 w-3 cursor-ew-resize border-r transition-colors" style={{ borderRightColor: hoveredDurationHandle === targetKey ? 'currentColor' : 'transparent' }} />
        {isEditingDuration ? <output aria-live="polite" className="absolute left-1/2 top-full z-10 -translate-x-1/2 whitespace-nowrap text-center text-[9px] leading-tight text-amber-100"><span className="block">Chord duration:</span><span className="block">{durationDescription}</span></output> : null}
      </button>);
      return <span key={`${chord.name}-${index}`} data-lane-item data-chord-index={index} draggable onDragStart={(event) => { if ((event.target as HTMLElement).closest('[data-duration-handle]')) { event.preventDefault(); event.stopPropagation(); return; } startChordDrag(event, chord.name); setDraggedChord({ songId: song.id, sectionId: section.id, index }); setDraggedGroup(null); setDragPreview(null); clearGroupPreviewTimer(); }} onDragEnd={clearDragPreview} onDragLeave={(event) => {
        if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget as Node)) return;
        if (groupPreviewTimerRef.current?.targetKey === targetKey) clearGroupPreviewTimer();
        if (dragPreview?.kind === 'group' && dragPreview.songId === song.id && dragPreview.sectionId === section.id && dragPreview.index === index) setDragPreview(null);
      }} onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (preserveStationaryUngroupPreview(event)) return;
        if (groupHand && updateGroupReorder(event, groupHand)) return;
        if (!groupHand && updateActiveReorder(event, index)) return;
        const bounds = stableBoundsFor(index, event.currentTarget);
        const intent = chordDropIntent(
          bounds.left,
          bounds.right - bounds.left,
          event.clientX,
          previewFor(index, groupHand ?? null),
          draggedChord ? draggedChord.index < index : null,
          (dragPreview?.kind === 'group'
            && dragPreview.songId === song.id
            && dragPreview.sectionId === section.id
            && dragPreview.index === index
            && dragPreview.hand === (groupHand ?? null))
            || groupPreviewTimerRef.current?.targetKey === targetKey,
        );
        if (intent.kind === 'group') {
          if (dragPreview?.kind === 'group' && dragPreview.songId === song.id && dragPreview.sectionId === section.id && dragPreview.index === index) return;
          if (groupPreviewTimerRef.current?.targetKey === targetKey) return;
          clearGroupPreviewTimer();
          groupPreviewTimerRef.current = {
            targetKey,
            timer: setTimeout(() => {
              setDragPreview({ songId: song.id, sectionId: section.id, index, hand: groupHand ?? null, kind: 'group', position: 'over' });
              groupPreviewTimerRef.current = null;
            }, 450),
          };
          return;
        }
        clearGroupPreviewTimer();
        updateDragPreview({ songId: song.id, sectionId: section.id, index, hand: groupHand ?? null, kind: intent.kind, position: intent.position });
      }} onDrop={(event) => {
        event.stopPropagation();
        const isPendingGroup = groupPreviewTimerRef.current?.targetKey === targetKey;
        clearGroupPreviewTimer();
        if (draggedGroupHand) {
          const sourceIndexes = chordIndexesForHand(chordGroups, draggedGroupHand, chords.length);
          reorderSectionItems(song.id, section, Math.min(...sourceIndexes), dragPreview?.index ?? index, dragPreview?.position === 'after' ? 'after' : 'before');
        } else if (groupHand) dropOnHandGroup(groupHand);
        else dropOnChord(isPendingGroup);
        clearDragPreview();
      }} data-drag-preview={preview ?? undefined} data-dragging={isDragged ? 'true' : undefined} data-drag-hidden={isDragged && dragPreview?.kind ? 'true' : undefined} aria-hidden={isDragged && dragPreview?.kind ? true : undefined} style={{ order: groupOrder }} className={`group/chord flex cursor-grab flex-col items-center gap-2 rounded-md ${previewClass} ${isDragged && dragPreview?.kind ? 'absolute opacity-0 pointer-events-none' : 'relative'}`}>
      <span className="relative inline-grid justify-items-center">
      {renderChordLabel()}
      </span>
      {renderDurationControl()}
      <button type="button" aria-label={`Remove ${chord.name}`} onClick={() => removeChordFromSection(song.id, section, index)} className="absolute -top-0.5 -right-0.5 rounded-full border border-border bg-card p-0.5 text-muted-foreground opacity-0 transition-colors hover:border-destructive/25 hover:bg-destructive/10 hover:text-destructive hover:opacity-100 focus-visible:opacity-100 group-hover/chord:opacity-100"><X className="size-3" /></button>
      </span>;
    };
    const renderChordGroupTargetPreview = (chord: ProgressionChord, index: number) => <span data-lane-item data-chord-index={index} data-testid="group-target-preview" data-drag-preview="group" onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); if (preserveStationaryUngroupPreview(event)) return; updateDragPreview({ songId: song.id, sectionId: section.id, index, hand: null, kind: 'group', position: 'over' }); }} onDrop={(event) => { event.preventDefault(); event.stopPropagation(); groupDraggedChordWith(song.id, section, index); clearDragPreview(); }} className="relative inline-flex items-center gap-2 rounded-md border border-teal-300/25 bg-teal-300/5 px-4 py-4"><span className="flex items-center gap-1.5">{draggedChord && draggedChord.index < index ? <span data-drag-group-placeholder data-drag-placeholder aria-hidden="true" className="shrink-0 rounded-md border border-teal-300/20 bg-teal-300/10" style={dragPlaceholderStyle} /> : null}{renderChordChip(chord, index, undefined, true)}{draggedChord && draggedChord.index > index ? <span data-drag-group-placeholder data-drag-placeholder aria-hidden="true" className="shrink-0 rounded-md border border-teal-300/20 bg-teal-300/10" style={dragPlaceholderStyle} /> : null}</span></span>;
    const renderChordGroup = (hand: ChordHand, label: string, accent: string) => {
      const indexes = chordIndexesForHand(chordGroups, hand, chords.length);
      if (indexes.length < 2) return null;
      const preview = dragPreview?.songId === song.id && dragPreview.sectionId === section.id && dragPreview.hand === hand ? dragPreview.kind : null;
      const hideDraggedGroup = draggedGroupHand === hand && dragPreview?.songId === song.id && dragPreview.sectionId === section.id && dragPreview.kind === 'reorder';
      // Keep the native drag source mounted while its group collapses visually.
      const leavingSingleShard = indexes.length === 2 && sourceGroupCollapsing && indexes.includes(draggedChord?.index ?? -1);
      // CSS order preserves the original DOM node throughout native dragging.
      const previewIndexes = preview === 'reorder' && draggedChord && indexes.includes(draggedChord.index)
        && dragPreview && dragPreview.index !== null && indexes.includes(dragPreview.index)
        ? reorderChordInHand(chordGroups, hand, indexes.indexOf(draggedChord.index), indexes.indexOf(dragPreview.index), dragPreview.position === 'after' ? 'after' : 'before')[hand]
        : indexes;
      return <span draggable data-lane-item data-chord-index={Math.min(...indexes)} onDragStart={(event) => { startChordDrag(event, indexes.map((index) => chords[index]?.name).join(' ')); setDraggedGroup({ songId: song.id, sectionId: section.id, hand }); setDraggedChord(null); setDragPreview(null); clearGroupPreviewTimer(); }} onDragEnd={clearDragPreview} data-drag-hidden={hideDraggedGroup || leavingSingleShard ? 'true' : undefined} aria-hidden={hideDraggedGroup || leavingSingleShard ? true : undefined} className={hideDraggedGroup || leavingSingleShard ? 'absolute opacity-0 pointer-events-none' : `relative inline-flex items-center gap-2 rounded-md border px-4 py-4 ${accent}`} data-testid={`${hand}-hand-group`} data-drag-preview={preview ?? undefined} title={`${label} chord group`} onDragOver={(event) => { event.preventDefault(); event.stopPropagation(); if (preserveStationaryUngroupPreview(event)) return; if (updateGroupReorder(event, hand)) return; clearGroupPreviewTimer(); const kind = previewFor(Math.min(...indexes), hand); updateDragPreview({ songId: song.id, sectionId: section.id, index: Math.min(...indexes), hand, kind, position: 'over' }); }} onDrop={(event) => { event.stopPropagation(); if (draggedGroupHand) { const sourceIndexes = chordIndexesForHand(chordGroups, draggedGroupHand, chords.length); reorderSectionItems(song.id, section, Math.min(...sourceIndexes), Math.min(...indexes)); } else if (draggedChord && indexes.includes(draggedChord.index)) reorderGroupedChord(song.id, section, hand, dragPreview?.index ?? Math.min(...indexes), dragPreview?.position === 'after' ? 'after' : 'before'); else if (draggedChord && dragPreview?.kind === 'reorder') reorderChords(song.id, section, dragPreview.index ?? Math.min(...indexes), dragPreview.position === 'after' ? 'after' : 'before'); else moveDraggedChordToGroup(song.id, section, hand); clearDragPreview(); }}><span className="flex flex-wrap gap-1.5">{indexes.map((index) => <Fragment key={index}>{draggedChord?.songId === song.id && draggedChord.sectionId === section.id && draggedChord.index === index && dragPreview?.kind === 'reorder' && dragPreview.hand === hand ? renderGroupSourcePlaceholder(previewIndexes.indexOf(index)) : null}{renderChordChip(chords[index]!, index, hand, false, previewIndexes.indexOf(index))}</Fragment>)}</span></span>;
    };
    const leftGroupIndexes = chordIndexesForHand(chordGroups, 'left', chords.length);
    const rightGroupIndexes = chordIndexesForHand(chordGroups, 'right', chords.length);
    const isGroupedChord = (index: number) => leftGroupIndexes.includes(index) || rightGroupIndexes.includes(index);
    const draggedChordHand = leftGroupIndexes.includes(draggedChord?.index ?? -1) ? 'left'
      : rightGroupIndexes.includes(draggedChord?.index ?? -1) ? 'right' : null;
    const sourceGroupCollapsing = Boolean(dragPreview
      && (dragPreview.kind === 'move' || dragPreview.kind === 'ungroup' || dragPreview.kind === 'group'
        || (dragPreview.kind === 'reorder' && dragPreview.hand !== draggedChordHand))
      && dragPreview.songId === song.id
      && dragPreview.sectionId === section.id
      && draggedChord?.songId === song.id
      && draggedChord.sectionId === section.id);
    const collapsedSourceGroupIndexes = sourceGroupCollapsing
      ? ([leftGroupIndexes, rightGroupIndexes].find((indexes) => indexes.length === 2
        && draggedChord?.songId === song.id
        && draggedChord.sectionId === section.id
        && indexes.includes(draggedChord.index)) ?? [])
      : [];
    const collapsedSourceGroup = new Set(collapsedSourceGroupIndexes);
    const groupedIndexes = new Set([
      ...(leftGroupIndexes.length >= 2 ? leftGroupIndexes : []),
      ...(rightGroupIndexes.length >= 2 ? rightGroupIndexes : []),
    ].filter((index) => !collapsedSourceGroup.has(index)));
    const baseOrderedItems: Array<{ index: number; hand?: ChordHand }> = chords.flatMap((_, index) => groupedIndexes.has(index) ? [] : [{ index }]);
    if (leftGroupIndexes.length >= 2) baseOrderedItems.push({ index: Math.min(...leftGroupIndexes), hand: 'left' });
    if (rightGroupIndexes.length >= 2) baseOrderedItems.push({ index: Math.min(...rightGroupIndexes), hand: 'right' });
    baseOrderedItems.sort((a, b) => a.index - b.index);
    const reorderPreview = dragPreview?.kind === 'reorder'
      && dragPreview.songId === song.id
      && dragPreview.sectionId === section.id
      && (!draggedChordHand || dragPreview.hand !== draggedChordHand || !draggedChord)
      && (draggedChord || draggedGroupHand);
    const previewTargetIndex = reorderPreview ? dragPreview.index : null;
    // Chord and lane targets can describe the same slot from either side.
    const previewPlaceholderIndex = previewTargetIndex;
    const previewPlaceholderPosition = dragPreview?.position;
    const orderedItems = baseOrderedItems;
    const compactRepeatRanges = (section.repeatRegions ?? []).filter((repeat) => repeat.startMeasureIndex >= 0 && repeat.endMeasureIndex < chords.length && !chords.slice(repeat.startMeasureIndex, repeat.endMeasureIndex + 1).some((_, index) => groupedIndexes.has(repeat.startMeasureIndex + index)));
    const compactRepeatByStart = new Map(compactRepeatRanges.map((repeat) => [repeat.startMeasureIndex, repeat]));
    const dragPlaceholderStyle = { width: `${dragPlaceholderSize?.width ?? 1}px`, height: `${dragPlaceholderSize?.height ?? 32}px`, marginLeft: `${dragPlaceholderSize?.marginLeft ?? 0}px`, marginRight: `${dragPlaceholderSize?.marginRight ?? 0}px`, marginTop: `${dragPlaceholderSize?.marginTop ?? 0}px`, marginBottom: `${dragPlaceholderSize?.marginBottom ?? 0}px` };
    const renderPlaceholder = (position: 'before' | 'after') => reorderPreview
      && previewPlaceholderIndex !== null
      && previewPlaceholderPosition === position
      && <span data-drag-placeholder aria-hidden="true" className="shrink-0" style={dragPlaceholderStyle} />;
    const renderGroupSourcePlaceholder = (order?: number) => <span key={`drag-source-${draggedChord?.index ?? 'group'}`} data-drag-source-placeholder data-drag-placeholder aria-hidden="true" className="shrink-0" style={{ ...dragPlaceholderStyle, order }} />;
    const renderLaneChord = (chord: ProgressionChord, index: number) => {
      const isSource = draggedChord?.songId === song.id && draggedChord.sectionId === section.id && draggedChord.index === index;
      if (isSource && sourceGroupCollapsing && isGroupedChord(index)) return null;
      const isGroupTarget = dragPreview?.kind === 'group' && dragPreview.songId === song.id && dragPreview.sectionId === section.id && dragPreview.index === index;
      if (isSource && isGroupTarget) return renderGroupSourcePlaceholder();
      return isGroupTarget ? renderChordGroupTargetPreview(chord, index) : renderChordChip(chord, index);
    };
    const renderStaffNotation = () => (<SongStaffNotation song={song} section={section} playing={Boolean(songGuidePlaying[song.id])} guided={Boolean(songGuidePlaying[song.id])} playedNotes={songGuideCountingIn[song.id] || (songGuidePlaying[song.id] && !songGuideHasReleasedNotes(songGuideReleaseNotes[song.id] ?? [], midiHeldNotes)) ? EMPTY_PITCHES : midiHeldNotes} targetPitches={selectedSongId === song.id ? selectedSongNoteGuidePitchesBySection.get(section.id) ?? EMPTY_PITCHES : EMPTY_PITCHES} targetStartMs={selectedSongId === song.id ? selectedSongNoteGuideCluster?.find((note) => note.sectionId === section.id)?.start : undefined} playbackFrame={songPlaybackFrames.get(song.id)} countInStartedAt={songGuideCountingIn[song.id] ? (guideStartedAt[song.id] ?? 0) - songLeadInDurationMs(normalizeSongBpm(song.bpm)) : undefined} countInDurationMs={songLeadInDurationMs(normalizeSongBpm(song.bpm))} />);
    const renderSectionContent = () => {
      if (rawMode === 'notes') return renderStaffNotation();
      if (String(mode) === 'keyboards') return <div className="mt-3 space-y-2">
        {chords.map((chord, index) => {
          const chordData = parseChord(chord.name);
          const chordNotes = chord.midiNotes ?? chordData?.midiNotes ?? [];
          const matched = midiChordMatches(chord.name);
          const selected = isSelectedSongChord(song.id, section.id, index);
          const duplicate = selectedChord?.name === chord.name && !selected;
          return <div key={`${chord.name}-${index}`} draggable onDoubleClick={() => beginSongChordEdit(chord.name, { songId: song.id, sectionId: section.id, chordIndex: index })} onDragStart={(event) => { event.stopPropagation(); setDraggedChord({ songId: song.id, sectionId: section.id, index }); }} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.stopPropagation(); reorderChords(song.id, section, index); }} className="space-y-1">
            <button type="button" onClick={() => selectSongChord(chord.name, { songId: song.id, sectionId: section.id, chordIndex: index })} className={`rounded-md border px-3 py-1.5 font-mono text-base font-semibold transition-colors ${matched ? 'border-amber-200 bg-amber-300 text-zinc-950 shadow-[0_0_18px_rgb(245_158_11/50%)]' : selected ? 'border-amber-300 bg-amber-300/15 text-amber-100' : duplicate ? 'border-amber-300/35 bg-white/5 text-amber-100' : 'border-white/10 bg-white/5 text-foreground hover:border-amber-300/50'}`}>{chord.name}</button>
            <PianoKeyboard activeNotes={chordNotes} playedNotes={midiHeldNotes} playedNotesStrong={matched} centerActiveNotes={false} fitToWidth ariaLabel={`${section.name || 'Section'} ${chord.name} keyboard`} showNoteNames={showNoteNames} className="h-24 sm:h-32" />
          </div>;
        })}
        <div className="flex items-center gap-1.5">{renderChordInput(0, 0)}{songViewFeatures.sectionRepeatControls ? repeatEditor : null}</div>
      </div>;
      if (mode === 'notes' || mode === 'note-guide') return <SongNoteTimeline song={song} section={section} playing={mode === 'note-guide' && Boolean(songGuidePlaying[song.id])} guided={mode === 'note-guide'} playedNotes={midiHeldNotes} playbackFrame={song.id === selectedSongId ? selectedSongPlaybackFrame : undefined} />;
      return <div data-chord-lane className="group/chord-lane relative mt-2 space-y-2" data-drag-preview={dragPreview?.songId === song.id && dragPreview.sectionId === section.id && dragPreview.index === null ? dragPreview.kind ?? undefined : undefined} onDragOver={(event) => { event.preventDefault(); if (preserveStationaryUngroupPreview(event)) return; clearGroupPreviewTimer(); if (updateActiveReorder(event)) return; const sourceIsGrouped = draggedChord ? isGroupedChord(draggedChord.index) : false; if (sourceIsGrouped) { updateDragPreview({ songId: song.id, sectionId: section.id, index: null, hand: null, kind: 'ungroup', position: 'over' }); return; } const sourceIndexes = draggedChord ? [draggedChord.index] : draggedGroupHand ? chordIndexesForHand(chordGroups, draggedGroupHand, chords.length) : []; const row = (event.target as HTMLElement).closest<HTMLElement>('[data-chord-row]'); const liveLaneItems = [...(row ?? event.currentTarget).querySelectorAll<HTMLElement>('[data-lane-item]:not([data-lane-item] [data-lane-item]):not([data-drag-hidden])')].map((item) => ({ index: Number(item.dataset.chordIndex), left: item.getBoundingClientRect().left, right: item.getBoundingClientRect().right })); const rowIndexes = new Set(liveLaneItems.map((item) => item.index)); const laneItems = sourceIndexes.length && dragLayoutRef.current.size ? [...dragMotionRectsRef.current.entries()].filter(([key]) => key.startsWith(`${section.id}:`) && rowIndexes.has(Number(key.split(':').at(-1))) && !sourceIndexes.includes(Number(key.split(':').at(-1)))).map(([key, bounds]) => ({ index: Number(key.split(':').at(-1)), left: bounds.left, right: bounds.right })) : liveLaneItems.filter((item) => !sourceIndexes.includes(item.index)); const intent = chordLaneDropIntent(laneItems, event.clientX); if (intent) updateDragPreview({ songId: song.id, sectionId: section.id, index: intent.targetIndex, hand: orderedItems.find((item) => item.index === intent.targetIndex)?.hand ?? null, kind: 'reorder', position: intent.position }); }} onDrop={(event) => { event.preventDefault(); event.stopPropagation(); if (dragPreview?.kind === 'reorder' && draggedChord) reorderChords(song.id, section, dragPreview.index ?? 0, dragPreview.position === 'after' ? 'after' : 'before'); else if (draggedChord && isGroupedChord(draggedChord.index)) ungroupDraggedChord(song.id, section); else if (dragPreview?.kind === 'reorder' && draggedGroupHand) { const sourceIndexes = chordIndexesForHand(chordGroups, draggedGroupHand, chords.length); reorderSectionItems(song.id, section, Math.min(...sourceIndexes), dragPreview.index ?? 0, dragPreview.position === 'after' ? 'after' : 'before'); } clearDragPreview(); }}>
        {Array.from({ length: rowCount }, (_, rowIndex) => {
          const rowStartIndex = rowStarts[rowIndex] ?? pendingRowStart ?? chords.length;
          const rowEndIndex = rowStarts[rowIndex + 1] ?? chords.length;
          const rowItems = rowIndex < rowStarts.length ? orderedItems.filter((item) => item.index >= rowStartIndex && item.index < rowEndIndex) : [];
          return <div key={`chord-row-${rowIndex}`} data-chord-row className="group/chord-row space-y-1">
            {rowIndex > 0 ? <span data-chord-row-break="true" className="block h-0" aria-hidden="true" /> : null}
            <div className="flex min-h-10 flex-nowrap items-start gap-4">
              {rowItems.map((item) => {
                const repeat = compactRepeatByStart.get(item.index);
                const hiddenByRepeat = compactRepeatRanges.some((candidate) => item.index > candidate.startMeasureIndex && item.index <= candidate.endMeasureIndex);
                if (hiddenByRepeat) return null;
                if (repeat) return <span key={`repeat-${repeat.id}`} data-repeat-region={repeat.id} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/20 bg-amber-300/5 px-2 py-1"><span className="flex flex-wrap gap-1.5">{chords.slice(repeat.startMeasureIndex, repeat.endMeasureIndex + 1).map((chord, index) => renderLaneChord(chord, repeat.startMeasureIndex + index))}</span><span className="rounded-md bg-amber-300/15 px-1.5 py-1 font-mono text-xs font-semibold text-amber-100" aria-label={`Repeat pattern ${repeat.times} times`}>×{repeat.times}</span></span>;
                return <Fragment key={`${item.hand ?? 'single'}-${item.index}`}>
                  {item.index === previewPlaceholderIndex ? renderPlaceholder('before') : null}
                  {item.hand ? renderChordGroup(item.hand, item.hand === 'left' ? 'Left hand' : 'Right hand', item.hand === 'left' ? 'border-sky-300/25 bg-sky-300/5' : 'border-teal-300/25 bg-teal-300/5') : renderLaneChord(chords[item.index]!, item.index)}
                  {item.index === previewPlaceholderIndex ? renderPlaceholder('after') : null}
                </Fragment>;
              })}
              {renderChordInput(rowStartIndex, rowIndex)}
              {rowIndex === rowStarts.length - 1 && songViewFeatures.sectionRepeatControls ? repeatEditor : null}
            </div>
            {rowIndex < rowStarts.length ? renderLyricsEditor(rowIndex) : null}
          </div>;
        })}
        {chords.length > 0 && (pendingRowStart === null || pendingRowStart === undefined) ? <div data-testid="add-chord-below-lyrics" className="group/chord-row w-24 opacity-0 transition-opacity group-hover/chord-lane:opacity-100 focus-within:opacity-100">{renderChordInput(chords.length, rowStarts.length, true)}</div> : null}
      </div>;
    };
    const renderSectionHeader = () => (virtual ? null : <button type="button" aria-label={`Reorder ${section.name || 'section'}`} data-testid="section-drag-handle" className="absolute -left-5 top-4 cursor-grab rounded p-1 text-muted-foreground opacity-0 transition-opacity hover:text-foreground group-hover/section:opacity-100 focus-visible:opacity-100" draggable onDragStart={(event) => { event.stopPropagation(); setDraggedSection({ songId: song.id, index: sectionIndex }); }} onDragEnd={() => setDraggedSection(null)}><GripVertical className="size-3.5" /></button>);
    const renderSectionActions = () => (!virtual ? <div data-testid="section-header-actions" className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover/section:opacity-100 group-focus-within/section:opacity-100">
            <button type="button" aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${section.name || 'section'}`} onClick={() => setCollapsedSections((current) => ({ ...current, [section.id]: !current[section.id] }))} className="rounded p-1 text-muted-foreground hover:text-foreground"><ChevronDown className={`size-4 transition-transform ${collapsed ? '-rotate-90' : ''}`} /></button>
            <button type="button" aria-label={`Play ${section.name || 'section'} chords`} title="Play section chords" onClick={() => { void playSongSection(section); }} disabled={!chords.length} className="rounded p-1 text-muted-foreground transition-colors hover:text-primary focus-visible:text-primary disabled:cursor-not-allowed disabled:opacity-30"><Volume2 className="size-4" /></button>
            <button type="button" aria-label={`Remove ${section.name || 'section'}`} onClick={() => requestSectionDeletion(song.id, section.id)} className="rounded p-1 text-muted-foreground hover:text-red-300"><Trash2 className="size-3.5" /></button>
          </div> : null);
    return <div key={section.id} data-song-id={song.id} data-section-id={section.id} onBlur={handleSongChordBlur} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.stopPropagation(); if (draggedSection) reorderSections(song.id, sectionIndex); }} className="group/section relative py-1 first:pt-1">
      <div className="flex items-center gap-0.5">
        {renderSectionHeader()}
        <div className="flex min-w-0 flex-1 items-center gap-1">
          <SongSectionNameInput ariaLabel={`${section.name || 'Section'} name`} value={section.name} onChange={(name) => updateSongSection(song.id, section.id, { name })} />
          {renderSectionActions()}
        </div>
      </div>
      {collapsed ? null : <>
      {renderSectionContent()}
      </>}
    </div>;
  };

  const calculateSelectedSongForHeader = () => (displayedView === 'songs' && selectedSongId ? songs.find((song) => song.id === selectedSongId) : null);
  const selectedSongForHeader = calculateSelectedSongForHeader();
  const calculatePageHeading = () => (selectedSongForHeader?.title ?? (displayedView === 'chord-explorer' ? 'Chord explorer' : displayedView === 'pinned' ? 'Pinned chords' : displayedView === 'songs-create' ? 'Create a song' : displayedView === 'songs' ? 'Songs' : 'Settings'));
  const pageHeading = calculatePageHeading();
  const calculatePageSubheading = () => (selectedSongForHeader ? `By ${selectedSongForHeader.artist}` : displayedView === 'chord-explorer' ? 'Your personal chord explorer' : displayedView === 'pinned' ? 'Chords you want to remember' : displayedView === 'songs-create' ? 'Add a song to your library' : displayedView === 'songs' ? 'Your saved songs' : 'Account settings and preferences');
  const pageSubheading = calculatePageSubheading();
  const calculateSettingsTitle = () => (settingsSection === 'general' ? 'Account sync' : settingsSection === 'appearance' ? 'Appearance settings' : settingsSection === 'midi' ? 'MIDI settings' : settingsSection === 'ai' ? 'AI settings' : settingsSection === 'diagnostics' ? 'Diagnostics' : 'Keyboard settings');
  const settingsTitle = calculateSettingsTitle();
  const accountData = useMemo<AccountData>(() => ({
    pinnedChords,
    songs,
    songGroups,
    guidedResults,
    chats: [],
    memories: aiMemories,
    settings: { ...persistedSettings, pinnedChordVoicings, showNoteNames, playMidiSounds, playSpeakerThroughMidi, lenientMidiMatching, verboseGuideLogging, aiVoiceEnabled, aiTranscriptionEnabled, aiRealtimeEnabled, aiAutoSendEnabled, selectedMidiInputId, selectedMidiOutputId, openAiKey },
    activityEventCount,
  }), [activityEventCount, aiMemories, aiAutoSendEnabled, aiRealtimeEnabled, aiTranscriptionEnabled, aiVoiceEnabled, guidedResults, lenientMidiMatching, openAiKey, persistedSettings, pinnedChordVoicings, pinnedChords, playMidiSounds, playSpeakerThroughMidi, selectedMidiInputId, selectedMidiOutputId, showNoteNames, songs, songGroups, verboseGuideLogging]);
  const applyAccountSettings = (settings: Record<string, unknown>) => {
    const voicings = settings.pinnedChordVoicings;
    setPinnedChordVoicings(voicings && typeof voicings === 'object' && !Array.isArray(voicings) ? voicings as Record<string, unknown> : {});
    if (typeof settings.aiVoiceEnabled === 'boolean') setAiVoiceEnabled(settings.aiVoiceEnabled);
    if (typeof settings.aiTranscriptionEnabled === 'boolean') setAiTranscriptionEnabled(settings.aiTranscriptionEnabled);
    if (typeof settings.aiRealtimeEnabled === 'boolean') setAiRealtimeEnabled(settings.aiRealtimeEnabled);
    if (typeof settings.aiAutoSendEnabled === 'boolean') setAiAutoSendEnabled(settings.aiAutoSendEnabled);
    saveSettings(settings);
  };
  const applyAccountData = (remote: Partial<AccountData>) => {
    if (Array.isArray(remote.pinnedChords)) setPinnedChords(remote.pinnedChords as string[]);
    if (Array.isArray(remote.songs)) {
      suppressSongActivityRef.current = true;
      const remoteSongs = remote.songs as Array<Omit<Song, 'sections'> & { sections?: SongSection[] }>;
      setSongs(remoteSongs.map((song) => song.score && !song.sections ? { ...song, sections: projectScoreToSongSections(song.score) } as Song : song as Song));
    }
    if (Array.isArray(remote.songGroups)) setSongGroups(remote.songGroups as SongGroup[]);
    if (Array.isArray(remote.guidedResults)) setGuidedResults(remote.guidedResults as GuidedResult[]);
    if (Array.isArray(remote.memories)) setAiMemories(remote.memories as AiMemory[]);
    if (remote.settings && typeof remote.settings === 'object') applyAccountSettings(remote.settings as Record<string, unknown>);
  };
  const resetAccountData = useCallback(() => {
    setPinnedChords([]);
    setPinnedChordVoicings({});
    setSongs([]);
    setSongGroups([]);
    setGuidedResults([]);
    setAiMemories([]);
    setAiVoiceEnabled(false);
    setAiRealtimeEnabled(false);
    setAiTranscriptionEnabled(false);
    setAiAutoSendEnabled(false);
    window.localStorage.removeItem(settingsKey);
  }, []);

  const renderSavedMemories = () => (aiMemories.length ? <div className="mt-3 space-y-2">{aiMemories.map((memory) => <div key={memory.id} className="flex items-start justify-between gap-3 border-t border-border py-2 text-sm"><div><span className="mr-2 text-xs uppercase tracking-wider text-purple-200/70">{memory.category}</span><span>{memory.content}</span></div><Button type="button" variant="ghost" size="icon-sm" aria-label={`Delete AI memory ${memory.content}`} onClick={() => removeAiMemory(memory.id)}><Trash2 className="size-3.5" /></Button></div>)}</div> : <p className="mt-3 text-xs text-muted-foreground">No memories saved yet.</p>);
  const renderMidiStatus = () => (midiStatus === 'connected' ? `Connected: ${midiConnectedName || 'MIDI piano'}` : midiStatus === 'none' ? 'No MIDI inputs detected.' : midiStatus === 'denied' ? 'MIDI permission was denied. Allow MIDI access in your browser, then refresh.' : midiStatus === 'unsupported' ? 'This browser does not support Web MIDI. Use Chrome or Edge.' : 'Looking for connected MIDI devices…');
  const renderSettingsContent = () => (
            <>
            <section hidden={settingsSection === 'general'} className={`mx-auto max-w-3xl px-5 pt-1 pb-8 sm:px-8 lg:pb-12 ${sidebarCollapsed ? 'lg:max-w-none' : ''}`}>
              <div data-settings-section={settingsSection} data-testid={`settings-section-${settingsSection}`}>
                {settingsSection === 'diagnostics' && process.env.NODE_ENV !== 'production' ? <DiagnosticsSettingsPanel title={settingsTitle} verbose={verboseGuideLogging} onVerboseChange={saveVerboseGuideSetting} /> : <h1 className="mb-2 text-xl font-medium">{settingsTitle}</h1>}
                <div hidden={settingsSection === 'general'} data-testid="settings-card" className="divide-y divide-border [&>div]:py-4"><div hidden={settingsSection !== 'ai'}><p className="font-medium text-amber-100">AI coach</p><p className="mt-1 text-sm text-muted-foreground">Add an OpenAI API key to use coaching. It stays in this browser and is sent only with your requests.</p><label htmlFor="openai-api-key" className="mt-4 block text-xs font-medium uppercase tracking-[0.14em] text-amber-200/80">OpenAI API key</label><input id="openai-api-key" aria-label="OpenAI API key" type="password" value={openAiKey} onChange={(event) => { setOpenAiKey(event.target.value); saveSettings({ openAiKey: event.target.value }); }} onInput={(event) => { setOpenAiKey(event.currentTarget.value); saveSettings({ openAiKey: event.currentTarget.value }); }} placeholder="sk-…" className="mt-2 h-10 w-full rounded-lg border border-input bg-transparent px-3 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" />{openAiKey ? <Button type="button" variant="ghost" size="sm" className="mt-1 px-0 text-xs text-muted-foreground underline underline-offset-2" onClick={() => { setOpenAiKey(''); saveSettings({ openAiKey: '' }); }} aria-label="Clear OpenAI API key">Clear key</Button> : <p className="mt-2 text-xs text-muted-foreground">No key is configured.</p>}</div>{typeof window !== 'undefined' && showActivitySummarySetting(process.env.NODE_ENV, window.location.hostname) ? <div hidden={settingsSection !== 'ai'} className="py-0"><PracticeActivitySetting enabled={activitySummaryEnabled} onEnabledChange={(enabled) => { setActivitySummaryEnabled(enabled); window.localStorage.setItem(ACTIVITY_SUMMARY_SETTING_KEY, String(enabled)); }} /></div> : null}<div hidden={settingsSection !== 'ai'} className="space-y-3"><div className="flex items-center justify-between gap-4"><div><p className="font-medium text-purple-100">AI memory</p><p className="mt-1 text-sm text-muted-foreground">The coach can remember helpful preferences, abilities, and goals in this browser.</p></div>{aiMemories.length ? <Button type="button" variant="ghost" size="sm" className="text-xs text-muted-foreground underline" onClick={clearAiMemories}>Clear all</Button> : null}</div>{renderSavedMemories()}</div><div hidden={settingsSection !== 'midi'} className="space-y-3"><div className="flex items-start justify-between gap-4"><div><p className="font-medium">MIDI piano</p><p className="mt-1 text-sm text-muted-foreground">Choose connected piano inputs and outputs.</p></div><Button type="button" variant="outline" size="sm" onClick={() => setMidiRefreshToken((current) => current + 1)}>Refresh</Button></div><div className="mt-4 grid gap-4 sm:grid-cols-2"><div className="flex flex-col gap-2"><label htmlFor="midi-piano" className="text-xs font-medium uppercase tracking-[0.14em] text-teal-200/80">Selected input</label><select id="midi-piano" aria-label="Selected MIDI piano input" value={selectedMidiInputId} onChange={(event) => selectMidiInput(event.target.value)} disabled={!midiInputs.length} className="h-10 rounded-lg border border-white/10 bg-black/20 px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"><option value="">Automatic — first available piano</option>{midiInputs.map((input) => <option key={input.id} value={input.id}>{input.name}</option>)}</select></div><div className="flex flex-col gap-2"><label htmlFor="midi-piano-output" className="text-xs font-medium uppercase tracking-[0.14em] text-teal-200/80">Selected output</label><select id="midi-piano-output" aria-label="Selected MIDI piano output" value={selectedMidiOutputId} onChange={(event) => selectMidiOutput(event.target.value)} disabled={!midiOutputs.length} className="h-10 rounded-lg border border-white/10 bg-black/20 px-3 py-1 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"><option value="">Automatic — first available piano</option>{midiOutputs.map((output) => <option key={output.id} value={output.id}>{output.name}</option>)}</select></div></div><p className="mt-3 text-xs text-muted-foreground">{renderMidiStatus()}</p></div><div hidden={settingsSection !== 'midi'} className="flex items-center justify-between gap-4"><div><p className="font-medium">Prefer connected MIDI piano for playback</p><p className="text-sm text-muted-foreground">Use Breezy Piano&apos;s speakers automatically when no MIDI piano is connected.</p></div><Switch aria-label="Prefer connected MIDI piano for playback" checked={playSpeakerThroughMidi} onCheckedChange={saveMidiOutputSetting} disabled={!midiOutputs.length} /></div><div hidden={settingsSection !== 'shortcuts'} className="flex items-center justify-between gap-4"><div><p className="font-medium">Show note names</p><p className="text-sm text-muted-foreground">Display note names on the keyboard.</p></div><Switch aria-label="Show note names" checked={showNoteNames} onCheckedChange={saveNoteNameSetting} /></div><div hidden={settingsSection !== 'midi'} className="flex items-center justify-between gap-4"><div><p className="font-medium">Play app sound for MIDI</p><p className="text-sm text-muted-foreground">Play Breezy Piano&apos;s piano when MIDI notes arrive.</p></div><Switch aria-label="Play app sound for MIDI" checked={playMidiSounds} onCheckedChange={saveMidiSoundSetting} /></div><div hidden={settingsSection !== 'midi'} className="flex items-center justify-between gap-4"><div><p className="font-medium">Lenient MIDI chord matching</p><p className="text-sm text-muted-foreground">Match chord tones across octaves and inversions.</p></div><Switch aria-label="Lenient MIDI chord matching" checked={lenientMidiMatching} onCheckedChange={saveLenientMidiMatchSetting} /></div><div hidden={settingsSection !== 'ai'} className="flex items-center justify-between gap-4"><div><p className="font-medium">AI voice</p><p className="text-sm text-muted-foreground">Speak coach responses using OpenAI when available.</p></div><Switch aria-label="AI voice" checked={aiVoiceEnabled} onCheckedChange={(enabled) => { setAiVoiceEnabled(enabled); saveAiVoiceSetting(enabled); }} /></div><div hidden={settingsSection !== 'ai'} className="flex items-center justify-between gap-4"><div><p className="font-medium">OpenAI real-time voice</p><p className="text-sm text-muted-foreground">Have a live, interruptible voice conversation with your piano coach.</p></div><Switch aria-label="OpenAI real-time voice" checked={aiRealtimeEnabled} onCheckedChange={(enabled) => { setAiRealtimeEnabled(enabled); saveAiRealtimeSetting(enabled); }} /></div><div hidden={settingsSection !== 'ai'} className="flex items-center justify-between gap-4"><div><p className="font-medium">OpenAI transcription</p><p className="text-sm text-muted-foreground">Send microphone dictation to OpenAI. Turn this off to use browser speech recognition.</p></div><Switch aria-label="OpenAI transcription" checked={aiTranscriptionEnabled} onCheckedChange={(enabled) => { setAiTranscriptionEnabled(enabled); saveAiTranscriptionSetting(enabled); }} /></div><div hidden={settingsSection !== 'ai'} className="flex items-center justify-between gap-4"><div><p className="font-medium">Auto-send dictated messages</p><p className="text-sm text-muted-foreground">Send dictated text after a short pause. Manual edits cancel the timer.</p></div><Switch aria-label="Auto-send dictated messages" checked={aiAutoSendEnabled} onCheckedChange={(enabled) => { setAiAutoSendEnabled(enabled); saveAiAutoSendSetting(enabled); }} /></div><div hidden={settingsSection !== 'shortcuts'}><p className="mb-3 font-medium">Keyboard shortcuts</p><p className="mb-3 text-sm text-muted-foreground">Hold Alt/Option and press A W S E D F T G Y H U J K to play notes from C4. Add Shift to raise a note by one semitone.</p><div className="divide-y divide-border">{[['Space', 'Play the current chord'], ['I', 'Cycle chord inversion'], ['K', 'Toggle note names'], ...(process.env.NODE_ENV !== 'production' ? [['L', 'Export guide logs']] : []), ['Escape', 'Clear the chord or leave an input']].map(([key, description]) => <div key={key} className="flex items-center justify-between gap-4 px-4 py-3 text-sm"><span className="text-muted-foreground">{description}</span><kbd className="rounded border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs text-foreground">{key}</kbd></div>)}</div></div></div>
              </div>
              {settingsSection === 'appearance' ? <AppearanceSettingsPanel darkMode={appearanceTheme === 'dark'} onDarkModeChange={updateAppearanceTheme} /> : null}
            </section>
            {settingsSection === 'midi' ? <div className="mx-auto max-w-3xl px-5 pb-8 sm:px-8"><p className="border-t border-border py-3 text-xs leading-relaxed text-muted-foreground"><span className="font-medium text-foreground">Browser MIDI tip:</span> Use a browser with Web MIDI support, such as current Firefox, Chrome, or Edge, and use HTTPS. In Firefox, open the padlock/site-info menu → More site information → Permissions → Accessing MIDI devices → Allow. In Chrome or Edge, open the site controls icon → Site settings → MIDI devices → Allow. Then press Refresh above. Safari does not support Web MIDI.</p></div> : null}
            {settingsSection === 'midi' ? <p className="mt-6 text-center text-xs text-muted-foreground/70">Piano samples: <a className="underline underline-offset-2" href="https://github.com/sfzinstruments/SalamanderGrandPiano" target="_blank" rel="noreferrer">Salamander Grand Piano V3</a> by Alexander Holm, CC BY 3.0.</p> : null}
            </>
          );

  const calculateSelectedSongMode = () => (selectedSongId ? songVisualModes[selectedSongId] ?? 'chords' : 'chords');
  const selectedSongMode = calculateSelectedSongMode();
  const calculateIsFallingNotesView = () => (displayedView === 'songs' && selectedSongMode === 'falling-notes' && Boolean(selectedSongId));
  const isFallingNotesView = calculateIsFallingNotesView();
  const fallingKeyboardCenterNotes = useMemo(() => isFallingNotesView
    ? [...new Set(selectedSongNoteEvents.map((note) => Math.max(21, Math.min(108, note.pitch))))]
    : [], [isFallingNotesView, selectedSongNoteEvents]);
  const calculateGuideNotes = () => (selectedSongUpcomingChord?.midiNotes?.length
    ? selectedSongUpcomingChord.midiNotes
    : selectedSongUpcomingChord ? projectChordNotesToVoicing(parseChord(selectedSongUpcomingChord.name)?.midiNotes ?? [], midiHeldNotes) : []);
  const guideNotes = calculateGuideNotes();
  const noteGuideNotes = selectedSongNoteGuideCluster?.map((note) => note.pitch) ?? [];
  const calculateIsSongGuideComplete = () => (selectedSongGuideChords.length > 0 && selectedSongGuideIndex >= selectedSongGuideChords.length);
  const isSongGuideComplete = calculateIsSongGuideComplete();
  const calculateIsGuideMode = () => (displayedView === 'songs' && selectedSongMode === 'chords' && Boolean(selectedSongId && (songGuidePlaying[selectedSongId] || isSongGuideComplete)));
  const isGuideMode = calculateIsGuideMode();
  useEffect(() => {
    if (!isSongGuideComplete || !microphoneTiming) return;
    const timer = window.setTimeout(() => {
      if (microphoneTimerRef.current !== null) window.clearInterval(microphoneTimerRef.current);
      microphoneTimerRef.current = null;
      microphoneStreamRef.current?.getTracks().forEach((track) => track.stop());
      microphoneStreamRef.current = null;
      setMicrophoneTiming(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isSongGuideComplete, microphoneTiming]);
  const calculateIsNoteGuideMode = () => (displayedView === 'songs' && selectedSongMode !== 'chords' && Boolean(selectedSongId && songGuidePlaying[selectedSongId]));
  const isNoteGuideMode = calculateIsNoteGuideMode();
  const calculateGlobalKeyboardCenterNotes = () => (fallingKeyboardCenterNotes.length
    ? fallingKeyboardCenterNotes
    : displayedView === 'songs' && selectedSongChordLocation && !isGuideMode && !isNoteGuideMode ? selectedKeys : []);
  const globalKeyboardCenterNotes = calculateGlobalKeyboardCenterNotes();
  const calculateGlobalKeyboardHints = () => (isGuideMode ? guideNotes : isNoteGuideMode ? noteGuideNotes : []);
  const globalKeyboardHints = calculateGlobalKeyboardHints();
  const calculateGlobalKeyboardActiveNotes = () => (isGuideMode
    ? notesInExpectedChord(midiHeldNotes, guideNotes, lenientMidiMatching)
    : isNoteGuideMode
      ? (isFallingNotesView ? midiHeldNotes : midiHeldNotes.filter((note) => noteGuideNotes.includes(note)))
      : heldKeyboardNotes(midiHeldNotes));
  const globalKeyboardActiveNotes = calculateGlobalKeyboardActiveNotes();
  const calculateGlobalKeyboardPlayedNotes = () => ([...new Set([
    ...(displayedView === 'songs' ? songSequencePlayedNotes : []),
    ...midiHeldNotes,
  ])]);
  const globalKeyboardPlayedNotes = calculateGlobalKeyboardPlayedNotes();
  const calculatePendingDeletionSong = () => (pendingSongDeletion ? songs.find((song) => song.id === pendingSongDeletion.songId) : undefined);
  const pendingDeletionSong = calculatePendingDeletionSong();
  const calculatePendingDeletionSection = () => (pendingSongDeletion?.sectionId ? pendingDeletionSong?.sections.find((section) => section.id === pendingSongDeletion.sectionId) : undefined);
  const pendingDeletionSection = calculatePendingDeletionSection();
  if (pendingSongDeletion && (!pendingDeletionSong || (pendingSongDeletion.sectionId && !pendingDeletionSection))) setPendingSongDeletion(null);

    const renderSongView = () => ((
            <section data-testid="songs-content" className={`song-chord-layout-container mx-auto w-full max-w-none px-[var(--page-gutter)] ${selectedSongId ? 'pt-3 pb-8 sm:pt-4 lg:py-4' : 'py-8 lg:py-12'} ${sidebarCollapsed ? 'lg:max-w-none' : ''}`}>
              <div className="space-y-3">
                {songs.filter((song) => song.id === selectedSongId).length ? songs.filter((song) => song.id === selectedSongId).map((song) => {
                  const mode = resolveSongViewMode(songVisualModes[song.id], songViewFeatures);
                  const transposeOffset = song.transposeOffset ?? 0;
                  const chordOverview = mode === 'chords' ? songChordOverviewFor(song, transposeOffset) : null;
                  const renderSongLayout = () => (!isFallingNotesView ? chordOverview ? <div data-testid="song-chord-layout" data-overview-expanded={songChordOverviewExpanded[song.id] ?? true} style={{ '--song-overview-pane-fr': `${songOverviewShare}fr`, '--song-sections-pane-fr': `${1 - songOverviewShare}fr` } as CSSProperties} className="song-chord-layout">
                      <div data-testid="song-chord-overview-pane" className="song-chord-overview-pane">
                        <SongChordOverview
                        defaultZoom={globalPianoZoom}
                        songKey={chordOverview.key}
                        chords={chordOverview.chords}
                        range={chordOverview}
                        showNoteNames={showNoteNames}
                        showSongKey={!selectedSongId}
                        expanded={songChordOverviewExpanded[song.id] ?? true}
                        onExpandedChange={(expanded) => setSongChordOverviewExpandedState(song.id, expanded)}
                        onSongKeyChange={(displayedKey) => {
                          const songKey = songKeyForEdit(displayedKey, transposeOffset);
                          if (!songKey) return;
                          updateSong(song.id, { songKey });
                          logAppEvent('song.chord_overview.key_edit_saved', { songId: song.id, songKey: displayedKey });
                        }}
                        onInvalidSongKey={(reason) => logAppEvent('song.chord_overview.key_edit_rejected', { songId: song.id, reason })}
                        keyEditorCommand={songKeyEditorCommand?.songId === song.id ? songKeyEditorCommand : undefined}
                        onKeyEditorCommandHandled={consumeSongKeyEditorCommand}
                        />
                      </div>
                      {/* oxlint-disable jsx-a11y/prefer-tag-over-role -- This interactive separator is vertical; an hr represents a horizontal rule. */}
                      <div
                        data-testid="song-chord-pane-resizer"
                        className="song-chord-pane-resizer"
                        role="separator"
                        aria-label="Resize chord overview and song sections"
                        aria-orientation="vertical"
                        aria-valuemin={30}
                        aria-valuemax={70}
                        aria-valuenow={Math.round(songOverviewShare * 100)}
                        aria-valuetext={`Chord overview ${Math.round(songOverviewShare * 100)} percent`}
                        tabIndex={0}
                        onPointerDown={(event) => {
                          event.preventDefault();
                          event.currentTarget.setPointerCapture(event.pointerId);
                          songPaneResizeRef.current = { pointerId: event.pointerId, songId: song.id, share: songOverviewShare };
                        }}
                        onPointerMove={(event) => {
                          const activeResize = songPaneResizeRef.current;
                          if (!activeResize || activeResize.pointerId !== event.pointerId) return;
                          const layout = event.currentTarget.parentElement;
                          if (!layout) return;
                          activeResize.share = songOverviewShareFromPointer(layout, event.clientX);
                          setSongOverviewShare(activeResize.share);
                        }}
                        onPointerUp={(event) => {
                          const activeResize = songPaneResizeRef.current;
                          if (!activeResize || activeResize.pointerId !== event.pointerId) return;
                          const layout = event.currentTarget.parentElement;
                          const share = layout ? songOverviewShareFromPointer(layout, event.clientX) : activeResize.share;
                          event.currentTarget.releasePointerCapture(event.pointerId);
                          songPaneResizeRef.current = null;
                          commitSongOverviewShare(activeResize.songId, share, 'drag');
                        }}
                        onPointerCancel={() => { songPaneResizeRef.current = null; }}
                        onKeyDown={(event) => {
                          const layout = event.currentTarget.parentElement;
                          if (!layout) return;
                          const bounds = songOverviewShareBounds(layout);
                          const step = event.shiftKey ? 0.01 : 0.05;
                          let nextShare: number | null = null;
                          if (event.key === 'ArrowLeft') nextShare = songOverviewShare + step;
                          if (event.key === 'ArrowRight') nextShare = songOverviewShare - step;
                          if (event.key === 'Home') nextShare = bounds.min;
                          if (event.key === 'End') nextShare = bounds.max;
                          if (nextShare === null) return;
                          event.preventDefault();
                          setSongOverviewShareFromKeyboard(song.id, layout, nextShare);
                        }}
                      />
                      {/* oxlint-enable jsx-a11y/prefer-tag-over-role */}
                      <div data-testid="song-sections-pane" className="song-sections-pane space-y-0.5">
                        {song.sections.length ? song.sections.map((section, sectionIndex) => <Fragment key={section.id}>{renderSongSection(song, section, sectionIndex)}{renderSongSectionInsert(song, section, sectionIndex)}</Fragment>) : renderEmptySongSections(song)}
                      </div>
                    </div> : <div data-testid="song-sections-pane" className="song-sections-pane space-y-0.5">
                      {song.sections.length ? song.sections.map((section, sectionIndex) => <Fragment key={section.id}>{renderSongSection(song, section, sectionIndex)}{renderSongSectionInsert(song, section, sectionIndex)}</Fragment>) : renderEmptySongSections(song)}
                    </div> : null);
                  const songSpotifyAccess = () => (spotifyEligibility === 'signed-out' ? 'disconnected' : spotifyEligibility === 'breezy-plan-restricted' ? 'breezy-plan-restricted' : spotifyEligibility === 'allowed' || spotifyEligibility === 'checking' ? spotifyPlaybackAccess[song.id] : undefined);
                  return <div data-testid="song-card" key={song.id} className={`${selectedSongId ? 'space-y-1' : 'space-y-3'} ${songChordOverviewExpanded[song.id] === false ? 'song-card-overview-minimized' : ''}`}>
                    <div>
                      <SongHeaderPortal targetId={selectedSongId === song.id ? 'song-header-controls' : null}><SongHeaderLayout
                        settings={<SongPlaybackSettings id={`song-bpm-${song.id}`} bpm={normalizeSongBpm(song.bpm)} onBpmChange={(bpm) => updateSong(song.id, { bpm: normalizeSongBpm(bpm) })} canPlay={Boolean(mode === 'falling-notes' ? selectedSongNoteEvents.length : selectedSongGuideChords.length)} playing={songGuidePlaying[song.id] ?? false} onTogglePlay={() => toggleSongGuidePlayback(song)} waitForNotes={songWaitForNotes[song.id] ?? true} onToggleWaitForNotes={() => setSongWaitForNotesMode(song, !(songWaitForNotes[song.id] ?? true))} metronomeEnabled={songMetronomeEnabled[song.id] ?? true} onToggleMetronome={() => setSongMetronome(song.id, !(songMetronomeEnabled[song.id] ?? true))} microphoneTiming={microphoneTiming} onToggleMicrophoneTiming={isGuideMode && !isSongGuideComplete ? () => void toggleMicrophoneTiming(song.id) : undefined} bpmDisabled={songGuideCountingIn[song.id] ?? false} transposeOffset={transposeOffset} onTranspose={(offset) => updateSong(song.id, { transposeOffset: offset })} songKey={songChordOverviewFor(song, transposeOffset).key} onEditSongKey={() => { setSongVisualModes((current) => ({ ...current, [song.id]: 'chords' })); songKeyEditorCommandIdRef.current += 1; setSongKeyEditorCommand({ songId: song.id, id: songKeyEditorCommandIdRef.current, operation: 'open' }); }} visualMode={mode} visualModes={enabledSongViewModes(songViewFeatures)} onVisualModeChange={(next) => setSongVisualModes((current) => ({ ...current, [song.id]: next }))} />}
                        actions={
                          <>
                          <div data-testid="spotify-controls-box" aria-label="Spotify controls" className="flex items-center gap-1 rounded-lg border border-white/10 p-1">
                            <SpotifyTrackMenu title={song.title} hasTrack={Boolean(song.spotifyTrackUrl)} access={songSpotifyAccess()} onConnect={openSettings} onOpenApp={() => openSpotifyApp(song)} onOpenWeb={() => openSpotifyTrack(song)} onAddTrack={() => openSpotifyTrack(song)} />
                            {song.spotifyTrackUrl && selectedSongId === song.id ? <SpotifyTrackControls title={song.title} trackUrl={song.spotifyTrackUrl} breezyPlanRestricted={spotifyEligibility === 'breezy-plan-restricted'} disconnected={spotifyEligibility === 'signed-out'} onAccessChange={(access) => setSpotifyPlaybackAccess((current) => current[song.id] === access ? current : { ...current, [song.id]: access })} /> : null}
                          </div>
                          </>
                        }
                      /></SongHeaderPortal>
                    </div>
                    {renderSongLayout()}
                  </div>;
                }) : <Card className="border-dashed border-white/10 bg-transparent shadow-none"><CardContent className="p-6 text-sm text-muted-foreground">{selectedSongId ? 'This song has no saved sections.' : 'Your saved songs will appear here. Use the plus button beside Songs to create one.'}</CardContent></Card>}
              </div>
            </section>
          ));
  const renderCreateSongView = () => ((
            <section className={`mx-auto max-w-2xl px-[var(--page-gutter)] py-8 lg:py-12 ${sidebarCollapsed ? 'lg:max-w-none' : ''}`}>
              <Card className="border-white/8 bg-card/80 shadow-xl backdrop-blur"><CardHeader><CardTitle>Create a song</CardTitle><CardDescription>Enter a title and artist to save it.</CardDescription></CardHeader><CardContent className="space-y-4"><form onSubmit={(event) => { event.preventDefault(); saveSong(); }} className="space-y-4"><Input aria-label="Song title" placeholder="Song title" value={songTitle} onChange={(event) => setSongTitle(event.target.value)} /><Input aria-label="Artist" placeholder="Artist" value={songArtist} onChange={(event) => setSongArtist(event.target.value)} />
                  <div><Button type="submit" className="bg-amber-400 text-zinc-950 hover:bg-amber-300" disabled={!songTitle.trim() || !songArtist.trim()}>Save song</Button></div>
                </form></CardContent></Card>
            </section>
          ));
  const renderPinnedView = () => ((
            <section data-testid="pinned-content" className={`mx-auto max-w-4xl px-[var(--page-gutter)] pt-3 pb-8 sm:pt-4 lg:py-4 ${sidebarCollapsed ? 'lg:max-w-none' : ''}`}>
              <div className="space-y-5">
                {pinnedChords.length ? <div className="flex flex-wrap gap-1.5">{pinnedChords.map((chord) => <button key={chord} type="button" aria-pressed={selectedPinnedChord === chord} onClick={() => selectPinnedChord(chord)} className={`rounded-md border px-2.5 py-1 font-mono text-sm transition-colors ${selectedPinnedChord === chord ? 'border-amber-300 bg-amber-300/15 text-amber-100' : 'border-white/10 bg-white/5 hover:border-amber-300/50'}`}>{chord}</button>)}</div> : <p className="rounded-lg border border-dashed border-white/10 p-6 text-sm text-muted-foreground">Pin a chord from the Chord explorer to see it here.</p>}
                {selectedPinnedChord && selectedChord ? <ChordExplorerDetails chord={selectedChord} theory={selectedTheory} pinned={pinnedChords.includes(selectedChord.name)} onPlay={() => playChord(selectedKeys)} onTogglePin={() => togglePinnedChord(selectedChord.name)} compact /> : null}
              </div>
            </section>
          ));

  const renderSelectedView = () => {
    if (displayedView === 'pinned') return renderPinnedView();
    if (displayedView === 'songs-create') return renderCreateSongView();
    if (displayedView === 'songs' && !selectedSongId) return (
            <section data-testid="songs-content" className={`mx-auto w-full max-w-4xl px-[var(--page-gutter)] pt-3 pb-8 sm:pt-4 lg:py-4 ${sidebarCollapsed ? 'lg:max-w-none' : ''}`}>
              <p data-testid="songs-empty-selection" className="text-sm text-muted-foreground">Select a song from the left menu.</p>
            </section>
          );
    if (displayedView === 'songs' && selectedSongId === '__legacy__') return (
            <section data-testid="songs-content" className={`mx-auto w-full max-w-4xl px-[var(--page-gutter)] ${selectedSongId ? 'pt-3 pb-8 sm:pt-4 lg:py-4' : 'py-8 lg:py-12'} ${sidebarCollapsed ? 'lg:max-w-none' : ''}`}>
              <div className="space-y-3">
              </div>
            </section>
          );
    if (displayedView === 'songs') return renderSongView();
    return null;
  };

  const renderRecognizedChord = (selectedChord: ParsedChord) => ((
                  <ChordExplorerDetails
                    chord={selectedChord}
                    theory={selectedTheory}
                    pinned={pinnedChords.includes(selectedChord.name)}
                    onPlay={() => playChord(selectedKeys)}
                    onTogglePin={() => togglePinnedChord(selectedChord.name)}
                    midiAnalysis={midiAnalysis}
                    inversions={baseChord && !baseChord.name.includes('/') ? inversions : []}
                    selectedInversion={selectedInversion}
                    onSelectInversion={(nextInversion) => {
                      setSelectedInversion(nextInversion);
                      const nextKeys = inversions[nextInversion]?.midiNotes ?? selectedKeys;
                      selectedKeysRef.current = nextKeys;
                      setSelectedKeys(nextKeys);
                      rememberRecognizedChord(nextKeys, baseChord?.name ?? chordQuery, nextInversion);
                    }}
                  />
                ));
  const renderSelectedChordDetails = () => (selectedChord ? renderRecognizedChord(selectedChord) : selectedSingleNote ? (
                  <div className="min-h-48 rounded-xl border border-teal-300/20 bg-teal-300/5 p-4">
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-teal-200/80">Detected note</p>
                    <p className="mt-2 font-heading text-4xl font-semibold tracking-tight text-teal-100">{selectedSingleNote}</p>
                    <p className="mt-1 text-sm text-muted-foreground">A single note is being held.</p>
                  </div>
                ) : hasChordQuery ? (
                  <div
                    role="alert"
                    className="flex min-h-48 items-start gap-3 rounded-xl border border-white/8 bg-black/15 p-4"
                  >
                    <CircleAlert className="mt-0.5 shrink-0 text-red-500" />
                    <div>
                      <p className="font-medium text-foreground">
                        Chord not recognized
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Try Fadd9, Dm7, C/E, G9, or another common chord symbol.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="min-h-48 rounded-xl border border-white/8 bg-black/15 p-4">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-[0.14em] text-muted-foreground">
                          Symbol
                        </p>
                        <p className="mt-1 font-heading text-4xl font-semibold tracking-tight text-muted-foreground/60">
                          Symbol
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Name
                        </p>
                      </div>
                    </div>
                    <div className="mt-4">
                      <span className="mb-2 block text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                        Inversion
                      </span>
                      <ToggleGroup
                        multiple={false}
                        value={[]}
                        variant="outline"
                        size="sm"
                        spacing={0}
                        className="grid w-[calc(100%-1px)] max-w-full grid-cols-4 sm:grid-cols-3"
                      >
                        {[0, 1, 2].map((index) => (
                          <ToggleGroupItem
                            key={index}
                            value={String(index)}
                            disabled
                            className="min-w-0 px-1 text-xs"
                          >
                            {inversionName(index)
                              .replace(' position', '')
                              .replace(' inversion', '')}
                          </ToggleGroupItem>
                        ))}
                      </ToggleGroup>
                    </div>
                  </div>
        ));
  const renderCameraPlaceholder = () => (!cameraActive ? (
                  <div className="absolute inset-0 grid place-items-center p-8 text-center">
                    <div>
                      <span className="mx-auto mb-4 grid size-16 place-items-center rounded-2xl border border-white/10 bg-white/5 text-zinc-400">
                        <CameraOff className="size-7" />
                      </span>
                      <p className="font-medium text-zinc-200">
                        Your keyboard will appear here
                      </p>
                      <p className="mt-1 max-w-sm text-sm text-zinc-500">
                        Video stays on this device unless local recognition is
                        enabled.
                      </p>
                    </div>
                  </div>
                ) : null);
  const renderDetectedChordName = () => (detectedChord?.displayName ? (
                      <span className="text-sm text-muted-foreground">
                        {detectedChord.displayName}
                      </span>
                    ) : detectedNotes.length === 1 ? <span className="text-sm text-muted-foreground">Single note</span> : null);
  const renderDetectedNames = () => (detectedNames.length ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {detectedNames.map((name) => (
                        <Badge
                          key={name}
                          data-testid={`detected-note-${name}`}
                          className="bg-teal-300/12 text-teal-100"
                        >
                          {name}
                        </Badge>
                      ))}
                      <span className="self-center text-xs text-muted-foreground">
                        {Math.round(confidence * 100)}% model confidence
                      </span>
                    </div>
                  ) : null);
  const renderCameraControls = () => (cameraActive ? (
                  <Button variant="outline" size="lg" onClick={stopCamera}>
                    <CameraOff /> {demoMode ? 'Stop replay' : 'Stop camera'}
                  </Button>
                ) : (
                  <Button
                    size="lg"
                    className="bg-amber-400 text-zinc-950 hover:bg-amber-300"
                    onClick={startCamera}
                  >
                    <Camera /> Start camera
                  </Button>
                ));
  const renderCameraStatus = () => (demoMode
                    ? 'Replay active'
                    : cameraActive
                      ? 'Camera ready'
                      : 'Camera off');
  const renderCameraDescription = () => (demoMode
                  ? 'Deterministic integration replay using a synthetic keyboard fixture.'
                  : 'Place the phone above the keyboard, then align the keys inside the guide.');
  const renderCameraPanel = () => (liveCameraEnabled ? (
          <Card className="border-white/8 bg-card/80 py-0 shadow-2xl backdrop-blur">
            <CardHeader className="border-b border-white/8 py-4">
              <CardTitle className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Camera className="size-4 text-amber-300" />
                  Live chord camera
                </span>
                <Badge
                  variant="outline"
                  className="border-white/10 text-muted-foreground"
                >
                  {renderCameraStatus()}
                </Badge>
              </CardTitle>
              <CardDescription>
                {renderCameraDescription()}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-0">
              <div className="relative aspect-video min-h-72 overflow-hidden bg-zinc-950">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className={
                    demoMode
                      ? 'hidden'
                      : 'absolute inset-0 size-full object-cover'
                  }
                />
                {demoMode ? (
                  <Image
                    src="/demo-keyboard.jpg"
                    alt="Synthetic keyboard fixture"
                    fill
                    priority
                    unoptimized
                    sizes="(min-width: 1024px) 60vw, 100vw"
                    className="object-cover"
                  />
                ) : null}
                <canvas
                  ref={canvasRef}
                  width="800"
                  height="144"
                  className="hidden"
                />

                {renderCameraPlaceholder()}

                <div className="pointer-events-none absolute inset-x-[6%] top-1/2 aspect-[50/9] -translate-y-1/2 rounded-lg border-2 border-amber-300/80 shadow-[0_0_0_999px_rgb(0_0_0/18%)]">
                  <span className="absolute -left-0.5 -top-0.5 size-4 border-l-2 border-t-2 border-white" />
                  <span className="absolute -right-0.5 -top-0.5 size-4 border-r-2 border-t-2 border-white" />
                  <span className="absolute -bottom-0.5 -left-0.5 size-4 border-b-2 border-l-2 border-white" />
                  <span className="absolute -bottom-0.5 -right-0.5 size-4 border-b-2 border-r-2 border-white" />
                </div>

                <div className="absolute bottom-4 left-4 flex items-center gap-2 rounded-lg border border-white/10 bg-black/65 px-3 py-2 text-xs text-zinc-300 backdrop-blur">
                  <ScanLine className="size-4 text-amber-300" />
                  Align the full keyboard inside the frame
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 p-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Detected chord
                  </p>
                  <div className="mt-1 flex items-baseline gap-3">
                    <strong
                      data-testid="detected-chord"
                      className="font-heading text-3xl tracking-tight text-zinc-300"
                    >
                      {detectedChord?.name ??
                        (detectedNotes.length === 1 ? detectedNames[0] :
                        (detectedNotes.length ? '?' : '--'))}
                    </strong>
                    {renderDetectedChordName()}
                    <span className="text-sm text-muted-foreground">
                      {recognitionStatus}
                    </span>
                  </div>
                  {renderDetectedNames()}
                </div>
                {renderCameraControls()}
              </div>
            </CardContent>
          </Card>
        ) : null);

  const renderChordExplorerView = () => {


    return (displayedView !== 'chord-explorer' ? null : <div
        data-testid="chord-explorer-content"
        className={
          liveCameraEnabled
            ? `relative mx-auto grid max-w-7xl gap-5 px-5 pt-3 pb-8 sm:px-8 sm:pt-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.85fr)] lg:py-4 ${sidebarCollapsed ? 'lg:max-w-none' : ''}`
            : `relative mx-auto max-w-4xl px-[var(--page-gutter)] pt-3 pb-8 sm:pt-4 lg:py-4 ${sidebarCollapsed ? 'lg:max-w-none' : ''}`
        }
      >
        {renderCameraPanel()}

        <section data-testid="chord-explorer-panel" className="flex flex-col gap-5">
          <div className="space-y-5">
                <label className="block" htmlFor="chord-name">
                  <span className="mb-2 block text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
                    Chord name
                  </span>
                  <div className="relative">
                    {chordCompletion ? (
                      <span
                        aria-hidden="true"
                        data-testid="chord-autocomplete"
                        className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-lg font-semibold text-muted-foreground/40"
                      >
                        <span className="text-foreground">{chordQuery}</span>
                        {chordCompletion.slice(chordQuery.length)}
                      </span>
                    ) : null}
                    <Input
                      id="chord-name"
                      value={chordQuery}
                      onChange={(event) =>
                        handleChordNameChange(event.target.value)
                      }
                      onFocus={() => setChordInputFocused(true)}
                      onBlur={() => setChordInputFocused(false)}
                      onKeyDown={(event) => {
                        if (event.key === 'Tab' && chordCompletion) {
                          event.preventDefault();
                          handleChordNameChange(chordCompletion);
                        }
                      }}
                      placeholder="Try Fadd9, Dm7, C/E or G9"
                      className={`relative z-10 h-12 border-white/10 bg-transparent px-4 text-lg font-semibold focus-visible:border-amber-300 focus-visible:ring-amber-300/20 ${chordCompletion ? 'text-transparent caret-foreground' : ''}`}
                      aria-invalid={Boolean(chordQuery.trim() && !selectedChord)}
                      suppressHydrationWarning
                    />
                  </div>
                </label>

                {renderSelectedChordDetails()}

          </div>
        </section>
          </div>);
  };

const renderHeaderIdentity = () => (selectedSongForHeader ? <><div className="min-w-36"><Input aria-label={`${selectedSongForHeader.title} song name`} value={selectedSongForHeader.title} onChange={(event) => updateSong(selectedSongForHeader.id, { title: event.target.value })} className="h-7 border-transparent bg-transparent px-0 font-heading text-lg font-semibold tracking-tight focus-visible:border-white/10" /><div className="flex items-center text-xs text-muted-foreground"><span>By </span><Input aria-label={`${selectedSongForHeader.title} artist name`} value={selectedSongForHeader.artist} onChange={(event) => updateSong(selectedSongForHeader.id, { artist: event.target.value })} className="h-6 flex-1 border-transparent bg-transparent px-1 text-xs text-muted-foreground focus-visible:border-white/10" /></div></div></> : <div><p className="font-heading text-lg font-semibold tracking-tight">{pageHeading}</p><p className="text-xs text-muted-foreground">{pageSubheading}</p></div>);
  const renderMobileSongMenu = () => (displayedView === 'songs' && selectedSongId ? <div className="relative ml-auto lg:hidden"><Button type="button" variant="ghost" size="icon-sm" aria-label="Song menu" onClick={() => setSongMenuOpen((current) => !current)}><MoreHorizontal /></Button>{songMenuOpen ? <div className="absolute right-0 top-full z-40 mt-2 w-36 rounded-lg border border-white/10 bg-zinc-950 p-1 shadow-xl"><button type="button" className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm text-red-300 hover:bg-white/10" onClick={() => requestSongDeletion(selectedSongId)}><Trash2 className="size-4" /> Delete song</button></div> : null}</div> : null);
  const renderNewSongShortcut = () => (shouldShowNewSongShortcut(activeView) ? <Button type="button" className={`fixed bottom-52 left-5 z-40 rounded-full bg-amber-400 px-4 text-zinc-950 shadow-[0_8px_28px_rgb(245_158_11/30%)] transition-all duration-300 ease-out hover:bg-amber-300 lg:hidden ${sidebarOpen ? 'translate-x-0 opacity-100' : '-translate-x-24 pointer-events-none opacity-0'}`} onClick={() => { setActiveView('songs-create'); setSidebarOpen(false); }}><Plus /> New song</Button> : null);
  const renderCameraError = () => (cameraError ? (
        <div className="fixed inset-x-5 bottom-52 z-20 mx-auto max-w-xl">
          <Alert variant="destructive" className="bg-zinc-950 shadow-2xl">
            <CircleAlert />
            <AlertTitle>Camera unavailable</AlertTitle>
            <AlertDescription>{cameraError}</AlertDescription>
          </Alert>
        </div>
      ) : null);
  const renderPianoKeyboard = () => (globalPianoReady ? "visible" : "hidden");
  const renderFallingNotes = () => (isFallingNotesView && selectedSong ? <SongNoteTimeline song={selectedSong} playing={Boolean(songGuidePlaying[selectedSong.id])} guided={Boolean(songGuidePlaying[selectedSong.id])} playedNotes={midiHeldNotes} playbackFrame={songGuidePlaying[selectedSong.id] ? selectedSongPlaybackFrame : undefined} keyboardAligned keyboardScrollLeft={globalKeyboardScrollLeft} keyboardZoom={globalPianoZoom} /> : null);
  const renderAppShell = () => (
    <main
      data-app-shell
      style={{ '--global-piano-zoom': globalPianoZoom } as CSSProperties}
      className="min-h-screen overflow-hidden bg-background text-foreground"
      onKeyDownCapture={(event) => {
        if (event.key !== 'Tab' || !(event.target instanceof HTMLElement) || !event.target.closest('[data-testid="song-card"]')) return;
        const region = event.target.closest<HTMLElement>('[data-testid="main-scroll-region"]');
        if (region) lyricsFocusScrollRef.current = { region, top: region.scrollTop };
      }}
    >
      <AccountAuthDialog key={authDialogStatus || 'default'} open={authDialogOpen} initialStatus={authDialogStatus} onOpenChange={handleAuthDialogChange} />
      <SettingsDialogFrame open={activeView === 'settings'} section={settingsSection} onSelect={setSettingsSection} onClose={closeSettings}>
        <div hidden={settingsSection !== 'general'} className={`mx-auto max-w-3xl px-5 pt-1 pb-8 sm:px-8 lg:pb-12 ${sidebarCollapsed ? 'lg:max-w-none' : ''}`}>
          <div data-settings-section="general" data-testid="settings-section-general">
            <h1 className="mb-2 text-xl font-medium">Account sync</h1>
            <AccountSettings data={accountData} onLoad={applyAccountData} showHeading={false} onLoadChats={(chats) => window.dispatchEvent(new CustomEvent('breezypiano-account-chat-load', { detail: chats }))} onAccountModeChange={setPersistenceMode} persistenceMode={accountMode} onAccountReadyChange={setAccountReady} onSpotifyEligibilityChange={setSpotifyEligibility} onReset={resetAccountData} onRequestSignIn={() => setAuthDialogOpen(true)} onAccountSummaryChange={updateSidebarAccount} onOAuthCallbackError={handleOAuthCallbackError} onSignOut={handleAccountSignOut} onSignInComplete={handleAuthSignInComplete} />
          </div>
        </div>
        {settingsSection === 'general' ? null : renderSettingsContent()}
      </SettingsDialogFrame>
      <div data-theme-backdrop className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_15%_0%,rgb(245_158_11/13%),transparent_38%),radial-gradient(circle_at_90%_15%,rgb(45_212_191/10%),transparent_32%)]" />
      <div className="relative flex min-h-screen">
        {sidebar}
        {sidebarOpen ? <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 bg-black/60 lg:hidden" onClick={() => setSidebarOpen(false)} /> : null}
        <div data-testid="main-scroll-region" className={'min-w-0 flex-1 lg:h-screen lg:min-h-0 lg:overflow-y-auto ' + (isFallingNotesView ? 'pb-[calc(100dvh_-_247px)] sm:pb-[calc(100dvh_-_191px)] lg:pb-[calc(100dvh_-_175px)]' : 'pb-[calc(var(--global-piano-dock-height)_+_4rem)]')}>
          <header data-testid="app-page-header" className="app-input-surface border-b border-white/8 backdrop-blur-xl">
            <div className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-8">
              <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu /></Button>
              <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2">{renderHeaderIdentity()}</div>
              {selectedSongForHeader ? <div id="song-header-controls" data-testid="song-header-controls" className="basis-full min-w-0 overflow-visible lg:basis-auto lg:flex-1" /> : null}
              {renderMobileSongMenu()}
            </div>
          </header>



          {renderSelectedView()}
          {renderChordExplorerView()}
      {renderCameraError()}
      <Dialog open={Boolean(spotifyPromptSongId)} onOpenChange={(open) => { if (!open) setSpotifyPromptSongId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Spotify track</DialogTitle>
            <DialogDescription>Paste a Spotify track URL, or ask B.B. to find it for you.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); saveSpotifyTrack(); }} className="space-y-3">
            <Input aria-label="Spotify track URL" placeholder="https://open.spotify.com/track/..." value={spotifyUrlDraft} onChange={(event) => { setSpotifyUrlDraft(event.target.value); setSpotifyUrlError(null); }} />
            {spotifyUrlError ? <p role="alert" className="text-sm text-red-300">{spotifyUrlError}</p> : null}
            <DialogFooter><Button type="submit" className="bg-amber-400 text-zinc-950 hover:bg-amber-300">Save link</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(!aiActionConfirmationPending && pendingDeletionSong && (!pendingSongDeletion?.sectionId || pendingDeletionSection))} onOpenChange={(open) => { if (!open) cancelSongDeletion(); }}>
        <DialogContent data-testid="song-deletion-confirmation">
          <DialogHeader>
            <DialogTitle>{pendingDeletionSection ? `Delete “${pendingDeletionSection.name || 'Section'}”?` : `Delete “${pendingDeletionSong?.title || 'Untitled song'}”?`}</DialogTitle>
            <DialogDescription>{pendingDeletionSection ? `This will remove the section from “${pendingDeletionSong?.title || 'Untitled song'}”.` : 'This will remove the song and all of its sections.'}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={cancelSongDeletion}>Cancel</Button>
            <Button type="button" variant="destructive" onClick={confirmSongDeletion}>{pendingDeletionSection ? 'Delete section' : 'Delete song'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <AiCoach
        apiKey={openAiKey}
        dictationRequest={coachDictationRequest}
        aiVoiceEnabled={aiVoiceEnabled}
        aiTranscriptionEnabled={aiTranscriptionEnabled}
        aiRealtimeEnabled={aiRealtimeEnabled}
        autoSendEnabled={aiAutoSendEnabled}
        midiActive={midiHeldNotes.length > 0}
        inputNotes={midiActiveNotes}
        leftBoundary={sidebarCollapsed ? 80 : sidebarWidth}
        open={aiCoachOpen}
        onOpenChange={setAiCoachOpen}
        context={aiContextPulse}
        persistenceMode={accountMode}
        accountReady={accountReady}
        memories={aiMemories}
        onMemoriesChange={updateAiMemories}
        onAction={applyAiAction}
        describeActionForConfirmation={describeActionForConfirmation}
        onConfirmationPendingChange={setAiActionConfirmationPending}
        voiceConfirmationToken={pendingSongDeletion}
        onVoiceConfirmation={(transcript) => handleSongDeletionVoiceConfirmation(pendingSongDeletion?.sectionId ? 'delete_section' : pendingSongDeletion ? 'delete_song' : undefined, transcript, confirmSongDeletion, cancelSongDeletion)}
        activityEnabled={typeof window === 'undefined' ? true : includeActivitySummary(window.localStorage, process.env.NODE_ENV)}
        activityUserId={activityUserId}
        onReadCapability={readCapability}
      />
      <div ref={globalPianoDockRef} data-testid="global-piano-dock" style={{ visibility: renderPianoKeyboard() }} className="fixed inset-x-0 bottom-0 z-50 border-t border-foreground/15 bg-[var(--piano-dock-background,var(--background))] p-2 sm:p-3">
        {renderFallingNotes()}
        <PianoKeyboard
          zoom={globalPianoZoom}
          activeNotes={globalKeyboardActiveNotes}
          previewNotes={isGuideMode && Boolean(selectedSongId && songGuidePlaying[selectedSongId]) ? [] : selectedKeys}
          centerPreviewNotesWithActive
          initialCenterNote={60}
          centerNotes={globalKeyboardCenterNotes}
          playedNotes={globalKeyboardPlayedNotes}
          playedNotesStrong={Boolean(midiMatchedChord)}
          hintNotes={globalKeyboardHints}
          guided={isGuideMode}
          centerActiveNotes={!isGuideMode && !isNoteGuideMode}
          onScrollLeftChange={setGlobalKeyboardScrollLeft}
          scrollLeft={globalKeyboardScrollLeft}
          ariaLabel="Global piano keyboard"
          interactive
          onToggleNote={toggleSelectedKey}
          showNoteNames={showNoteNames}
          className="h-24 rounded-none border-0 shadow-none sm:h-32 lg:h-36"
        />
      </div>
      {renderNewSongShortcut()}
        </div>
      </div>
    </main>
  );

  return renderAppShell();
}
