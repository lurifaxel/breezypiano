import { normalizeSpotifyTrackUrl } from './spotify.ts';
import { parseSongKey } from './song-chord-overview.ts';
import { progressionChordCount } from './song-edit.ts';
import { compactAiSongSections } from './compact-ai-song.ts';

export type AiPreferenceName = 'showNoteNames' | 'playMidiSounds' | 'playSpeakerThroughMidi' | 'lenientMidiMatching' | 'verboseGuideLogging' | 'aiVoiceEnabled' | 'aiTranscriptionEnabled' | 'sidebarCollapsed';

export type AiAction =
  | { type: 'navigate'; view: string; songId?: string }
  | { type: 'manage_chat'; command: 'open' | 'close' | 'top' | 'up' | 'down' | 'bottom' | 'first-example' | 'example'; exampleIndex?: number }
  | { type: 'interact_with_dialog'; operation: 'activate' | 'fill' | 'select' | 'dismiss'; label: string; value?: string }
  | { type: 'create_song'; title: string; artist: string; groupId?: string; spotifyTrackUrl?: string; arrangement?: 'compact' | 'full'; sections?: AiCreatedSongSection[] }
  | { type: 'set_song_spotify'; songId: string; spotifyTrackUrl: string }
  | { type: 'rename_song'; songId: string; title?: string; artist?: string }
  | { type: 'add_section'; songId: string; name: string; progression?: string; lyrics?: string }
  | { type: 'set_section_lyrics'; songId: string; sectionId: string; lyrics: string }
  | { type: 'set_chord_groups'; songId: string; sectionId: string; left: number[]; right: number[] }
  | { type: 'clone_section'; songId: string; sectionId: string }
  | { type: 'edit_song_chord'; songId: string; sectionId: string; chordIndex: number; chord: string }
  | { type: 'add_chord'; songId: string; sectionId: string; chord: string }
  | { type: 'add_sequence'; songId: string; sectionId: string; notes: Array<{ pitch: number; start: number; duration: number }> }
  | { type: 'pin_chord'; chord: string }
  | { type: 'transpose_song'; songId: string; semitones: number }
  | { type: 'set_section_repeats'; songId: string; sectionId: string; repeats: number }
  | { type: 'set_repeat_region'; songId: string; repeatId: string; startMeasureId: string; endMeasureId: string; times: number }
  | { type: 'set_chord_mode'; songId: string; sectionId: string; chordIndex: number; mode: 'chord' | 'sequence' }
  | { type: 'rename_section'; songId: string; sectionId: string; name: string }
  | { type: 'rename_song_group'; groupId: string; name: string }
  | { type: 'reorder_chords'; songId: string; sectionId: string; sourceIndex: number; targetIndex: number; position?: 'before' | 'after' }
  | { type: 'group_chords'; songId: string; sectionId: string; firstIndex: number; secondIndex: number }
  | { type: 'select_chord'; chord: string }
  | { type: 'play_chord'; chord: string }
  | { type: 'set_preference'; name: AiPreferenceName; value: boolean }
  | { type: 'set_song_bpm'; songId: string; bpm: number }
  | { type: 'set_song_playback'; songId: string; playing: boolean }
  | { type: 'set_song_playing'; songId: string; playing: boolean }
  | { type: 'set_song_wait_for_notes'; songId: string; waitForNotes: boolean }
  | { type: 'set_song_metronome'; songId: string; enabled: boolean }
  | { type: 'set_song_chord_overview'; songId: string; expanded: boolean }
  | { type: 'zoom_song_chord_overview'; songId: string; operation: 'in' | 'out' | 'reset' }
  | { type: 'zoom_global_piano'; operation: 'in' | 'out' | 'reset' }
  | { type: 'set_song_chord_pane_split'; songId: string; overviewPercent: number }
  | { type: 'set_song_key_editor'; songId: string; operation: 'open' | 'fill' | 'save' | 'cancel'; songKey?: string | null }
  | { type: 'set_midi_device'; kind: 'input' | 'output'; deviceId: string }
  | { type: 'refresh_midi' }
  | { type: 'set_song_visual_mode'; songId: string; mode: 'chords' | 'notes' | 'falling-notes' }
  | { type: 'reorder_song_in_group'; songId: string; targetSongId: string; position: 'before' | 'after' }
  | { type: 'remove_song_from_group'; songId: string }
  | { type: 'move_song_to_group'; songId: string; groupId: string }
  | { type: 'group_songs'; firstSongId: string; secondSongId: string }
  | { type: 'delete_song'; songId: string }
  | { type: 'delete_section'; songId: string; sectionId: string }
  | { type: 'delete_chord'; songId: string; sectionId: string; chordIndex: number }
  | { type: 'delete_song_group'; groupId: string }
  | { type: 'delete_guided_result'; resultId: string };

export type AiCreatedSongSection = {
  name: string;
  progression?: string;
  noteEvents?: Array<{ id: string; pitch: number; start: number; duration: number; hand: 'left' | 'right'; velocity?: number }>;
  repeats?: number;
  chordModes?: Array<'chord' | 'sequence'>;
  midiSequences?: Array<Array<{ pitch: number; start: number; duration: number }>>;
  lyrics?: string;
  chordGroups?: { left: number[]; right: number[] };
  chordRowBreaks?: number[];
  repeatRegions?: Array<{ id: string; startMeasureIndex: number; endMeasureIndex: number; times: number }>;
};

const destructiveActions = new Set<AiAction['type']>([
  'delete_song', 'delete_section', 'delete_chord', 'delete_song_group', 'delete_guided_result',
]);

const immediatelySafeActions = new Set<AiAction['type']>(['navigate', 'manage_chat', 'interact_with_dialog', 'select_chord', 'play_chord', 'set_song_playback', 'set_song_playing', 'set_song_wait_for_notes', 'set_song_metronome', 'set_song_chord_overview', 'zoom_song_chord_overview', 'zoom_global_piano', 'set_song_chord_pane_split', 'set_song_key_editor']);

const isValidSequenceNotes = (value: unknown): value is Array<{ pitch: number; start: number; duration: number }> =>
  Array.isArray(value) && value.length > 0 && value.length <= 128 && value.every((note) => {
    if (!note || typeof note !== 'object') return false;
    const item = note as Record<string, unknown>;
    return typeof item.pitch === 'number' && Number.isInteger(item.pitch) && item.pitch >= 21 && item.pitch <= 108
      && typeof item.start === 'number' && Number.isFinite(item.start) && item.start >= 0
      && typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0;
  }) && value.every((note, index) => index === 0 || note.start >= value[index - 1].start);

export const isDestructiveAiAction = (action: AiAction) => destructiveActions.has(action.type);
export const requiresAiConfirmation = (action: AiAction) => !immediatelySafeActions.has(action.type);
const chordCountCopy = (count: number) => `${count} ${count === 1 ? 'chord' : 'chords'}`;

export const describeAiAction = (action: AiAction, nameForId: (id: string, songId?: string) => string | undefined = () => undefined) => {
  const named = (id: string, kind: string, songId?: string) => {
    const name = nameForId(id, songId);
    return name ? `${kind} “${name}”` : kind;
  };
  const describeRename = (item: Extract<AiAction, { type: 'rename_song' }>) => {
    const changes = [
      ...(item.title === undefined ? [] : [item.title ? `set title to “${item.title}”` : 'clear the title']),
      ...(item.artist === undefined ? [] : [item.artist ? `set artist to “${item.artist}”` : 'clear the artist']),
    ];
    return `Update ${named(item.songId, 'song')}: ${changes.join(' and ')}`;
  };
  const describeZoom = (operation: string, target: string) => `${operation === 'reset' ? 'Reset' : `Zoom ${operation}`} ${target}`;
  const describeSongEditing = () => {
    switch (action.type) {
    case 'navigate': return `Open ${action.view}${action.songId ? ` for ${named(action.songId, 'song')}` : ''}`;
    case 'manage_chat': return `Chat ${action.command}`;
    case 'interact_with_dialog': return `${action.operation} ${action.label} in the open dialog`;
    case 'create_song': {
      const chordCount = action.sections?.reduce((count, section) => count + progressionChordCount(section.progression), 0) ?? 0;
      return `Create song “${action.title}” by ${action.artist}${chordCount ? ` with ${chordCountCopy(chordCount)}` : ''}`;
    }
    case 'set_song_spotify': return `Set Spotify track for ${named(action.songId, 'song')}`;
    case 'rename_song': return describeRename(action);
    case 'add_section': {
      const chordCount = progressionChordCount(action.progression);
      return `Add section “${action.name}”${chordCount ? ` with ${chordCountCopy(chordCount)}` : ''} to ${named(action.songId, 'song')}`;
    }
    case 'set_section_lyrics': return `Set lyrics for ${named(action.sectionId, 'section', action.songId)}`;
    case 'set_chord_groups': return `Set chord groups in ${named(action.sectionId, 'section', action.songId)}`;
    case 'clone_section': return `Copy ${named(action.sectionId, 'section', action.songId)}`;
    case 'edit_song_chord': return `Change chord ${action.chordIndex + 1} in ${named(action.sectionId, 'section', action.songId)} to ${action.chord}`;
    }
    return undefined;
  };
  const describeChordEditing = () => {
    switch (action.type) {
    case 'add_chord': return `Add ${action.chord} to ${named(action.sectionId, 'section', action.songId)}`;
    case 'add_sequence': return `Add a ${action.notes.length}-note sequence to ${named(action.sectionId, 'section', action.songId)}`;
    case 'pin_chord': return `Pin chord ${action.chord}`;
    case 'transpose_song': return `Transpose ${named(action.songId, 'song')} by ${action.semitones} semitones`;
    case 'set_section_repeats': return `Set ${named(action.sectionId, 'section', action.songId)} to repeat ${action.repeats} times`;
    case 'set_repeat_region': {
      const startMeasure = nameForId(action.startMeasureId, action.songId);
      const endMeasure = nameForId(action.endMeasureId, action.songId);
      const range = startMeasure && endMeasure ? `${startMeasure} through ${endMeasure}` : 'the specified measure range';
      return `Repeat ${range} in ${named(action.songId, 'song')} ${action.times} times`;
    }
    case 'set_chord_mode': return `Set chord ${action.chordIndex + 1} in ${named(action.sectionId, 'section', action.songId)} to ${action.mode} mode`;
    case 'rename_section': return `Rename ${named(action.sectionId, 'section', action.songId)} to “${action.name}”`;
    case 'rename_song_group': return `Rename ${named(action.groupId, 'song group')} to “${action.name}”`;
    case 'reorder_chords': return `Move chord ${action.sourceIndex + 1} in ${named(action.sectionId, 'section', action.songId)}`;
    case 'group_chords': return `Group chords ${action.firstIndex + 1} and ${action.secondIndex + 1} in ${named(action.sectionId, 'section', action.songId)}`;
    case 'select_chord': return `Show chord ${action.chord}`;
    case 'play_chord': return `Play chord ${action.chord}`;
    case 'set_preference': return `Set ${action.name} to ${action.value ? 'on' : 'off'}`;
    }
    return undefined;
  };
  const describePlaybackAndDisplay = () => {
    switch (action.type) {
    case 'set_song_bpm': return `Set ${named(action.songId, 'song')} tempo to ${action.bpm} BPM`;
    case 'set_song_playback': return `${action.playing ? 'Start' : 'Stop'} song playback`;
    case 'set_song_playing': return `${action.playing ? 'Start' : 'Stop'} song playback`;
    case 'set_song_wait_for_notes': return `Turn wait-for-notes mode ${action.waitForNotes ? 'on' : 'off'}`;
    case 'set_song_metronome': return `Turn metronome ${action.enabled ? 'on' : 'off'} for ${named(action.songId, 'song')}`;
    case 'set_midi_device': return `Select MIDI ${action.kind} ${action.deviceId ? named(action.deviceId, 'device') : 'automatically'}`;
    case 'refresh_midi': return 'Refresh MIDI devices';
    case 'set_song_visual_mode': return `Show ${named(action.songId, 'song')} in ${action.mode} mode`;
    case 'set_song_chord_overview': return `${action.expanded ? 'Expand' : 'Collapse'} chord overview`;
    case 'zoom_song_chord_overview': return describeZoom(action.operation, 'chord overview');
    case 'zoom_global_piano': return describeZoom(action.operation, 'global piano');
    }
    return undefined;
  };
  const describeOrganization = () => {
    switch (action.type) {
    case 'set_song_chord_pane_split': return `Set song overview width to ${action.overviewPercent}%`;
    case 'set_song_key_editor': return `${action.operation} song key editor`;
    case 'reorder_song_in_group': return `Move ${named(action.songId, 'song')} ${action.position} ${named(action.targetSongId, 'song')}`;
    case 'remove_song_from_group': return `Remove ${named(action.songId, 'song')} from its group`;
    case 'move_song_to_group': return `Move ${named(action.songId, 'song')} to ${named(action.groupId, 'song group')}`;
    case 'group_songs': return `Group ${named(action.firstSongId, 'song')} and ${named(action.secondSongId, 'song')}`;
    case 'delete_song': return `Delete ${named(action.songId, 'song')}`;
    case 'delete_section': return `Delete ${named(action.sectionId, 'section', action.songId)} from ${named(action.songId, 'song')}`;
    case 'delete_chord': return `Delete chord ${action.chordIndex + 1} from ${named(action.sectionId, 'section', action.songId)}`;
    case 'delete_song_group': return `Delete ${named(action.groupId, 'song group')}`;
    case 'delete_guided_result': return `Delete ${named(action.resultId, 'practice result')}`;
    }
    return undefined;
  };
  return describeSongEditing() ?? describeChordEditing() ?? describePlaybackAndDisplay() ?? describeOrganization() ?? 'Perform action';
};

const validateNavigationAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'navigate' && typeof action.view === 'string') return value as AiAction;
  if (action.type === 'manage_chat' && ['open', 'close', 'top', 'up', 'down', 'bottom', 'first-example'].includes(action.command as string)) return value as AiAction;
  if (action.type === 'manage_chat' && action.command === 'example' && Number.isInteger(action.exampleIndex) && (action.exampleIndex as number) >= 0) return value as AiAction;
  if (action.type === 'interact_with_dialog' && ['activate', 'fill', 'select', 'dismiss'].includes(action.operation as string) && typeof action.label === 'string' && action.label.length > 0 && (action.value === undefined || action.value === null || typeof action.value === 'string') && (action.operation !== 'fill' || typeof action.value === 'string')) return { ...value, ...(action.value === null ? { value: undefined } : {}) } as AiAction;
  return null;
};

const validateCreatedSong = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'create_song' && typeof action.title === 'string' && typeof action.artist === 'string' && (action.groupId === undefined || (typeof action.groupId === 'string' && action.groupId.trim().length > 0)) && (action.spotifyTrackUrl === undefined || normalizeSpotifyTrackUrl(action.spotifyTrackUrl) !== null) && (action.sections === undefined || (Array.isArray(action.sections) && action.sections.every((section) => {
    if (!section || typeof section !== 'object') return false;
    const candidate = section as Record<string, unknown>;
    const repeats = candidate.repeats;
    const noteEvents = candidate.noteEvents;
    const repeatRegions = candidate.repeatRegions;
    const chordRowBreaks = candidate.chordRowBreaks;
    const validNoteEvents = noteEvents === undefined || (Array.isArray(noteEvents) && noteEvents.every((note) => {
      if (!note || typeof note !== 'object') return false;
      const item = note as Record<string, unknown>;
      return typeof item.id === 'string' && Number.isInteger(item.pitch) && Number.isFinite(item.start) && Number.isFinite(item.duration)
        && (item.hand === 'left' || item.hand === 'right') && (item.velocity === undefined || Number.isFinite(item.velocity));
    }));
    return typeof candidate.name === 'string' && (typeof candidate.progression === 'string' || (Array.isArray(noteEvents) && noteEvents.length > 0))
      && validNoteEvents
      && (repeats === undefined || (Number.isInteger(repeats) && (repeats as number) >= 1 && (repeats as number) <= 8))
      && (candidate.chordModes === undefined || (Array.isArray(candidate.chordModes) && candidate.chordModes.every((mode) => mode === 'chord' || mode === 'sequence')))
      && (candidate.midiSequences === undefined || (Array.isArray(candidate.midiSequences) && candidate.midiSequences.every((sequence) => Array.isArray(sequence) && sequence.every((note) => {
        if (!note || typeof note !== 'object') return false;
        const item = note as Record<string, unknown>;
        return Number.isFinite(item.pitch) && Number.isFinite(item.start) && Number.isFinite(item.duration);
      }))))
      && (candidate.lyrics === undefined || typeof candidate.lyrics === 'string')
      && (chordRowBreaks === undefined || (Array.isArray(chordRowBreaks) && chordRowBreaks.every((index) => Number.isInteger(index) && (index as number) >= 0)))
      && (candidate.chordGroups === undefined || (() => {
        if (!candidate.chordGroups || typeof candidate.chordGroups !== 'object') return false;
        const groups = candidate.chordGroups as Record<string, unknown>;
        return Array.isArray(groups.left) && Array.isArray(groups.right)
          && groups.left.length <= 2 && groups.right.length <= 2
          && groups.left.every((index: unknown) => Number.isInteger(index))
          && groups.right.every((index: unknown) => Number.isInteger(index));
      })())
      && (repeatRegions === undefined || (Array.isArray(repeatRegions) && repeatRegions.every((repeat) => {
        if (!repeat || typeof repeat !== 'object') return false;
        const item = repeat as Record<string, unknown>;
        return typeof item.id === 'string' && Number.isInteger(item.startMeasureIndex) && Number.isInteger(item.endMeasureIndex)
          && (item.startMeasureIndex as number) >= 0 && (item.endMeasureIndex as number) >= (item.startMeasureIndex as number)
          && Number.isInteger(item.times) && (item.times as number) >= 2 && (item.times as number) <= 8;
      })));
  }))) && (action.arrangement === undefined || action.arrangement === 'compact' || action.arrangement === 'full')) {
    const song = value as Extract<AiAction, { type: 'create_song' }>;
    return song.arrangement === 'full' || !song.sections ? song : { ...song, sections: compactAiSongSections(song.sections) };
  }
  return null;
};

const validateSongEditAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'set_song_spotify' && typeof action.songId === 'string' && normalizeSpotifyTrackUrl(action.spotifyTrackUrl) !== null) return value as AiAction;
  if (action.type === 'rename_song' && typeof action.songId === 'string' && (typeof action.title === 'string' || typeof action.artist === 'string')) return value as AiAction;
  if (action.type === 'add_section' && typeof action.songId === 'string' && typeof action.name === 'string' && (action.progression === undefined || typeof action.progression === 'string') && (action.lyrics === undefined || typeof action.lyrics === 'string')) return value as AiAction;
  if (action.type === 'set_section_lyrics' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && typeof action.lyrics === 'string') return value as AiAction;
  return null;
};

const validateSectionContentAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'set_chord_groups' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Array.isArray(action.left) && Array.isArray(action.right) && action.left.every((index) => Number.isInteger(index)) && action.right.every((index) => Number.isInteger(index))) return value as AiAction;
  if (action.type === 'clone_section' && typeof action.songId === 'string' && typeof action.sectionId === 'string') return value as AiAction;
  if (action.type === 'edit_song_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex) && typeof action.chord === 'string') return value as AiAction;
  if (action.type === 'add_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && typeof action.chord === 'string') return value as AiAction;
  if (action.type === 'add_sequence' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && isValidSequenceNotes(action.notes)) return value as AiAction;
  return null;
};

const validateChordAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'pin_chord' && typeof action.chord === 'string') return value as AiAction;
  if (action.type === 'transpose_song' && typeof action.songId === 'string' && Number.isInteger(action.semitones)) return value as AiAction;
  if (action.type === 'set_section_repeats' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.repeats) && (action.repeats as number) >= 1 && (action.repeats as number) <= 8) return value as AiAction;
  if (action.type === 'set_repeat_region' && typeof action.songId === 'string' && typeof action.repeatId === 'string' && typeof action.startMeasureId === 'string' && typeof action.endMeasureId === 'string' && Number.isInteger(action.times) && (action.times as number) >= 2 && (action.times as number) <= 8) return value as AiAction;
  return null;
};

const validateSectionStructureAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'set_chord_mode' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex) && (action.mode === 'chord' || action.mode === 'sequence')) return value as AiAction;
  if (action.type === 'rename_section' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && typeof action.name === 'string') return value as AiAction;
  if (action.type === 'rename_song_group' && typeof action.groupId === 'string' && typeof action.name === 'string') return value as AiAction;
  if (action.type === 'reorder_chords' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.sourceIndex) && Number.isInteger(action.targetIndex) && (action.position === undefined || action.position === 'before' || action.position === 'after')) return value as AiAction;
  if (action.type === 'group_chords' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.firstIndex) && Number.isInteger(action.secondIndex)) return value as AiAction;
  if ((action.type === 'select_chord' || action.type === 'play_chord') && typeof action.chord === 'string') return value as AiAction;
  return null;
};

const validatePlaybackAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'set_preference' && ['showNoteNames', 'playMidiSounds', 'playSpeakerThroughMidi', 'lenientMidiMatching', 'verboseGuideLogging', 'aiVoiceEnabled', 'aiTranscriptionEnabled', 'sidebarCollapsed'].includes(action.name as string) && typeof action.value === 'boolean') return value as AiAction;
  if (action.type === 'set_song_bpm' && typeof action.songId === 'string' && Number.isInteger(action.bpm) && (action.bpm as number) >= 40 && (action.bpm as number) <= 240) return value as AiAction;
  if (action.type === 'set_song_playback' && typeof action.songId === 'string' && typeof action.playing === 'boolean') return value as AiAction;
  if (action.type === 'set_song_playing' && typeof action.songId === 'string' && typeof action.playing === 'boolean') return value as AiAction;
  if (action.type === 'set_song_wait_for_notes' && typeof action.songId === 'string' && typeof action.waitForNotes === 'boolean') return value as AiAction;
  if (action.type === 'set_song_metronome' && typeof action.songId === 'string' && typeof action.enabled === 'boolean') return value as AiAction;
  return null;
};

const validateMidiAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'set_midi_device' && (action.kind === 'input' || action.kind === 'output') && typeof action.deviceId === 'string') return value as AiAction;
  if (action.type === 'refresh_midi') return value as AiAction;
  return null;
};

const validateDisplayAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'set_song_visual_mode' && typeof action.songId === 'string' && typeof action.mode === 'string' && ['chords', 'notes', 'falling-notes'].includes(action.mode)) return value as AiAction;
  if (action.type === 'set_song_chord_overview' && typeof action.songId === 'string' && typeof action.expanded === 'boolean') return value as AiAction;
  if (action.type === 'zoom_song_chord_overview' && typeof action.songId === 'string' && ['in', 'out', 'reset'].includes(String(action.operation))) return value as AiAction;
  if (action.type === 'zoom_global_piano' && ['in', 'out', 'reset'].includes(String(action.operation))) return value as AiAction;
  if (action.type === 'set_song_chord_pane_split' && typeof action.songId === 'string' && Number.isInteger(action.overviewPercent) && (action.overviewPercent as number) >= 30 && (action.overviewPercent as number) <= 70) return value as AiAction;
  if (action.type === 'set_song_key_editor' && typeof action.songId === 'string' && ['open', 'fill', 'save', 'cancel'].includes(action.operation as string) && (action.songKey === undefined || action.songKey === null || typeof action.songKey === 'string') && (action.operation !== 'save' || action.songKey == null || parseSongKey(action.songKey) !== null)) return value as AiAction;
  return null;
};

const validateSongOrganizationAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  if (action.type === 'reorder_song_in_group' && typeof action.songId === 'string' && typeof action.targetSongId === 'string' && (action.position === 'before' || action.position === 'after')) return value as AiAction;
  if (action.type === 'remove_song_from_group' && typeof action.songId === 'string') return value as AiAction;
  if (action.type === 'move_song_to_group' && typeof action.songId === 'string' && typeof action.groupId === 'string') return value as AiAction;
  if (action.type === 'group_songs' && typeof action.firstSongId === 'string' && typeof action.secondSongId === 'string') return value as AiAction;
  return null;
};

const validateDeletionAction = (value: object, action: Record<string, unknown>): AiAction | null => {
  const actionType = action.type as string;
  if (['delete_song', 'delete_song_group', 'delete_guided_result'].includes(actionType) && typeof action[`${actionType === 'delete_song' ? 'song' : actionType === 'delete_song_group' ? 'group' : 'result'}Id`] === 'string') return value as AiAction;
  if (action.type === 'delete_section' && typeof action.songId === 'string' && typeof action.sectionId === 'string') return value as AiAction;
  if (action.type === 'delete_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex)) return value as AiAction;
  return null;
};

export const validateAiAction = (value: unknown): AiAction | null => {
  if (!value || typeof value !== 'object' || !('type' in value) || typeof value.type !== 'string') return null;
  const action = value as Record<string, unknown>;
  return validateNavigationAction(value, action) ??
    validateCreatedSong(value, action) ??
    validateSongEditAction(value, action) ??
    validateSectionContentAction(value, action) ??
    validateChordAction(value, action) ??
    validateSectionStructureAction(value, action) ??
    validatePlaybackAction(value, action) ??
    validateMidiAction(value, action) ??
    validateDisplayAction(value, action) ??
    validateSongOrganizationAction(value, action) ??
    validateDeletionAction(value, action);
};
