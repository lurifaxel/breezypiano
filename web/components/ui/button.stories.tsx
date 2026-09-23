import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';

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
