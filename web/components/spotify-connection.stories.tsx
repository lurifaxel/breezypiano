import type { Meta, StoryObj } from '@storybook/react-vite';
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
