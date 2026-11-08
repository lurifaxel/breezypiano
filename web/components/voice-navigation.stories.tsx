import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { ImagePlus, MessageCircle, Mic, Send, X } from 'lucide-react';
import { AiVisualCard } from './ai-visual-card';
import { VoiceInputButton } from './voice-input-button';
import { Textarea } from './ui/textarea';

const meta = {
  title: 'AI Coach/Voice Navigation',
  parameters: { layout: 'fullscreen', a11y: { test: 'error' } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const ListeningWithConfirmation: Story = {
  render: () => (
    <main className="flex min-h-[720px] items-center justify-center bg-[radial-gradient(circle_at_top,#292524_0%,#09090b_42%)] p-6 font-sans text-sm text-foreground">
      <aside className="flex h-[680px] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-teal-300/20 bg-zinc-950/98 shadow-2xl">
        <header className="flex items-center gap-2 border-b border-white/10 px-3 py-3">
          <button type="button" aria-label="Close AI coach" className="rounded p-2 hover:bg-white/5"><X className="size-4" /></button>
          <h1 className="flex-1 text-center font-semibold">AI coach</h1>
        </header>
        <section className="relative flex-1 space-y-3 overflow-y-auto p-4" aria-label="Chat messages">
          <article className="rounded-xl bg-white/5 p-3">I can update song settings and navigate the app for you.</article>
          <dialog open aria-label="Confirm song deletion" className="absolute left-1/2 top-1/2 m-0 w-[min(90%,360px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-300/30 bg-zinc-900 p-4 shadow-2xl">
            <p className="font-medium">Confirm deletion</p>
            <p className="mt-2 text-amber-50">Delete “Moonlight”? This cannot be undone.</p>
            <output className="my-3 block rounded-md bg-amber-300/10 px-3 py-2 text-xs text-amber-100" aria-live="polite">Please confirm the action in the dialog.</output>
            <div className="mt-4 flex gap-2">
              <button type="button" className="rounded-md bg-amber-300 px-3 py-2 text-zinc-950">Confirm</button>
              <button type="button" className="rounded-md border border-white/15 px-3 py-2">Cancel</button>
            </div>
          </dialog>
        </section>
        <output className="border-t border-amber-300/10 px-3 py-2 text-amber-100" aria-live="polite">Checking your request…</output>
        <footer className="flex items-end gap-2 border-t border-white/10 p-3">
          <textarea aria-label="Message AI coach" placeholder="Ask your coach…" className="min-h-16 flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-3" />
          <button type="button" aria-label="Stop transcription" className="rounded-lg p-3 text-amber-200"><Mic className="size-4" /></button>
          <button type="button" aria-label="Send message" disabled className="rounded-lg bg-amber-300 p-3 text-zinc-950 opacity-50"><Send className="size-4" /></button>
          <button type="button" aria-label="Cancel AI request" className="rounded-lg border border-white/15 p-3"><span aria-hidden="true">■</span></button>
        </footer>
      </aside>
    </main>
  ),
};

export const NavigatingToNamedExercise: Story = {
  render: () => (
    <main className="flex min-h-[720px] items-center justify-center bg-[radial-gradient(circle_at_top,#292524_0%,#09090b_42%)] p-6 font-sans text-sm text-foreground">
      <aside className="flex h-[680px] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-teal-300/20 bg-zinc-950/98 shadow-2xl">
        <header className="border-b border-white/10 px-4 py-3 text-center font-semibold">AI coach</header>
        <section className="flex-1 space-y-3 overflow-y-auto p-4" aria-label="Chat messages">
          <article className="rounded-xl bg-white/5 p-3">Try this warmup to practice steady finger movement.</article>
          <div className="rounded-xl ring-2 ring-amber-300/50 ring-offset-2 ring-offset-zinc-950">
            <AiVisualCard visual={{ type: 'sequence', name: 'Finger warmup', bpm: 90, notes: [60, 62, 64, 65, 67].map((pitch, index) => ({ pitch, start: index * 733.333, duration: 533.333 })), description: 'Play C, D, E, F, and G at an even pace.', benefit: 'Build steady finger movement.' }} />
          </div>
        </section>
        <output className="border-t border-amber-300/10 px-3 py-2 text-amber-200" aria-live="polite">Navigated to Finger warmup.</output>
        <footer className="border-t border-white/10 p-3 text-muted-foreground">Ask your coach…</footer>
      </aside>
    </main>
  ),
};

export const VoiceCommandInHistory: Story = {
  render: () => (
    <main className="flex min-h-[480px] items-end justify-center bg-[radial-gradient(circle_at_top,#292524_0%,#09090b_42%)] p-6 font-sans text-sm text-foreground">
      <aside className="flex h-[440px] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-teal-300/20 bg-zinc-950/98 shadow-2xl" aria-label="AI coach">
        <header className="border-b border-white/10 px-4 py-3 text-center font-semibold">AI coach</header>
        <section className="flex-1 space-y-3 overflow-y-auto p-4" aria-label="Chat messages">
          <article className="ml-auto w-fit max-w-[85%] rounded-xl border border-white/10 bg-zinc-800/30 px-3 py-2 text-zinc-400">Create Imagine by John Lennon.</article>
          <article className="mr-auto w-fit max-w-full rounded-xl px-3 py-2 text-foreground">Done: Create song “Imagine” by John Lennon.</article>
        </section>
        <footer className="border-t border-white/10 p-3 text-muted-foreground">Ask your coach…</footer>
      </aside>
    </main>
  ),
};

export const MinimizedWhileListening: Story = {
  render: () => (
    <main className="relative min-h-[480px] bg-[radial-gradient(circle_at_top,#292524_0%,#09090b_42%)] font-sans text-foreground">
      <output className="fixed bottom-24 right-10 rounded-lg border border-amber-300/20 bg-zinc-950 px-3 py-2 text-xs text-amber-100" aria-live="polite">Speech added to your draft. Send it when you’re ready.</output>
      <button type="button" aria-label="Open AI coach. Dictation is active. AI coach is working." title="Open AI coach. Dictation is active." className="fixed bottom-10 right-10 flex size-12 items-center justify-center gap-1 rounded-full border border-purple-300/30 bg-purple-950/90 text-white shadow-xl">
        <MessageCircle className="size-4" />
        <Mic className="size-3.5 text-amber-200" aria-hidden="true" />
        <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-3 animate-spin rounded-full border-2 border-amber-200 border-t-transparent" />
      </button>
    </main>
  ),
};

function ComposerControlFrame({ activity }: { activity: 'Thinking' | 'Acting' }) {
  const [active, setActive] = useState(false);
  return (
      <main className="flex min-h-[480px] items-end justify-center bg-[radial-gradient(circle_at_top,#292524_0%,#09090b_42%)] p-6 font-sans text-foreground">
        <aside className="w-full max-w-md overflow-hidden rounded-2xl border border-teal-300/20 bg-zinc-950/98 shadow-2xl">
          <header className="border-b border-white/10 px-4 py-3 text-center text-sm font-semibold">AI coach</header>
          <div className="h-56 px-4 py-5 text-sm text-zinc-300">Ask for help, dictate a request, or tell me where to navigate.</div>
          <form className="border-t border-white/10 p-3" onSubmit={(event) => event.preventDefault()}>
            <div className="rounded-xl border border-white/15 bg-black/20 px-2.5">
              <Textarea aria-label="Message AI coach" placeholder="Ask your coach…" className="max-h-40 min-h-16 min-w-0 resize-none border-0 bg-transparent px-0 py-2 text-sm shadow-none focus-visible:bg-transparent focus-visible:ring-0 dark:bg-transparent" />
              <div className="flex items-center gap-1 pb-1">
                <button type="button" aria-label="Attach images" className="grid size-9 place-items-center rounded-full text-zinc-400 hover:bg-white/5"><ImagePlus className="size-4" /></button>
                <span className="flex-1" />
                <output className="px-1 text-[11px] text-muted-foreground" aria-live="polite">{activity}</output>
                <VoiceInputButton state={active ? 'listening' : 'inactive'} level={active ? 0.45 : 0} onClick={() => setActive((value) => !value)} />
                <button type="submit" aria-label="Send message" className="grid size-9 place-items-center rounded-full bg-amber-300 text-zinc-950"><Send className="size-4" /></button>
              </div>
            </div>
          </form>
        </aside>
      </main>
    );
}

export const ComposerControlPlacement: Story = {
  render: () => <ComposerControlFrame activity="Thinking" />,
};

export const ComposerActing: Story = {
  render: () => <ComposerControlFrame activity="Acting" />,
};

export const VoiceActivityStates: Story = {
  render: () => (
    <main className="flex min-h-48 items-center justify-center gap-8 bg-zinc-950 p-8 text-center font-sans text-xs text-muted-foreground">
      {([
        ['inactive', 0, false, 'Off'],
        ['listening', 0.08, false, 'Listening'],
        ['speech-detected', 0.35, false, 'Speech detected'],
        ['recording', 0.6, false, 'Recording'],
        ['listening', 0.15, true, 'Transcribing'],
      ] as const).map(([state, level, transcribing, label]) => (
        <div key={label} className="flex flex-col items-center gap-3">
          <VoiceInputButton state={state} level={level} transcribing={transcribing} onClick={() => undefined} />
          <span>{label}</span>
        </div>
      ))}
    </main>
  ),
};
