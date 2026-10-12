export type AppearanceTheme = 'light' | 'dark';

export const APPEARANCE_THEME_KEY = 'breezypiano-theme';

export function readAppearanceTheme(
  storage: Pick<Storage, 'getItem'>,
): AppearanceTheme {
  return storage.getItem(APPEARANCE_THEME_KEY) === 'dark' ? 'dark' : 'light';
}

export function saveAppearanceTheme(
  storage: Pick<Storage, 'setItem'>,
  theme: AppearanceTheme,
) {
  storage.setItem(APPEARANCE_THEME_KEY, theme);
}

export function applyAppearanceTheme(
  document: Pick<Document, 'documentElement'>,
  theme: AppearanceTheme,
) {
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle('dark', theme === 'dark');
}
