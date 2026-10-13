import type { Meta, StoryObj } from '@storybook/react-vite';
import { Plus } from 'lucide-react';
import { expect, userEvent, within } from 'storybook/test';
import { Button } from './button';
import { applyAppearanceTheme } from '../../lib/appearance-theme';

const meta = {
  title: 'UI/Button',
  component: Button,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { children: 'Play chord' },
};

export const Disabled: Story = {
  args: { children: 'Unavailable', disabled: true },
};

export const Destructive: Story = {
  args: { children: 'Delete song', variant: 'destructive' },
};

export const ThemeAwareButtonHover: Story = {
  render: () => (
    <div className="flex gap-2">
      <Button variant="outline">Themed outline</Button>
      <Button variant="ghost" size="icon" aria-label="Themed icon"><Plus /></Button>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const buttons = [canvas.getByRole('button', { name: 'Themed outline' }), canvas.getByRole('button', { name: 'Themed icon' })];
    for (const theme of ['light', 'dark'] as const) {
      applyAppearanceTheme(document, theme);
      for (const button of buttons) {
        await userEvent.hover(button);
        await expect(button.className, `PIA-33-APPEARANCE-018: ${theme} hover uses the primary color token`).toContain('hover:bg-[color-mix(in_oklab,var(--primary)_10%,var(--background))]');
        await userEvent.unhover(button);
      }
    }
    applyAppearanceTheme(document, 'light');
  },
};
