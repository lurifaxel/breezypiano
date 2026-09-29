'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { spotifyRequest, type SpotifyRequest } from '@/lib/spotify-client';
import type { SpotifyDevice } from '@/lib/spotify-playback';
import { Pause, Play, RotateCcw, RotateCw, Speaker } from 'lucide-react';
import { Button } from './ui/button';

type Playback = { is_playing?: boolean; progress_ms?: number; item?: { uri?: string; name?: string; duration_ms?: number } | null };
type Props = { title: string; trackUrl: string; onConnect?: () => void; request?: SpotifyRequest };
const savedDeviceKey = 'breezypiano.spotify.device';
const trackUri = (url: string) => {
  const match = url.match(/open\.spotify\.com\/track\/([A-Za-z0-9_-]+)/);
  return match ? `spotify:track:${match[1]}` : '';
};

const clock = (millis: number) => `${Math.floor(millis / 60_000)}:${String(Math.floor((millis % 60_000) / 1000)).padStart(2, '0')}`;

export function SpotifyTrackControls({ title, trackUrl, onConnect, request = spotifyRequest }: Props) {
  const [connected, setConnected] = useState(false);
  const [devices, setDevices] = useState<SpotifyDevice[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const deviceIdRef = useRef('');
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const result = await request('/api/spotify/playback');
    const nextDevices = Array.isArray(result.devices) ? result.devices as SpotifyDevice[] : [];
    setDevices(nextDevices);
    setPlayback(result.playback && typeof result.playback === 'object' ? result.playback as Playback : null);
    let remembered: { id?: string } | null = null;
    try { remembered = JSON.parse(window.localStorage.getItem(savedDeviceKey) ?? 'null') as { id?: string } | null; } catch { /* Ignore stale device preferences. */ }
    const active = nextDevices.find((device) => device.is_active);
    const selected = remembered?.id
      ? nextDevices.some((device) => device.id === remembered?.id) ? remembered.id : ''
      : deviceIdRef.current || active?.id || '';
    deviceIdRef.current = selected;
    setDeviceId(selected);
  }, [request]);

  useEffect(() => {
    let active = true;
    request('/api/spotify/connection').then(async (result) => {
      if (!active) return;
      const isConnected = result.connected === true;
      setConnected(isConnected);
      if (isConnected) await refresh();
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'Spotify playback is unavailable.');
    });
    return () => { active = false; };
  }, [refresh, request]);
  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => { void refresh().catch((error) => setMessage(error instanceof Error ? error.message : 'Spotify playback is unavailable.')); }, 15_000);
    return () => window.clearInterval(timer);
  }, [connected, refresh]);

  const command = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!deviceId) { setMessage('Choose an available Spotify device.'); return; }
    setBusy(true);
    setMessage('');
    try {
      await request('/api/spotify/playback', { method: 'POST', body: JSON.stringify({ action, deviceId, ...extra }) });
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Spotify playback is unavailable.');
    } finally {
      setBusy(false);
    }
  };

  if (!connected) return <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
    {message && !message.includes('not configured') ? <span>{message}</span> : null}
    {onConnect ? <Button type="button" variant="outline" size="sm" onClick={onConnect}>Connect Spotify</Button> : null}
  </div>;

  const duration = playback?.item?.duration_ms ?? 0;
  const progress = playback?.progress_ms ?? 0;
  const saved = (() => { try { return typeof window === 'undefined' ? null : JSON.parse(window.localStorage.getItem(savedDeviceKey) ?? 'null') as { id?: string } | null; } catch { return null; } })();
  const missingSavedDevice = Boolean(saved?.id && !devices.some((device) => device.id === saved.id));

  return <section aria-label={`Spotify playback controls for ${title}`} className="flex flex-col items-start gap-0.5">
    <div className="flex items-center gap-0.5">
      <label className="relative inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-white/5" title="Choose Spotify device">
        <span className="sr-only">Spotify playback device</span><Speaker className="size-4" />
        <select aria-label="Spotify playback device" value={deviceId} onChange={(event) => {
        const id = event.target.value;
        deviceIdRef.current = id;
        setDeviceId(id);
        const selected = devices.find((device) => device.id === id);
        window.localStorage.setItem(savedDeviceKey, JSON.stringify(selected ? { id: selected.id, name: selected.name } : null));
      }} className="absolute inset-0 size-full cursor-pointer opacity-0" disabled={!devices.length}>
        <option value="">Choose Spotify device</option>
        {devices.map((device) => <option key={device.id} value={device.id}>{device.name}{device.is_active ? ' · active' : ''}</option>)}
      </select>
      </label>
      <Button type="button" variant="ghost" size="icon-sm" className="relative" onClick={() => void command('seek', { positionMs: Math.max(0, progress - 5000) })} disabled={busy || !deviceId || !playback} aria-label="Rewind Spotify 5 seconds" title="Rewind 5 seconds">
        <RotateCcw className="size-4" /><span className="absolute text-[8px] font-semibold">5</span>
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" onClick={() => void command(playback?.is_playing && playback.item?.uri === trackUri(trackUrl) ? 'pause' : 'play', { trackUrl })} disabled={busy || !deviceId} aria-label={playback?.is_playing && playback.item?.uri === trackUri(trackUrl) ? 'Pause Spotify' : `Play ${title} in Spotify`} title={playback?.is_playing && playback.item?.uri === trackUri(trackUrl) ? 'Pause Spotify' : 'Play in Spotify'}>
        {playback?.is_playing && playback.item?.uri === trackUri(trackUrl) ? <Pause className="size-4" /> : <Play className="size-4" />}
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" className="relative" onClick={() => void command('seek', { positionMs: Math.min(duration || progress + 5000, progress + 5000) })} disabled={busy || !deviceId || !playback} aria-label="Advance Spotify 5 seconds" title="Advance 5 seconds">
        <RotateCw className="size-4" /><span className="absolute text-[8px] font-semibold">5</span>
      </Button>
    </div>
    {!devices.length ? <p className="text-xs text-muted-foreground">Open Spotify on a playback device; devices update automatically.</p> : null}
    {missingSavedDevice ? <output className="text-xs text-amber-200">Your last Spotify device is unavailable. Choose another device.</output> : null}
    {playback ? <p className="text-xs text-muted-foreground" aria-live="polite">{playback.item?.name ?? 'Nothing is playing'} · {clock(progress)}{duration ? ` / ${clock(duration)}` : ''}</p> : <p className="text-xs text-muted-foreground">No Spotify track is playing.</p>}
    {message ? <p role="alert" className="text-xs text-amber-200">{message}</p> : null}
  </section>;
}
