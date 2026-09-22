import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

const meta = {
  title: 'App/Navigation and Chat Layout',
  parameters: { layout: 'fullscreen', a11y: { test: 'error' } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const UserMessageBubble: Story = {
  play: async ({ canvasElement }) => {
    const bubble = canvasElement.querySelector('[data-testid="user-message"]');
    if (!bubble) throw new Error('Expected a user message bubble');
    await expect(bubble).toHaveTextContent('ah, push it then');
    await expect(bubble).toHaveClass('ml-auto');
  },
  render: () => <main className="min-h-72 bg-zinc-950 p-8 text-sm text-foreground"><div className="mx-auto flex max-w-2xl flex-col gap-4"><div className="mr-auto max-w-full rounded-xl bg-white/5 px-3 py-2">The branch is ready when you are.</div><div data-testid="user-message" className="ml-auto w-fit max-w-[85%] rounded-xl bg-teal-300/15 px-3 py-2 text-teal-50">ah, push it then</div></div></main>,
};

export const SettingsMenu: Story = {
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[aria-current="page"]')).toHaveTextContent('General');
    await expect(canvasElement).toHaveTextContent('Back to app');
  },
  render: () => <main className="flex min-h-96 bg-zinc-950 text-sm text-foreground"><aside className="w-64 border-r border-white/10 p-4"><nav className="space-y-1"><button type="button" aria-current="page" className="flex w-full items-center rounded-lg bg-white/10 px-3 py-2.5 text-left">General</button><button type="button" className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-muted-foreground">MIDI</button><button type="button" className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-muted-foreground">AI</button><button type="button" className="flex w-full items-center rounded-lg px-3 py-2.5 text-left text-muted-foreground">Keyboard</button></nav><div className="mt-8 border-t border-white/10 pt-3 text-muted-foreground">Back to app</div></aside><section className="flex-1 p-10"><h1 className="text-2xl font-semibold">General settings</h1><div className="mt-6 rounded-xl border border-white/10 p-6">Only the active category is shown here.</div></section></main>,
};
