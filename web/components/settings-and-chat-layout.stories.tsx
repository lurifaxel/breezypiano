import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fireEvent, waitFor, within } from 'storybook/test';
import {
  Activity,
  Keyboard,
  Library,
  Music2,
  Pin,
  Settings,
  Sparkles,
} from 'lucide-react';
import { SettingsDialogFrame, SettingsSidebarButton } from './settings-sidebar-menu';
import { SidebarBrand } from './sidebar-brand';
import { DiagnosticsSettingsPanel } from './diagnostics-settings-panel';
import { AccountAuthDialog } from './account-auth-dialog';
import { SidebarAccountMenu } from './sidebar-account-menu';
import { applyAppearanceTheme } from '../lib/appearance-theme';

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
            className="ml-auto w-fit max-w-[85%] rounded-2xl bg-sky-300/15 px-4 py-3 text-[15px] leading-6 text-foreground shadow-lg shadow-sky-950/20"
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
  play: async () => {
    const page = within(document.body);
    await expect(await page.findByRole('dialog')).toBeInTheDocument();
    await expect(page.getByRole('navigation', { name: 'Settings categories' })).toBeInTheDocument();
  },
};

export const SettingsModal: Story = {
  render: () => <SettingsModalStory />,
  beforeEach: () => { applyAppearanceTheme(document, 'light'); return () => applyAppearanceTheme(document, 'light'); },
  play: async () => {
    const page = within(document.body);
    await expect(page.getByText('Chord explorer workspace'), 'SETTINGS-056: the current app view remains behind Settings').toBeInTheDocument();
    await expect(await page.findByRole('dialog', { name: 'Settings' }), 'SETTINGS-056: Settings opens as a dialog').toBeInTheDocument();
    await expect(page.getByRole('navigation', { name: 'Settings categories' })).toBeInTheDocument();
    await waitFor(() => expect(document.activeElement, 'SETTINGS-60: opening Settings focuses its heading without focusing Account').toBe(page.getByTestId('settings-modal-header')));
    await expect(page.getByRole('button', { name: 'AI' })).toBeInTheDocument();
    await fireEvent.click(page.getByRole('button', { name: 'MIDI' }));
    await expect(page.getByRole('button', { name: 'MIDI' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('dialog')).toBeInTheDocument();
    await fireEvent.click(page.getByRole('button', { name: 'Account' }));
  },
};


export const SettingsModalDarkTheme: Story = {
  render: () => <SettingsModalStory />,
  beforeEach: () => { applyAppearanceTheme(document, 'dark'); return () => applyAppearanceTheme(document, 'light'); },
  play: async () => {
    const page = within(document.body);
    await expect(await page.findByRole('dialog', { name: 'Settings' }), 'SETTINGS-056: dark Settings modal renders').toBeInTheDocument();
    await expect(document.documentElement.dataset.theme, 'SETTINGS-056: dark theme is applied').toBe('dark');
  },
};

export const SettingsModalNarrow: Story = {
  render: () => <SettingsModalStory />,
  play: async () => {
    const page = within(document.body);
    const dialog = await page.findByRole('dialog', { name: 'Settings' });
    const categories = page.getByRole('navigation', { name: 'Settings categories' });
    await expect(dialog.className, 'SETTINGS-59: narrow Settings stacks its menu and content').toContain('flex-col');
    await expect(categories.className, 'SETTINGS-59: category tabs can scroll horizontally').toContain('overflow-x-auto');
    await expect(page.getByRole('button', { name: 'Account' })).toBeInTheDocument();
    await expect(page.getByRole('button', { name: 'Keyboard' })).toBeInTheDocument();
  },
};

export const AiSettings: Story = {
  render: () => <SettingsMenuStory initialSection="ai" />,
  play: async () => {
    const page = within(document.body);
    await expect(await page.findByRole('dialog')).toBeInTheDocument();
    await expect(page.getByRole('heading', { name: 'AI settings' })).toBeInTheDocument();
  },
};

export const SignedInWithSyncFailure: Story = {
  render: () => <SettingsMenuStory initialSection="general" accountSyncFailed />,
  play: async () => {
    const page = within(document.body);
    await expect(await page.findByRole('dialog')).toBeInTheDocument();
    await expect(page.getByText(/Account sync failed/)).toBeInTheDocument();
  },
};

export const FirstSignInCarryover: Story = {
  render: () => <SettingsMenuStory initialSection="general" accountCarryoverRequired />,
  play: async () => {
    const page = within(document.body);
    await expect(await page.findByRole('dialog')).toBeInTheDocument();
    await expect(page.getByText('Move your browser data to your account?')).toBeInTheDocument();
    await expect(page.getByRole('button', { name: 'Carry over data' })).toBeInTheDocument();
    await expect(page.getByRole('button', { name: 'Keep browser data separate' })).toBeInTheDocument();
    await expect(page.queryByRole('button', { name: /account wins|browser wins/i })).toBeNull();
  },
};

export const AccountMenuStates: Story = {
  beforeEach: () => { applyAppearanceTheme(document, 'dark'); return () => applyAppearanceTheme(document, 'light'); },
  render: () => (
    <main className="grid min-h-screen gap-8 bg-background p-6 font-sans text-sm text-foreground md:grid-cols-2">
      {[
        { signedIn: false, email: '', name: '', plan: 'Gratis' },
        { signedIn: true, email: 'axel.norell@gmail.com', name: 'Axel Norell', plan: 'Checking plan' },
        { signedIn: true, email: 'axel.norell@gmail.com', name: 'Axel Norell', plan: 'Plan unavailable' },
        { signedIn: true, email: 'axel.norell@gmail.com', name: 'Axel Norell', plan: 'Pianista' },
      ].map((account) => (
        <aside key={account.plan} className="flex min-h-[680px] w-full flex-col rounded-2xl border border-white/10 bg-zinc-950/95 p-4">
          <div className="flex items-center px-2 pb-7"><SidebarBrand collapsed={false} /></div>
          <nav className="min-h-0 flex-1 space-y-1">
            <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Music2 className="size-4" />Chord explorer</button>
            <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Library className="size-4" />Songs</button>
          </nav>
          <SidebarAccountMenu {...account} collapsed={false} onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} />
        </aside>
      ))}
    </main>
  ),
  play: async () => {
    const page = within(document.body);
    await expect(page.getByRole('button', { name: 'Account: Anonymous, Gratis' }), 'ACCOUNT-062: anonymous account control is visible').toBeVisible();
    await expect(page.getByRole('button', { name: 'Account: Axel, Checking plan' }), 'ACCOUNT-090: unresolved entitlement is clear in the account control').toBeVisible();
    await expect(page.getByRole('button', { name: 'Account: Axel, Plan unavailable' }), 'ACCOUNT-090: failed entitlement is clear in the account control').toBeVisible();
    await expect(page.getByRole('button', { name: 'Account: Axel, Pianista' }), 'ACCOUNT-061: first name and plan are visible').toBeVisible();
    await expect(page.getByTestId('account-backup-warning-icon'), 'ACCOUNT-064: anonymous row shows the backup warning icon').toBeVisible();
  },
};

export const SignedInAccountMenuOpen: Story = {
  render: () => <main className="min-h-screen bg-background p-6 font-sans text-foreground"><aside className="flex h-[680px] w-64 flex-col rounded-2xl border border-white/10 bg-zinc-950/95 p-4"><SidebarBrand collapsed={false} /><nav className="min-h-0 flex-1" /><SidebarAccountMenu signedIn email="axel.norell@gmail.com" name="Axel Norell" plan="Pianista" collapsed={false} defaultOpen onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} /></aside></main>,
  play: async () => {
    const page = within(document.body);
    await expect(await page.findByText('axel.norell@gmail.com'), 'ACCOUNT-061: signed-in menu shows the email at the top').toBeInTheDocument();
    const settings = await page.findByRole('menuitem', { name: 'Settings' });
    await expect(settings).toBeInTheDocument();
    await fireEvent.pointerMove(settings);
    const settingsIcon = settings.querySelector('svg');
    await expect(settingsIcon, 'ACCOUNT-065: highlighted menu icon matches its label color').toHaveStyle({ color: getComputedStyle(settings).color });
    await expect(page.getByRole('separator')).toBeInTheDocument();
    await expect(await page.findByRole('menuitem', { name: 'Log out' })).toBeInTheDocument();
    await expect(page.queryByTestId('account-backup-warning-icon'), 'ACCOUNT-064: signed-in row has no backup warning icon').not.toBeInTheDocument();
  },
};

export const AnonymousAccountMenuOpen: Story = {
  beforeEach: () => { applyAppearanceTheme(document, 'light'); return () => applyAppearanceTheme(document, 'light'); },
  render: () => <main data-app-shell className="min-h-screen bg-background p-6 font-sans text-foreground"><aside className="flex h-[680px] w-64 flex-col rounded-2xl border border-white/10 bg-zinc-950/95 p-4"><SidebarBrand collapsed={false} /><nav className="min-h-0 flex-1" /><SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} defaultOpen onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} /></aside></main>,
  play: async () => {
    const page = within(document.body);
    const menu = await page.findByRole('menu');
    await expect(getComputedStyle(menu).backgroundColor, 'ACCOUNT-065: light theme account popup uses the palette surface').toBe(getComputedStyle(document.documentElement).getPropertyValue('--card').trim());
    await expect(page.queryByText(/@/), 'ACCOUNT-062: anonymous menu does not show an email').not.toBeInTheDocument();
    await expect(await page.findByRole('menuitem', { name: 'Settings' })).toBeInTheDocument();
    await expect(page.getByRole('separator')).toBeInTheDocument();
    await expect(await page.findByRole('menuitem', { name: 'Log in' })).toBeInTheDocument();
    const accountTrigger = page.getByRole('button', { name: 'Account: Anonymous, Gratis' });
    accountTrigger.focus();
    await expect(await page.findByRole('tooltip'), 'ACCOUNT-071: anonymous row warning is available on keyboard focus').toHaveTextContent(/not backed up/i);
    await expect(accountTrigger).toHaveAttribute('aria-describedby', 'account-backup-warning-tooltip');
    await expect(page.getByTestId('account-backup-warning-icon')).toBeInTheDocument();
  },
};

export const SignInDialogOpen: Story = {
  render: () => <main className="min-h-screen bg-background font-sans text-foreground"><AccountAuthDialog open onOpenChange={() => {}} /></main>,
  play: async () => {
    const page = within(document.body);
    const dialog = await page.findByRole('dialog', { name: /sign in or create an account/i });
    await expect(dialog, 'ACCOUNT-060: shared sign-in dialog is open').toHaveAttribute('data-open', '');
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    await expect(page.getByRole('button', { name: 'Continue with email' })).toBeInTheDocument();
    await expect(page.queryByRole('button', { name: 'Continue without an account' })).not.toBeInTheDocument();
    await expect(page.queryByText(/not backed up/i)).not.toBeInTheDocument();
    await fireEvent.click(page.getByRole('button', { name: 'Continue with email' }));
    await expect(page.getByRole('textbox', { name: 'Email address' })).toBeInTheDocument();
    await expect(page.getByRole('button', { name: 'Send code' })).toBeInTheDocument();
  },
};

export const SignInChoices: Story = {
  render: () => <main className="min-h-screen bg-background font-sans text-foreground"><AccountAuthDialog open onOpenChange={() => {}} /></main>,
  play: async () => {
    const page = within(document.body);
    const buttons = [
      await page.findByRole('button', { name: 'Continue with Google' }),
      page.getByRole('button', { name: 'Continue with email' }),
    ];
    for (const button of buttons) await expect(button, 'ACCOUNT-060: sign-in choices use matching buttons').toBeInTheDocument();
    await expect(new Set(buttons.map((button) => button.className)).size, 'ACCOUNT-060: sign-in choices use matching styles').toBe(1);
  },
};

export const SignedOutLoginOpensDialog: Story = {
  render: () => <SignedOutLoginStory />,
  play: async () => {
    (await within(document.body).findByRole('menuitem', { name: 'Log in' })).click();
    const dialog = await within(document.body).findByRole('dialog', { name: /sign in or create an account/i });
    await expect(dialog, 'ACCOUNT-062: Log in opens the shared account dialog').toHaveAttribute('data-open', '');
  },
};

function SignedOutLoginStory() {
  const [open, setOpen] = useState(false);
  return (
    <main className="min-h-screen bg-background p-6 font-sans text-foreground">
      <aside className="flex h-[680px] w-64 flex-col border border-white/10 bg-zinc-950 p-4">
        <SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} defaultOpen onAccountClick={() => {}} onLogin={() => setOpen(true)} onLogout={() => {}} />
      </aside>
      <AccountAuthDialog open={open} onOpenChange={setOpen} />
    </main>
  );
}

function SettingsMenuStory({ initialSection = 'general', accountSyncFailed = false, accountCarryoverRequired = false }: {
  initialSection?: 'general' | 'appearance' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics';
  accountSyncFailed?: boolean;
  accountCarryoverRequired?: boolean;
}) {
  const [section, setSection] = useState<'general' | 'appearance' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics'>(initialSection);
  const [showCarryover] = useState(accountCarryoverRequired);
  const title =
    section === 'general'
      ? 'Account sync'
      : section === 'diagnostics'
        ? 'Diagnostics'
        : `${settingItems.find(([id]) => id === section)?.[1] ?? 'Account'} settings`;
  return (
    <main className="min-h-[720px] bg-[radial-gradient(circle_at_top,#29200b_0%,#090806_46%)] font-sans text-sm text-foreground">
      <div className="flex min-h-[720px]">
        <aside className="flex w-64 shrink-0 flex-col border-r border-white/8 bg-black/20 p-4">
          <div className="flex items-center gap-3 px-2 pb-7"><SidebarBrand collapsed={false} /></div>
          <nav className="flex-1 space-y-1">
            <button type="button" className="flex w-full items-center gap-3 rounded-lg bg-white/10 px-3 py-2.5 text-left"><Music2 className="size-4" />Chord explorer</button>
            <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Pin className="size-4" />Pinned chords</button>
            <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Library className="size-4" />Songs</button>
          </nav>
          <SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} onAccountClick={() => {}} onLogin={() => {}} onLogout={() => {}} />
        </aside>
        <section className="min-w-0 flex-1 overflow-auto px-8 py-10 lg:px-16"><h1 className="text-xl font-semibold">Chord explorer workspace</h1><p className="mt-1 text-muted-foreground">Your personal chord explorer</p><div className="mt-8 rounded-2xl border border-white/10 bg-card/70 p-10 text-muted-foreground">Your current app view stays visible behind Settings.</div></section>
      </div>
      <SettingsDialogFrame open section={section} onSelect={setSection} onClose={() => setSection('general')}>
      <section className="min-w-0 flex-1 overflow-auto px-8 py-10 lg:px-16">
        <div className="mx-auto max-w-3xl">
          <h1 className="text-2xl font-semibold">{title}</h1>
          <div className={section === 'diagnostics' || section === 'general' ? 'mt-5' : 'mt-5 rounded-2xl border border-white/10 bg-card/80 p-5 shadow-xl'}>
            {section === 'general' ? (
              showCarryover ? (
                <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="font-medium">Move your browser data to your account?</p>
                  <p className="mt-1 text-sm text-muted-foreground">This is a one-time choice for your account. Account data wins if records conflict.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className="rounded-lg bg-white/10 px-3 py-2">Carry over data</button>
                    <button type="button" className="rounded-lg border border-white/10 px-3 py-2">Keep browser data separate</button>
                  </div>
                </div>
              ) : accountSyncFailed ? (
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
      </SettingsDialogFrame>
    </main>
  );
}

function SettingsModalStory() {
  const [section, setSection] = useState<'general' | 'appearance' | 'midi' | 'ai' | 'shortcuts' | 'diagnostics'>('general');
  const [settingsOpen, setSettingsOpen] = useState(true);
  const title = settingItems.find(([id]) => id === section)?.[1] ?? 'Account';
  return (
    <main data-app-shell className="min-h-screen bg-background font-sans text-sm text-foreground">
      <div className="flex min-h-screen">
        <aside className="flex w-64 shrink-0 flex-col border-r border-white/8 bg-zinc-950 p-4">
          <div className="flex items-center px-2 pb-7"><SidebarBrand collapsed={false} /></div>
          <nav className="flex-1 space-y-1">
            <button type="button" className="flex w-full items-center gap-3 rounded-lg bg-white/10 px-3 py-2.5 text-left"><Music2 className="size-4" />Chord explorer</button>
            <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Pin className="size-4" />Pinned chords</button>
            <button type="button" className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-muted-foreground"><Library className="size-4" />Songs</button>
          </nav>
          <SidebarAccountMenu signedIn={false} email="" plan="Gratis" collapsed={false} onAccountClick={() => setSettingsOpen(true)} onLogin={() => {}} onLogout={() => {}} />
        </aside>
        <section className="min-w-0 flex-1">
          <header className="border-b border-white/8 px-8 py-5"><h1 className="text-xl font-semibold">Chord explorer workspace</h1><p className="mt-1 text-muted-foreground">Your personal chord explorer</p></header>
          <div className="mx-auto mt-8 max-w-3xl px-8"><div className="rounded-2xl border border-white/10 bg-card/70 p-10 text-muted-foreground">Your current app view stays visible behind Settings.</div></div>
        </section>
      </div>
      <SettingsDialogFrame open={settingsOpen} section={section} onSelect={setSection} onClose={() => setSettingsOpen(false)}>
        <div className="mx-auto max-w-3xl">
          <h2 className="text-xl font-semibold">{title}</h2>
          <div className="mt-5 rounded-2xl border border-white/10 bg-card/80 p-5 shadow-xl">
            {section === 'general' ? <><h3 className="font-medium">Account sync</h3><p className="mt-2 text-muted-foreground">Use the app anonymously, or sign in to sync your non-secret data.</p></> : <><h3 className="font-medium">{title} settings</h3><p className="mt-2 text-muted-foreground">These existing settings stay available in the modal.</p></>}
          </div>
        </div>
      </SettingsDialogFrame>
    </main>
  );
}
