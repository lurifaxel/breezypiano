export type AiAction =
  | { type: 'navigate'; view: string; songId?: string }
  | { type: 'create_song'; title: string; artist: string }
  | { type: 'add_section'; songId: string; name: string; progression?: string }
  | { type: 'edit_song_chord'; songId: string; sectionId: string; chordIndex: number; chord: string }
  | { type: 'delete_song'; songId: string }
  | { type: 'delete_section'; songId: string; sectionId: string }
  | { type: 'delete_chord'; songId: string; sectionId: string; chordIndex: number }
  | { type: 'delete_song_group'; groupId: string }
  | { type: 'delete_guided_result'; resultId: string };

const destructiveActions = new Set<AiAction['type']>([
  'delete_song', 'delete_section', 'delete_chord', 'delete_song_group', 'delete_guided_result',
]);

export const isDestructiveAiAction = (action: AiAction) => destructiveActions.has(action.type);

export const describeAiAction = (action: AiAction) => {
  switch (action.type) {
    case 'navigate': return `Open ${action.view}${action.songId ? ` for song ${action.songId}` : ''}`;
    case 'create_song': return `Create song “${action.title}” by ${action.artist}`;
    case 'add_section': return `Add section “${action.name}” to song ${action.songId}`;
    case 'edit_song_chord': return `Change chord ${action.chordIndex + 1} in section ${action.sectionId} to ${action.chord}`;
    case 'delete_song': return `Delete song ${action.songId}`;
    case 'delete_section': return `Delete section ${action.sectionId} from song ${action.songId}`;
    case 'delete_chord': return `Delete chord ${action.chordIndex + 1} from section ${action.sectionId}`;
    case 'delete_song_group': return `Delete song group ${action.groupId}`;
    case 'delete_guided_result': return `Delete guided result ${action.resultId}`;
  }
};

export const validateAiAction = (value: unknown): AiAction | null => {
  if (!value || typeof value !== 'object' || !('type' in value) || typeof value.type !== 'string') return null;
  const action = value as Record<string, unknown>;
  if (action.type === 'navigate' && typeof action.view === 'string') return value as AiAction;
  if (action.type === 'create_song' && typeof action.title === 'string' && typeof action.artist === 'string') return value as AiAction;
  if (action.type === 'add_section' && typeof action.songId === 'string' && typeof action.name === 'string') return value as AiAction;
  if (action.type === 'edit_song_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex) && typeof action.chord === 'string') return value as AiAction;
  const actionType = action.type as string;
  if (['delete_song', 'delete_song_group', 'delete_guided_result'].includes(actionType) && typeof action[`${actionType === 'delete_song' ? 'song' : actionType === 'delete_song_group' ? 'group' : 'result'}Id`] === 'string') return value as AiAction;
  if (action.type === 'delete_section' && typeof action.songId === 'string' && typeof action.sectionId === 'string') return value as AiAction;
  if (action.type === 'delete_chord' && typeof action.songId === 'string' && typeof action.sectionId === 'string' && Number.isInteger(action.chordIndex)) return value as AiAction;
  return null;
};
