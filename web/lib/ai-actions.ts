import { normalizeSpotifyTrackUrl } from './spotify.ts';

export type AiPreferenceName = 'showNoteNames' | 'playMidiSounds' | 'playSpeakerThroughMidi' | 'lenientMidiMatching' | 'verboseGuideLogging' | 'aiVoiceEnabled' | 'aiTranscriptionEnabled' | 'sidebarCollapsed';

export type AiAction =
  | { type: 'navigate'; view: string; songId?: string }
  | { type: 'create_song'; title: string; artist: string; spotifyTrackUrl?: string; sections?: AiCreatedSongSection[] }
  | { type: 'set_song_spotify'; songId: string; spotifyTrackUrl: string }
  | { type: 'rename_song'; songId: string; title?: string; artist?: string }
  | { type: 'add_section'; songId: string; name: string; progression?: string; lyrics?: string }
  | { type: 'set_section_lyrics'; songId: string; sectionId: string; lyrics: string }
  | { type: 'set_chord_groups'; songId: string; sectionId: string; left: number[]; right: number[] }
  | { type: 'clone_section'; songId: string; sectionId: string }
  | { type: 'edit_song_chord'; songId: string; sectionId: string; chordIndex: number; chord: string }
  | { type: 'add_chord'; songId: string; sectionId: string; chord: string }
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
  | { type: 'set_midi_device'; kind: 'input' | 'output'; deviceId: string }
  | { type: 'refresh_midi' }
  | { type: 'export_diagnostics' }
  | { type: 'set_song_visual_mode'; songId: string; mode: 'chords' | 'notes' | 'falling-notes' }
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

export const isDestructiveAiAction = (action: AiAction) => destructiveActions.has(action.type);

export const describeAiAction = (action: AiAction) => {
  switch (action.type) {
    case 'navigate': return `Open ${action.view}${action.songId ? ` for song ${action.songId}` : ''}`;
    case 'create_song': return `Create song “${action.title}” by ${action.artist}`;
    case 'set_song_spotify': return `Set Spotify track for song ${action.songId}`;
    case 'rename_song': return `Update song ${action.songId}`;
    case 'add_section': return `Add section “${action.name}” to song ${action.songId}`;
    case 'set_section_lyrics': return `Set lyrics for section ${action.sectionId}`;
    case 'set_chord_groups': return `Set left and right chord groups in section ${action.sectionId}`;
    case 'clone_section': return `Clone section ${action.sectionId}`;
    case 'edit_song_chord': return `Change chord ${action.chordIndex + 1} in section ${action.sectionId} to ${action.chord}`;
    case 'add_chord': return `Add ${action.chord} to section ${action.sectionId}`;
    case 'pin_chord': return `Pin chord ${action.chord}`;
    case 'transpose_song': return `Transpose song ${action.songId} by ${action.semitones} semitones`;
    case 'set_section_repeats': return `Set section ${action.sectionId} to repeat ${action.repeats} times`;
    case 'set_repeat_region': return `Repeat measures ${action.startMeasureId} through ${action.endMeasureId} ${action.times} times`;
    case 'set_chord_mode': return `Set chord ${action.chordIndex + 1} in section ${action.sectionId} to ${action.mode} mode`;
    case 'rename_section': return `Rename section ${action.sectionId} to “${action.name}”`;
    case 'rename_song_group': return `Rename song group ${action.groupId} to “${action.name}”`;
    case 'reorder_chords': return `Move chord ${action.sourceIndex + 1} in section ${action.sectionId}`;
    case 'group_chords': return `Group chords ${action.firstIndex + 1} and ${action.secondIndex + 1}`;
    case 'select_chord': return `Show chord ${action.chord}`;
    case 'play_chord': return `Play chord ${action.chord}`;
    case 'set_preference': return `Set ${action.name} to ${action.value ? 'on' : 'off'}`;
    case 'set_song_bpm': return `Set song ${action.songId} to ${action.bpm} BPM`;
    case 'set_midi_device': return `Select MIDI ${action.kind} ${action.deviceId || 'automatically'}`;
    case 'refresh_midi': return 'Refresh MIDI devices';
    case 'export_diagnostics': return 'Export diagnostics';
    case 'set_song_visual_mode': return `Show song ${action.songId} in ${action.mode} mode`;
    case 'move_song_to_group': return `Move song ${action.songId} to group ${action.groupId}`;
    case 'group_songs': return `Group songs ${action.firstSongId} and ${action.secondSongId}`;
    case 'delete_song': return `Delete song ${action.songId}`;
    case 'delete_section': return `Delete section ${action.sectionId} from song ${action.songId}`;
    case 'delete_chord': return `Delete chord ${action.chordIndex + 1} from section ${action.sectionId}`;
    case 'delete_song_group': return `Delete song group ${action.groupId}`;
    case 'delete_guided_result': return `Delete guided result ${action.resultId}`;
  }
};

type ConfirmationLanguage = 'en' | 'sv' | 'es' | 'fr';

const preferenceLabels: Record<AiPreferenceName, Record<ConfirmationLanguage, string>> = {
  showNoteNames: { en: 'Show note names', sv: 'Visa notnamn', es: 'Mostrar los nombres de las notas', fr: 'Afficher les noms des notes' },
  playMidiSounds: { en: 'Play app sound for MIDI', sv: 'Spela appljud för MIDI', es: 'Reproducir sonido de la app para MIDI', fr: 'Lire le son de l’application pour le MIDI' },
  playSpeakerThroughMidi: { en: 'Prefer connected MIDI piano for playback', sv: 'Föredra anslutet MIDI-piano för uppspelning', es: 'Preferir el piano MIDI conectado para la reproducción', fr: 'Préférer le piano MIDI connecté pour la lecture' },
  lenientMidiMatching: { en: 'Lenient MIDI chord matching', sv: 'Tillåtande MIDI-ackordmatchning', es: 'Coincidencia flexible de acordes MIDI', fr: 'Correspondance souple des accords MIDI' },
  verboseGuideLogging: { en: 'Verbose guide logs', sv: 'Utförliga guideloggar', es: 'Registros detallados de la guía', fr: 'Journaux détaillés du guide' },
  aiVoiceEnabled: { en: 'AI voice', sv: 'AI-röst', es: 'Voz de IA', fr: 'Voix IA' },
  aiTranscriptionEnabled: { en: 'OpenAI transcription', sv: 'OpenAI-transkribering', es: 'Transcripción de OpenAI', fr: 'Transcription OpenAI' },
  sidebarCollapsed: { en: 'Collapsed sidebar', sv: 'Hopfällt sidofält', es: 'Barra lateral contraída', fr: 'Barre latérale réduite' },
};

const confirmationLanguage = (prompt?: string): ConfirmationLanguage => {
  const normalized = prompt?.toLocaleLowerCase() ?? '';
  if (/\b(kan|skapa|låten|sång|visa|jag|och|för|inte)\b/u.test(normalized)) return 'sv';
  if (/\b(puedes|crear|canción|muestra|nombres|para|quiero|los|las)\b/u.test(normalized)) return 'es';
  if (/\b(peux|peut|créer|chanson|montre|pour|avec|les|une|cette)\b/u.test(normalized)) return 'fr';
  return 'en';
};

export const describeAiActionResult = (action: AiAction, result: { ok: true; summary: string } | { ok: false; error: string }, latestPrompt?: string) => {
  const language = confirmationLanguage(latestPrompt);
  if (!result.ok) return language === 'sv' ? `Jag kunde inte slutföra det: ${result.error}` : language === 'es' ? `No pude completar eso: ${result.error}` : `I couldn’t complete that: ${result.error}`;
  if (language === 'sv') {
    switch (action.type) {
      case 'create_song': return `Jag skapade “${action.title}” av ${action.artist}.`;
      case 'transpose_song': return `Jag transponerade låten med ${action.semitones} halvtoner.`;
      case 'set_song_bpm': return `Jag ställde in låten på ${action.bpm} BPM.`;
      case 'set_song_spotify': return 'Jag länkade låten till Spotify.';
      case 'navigate': return `Jag öppnade ${action.view}.`;
      case 'play_chord': return `Jag spelade ${action.chord}.`;
      case 'select_chord': return `Jag valde ${action.chord}.`;
      case 'pin_chord': return `Jag fäste ${action.chord}.`;
      case 'add_section': return `Jag lade till sektionen ${action.name}.`;
      case 'rename_song': return 'Jag uppdaterade låtens detaljer.';
      case 'set_preference': return `Jag ${action.value ? 'aktiverade' : 'inaktiverade'} ${preferenceLabels[action.name].sv.charAt(0).toLocaleLowerCase() + preferenceLabels[action.name].sv.slice(1)}.`;
      default: return 'Jag gjorde ändringen.';
    }
  }
  if (language === 'es') {
    switch (action.type) {
      case 'create_song': return `Creé “${action.title}” de ${action.artist}.`;
      case 'transpose_song': return `Transpuse la canción ${action.semitones} semitonos.`;
      case 'set_song_bpm': return `Establecí la canción a ${action.bpm} BPM.`;
      case 'set_song_spotify': return 'Vinculé la canción con Spotify.';
      case 'navigate': return `Abrí ${action.view}.`;
      case 'play_chord': return `Toqué ${action.chord}.`;
      case 'select_chord': return `Seleccioné ${action.chord}.`;
      case 'pin_chord': return `Fijé ${action.chord}.`;
      case 'add_section': return `Añadí la sección ${action.name}.`;
      case 'rename_song': return 'Actualicé los detalles de la canción.';
      case 'set_preference': return `${action.value ? 'Activé' : 'Desactivé'} ${preferenceLabels[action.name].es.charAt(0).toLocaleLowerCase() + preferenceLabels[action.name].es.slice(1)}.`;
      default: return 'He hecho ese cambio.';
    }
  }
  if (language === 'fr') {
    switch (action.type) {
      case 'create_song': return `J’ai créé « ${action.title} » d’${action.artist}.`;
      case 'transpose_song': return `J’ai transposé la chanson de ${action.semitones} demi-tons.`;
      case 'set_song_bpm': return `J’ai réglé la chanson sur ${action.bpm} BPM.`;
      case 'set_song_spotify': return 'J’ai lié la chanson à Spotify.';
      case 'navigate': return `J’ai ouvert ${action.view}.`;
      case 'play_chord': return `J’ai joué ${action.chord}.`;
      case 'select_chord': return `J’ai sélectionné ${action.chord}.`;
      case 'pin_chord': return `J’ai épinglé ${action.chord}.`;
      case 'add_section': return `J’ai ajouté la section ${action.name}.`;
      case 'rename_song': return 'J’ai mis à jour les détails de la chanson.';
      case 'set_preference': return `J’ai ${action.value ? 'activé' : 'désactivé'} ce réglage.`;
      default: return 'J’ai effectué cette modification.';
    }
  }
  switch (action.type) {
    case 'create_song': return `I created “${action.title}” by ${action.artist}.`;
    case 'transpose_song': return `I’ve transposed the song by ${action.semitones} semitones.`;
    case 'set_song_bpm': return `I’ve set the song to ${action.bpm} BPM.`;
    case 'set_song_spotify': return 'I’ve linked the song to Spotify.';
    case 'navigate': return `I opened ${action.view}.`;
    case 'play_chord': return `I played ${action.chord}.`;
    case 'select_chord': return `I selected ${action.chord}.`;
    case 'pin_chord': return `I pinned ${action.chord}.`;
    case 'add_section': return `I added the ${action.name} section.`;
    case 'rename_song': return 'I updated the song details.';
    case 'set_preference': {
      return `I turned ${preferenceLabels[action.name].en} ${action.value ? 'on' : 'off'}.`;
    }
    default: return 'I’ve made that change.';
  }
};

export const validateAiAction = (value: unknown): AiAction | null => {
  if (!value || typeof value !== 'object' || !('type' in value) || typeof value.type !== 'string') return null;
  const action = value as Record<string, unknown>;
  if (action.type === 'navigate' && typeof action.view === 'string') return value as AiAction;
  if (action.type === 'create_song' && typeof action.title === 'string' && typeof action.artist === 'string' && (action.spotifyTrackUrl === undefined || normalizeSpotifyTrackUrl(action.spotifyTrackUrl) !== null) && (action.sections === undefined || (Array.isArray(action.sections) && action.sections.every((section) => {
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
  })))) return value as AiAction;
  if (action.type === 'set_song_spotify' && typeof action.songId === 'string' && normalizeSpotifyTrackUrl(action.spotifyTrackUrl) !== null) return value as AiAction;
  if (action.type === 'rename_song' && typeof action.songId === 'string' && (typeof action.title === 'string' || typeof action.artist === 'string')) return value as AiAction;
  if (action.type === 'add_section' && typeof action.songId === 'string' && typeof action.name === 'string' && (action.progression === undefined || typeof action.progression === 'string') && (action.lyrics === undefined || typeof action.lyrics === 'string')) return value as AiAction;
  if (action.type === 'set_section_lyrics' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && typeof action.lyrics === 'string') return value as AiAction;
  if (action.type === 'set_chord_groups' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Array.isArray(action.left) && Array.isArray(action.right) && action.left.every((index) => Number.isInteger(index)) && action.right.every((index) => Number.isInteger(index))) return value as AiAction;
  if (action.type === 'clone_section' && typeof action.songId === 'string' && typeof action.sectionId === 'string') return value as AiAction;
  if (action.type === 'edit_song_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex) && typeof action.chord === 'string') return value as AiAction;
  if (action.type === 'add_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && typeof action.chord === 'string') return value as AiAction;
  if (action.type === 'pin_chord' && typeof action.chord === 'string') return value as AiAction;
  if (action.type === 'transpose_song' && typeof action.songId === 'string' && Number.isInteger(action.semitones)) return value as AiAction;
  if (action.type === 'set_section_repeats' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.repeats) && (action.repeats as number) >= 1 && (action.repeats as number) <= 8) return value as AiAction;
  if (action.type === 'set_repeat_region' && typeof action.songId === 'string' && typeof action.repeatId === 'string' && typeof action.startMeasureId === 'string' && typeof action.endMeasureId === 'string' && Number.isInteger(action.times) && (action.times as number) >= 2 && (action.times as number) <= 8) return value as AiAction;
  if (action.type === 'set_chord_mode' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex) && (action.mode === 'chord' || action.mode === 'sequence')) return value as AiAction;
  if (action.type === 'rename_section' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && typeof action.name === 'string') return value as AiAction;
  if (action.type === 'rename_song_group' && typeof action.groupId === 'string' && typeof action.name === 'string') return value as AiAction;
  if (action.type === 'reorder_chords' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.sourceIndex) && Number.isInteger(action.targetIndex) && (action.position === undefined || action.position === 'before' || action.position === 'after')) return value as AiAction;
  if (action.type === 'group_chords' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.firstIndex) && Number.isInteger(action.secondIndex)) return value as AiAction;
  if ((action.type === 'select_chord' || action.type === 'play_chord') && typeof action.chord === 'string') return value as AiAction;
  if (action.type === 'set_preference' && ['showNoteNames', 'playMidiSounds', 'playSpeakerThroughMidi', 'lenientMidiMatching', 'verboseGuideLogging', 'aiVoiceEnabled', 'aiTranscriptionEnabled', 'sidebarCollapsed'].includes(action.name as string) && typeof action.value === 'boolean') return value as AiAction;
  if (action.type === 'set_song_bpm' && typeof action.songId === 'string' && Number.isInteger(action.bpm) && (action.bpm as number) >= 40 && (action.bpm as number) <= 240) return value as AiAction;
  if (action.type === 'set_midi_device' && (action.kind === 'input' || action.kind === 'output') && typeof action.deviceId === 'string') return value as AiAction;
  if (action.type === 'refresh_midi' || action.type === 'export_diagnostics') return value as AiAction;
  if (action.type === 'set_song_visual_mode' && typeof action.songId === 'string' && typeof action.mode === 'string' && ['chords', 'notes', 'falling-notes'].includes(action.mode)) return value as AiAction;
  if (action.type === 'move_song_to_group' && typeof action.songId === 'string' && typeof action.groupId === 'string') return value as AiAction;
  if (action.type === 'group_songs' && typeof action.firstSongId === 'string' && typeof action.secondSongId === 'string') return value as AiAction;
  const actionType = action.type as string;
  if (['delete_song', 'delete_song_group', 'delete_guided_result'].includes(actionType) && typeof action[`${actionType === 'delete_song' ? 'song' : actionType === 'delete_song_group' ? 'group' : 'result'}Id`] === 'string') return value as AiAction;
  if (action.type === 'delete_section' && typeof action.songId === 'string' && typeof action.sectionId === 'string') return value as AiAction;
  if (action.type === 'delete_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex)) return value as AiAction;
  return null;
};
