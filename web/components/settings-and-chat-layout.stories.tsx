import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  Activity,
  Keyboard,
  Library,
  Music2,
  Pin,
  Settings,
  Sparkles,
} from 'lucide-react';
import { SettingsSidebarButton, SettingsSidebarMenu } from './settings-sidebar-menu';
import { SidebarBrand } from './sidebar-brand';
import { DiagnosticsSettingsPanel } from './diagnostics-settings-panel';

const meta = {
  title: 'App/Navigation and Chat Layout',
  parameters: { layout: 'fullscreen', a11y: { test: 'error' } },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const sidebar = (
  <aside className="hidden w-64 shrink-0 flex-col border-r border-white/8 bg-zinc-950/95 p-4 text-sm text-foreground sm:flex">
    <div className="flex items-center gap-3 px-2 pb-7">
      <SidebarBrand collapsed={false} />
    </div>
    <nav className="space-y-1">
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-lg bg-white/10 px-3 py-2.5 text-left"
      >
        <Music2 className="size-4" />
        Chord explorer
      </button>
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"
      >
        <Pin className="size-4" />
        Pinned chords
      </button>
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"
      >
        <Library className="size-4" />
        Songs
      </button>
    </nav>
    <div className="mt-auto border-t border-white/8 pt-3">
      <SettingsSidebarButton onClick={() => {}} />
    </div>
  </aside>
);

export const UserMessageBubble: Story = {
  render: () => (
    <main className="flex min-h-[720px] bg-[radial-gradient(circle_at_top,#292524_0%,#09090b_42%)] font-sans text-sm text-foreground">
      {sidebar}
      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center border-b border-white/8 px-8">
          <div>
            <p className="font-medium">Chord explorer</p>
            <p className="text-xs text-muted-foreground">
              Practice, create, and play
            </p>
          </div>
        </header>
        <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-end gap-6 px-8 py-10">
          <article className="mr-auto max-w-2xl rounded-2xl border border-white/8 bg-white/[0.04] p-5 shadow-2xl shadow-black/20">
            <p className="mb-3 font-medium">A clean practice plan</p>
            <p className="leading-7 text-muted-foreground">
              Start with the C major shape, then try the progression slowly. The
              coach can help you hear and feel each change.
            </p>
            <div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="rounded-md bg-white/10 px-2 py-1">
                Worked for 28s
              </span>
              <span>Today 3:59 PM</span>
            </div>
          </article>
          <div
            data-testid="user-message"
            className="ml-auto w-fit max-w-[85%] rounded-2xl bg-sky-300/15 px-4 py-3 text-[15px] leading-6 text-sky-50 shadow-lg shadow-sky-950/20"
          >
            ah, push it then
          </div>
          <div className="flex items-center gap-3 border-t border-white/8 pt-5">
            <div className="flex-1 rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-muted-foreground">
              Ask your piano coach anything...
            </div>
            <button
              type="button"
              className="rounded-xl bg-amber-400 px-4 py-3 font-medium text-zinc-950"
            >
              Send
            </button>
          </div>
        </div>
      </section>
    </main>
  ),
};

export const SidebarBrandStates: Story = {
  render: () => (
    <main className="grid min-h-screen content-start gap-6 bg-background p-6 font-sans text-foreground sm:grid-cols-2">
      {[false, true].map((collapsed) => (
        <section key={String(collapsed)}>
          <h2 className="mb-3 text-sm font-medium">
            {collapsed ? 'Collapsed' : 'Expanded'} sidebar
          </h2>
          <aside
            className={`w-64 border-r border-white/8 bg-zinc-950/95 p-4 ${collapsed ? 'lg:w-20 lg:px-2' : ''}`}
          >
            <div className={`flex items-center gap-3 px-2 pb-7 ${collapsed ? 'justify-between gap-1 lg:px-0' : 'justify-between'}`}>
              <div className="flex items-center gap-3">
                <SidebarBrand collapsed={collapsed} />
              </div>
            </div>
          </aside>
        </section>
      ))}
    </main>
  ),
};

const settingItems = [
  ['general', 'Account', Settings],
  ['midi', 'MIDI', Music2],
  ['ai', 'AI', Sparkles],
  ['shortcuts', 'Keyboard', Keyboard],
  ['diagnostics', 'Diagnostics', Activity],
] as const;

export const SettingsMenu: Story = {
  render: () => <SettingsMenuStory />,
};

export const AiSettings: Story = {
  render: () => <SettingsMenuStory initialSection="ai" />,
};

export const SignedInWithSyncFailure: Story = {
  render: () => <SettingsMenuStory initialSection="general" accountSyncFailed />,
};

function SettingsMenuStory({ initialSection = 'diagnostics', accountSyncFailed = false }: {
  initialSection?: 'general' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics';
  accountSyncFailed?: boolean;
}) {
  const [section, setSection] = useState<'general' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics'>(initialSection);
  const title =
    section === 'general'
      ? 'Account sync'
      : section === 'diagnostics'
        ? 'Diagnostics'
        : `${settingItems.find(([id]) => id === section)?.[1] ?? 'Account'} settings`;
  return (
    <main className="flex min-h-[720px] bg-[radial-gradient(circle_at_top,#29200b_0%,#090806_46%)] font-sans text-sm text-foreground">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-white/8 bg-black/20 p-4 sm:flex">
        <div className="flex items-center gap-3 px-2 pb-7">
          <SidebarBrand collapsed={false} />
        </div>
        <SettingsSidebarMenu
          section={section}
          onSelect={setSection}
          onBack={() => setSection('general')}
        />
      </aside>
      <section className="min-w-0 flex-1 overflow-auto px-8 py-10 lg:px-16">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <div className={section === 'diagnostics' || section === 'general' ? 'mt-5' : 'mt-5 rounded-2xl border border-white/10 bg-card/80 p-5 shadow-xl'}>
            {section === 'general' ? (
              accountSyncFailed ? (
                <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="font-medium">Signed in</p>
                      <p className="mt-1 text-sm text-muted-foreground">Paid account sync is available for eligible accounts.</p>
                    </div>
                    <button type="button" className="rounded-lg border border-white/10 px-3 py-2">Sign out</button>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">Account sync failed. Your browser data remains available. Retry when connected. Reference: 1a2b3c4d.</p>
                  <button type="button" className="mt-2 rounded-lg border border-white/10 px-3 py-2">Retry sync</button>
                </div>
              ) : <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="font-medium">Account sync</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Use the app anonymously, or sign in to sync your non-secret
                  data.
                </p>
                <div className="mt-4 flex gap-2">
                  <button className="rounded-lg border border-white/10 px-3 py-2">
                    Google
                  </button>
                  <button className="rounded-lg border border-white/10 px-3 py-2">
                    Microsoft
                  </button>
                  <button className="rounded-lg border border-white/10 px-3 py-2">
                    Apple
                  </button>
                </div>
                <div className="mt-3 flex gap-2">
                  <div className="flex-1 rounded-lg border border-white/10 px-3 py-2 text-muted-foreground">
                    you@example.com
                  </div>
                  <button className="rounded-lg bg-white/10 px-3 py-2">
                    Continue with email
                  </button>
                </div>
              </div>
            ) : section === 'ai' ? (
              <div className="divide-y divide-white/8">
                <div className="pb-5">
                  <p className="font-medium">AI coach</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add an OpenAI API key to use coaching. It stays in this
                    browser and is sent only with your requests.
                  </p>
                  <label
                    htmlFor="storybook-openai-api-key"
                    className="mt-4 block text-xs uppercase tracking-wider text-muted-foreground"
                  >
                    OpenAI API key
                  </label>
                  <input
                    id="storybook-openai-api-key"
                    aria-label="OpenAI API key"
                    type="password"
                    placeholder="sk-…"
                    className="mt-2 h-10 w-full rounded-lg border border-white/10 bg-transparent px-3"
                  />
                </div>
                <div className="py-5">
                  <p className="font-medium">AI memory</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    The coach can remember helpful preferences, abilities, and
                    goals in this browser.
                  </p>
                  <p className="mt-3 text-xs text-muted-foreground">
                    No memories saved yet.
                  </p>
                </div>
                <div className="flex items-center justify-between pt-5">
                  <div>
                    <p className="font-medium">AI voice</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Speak coach responses using OpenAI when available.
                    </p>
                  </div>
                  <span className="h-5 w-9 rounded-full bg-white/10 p-0.5">
                    <span className="block size-4 rounded-full bg-white" />
                  </span>
                </div>
                <div className="flex items-center justify-between py-5">
                  <div>
                    <p className="font-medium">OpenAI transcription</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Send microphone dictation to OpenAI. Turn this off to use browser speech recognition.
                    </p>
                  </div>
                  <span className="h-5 w-9 rounded-full bg-amber-300 p-0.5" aria-label="OpenAI transcription enabled by default">
                    <span className="ml-4 block size-4 rounded-full bg-white" />
                  </span>
                </div>
                <div className="flex items-center justify-between py-5">
                  <div>
                    <p className="font-medium">Auto-send dictated messages</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Send dictated text after a short pause. Manual edits cancel the timer.
                    </p>
                  </div>
                  <span className="h-5 w-9 rounded-full bg-white/10 p-0.5" aria-label="Auto-send dictated messages disabled by default">
                    <span className="block size-4 rounded-full bg-white" />
                  </span>
                </div>
              </div>
            ) : section === 'midi' ? (
              <div className="divide-y divide-white/8">
                <div className="pb-5">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium">MIDI piano</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Choose connected piano inputs and outputs.
                      </p>
                    </div>
                    <button className="rounded-lg border border-white/10 px-3 py-2">
                      Refresh
                    </button>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4">
                    <label className="text-xs uppercase tracking-wider text-muted-foreground">
                      Selected input
                      <select className="mt-2 block h-10 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm normal-case">
                        <option>Automatic — first available piano</option>
                      </select>
                    </label>
                    <label className="text-xs uppercase tracking-wider text-muted-foreground">
                      Selected output
                      <select className="mt-2 block h-10 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 text-sm normal-case">
                        <option>Automatic — first available piano</option>
                      </select>
                    </label>
                  </div>
                </div>
                <div className="flex items-center justify-between py-4">
                  <span>Prefer connected MIDI piano for playback</span>
                  <span className="h-5 w-9 rounded-full bg-white/10 p-0.5">
                    <span className="block size-4 rounded-full bg-white" />
                  </span>
                </div>
                <div className="flex items-center justify-between pt-4">
                  <span>Show note names</span>
                  <span className="h-5 w-9 rounded-full bg-amber-400 p-0.5">
                    <span className="ml-4 block size-4 rounded-full bg-white" />
                  </span>
                </div>
              </div>
            ) : section === 'diagnostics' ? (
              <DiagnosticsSettingsPanel verbose onVerboseChange={() => {}} />
            ) : (
              <div className="divide-y divide-white/8">
                {[
                  ['Space', 'Play the current chord'],
                  ['I', 'Cycle chord inversion'],
                  ['K', 'Toggle note names'],
                  ['Escape', 'Clear the chord or leave an input'],
                ].map(([key, label]) => (
                  <div
                    key={key}
                    className="flex items-center justify-between py-4 text-sm"
                  >
                    <span className="text-muted-foreground">{label}</span>
                    <kbd className="rounded border border-white/10 bg-white/5 px-2 py-1 font-mono text-xs">
                      {key}
                    </kbd>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
