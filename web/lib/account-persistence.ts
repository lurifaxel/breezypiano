export type AccountData = {
  pinnedChords: unknown[];
  songs: unknown[];
  songGroups: unknown[];
  guidedResults: unknown[];
  chats: unknown[];
  memories: unknown[];
  settings: Record<string, unknown>;
  activityEventCount?: number;
};

export type SyncSnapshot = AccountData;

/** Remove credentials before data crosses the account boundary. */
export const sanitizeSettings = (settings: Record<string, unknown>) => {
  const { openAiKey: _openAiKey, ...safeSettings } = settings;
  return safeSettings;
};

export const buildSyncSnapshot = (data: AccountData): SyncSnapshot => ({
  pinnedChords: data.pinnedChords,
  songs: data.songs,
  songGroups: data.songGroups,
  guidedResults: data.guidedResults,
  chats: data.chats,
  memories: data.memories,
  settings: sanitizeSettings(data.settings),
});

export const mergeImportedData = (data: AccountData): SyncSnapshot => buildSyncSnapshot(data);

export const hasImportableData = (data: AccountData) => (data.activityEventCount ?? 0) > 0 || Object.entries(data)
  .filter(([key]) => key !== 'activityEventCount')
  .map(([, value]) => value)
  .filter((value) => Array.isArray(value))
  .some((value) => value.length > 0);
