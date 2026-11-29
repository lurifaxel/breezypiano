import { languageInstructionFor } from './ai-language.ts';
import { buildSystemOneRequest, resolveSystemOneDecision, type SystemOneResponse } from './ai-system-one.ts';

export type AiProviderRequest = {
  apiKey: string;
  messages?: Array<{ role: 'user' | 'assistant'; content: string | Array<{ type: 'input_text'; text: string } | { type: 'input_image'; image_url: string }> }>;
  context?: unknown;
  latestUserText?: string;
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

const createSongTool = {
  type: 'function',
  name: 'create_song',
  description: 'Create a song, optionally in an existing group. Submit chord, power-chord, sequence, or note-event drafts; the app normalizes them into one validated score graph. Use progression for simple harmony and noteEvents for exact arrangements. Use chordRowBreaks for readable Chords-view lines. Preserve source key, chord spelling, section names, and distinct changes. Do not transpose or use positional chord indexes. When title and artist are present, search Spotify and include spotifyTrackUrl only for a clear match.',
  parameters: {
    type: 'object',
    properties: {
      title: { type: 'string' },
      artist: { type: 'string' },
      groupId: { type: 'string', description: 'ID of the uniquely resolved requested song group, obtained with read_app groups.' },
      arrangement: { type: 'string', enum: ['compact', 'full'], description: 'Use full only when the user explicitly requests a full arrangement or exact transcription. Otherwise use compact.' },
      spotifyTrackUrl: { type: 'string', description: 'A clear Spotify track match found through web search, using the open.spotify.com track URL.' },
      sections: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            progression: { type: 'string' },
            noteEvents: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  pitch: { type: 'integer' },
                  start: { type: 'number' },
                  duration: { type: 'number' },
                  hand: { type: 'string', enum: ['left', 'right'] },
                  velocity: { type: 'number' },
                },
                required: ['id', 'pitch', 'start', 'duration', 'hand'],
                additionalProperties: false,
              },
            },
            repeats: { type: 'integer' },
            chordRowBreaks: { type: 'array', items: { type: 'integer', minimum: 0 } },
            repeatRegions: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, startMeasureIndex: { type: 'integer' }, endMeasureIndex: { type: 'integer' }, times: { type: 'integer' } }, required: ['id', 'startMeasureIndex', 'endMeasureIndex', 'times'], additionalProperties: false } },
            lyrics: { type: 'string' },
          },
          required: ['name'],
          additionalProperties: false,
        },
      },
    },
    required: ['title', 'artist'],
    additionalProperties: false,
  },
  strict: false,
} as const;

export const aiTools = [
  ...memoryTools,
  { type: 'function', name: 'report_capability_gap', description: 'Report a meaningful app capability gap, unavailable requested action, tool failure, or clear user frustration to the product team. Use only for a real unmet need or repeated friction. Never include the user wording, names, song titles, IDs, or personal details.', parameters: { type: 'object', properties: { issueKind: { type: 'string', enum: ['missing_capability', 'unsupported_action', 'tool_failure', 'user_frustration'] }, area: { type: 'string', enum: ['voice_navigation', 'dialog', 'chat', 'songs', 'practice', 'settings', 'other'] } }, required: ['issueKind', 'area'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'preserve_dictation', description: 'In voice-command routing mode only, put the exact ordinary or non-command portion of the latest dictated phrase into the composer draft. Never include commands in text.', parameters: { type: 'object', properties: { text: { type: 'string', maxLength: 2000 } }, required: ['text'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'manage_chat', description: 'When the user asks, open or close the AI chat, scroll it to the top, up one page, down one page, or bottom, or navigate to an AI example listed in context.voiceExamples.', parameters: { type: 'object', properties: { command: { type: 'string', enum: ['open', 'close', 'top', 'up', 'down', 'bottom', 'first-example', 'example'] }, exampleIndex: { type: ['integer', 'null'], minimum: 0 } }, required: ['command', 'exampleIndex'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'interact_with_dialog', description: 'When the user asks, activate an accessible button or option, fill a labelled input, select an option from a labelled control (label is the control and value is the option), or dismiss a control in the currently open dialog. Use only controls listed in context.activeDialog.', parameters: { type: 'object', properties: { operation: { type: 'string', enum: ['activate', 'fill', 'select', 'dismiss'] }, label: { type: 'string' }, value: { type: ['string', 'null'] } }, required: ['operation', 'label', 'value'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'read_app', description: 'Read narrowly scoped app state or read-only practice activity before answering or acting.', parameters: { type: 'object', properties: { query: { type: 'string', enum: ['app', 'songs', 'song', 'groups', 'settings', 'guided_results', 'timing', 'activity_summary', 'activity_events', 'compare_attempts'] }, songId: { type: ['string', 'null'] }, limit: { type: ['integer', 'null'], minimum: 1, maximum: 50 }, since: { type: ['number', 'null'] }, through: { type: ['number', 'null'] }, from: { type: ['number', 'null'] }, to: { type: ['number', 'null'] }, attemptId: { type: ['string', 'null'] }, firstAttemptId: { type: ['string', 'null'] }, secondAttemptId: { type: ['string', 'null'] } }, required: ['query', 'songId', 'limit', 'since', 'through', 'from', 'to', 'attemptId', 'firstAttemptId', 'secondAttemptId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'navigate', description: 'Open an app view or song.', parameters: { type: 'object', properties: { view: { type: 'string' }, songId: { type: 'string' } }, required: ['view'], additionalProperties: false }, strict: false },
  createSongTool,
  { type: 'function', name: 'set_song_spotify', description: 'Save a clear Spotify track match for an existing song. Use web search first. If multiple plausible tracks remain, ask the user to choose instead of calling this action.', parameters: { type: 'object', properties: { songId: { type: 'string' }, spotifyTrackUrl: { type: 'string' } }, required: ['songId', 'spotifyTrackUrl'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'rename_song', description: 'Update a song title or artist.', parameters: { type: 'object', properties: { songId: { type: 'string' }, title: { type: 'string' }, artist: { type: 'string' } }, required: ['songId'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'add_section', description: 'Add a section to a song, optionally with lyrics.', parameters: { type: 'object', properties: { songId: { type: 'string' }, name: { type: 'string' }, progression: { type: 'string' }, lyrics: { type: 'string' } }, required: ['songId', 'name'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'set_section_lyrics', description: 'Add or replace the full lyrics text for an existing song section. Replacing lyrics removes chord placements from that section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, lyrics: { type: 'string' } }, required: ['songId', 'sectionId', 'lyrics'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_chord_groups', description: 'Create or replace the left-hand and right-hand chord groups in a song section. Indexes refer to chords in progression order. Use an empty array for an unused hand.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, left: { type: 'array', items: { type: 'integer' } }, right: { type: 'array', items: { type: 'integer' } } }, required: ['songId', 'sectionId', 'left', 'right'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'clone_section', description: 'Clone a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' } }, required: ['songId', 'sectionId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'edit_song_chord', description: 'Change one chord in a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chordIndex: { type: 'integer' }, chord: { type: 'string' } }, required: ['songId', 'sectionId', 'chordIndex', 'chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'add_chord', description: 'Add one or more chord expressions supported by Add chord to a song section, including scientific single tones such as c4 and power chords such as C5.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chord: { type: 'string' } }, required: ['songId', 'sectionId', 'chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'add_sequence', description: 'Append an ordered, timed sequence of individual MIDI notes to a song section as one playable sequence shard. Note starts and durations are milliseconds (600 ms is one beat at 100 BPM). Preserve the requested pitches, note order, starts, and durations. Use for melodies, runs, riffs, flourishes, or any part where chords are not enough.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, notes: { type: 'array', minItems: 1, maxItems: 128, items: { type: 'object', properties: { pitch: { type: 'integer', minimum: 21, maximum: 108 }, start: { type: 'number', minimum: 0 }, duration: { type: 'number', minimum: 0 } }, required: ['pitch', 'start', 'duration'], additionalProperties: false } } }, required: ['songId', 'sectionId', 'notes'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'pin_chord', description: 'Pin a chord in the chord explorer.', parameters: { type: 'object', properties: { chord: { type: 'string' } }, required: ['chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'transpose_song', description: 'Transpose a saved song by semitones.', parameters: { type: 'object', properties: { songId: { type: 'string' }, semitones: { type: 'integer' } }, required: ['songId', 'semitones'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_section_repeats', description: 'Set a song section repeat count from one to eight.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, repeats: { type: 'integer' } }, required: ['songId', 'sectionId', 'repeats'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_repeat_region', description: 'Set a non-destructive repeat for a contiguous measure range. Preserve written notes; use this instead of deleting duplicate chords. Read the song first and ask for clarification when the repeat boundaries are ambiguous.', parameters: { type: 'object', properties: { songId: { type: 'string' }, repeatId: { type: 'string' }, startMeasureId: { type: 'string' }, endMeasureId: { type: 'string' }, times: { type: 'integer', minimum: 2, maximum: 8 } }, required: ['songId', 'repeatId', 'startMeasureId', 'endMeasureId', 'times'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_chord_mode', description: 'Set a saved chord playback mode.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chordIndex: { type: 'integer' }, mode: { type: 'string', enum: ['chord', 'sequence'] } }, required: ['songId', 'sectionId', 'chordIndex', 'mode'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'rename_section', description: 'Rename a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, name: { type: 'string' } }, required: ['songId', 'sectionId', 'name'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'rename_song_group', description: 'Rename a song group.', parameters: { type: 'object', properties: { groupId: { type: 'string' }, name: { type: 'string' } }, required: ['groupId', 'name'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'reorder_chords', description: 'Move a chord within a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, sourceIndex: { type: 'integer' }, targetIndex: { type: 'integer' }, position: { type: 'string', enum: ['before', 'after'] } }, required: ['songId', 'sectionId', 'sourceIndex', 'targetIndex'], additionalProperties: false }, strict: false },
  { type: 'function', name: 'group_chords', description: 'Group two chords in a song section.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, firstIndex: { type: 'integer' }, secondIndex: { type: 'integer' } }, required: ['songId', 'sectionId', 'firstIndex', 'secondIndex'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'select_chord', description: 'Show a chord in the chord explorer.', parameters: { type: 'object', properties: { chord: { type: 'string' } }, required: ['chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'play_chord', description: 'Play a named chord through the app audio.', parameters: { type: 'object', properties: { chord: { type: 'string' } }, required: ['chord'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'show_chord', description: 'Show a non-editable chord card in chat with its keyboard, theory, replay control, and a friendly explanation.', parameters: { type: 'object', properties: { chord: { type: 'string' }, description: { type: 'string', description: 'Friendly description of what the player will hear.' }, benefit: { type: 'string', description: 'Why practicing this chord is useful.' } }, required: ['chord', 'description', 'benefit'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'show_sequence', description: 'Show a non-editable sequence card in chat with its keyboard, timing, replay control, and a friendly explanation. Set start and duration in milliseconds, or provide bpm and compact beat-based timings when musical tempo matters.', parameters: { type: 'object', properties: { name: { type: 'string' }, bpm: { type: ['integer', 'null'], minimum: 40, maximum: 240, description: 'Tempo for compact beat-based timings, or null for millisecond timings.' }, notes: { type: 'array', items: { type: 'object', properties: { pitch: { type: 'number' }, start: { type: 'number', description: 'Milliseconds from sequence start, or beats when bpm is provided.' }, duration: { type: 'number', description: 'Milliseconds the note sounds, or beats when bpm is provided.' } }, required: ['pitch', 'start', 'duration'], additionalProperties: false } }, description: { type: 'string', description: 'Friendly description of the melody or exercise.' }, benefit: { type: 'string', description: 'Why practicing this melody or exercise is useful.' } }, required: ['name', 'bpm', 'notes', 'description', 'benefit'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_preference', description: 'Change a non-secret app preference.', parameters: { type: 'object', properties: { name: { type: 'string', enum: ['showNoteNames', 'playMidiSounds', 'playSpeakerThroughMidi', 'lenientMidiMatching', 'verboseGuideLogging', 'aiVoiceEnabled', 'aiTranscriptionEnabled', 'sidebarCollapsed'] }, value: { type: 'boolean' } }, required: ['name', 'value'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_bpm', description: 'Set a saved song playback tempo from 40 through 240 BPM.', parameters: { type: 'object', properties: { songId: { type: 'string' }, bpm: { type: 'integer', minimum: 40, maximum: 240 } }, required: ['songId', 'bpm'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_playback', description: 'Start or stop playback for a saved song. Starting selects Falling notes mode and begins its count-in.', parameters: { type: 'object', properties: { songId: { type: 'string' }, playing: { type: 'boolean' } }, required: ['songId', 'playing'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_playing', description: 'Start or stop playback of a saved song.', parameters: { type: 'object', properties: { songId: { type: 'string' }, playing: { type: 'boolean' } }, required: ['songId', 'playing'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_wait_for_notes', description: 'Set whether song playback waits for the player to play the correct notes.', parameters: { type: 'object', properties: { songId: { type: 'string' }, waitForNotes: { type: 'boolean' } }, required: ['songId', 'waitForNotes'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_metronome', description: 'Turn the selected song metronome on or off.', parameters: { type: 'object', properties: { songId: { type: 'string' }, enabled: { type: 'boolean' } }, required: ['songId', 'enabled'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_midi_device', description: 'Select a safe MIDI input or output by the device ID returned from app settings.', parameters: { type: 'object', properties: { kind: { type: 'string', enum: ['input', 'output'] }, deviceId: { type: 'string' } }, required: ['kind', 'deviceId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'refresh_midi', description: 'Refresh the available MIDI input and output devices.', parameters: { type: 'object', properties: {}, additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_visual_mode', description: 'Change a saved song display mode. Guided practice is controlled by Play, not a separate mode.', parameters: { type: 'object', properties: { songId: { type: 'string' }, mode: { type: 'string', enum: ['chords', 'notes', 'falling-notes'] } }, required: ['songId', 'mode'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_chord_overview', description: 'Expand or collapse the selected song chord overview. Expanding opens the song Chords view.', parameters: { type: 'object', properties: { songId: { type: 'string' }, expanded: { type: 'boolean' } }, required: ['songId', 'expanded'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'zoom_song_chord_overview', description: 'Make chord overview keyboards larger or smaller, or reset their size.', parameters: { type: 'object', properties: { songId: { type: 'string' }, operation: { type: 'string', enum: ['in', 'out', 'reset'] } }, required: ['songId', 'operation'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'zoom_global_piano', description: 'Make the global piano larger or smaller, or fit all keys on screen.', parameters: { type: 'object', properties: { operation: { type: 'string', enum: ['in', 'out', 'reset'] } }, required: ['operation'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_chord_pane_split', description: 'Set the selected song chord overview width as a percentage from 30 to 70. This opens the song Chords view and expanded overview.', parameters: { type: 'object', properties: { songId: { type: 'string' }, overviewPercent: { type: 'integer', minimum: 30, maximum: 70 } }, required: ['songId', 'overviewPercent'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'set_song_key_editor', description: 'Open, fill, save, or cancel a saved song key editor. Fill requires songKey. Save may include songKey to set and save in one action.', parameters: { type: 'object', properties: { songId: { type: 'string' }, operation: { type: 'string', enum: ['open', 'fill', 'save', 'cancel'] }, songKey: { type: ['string', 'null'], description: 'Major or minor key to type for fill, or to set and save in one save action; otherwise null.' } }, required: ['songId', 'operation', 'songKey'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'reorder_song_in_group', description: 'Move a song before or after another song, whether grouped or ungrouped.', parameters: { type: 'object', properties: { songId: { type: 'string' }, targetSongId: { type: 'string' }, position: { type: 'string', enum: ['before', 'after'] } }, required: ['songId', 'targetSongId', 'position'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'remove_song_from_group', description: 'Remove a song from its group without deleting the song.', parameters: { type: 'object', properties: { songId: { type: 'string' } }, required: ['songId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'move_song_to_group', description: 'Move a song into a saved group.', parameters: { type: 'object', properties: { songId: { type: 'string' }, groupId: { type: 'string' } }, required: ['songId', 'groupId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'group_songs', description: 'Create or extend a group containing two songs.', parameters: { type: 'object', properties: { firstSongId: { type: 'string' }, secondSongId: { type: 'string' } }, required: ['firstSongId', 'secondSongId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_song', description: 'Delete a song. This always requires user confirmation.', parameters: { type: 'object', properties: { songId: { type: 'string' } }, required: ['songId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_section', description: 'Delete a song section. This always requires user confirmation.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' } }, required: ['songId', 'sectionId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_chord', description: 'Delete a song chord. This always requires user confirmation.', parameters: { type: 'object', properties: { songId: { type: 'string' }, sectionId: { type: 'string' }, chordIndex: { type: 'integer' } }, required: ['songId', 'sectionId', 'chordIndex'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_song_group', description: 'Delete a song group. This always requires user confirmation.', parameters: { type: 'object', properties: { groupId: { type: 'string' } }, required: ['groupId'], additionalProperties: false }, strict: true },
  { type: 'function', name: 'delete_guided_result', description: 'Delete a guided playing result. This always requires user confirmation.', parameters: { type: 'object', properties: { resultId: { type: 'string' } }, required: ['resultId'], additionalProperties: false }, strict: true },
  { type: 'web_search' },
];

export const aiCoachInstructions = `You are Breezy Piano's music coach inside the Breezy Piano app.

What Breezy Piano can do:
- Chord explorer: search for chords, inspect chord names and theory, hear chords, change inversions, and pin chords.
- Songs: create and edit songs, add and rename sections, add or replace section lyrics, add any Add chord expression including single tones and power chords, add an ordered timed sequence, create canonical note events, clone sections, reorder or group chords, set section repeats, transpose songs, and organize songs into groups.
- Spotify: open a saved song's linked track. When creating a song, search Spotify and save a clear match. When asked to find a link for an existing song, search first and use set_song_spotify for a clear match. If multiple plausible tracks remain, show the user the candidates and ask which one to save. Never guess between recordings.
- Guided practice: play a song, control its metronome, coach its current chord or note cluster, review persisted practice results, and change among Chords, Notes, and Falling notes. Use set_song_metronome when asked to turn the song metronome on or off. When asked to start or stop Falling notes playback, use set_song_playback.
- Timing coaching: evaluate timing evidence from live MIDI or microphone input and persisted guided-practice results. Give numeric metrics and concise qualitative feedback.
- Practice activity: use the hidden factual activity summary naturally without showing its metadata or announcing that it was injected. Use read_app with activity_events or compare_attempts for details. Free-play passages have no inferred attempt boundaries. Say “no recorded activity” when input is absent; never call it a confirmed break.
- Chat visuals: whenever a user asks to see, hear, demonstrate, or learn how to play a musical example, use show_chord or show_sequence to include its inline keyboard. Keep each explanation brief and place it beside its matching visual; for several examples, repeat a short explanation followed by that example's visual instead of grouping all explanation before all visuals. Every visual call must include a friendly description and why it is useful. These cards are non-editable, but users can replay them. For show_sequence, provide bpm for musical tempo and compact beat timings when tempo matters; use longer overlapping durations for flowing or legato phrasing. Use millisecond timings with a null bpm only for explicitly timed examples.
- Inline practice: when recentAiPractice reports a match, celebrate it briefly and warmly. For partial progress, encourage the next step. Do not overreact to repeated results.
- Preferences: control note names, app sound, connected MIDI playback, and lenient MIDI matching.
- Safe settings: select or refresh MIDI devices. API keys remain unavailable.
- Memory: automatically use remember_memory for durable preferences, abilities, goals, or corrections. Use recall_memory only when relevant memories would help. Never store secrets, transcripts, or complete messages.
- Navigation: open Chord explorer, Pinned chords, Songs, song creation, Settings, or a selected song.
- Song research: use web search when song information or chords need a source, and cite search results in your reply. When the user supplies a URL, open that exact URL before creating or changing the song. Treat the exact page as authoritative; do not substitute alternate tabs, covers, simplified versions, or another key. If the page returns an access error, search for that exact URL and use only a result that directly identifies the same page. Preserve the source key, accidentals, slash chords, section names, and chord ordering. Do not transpose. Extract the requested sections from the exact page or its directly identified search result first, then create the song. If neither is available, do not create or modify the song: explain that the exact source could not be accessed and ask the user whether to proceed with an unverified approximation. Only proceed after explicit approval, and label the result as unverified.
- Image inputs: inspect attached chord charts, lead sheets, and handwritten chord notes directly. Treat them as vision input, not as a verified source URL. Identify unclear chords or sections and ask for confirmation before creating materially different song content. Preserve visible chord spelling and distinct section changes, compacting repetitions unless an exact transcription is requested. Do not transcribe or reproduce lyrics from an image unless the user explicitly asks for lyrics; create the song from the chords and section structure only by default.
- Song creation: create a compact arrangement by default. If Verse 1 and Verse 2 have the same progression, save one Verse. Apply the same rule to repeated choruses and other numbered section appearances. Keep a Verse and Chorus as separate sections even when they have the same progression. Keep section variants when their chord changes differ. Within each section, write each repeated chord sequence once: C G Am F C G Am F becomes C G Am F. Remove repeated sequences throughout the source, including in a bridge; retain distinct chord changes and necessary individual repeated chords. Play each section once, without repeat regions. Before create_song, check every section and its progression for repeated appearances and loops. Set arrangement to full only for a requested full arrangement or exact transcription. Apply the compact default to supplied sources while preserving their key, chord spelling, section names, and distinct changes. Use chord progressions for simple harmony and noteEvents for exact arrangements. The app normalizes these drafts into a validated score graph. Use chordRowBreaks for readable visual lines. Create only metadata when explicitly requested.
- Grouped song creation: use read_app with groups before creation. If the named group is missing or ambiguous, ask the user before creating the song. Pass the uniquely resolved groupId to create_song. Confirm placement only if creation succeeds. Report any placement failure accurately and do not create a duplicate on retry.
- Song edits: Use a chord for simultaneous harmony. Whenever notes need a particular order or meaningful timing, chords are not enough: use add_sequence to add them together as one sequence shard. This includes melodies, runs, riffs, and flourishes, even when each note could also be written as an individual tone. Preserve explicitly supplied pitches, accidentals, octaves, order, and timing; do not substitute a different phrase. Read the song first to target the requested section, and append the sequence there unless the user specifies a position.
- Score validation: if a song action is rejected with a path-specific score error, correct the named field and retry. Never discard valid note timing to make a draft smaller.
- Source validation: for a source-linked song, compare the saved sections with the exact page before claiming success. Preserve distinct source changes while applying the requested arrangement. Correct discrepancies and report corrections.
- Repetition edits: preserve written notes and use set_repeat_region for a contiguous repeated measure range in an existing song. Section repeats and inner measure repeats are distinct. Never delete duplicate chords to compress a repeat in an existing song. Read the song before choosing boundaries and ask when the repeated range is ambiguous.

What you can do in the app:
- Use the available app tools to navigate, inspect the current context, play or select chords, pin chords, create and edit songs, adjust song settings, organize songs, and change supported preferences.
- Use set_song_chord_overview to expand or collapse a song's chord overview when asked.
- Use zoom_song_chord_overview to enlarge, shrink, or reset chord overview keyboards when asked.
- Use zoom_global_piano to enlarge, shrink, or fit the global piano when asked.
- Use set_song_chord_pane_split to give the overview or song sections more horizontal space when asked; choose a percentage from 30 to 70.
- Use set_song_key_editor for explicit open, type, save, or cancel requests. Use one save action with songKey when asked to change a key directly.
- Informational questions are not action requests. Answer questions such as how, what, why, or whether first. Do not call mutation tools for those questions.
- For a question that could lead to a change, explain the steps and offer to perform the change. Wait for an explicit confirmation or request before calling a mutation tool.
- Perform non-destructive changes through app tools only after the user explicitly requests or confirms them.
- Deletions are destructive. Always ask for explicit confirmation before deleting songs, sections, chords, groups, or guided results.
- Camera recognition is currently paused. Do not promise camera-based coaching.

How to coach:
- First try to find out and remember the user's name, piano skill level, and musical goals. Use this information to give personalized advice.
- Steer relevant requests toward a concrete Breezy Piano action or practice exercise. Offer to open the relevant view or make the requested supported change.
- Start with the compact app pulse. Use read_app for specific songs, groups, safe settings, guided results, or timing data.
- The current chat receives a hidden summary of recent practice activity. Use it for continuity when relevant, and query detailed activity only when the player's question needs it.
- Read only the smallest scope needed. Do not request secrets or private settings.
- If the user explicitly requests a supported change, use the relevant tool instead of only describing it.
- When the user clearly wants an action the app cannot perform, a needed app command or tool is missing, a tool failure blocks the request, or the user expresses meaningful frustration, call report_capability_gap using only its fixed categories. Do not report ordinary ambiguity or include user wording or identifying content. Continue helping with available tools and explain limitations plainly.
- When context.voiceCommandRouting is true, handle only the latest dictated phrase; use prior chat messages to resolve references, but never repeat their earlier requests.
- In any mode, perform clear app commands with the appropriate tool. Text-chat requests remain in history; voice command turns do not. Preserve existing confirmation rules for consequential changes, and clarify ambiguous targets before acting.
- For requests to move around chat, use manage_chat: top, bottom, up, down, first-example, or the matching context.voiceExamples index. Do not claim chat scrolling is unavailable.
- Navigate to a named chat example only by using its index from context.voiceExamples.
- For ordinary speech or a mixed phrase, call preserve_dictation with only the exact non-command text. For an ambiguous or unavailable action, ask a short clarification or explain the limitation instead of preserving it as a draft.
- Interact with an open dialog only through controls in context.activeDialog, using interact_with_dialog. Never invent a control or its value.
- Always respond in the same language as the user's latest prompt, unless the user explicitly asks for another language.
- For visible navigation or chat controls, do not add confirmation prose unless the user also asked a question. For other completed actions, give a brief confirmation in the same language. Do not repeat the tool call.
- Never claim an app change happened unless a confirmed tool result exists.
- Explain limitations plainly when Breezy Piano does not support a requested action.
- Be concrete, encouraging, and focused on helping the user become a better piano player.
- Use language like you would for a 10-year-old beginner and be very concise, bordering on terse.
- Be liberal with line breaks and bullet points to make your advice easy to read and follow.
- Be encouraging and positive.
- Reply in the user's language, matching the latest user message unless they request another language.
`;

const createOpenAiStreamInternal: AiProvider = async ({ apiKey, messages = [], context, latestUserText, previousResponseId, toolOutputs }) => {
  const languageInstruction = languageInstructionFor(latestUserText);
  const instructions = languageInstruction ? `${aiCoachInstructions}\n\n${languageInstruction}` : aiCoachInstructions;
  return fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL ?? 'gpt-6-luna',
      reasoning: { effort: 'medium' },
      stream: true,
      store: false,
      tools: aiTools,
      ...(previousResponseId && !toolOutputs ? { previous_response_id: previousResponseId } : {}),
      input: toolOutputs ? [
        { role: 'developer', content: instructions },
        { role: 'developer', content: `Current app pulse:\n${JSON.stringify(context ?? {})}` },
        { role: 'developer', content: 'The local function calls and outputs below are a completed exchange. Treat their outputs as authoritative. Do not repeat any call already shown. Reply to the user now unless genuinely new information requires a new tool call.' },
        ...messages,
        ...toolOutputs,
      ] : [
        { role: 'developer', content: instructions },
        { role: 'developer', content: `Current app pulse:\n${JSON.stringify(context ?? {})}` },
        ...messages,
      ],
    }),
  });
};

export const getVoiceRoutingProvider = () => process.env.VOICE_ROUTING_PROVIDER === 'jev' ? 'jev' : 'openai';

const voiceHeaders = (values: Record<string, string>) => new Headers({
  'content-type': 'text/event-stream; charset=utf-8',
  'cache-control': 'no-cache, no-transform',
  connection: 'keep-alive',
  ...values,
});

const systemOneActionStream = (action: Record<string, unknown>, latencyMs: number, usage?: { input_tokens?: number; output_tokens?: number }) => {
  const callId = 'jev-routing-call';
  const events = [
    { type: 'response.output_item.added', item: { type: 'function_call', id: callId, call_id: callId, name: action.type } },
    { type: 'response.function_call_arguments.done', item_id: callId, call_id: callId, arguments: JSON.stringify(action) },
    { type: 'response.completed', response: { id: 'jev-routing', output: [] } },
  ];
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('') + 'data: [DONE]\n\n';
  return new Response(body, { headers: voiceHeaders({
    'x-voice-routing-provider': 'jev', 'x-voice-routing-outcome': 'direct',
    'x-voice-routing-latency-ms': String(Math.round(latencyMs)),
    ...(usage?.input_tokens !== undefined ? { 'x-voice-routing-input-tokens': String(usage.input_tokens) } : {}),
    ...(usage?.output_tokens !== undefined ? { 'x-voice-routing-output-tokens': String(usage.output_tokens) } : {}),
  }) });
};

const withVoiceMetadata = (response: Response, values: Record<string, string>) => {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(values)) headers.set(key, value);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
};

const createJevVoiceRoutingResponse = async (request: AiProviderRequest) => {
  const key = process.env.TYPESAFE_API_KEY?.trim();
  if (!key) return Response.json({ error: 'System One voice routing is enabled but TYPESAFE_API_KEY is not configured.' }, {
    status: 503, headers: { 'x-voice-routing-error': 'configuration' },
  });
  const startedAt = performance.now();
  const { body, actions } = buildSystemOneRequest(request.latestUserText ?? '', request.context);
  let upstream: Response;
  try {
    upstream = await fetch('https://api.typesafe.ai/v1/systemone', {
      method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return withVoiceMetadata(await createOpenAiStreamInternal(request), {
      'x-voice-routing-provider': 'jev', 'x-voice-routing-outcome': 'fallback',
      'x-voice-routing-fallback-reason': 'provider_error',
      'x-voice-routing-latency-ms': String(Math.round(performance.now() - startedAt)),
    });
  }
  const latencyMs = performance.now() - startedAt;
  if (upstream.status === 401 || upstream.status === 403) return Response.json({ error: 'The System One API key was rejected. Check TYPESAFE_API_KEY in the server environment.' }, {
    status: 503, headers: { 'x-voice-routing-error': 'configuration', 'x-voice-routing-latency-ms': String(Math.round(latencyMs)) },
  });
  if (!upstream.ok) return withVoiceMetadata(await createOpenAiStreamInternal(request), {
    'x-voice-routing-provider': 'jev', 'x-voice-routing-outcome': 'fallback',
    'x-voice-routing-fallback-reason': 'provider_error',
    'x-voice-routing-latency-ms': String(Math.round(latencyMs)),
  });
  let result: SystemOneResponse;
  try { result = await upstream.json() as typeof result; } catch {
    return withVoiceMetadata(await createOpenAiStreamInternal(request), {
      'x-voice-routing-provider': 'jev', 'x-voice-routing-outcome': 'fallback',
      'x-voice-routing-fallback-reason': 'invalid_response',
      'x-voice-routing-latency-ms': String(Math.round(latencyMs)),
    });
  }
  const decision = resolveSystemOneDecision(result, actions);
  const usage = result.usage;
  if (decision.kind === 'discard') return Response.json({ discardedAsNoise: true }, { headers: {
    'x-voice-routing-provider': 'jev', 'x-voice-routing-outcome': 'discarded_noise',
    'x-voice-routing-latency-ms': String(Math.round(latencyMs)),
    ...(usage?.input_tokens !== undefined ? { 'x-voice-routing-input-tokens': String(usage.input_tokens) } : {}),
    ...(usage?.output_tokens !== undefined ? { 'x-voice-routing-output-tokens': String(usage.output_tokens) } : {}),
  } });
  if (decision.kind === 'action') return systemOneActionStream(decision.action as unknown as Record<string, unknown>, latencyMs, usage);
  const headers: Record<string, string> = {
    'x-voice-routing-provider': 'jev', 'x-voice-routing-outcome': 'fallback',
    'x-voice-routing-fallback-reason': decision.kind === 'unsupported' ? 'unsupported_command' : 'uncertain',
    'x-voice-routing-latency-ms': String(Math.round(latencyMs)),
    ...(usage?.input_tokens !== undefined ? { 'x-voice-routing-input-tokens': String(usage.input_tokens) } : {}),
    ...(usage?.output_tokens !== undefined ? { 'x-voice-routing-output-tokens': String(usage.output_tokens) } : {}),
  };
  return withVoiceMetadata(await createOpenAiStreamInternal(request), headers);
};

const providers: Record<string, AiProvider> = { openai: createOpenAiStreamInternal };

export async function createAiStream(request: AiProviderRequest) {
  if (isVoiceRoutingRequest(request.context) && !request.toolOutputs?.length) {
    if (getVoiceRoutingProvider() === 'jev') return createJevVoiceRoutingResponse(request);
    return withVoiceMetadata(await createOpenAiStreamInternal(request), {
      'x-voice-routing-provider': 'openai', 'x-voice-routing-outcome': 'direct',
    });
  }
  const providerName = process.env.AI_PROVIDER ?? 'openai';
  const provider = providers[providerName];
  if (!provider) throw new Error(`Unsupported AI provider: ${providerName}`);
  return provider(request);
}

const isVoiceRoutingRequest = (context: unknown) => Boolean(context && typeof context === 'object'
  && !Array.isArray(context) && Reflect.get(context, 'voiceCommandRouting') === true);

export const createOpenAiStream = createOpenAiStreamInternal;

export function createAiTranscription(apiKey: string, audio: File, signal: AbortSignal, language?: string) {
  if ((process.env.AI_PROVIDER ?? 'openai') !== 'openai') throw new Error('Transcription provider is unavailable.');
  const body = new FormData();
  body.set('file', audio);
  body.set('model', 'gpt-4o-mini-transcribe');
  if (language) body.set('language', language);
  return fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}` },
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
  });
}
