export type AppView =
  | 'chord-explorer'
  | 'pinned'
  | 'songs'
  | 'songs-create'
  | 'settings';

export type NavigationState = {
  activeView: AppView;
  selectedSongId: string | null;
  settingsReturnView: Exclude<AppView, 'settings'>;
  selectedSongVisualMode?: SongVisualMode;
};

export type SongVisualMode = 'chords' | 'notes' | 'falling-notes' | 'keyboards' | 'guide' | 'note-guide';

export const shouldShowNewSongShortcut = (activeView: AppView) =>
  activeView !== 'settings' && activeView !== 'songs-create';

export const shouldShowAccountSettingsPanel = (
  activeView: AppView,
  settingsSection: 'general' | 'appearance' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics',
) => activeView === 'settings' && settingsSection === 'general';

export const shouldCloseSettingsOnEscape = (key: string, childDialogOpen: boolean) =>
  key === 'Escape' && !childDialogOpen;

const appViews: readonly AppView[] = [
  'chord-explorer',
  'pinned',
  'songs',
  'songs-create',
  'settings',
];

function isAppView(value: unknown): value is AppView {
  return typeof value === 'string' && appViews.includes(value as AppView);
}

function isSongVisualMode(value: unknown): value is SongVisualMode {
  return value === 'chords' || value === 'notes' || value === 'falling-notes' || value === 'keyboards' || value === 'guide' || value === 'note-guide';
}

export function parseNavigationState(serialized: string | null): NavigationState | null {
  if (!serialized) return null;
  try {
    const stored = JSON.parse(serialized) as Record<string, unknown>;
    const activeView = stored.activeView === 'studio'
      ? 'chord-explorer'
      : isAppView(stored.activeView) ? stored.activeView : null;
    if (!activeView) return null;

    const requestedReturnView = stored.settingsReturnView;
    const settingsReturnView = isAppView(requestedReturnView) && requestedReturnView !== 'settings'
      ? requestedReturnView
      : 'chord-explorer';

    return {
      activeView,
      selectedSongId: typeof stored.selectedSongId === 'string' ? stored.selectedSongId : null,
      settingsReturnView,
      ...(isSongVisualMode(stored.selectedSongVisualMode) ? { selectedSongVisualMode: stored.selectedSongVisualMode } : {}),
    };
  } catch {
    return null;
  }
}

export function serializeNavigationState(state: NavigationState): string {
  return JSON.stringify(state);
}
