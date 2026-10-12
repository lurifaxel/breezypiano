import { useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor, within } from 'storybook/test';
import { AppearanceSettingsPanel } from './appearance-settings-panel';
import { applyAppearanceTheme } from '../lib/appearance-theme';

function AppearanceSettingsStory({
  initialDarkMode = false,
}: {
  initialDarkMode?: boolean;
}) {
  const [darkMode, setDarkMode] = useState(initialDarkMode);

  useEffect(() => {
    applyAppearanceTheme(document, darkMode ? 'dark' : 'light');
    return () => applyAppearanceTheme(document, 'light');
  }, [darkMode]);

  return (
    <main data-app-shell className="min-h-64 bg-background p-8 text-foreground">
      <section className="mx-auto max-w-3xl">
        <h1 className="mb-2 text-xl font-medium">Appearance settings</h1>
        <AppearanceSettingsPanel
          darkMode={darkMode}
          onDarkModeChange={setDarkMode}
        />
      </section>
    </main>
  );
}

const meta = {
  title: 'Settings/Appearance',
  component: AppearanceSettingsStory,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof AppearanceSettingsStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const LightModeByDefault: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('light'),
    );
    await expect(canvasElement.querySelector('[data-slot="card"]')).toBeNull();
    await expect(
      within(canvasElement).getByRole('switch', { name: 'Dark mode' }),
    ).not.toBeChecked();
  },
};

export const DarkModeEnabled: Story = {
  args: { initialDarkMode: true },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark'),
    );
    await expect(
      within(canvasElement).getByRole('switch', { name: 'Dark mode' }),
    ).toBeChecked();
  },
};
