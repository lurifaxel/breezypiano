export type AiProviderRequest = {
  apiKey: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  context?: unknown;
  previousResponseId?: string;
  toolOutputs?: Array<AiFunctionCall | AiFunctionCallOutput>;
};

export type AiFunctionCall = { type: 'function_call'; call_id: string; name: string; arguments: string };
export type AiFunctionCallOutput = { type: 'function_call_output'; call_id: string; output: string };

type AiProvider = (request: AiProviderRequest) => Promise<Response>;

const memoryTools = [
  { type: 'function', name: 'remember_memory', description: 'Remember a durable user preference, piano ability, musical goal, or correction. Never store secrets or full messages.', parameters: { type: 'object', properties: { category: { type: 'string', enum: ['preference', 'ability', 'goal'] }, content: { type: 'string', maxLength: 240 } }, required: ['category', 'content'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'recall_memory', description: 'Recall relevant saved user memories when they would make the answer more helpful. Do not request all memories by default.', parameters: { type: 'object', properties: { query: { type: 'string', maxLength: 120 }, category: { type: ['string', 'null'], enum: ['preference', 'ability', 'goal', null] }, limit: { type: ['integer', 'null'], minimum: 1, maximum: 10 } }, required: ['query', 'category', 'limit'], additionalProperties: false }, strict: true },
] as const;

export const aiTools = [
  ...memoryTools,
  { type: 'function', name: 'read_app', description: 'Read a narrowly scoped, safe piece of current Breezy Piano state before answering or acting.', parameters: { type: 'object', properties: { query: { type: 'string', enum: ['app', 'songs', 'song', 'groups', 'settings', 'guided_results', 'timing'] }, songId: { type: ['string', 'null'] }, limit: { type: ['integer', 'null'], minimum: 1, maximum: 50 } }, required: ['query', 'songId', 'limit'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'navigate', description: 'Open an app view or song.', parameters: { type: 'object', properties: { view: { type: 'string' }, songId: { type: 'string' } }, required: ['view'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'create_song', description: 'Create a complete song in the user library. Include sections, lyrics, chord progressions, left-hand and right-hand chord groups, repeats, modes, and sequence timing unless the user asks for metadata only. Chord groups are a partition: each progression index may appear in left or right, never both; use an empty array for an unused hand.', parameters: { type: 'object', properties: { title: { type: 'string' }, artist: { type: 'string' }, sections: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, progression: { type: 'string' }, lyrics: { type: 'string' }, chordGroups: { type: 'object', properties: { left: { type: 'array', items: { type: 'integer' } }, right: { type: 'array', items: { type: 'integer' } } }, required: ['left', 'right'], additionalProperties: false }, repeats: { type: 'integer' }, chordModes: { type: 'array', items: { type: 'string', enum: ['chord', 'sequence'] } }, midiSequences: { type: 'array', items: { type: 'array', items: { type: 'object', properties: { pitch: { type: 'number' }, start: { type: 'number' }, duration: { type: 'number' } }, required: ['pitch', 'start', 'duration'], additionalProperties: false } } } }, required: ['name', 'progression'], additionalProperties: false } } }, required: ['title', 'artist'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'rename_song', description: 'Update a song title or artist.', parameters: { type: 'object', properties: { songId: { type: 'string' }, title: { type: 'string' }, artist: { type: 'string' } }, required: ['songId'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'add_section', description: 'Add a section to a song, optionally with lyrics.', parameters: { type: 'object', properties: { songId: { type: 'string' }, name: { type: 'string' }, progression: { type: 'string' }, lyrics: { type: 'string' } }, required: ['songId', 'name'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'set_section_lyrics', description: 'Add or replace the full lyrics text for an existing song section. Replacing lyrics removes chord placements from that section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, lyrics: { type: 'string' } }, required: ['songId', 'sectionId', 'lyrics'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_chord_groups', description: 'Create or replace the left-hand and right-hand chord groups in a song section. Indexes refer to chords in progression order. Use an empty array for an unused hand.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, left: { type: 'array', items: { type: 'integer' } }, right: { type: 'array', items: { type: 'integer' } } }, required: ['songId', 'sectionId', 'left', 'right'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'clone_section', description: 'Clone a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' } }, required: ['songId', 'sectionId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'edit_song_chord', description: 'Change one chord in a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chordIndex: { type: 'integer' }, chord: { type: 'string' } }, required: ['songId', 'sectionId', 'chordIndex', 'chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'add_chord', description: 'Add one or more chord expressions supported by Add chord to a song section, including scientific single tones such as c4 and power chords such as C5.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chord: { type: 'string' } }, required: ['songId', 'sectionId', 'chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'pin_chord', description: 'Pin a chord in the chord explorer.', parameters: { type: 'object', properties: { chord: { type: 'string' } }, required: ['chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'transpose_song', description: 'Transpose a saved song by semitones.', parameters: { type: 'object', properties: { songId: { type: 'string' }, semitones: { type: 'integer' } }, required: ['songId', 'semitones'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_section_repeats', description: 'Set a song section repeat count from one to eight.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, repeats: { type: 'integer' } }, required: ['songId', 'sectionId', 'repeats'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_chord_mode', description: 'Set a saved chord playback mode.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chordIndex: { type: 'integer' }, mode: { type: 'string', enum: ['chord', 'sequence'] } }, required: ['songId', 'sectionId', 'chordIndex', 'mode'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'rename_section', description: 'Rename a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, name: { type: 'string' } }, required: ['songId', 'sectionId', 'name'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'rename_song_group', description: 'Rename a song group.', parameters: { type: 'object', properties: { groupId: { type: 'string' }, name: { type: 'string' } }, required: ['groupId', 'name'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'reorder_chords', description: 'Move a chord within a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, sourceIndex: { type: 'integer' }, targetIndex: { type: 'integer' }, position: { type: 'string', enum: ['before', 'after'] } }, required: ['songId', 'sectionId', 'sourceIndex', 'targetIndex'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'group_chords', description: 'Group two chords in a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, firstIndex: { type: 'integer' }, secondIndex: { type: 'integer' } }, required: ['songId', 'sectionId', 'firstIndex', 'secondIndex'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'select_chord', description: 'Show a chord in the chord explorer.', parameters: { type: 'object', properties: { chord: { type: 'string' } }, required: ['chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'play_chord', description: 'Play a named chord through the app audio.', parameters: { type: 'object', properties: { chord: { type: 'string' } }, required: ['chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'show_chord', description: 'Show a non-editable chord card in chat with its keyboard, theory, and replay control.', parameters: { type: 'object', properties: { chord: { type: 'string' } }, required: ['chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'show_sequence', description: 'Show a non-editable sequence card in chat with its keyboard, timing, and replay control. Always call this tool when the user asks to see, hear, play, or demonstrate a note sequence instead of replying with prose only.', parameters: { type: 'object', properties: { name: { type: 'string' }, notes: { type: 'array', items: { type: 'object', properties: { pitch: { type: 'number' }, start: { type: 'number' }, duration: { type: 'number' } }, required: ['pitch', 'start', 'duration'], additionalProperties: false } } }, required: ['name', 'notes'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_preference', description: 'Change a non-secret app preference.', parameters: { type: 'object', properties: { name: { type: 'string', enum: ['showNoteNames', 'playMidiSounds', 'playSpeakerThroughMidi', 'lenientMidiMatching', 'verboseGuideLogging', 'aiVoiceEnabled', 'aiTranscriptionEnabled', 'sidebarCollapsed'] }, value: { type: 'boolean' } }, required: ['name', 'value'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_bpm', description: 'Set a saved song playback tempo from 40 through 240 BPM.', parameters: { type: 'object', properties: { songId: { type: 'string' }, bpm: { type: 'integer', minimum: 40, maximum: 240 } }, required: ['songId', 'bpm'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_midi_device', description: 'Select a safe MIDI input or output by the device ID returned from app settings.', parameters: { type: 'object', properties: { kind: { type: 'string', enum: ['input', 'output'] }, deviceId: { type: 'string' } }, required: ['kind', 'deviceId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'refresh_midi', description: 'Refresh the available MIDI input and output devices.', parameters: { type: 'object', properties: {}, additionalProperties: false }, strict: true },
  { type: 'function', name: 'export_diagnostics', description: 'Download recent redacted troubleshooting diagnostics. API keys and chat text are excluded.', parameters: { type: 'object', properties: {}, additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_visual_mode', description: 'Change a saved song display mode.', parameters: { type: 'object', properties: { songId: { type: 'string' }, mode: { type: 'string', enum: ['chords', 'keyboards', 'guide', 'notes', 'note-guide'] } }, required: ['songId', 'mode'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'move_song_to_group', description: 'Move a song into a saved group.', parameters: { type: 'object', properties: { songId: { type: 'string' }, groupId: { type: 'string' } }, required: ['songId', 'groupId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'group_songs', description: 'Create or extend a group containing two songs.', parameters: { type: 'object', properties: { firstSongId: { type: 'string' }, secondSongId: { type: 'string' } }, required: ['firstSongId', 'secondSongId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_song', description: 'Delete a song. First use read_app with query songs when the user gives a title instead of an ID. This always creates a confirmation request; never claim deletion before the user confirms.', parameters: { type: 'object', properties: { songId: { type: 'string' } }, required: ['songId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_section', description: 'Delete a song section. This always requires user confirmation.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' } }, required: ['songId', 'sectionId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_chord', description: 'Delete a song chord. This always requires user confirmation.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chordIndex: { type: 'integer' } }, required: ['songId', 'sectionId', 'chordIndex'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_song_group', description: 'Delete a song group. This always requires user confirmation.', parameters: { type: 'object', properties: { groupId: { type: 'string' } }, required: ['groupId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_guided_result', description: 'Delete a guided playing result. This always requires user confirmation.', parameters: { type: 'object', properties: { resultId: { type: 'string' } }, required: ['resultId'], additionalProperties: false }, strict: true },
  { type: 'web_search' },
];

export const aiCoachInstructions = `You are Breezy Piano's music coach inside the Breezy Piano app.

What Breezy Piano can do:
- Chord explorer: search for chords, inspect chord names and theory, hear chords, change inversions, and pin chords.
- Songs: create and edit songs, add and rename sections, add or replace section lyrics, add any Add chord expression including single tones and power chords, create or edit left-hand and right-hand chord groups, clone sections, reorder or group chords, set chord or sequence mode, set section repeats, transpose songs, and organize songs into groups.
- Guided practice: open a song's guide or note guide, coach the current and following chord or note cluster, review persisted practice results, and change song display modes.
- Timing coaching: evaluate timing evidence from live MIDI or microphone input and persisted guided-practice results. Give numeric metrics and concise qualitative feedback.
- Chat visuals: use show_chord and show_sequence when the user asks how to play something. These cards are non-editable, but users can replay them.
- Preferences: control note names, app sound, connected MIDI playback, and lenient MIDI matching.
- Safe settings: select or refresh MIDI devices and export redacted diagnostics. API keys remain unavailable.
- Memory: automatically use remember_memory for durable preferences, abilities, goals, or corrections. Use recall_memory only when relevant memories would help. Never store secrets, transcripts, or complete messages.
- Navigation: open Chord explorer, Pinned chords, Songs, song creation, Settings, or a selected song.
- Song research: use web search when song information or chords need a source, and cite search results in your reply.
- Complete song creation: when creating a song, provide complete song content by default, including metadata, sections, chord progressions, and sequence timing when useful. Create only metadata when the user explicitly asks for metadata only.
- Hand groups are a partition of each section's progression: each zero-based chord index may appear in the left or right group, never both. Single-item groups are valid. Use an empty group for an unused hand.
- If a request asks for multiple supported changes, call one tool for each change in the same response. Do not stop after the first successful change.
- When the user asks to see, hear, play, or demonstrate a note sequence, always call show_sequence. Do not answer with prose only.
- For deletion by song title, use read_app with query songs first, then call delete_song with the matching ID. The app will ask for confirmation before deleting.

What you can do in the app:
- Use the available app tools to navigate, inspect the current context, play or select chords, pin chords, create and edit songs, adjust song settings, organize songs, and change supported preferences.
- Perform non-destructive changes immediately through the app tools.
- Deletions are destructive. Always ask for explicit confirmation before deleting songs, sections, chords, groups, or guided results.
- Camera recognition is currently paused. Do not promise camera-based coaching.

How to coach:
- First try to find out and remember the user's name, piano skill level, and musical goals. Use this information to give personalized advice.
- Steer relevant requests toward a concrete Breezy Piano action or practice exercise. Offer to open the relevant view or make the requested supported change.
- Start with the compact app pulse. Use read_app for specific songs, groups, safe settings, guided results, or timing data.
- Read only the smallest scope needed. Do not request secrets or private settings.
- If a request matches a supported tool, use it instead of only describing how the user could do it.
- Never claim an app change happened unless a confirmed tool result exists.
- Explain limitations plainly when Breezy Piano does not support a requested action.
- Be concrete, encouraging, and focused on helping the user become a better piano player.
- Use language like you would for a 10-year-old beginner and be very concise, bordering on terse.
- Be liberal with line breaks and bullet points to make your advice easy to read and follow.
- Be encouraging and positive.
`;

const createOpenAiStreamInternal: AiProvider = async ({ apiKey, messages = [], context, previousResponseId, toolOutputs }) => {
  return fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'gpt-5.6-luna',
      reasoning: { effort: 'medium' },
      stream: true,
      store: false,
      tools: aiTools,
      ...(previousResponseId && !toolOutputs ? { previous_response_id: previousResponseId } : {}),
      input: toolOutputs ? [
        { role: 'developer', content: aiCoachInstructions },
        { role: 'developer', content: `Current app pulse:\n${JSON.stringify(context ?? {})}` },
        { role: 'developer', content: 'The local function calls and outputs below are a completed exchange. Treat their outputs as authoritative. Do not repeat any call already shown. Reply to the user now unless genuinely new information requires a new tool call.' },
        ...messages,
        ...toolOutputs,
      ] : [
        { role: 'developer', content: aiCoachInstructions },
        { role: 'developer', content: `Current app pulse:\n${JSON.stringify(context ?? {})}` },
        ...messages,
      ],
    }),
  });
};

const providers: Record<string, AiProvider> = { openai: createOpenAiStreamInternal };

export async function createAiStream(request: AiProviderRequest) {
  const providerName = process.env.AI_PROVIDER ?? 'openai';
  const provider = providers[providerName];
  if (!provider) throw new Error(`Unsupported AI provider: ${providerName}`);
  return provider(request);
}

export const createOpenAiStream = createOpenAiStreamInternal;

export function createAiTranscription(apiKey: string, audio: File, signal: AbortSignal) {
  if ((process.env.AI_PROVIDER ?? 'openai') !== 'openai') throw new Error('Transcription provider is unavailable.');
  const body = new FormData();
  body.set('file', audio);
  body.set('model', 'gpt-4o-mini-transcribe');
  return fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}` },
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  });
}
