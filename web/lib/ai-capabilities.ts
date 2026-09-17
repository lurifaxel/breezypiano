import type { AiGuidedResult, AiSong, AiTimingAnalysis } from './ai-context';

export type AiSongGroup = { id: string; name: string; songIds: string[] };

export type AiCapabilityState = {
  activeView: string;
  selectedSongId: string | null;
  selectedChord?: string | null;
  songs: AiSong[];
  songGroups: AiSongGroup[];
  pinnedChords: string[];
  guidedResults: AiGuidedResult[];
  guidedPractice?: { targetChord: string | null; progress: number; total: number };
  timingAnalysis?: AiTimingAnalysis | null;
  settings: Record<string, unknown>;
  midiInputs?: Array<{ id: string; name: string }>;
  midiOutputs?: Array<{ id: string; name: string }>;
  midiStatus?: 'connecting' | 'connected' | 'none' | 'unsupported' | 'denied';
  midiConnectedName?: string | null;
};

export type AiContextPulse = {
  activeView: string;
  selectedSongId: string | null;
  selectedChord?: string | null;
  songs: Array<{ id: string; title: string; artist: string }>;
  counts: { songs: number; groups: number; pinnedChords: number; guidedResults: number };
  guidedPractice?: { targetChord: string | null; progress: number; total: number };
};

export type AiReadRequest =
  | { query: 'app' }
  | { query: 'songs'; limit?: number }
  | { query: 'song'; songId: string }
  | { query: 'groups' }
  | { query: 'settings' }
  | { query: 'guided_results'; songId?: string; limit?: number }
  | { query: 'timing'; songId?: string };

export type AiActionResult = { ok: true; summary: string } | { ok: false; error: string };

const readableSettings = new Set([
  'showNoteNames',
  'playMidiSounds',
  'playSpeakerThroughMidi',
  'lenientMidiMatching',
  'verboseGuideLogging',
  'aiVoiceEnabled',
  'aiTranscriptionEnabled',
  'sidebarCollapsed',
  'selectedMidiInputId',
  'selectedMidiOutputId',
]);

const limitResults = <T,>(items: T[], limit = 20) => items.slice(0, Math.max(1, Math.min(limit, 50)));

const safeSettings = (settings: Record<string, unknown>) => Object.fromEntries(
  [...readableSettings].flatMap((key) => key in settings ? [[key, settings[key]]] : []),
);

export const buildAiContextPulse = (state: AiCapabilityState): AiContextPulse => ({
  activeView: state.activeView,
  selectedSongId: state.selectedSongId,
  ...(state.selectedChord === undefined ? {} : { selectedChord: state.selectedChord }),
  songs: state.songs.map(({ id, title, artist }) => ({ id, title, artist })),
  counts: {
    songs: state.songs.length,
    groups: state.songGroups.length,
    pinnedChords: state.pinnedChords.length,
    guidedResults: state.guidedResults.length,
  },
  guidedPractice: state.guidedPractice,
});

export const readAiCapability = (state: AiCapabilityState, request: AiReadRequest): Record<string, unknown> => {
  if (request.query === 'app') return { pulse: buildAiContextPulse(state) };
  if (request.query === 'songs') return {
    songs: limitResults(state.songs, request.limit).map(({ id, title, artist, sections, bpm }) => ({ id, title, artist, sectionCount: sections.length, bpm })),
  };
  if (request.query === 'song') {
    const song = state.songs.find((candidate) => candidate.id === request.songId);
    return song ? { song: { id: song.id, title: song.title, artist: song.artist, sections: song.sections, ...(typeof song.bpm === 'number' ? { bpm: song.bpm } : {}), ...(typeof song.transposeOffset === 'number' ? { transposeOffset: song.transposeOffset } : {}) } } : { error: `Song ${request.songId} was not found.` };
  }
  if (request.query === 'groups') return { groups: state.songGroups.map(({ id, name, songIds }) => ({ id, name, songIds })) };
  if (request.query === 'settings') return { settings: safeSettings(state.settings), midiInputs: state.midiInputs ?? [], midiOutputs: state.midiOutputs ?? [], midiStatus: state.midiStatus ?? 'unsupported', midiConnectedName: state.midiConnectedName ?? null };
  if (request.query === 'guided_results') return {
    guidedResults: limitResults(state.guidedResults.filter((result) => !request.songId || result.songId === request.songId), request.limit),
  };
  if (request.query === 'timing') {
    return request.songId && request.songId !== state.selectedSongId ? { timingAnalysis: null } : { timingAnalysis: state.timingAnalysis ?? null };
  }
  return { error: 'Unsupported capability query.' };
};
