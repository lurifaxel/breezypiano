import type { Meta, StoryObj } from '@storybook/react-vite';
import { ExternalLink } from 'lucide-react';
import { SpotifyConnection } from './spotify-connection';
import { SpotifyTrackControls } from './spotify-track-controls';

const request = async (path: string, init?: RequestInit) => {
  if (path.endsWith('/connection')) return { connected: true };
  if (path.endsWith('/playback') && !init) return {
    devices: [{ id: 'piano-mac', name: 'Piano Mac', type: 'Computer', is_active: true }],
    playback: { is_playing: true, progress_ms: 84000, item: { uri: 'spotify:track:track-1', name: 'Autumn Leaves', duration_ms: 180000 } },
  };
  return { connected: false, ok: true };
};
const unconfiguredRequest = async () => { throw new Error('Spotify playback is not configured.'); };

const meta = {
  title: 'Songs/Spotify playback',
  component: SpotifyTrackControls,
  parameters: { a11y: { test: 'error' }, layout: 'centered' },
  args: { title: 'Autumn Leaves', trackUrl: 'https://open.spotify.com/track/track-1', request },
} satisfies Meta<typeof SpotifyTrackControls>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ConnectedPlayback: Story = {};

export const SongHeaderLayout: Story = {
  render: (args) => <div className="w-[min(64rem,calc(100vw-2rem))] rounded-xl border border-white/10 bg-zinc-950 p-4 text-white">
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-xs text-zinc-400"><span>BPM</span><input aria-label="Song BPM" value="100" readOnly className="h-7 w-16 rounded border border-white/10 bg-black/20 text-center" /><button type="button" className="rounded border border-white/10 px-3 py-1.5 text-white">Play</button></div>
        <div className="rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-400">Transpose 0 · pc 0</div>
      </div>
      <div className="flex items-start gap-1">
        <button type="button" aria-label="Open in Spotify app" className="flex size-8 items-center justify-center text-[#1ed760]"><svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" fill="currentColor" /><path d="M7 9.5c3.2-1 7.2-.7 10.2.7M7.7 12.4c2.6-.7 5.8-.5 8.2.6M8.5 15.2c1.8-.4 4-.2 5.7.5" stroke="rgb(24 24 27)" strokeWidth="1.5" strokeLinecap="round" /></svg></button>
        <button type="button" aria-label="Open Spotify web player" className="flex size-8 items-center justify-center text-[#1ed760]"><ExternalLink className="size-3" /></button>
        <SpotifyTrackControls {...args} />
      </div>
    </div>
  </div>,
};

export const OtherTrackPlaying: Story = {
  args: {
    request: async (path, init) => {
      if (path.endsWith('/connection')) return { connected: true };
      if (path.endsWith('/playback') && !init) return {
        devices: [{ id: 'piano-mac', name: 'Piano Mac', type: 'Computer', is_active: true }],
        playback: { is_playing: true, progress_ms: 84000, item: { uri: 'spotify:track:other-track', name: 'A different song', duration_ms: 180000 } },
      };
      return { connected: false, ok: true };
    },
  },
};

export const UnconfiguredPlayback: Story = {
  args: { request: unconfiguredRequest, onConnect: () => {} },
};

export const AccountConnection = {
  render: () => <div className="w-[min(42rem,calc(100vw-2rem))] rounded-xl border border-white/10 bg-zinc-950 p-5 text-white"><div className="flex items-center justify-between"><div><h2 className="font-medium">Account connected</h2><p className="mt-1 text-sm text-zinc-400">pianist@example.com</p></div><button type="button" className="rounded-md border border-white/15 px-3 py-1.5">Sign out</button></div><SpotifyConnection request={request} /></div>,
  parameters: { a11y: { test: 'error' } },
} satisfies Story;

export const UnconfiguredConnection = {
  render: () => <SpotifyConnection request={unconfiguredRequest} />,
  parameters: { a11y: { test: 'error' } },
} satisfies Story;

export const OAuthCancelled: Story = {
  beforeEach: () => {
    const search = window.location.search;
    window.history.replaceState({}, '', `${window.location.pathname}?spotify=denied`);
    return () => window.history.replaceState({}, '', `${window.location.pathname}${search}`);
  },
  render: () => <SpotifyConnection request={request} />,
};
