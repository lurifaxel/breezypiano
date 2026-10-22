import { browserImportableChats } from './ai-chat.ts';

export type AccountData = {
  pinnedChords: unknown[];
  songs: unknown[];
  songGroups: unknown[];
  guidedResults: unknown[];
  chats: unknown[];
  memories: unknown[];
  settings: Record<string, unknown>;
  activityEventCount?: number;
  accountRevision?: string | null;
};

export type SyncSnapshot = AccountData;
export type ImportChoice = 'account' | 'browser' | 'both';
export type MergePreference = 'account' | 'browser';

export const isPaidEntitlement = (value: { tier?: unknown } | null | undefined) => value?.tier === 'pianista' || value?.tier === 'virtuoso';

/** Remove credentials before data crosses the account boundary. */
export const sanitizeSettings = (settings: Record<string, unknown>) => {
  const { openAiKey: _openAiKey, selectedMidiInputId: _midiInput, selectedMidiOutputId: _midiOutput, ...safeSettings } = settings;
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
  accountRevision: data.accountRevision ?? null,
});

export const mergeImportedData = (data: AccountData): SyncSnapshot => buildSyncSnapshot(data);

const recordId = (value: unknown) => value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string'
  ? (value as { id: string }).id
  : null;

const mergeRecords = (browser: unknown[], account: unknown[], preference: MergePreference, preserveDuplicates = false) => {
  const preferred = preference === 'account' ? account : browser;
  const secondary = preference === 'account' ? browser : account;
  if (!preserveDuplicates) {
    const merged = new Map<string, unknown>();
    for (const item of [...secondary, ...preferred]) {
      const id = recordId(item);
      if (id) merged.set(id, item);
    }
    return [...merged.values()];
  }
  const preferredIds = new Set(preferred.map(recordId).filter((id): id is string => id !== null));
  return [
    ...preferred.filter((item) => recordId(item) !== null),
    ...secondary.filter((item) => {
      const id = recordId(item);
      return id !== null && !preferredIds.has(id);
    }),
  ];
};

export const mergeAccountData = (browser: AccountData, account: AccountData, preference: MergePreference): SyncSnapshot => ({
  pinnedChords: [...new Set(preference === 'account' ? [...browser.pinnedChords, ...account.pinnedChords] : [...account.pinnedChords, ...browser.pinnedChords])],
  songs: mergeRecords(browser.songs, account.songs, preference),
  songGroups: mergeRecords(browser.songGroups, account.songGroups, preference),
  guidedResults: mergeRecords(browser.guidedResults, account.guidedResults, preference),
  chats: mergeRecords(browser.chats, account.chats, preference, true),
  memories: mergeRecords(browser.memories, account.memories, preference, true),
  settings: { ...(preference === 'account' ? browser.settings : account.settings), ...(preference === 'account' ? account.settings : browser.settings) },
  accountRevision: account.accountRevision ?? null,
});

export const importChoices = (hasBrowserData: boolean, hasAccountData: boolean): ImportChoice[] => {
  if (hasBrowserData && hasAccountData) return ['account', 'browser', 'both'];
  if (hasAccountData) return ['account'];
  if (hasBrowserData) return ['browser'];
  return [];
};

export const importableDataCounts = (data: AccountData) => ({
  activityEventCount: data.activityEventCount ?? 0,
  pinnedChordCount: data.pinnedChords.length,
  songCount: data.songs.length,
  songGroupCount: data.songGroups.length,
  guidedResultCount: data.guidedResults.length,
  chatCount: browserImportableChats(data.chats as Array<{ ephemeral?: boolean }>).length,
  memoryCount: data.memories.length,
  settingCount: Object.keys(sanitizeSettings(data.settings)).length,
});

export const hasImportableData = (data: AccountData) => Object.values(importableDataCounts(data)).some((count) => count > 0);
