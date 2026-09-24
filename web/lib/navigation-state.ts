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
};

export const shouldShowNewSongShortcut = (activeView: AppView) =>
  activeView !== 'settings' && activeView !== 'songs-create';

export const shouldShowAccountSettingsPanel = (
  activeView: AppView,
  settingsSection: 'general' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics',
) => activeView === 'settings' && settingsSection === 'general';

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
    };
  } catch {
    return null;
  }
}

export function serializeNavigationState(state: NavigationState): string {
  return JSON.stringify(state);
}
