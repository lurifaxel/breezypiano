'use client';

import { useEffect, useState } from 'react';
import { spotifyRequest, type SpotifyRequest } from '@/lib/spotify-client';
import { Button } from './ui/button';

type Props = { request?: SpotifyRequest; returnTo?: string };

export function SpotifyConnection({ request = spotifyRequest, returnTo }: Props) {
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    request('/api/spotify/connection').then((result) => {
      if (!active) return;
      setConnected(result.connected === true);
      const query = new URLSearchParams(window.location.search);
      if (query.get('spotify') === 'connected') setMessage('Spotify connected.');
      if (query.get('spotify') === 'error') setMessage(`Spotify connection failed.${query.get('spotify_ref') ? ` Reference: ${query.get('spotify_ref')}.` : ''}`);
      if (query.get('spotify') === 'denied') setMessage('Spotify sign-in was cancelled.');
    }).catch((error: unknown) => {
      if (active) setMessage(error instanceof Error ? error.message : 'Spotify connection is unavailable.');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [request]);

  const connect = async () => {
    setBusy(true);
    setMessage('');
    try {
      const path = returnTo ?? `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const result = await request(`/api/spotify/connect?returnTo=${encodeURIComponent(path)}`);
      if (typeof result.url !== 'string') throw new Error('Spotify connection is not configured.');
      window.location.assign(result.url);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Spotify connection is unavailable.');
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    setMessage('');
    try {
      await request('/api/spotify/connection', { method: 'DELETE' });
      setConnected(false);
      setMessage('Spotify disconnected. Your song links are unchanged.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Spotify could not be disconnected.');
    } finally {
      setBusy(false);
    }
  };

  return <section aria-label="Spotify connection" className="space-y-3 border-t border-white/10 pt-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="font-medium">Spotify playback</p><p className="text-sm text-muted-foreground">{loading ? 'Checking connection…' : connected ? 'Spotify is connected.' : 'Connect Spotify to control playback on your devices.'}</p></div>
      {connected ? <Button type="button" variant="outline" size="sm" onClick={() => void disconnect()} disabled={busy}>{busy ? 'Please wait…' : 'Disconnect Spotify'}</Button> : <Button type="button" size="sm" onClick={() => void connect()} disabled={busy || loading}>{busy ? 'Opening Spotify…' : 'Connect Spotify'}</Button>}
    </div>
    {message ? <output className="text-xs text-muted-foreground">{message}</output> : null}
  </section>;
}
