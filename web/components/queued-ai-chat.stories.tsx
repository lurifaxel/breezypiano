import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';
import { ChevronsUpDown, ImagePlus, Library, Music2, Pin, Plus, Send, Settings, Square, X } from 'lucide-react';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { SidebarBrand } from './sidebar-brand';
import { VoiceInputButton } from './voice-input-button';

const meta = {
  title: 'AI Coach/Queued Messages',
  parameters: { layout: 'fullscreen', a11y: { test: 'error' } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const initialQueuedTurns = [
  { id: 'queued-1', text: 'Open chord explorer and explain the C major shape.' },
  { id: 'queued-2', text: 'Then show me a simple progression to practice.' },
];

function QueuedTurn({ text, index, onDelete, showDeleteControl = false }: { text: string; index: number; onDelete: () => void; showDeleteControl?: boolean }) {
  return (
    <div data-testid="queued-message" className="group relative ml-auto w-fit max-w-[85%] rounded-xl border border-white/10 bg-zinc-800/30 px-3 py-2 pr-9 text-zinc-100">
      <p className="whitespace-pre-wrap break-words">{text}</p>
      <span className="mt-1 block text-[11px] text-zinc-500">Queued</span>
      <Button type="button" variant="ghost" size="icon-sm" className={`absolute right-1 top-1 ${showDeleteControl ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100'}`} onClick={onDelete} aria-label={`Delete queued message ${index + 1}`} title="Delete queued message"><X className="size-3.5" /></Button>
    </div>
  );
}

function QueuedChatFrame({ confirmation = false, showDeleteControl = false, spokenCancellation = false, draftWhileWorking = false, dictating = false, dictationText }: { confirmation?: boolean; showDeleteControl?: boolean; spokenCancellation?: boolean; draftWhileWorking?: boolean; dictating?: boolean; dictationText?: string }) {
  const [queuedTurns, setQueuedTurns] = useState(spokenCancellation ? initialQueuedTurns.slice(0, 1) : initialQueuedTurns);
  const [draft, setDraft] = useState(draftWhileWorking ? 'Add a slower practice tempo.' : '');

  return (
    <main className="flex h-screen min-h-[720px] min-w-0 overflow-hidden bg-background font-sans text-foreground">
      <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-background p-4 text-sm max-sm:hidden">
        <div className="flex items-center gap-3 px-2 pb-7"><SidebarBrand collapsed={false} /></div>
        <nav aria-label="Main navigation" className="space-y-1">
          <button type="button" aria-current="page" className="flex w-full items-center gap-3 rounded-lg bg-muted px-3 py-2.5 text-left"><Music2 className="size-4" />Chord explorer</button>
          <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Pin className="size-4" />Pinned chords</button>
          <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Library className="size-4" />Songs</button>
        </nav>
        <button type="button" className="mt-auto flex items-center gap-3 border-t border-border px-2 pt-4 text-left text-muted-foreground"><Settings className="size-4" />Settings</button>
      </aside>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-zinc-950 text-zinc-100">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-white/10 px-3">
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Close AI coach"><X /></Button>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
            <h1 className="truncate rounded-md px-2 py-1 text-sm font-semibold">Practice planning</h1>
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Open chat list"><ChevronsUpDown /></Button>
          </div>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="New chat"><Plus /></Button>
        </header>

        <section aria-label="Chat messages" className="relative flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-6 text-sm">
          <article className="mr-auto max-w-[85%] rounded-xl px-3 py-2 text-zinc-100">
            <p>Your last practice showed a steady pulse. Let’s build on that with a short C major progression.</p>
          </article>
          <div data-testid="active-voice-message" className="group relative ml-auto w-fit max-w-[85%] rounded-xl border border-white/10 bg-zinc-800/30 px-3 py-2 text-zinc-100">
            <p className="whitespace-pre-wrap break-words pr-4">I’m ready. Help me make the next practice session more challenging.</p>
          </div>
          {!confirmation ? <div className="mr-auto">
            <span aria-label="AI response loading" className="ai-thinking-indicator" aria-live="polite"><span>•</span><span>•</span><span>•</span></span>
          </div> : null}
          {queuedTurns.map((turn, index) => <QueuedTurn key={turn.id} text={turn.text} index={index} showDeleteControl={showDeleteControl} onDelete={() => setQueuedTurns((current) => current.filter(({ id }) => id !== turn.id))} />)}
          {dictating || dictationText ? <div data-testid="dictating-message" className="ml-auto w-fit max-w-[85%] rounded-xl border border-white/10 bg-zinc-800/30 px-3 py-2 text-zinc-100">{dictating ? <output aria-label="Dictation in progress" className="ai-thinking-indicator"><span>•</span><span>•</span><span>•</span></output> : dictationText}</div> : null}
          {confirmation ? <dialog open aria-label="Confirm AI action" className="absolute left-1/2 top-1/2 m-0 w-[min(90%,360px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-300/30 bg-zinc-900 p-4 text-sm text-zinc-100 shadow-2xl">
            <p className="font-medium">Confirm action</p>
            <p className="mt-2 text-amber-50">Pin C major to your practice list?</p>
            <div className="mt-4 flex gap-2"><Button type="button">Confirm</Button><Button type="button" variant="outline">Cancel</Button></div>
          </dialog> : null}
        </section>

        <form className="shrink-0 p-3" onSubmit={(event) => { event.preventDefault(); if (!draft.trim()) return; setQueuedTurns((current) => [...current, { id: `queued-${current.length + 1}`, text: draft.trim() }]); setDraft(''); }}>
          <div className="app-input-surface rounded-xl border border-white/15 px-2.5">
            <Textarea aria-label="Message AI coach" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask your coach…" className="max-h-40 min-h-16 min-w-0 resize-none border-0 !bg-transparent px-0 py-2 text-sm shadow-none focus-visible:border-transparent focus-visible:!bg-transparent focus-visible:ring-0 focus-visible:outline-none dark:!bg-transparent" />
            <div className="flex items-center gap-1 pb-1">
              <Button type="button" variant="ghost" size="icon" className="size-9 rounded-full" aria-label="Attach images"><ImagePlus /></Button>
              <span className="flex-1" />
              {spokenCancellation ? <output className="sr-only" aria-live="polite">Cancelled queued message.</output> : null}
              <VoiceInputButton state="listening" level={0.25} onClick={() => {}} />
              {draft.trim()
                ? <Button type="submit" size="icon" className="size-9 rounded-full" aria-label="Send message"><Send /></Button>
                : <Button type="button" variant="ghost" size="icon" className="size-9 rounded-full" aria-label="Stop AI request"><Square /></Button>}
            </div>
          </div>
        </form>
      </section>
    </main>
  );
}

export const ActiveTurnWithQueuedMessages: Story = {
  render: () => <QueuedChatFrame />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const navigation = canvas.queryByRole('navigation', { name: 'Main navigation' });
    if (window.innerWidth >= 640) await expect(navigation).toBeInTheDocument();
    else await expect(navigation).toBeNull();
    await expect(canvas.getByRole('heading', { name: 'Practice planning' })).toBeInTheDocument();
    await expect(canvas.getByText('I’m ready. Help me make the next practice session more challenging.')).toBeInTheDocument();
    await expect(canvas.queryByText('Working on this request…')).toBeNull();
    const indicator = canvas.getByLabelText('AI response loading');
    await expect(indicator).toBeInTheDocument();
    await expect(indicator.parentElement).not.toHaveClass('rounded-xl', 'bg-white/5', 'px-3', 'py-2');
    await expect(canvas.getAllByTestId('queued-message')).toHaveLength(2);
    await expect(canvas.getByRole('button', { name: 'Stop AI request' })).toBeInTheDocument();
    await expect(canvas.queryByText('Thinking')).toBeNull();
  },
};

export const DraftWhileTurnIsActive: Story = {
  render: () => <QueuedChatFrame draftWhileWorking />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Send message' })).toBeEnabled();
    await expect(canvas.queryByRole('button', { name: 'Stop AI request' })).toBeNull();
  },
};

export const SendWhileTurnIsActive: Story = {
  render: () => <QueuedChatFrame draftWhileWorking />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Send message' }));
    await expect(canvas.getByText('Add a slower practice tempo.')).toBeInTheDocument();
    await expect(canvas.getAllByText('Queued')).toHaveLength(3);
    await expect(canvas.getByRole('button', { name: 'Stop AI request' })).toBeInTheDocument();
  },
};

export const WaitingForActionConfirmation: Story = {
  render: () => <QueuedChatFrame confirmation />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('dialog', { name: 'Confirm AI action' })).toBeInTheDocument();
    await expect(canvas.queryByLabelText('AI response loading')).toBeNull();
    await expect(canvas.getAllByText('Queued')).toHaveLength(2);
  },
};

export const DeleteQueuedTurn: Story = {
  render: () => <QueuedChatFrame showDeleteControl />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const removeButton = canvas.getByRole('button', { name: 'Delete queued message 2' });
    await expect(removeButton).toBeVisible();
    await userEvent.click(removeButton);
    await expect(canvas.getAllByTestId('queued-message')).toHaveLength(1);
    await expect(canvas.getByText('Open chord explorer and explain the C major shape.')).toBeInTheDocument();
  },
};

export const AfterSpokenCancellation: Story = {
  render: () => <QueuedChatFrame spokenCancellation />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const status = canvas.getByRole('status');
    await expect(status).toHaveTextContent('Cancelled queued message.');
    await expect(status).toHaveClass('sr-only');
    await expect(canvas.getAllByTestId('queued-message')).toHaveLength(1);
    await expect(canvas.getByText('Open chord explorer and explain the C major shape.')).toBeInTheDocument();
  },
};

export const DictationInProgress: Story = {
  render: () => <QueuedChatFrame dictating />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('status', { name: 'Dictation in progress' })).toBeInTheDocument();
    await expect(canvas.getByTestId('dictating-message').textContent).toBe('•••');
  },
};

export const DictationCompleted: Story = {
  render: () => <QueuedChatFrame dictationText="Practice the D minor chord." />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('dictating-message')).toHaveTextContent('Practice the D minor chord.');
    await expect(canvas.queryByRole('status', { name: 'Dictation in progress' })).toBeNull();
  },
};
