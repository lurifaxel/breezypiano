import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ReactNode } from 'react';
import { expect, userEvent, within } from 'storybook/test';
import { useState } from 'react';
import { SidebarBrand } from './sidebar-brand';
import { SpotifyConnection } from './spotify-connection';
import { SpotifyTrackControls } from './spotify-track-controls';
import { SpotifyTrackMenu } from './spotify-track-menu';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader } from './ui/card';
import { SongHeaderLayout, SongPlaybackSettings } from './song-playback-settings';
import type { SpotifyRequest } from '@/lib/spotify-client';

const request: SpotifyRequest = async (path, init) => {
  if (path.endsWith('/connection')) return { connected: true };
  if (path.endsWith('/playback') && !init)
    return {
      devices: [
        {
          id: 'piano-mac',
          name: 'Piano Mac',
          type: 'Computer',
          is_active: true,
        },
      ],
      playback: {
        is_playing: true,
        progress_ms: 84000,
        item: {
          uri: 'spotify:track:track-1',
          name: 'Autumn Leaves',
          duration_ms: 180000,
        },
      },
    };
  return { connected: false, ok: true };
};
const unconfiguredRequest = async () => {
  throw new Error('Spotify playback is not configured.');
};
const playbackFailure =
  (message: string) => async (path: string, init?: RequestInit) => {
    if (path.endsWith('/connection')) return { connected: true };
    if (path.endsWith('/playback') && !init)
      return {
        devices: [
          {
            id: 'piano-mac',
            name: 'Piano Mac',
            type: 'Computer',
            is_active: true,
          },
        ],
        playback: {
          is_playing: true,
          progress_ms: 84000,
          item: {
            uri: 'spotify:track:track-1',
            name: 'Autumn Leaves',
            duration_ms: 180000,
          },
        },
      };
    if (path.endsWith('/playback') && init) throw new Error(message);
    return { connected: false, ok: true };
  };
const noDevicesRequest: SpotifyRequest = async (path, init) => {
  if (path.endsWith('/connection')) return { connected: true };
  if (path.endsWith('/playback') && !init)
    return { devices: [], playback: null };
  return { connected: false, ok: true };
};

function AppStoryShell({
  children,
  headerControls,
  pageTitle = 'Autumn Leaves',
  pageSubtitle = 'By Cannonball Adderley',
  activeNav = 'Songs',
}: {
  children: ReactNode;
  headerControls?: ReactNode;
  pageTitle?: string;
  pageSubtitle?: string;
  activeNav?: 'Songs' | 'Settings';
}) {
  return (
    <main className="flex min-h-[38rem] w-full max-w-7xl overflow-hidden rounded-2xl bg-background text-foreground ring-1 ring-foreground/10">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-white/8 bg-black/10 md:flex">
        <div className="flex h-16 items-center gap-3 border-b border-white/8 px-5">
          <SidebarBrand collapsed={false} />
        </div>
        <nav
          aria-label="Main navigation"
          className="flex-1 space-y-1 p-3 text-sm"
        >
          <button
            type="button"
            className="w-full rounded-lg px-3 py-2.5 text-left text-muted-foreground"
          >
            Chord explorer
          </button>
          <button
            type="button"
            className="w-full rounded-lg px-3 py-2.5 text-left text-muted-foreground"
          >
            Pinned chords
          </button>
          <button
            type="button"
            className="w-full rounded-lg px-3 py-2.5 text-left text-muted-foreground"
          >
            Songs
          </button>
          <div aria-current={activeNav === 'Songs' ? 'page' : undefined} className={`ml-7 rounded-lg px-2 py-1.5 text-xs ${activeNav === 'Songs' ? 'bg-white/10 text-foreground' : 'text-muted-foreground'}`}>
            <span className="block truncate">Autumn Leaves</span>
            <span className="block truncate text-[0.7rem] text-muted-foreground/70">
              By Cannonball Adderley
            </span>
          </div>
        </nav>
        <button
          type="button"
          aria-current={activeNav === 'Settings' ? 'page' : undefined}
          className={`w-full border-t border-white/8 px-5 py-4 text-left text-xs ${activeNav === 'Settings' ? 'text-foreground' : 'text-muted-foreground'}`}
        >
          Settings · Axel Nordell
        </button>
      </aside>
      <div className="min-w-0 flex-1">
        <header className="border-b border-white/8 bg-black/20 px-5 py-4 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><p className="font-heading text-lg font-semibold tracking-tight">{pageTitle}</p><p className="text-xs text-muted-foreground">{pageSubtitle}</p></div>
            {headerControls}
          </div>
        </header>
        <section className="mx-auto w-full max-w-4xl px-4 pt-3 pb-8 sm:px-8 sm:pt-4 lg:py-4">
          {children}
        </section>
      </div>
    </main>
  );
}

function SpotifySongView({
  controls,
  access,
  onConnect,
}: {
  controls: ReactNode;
  access?: 'checking' | 'connected' | 'disconnected' | 'breezy-plan-restricted' | 'spotify-premium-required';
  onConnect?: () => void;
}) {
  const [visualMode, setVisualMode] = useState<'chords' | 'notes' | 'falling-notes'>('chords');
  const [metronomeEnabled, setMetronomeEnabled] = useState(true);
  return (
    <AppStoryShell
      headerControls={<SongHeaderLayout
            settings={<SongPlaybackSettings id="story-song-bpm" bpm={100} onBpmChange={() => {}} canPlay playing={false} onTogglePlay={() => {}} waitForNotes onToggleWaitForNotes={() => {}} metronomeEnabled={metronomeEnabled} onToggleMetronome={() => setMetronomeEnabled((value) => !value)} transposeOffset={0} onTranspose={() => {}} songKey="C" visualMode={visualMode} visualModes={['chords', 'notes', 'falling-notes']} onVisualModeChange={setVisualMode} />}
            actions={
              <>
              <div aria-label="Spotify controls" className="flex items-center gap-1 rounded-lg border border-white/10 p-1">
              <SpotifyTrackMenu
                title="Autumn Leaves"
                hasTrack
                onOpenApp={() => {}}
                onOpenWeb={() => {}}
                onAddTrack={() => {}}
                access={access}
                onConnect={onConnect}
              />
              {controls}
              </div>
              </>
            }
          />}
    >
        <div className="space-y-3">
          <div className="flex items-center gap-2">
              <h2 className="text-xs font-medium uppercase tracking-[0.14em] text-amber-200/80">Verse 1</h2>
              <span className="text-xs text-muted-foreground">4 chords</span>
          </div>
            <ul
              aria-label="Song chords"
              className="flex list-none flex-wrap gap-2 p-0"
            >
              {['Am7', 'D7', 'Gmaj7', 'Cmaj7'].map((chord) => (
                <li
                  key={chord}
                  className="rounded-md border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono text-sm"
                >
                  {chord}
                </li>
              ))}
            </ul>
          <Button type="button" variant="outline" size="sm">
            + Add section
          </Button>
        </div>
    </AppStoryShell>
  );
}

function SpotifySettingsView({ children }: { children: ReactNode }) {
  return (
    <AppStoryShell
      pageTitle="Settings"
      pageSubtitle="Account settings and preferences"
      activeNav="Settings"
    >
      <Card className="max-w-2xl border-white/8 bg-card/80 shadow-xl backdrop-blur">
        <CardHeader>
          <h2 className="font-medium">Connected services</h2>
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
    </AppStoryShell>
  );
}

const meta = {
  title: 'Songs/Spotify playback',
  component: SpotifyTrackControls,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  args: {
    title: 'Autumn Leaves',
    trackUrl: 'https://open.spotify.com/track/track-1',
    request,
  },
  render: (args) => <SpotifyPlaybackStory args={args} />,
} satisfies Meta<typeof SpotifyTrackControls>;

function SpotifyPlaybackStory({
  args,
}: {
  args: React.ComponentProps<typeof SpotifyTrackControls>;
}) {
  const [access, setAccess] = useState<
    'checking' | 'connected' | 'disconnected' | 'breezy-plan-restricted' | 'spotify-premium-required'
  >(args.disconnected ? 'disconnected' : 'checking');
  return (
    <SpotifySongView
      access={args.breezyPlanRestricted ? 'breezy-plan-restricted' : access}
      onConnect={() => {}}
      controls={<SpotifyTrackControls {...args} onAccessChange={setAccess} />}
    />
  );
}

export default meta;
type Story = StoryObj<typeof meta>;

const PlaybackToggle = () => {
  const [playing, setPlaying] = useState(false);
  const [metronomeEnabled, setMetronomeEnabled] = useState(true);
  return <SongPlaybackSettings id="playback-toggle-bpm" bpm={100} onBpmChange={() => {}} canPlay playing={playing} onTogglePlay={() => setPlaying((value) => !value)} waitForNotes onToggleWaitForNotes={() => {}} metronomeEnabled={metronomeEnabled} onToggleMetronome={() => setMetronomeEnabled((value) => !value)} transposeOffset={0} onTranspose={() => {}} />;
};

export const PlaybackToggleIcons: Story = {
  render: () => <AppStoryShell><div data-testid="playback-toggle-story" className="p-6"><PlaybackToggle /></div></AppStoryShell>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const play = canvas.getByRole('button', { name: 'Play song' });
    if (!play.querySelector('svg')) throw new Error('SONG-LAYOUT-008: The idle song playback control must render a play icon.');
    await userEvent.click(play);
    const stop = canvas.getByRole('button', { name: 'Stop song' });
    if (!stop.querySelector('svg')) throw new Error('SONG-LAYOUT-008: The playing song playback control must render a stop icon.');
  },
};

export const ConnectedPlayback: Story = {
  play: async ({ canvasElement }) => {
    const section = canvasElement.querySelector('section.mx-auto');
    if (!section?.className.includes('max-w-4xl') || canvasElement.querySelector('[data-slot="card"]')) {
      throw new Error('SONG-SPOTIFY-018: Spotify playback must use the cardless production song shell.');
    }
  },
};

export const Disconnected: Story = {
  args: { request: async () => ({ connected: false }), onConnect: () => {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const play = await canvas.findByRole('button', { name: 'Play Autumn Leaves in Spotify. Connect Spotify' });
    play.focus();
    await expect(canvas.getByRole('tooltip')).toHaveTextContent('Connect Spotify');
  },
};

export const SignedOut: Story = {
  args: { disconnected: true, onConnect: () => {} },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const play = await canvas.findByRole('button', { name: 'Play Autumn Leaves in Spotify. Connect Spotify' });
    await expect(play).toHaveAttribute('aria-disabled', 'true');
    await expect(canvas.getByRole('button', { name: 'Connect Spotify' })).toBeInTheDocument();
  },
};

export const BreezyPlanRestricted: Story = {
  args: {
    breezyPlanRestricted: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const play = await canvas.findByRole('button', { name: 'Play Autumn Leaves in Spotify. Spotify playback requires a paid Breezy Piano plan' });
    await expect(canvas.getByRole('button', { name: 'Choose Spotify device. Spotify playback requires a paid Breezy Piano plan' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(play);
    await expect(canvas.getByRole('tooltip')).toHaveTextContent('Spotify playback requires a paid Breezy Piano plan');
  },
};

export const SpotifyPremiumRequired: Story = {
  args: {
    request: playbackFailure('Spotify playback requires a Spotify Premium account.'),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: /Play Autumn Leaves in Spotify|Pause Spotify/ }));
    await expect(canvas.getByRole('tooltip')).toHaveTextContent('Spotify playback requires Spotify Premium');
  },
};

export const NoAvailableDevice: Story = {
  args: { request: noDevicesRequest },
};

export const DeviceUnavailable: Story = {
  args: {
    request: playbackFailure(
      'Spotify could not reach that device. Choose an available device.',
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', {
        name: /Play Autumn Leaves in Spotify|Pause Spotify/,
      }),
    );
    await expect(canvas.getByRole('tooltip')).toHaveTextContent(
      'Spotify could not reach that device. Choose an available device.',
    );
  },
};

export const RateLimited: Story = {
  args: {
    request: playbackFailure(
      'Spotify is rate limiting playback controls. Try again shortly.',
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', {
        name: /Play Autumn Leaves in Spotify|Pause Spotify/,
      }),
    );
    await expect(canvas.getByRole('tooltip')).toHaveTextContent(
      'Spotify is rate limiting playback controls. Try again shortly.',
    );
  },
};

export const PlaybackUnavailable: Story = {
  args: {
    request: playbackFailure(
      'Spotify playback is temporarily unavailable. Try again.',
    ),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      canvas.getByRole('button', {
        name: /Play Autumn Leaves in Spotify|Pause Spotify/,
      }),
    );
    await expect(canvas.getByRole('tooltip')).toHaveTextContent(
      'Spotify playback is temporarily unavailable. Try again.',
    );
  },
};

export const OtherTrackPlaying: Story = {
  args: {
    request: async (path, init) => {
      if (path.endsWith('/connection')) return { connected: true };
      if (path.endsWith('/playback') && !init)
        return {
          devices: [
            {
              id: 'piano-mac',
              name: 'Piano Mac',
              type: 'Computer',
              is_active: true,
            },
          ],
          playback: {
            is_playing: true,
            progress_ms: 84000,
            item: {
              uri: 'spotify:track:other-track',
              name: 'A different song',
              duration_ms: 180000,
            },
          },
        };
      return { connected: false, ok: true };
    },
  },
};

export const AccountConnection = {
  render: () => (
    <SpotifySettingsView>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="font-medium">Account connected</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            pianist@example.com
          </p>
        </div>
        <Button type="button" variant="outline" size="sm">
          Sign out
        </Button>
      </div>
      <SpotifyConnection request={request} />
    </SpotifySettingsView>
  ),
  parameters: { a11y: { test: 'error' } },
} satisfies Story;

export const UnconfiguredConnection = {
  render: () => (
    <SpotifySettingsView>
      <SpotifyConnection request={unconfiguredRequest} />
    </SpotifySettingsView>
  ),
  parameters: { a11y: { test: 'error' } },
} satisfies Story;

export const OAuthCancelled: Story = {
  beforeEach: () => {
    const search = window.location.search;
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}?spotify=denied`,
    );
    return () =>
      window.history.replaceState(
        {},
        '',
        `${window.location.pathname}${search}`,
      );
  },
  render: () => (
    <SpotifySettingsView>
      <SpotifyConnection request={request} />
    </SpotifySettingsView>
  ),
};
