import { useState, type CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { ArrowLeft, Keyboard, Library, Music2, Pin, Settings, Sparkles } from 'lucide-react';

const meta = {
  title: 'App/Navigation and Chat Layout',
  parameters: { layout: 'fullscreen', a11y: { test: 'error' } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const sidebar = (
  <aside className="hidden w-64 shrink-0 flex-col border-r border-white/8 bg-zinc-950/95 p-4 text-sm text-foreground sm:flex">
    <div className="flex items-center gap-3 px-2 pb-7"><span className="grid size-9 place-items-center rounded-xl bg-amber-400 text-zinc-950"><Music2 className="size-5" /></span><span className="font-heading text-lg font-semibold tracking-tight">Breezy Piano</span></div>
    <nav className="space-y-1">
      <button type="button" className="flex w-full items-center gap-3 rounded-lg bg-white/10 px-3 py-2.5 text-left"><Music2 className="size-4" />Chord explorer</button>
      <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Pin className="size-4" />Pinned chords</button>
      <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Library className="size-4" />Songs</button>
    </nav>
    <button type="button" className="mt-auto flex w-full items-center gap-3 border-t border-white/8 px-3 pt-4 text-left text-muted-foreground"><Settings className="size-4" />Settings</button>
  </aside>
);

export const UserMessageBubble: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bubble = canvas.getByTestId('user-message');
    await expect(bubble).toHaveTextContent('ah, push it then');
    await expect(bubble).toHaveClass('ml-auto');
  },
  render: () => <main style={{ '--font-geist-sans': 'Inter, Arial, sans-serif', '--font-geist-mono': 'ui-monospace, SFMono-Regular, Menlo, monospace' } as CSSProperties} className="flex min-h-[720px] bg-[radial-gradient(circle_at_top,#292524_0%,#09090b_42%)] font-sans text-sm text-foreground">
    {sidebar}
    <section className="flex min-w-0 flex-1 flex-col">
      <header className="flex h-16 items-center border-b border-white/8 px-8"><div><p className="font-medium">Chord explorer</p><p className="text-xs text-muted-foreground">Practice, create, and play</p></div></header>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-end gap-6 px-8 py-10">
        <article className="mr-auto max-w-2xl rounded-2xl border border-white/8 bg-white/[0.04] p-5 shadow-2xl shadow-black/20"><p className="mb-3 font-medium">A clean practice plan</p><p className="leading-7 text-muted-foreground">Start with the C major shape, then try the progression slowly. The coach can help you hear and feel each change.</p><div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground"><span className="rounded-md bg-white/10 px-2 py-1">Worked for 28s</span><span>Today 3:59 PM</span></div></article>
        <div data-testid="user-message" className="ml-auto w-fit max-w-[85%] rounded-2xl bg-sky-300/15 px-4 py-3 text-[15px] leading-6 text-sky-50 shadow-lg shadow-sky-950/20">ah, push it then</div>
        <div className="flex items-center gap-3 border-t border-white/8 pt-5"><div className="flex-1 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-muted-foreground">Ask your piano coach anything...</div><button type="button" className="rounded-xl bg-amber-400 px-4 py-3 font-medium text-zinc-950">Send</button></div>
      </div>
    </section>
  </main>,
};

const settingItems = [
  ['general', 'Account', Settings],
  ['midi', 'MIDI', Music2],
  ['ai', 'AI', Sparkles],
  ['shortcuts', 'Keyboard', Keyboard],
] as const;

const settingDescriptions = {
  general: 'Account, appearance, and app preferences',
  midi: 'MIDI devices and playback',
  ai: 'AI coaching, memory, and voice',
  shortcuts: 'Keyboard shortcuts and controls',
};

export const SettingsMenu: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Account' })).toHaveAttribute('aria-current', 'page');
    await expect(canvas.getByText('Back to app')).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'MIDI' }));
    await expect(canvas.getByRole('heading', { name: 'MIDI settings' })).toBeVisible();
    await userEvent.click(canvas.getByRole('button', { name: 'AI' }));
    await expect(canvas.getByRole('heading', { name: 'AI settings' })).toBeVisible();
  },
  render: () => <SettingsMenuStory />,
};

function SettingsMenuStory() {
    const [section, setSection] = useState('general');
    const title = settingItems.find(([id]) => id === section)?.[1] ?? 'Account';
    const description = settingDescriptions[section as keyof typeof settingDescriptions] ?? settingDescriptions.general;
    return <main style={{ '--font-geist-sans': 'Inter, Arial, sans-serif', '--font-geist-mono': 'ui-monospace, SFMono-Regular, Menlo, monospace' } as CSSProperties} className="flex min-h-[720px] bg-[radial-gradient(circle_at_top,#29200b_0%,#090806_46%)] font-sans text-sm text-foreground">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/8 bg-black/20 p-4 sm:flex">
        <div className="flex items-center gap-3 px-2 pb-7"><span className="grid size-9 place-items-center rounded-xl bg-amber-400 text-zinc-950"><Music2 className="size-5" /></span><span className="font-heading text-lg font-semibold">Breezy Piano</span></div>
        <nav className="space-y-1">
          {settingItems.map(([id, label, Icon]) => <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)} className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${section === id ? 'bg-white/10 text-foreground' : 'text-muted-foreground hover:bg-white/5'}`}><Icon className="size-4" />{label}</button>)}
        </nav>
        <button type="button" className="mt-auto flex items-center gap-3 border-t border-white/8 px-3 pt-4 text-left text-muted-foreground"><ArrowLeft className="size-4" />Back to app</button>
      </aside>
      <section className="min-w-0 flex-1 overflow-auto px-8 py-10 lg:px-16">
        <div className="mx-auto max-w-3xl"><p className="text-xs uppercase tracking-[0.18em] text-amber-200/60">Settings</p><h1 className="mt-2 text-3xl font-semibold">{title} settings</h1><p className="mt-2 text-muted-foreground">{description}</p>
          <div className="mt-8 rounded-2xl border border-white/10 bg-black/20 p-5 shadow-2xl shadow-black/20"><h2 className="text-lg font-medium">{title} preferences</h2><p className="mt-1 text-muted-foreground">Only the active settings category appears in the main pane.</p><div className="mt-6 divide-y divide-white/8 rounded-xl border border-white/8">{(section === 'general' ? ['Account sync', 'Appearance'] : section === 'midi' ? ['MIDI piano', 'Show note names', 'Playback output'] : section === 'ai' ? ['AI coach', 'AI memory', 'AI voice'] : ['Play current chord', 'Cycle chord inversion', 'Leave an input']).map((item, index) => <div key={item} className="flex items-center justify-between gap-4 px-4 py-4"><div><p className="font-medium">{item}</p><p className="mt-1 text-xs text-muted-foreground">Configure this preference for your practice workflow.</p></div><span className={`h-5 w-9 rounded-full p-0.5 ${index === 0 ? 'bg-amber-400' : 'bg-white/10'}`}><span className={`block size-4 rounded-full bg-white ${index === 0 ? 'ml-4' : ''}`} /></span></div>)}</div></div>
        </div>
      </section>
    </main>;
}
