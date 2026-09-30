'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { Pause, Play, RotateCcw, RotateCw, Speaker } from 'lucide-react';
import { spotifyRequest, type SpotifyRequest } from '@/lib/spotify-client';
import type { SpotifyDevice } from '@/lib/spotify-playback';
import { logAppEvent } from '@/lib/app-logger';
import { Button } from './ui/button';

type Playback = {
  is_playing?: boolean;
  progress_ms?: number;
  item?: { uri?: string; name?: string; duration_ms?: number } | null;
};
export type SpotifyPlaybackAccess =
  | 'checking'
  | 'connected'
  | 'disconnected'
  | 'breezy-plan-restricted'
  | 'spotify-premium-required';
type PlaybackIssue = 'device' | 'rate-limited' | 'unavailable' | null;
type Props = {
  title: string;
  trackUrl: string;
  onConnect?: () => void;
  onAccessChange?: (access: SpotifyPlaybackAccess) => void;
  breezyPlanRestricted?: boolean;
  disconnected?: boolean;
  request?: SpotifyRequest;
};

const savedDeviceKey = 'breezypiano.spotify.device';
const trackUri = (url: string) => {
  const match = url.match(/open\.spotify\.com\/track\/([A-Za-z0-9_-]+)/);
  return match ? `spotify:track:${match[1]}` : '';
};
const clock = (millis: number) =>
  `${Math.floor(millis / 60_000)}:${String(Math.floor((millis % 60_000) / 1000)).padStart(2, '0')}`;
const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : 'Spotify playback is temporarily unavailable. Try again.';
const issueFor = (message: string): PlaybackIssue => {
  if (/device|playback device/i.test(message)) return 'device';
  if (/rate.?limit|too many requests/i.test(message)) return 'rate-limited';
  return 'unavailable';
};
const breezyPlanMessage = 'Spotify playback requires a paid Breezy Piano plan';
const spotifyPlanMessage = 'Spotify playback requires Spotify Premium';

function ControlButton({
  label,
  title,
  message,
  disabled = false,
  tone,
  onClick,
  children,
}: {
  label: string;
  title: string;
  message?: string;
  disabled?: boolean;
  tone?: 'muted' | 'warning' | 'error';
  onClick?: () => void;
  children: React.ReactNode;
}) {
  const [hintOpen, setHintOpen] = useState(false);
  const button = (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      className={`relative ${tone === 'warning' ? 'text-amber-300 hover:text-amber-200' : tone === 'error' ? 'text-red-400 hover:text-red-300' : tone === 'muted' ? 'text-muted-foreground/50' : ''}`}
      onClick={() => {
        setHintOpen(true);
        if (!disabled) onClick?.();
      }}
      aria-disabled={disabled}
      aria-label={disabled && message ? `${label}. ${message}` : label}
      title={title}
    >
      {children}
    </Button>
  );
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setHintOpen(true)}
      onMouseLeave={() => setHintOpen(false)}
      onBlur={() => setHintOpen(false)}
      onFocus={() => setHintOpen(true)}
    >
      {button}
      {message && hintOpen ? (
        <span
          role="tooltip"
          className="absolute left-0 top-full z-50 mt-1.5 w-max max-w-xs rounded-md bg-foreground px-3 py-1.5 text-xs text-background shadow-lg sm:left-auto sm:right-0"
        >
          {message}
        </span>
      ) : null}
    </span>
  );
}

export function SpotifyTrackControls({
  title,
  trackUrl,
  onAccessChange,
  breezyPlanRestricted = false,
  disconnected = false,
  request = spotifyRequest,
}: Props) {
  const initialAccess = breezyPlanRestricted ? 'breezy-plan-restricted' : disconnected ? 'disconnected' : 'checking';
  const [access, setAccess] = useState<SpotifyPlaybackAccess>(initialAccess);
  const [devices, setDevices] = useState<SpotifyDevice[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const deviceIdRef = useRef('');
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [issue, setIssue] = useState<PlaybackIssue>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [devicePickerOpen, setDevicePickerOpen] = useState(false);
  const onAccessChangeRef = useRef(onAccessChange);
  const accessRef = useRef<SpotifyPlaybackAccess>(initialAccess);
  useEffect(() => {
    onAccessChangeRef.current = onAccessChange;
  }, [onAccessChange]);

  const changeAccess = useCallback((next: SpotifyPlaybackAccess) => {
    if (accessRef.current !== next) {
      accessRef.current = next;
      logAppEvent('spotify.playback.access_changed', { access: next });
    }
    setAccess(next);
    onAccessChangeRef.current?.(next);
  }, []);

  const handleFailure = useCallback(
    (error: unknown) => {
      const text = errorMessage(error);
      if (/premium|required.*premium/i.test(text)) {
        changeAccess('spotify-premium-required');
        setIssue(null);
        setMessage('');
      } else if (/paid accounts|paid plan|Breezy Piano/i.test(text)) {
        changeAccess('breezy-plan-restricted');
        setIssue(null);
        setMessage('');
      } else if (
        /not configured|sign in to connect|connect spotify|authorization expired|reconnect spotify/i.test(
          text,
        )
      ) {
        changeAccess('disconnected');
        setIssue(null);
        setMessage('');
      } else {
        logAppEvent(
          'spotify.playback.failed',
          {
            issue: issueFor(text),
            errorName: error instanceof Error ? error.name : 'unknown',
          },
          'warn',
        );
        changeAccess('connected');
        setIssue(issueFor(text));
        setMessage(text);
      }
    },
    [changeAccess],
  );

  const refresh = useCallback(async () => {
    const result = await request('/api/spotify/playback');
    const nextDevices = Array.isArray(result.devices)
      ? (result.devices as SpotifyDevice[])
      : [];
    setDevices(nextDevices);
    setPlayback(
      result.playback && typeof result.playback === 'object'
        ? (result.playback as Playback)
        : null,
    );
    let remembered: { id?: string } | null = null;
    try {
      remembered = JSON.parse(
        window.localStorage.getItem(savedDeviceKey) ?? 'null',
      ) as { id?: string } | null;
    } catch {
      // Ignore stale device preferences.
    }
    const active = nextDevices.find((device) => device.is_active);
    const selected = remembered?.id
      ? nextDevices.some((device) => device.id === remembered?.id)
        ? remembered.id
        : ''
      : deviceIdRef.current || active?.id || '';
    deviceIdRef.current = selected;
    setDeviceId(selected);
    if (nextDevices.length) {
      setIssue(null);
      setMessage('');
      changeAccess('connected');
    } else {
      setIssue('device');
      setMessage(
        'No Spotify playback device is available. Open Spotify on a playback device; devices update automatically.',
      );
      changeAccess('connected');
    }
  }, [changeAccess, request]);

  useEffect(() => {
    if (breezyPlanRestricted || disconnected) return;
    let active = true;
    request('/api/spotify/connection')
      .then(async (result) => {
        if (!active) return;
        if (result.connected !== true) {
          changeAccess('disconnected');
          return;
        }
        changeAccess('connected');
        try {
          await refresh();
        } catch (error) {
          if (active) handleFailure(error);
        }
      })
      .catch((error: unknown) => {
        if (active) handleFailure(error);
      });
    return () => {
      active = false;
    };
  }, [breezyPlanRestricted, disconnected, changeAccess, handleFailure, refresh, request]);

  useEffect(() => {
    if (access !== 'connected' || breezyPlanRestricted) return;
    const timer = window.setInterval(() => {
      void refresh().catch(handleFailure);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [access, breezyPlanRestricted, handleFailure, refresh]);

  const playbackAccess = breezyPlanRestricted ? 'breezy-plan-restricted' : disconnected ? 'disconnected' : access;

  const command = async (
    action: string,
    extra: Record<string, unknown> = {},
  ) => {
    if (playbackAccess !== 'connected' || !deviceId || busy) return;
    setBusy(true);
    try {
      await request('/api/spotify/playback', {
        method: 'POST',
        body: JSON.stringify({ action, deviceId, ...extra }),
      });
      await refresh();
    } catch (error) {
      handleFailure(error);
    } finally {
      setBusy(false);
    }
  };

  const duration = playback?.item?.duration_ms ?? 0;
  const progress = playback?.progress_ms ?? 0;
  const saved = (() => {
    try {
      return typeof window === 'undefined'
        ? null
        : (JSON.parse(
            window.localStorage.getItem(savedDeviceKey) ?? 'null',
          ) as { id?: string } | null);
    } catch {
      return null;
    }
  })();
  const missingSavedDevice = Boolean(
    saved?.id && !devices.some((device) => device.id === saved.id),
  );
  const deviceMessage =
    issue === 'device'
      ? message
      : missingSavedDevice
        ? 'Your last Spotify device is unavailable. Choose another device.'
        : '';
  const controlMessage =
    playbackAccess === 'disconnected'
      ? 'Connect Spotify'
      : playbackAccess === 'breezy-plan-restricted'
        ? breezyPlanMessage
        : playbackAccess === 'spotify-premium-required'
          ? spotifyPlanMessage
        : deviceMessage ||
          (issue === 'rate-limited' || issue === 'unavailable'
            ? message
            : undefined);
  const tone =
    playbackAccess === 'disconnected' ||
    playbackAccess === 'breezy-plan-restricted' ||
    playbackAccess === 'spotify-premium-required' ||
    playbackAccess === 'checking'
      ? 'muted'
      : issue === 'rate-limited'
        ? 'warning'
        : issue === 'unavailable'
          ? 'error'
          : undefined;
  const restricted = playbackAccess === 'breezy-plan-restricted' || playbackAccess === 'spotify-premium-required' || playbackAccess === 'checking';
  const deviceHint = deviceMessage || (restricted || playbackAccess === 'disconnected' ? controlMessage : '');
  const transportDisabled =
    restricted || playbackAccess === 'disconnected' || !deviceId || busy;

  return (
    <section
      aria-label={`Spotify playback controls for ${title}`}
      className="flex flex-col items-start gap-0.5"
    >
      <div className="flex items-center gap-0.5">
        <Popover.Root
          open={devicePickerOpen}
          onOpenChange={setDevicePickerOpen}
        >
          <Popover.Trigger
            openOnHover
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className={`rounded-md ${deviceMessage ? 'text-red-400 hover:text-red-300' : tone === 'muted' ? 'text-muted-foreground/50' : tone === 'warning' ? 'text-amber-300 hover:text-amber-200' : 'text-muted-foreground'}`}
                aria-label={deviceHint ? `Choose Spotify device. ${deviceHint}` : 'Choose Spotify device'}
                aria-disabled={restricted || playbackAccess === 'disconnected' || (issue === 'device' && devices.length === 0)}
                title={deviceHint || 'Choose Spotify device'}
              >
                <Speaker className="size-4" />
              </Button>
            }
          />
          <Popover.Portal>
            <Popover.Positioner side="top" sideOffset={5} className="z-50">
              <Popover.Popup className="min-w-52 max-w-xs rounded-lg border border-white/10 bg-card p-2 text-xs text-foreground shadow-xl">
                {deviceHint ? (
                  <output className={`mb-2 block px-2 py-1 ${deviceMessage ? 'text-red-300' : 'text-muted-foreground'}`}>
                    {deviceHint}
                  </output>
                ) : null}
                {devices.length && !restricted && playbackAccess !== 'disconnected' ? (
                  <fieldset
                    aria-label="Spotify playback devices"
                    className="space-y-1"
                  >
                    {devices.map((device) => (
                      <Popover.Close
                        key={device.id}
                        render={
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="w-full justify-start"
                            aria-pressed={deviceId === device.id}
                            onClick={() => {
                              deviceIdRef.current = device.id;
                              setDeviceId(device.id);
                              window.localStorage.setItem(
                                savedDeviceKey,
                                JSON.stringify({
                                  id: device.id,
                                  name: device.name,
                                }),
                              );
                            }}
                          >
                            {device.name}
                            {device.is_active ? ' · active' : ''}
                          </Button>
                        }
                      />
                    ))}
                  </fieldset>
                ) : !deviceHint ? (
                  <p className="px-2 py-1 text-muted-foreground">
                    No available Spotify devices.
                  </p>
                ) : null}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
        <ControlButton
          label="Rewind Spotify 5 seconds"
          title="Rewind 5 seconds"
          message={controlMessage}
          disabled={transportDisabled || !playback}
          tone={tone}
          onClick={() =>
            void command('seek', { positionMs: Math.max(0, progress - 5000) })
          }
        >
          <RotateCcw className="size-4" />
          <span className="absolute text-[8px] font-semibold">5</span>
        </ControlButton>
        <ControlButton
          label={
            playback?.is_playing && playback.item?.uri === trackUri(trackUrl)
              ? 'Pause Spotify'
              : `Play ${title} in Spotify`
          }
          title={
            playback?.is_playing && playback.item?.uri === trackUri(trackUrl)
              ? 'Pause Spotify'
              : 'Play in Spotify'
          }
          message={controlMessage}
          disabled={transportDisabled}
          tone={tone}
          onClick={() =>
            void command(
              playback?.is_playing && playback.item?.uri === trackUri(trackUrl)
                ? 'pause'
                : 'play',
              { trackUrl },
            )
          }
        >
          {playback?.is_playing && playback.item?.uri === trackUri(trackUrl) ? (
            <Pause className="size-4" />
          ) : (
            <Play className="size-4" />
          )}
        </ControlButton>
        <ControlButton
          label="Advance Spotify 5 seconds"
          title="Advance 5 seconds"
          message={controlMessage}
          disabled={transportDisabled || !playback}
          tone={tone}
          onClick={() =>
            void command('seek', {
              positionMs: Math.min(
                duration || progress + 5000,
                progress + 5000,
              ),
            })
          }
        >
          <RotateCw className="size-4" />
          <span className="absolute text-[8px] font-semibold">5</span>
        </ControlButton>
      </div>
      {playback ? (
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {playback.item?.name ?? 'Nothing is playing'} · {clock(progress)}
          {duration ? ` / ${clock(duration)}` : ''}
        </p>
      ) : access === 'connected' ? (
        <p className="text-xs text-muted-foreground">
          No Spotify track is playing.
        </p>
      ) : null}
    </section>
  );
}
